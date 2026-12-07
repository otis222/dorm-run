import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// 用法：node supabase/tests/rls_test.mjs supabase/migrations      （npm run test:rls）
//   參數可以是資料夾（依檔名排序套用所有 .sql，略過含 cron.schedule 的檔案）或一個／多個 .sql 檔。
// 在記憶體中的 Postgres（PGlite）建立 Supabase 替身（auth / storage / roles / realtime publication），
// 套用 migration 後跑 RLS 與欄位權限情境測試。改 schema 時請在下方加新情境。
import path from 'node:path';
const args = process.argv.slice(2);
if (!args.length) { console.log('usage: node rls_test.mjs <migrations-dir | file.sql ...>'); process.exit(2); }
const sqlFiles = args.flatMap(a => fs.statSync(a).isDirectory()
  ? fs.readdirSync(a).filter(f => f.endsWith('.sql')).sort().map(f => path.join(a, f))
  : [a]);
const db = new PGlite();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const C = '33333333-3333-3333-3333-333333333333';
let pass = 0, fail = 0;

await db.exec(`
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text);
create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text, owner uuid, created_at timestamptz default now());
alter table storage.objects enable row level security;
create or replace function storage.foldername(name text) returns text[] language plpgsql immutable as $$ declare _parts text[]; begin select string_to_array(name, '/') into _parts; return _parts[1:array_length(_parts,1)-1]; end $$;
grant usage on schema storage to anon, authenticated, service_role;
grant all on all tables in schema storage to authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
create publication supabase_realtime;
insert into auth.users values ('${A}','alice@x'),('${B}','bob@x'),('${C}','carol@x');
`);

for (const f of sqlFiles) {
  const sql = fs.readFileSync(f, 'utf8');
  if (/^\s*select\s+cron\./mi.test(sql)) { console.log('SKIP (cron):', f); continue; }
  try { await db.exec(sql); console.log('APPLIED:', f); }
  catch (e) { console.log('SCHEMA ERROR in', f, ':', e.message); process.exit(1); }
}

async function as(uid, sql) {
  await db.exec('begin');
  try {
    await db.exec(`set local role authenticated; select set_config('request.jwt.claim.sub', '${uid}', true);`);
    const r = await db.query(sql);
    await db.exec('commit');
    return { ok: true, rows: r.rows };
  } catch (e) {
    await db.exec('rollback');
    return { ok: false, err: e.message };
  }
}
function check(name, cond, extra='') { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, extra); } }

// 1 profiles
for (const [u,h,n] of [[A,'alice_h','Alice'],[B,'bob_h','Bob'],[C,'carol_h','Carol']]) {
  const r = await as(u, `insert into public.profiles (id, handle, display_name) values ('${u}','${h}','${n}') returning id`);
  check('profile insert '+h, r.ok, r.err);
}
let r = await db.query(`select count(*)::int n from public.game_state`);
check('game_state auto-created', r.rows[0].n === 3);

// 2 server-owned columns
r = await as(A, `update public.profiles set exp = 9999 where id = '${A}'`);
check('client cannot update exp', !r.ok && /permission denied/.test(r.err), r.err);
r = await as(A, `update public.profiles set display_name = 'Alice2' where id = '${A}'`);
check('client can update display_name', r.ok, r.err);
r = await as(A, `update public.profiles set display_name = 'Hack' where id = '${B}' returning id`);
check('client cannot update other profile', r.ok && r.rows.length === 0, JSON.stringify(r));

// 3 body privacy
r = await as(A, `insert into public.body_profiles (user_id, height_cm) values ('${A}', 158)`);
check('body insert own', r.ok, r.err);
r = await as(A, `insert into public.weight_logs (user_id, weight_kg) values ('${A}', 60)`);
check('weight insert own', r.ok, r.err);
r = await as(B, `select * from public.body_profiles`);
check('other cannot read body', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select * from public.weight_logs`);
check('other cannot read weight', r.ok && r.rows.length === 0, JSON.stringify(r));

// 4 friends
r = await as(A, `select public.send_friend_request('bob_h') as s`);
check('A->B request pending', r.ok && r.rows[0].s === 'pending', JSON.stringify(r));
r = await as(B, `select public.send_friend_request('alice_h') as s`);
check('B->A mutual accepted', r.ok && r.rows[0].s === 'accepted', JSON.stringify(r));
r = await db.query(`select count(*)::int n from public.friendships where status='accepted'`);
check('two accepted rows', r.rows[0].n === 2);
r = await as(C, `select * from public.friendships`);
check('stranger sees no friendships', r.ok && r.rows.length === 0);
r = await as(A, `insert into public.friendships (user_id, friend_id, status) values ('${A}','${C}','accepted')`);
check('client cannot insert accepted friendship', !r.ok, JSON.stringify(r));

// 5 posts visibility
r = await as(A, `insert into public.posts (user_id, kind, visibility, caption) values ('${A}','meal','friends','珍奶') returning id`);
check('A post friends', r.ok, r.err); const postFriends = r.rows?.[0]?.id;
r = await as(A, `insert into public.posts (user_id, kind, visibility, caption) values ('${A}','meal','close_friends','秘密') returning id`);
check('A post close_friends', r.ok, r.err); const postClose = r.rows?.[0]?.id;
r = await as(B, `select id from public.posts`);
check('B sees only friends post', r.ok && r.rows.length === 1 && r.rows[0].id === postFriends, JSON.stringify(r));
r = await as(C, `select id from public.posts`);
check('C sees nothing', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select public.set_close_friend('${B}', true)`);
check('A sets B close', r.ok, r.err);
r = await as(B, `select id from public.posts`);
check('B now sees both', r.ok && r.rows.length === 2, JSON.stringify(r));

// 6 reactions + roast consent
r = await as(B, `insert into public.post_reactions (post_id, user_id, kind) values ('${postFriends}','${B}','sus')`);
check('B sus allowed (roast 1)', r.ok, r.err);
r = await as(A, `update public.profiles set roast_level = 0 where id = '${A}'`);
check('A roast 0', r.ok, r.err);
r = await as(B, `insert into public.post_reactions (post_id, user_id, kind) values ('${postClose}','${B}','sus')`);
check('B sus denied (roast 0)', !r.ok, JSON.stringify(r));
r = await as(B, `insert into public.post_reactions (post_id, user_id, kind) values ('${postClose}','${B}','like')`);
check('B like allowed', r.ok, r.err);
r = await as(C, `insert into public.post_reactions (post_id, user_id, kind) values ('${postFriends}','${C}','like')`);
check('C cannot react invisible post', !r.ok, JSON.stringify(r));
r = await as(B, `insert into public.post_comments (post_id, user_id, body) values ('${postFriends}','${B}','加油')`);
check('B comment', r.ok, r.err);

// 7 meals server-owned
r = await as(A, `insert into public.meals (user_id, slot, debt_points) values ('${A}','lunch', 0)`);
check('client cannot set debt_points', !r.ok && /permission denied/.test(r.err), r.err);
r = await as(A, `insert into public.meals (user_id, slot, note) values ('${A}','lunch','麥當勞') returning id, status`);
check('client meal insert intent', r.ok && r.rows[0].status === 'analyzing', JSON.stringify(r));
const mealId = r.rows?.[0]?.id;
r = await as(A, `update public.meals set kcal = 1 where id = '${mealId}'`);
check('client cannot update kcal', !r.ok, JSON.stringify(r));
r = await as(A, `update public.meals set brand = '假店名' where id = '${mealId}'`);
check('client cannot set meals.brand (0003)', !r.ok, JSON.stringify(r));
r = await as(B, `select * from public.meals`);
check('B cannot read A meals', r.ok && r.rows.length === 0);

