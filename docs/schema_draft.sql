-- ============================================================================
-- schema_draft.sql — 「重生之全宿舍都在圍觀我跑操場」（代號 dorm-run）
-- 目標：Supabase（Postgres 15+）
--
-- M0 時由 Claude Code 拆成：
--   supabase/migrations/0001_init.sql  ← 本檔「PART A ~ PART F」
--   supabase/migrations/0002_cron.sql  ← 本檔最後「PART G」（需先在 Supabase 啟用 pg_cron）
--
-- 設計原則：
--   1. App 只寫「意圖」（新增餐點、按讚、發文…）；
--      EXP、債、等級、任務狀態一律由伺服器寫入（Edge Function 用 service role，或 RPC）。
--   2. 每張表都開 RLS。體重／身高只有本人可讀。位置只給好友、且強制模糊化。
--   3. 給 RLS 用的 helper 放在 private schema（不會被 PostgREST 當成 RPC 公開）。
--
-- 本檔已在 Postgres（含 Supabase auth/storage 的替身）上跑過建表與 RLS 情境測試。
-- 實際套用到 Supabase 時若有差異，以 Supabase 的錯誤訊息為準修正，並更新本檔。
-- ============================================================================


-- ============================================================================
-- PART A：列舉、schema
-- ============================================================================
create schema if not exists private;
grant usage on schema private to authenticated;

create type public.meal_slot     as enum ('breakfast','lunch','dinner','snack','late_night');
create type public.visibility    as enum ('private','close_friends','friends');
create type public.task_kind     as enum ('steps','home_workout','stairs','meal_swap');
create type public.task_status   as enum ('offered','accepted','completed','expired','declined');
create type public.post_kind     as enum ('meal','repay_proof','duo_photo','level_up','meme_card');
create type public.friend_status as enum ('pending','accepted');


-- ============================================================================
-- PART B：資料表
-- ============================================================================

-- 公開個人資料（所有登入者可讀：搜尋好友、陌生人活動要顯示主辦人）
create table public.profiles (
  id              uuid primary key references auth.users(id) on delete cascade,
  handle          text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  display_name    text not null check (char_length(display_name) between 1 and 20),
  avatar          jsonb not null default '{}'::jsonb,       -- AvatarConfig（見 docs/04）
  level           int  not null default 1,                  -- 伺服器寫入
  exp             int  not null default 0,                  -- 伺服器寫入
  roast_level     smallint not null default 1 check (roast_level between 0 and 2), -- 0 不給吐槽／1 溫和／2 放飛
  share_puff      boolean not null default true,            -- 好友可看到我的膨脹狀態與債
  join_puff_board boolean not null default false,           -- 自願參加膨脹榜
  created_at      timestamptz not null default now()
);

-- 身體資料：只有本人
create table public.body_profiles (
  user_id          uuid primary key references auth.users(id) on delete cascade,
  height_cm        numeric(4,1) not null check (height_cm between 120 and 230),
  sex              text not null default 'unspecified' check (sex in ('male','female','unspecified')),
  birth_year       int check (birth_year between 1940 and 2020),
  activity_level   text not null default 'light' check (activity_level in ('sedentary','light','moderate','active')),
  goal_mode        text not null default 'maintain' check (goal_mode in ('lose','maintain','energy')),
  target_weight_kg numeric(4,1),
  updated_at       timestamptz not null default now()
);

create table public.weight_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  weight_kg  numeric(4,1) not null check (weight_kg between 25 and 300),
  logged_at  timestamptz not null default now()
);
create index weight_logs_user_time on public.weight_logs (user_id, logged_at desc);

-- 遊戲狀態快取：本人可讀；好友在對方 share_puff=true 時可讀。只有伺服器能寫。
create table public.game_state (
  user_id      uuid primary key references auth.users(id) on delete cascade,
  debt_points  int not null default 0 check (debt_points between 0 and 15),
  puff_level   smallint not null default 0 check (puff_level between 0 and 3),
  health_score smallint not null default 70 check (health_score between 0 and 100),
  streak_days  int not null default 0,
  updated_at   timestamptz not null default now()
);

