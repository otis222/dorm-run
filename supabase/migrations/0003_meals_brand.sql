-- M3：餐點的店名（AI 認得出才有，例如「麥當勞」；PRD S09）。
-- 跟品項、熱量一樣只有伺服器（analyze-meal，service role）能寫：0001 已經 revoke 掉 meals 的 insert／update，
-- 只把 id、user_id、slot、eaten_at、photo_path、note 授權給 App，新欄位不在名單裡。
alter table public.meals
  add column if not exists brand text check (char_length(brand) <= 20);