// 8 presence fuzz
r = await as(A, `insert into public.presence (user_id, lat, lng, expires_at) values ('${A}', 25.067123, 121.520987, now() + interval '5 hours') returning lat, lng, (expires_at <= now() + interval '2 hours 1 minute') as capped`);
check('presence fuzz', r.ok && Number(r.rows[0].lat) === 25.068 && Number(r.rows[0].lng) === 121.521 && r.rows[0].capped, JSON.stringify(r));
r = await as(B, `select lat from public.presence`);
check('friend sees presence', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(C, `select lat from public.presence`);
check('stranger cannot see presence', r.ok && r.rows.length === 0, JSON.stringify(r));

// 9 events
r = await as(C, `insert into public.events (host_id, sport, starts_at, place_name, capacity, visibility) values ('${C}','羽球', now() + interval '1 day','大同大學體育館', 2, 'public') returning id`);
check('C public event', r.ok, r.err); const pubEv = r.rows?.[0]?.id;
r = await as(A, `select id from public.events`);
check('A sees public event', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(A, `select public.join_event('${pubEv}')`);
check('A joins', r.ok, r.err);
r = await as(B, `select public.join_event('${pubEv}')`);
check('B blocked by capacity', !r.ok && /full/.test(r.err), JSON.stringify(r));
r = await as(A, `insert into public.events (host_id, sport, starts_at, place_name, capacity) values ('${A}','慢跑', now() + interval '1 day','操場', 5) returning id`);
check('A friends event', r.ok, r.err);
r = await as(B, `select id from public.events`);
check('B sees A friends event + public', r.ok && r.rows.length === 2, JSON.stringify(r));
r = await as(C, `select id from public.events`);
check('C sees only own public', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(B, `select * from public.event_members`);
check('event_members readable without recursion', r.ok, r.err);
r = await as(A, `insert into public.event_members (event_id, user_id) values ('${pubEv}','${A}')`);
check('client cannot insert event_members directly', !r.ok, JSON.stringify(r));

// 10 leaderboard
r = await as(A, `insert into public.activity_daily (user_id, day, steps, source) values ('${A}', (now() at time zone 'Asia/Taipei')::date, 5000, 'demo')`);
check('A activity', r.ok, r.err);
r = await as(B, `insert into public.activity_daily (user_id, day, steps, source) values ('${B}', (now() at time zone 'Asia/Taipei')::date, 8000, 'demo')`);
check('B activity', r.ok, r.err);
r = await as(A, `select * from public.weekly_board('steps')`);
check('weekly steps board', r.ok && r.rows.length === 2 && r.rows[0].display_name === 'Bob' && Number(r.rows[0].rank) === 1, JSON.stringify(r));
r = await as(A, `select * from public.weekly_board('puff')`);
check('puff board empty when nobody opts in', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `update public.profiles set join_puff_board = true where id = '${B}'`);
r = await as(A, `select * from public.weekly_board('puff')`);
check('puff board shows opt-in only', r.ok && r.rows.length === 1 && r.rows[0].display_name === 'Bob', JSON.stringify(r));

// 11 game_state visibility（0013：只有本人讀得到；好友只能透過 friends_puff() 看膨脹級數）
await db.exec(`update public.game_state set debt_points = 7, puff_level = 2 where user_id = '${A}'`);
r = await as(B, `select user_id, debt_points from public.game_state`);
check('B sees only own game_state (no friend debt_points)', r.ok && r.rows.length === 1 && r.rows[0].user_id === B, JSON.stringify(r));
r = await as(C, `select user_id from public.game_state`);
check('C sees only own game_state', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(B, `select * from public.friends_puff()`);
check('friends_puff: B sees A puff level only', r.ok && r.rows.length === 1 && r.rows[0].user_id === A && r.rows[0].puff_level === 2 && Object.keys(r.rows[0]).sort().join() === 'puff_level,user_id', JSON.stringify(r));
r = await as(C, `select * from public.friends_puff()`);
check('friends_puff: non-friend C sees nobody', r.ok && r.rows.length === 0, JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = false where id = '${B}'`);
r = await as(A, `select * from public.friends_puff()`);
check('friends_puff: B share_puff off -> A sees nobody', r.ok && r.rows.length === 0, JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = true where id = '${B}'`);
r = await as(A, `update public.profiles set share_puff = false where id = '${A}'`);
r = await as(B, `select * from public.friends_puff()`);
check('friends_puff: empty after A turns share_puff off', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select user_id from public.game_state`);
check('B cannot see A after share_puff off', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await (async () => { await db.exec('begin'); try { await db.exec(`set local role anon`); await db.query(`select * from public.friends_puff()`); return { ok: true }; } catch (e) { return { ok: false, err: e.message }; } finally { await db.exec('rollback'); } })();
check('friends_puff: anon cannot call', !r.ok, JSON.stringify(r));
r = await as(A, `update public.game_state set debt_points = 0`);
check('client cannot write game_state', !r.ok, JSON.stringify(r));

// 12 decay
await db.exec(`update public.game_state set debt_points = 7, puff_level = 2 where user_id = '${A}'`);
await db.exec(`select private.apply_daily_debt_decay()`);
r = await db.query(`select debt_points, puff_level from public.game_state where user_id = '${A}'`);
check('decay 7 -> 3, puff 1', r.rows[0].debt_points === 3 && r.rows[0].puff_level === 1, JSON.stringify(r.rows));
r = await db.query(`select delta from public.debt_ledger where user_id = '${A}' and reason='daily_decay'`);
check('decay ledger -4', r.rows[0].delta === -4, JSON.stringify(r.rows));
r = await as(A, `select private.apply_daily_debt_decay()`);
check('client cannot run decay', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));

// 13 storage
r = await as(A, `insert into storage.objects (bucket_id, name) values ('meal-photos', '${A}/m1.jpg')`);
check('A uploads own folder', r.ok, r.err);
r = await as(A, `insert into storage.objects (bucket_id, name) values ('meal-photos', '${B}/evil.jpg')`);
check('A cannot upload to B folder', !r.ok, JSON.stringify(r));
r = await as(B, `select name from storage.objects`);
check('B cannot read A photo yet', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `insert into public.posts (user_id, kind, visibility, media_bucket, media_path, media_type) values ('${A}','meal','friends','meal-photos','${A}/m1.jpg','image')`);
check('A shares photo post', r.ok, r.err);
r = await as(B, `select name from storage.objects`);
check('B reads A photo via visible post', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(C, `select name from storage.objects`);
check('C cannot read A photo', r.ok && r.rows.length === 0, JSON.stringify(r));

// 13b feed_page + post_badge（0004）：沿用貼文 RLS、徽章只給看得見膨脹狀態的好友
r = await as(B, `select id, reactions, my_reactions, comment_count from public.feed_page()`);
check('feed: B sees A posts via feed_page', r.ok && r.rows.length === 3, JSON.stringify(r));
const fp = r.rows?.find((x) => x.id === postFriends);
check('feed: counts and my reactions', fp && fp.comment_count === 1 && fp.reactions.sus === 1 && fp.my_reactions.includes('sus'), JSON.stringify(fp));
r = await as(C, `select id from public.feed_page()`);
check('feed: stranger C sees nothing', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select id, created_at from public.feed_page(null, 1)`);
check('feed: page size', r.ok && r.rows.length === 1, JSON.stringify(r));
const firstId = r.rows?.[0]?.id;
const cursor = new Date(r.rows?.[0]?.created_at).toISOString();
r = await as(B, `select id from public.feed_page('${cursor}'::timestamptz, 20)`);
check('feed: next page continues after cursor', r.ok && r.rows.length === 2 && !r.rows.some((x) => x.id === firstId), JSON.stringify(r));
r = await as(A, `insert into public.posts (user_id, kind, visibility, meal_id, badge) values ('${A}','meal','friends','${mealId}','repaid') returning id`);
check('A shares meal post', r.ok, r.err); const mealPost = r.rows?.[0]?.id;
await db.exec(`insert into public.tasks (user_id, kind, title, target, repay_points, status, source_meal_id, accepted_at, deadline_at) values ('${A}','steps','走路','{"steps":4000}', 4, 'accepted', '${mealId}', now(), now() + interval '12 hours')`);
r = await as(A, `select badge from public.feed_page() where id = '${mealPost}'`);
check('badge: owner sees repaying (stored value ignored)', r.ok && r.rows[0]?.badge === 'repaying', JSON.stringify(r));
r = await as(B, `select badge from public.feed_page() where id = '${mealPost}'`);
check('badge: hidden from friend while share_puff off', r.ok && r.rows.length === 1 && r.rows[0].badge === null, JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = true where id = '${A}'`);
r = await as(B, `select badge from public.feed_page() where id = '${mealPost}'`);
check('badge: friend sees repaying when share_puff on', r.ok && r.rows[0]?.badge === 'repaying', JSON.stringify(r));
await db.exec(`update public.tasks set status = 'completed', completed_at = now() where source_meal_id = '${mealId}'`);
r = await as(B, `select badge from public.feed_page() where id = '${mealPost}'`);
check('badge: repaid after completion', r.ok && r.rows[0]?.badge === 'repaid', JSON.stringify(r));
r = await as(C, `select private.post_badge('${A}', '${mealId}', null, null) as b`);
check('badge: stranger probing gets null', r.ok && r.rows[0].b === null, JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = false where id = '${A}'`);

// 14 invites
r = await as(A, `insert into public.invites (from_user, to_user, kind) values ('${A}','${B}','move_together')`);
check('A invites friend B', r.ok, r.err);
r = await as(A, `insert into public.invites (from_user, to_user, kind) values ('${A}','${C}','move_together')`);
check('A cannot invite stranger C', !r.ok, JSON.stringify(r));

// 14b duo + inbox（0005）
await db.exec(`insert into public.tasks (id, user_id, kind, title, target, repay_points, status, accepted_at, deadline_at) values ('44444444-4444-4444-4444-444444444444','${A}','steps','走路','{"steps":4000}', 4, 'accepted', now(), now() + interval '12 hours')`);
r = await as(A, `update public.tasks set pair_task_id = null where user_id = '${A}'`);
check('client cannot write tasks.pair_task_id', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(A, `insert into public.invites (from_user, to_user, kind, task_id) values ('${A}','${B}','move_together','44444444-4444-4444-4444-444444444444')`);
check('A invites B to move together with a task', r.ok, r.err);
r = await as(B, `select from_name, task_kind, task_points, task_open from public.my_invites() where task_kind is not null`);
check('my_invites: B sees the task summary', r.ok && r.rows.length === 1 && r.rows[0].task_kind === 'steps' && r.rows[0].task_points === 4 && r.rows[0].task_open === true, JSON.stringify(r));
r = await as(C, `select id from public.my_invites()`);
check('my_invites: stranger sees nothing', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select * from public.tasks where id = '44444444-4444-4444-4444-444444444444'`);
check('invitee cannot read the task before accepting', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select kind, reaction, actor_name from public.inbox_activity()`);
check('inbox_activity: A sees B reactions and comment', r.ok && r.rows.length >= 3 && r.rows.every((x) => x.actor_name === 'Bob'), JSON.stringify(r));
r = await as(B, `select kind from public.inbox_activity()`);
check('inbox_activity: B has nothing on own posts', r.ok && r.rows.length === 0, JSON.stringify(r));

// 15 blocks
r = await as(B, `insert into public.blocks (blocker, blocked) values ('${B}','${A}')`);
check('B blocks A', r.ok, r.err);
r = await as(B, `select id from public.posts where user_id = '${A}'`);
check('blocked: B no longer sees A posts', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select id from public.my_invites()`);
check('blocked: invites from A disappear', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select kind from public.inbox_activity()`);
check('blocked: A no longer sees B activity', r.ok && r.rows.length === 0, JSON.stringify(r));

// 15b safety R1（0006）：雙向封鎖搜尋／留言反應隱藏／原子清好友／單日債防護／膨脹榜不洩債點／體重安全
r = await db.query(`select count(*)::int n from public.friendships where (user_id='${A}' and friend_id='${B}') or (user_id='${B}' and friend_id='${A}')`);
check('r1: block trigger atomically removes friendships', r.rows[0].n === 0, JSON.stringify(r.rows));
r = await db.query(`select count(*)::int n from public.invites where from_user='${A}' and to_user='${B}' and status='pending'`);
check('r1: block trigger expires pending invites', r.rows[0].n === 0, JSON.stringify(r.rows));
r = await as(A, `select id from public.find_user_by_handle('bob_h')`);
check('r1: blocked user A cannot find blocker B', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select id from public.find_user_by_handle('alice_h')`);
check('r1: blocker B cannot find blocked A', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select handle from public.find_user_by_handle('carol_h')`);
check('r1: non-blocked handle still searchable', r.ok && r.rows.length === 1 && r.rows[0].handle === 'carol_h', JSON.stringify(r));
r = await as(A, `select id from public.post_comments where post_id = '${postFriends}'`);
check('r1: blocked user B comments hidden on A post', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select kind from public.post_reactions where post_id = '${postFriends}'`);
check('r1: blocked user B reactions hidden on A post', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select comment_count, reactions from public.feed_page() where id = '${postFriends}'`);
check('r1: feed_page excludes blocked counts', r.ok && r.rows[0]?.comment_count === 0 && Object.keys(r.rows[0]?.reactions ?? {}).length === 0, JSON.stringify(r));
await db.exec(`insert into public.tasks (id, user_id, partner_id, kind, title, target, repay_points, status, accepted_at, deadline_at) values ('55555555-5555-5555-5555-555555555555','${A}','${B}','steps','走路','{"steps":2000}', 2, 'accepted', now(), now() + interval '6 hours')`);
r = await as(B, `select id from public.tasks where id = '55555555-5555-5555-5555-555555555555'`);
check('r1: blocked partner cannot read task', r.ok && r.rows.length === 0, JSON.stringify(r));
await db.exec(`insert into public.friendships (user_id, friend_id, status) values ('${A}','${B}','pending')`);
r = await as(B, `select public.accept_friend_request('${A}')`);
check('r1: accept_friend_request rejects blocked user', !r.ok && /unavailable/.test(r.err), JSON.stringify(r));
await db.exec(`delete from public.friendships where user_id='${A}' and friend_id='${B}'`);
await db.exec(`update public.game_state set debt_points = 7, puff_level = 2 where user_id = '${B}'`);
r = await as(B, `select score from public.weekly_board('puff') where user_id = '${B}'`);
check('r1: puff board exposes puff_level only (no debt_points)', r.ok && Number(r.rows[0]?.score) === 200, JSON.stringify(r));
r = await as(A, `update public.meals set eaten_at = now() - interval '2 days' where id = '${mealId}'`);
check('r1: client cannot update meals.eaten_at', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(A, `update public.meals set slot = 'dinner' where id = '${mealId}'`);
check('r1: client can still update meals.slot', r.ok, r.err);
r = await as(A, `update public.body_profiles set target_weight_kg = 40 where user_id = '${A}'`);
check('r1: target_weight_kg below BMI 18.5 rejected', !r.ok, JSON.stringify(r));
await db.exec(`update public.game_state set debt_points = 6, puff_level = 2 where user_id = '${A}'`);
r = await as(A, `insert into public.weight_logs (user_id, weight_kg) values ('${A}', 44)`);
check('r1: weight log BMI < 18.5 succeeds', r.ok, r.err);
r = await db.query(`select debt_points, puff_level from public.game_state where user_id = '${A}'`);
check('r1: entering energy mode clears existing debt', r.rows[0].debt_points === 0 && r.rows[0].puff_level === 0, JSON.stringify(r.rows));
r = await as(B, `insert into public.presence (user_id, lat, lng, expires_at) values ('${B}', 25.067, 121.521, now() + interval '3 hours') returning (expires_at <= now() + interval '61 minutes') as capped60`);
check('r1: presence expires_at capped at 60 minutes', r.ok && r.rows[0]?.capped60 === true, JSON.stringify(r));

r = await as(B, `select public.send_friend_request('carol_h') as s`);
check('B -> C request', r.ok, r.err);
r = await as(C, `select public.accept_friend_request('${B}')`);
check('r1: C accepts B', r.ok, r.err);
r = await as(C, `insert into public.invites (from_user, to_user, kind) values ('${C}','${B}','move_together')`);
check('r1: C invites B', r.ok, r.err);
r = await as(C, `select public.remove_friend('${B}')`);
check('r1: C unfriends B (without block)', r.ok, r.err);
r = await as(B, `select id from public.my_invites() where from_id = '${C}'`);
check('r1: unfriended C invite hidden from my_invites', r.ok && r.rows.length === 0, JSON.stringify(r));

// 15c radar（0008）：今日步數、不能寫大卡、關分享立即消失、過期與陌生人看不到
r = await as(C, `select public.send_friend_request('bob_h') as s`);
check('radar: C -> B request', r.ok, r.err);
r = await as(B, `select public.accept_friend_request('${C}')`);
check('radar: B accepts C', r.ok, r.err);
r = await as(B, `insert into public.presence (user_id, lat, lng, status, today_steps, expires_at) values ('${B}', 25.0601, 121.5302, 'want_move', 6400, now() + interval '30 minutes') on conflict (user_id) do update set user_id = excluded.user_id, lat = excluded.lat, lng = excluded.lng, status = excluded.status, today_steps = excluded.today_steps, expires_at = excluded.expires_at returning lat, lng, today_steps`);
check('radar: upsert with today_steps (fuzzed)', r.ok && Number(r.rows[0]?.lat) === 25.059 && Number(r.rows[0]?.lng) === 121.53 && r.rows[0]?.today_steps === 6400, JSON.stringify(r));
r = await as(C, `select status, today_steps from public.presence where user_id = '${B}'`);
check('radar: friend reads status and steps', r.ok && r.rows.length === 1 && r.rows[0].status === 'want_move' && r.rows[0].today_steps === 6400, JSON.stringify(r));
r = await as(B, `update public.presence set today_active_kcal = 300 where user_id = '${B}'`);
check('radar: client cannot write today_active_kcal (update)', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(B, `delete from public.presence where user_id = '${B}'`);
check('radar: owner can stop sharing', r.ok, r.err);
r = await as(B, `insert into public.presence (user_id, lat, lng, today_active_kcal, expires_at) values ('${B}', 25.06, 121.53, 300, now() + interval '30 minutes')`);
check('radar: client cannot write today_active_kcal (insert)', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(C, `select user_id from public.presence where user_id = '${B}'`);
check('radar: stopped sharing disappears for friends', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `insert into public.presence (user_id, lat, lng, today_steps, expires_at) values ('${B}', 25.06, 121.53, -1, now() + interval '30 minutes')`);
check('radar: negative steps rejected', !r.ok, JSON.stringify(r));
r = await as(B, `insert into public.presence (user_id, lat, lng, expires_at) values ('${B}', 25.06, 121.53, now() - interval '1 minute')`);
check('radar: expired row can be written by owner', r.ok, r.err);
r = await as(C, `select user_id from public.presence where user_id = '${B}'`);
check('radar: expired presence hidden from friends', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `update public.presence set expires_at = now() + interval '30 minutes' where user_id = '${B}'`);
check('radar: owner extends sharing', r.ok, r.err);
r = await as(A, `select user_id from public.presence where user_id = '${B}'`);
check('radar: blocked non-friend sees nothing', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `update public.presence set user_id = '${C}' where user_id = '${B}'`);
check('radar: cannot move presence to another user', !r.ok, JSON.stringify(r));

// 15d proof media（0009）：post-media 單檔 5 MB、只收照片與影片；meal-photos 不受影響
r = await db.query(`select id, file_size_limit, allowed_mime_types from storage.buckets order by id`);
check('proof: post-media capped at 5 MB with image/video types', r.rows.find((b) => b.id === 'post-media')?.file_size_limit == 5242880 && r.rows.find((b) => b.id === 'post-media')?.allowed_mime_types?.includes('video/mp4'), JSON.stringify(r.rows));
check('proof: meal-photos bucket unchanged', r.rows.find((b) => b.id === 'meal-photos')?.file_size_limit == null, JSON.stringify(r.rows));

// 15e event photo（0010）：團體照貼文綁活動；EXP 只有伺服器能發
r = await as(B, `insert into public.events (host_id, sport, starts_at, place_name, capacity) values ('${B}','walking', now() - interval '1 hour','大同大學操場', 4) returning id`);
check('event: host creates an event', r.ok, r.err); const photoEv = r.rows?.[0]?.id;
r = await as(B, `insert into public.posts (user_id, kind, visibility, media_bucket, media_path, media_type, event_id) values ('${B}','event_photo','friends','post-media','${B}/group.jpg','image','${photoEv}') returning id`);
check('event: member posts an event_photo linked to the event', r.ok, r.err);
r = await as(C, `select kind, event_id from public.posts where kind = 'event_photo'`);
check('event: friend sees the group photo post', r.ok && r.rows.length === 1 && r.rows[0].event_id === photoEv, JSON.stringify(r));
r = await as(B, `insert into public.exp_ledger (user_id, amount, reason, ref_id) values ('${B}', 25, 'event_joined', '${photoEv}')`);
check('event: client cannot award event_joined EXP', !r.ok, JSON.stringify(r));
r = await as(B, `update public.events set status = 'cancelled' where id = '${photoEv}'`);
check('event: host can cancel', r.ok, r.err);
r = await as(C, `update public.events set status = 'open' where id = '${photoEv}' returning id`);
check('event: non-host cannot change the event', r.ok && r.rows.length === 0, JSON.stringify(r));

// 15f 圍觀＋加油（0011）：B、C 是好友；A 和 B 互相封鎖（15 blocks）。只露種類與百分比、上限 3 次
await db.exec(`update public.profiles set share_puff = true where id in ('${B}','${C}')`);
const cheerTask = '66666666-6666-6666-6666-666666666666';
const swapTask = '77777777-7777-7777-7777-777777777777';
const cTask = '88888888-8888-8888-8888-888888888888';
await db.exec(`insert into public.tasks (id, user_id, kind, title, target, progress, repay_points, status, accepted_at, deadline_at) values
  ('${cheerTask}','${B}','steps','走路','{"steps":4000}','{"steps":1000}', 4, 'accepted', now(), now() + interval '6 hours'),
  ('${swapTask}','${B}','meal_swap','加青菜','{"swaps":2}','{}', 2, 'accepted', now() - interval '1 minute', now() + interval '6 hours'),
  ('${cTask}','${C}','stairs','爬樓梯','{"floors":5}','{"floors":5}', 2, 'accepted', now(), now() + interval '6 hours')`);
r = await as(C, `select * from public.watching_friends()`);
check('cheer: friend sees active move task with percent only (10% steps)', r.ok && r.rows.length === 1 && r.rows[0].task_id === cheerTask && r.rows[0].percent === 20 && r.rows[0].kind === 'steps' && !('target' in r.rows[0]) && !('repay_points' in r.rows[0]), JSON.stringify(r));
check('cheer: meal_swap is not listed', r.ok && r.rows.every((x) => x.task_id !== swapTask), JSON.stringify(r));
r = await as(B, `select * from public.watching_friends()`);
check('cheer: C stairs task listed for B (100% capped)', r.ok && r.rows.length === 1 && r.rows[0].percent === 100, JSON.stringify(r));
r = await db.query(`select private.task_percent('steps', '{"steps":4000}', '{"steps":3999}') a, private.task_percent('steps', '{"steps":4000}', '{"steps":4000}') b, private.task_percent('home_workout', '{"sets":3}', '{"sets":2}') c, private.task_percent('steps', '{"steps":0}', '{"steps":10}') d`);
check('cheer: percent floors to 10% steps, 100 only when done', JSON.stringify(r.rows[0]) === JSON.stringify({ a: 90, b: 100, c: 60, d: 0 }), JSON.stringify(r.rows));
r = await as(A, `select * from public.watching_friends()`);
check('cheer: blocked non-friend sees nobody', r.ok && r.rows.length === 0, JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = false where id = '${B}'`);
r = await as(C, `select * from public.watching_friends()`);
check('cheer: share_puff off hides the task', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(C, `select * from public.watch_task('${cheerTask}')`);
check('cheer: share_puff off blocks watch_task', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = true where id = '${B}'`);
r = await as(C, `select * from public.watch_task('${cheerTask}')`);
check('cheer: friend opens watch page (watchers 1)', r.ok && r.rows[0]?.watchers === 1 && r.rows[0]?.my_cheers === 0, JSON.stringify(r));
r = await as(A, `select * from public.watch_task('${cheerTask}')`);
check('cheer: blocked user cannot watch', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
r = await as(C, `select id from public.tasks where id = '${cheerTask}'`);
check('cheer: watching does not open the tasks table', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select * from public.watch_task('${cTask}')`);
check('cheer: unblocked stranger cannot watch', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
r = await as(A, `select public.send_cheer('${cTask}', 'fire')`);
check('cheer: unblocked stranger cannot cheer', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
r = await as(C, `select * from public.watch_task('${swapTask}')`);
check('cheer: friend cannot open a meal_swap task', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
r = await as(C, `select private.can_watch_task('${cheerTask}', '${C}')`);
check('cheer: can_watch_task is not callable by clients', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
const before = (await db.query(`select p.exp, p.level, g.debt_points, g.puff_level, k.status, k.progress::text pr from public.profiles p join public.game_state g on g.user_id = p.id join public.tasks k on k.user_id = p.id where p.id = '${B}' and k.id = '${cheerTask}'`)).rows[0];
const sent = [];
for (const k of ['fire', 'clap', 'muscle']) {
  r = await as(C, `select public.send_cheer('${cheerTask}', '${k}') as left`);
  sent.push(r.ok ? r.rows[0].left : r.err);
}
check('cheer: three cheers leave 2, 1, 0', JSON.stringify(sent) === '[2,1,0]', JSON.stringify(sent));
r = await as(C, `select public.send_cheer('${cheerTask}', 'fire')`);
check('cheer: fourth cheer hits the limit', !r.ok && /cheer_limit/.test(r.err), JSON.stringify(r));
r = await as(C, `select public.send_cheer('${cTask}', 'fire')`);
check('cheer: cannot cheer own task', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
r = await as(A, `select public.send_cheer('${cheerTask}', 'fire')`);
check('cheer: blocked user cannot cheer', !r.ok && /not_watchable/.test(r.err), JSON.stringify(r));
r = await as(C, `insert into public.task_cheers (task_id, from_user, to_user, kind) values ('${cheerTask}','${C}','${B}','fire')`);
check('cheer: client cannot insert cheers directly', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(C, `insert into public.task_watchers (task_id, watcher, owner) values ('${cTask}','${B}','${C}')`);
check('cheer: client cannot insert watchers directly', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(B, `select kind from public.task_cheers where task_id = '${cheerTask}'`);
check('cheer: owner reads received cheers', r.ok && r.rows.length === 3, JSON.stringify(r));
r = await as(A, `select id from public.task_cheers`);
check('cheer: outsider reads no cheers', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select kind, display_name, cheer from public.task_audience('${cheerTask}')`);
check('cheer: owner audience = 1 watcher + 3 cheers', r.ok && r.rows.filter((x) => x.kind === 'watch').length === 1 && r.rows.filter((x) => x.kind === 'cheer').length === 3 && r.rows.every((x) => x.display_name === 'Carol'), JSON.stringify(r));
r = await as(C, `select * from public.task_audience('${cheerTask}')`);
check('cheer: non-owner gets empty audience', r.ok && r.rows.length === 0, JSON.stringify(r));
const after = (await db.query(`select p.exp, p.level, g.debt_points, g.puff_level, k.status, k.progress::text pr from public.profiles p join public.game_state g on g.user_id = p.id join public.tasks k on k.user_id = p.id where p.id = '${B}' and k.id = '${cheerTask}'`)).rows[0];
check('cheer: cheers do not change EXP, level, debt, puff or the task', before !== undefined && JSON.stringify(before) === JSON.stringify(after) && (await db.query(`select count(*)::int n from public.exp_ledger where ref_id = '${cheerTask}'`)).rows[0].n === 0, JSON.stringify({ before, after }));
await db.exec(`update public.profiles set share_puff = false where id = '${B}'`);
r = await as(B, `select * from public.task_audience('${cheerTask}')`);
check('cheer: owner with share_puff off gets empty audience', r.ok && r.rows.length === 0, JSON.stringify(r));
await db.exec(`update public.profiles set share_puff = true where id = '${B}'`);
await db.exec(`update public.tasks set deadline_at = now() - interval '1 minute' where id = '${cheerTask}'`);
r = await as(C, `select * from public.watching_friends()`);
check('cheer: expired task disappears', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select * from public.task_audience('${cheerTask}')`);
check('cheer: expired task has no audience', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select * from public.watch_task('${cTask}')`);
check('cheer: B watches C stairs task', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(C, `select kind from public.task_audience('${cTask}')`);
check('cheer: C sees B watching', r.ok && r.rows.length === 1 && r.rows[0].kind === 'watch', JSON.stringify(r));
await db.exec(`delete from public.friendships where (user_id='${B}' and friend_id='${C}') or (user_id='${C}' and friend_id='${B}')`);
r = await as(C, `select * from public.task_audience('${cTask}')`);
check('cheer: after unfriending the watcher is no longer listed', r.ok && r.rows.length === 0, JSON.stringify(r));
await db.exec(`update public.task_watchers set last_seen = now() - interval '2 days' where task_id = '${cTask}'`);
r = await db.query(`select private.cleanup_task_watchers() as n`);
check('cheer: cleanup removes watcher rows older than 1 day', r.rows[0].n === 1 && (await db.query(`select count(*)::int n from public.task_watchers where task_id = '${cTask}'`)).rows[0].n === 0, JSON.stringify(r.rows));

// 15g F09 揪團可見範圍與封鎖（12/04 回饋）：B 封鎖了 A（15 blocks）；到這裡沒有任何好友關係
r = await as(B, `insert into public.events (host_id, sport, starts_at, place_name, capacity, visibility) values ('${B}','慢跑', now() + interval '1 day','大同大學操場', 6, 'public') returning id`);
check('f09: blocker B hosts a public event', r.ok, r.err); const blockerEv = r.rows?.[0]?.id;
r = await as(A, `insert into public.events (host_id, sport, starts_at, place_name, capacity, visibility) values ('${A}','散步', now() + interval '1 day','大同大學操場', 6, 'public') returning id`);
check('f09: blocked A hosts a public event', r.ok, r.err); const blockedEv = r.rows?.[0]?.id;
r = await as(A, `select id from public.events where id = '${blockerEv}'`);
check('f09: blocked user cannot see the blocker’s public event', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select id from public.events where id = '${blockedEv}'`);
check('f09: blocker cannot see the blocked user’s public event (both ways)', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select public.join_event('${blockerEv}')`);
check('f09: blocked user cannot join the blocker’s event', !r.ok && /event not found/.test(r.err), JSON.stringify(r));
r = await as(B, `select public.join_event('${blockedEv}')`);
check('f09: blocker cannot join the blocked user’s event', !r.ok && /event not found/.test(r.err), JSON.stringify(r));
r = await as(A, `select user_id from public.event_members where event_id = '${blockerEv}'`);
check('f09: blocked user cannot read the blocker’s event members', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(C, `select id from public.events where id in ('${blockerEv}','${blockedEv}')`);
check('f09: unblocked stranger C sees both public events', r.ok && r.rows.length === 2, JSON.stringify(r));
r = await as(C, `insert into public.events (host_id, sport, starts_at, place_name, capacity, visibility) values ('${C}','瑜伽', now() + interval '1 day','中山運動中心', 6, 'friends') returning id`);
check('f09: C hosts a friends-only event', r.ok, r.err); const cFriendsEv = r.rows?.[0]?.id;
r = await as(A, `select id from public.events where id = '${cFriendsEv}'`);
check('f09: stranger cannot see a friends-only event', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select public.join_event('${cFriendsEv}')`);
check('f09: stranger cannot join a friends-only event', !r.ok && /event not found/.test(r.err), JSON.stringify(r));
r = await as(A, `select user_id from public.event_members where event_id = '${cFriendsEv}'`);
check('f09: stranger cannot read a friends-only event’s members', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select public.send_friend_request('carol_h') as s`);
r = await as(C, `select public.accept_friend_request('${B}')`);
check('f09: B and C are friends again', r.ok, r.err);
r = await as(B, `select id from public.events where id = '${cFriendsEv}'`);
check('f09: friend sees the friends-only event', r.ok && r.rows.length === 1, JSON.stringify(r));

// 15h F10 雙人邀請（12/04 回饋）：B、C 是好友。接受、建立夥伴任務、發 EXP 都只能走 Edge Function
const bDuoTask = '99999999-9999-9999-9999-999999999999';
await db.exec(`insert into public.tasks (id, user_id, kind, title, target, repay_points, status, accepted_at, deadline_at) values ('${bDuoTask}','${B}','steps','走路','{"steps":3000}', 3, 'accepted', now(), now() + interval '6 hours')`);
r = await as(B, `insert into public.invites (from_user, to_user, kind, task_id) values ('${B}','${C}','move_together','${bDuoTask}') returning id`);
check('f10: B invites friend C with a task', r.ok, r.err); const duoInvite = r.rows?.[0]?.id;
r = await as(C, `select task_kind, task_points, task_open from public.my_invites() where id = '${duoInvite}'`);
check('f10: C sees the invite with the task summary', r.ok && r.rows[0]?.task_kind === 'steps' && r.rows[0]?.task_points === 3 && r.rows[0]?.task_open === true, JSON.stringify(r));
r = await as(C, `update public.invites set status = 'accepted' where id = '${duoInvite}'`);
check('f10: invitee cannot accept by writing invites.status', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(C, `insert into public.tasks (user_id, partner_id, pair_task_id, kind, title, target, repay_points, status) values ('${C}','${B}','${bDuoTask}','steps','走路','{"steps":3000}', 3, 'accepted')`);
check('f10: invitee cannot create the paired task directly', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(C, `insert into public.exp_ledger (user_id, amount, reason, ref_id) values ('${C}', 30, 'duo_bonus', '${bDuoTask}')`);
check('f10: client cannot award duo_bonus EXP', !r.ok, JSON.stringify(r));
r = await as(B, `update public.tasks set status = 'completed' where id = '${bDuoTask}'`);
check('f10: inviter cannot complete the task directly', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await as(C, `select id from public.tasks where id = '${bDuoTask}'`);
check('f10: invitee still cannot read the inviter’s task', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `insert into public.invites (from_user, to_user, kind, task_id) values ('${B}','${C}','move_together','44444444-4444-4444-4444-444444444444') returning id`);
check('f10: an invite pointing at someone else’s task can be inserted', r.ok, r.err); const spoofInvite = r.rows?.[0]?.id;
r = await as(C, `select task_kind, task_points, task_open from public.my_invites() where id = '${spoofInvite}'`);
check('f10: …but my_invites leaks nothing about that task', r.ok && r.rows.length === 1 && r.rows[0].task_kind === null && r.rows[0].task_points === null && r.rows[0].task_open === false, JSON.stringify(r));
r = await as(B, `insert into public.invites (from_user, to_user, kind) values ('${B}','${A}','move_together')`);
check('f10: cannot invite someone across a block', !r.ok, JSON.stringify(r));

r = await as(C, `select public.remove_friend('${B}')`);
check('f09: C unfriends B', r.ok, r.err);
r = await as(B, `select id from public.events where id = '${cFriendsEv}'`);
check('f09: after unfriending, the friends-only event disappears', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(C, `select id from public.my_invites() where id = '${duoInvite}'`);
check('f10: after unfriending, the pending invite disappears', r.ok && r.rows.length === 0, JSON.stringify(r));

// 15i F09 B1（0015）：已經加入的活動，封鎖後雙方都看不到對方主辦的活動與對方這個參加者；解除封鎖後恢復
const nameOf = (rows) => rows.map((x) => (x.user_id === A ? 'A' : x.user_id === B ? 'B' : 'C')).sort().join();
r = await as(B, `delete from public.blocks where blocker = '${B}' and blocked = '${A}'`);
check('b1: B unblocks A', r.ok, r.err);
r = await as(B, `insert into public.events (host_id, sport, starts_at, place_name, capacity, visibility) values ('${B}','慢跑', now() + interval '1 day','大同大學操場', 6, 'public') returning id`);
const bHosted = r.rows?.[0]?.id;
r = await as(C, `insert into public.events (host_id, sport, starts_at, place_name, capacity, visibility) values ('${C}','羽球', now() + interval '1 day','大同大學體育館', 6, 'public') returning id`);
const cHosted = r.rows?.[0]?.id;
for (const [u, ev] of [[A, bHosted], [C, bHosted], [A, cHosted], [B, cHosted]]) {
  r = await as(u, `select public.join_event('${ev}')`);
  if (!r.ok) check('b1: setup join', false, r.err);
}
r = await as(A, `select user_id from public.event_members where event_id = '${bHosted}'`);
check('b1: before the block A sees B, C in B’s event', r.ok && nameOf(r.rows) === 'A,B,C', JSON.stringify(r));
r = await as(B, `insert into public.blocks (blocker, blocked) values ('${B}','${A}')`);
check('b1: B blocks A again', r.ok, r.err);
r = await as(A, `select id from public.events where id = '${bHosted}'`);
check('b1: blocked member no longer sees the blocker’s event', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(A, `select user_id from public.event_members where event_id = '${bHosted}'`);
check('b1: blocked member cannot read that event’s members', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await as(B, `select user_id from public.event_members where event_id = '${bHosted}'`);
check('b1: host no longer sees the blocked member', r.ok && nameOf(r.rows) === 'B,C', JSON.stringify(r));
r = await as(A, `select public.join_event('${bHosted}')`);
check('b1: blocked member cannot rejoin', !r.ok && /event not found/.test(r.err), JSON.stringify(r));
r = await as(A, `select id from public.events where id = '${cHosted}'`);
check('b1: third-party event stays visible', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(A, `select user_id from public.event_members where event_id = '${cHosted}'`);
check('b1: third-party event hides the blocker from A', r.ok && nameOf(r.rows) === 'A,C', JSON.stringify(r));
r = await as(B, `select user_id from public.event_members where event_id = '${cHosted}'`);
check('b1: third-party event hides A from the blocker', r.ok && nameOf(r.rows) === 'B,C', JSON.stringify(r));
r = await as(C, `select user_id from public.event_members where event_id = '${cHosted}'`);
check('b1: uninvolved host still sees everyone', r.ok && nameOf(r.rows) === 'A,B,C', JSON.stringify(r));
r = await db.query(`select count(*)::int n from public.event_members where event_id = '${bHosted}' and user_id = '${A}'`);
check('b1: membership is kept (hidden, not deleted)', r.rows[0].n === 1, JSON.stringify(r.rows));
r = await as(B, `delete from public.blocks where blocker = '${B}' and blocked = '${A}'`);
check('b1: B unblocks A', r.ok, r.err);
r = await as(A, `select id from public.events where id = '${bHosted}'`);
check('b1: after unblocking A sees the event again', r.ok && r.rows.length === 1, JSON.stringify(r));
r = await as(B, `select user_id from public.event_members where event_id = '${bHosted}'`);
check('b1: after unblocking the host sees A again', r.ok && nameOf(r.rows) === 'A,B,C', JSON.stringify(r));
r = await as(A, `select user_id from public.event_members where event_id = '${cHosted}'`);
check('b1: after unblocking third-party members are back', r.ok && nameOf(r.rows) === 'A,B,C', JSON.stringify(r));

// 15j F03 摯友與好友動態：三個新帳號 D、E、F（D＝發文者、E＝好友、F＝陌生人），不影響前面的情境。
//   摯友範圍看的是「發文者把你設成摯友」；單方面把對方設成摯友拿不到對方的摯友內容；私人與封鎖一律看不到。
const D = '44444444-4444-4444-4444-444444444444';
const E = '55555555-5555-5555-5555-555555555555';
const F = '66666666-6666-6666-6666-666666666666';
await db.exec(`insert into auth.users values ('${D}','dana@x'),('${E}','evan@x'),('${F}','fay@x')`);
for (const [u,h,n] of [[D,'dana_h','Dana'],[E,'evan_h','Evan'],[F,'fay_h','Fay']]) {
  r = await as(u, `insert into public.profiles (id, handle, display_name) values ('${u}','${h}','${n}') returning id`);
  check('f03: profile '+h, r.ok, r.err);
}
r = await as(D, `select public.send_friend_request('evan_h') as s`);
check('f03: D->E request pending', r.ok && r.rows[0].s === 'pending', JSON.stringify(r));
r = await as(E, `select public.accept_friend_request('${D}')`);
check('f03: E accepts D', r.ok, r.err);
const f03Post = async (visibility) => {
  const x = await as(D, `insert into public.posts (user_id, kind, visibility, caption) values ('${D}','meal','${visibility}','f03 ${visibility}') returning id`);
  check('f03: D posts '+visibility, x.ok, x.err);
  return x.rows?.[0]?.id;
};
const dFriends = await f03Post('friends');
const dClose = await f03Post('close_friends');
const dPrivate = await f03Post('private');
const sorted = (a) => [...a].sort().join(',');
/** viewer 透過 posts 表與 feed_page 各看一次 D 的貼文，兩邊要一樣 */
async function seesOfD(viewer) {
  const a = await as(viewer, `select id from public.posts where user_id = '${D}'`);
  const b = await as(viewer, `select id from public.feed_page() where user_id = '${D}'`);
  if (!a.ok || !b.ok) return { ok: false, err: a.err ?? b.err };
  const ids = sorted(a.rows.map((x) => x.id));
  return { ok: ids === sorted(b.rows.map((x) => x.id)), ids };
}
let seen = await seesOfD(E);
check('f03: friend E sees only the friends post', seen.ok && seen.ids === sorted([dFriends]), JSON.stringify(seen));
seen = await seesOfD(F);
check('f03: stranger F sees nothing', seen.ok && seen.ids === '', JSON.stringify(seen));
// E 單方面把 D 設成摯友 → 拿不到 D 的摯友貼文
r = await as(E, `select public.set_close_friend('${D}', true)`);
check('f03: E stars D (one-sided)', r.ok, r.err);
r = await as(E, `select is_close from public.friendships where user_id = '${E}' and friend_id = '${D}'`);
check('f03: E star saved on E row', r.ok && r.rows[0]?.is_close === true, JSON.stringify(r));
seen = await seesOfD(E);
check('f03: one-sided star does not reveal D close post', seen.ok && seen.ids === sorted([dFriends]), JSON.stringify(seen));
r = await as(E, `update public.friendships set is_close = true where user_id = '${D}' and friend_id = '${E}'`);
check('f03: E cannot flip D star directly', !r.ok && /permission denied/.test(r.err), JSON.stringify(r));
r = await db.query(`select is_close from public.friendships where user_id = '${D}' and friend_id = '${E}'`);
check('f03: D row still not close', r.rows[0]?.is_close === false, JSON.stringify(r.rows));
// D 把 E 設成摯友 → E 看得到摯友貼文（私人仍看不到）；重新讀取仍是 ☆
r = await as(D, `select public.set_close_friend('${E}', true)`);
check('f03: D stars E', r.ok, r.err);
seen = await seesOfD(E);
check('f03: starred E sees friends + close, never private', seen.ok && seen.ids === sorted([dFriends, dClose]), JSON.stringify(seen));
r = await as(D, `select f.friend_id, f.is_close from public.friendships f where f.user_id = '${D}' and f.status = 'accepted'`);
check('f03: D star persists (fresh read)', r.ok && r.rows.length === 1 && r.rows[0].is_close === true, JSON.stringify(r));
r = await as(E, `select id from public.posts where id = '${dPrivate}'`);
check('f03: private post hidden even from close friend', r.ok && r.rows.length === 0, JSON.stringify(r));
// 不能把非好友設成摯友（不會長出好友關係），陌生人照樣看不到
r = await as(D, `select public.set_close_friend('${F}', true)`);
r = await db.query(`select count(*)::int n from public.friendships where user_id = '${D}' and friend_id = '${F}'`);
check('f03: starring a stranger creates nothing', r.rows[0].n === 0, JSON.stringify(r.rows));
seen = await seesOfD(F);
check('f03: stranger F still sees nothing', seen.ok && seen.ids === '', JSON.stringify(seen));
// D 取消 E 的摯友 → E 又只看得到好友貼文
r = await as(D, `select public.set_close_friend('${E}', false)`);
check('f03: D unstars E', r.ok, r.err);
seen = await seesOfD(E);
check('f03: after unstar E sees only friends post', seen.ok && seen.ids === sorted([dFriends]), JSON.stringify(seen));
// F 成為好友但沒被設摯友 → 只看得到好友貼文
r = await as(D, `select public.send_friend_request('fay_h') as s`);
r = await as(F, `select public.accept_friend_request('${D}')`);
check('f03: F accepts D', r.ok, r.err);
seen = await seesOfD(F);
check('f03: unstarred friend F sees only friends post', seen.ok && seen.ids === sorted([dFriends]), JSON.stringify(seen));
// 封鎖：D 再把 E 設成摯友，E 封鎖 D → E 什麼都看不到，☆ 跟著好友關係一起消失
r = await as(D, `select public.set_close_friend('${E}', true)`);
check('f03: D stars E again', r.ok, r.err);
r = await as(E, `insert into public.blocks (blocker, blocked) values ('${E}','${D}')`);
check('f03: E blocks D', r.ok, r.err);
seen = await seesOfD(E);
check('f03: blocked: E sees nothing of D', seen.ok && seen.ids === '', JSON.stringify(seen));
r = await db.query(`select count(*)::int n from public.friendships where (user_id = '${D}' and friend_id = '${E}') or (user_id = '${E}' and friend_id = '${D}')`);
check('f03: blocked: friendship and star removed', r.rows[0].n === 0, JSON.stringify(r.rows));
r = await as(D, `insert into public.blocks (blocker, blocked) values ('${D}','${F}')`);
check('f03: D blocks F', r.ok, r.err);
seen = await seesOfD(F);
check('f03: blocked by author: F sees nothing', seen.ok && seen.ids === '', JSON.stringify(seen));

// 15k G3／F06：改身高或出生年進入能量模式也清債（0014）
const G = '77777777-7777-7777-7777-777777777777';
await db.exec(`insert into auth.users values ('${G}','gina@x')`);
r = await as(G, `insert into public.profiles (id, handle, display_name) values ('${G}','gina_h','Gina') returning id`);
check('g3: profile insert gina_h', r.ok, r.err);
r = await as(G, `insert into public.body_profiles (user_id, height_cm, birth_year) values ('${G}', 160, 2000)`);
check('g3: body insert without weight log is a no-op', r.ok, r.err);
r = await as(G, `insert into public.weight_logs (user_id, weight_kg) values ('${G}', 50)`);
check('g3: weight log BMI 19.5 succeeds', r.ok, r.err);
await db.exec(`update public.game_state set debt_points = 5, puff_level = 2 where user_id = '${G}'`);
r = await as(G, `update public.body_profiles set goal_mode = 'maintain' where user_id = '${G}'`);
r = await db.query(`select debt_points from public.game_state where user_id = '${G}'`);
check('g3: changing only goal_mode keeps debt', r.rows[0].debt_points === 5, JSON.stringify(r.rows));
r = await as(G, `update public.body_profiles set height_cm = 162 where user_id = '${G}'`);
r = await db.query(`select debt_points, puff_level from public.game_state where user_id = '${G}'`);
check('g3: height change that stays BMI >= 18.5 keeps debt', r.rows[0].debt_points === 5 && r.rows[0].puff_level === 2, JSON.stringify(r.rows));
r = await as(G, `update public.body_profiles set height_cm = 170 where user_id = '${G}'`);
check('g3: owner can update height_cm', r.ok, r.err);
r = await db.query(`select debt_points, puff_level from public.game_state where user_id = '${G}'`);
check('g3: height change into BMI < 18.5 clears debt and puff', r.rows[0].debt_points === 0 && r.rows[0].puff_level === 0, JSON.stringify(r.rows));
r = await db.query(`select delta, reason from public.debt_ledger where user_id = '${G}' order by created_at desc limit 1`);
check('g3: clearing writes a ledger row', r.rows[0]?.delta === -5 && r.rows[0]?.reason === 'admin', JSON.stringify(r.rows));
await db.exec(`update public.body_profiles set height_cm = 160 where user_id = '${G}'`);
await db.exec(`update public.game_state set debt_points = 4, puff_level = 1 where user_id = '${G}'`);
r = await as(G, `update public.body_profiles set birth_year = extract(year from (now() at time zone 'Asia/Taipei'))::int - 16 where user_id = '${G}'`);
check('g3: owner can update birth_year', r.ok, r.err);
r = await db.query(`select debt_points, puff_level from public.game_state where user_id = '${G}'`);
check('g3: birth_year change into under 18 clears debt', r.rows[0].debt_points === 0 && r.rows[0].puff_level === 0, JSON.stringify(r.rows));
r = await as(G, `insert into public.body_profiles (user_id, height_cm, birth_year) values ('${G}', 150, 2000) on conflict (user_id) do update set height_cm = excluded.height_cm, birth_year = excluded.birth_year`);
check('g3: upsert path (App saveBody) still works', r.ok, r.err);
await db.exec(`update public.game_state set debt_points = 3, puff_level = 1 where user_id = '${G}'`);
r = await as(A, `update public.body_profiles set height_cm = 220 where user_id = '${G}' returning user_id`);
check('g3: other user cannot change G height', r.ok && r.rows.length === 0, JSON.stringify(r));
r = await db.query(`select debt_points from public.game_state where user_id = '${G}'`);
check('g3: other user cannot trigger G debt clearing', r.rows[0].debt_points === 3, JSON.stringify(r.rows));
r = await as(G, `update public.game_state set debt_points = 0 where user_id = '${G}'`);
check('g3: client still cannot write game_state directly', !r.ok || (r.rows?.length ?? 0) === 0, JSON.stringify(r));
r = await db.query(`select debt_points from public.game_state where user_id = '${G}'`);
check('g3: game_state unchanged after direct client write attempt', r.rows[0].debt_points === 3, JSON.stringify(r.rows));

// 16 anon has nothing
await db.exec('begin');
let anonErr = null;
try { await db.exec(`set local role anon`); await db.query(`select * from public.profiles`); } catch(e) { anonErr = e.message; }
await db.exec('rollback');
check('anon cannot read profiles', anonErr && /permission denied/.test(anonErr), anonErr);

console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