-- 餐點：App 只能寫 slot / eaten_at / photo_path / note；其餘由 analyze-meal 寫入
create table public.meals (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  slot            public.meal_slot not null,
  eaten_at        timestamptz not null default now(),
  photo_path      text,                              -- meal-photos/{user_id}/{meal_id}.jpg
  note            text check (char_length(note) <= 100),
  status          text not null default 'analyzing' check (status in ('analyzing','ready','failed','manual')),
  items           jsonb not null default '[]'::jsonb, -- [{name, portion, kcal, protein_g, fat_g, carbs_g, confidence}]
  kcal            int,
  protein_g       numeric(6,1),
  fat_g           numeric(6,1),
  carbs_g         numeric(6,1),
  tags            text[] not null default '{}',      -- fried / sugary_drink / veggie / no_sugar / ...
  suggestion      text,
  impact          text,
  sprite_reaction text,                              -- proud / ok / oily / sugary / late / energy
  debt_points     int not null default 0,
  user_edited     boolean not null default false,
  created_at      timestamptz not null default now()
);
create index meals_user_time on public.meals (user_id, eaten_at desc);

-- 還債任務：只有伺服器（game Edge Function）能寫
create table public.tasks (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users(id) on delete cascade,
  kind           public.task_kind not null,
  title          text not null,
  target         jsonb not null,                 -- {"steps":4000} / {"sets":2} / {"floors":5} / {"swap":"veggie"}
  progress       jsonb not null default '{}'::jsonb,
  repay_points   int not null check (repay_points between 1 and 15),
  status         public.task_status not null default 'offered',
  source_meal_id uuid references public.meals(id) on delete set null,
  partner_id     uuid references auth.users(id) on delete set null,   -- 雙人任務的夥伴
  offered_at     timestamptz not null default now(),
  accepted_at    timestamptz,
  deadline_at    timestamptz,
  postponed      boolean not null default false,  -- 只能延後一次
  completed_at   timestamptz,
  proof_post_id  uuid
);
create index tasks_user_status on public.tasks (user_id, status);

-- 債與 EXP 的流水帳（排行榜、除錯都靠它）
create table public.debt_ledger (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  delta      int not null,   -- 正數＝欠（餐點）；負數＝還（任務、每日減半）
  reason     text not null check (reason in ('meal','meal_edit','task','daily_decay','admin')),
  ref_id     uuid,
  created_at timestamptz not null default now()
);
create index debt_ledger_user_time on public.debt_ledger (user_id, created_at desc);

create table public.exp_ledger (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     int not null check (amount > 0),
  reason     text not null,  -- meal_logged / task_completed / duo_bonus / daily_steps / streak / over_repay / event_joined
  ref_id     uuid,
  created_at timestamptz not null default now()
);
create index exp_ledger_user_time on public.exp_ledger (user_id, created_at desc);

-- 每日活動（App 上傳；步數無法在伺服器驗證，靠好友質疑＋證明影音制衡）
create table public.activity_daily (
  user_id     uuid not null references auth.users(id) on delete cascade,
  day         date not null,                     -- Asia/Taipei 的日期
  steps       int not null default 0 check (steps >= 0),
  distance_m  int,
  active_kcal int,
  source      text not null check (source in ('healthkit','healthconnect','pedometer','manual','demo')),
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);

-- 好友：雙向各一列。user_id 對 friend_id 的 is_close＝「我把他設為摯友」
create table public.friendships (
  user_id    uuid not null references auth.users(id) on delete cascade,
  friend_id  uuid not null references auth.users(id) on delete cascade,
  status     public.friend_status not null default 'pending',
  is_close   boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);
create index friendships_friend on public.friendships (friend_id);

create table public.blocks (
  blocker    uuid not null references auth.users(id) on delete cascade,
  blocked    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter     uuid not null references auth.users(id) on delete cascade,
  target_user  uuid references auth.users(id) on delete cascade,
  target_post  uuid,
  target_event uuid,
  reason       text not null check (char_length(reason) between 1 and 200),
  created_at   timestamptz not null default now()
);

