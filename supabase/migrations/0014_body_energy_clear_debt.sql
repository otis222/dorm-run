-- ============================================================================
-- 0014 改身高／出生年進入能量模式時也清債（G3／F06，人類 2026-12-07 選 migration 方案）
--   0006 的 weight_energy_clear_debt 只在新增 weight_logs 時檢查。G3 開放在「我的」改身高後，
--   BMI 可能因此掉到 < 18.5（或出生年讓人未滿 18 歲），但既有的債不會清掉。
--   這裡在 body_profiles 新增或改 height_cm／birth_year 之後，用最新一筆體重做同樣的判斷：
--   BMI < 18.5 或未滿 18 歲 → 債與膨脹歸零，寫一筆 debt_ledger（reason 'admin'，跟 0006 一樣）。
--   只新增 function 與 trigger，不動既有物件。
-- ============================================================================

create or replace function private.tg_body_energy_clear_debt()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  w numeric;
  b numeric;
  age_years int;
  cur_debt int;
begin
  select weight_kg into w
    from public.weight_logs
   where user_id = new.user_id
   order by logged_at desc
   limit 1;
  if w is null then return new; end if;
  b := round((w / power(new.height_cm / 100.0, 2))::numeric, 1);
  age_years := coalesce(
    extract(year from (now() at time zone 'Asia/Taipei'))::int - new.birth_year,
    20
  );
  if b < 18.5 or age_years < 18 then
    select debt_points into cur_debt from public.game_state where user_id = new.user_id;
    if coalesce(cur_debt, 0) > 0 then
      insert into public.debt_ledger (user_id, delta, reason)
        values (new.user_id, -cur_debt, 'admin');
      update public.game_state
         set debt_points = 0, puff_level = 0, updated_at = now()
       where user_id = new.user_id;
    end if;
  end if;
  return new;
end $$;

create trigger body_energy_clear_debt
  after insert or update of height_cm, birth_year on public.body_profiles
  for each row execute function private.tg_body_energy_clear_debt();