-- 動態牆
create table public.posts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  kind         public.post_kind not null,
  visibility   public.visibility not null default 'close_friends',
  caption      text check (char_length(caption) <= 140),
  media_bucket text check (media_bucket in ('meal-photos','post-media')),
  media_path   text,
  media_type   text check (media_type in ('image','video')),
  overlay      jsonb,        -- 貼紙遮臉：{"sticker":"avatar_head","x":0.5,"y":0.32,"scale":1.1}
  meal_id      uuid references public.meals(id) on delete set null,
  task_id      uuid references public.tasks(id) on delete set null,
  badge        text check (badge in ('repaying','repaid','level_up')),
  created_at   timestamptz not null default now()
);
create index posts_user_time on public.posts (user_id, created_at desc);

alter table public.tasks
  add constraint tasks_proof_post_fk foreign key (proof_post_id) references public.posts(id) on delete set null;

create table public.post_reactions (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('like','lol','fire','watching','sus')),  -- sus＝質疑
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, kind)
);

create table public.post_comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  body       text check (char_length(body) between 1 and 200),
  sticker    text,
  created_at timestamptz not null default now(),
  check (body is not null or sticker is not null)
);
create index post_comments_post on public.post_comments (post_id, created_at);

-- 動友：揪團活動
create table public.events (
  id         uuid primary key default gen_random_uuid(),
  host_id    uuid not null references auth.users(id) on delete cascade,
  sport      text not null check (char_length(sport) between 1 and 20),
  title      text check (char_length(title) <= 40),
  starts_at  timestamptz not null,
  place_name text not null check (char_length(place_name) between 1 and 60),  -- 只允許公共場所
  place_lat  numeric(8,5),
  place_lng  numeric(8,5),
  capacity   smallint not null check (capacity between 2 and 30),
  visibility text not null default 'friends' check (visibility in ('friends','public')),
  note       text check (char_length(note) <= 200),
  status     text not null default 'open' check (status in ('open','cancelled','done')),
  created_at timestamptz not null default now()
);
create index events_start on public.events (starts_at);

create table public.event_members (
  event_id  uuid not null references public.events(id) on delete cascade,
  user_id   uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- 邀請（只能邀好友；接受/拒絕由 game Edge Function 處理，會建立雙人任務）
create table public.invites (
  id         uuid primary key default gen_random_uuid(),
  from_user  uuid not null references auth.users(id) on delete cascade,
  to_user    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('move_together','event')),
  event_id   uuid references public.events(id) on delete cascade,
  task_id    uuid references public.tasks(id) on delete set null,
  message    text check (char_length(message) <= 60),
  status     text not null default 'pending' check (status in ('pending','accepted','declined','expired')),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index invites_to_status on public.invites (to_user, status);

-- 地圖雷達：只存模糊座標（trigger 強制），預設不存在（＝未分享）
create table public.presence (
  user_id           uuid primary key references auth.users(id) on delete cascade,
  lat               numeric(8,5) not null,
  lng               numeric(8,5) not null,
  status            text not null default 'idle' check (status in ('idle','want_move','moving')),
  today_active_kcal int,
  updated_at        timestamptz not null default now(),
  expires_at        timestamptz not null
);

-- 成就（定義寫在 src/domain/achievements.ts；解鎖由伺服器寫入）
create table public.achievements (
  user_id        uuid not null references auth.users(id) on delete cascade,
  achievement_id text not null,
  unlocked_at    timestamptz not null default now(),
  primary key (user_id, achievement_id)
);


-- ============================================================================
-- PART C：helper 函式（private schema，給 RLS 使用）與 trigger
-- ============================================================================
create or replace function private.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
     where f.user_id = a and f.friend_id = b and f.status = 'accepted'
  );
$$;

create or replace function private.is_close_friend_of(owner_id uuid, viewer_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
     where f.user_id = owner_id and f.friend_id = viewer_id
       and f.status = 'accepted' and f.is_close
  );
$$;

create or replace function private.is_blocked_between(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks k
     where (k.blocker = a and k.blocked = b) or (k.blocker = b and k.blocked = a)
  );
$$;

create or replace function private.is_event_member(e uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.event_members m where m.event_id = e and m.user_id = u);
$$;

-- events 與 event_members 的 RLS 都走這支，避免兩張表的 policy 互相參照造成遞迴
create or replace function private.can_view_event(e uuid, u uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events ev
     where ev.id = e and (
           ev.host_id = u
        or private.is_event_member(ev.id, u)
        or ( not private.is_blocked_between(ev.host_id, u)
             and (ev.visibility = 'public' or private.are_friends(ev.host_id, u)) )
     )
  );
$$;

grant execute on function private.are_friends(uuid, uuid)        to authenticated;
grant execute on function private.is_close_friend_of(uuid, uuid) to authenticated;
grant execute on function private.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function private.is_event_member(uuid, uuid)    to authenticated;
grant execute on function private.can_view_event(uuid, uuid)     to authenticated;

-- 建立 profile 時自動建立 game_state
create or replace function private.tg_profile_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.game_state (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger profile_created after insert on public.profiles
  for each row execute function private.tg_profile_created();

-- 建立活動時，主辦人自動成為成員（佔一個名額）
create or replace function private.tg_event_created()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.event_members (event_id, user_id) values (new.id, new.host_id) on conflict do nothing;
  return new;
end $$;
create trigger event_created after insert on public.events
  for each row execute function private.tg_event_created();

-- 位置模糊化：強制四捨五入到 0.003 度（約 300 公尺）；有效期限最多 2 小時
create or replace function private.tg_presence_fuzz()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.lat := round(new.lat / 0.003) * 0.003;
  new.lng := round(new.lng / 0.003) * 0.003;
  new.updated_at := now();
  if new.expires_at > now() + interval '2 hours' then
    new.expires_at := now() + interval '2 hours';
  end if;
  return new;
end $$;
create trigger presence_fuzz before insert or update on public.presence
  for each row execute function private.tg_presence_fuzz();


-- ============================================================================
-- PART D：RLS
-- ============================================================================
alter table public.profiles       enable row level security;
alter table public.body_profiles  enable row level security;
alter table public.weight_logs    enable row level security;
alter table public.game_state     enable row level security;
alter table public.meals          enable row level security;
alter table public.tasks          enable row level security;
alter table public.debt_ledger    enable row level security;
alter table public.exp_ledger     enable row level security;
alter table public.activity_daily enable row level security;
alter table public.friendships    enable row level security;
alter table public.blocks         enable row level security;
alter table public.reports        enable row level security;
alter table public.posts          enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_comments  enable row level security;
alter table public.events         enable row level security;
alter table public.event_members  enable row level security;
alter table public.invites        enable row level security;
alter table public.presence       enable row level security;
alter table public.achievements   enable row level security;

-- profiles
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- 身體資料：只有本人（好友、陌生人都看不到）
create policy body_owner on public.body_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy weight_owner on public.weight_logs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 遊戲狀態：本人＋（對方開 share_puff 的）好友
create policy game_state_read on public.game_state for select to authenticated using (
  user_id = (select auth.uid())
  or ( exists (select 1 from public.profiles p where p.id = game_state.user_id and p.share_puff)
       and private.are_friends(game_state.user_id, (select auth.uid()))
       and not private.is_blocked_between(game_state.user_id, (select auth.uid())) )
);

-- 餐點：本人（欄位寫入權限另見 PART E）
create policy meals_owner on public.meals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 任務、流水帳：本人可讀（雙人任務的夥伴也可讀該任務）
create policy tasks_read on public.tasks for select to authenticated
  using (user_id = (select auth.uid()) or partner_id = (select auth.uid()));
create policy debt_ledger_read on public.debt_ledger for select to authenticated
  using (user_id = (select auth.uid()));
create policy exp_ledger_read on public.exp_ledger for select to authenticated
  using (user_id = (select auth.uid()));

-- 每日活動：本人可讀寫
create policy activity_owner on public.activity_daily for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- 好友關係：雙方可讀、可刪（送出／接受／摯友走 RPC）
create policy friendships_read on public.friendships for select to authenticated
  using (user_id = (select auth.uid()) or friend_id = (select auth.uid()));
create policy friendships_delete on public.friendships for delete to authenticated
  using (user_id = (select auth.uid()) or friend_id = (select auth.uid()));

-- 封鎖、檢舉
create policy blocks_owner on public.blocks for all to authenticated
  using (blocker = (select auth.uid())) with check (blocker = (select auth.uid()));
create policy reports_insert on public.reports for insert to authenticated
  with check (reporter = (select auth.uid()));
create policy reports_read_own on public.reports for select to authenticated
  using (reporter = (select auth.uid()));

-- 動態：可見範圍自選（私人／摯友／好友），封鎖的人互相看不到
create policy posts_read on public.posts for select to authenticated using (
  user_id = (select auth.uid())
  or ( not private.is_blocked_between(user_id, (select auth.uid()))
       and ( (visibility = 'friends'       and private.are_friends(user_id, (select auth.uid())))
          or (visibility = 'close_friends' and private.is_close_friend_of(user_id, (select auth.uid()))) ) )
);
create policy posts_insert on public.posts for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy posts_update on public.posts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy posts_delete on public.posts for delete to authenticated
  using (user_id = (select auth.uid()));

-- 反應：看得到貼文才看得到／才能按；「質疑(sus)」需貼文主人 roast_level >= 1
create policy reactions_read on public.post_reactions for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_reactions.post_id));
create policy reactions_insert on public.post_reactions for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.posts p join public.profiles pr on pr.id = p.user_id
     where p.id = post_reactions.post_id
       and (post_reactions.kind <> 'sus' or pr.roast_level >= 1)
  )
);
create policy reactions_delete on public.post_reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- 留言
create policy comments_read on public.post_comments for select to authenticated
  using (exists (select 1 from public.posts p where p.id = post_comments.post_id));
create policy comments_insert on public.post_comments for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.posts p where p.id = post_comments.post_id)
);
create policy comments_delete on public.post_comments for delete to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.posts p where p.id = post_comments.post_id and p.user_id = (select auth.uid()))
);

-- 活動：公開活動所有登入者可見；好友活動只有好友可見
-- 注意：這裡要直接用「本列」的欄位判斷，不能呼叫 can_view_event(id)——
-- 否則 insert ... returning（supabase-js 的 .insert().select()）時新列還查不到，會被 RLS 擋下。
create policy events_read on public.events for select to authenticated using (
  host_id = (select auth.uid())
  or private.is_event_member(id, (select auth.uid()))
  or ( not private.is_blocked_between(host_id, (select auth.uid()))
       and (visibility = 'public' or private.are_friends(host_id, (select auth.uid()))) )
);
create policy events_insert on public.events for insert to authenticated
  with check (host_id = (select auth.uid()));
create policy events_update on public.events for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy events_delete on public.events for delete to authenticated
  using (host_id = (select auth.uid()));
create policy event_members_read on public.event_members for select to authenticated
  using (private.can_view_event(event_id, (select auth.uid())));
-- 加入／退出走 RPC join_event / leave_event

-- 邀請：只能邀好友；狀態變更走 game Edge Function
create policy invites_read on public.invites for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));
create policy invites_insert on public.invites for insert to authenticated with check (
  from_user = (select auth.uid()) and private.are_friends(from_user, to_user)
);

-- 位置：本人可讀寫；好友只能讀「未過期」的模糊位置；陌生人永遠看不到
create policy presence_owner on public.presence for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy presence_friends_read on public.presence for select to authenticated using (
  expires_at > now()
  and private.are_friends(user_id, (select auth.uid()))
  and not private.is_blocked_between(user_id, (select auth.uid()))
);

-- 成就：本人與好友可讀
create policy achievements_read on public.achievements for select to authenticated using (
  user_id = (select auth.uid()) or private.are_friends(user_id, (select auth.uid()))
);


-- ============================================================================
-- PART E：欄位層級權限（伺服器專用欄位，App 寫不進去）
-- ============================================================================
revoke all on all tables in schema public from anon;

revoke insert, update on public.profiles from authenticated;
grant insert (id, handle, display_name, avatar, roast_level, share_puff, join_puff_board)
  on public.profiles to authenticated;
grant update (handle, display_name, avatar, roast_level, share_puff, join_puff_board)
  on public.profiles to authenticated;

revoke insert, update on public.meals from authenticated;
grant insert (id, user_id, slot, eaten_at, photo_path, note) on public.meals to authenticated;
grant update (slot, eaten_at, note) on public.meals to authenticated;

revoke insert, update, delete on public.game_state    from authenticated;
revoke insert, update, delete on public.tasks         from authenticated;
revoke insert, update, delete on public.debt_ledger   from authenticated;
revoke insert, update, delete on public.exp_ledger    from authenticated;
revoke insert, update, delete on public.achievements  from authenticated;
revoke insert, update, delete on public.event_members from authenticated;
revoke insert, update         on public.friendships   from authenticated;
revoke update, delete         on public.invites       from authenticated;
revoke update, delete         on public.reports       from authenticated;


-- ============================================================================
-- PART F：給 App 呼叫的 RPC（public schema）
-- ============================================================================

-- 用 handle 送好友邀請；若對方已經邀請我，直接成為好友
create or replace function public.send_friend_request(target_handle text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  target uuid;
begin
  if me is null then raise exception 'not authenticated'; end if;
  select p.id into target from public.profiles p where p.handle = lower(target_handle);
  if target is null then raise exception 'user not found'; end if;
  if target = me then raise exception 'cannot add yourself'; end if;
  if private.is_blocked_between(me, target) then raise exception 'unavailable'; end if;

  if exists (select 1 from public.friendships f
              where f.user_id = target and f.friend_id = me and f.status = 'pending') then
    update public.friendships set status = 'accepted'
     where user_id = target and friend_id = me;
    insert into public.friendships (user_id, friend_id, status) values (me, target, 'accepted')
      on conflict (user_id, friend_id) do update set status = 'accepted';
    return 'accepted';
  end if;

  insert into public.friendships (user_id, friend_id, status) values (me, target, 'pending')
    on conflict (user_id, friend_id) do nothing;
  return 'pending';
end $$;

create or replace function public.accept_friend_request(requester uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  update public.friendships set status = 'accepted'
   where user_id = requester and friend_id = me and status = 'pending';
  if not found then raise exception 'no pending request'; end if;
  insert into public.friendships (user_id, friend_id, status) values (me, requester, 'accepted')
    on conflict (user_id, friend_id) do update set status = 'accepted';
end $$;

create or replace function public.remove_friend(other uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.friendships
   where (user_id = auth.uid() and friend_id = other)
      or (user_id = other and friend_id = auth.uid());
$$;

create or replace function public.set_close_friend(friend uuid, make_close boolean)
returns void language sql security definer set search_path = '' as $$
  update public.friendships set is_close = make_close
   where user_id = auth.uid() and friend_id = friend and status = 'accepted';
$$;

-- 加入活動（檢查可見性、狀態、名額）
create or replace function public.join_event(e uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  ev public.events%rowtype;
  cnt int;
begin
  if me is null then raise exception 'not authenticated'; end if;
  select * into ev from public.events where id = e for update;
  if not found or not private.can_view_event(e, me) then raise exception 'event not found'; end if;
  if ev.status <> 'open' or ev.starts_at < now() - interval '1 hour' then raise exception 'event closed'; end if;
  if private.is_event_member(e, me) then return; end if;
  select count(*) into cnt from public.event_members where event_id = e;
  if cnt >= ev.capacity then raise exception 'event full'; end if;
  insert into public.event_members (event_id, user_id) values (e, me);
end $$;

create or replace function public.leave_event(e uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.event_members m
   where m.event_id = e and m.user_id = auth.uid()
     and not exists (select 1 from public.events ev where ev.id = e and ev.host_id = auth.uid());
$$;

-- 本週排行（自己＋好友）。board: 'repay' 還債王｜'steps' 步數｜'puff' 膨脹榜（只列自願者）
create or replace function public.weekly_board(board text)
returns table (user_id uuid, display_name text, avatar jsonb, level int, score bigint, rank bigint)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  circle as (
    select me.uid from me
    union
    select f.friend_id from public.friendships f, me
     where f.user_id = me.uid and f.status = 'accepted'
  ),
  wk as (
    select (date_trunc('week', now() at time zone 'Asia/Taipei') at time zone 'Asia/Taipei') as start_ts,
           date_trunc('week', now() at time zone 'Asia/Taipei')::date                         as start_day
  ),
  scored as (
    select c.uid,
      case board
        when 'repay' then (select coalesce(sum(-d.delta), 0) from public.debt_ledger d, wk
                            where d.user_id = c.uid and d.reason = 'task' and d.created_at >= wk.start_ts)
        when 'steps' then (select coalesce(sum(a.steps), 0) from public.activity_daily a, wk
                            where a.user_id = c.uid and a.day >= wk.start_day)
        when 'puff'  then (select g.puff_level * 100 + g.debt_points
                             from public.game_state g join public.profiles p on p.id = g.user_id
                            where g.user_id = c.uid and p.join_puff_board and p.share_puff)
      end as pts
    from circle c
  )
  select s.uid, p.display_name, p.avatar, p.level, s.pts::bigint,
         rank() over (order by s.pts desc)
    from scored s join public.profiles p on p.id = s.uid
   where s.pts is not null
   order by 6, 2;
$$;

-- 每日 04:00（台北）債務減半、到期任務處理：只給 cron 用，App 不能呼叫
create or replace function private.apply_daily_debt_decay()
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  cut int;
  remain int;
begin
  for r in select g.user_id, g.debt_points from public.game_state g where g.debt_points > 0 loop
    cut := ceil(r.debt_points / 2.0);
    remain := r.debt_points - cut;
    insert into public.debt_ledger (user_id, delta, reason) values (r.user_id, -cut, 'daily_decay');
    update public.game_state
       set debt_points = remain,
           puff_level  = case when remain <= 0 then 0 when remain <= 4 then 1 when remain <= 9 then 2 else 3 end,
           updated_at  = now()
     where user_id = r.user_id;
  end loop;
end $$;

create or replace function private.expire_overdue_tasks()
returns void language sql security definer set search_path = '' as $$
  update public.tasks set status = 'expired'
   where status = 'accepted' and deadline_at < now();
  update public.tasks set status = 'expired'
   where status = 'offered' and offered_at < now() - interval '24 hours';
  update public.invites set status = 'expired'
   where status = 'pending' and created_at < now() - interval '24 hours';
$$;

revoke execute on function private.apply_daily_debt_decay() from public, anon, authenticated;
revoke execute on function private.expire_overdue_tasks()   from public, anon, authenticated;


-- ============================================================================
-- PART F2：Storage（Supabase 內建 storage schema）
-- 路徑規則：{bucket}/{user_id}/{uuid}.{jpg|mp4}
-- ============================================================================
insert into storage.buckets (id, name, public) values
  ('meal-photos', 'meal-photos', false),
  ('post-media',  'post-media',  false)
on conflict (id) do nothing;

create policy media_owner_insert on storage.objects for insert to authenticated with check (
  bucket_id in ('meal-photos','post-media')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy media_owner_update on storage.objects for update to authenticated using (
  bucket_id in ('meal-photos','post-media')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
create policy media_owner_delete on storage.objects for delete to authenticated using (
  bucket_id in ('meal-photos','post-media')
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
-- 讀：本人，或「看得到的貼文」引用了這個檔案（posts 的 RLS 會自動套用在子查詢）
create policy media_read on storage.objects for select to authenticated using (
  bucket_id in ('meal-photos','post-media')
  and ( (storage.foldername(name))[1] = (select auth.uid())::text
        or exists (select 1 from public.posts p
                    where p.media_bucket = objects.bucket_id and p.media_path = objects.name) )
);

-- Realtime：收件匣與反應即時通知
alter publication supabase_realtime add table public.invites, public.post_reactions, public.post_comments;


-- ============================================================================
-- PART G（→ 0002_cron.sql）：排程。先在 Supabase Dashboard 啟用 Cron（pg_cron）
-- pg_cron 預設用 UTC：20:00 UTC＝台北 04:00
-- ============================================================================
-- select cron.schedule('debt-decay-0400-taipei', '0 20 * * *', $$select private.apply_daily_debt_decay()$$);
-- select cron.schedule('expire-tasks-every-10min', '*/10 * * * *', $$select private.expire_overdue_tasks()$$);
