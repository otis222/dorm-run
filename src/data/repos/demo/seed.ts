/**
 * Demo 模式種子資料。M0 只有使用者本人與 3 位好友的公開資料；
 * 動態、活動、餐點樣本在 M3–M5 補上（docs/02 §6）。
 * 好友只存公開欄位：頭像、暱稱、等級（不存身高體重）。
 */
import { DEFAULT_AVATAR, type Profile } from '@/domain/types';

export const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
export const DEMO_EMAIL = 'demo@dorm-run.local';

const created = '2026-11-26T00:00:00.000Z';

export const DEMO_FRIENDS: Profile[] = [
  {
    id: '00000000-0000-4000-8000-000000000002',
    handle: 'xiao_xing',
    displayName: '小星星',
    avatar: { ...DEFAULT_AVATAR, hair: 'hair_2', hairColor: '#3A2E2B' },
    level: 4,
    exp: 120,
    roastLevel: 1,
    sharePuff: true,
    joinPuffBoard: false,
    createdAt: created,
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    handle: 'a_cheng',
    displayName: '阿誠',
    avatar: {
      ...DEFAULT_AVATAR,
      hair: 'hair_12',
      expression: 'expr_wink',
      top: 'top_track',
      bottom: 'bottom_joggers',
    },
    level: 2,
    exp: 40,
    roastLevel: 2,
    sharePuff: true,
    joinPuffBoard: true,
    createdAt: created,
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    handle: 'mimi_run',
    displayName: '咪咪',
    avatar: {
      ...DEFAULT_AVATAR,
      hair: 'hair_4',
      hood: 'hood_strawberry',
      top: 'top_hoodie',
      bottom: 'bottom_skirt_green',
    },
    level: 6,
    exp: 300,
    roastLevel: 0,
    sharePuff: false,
    joinPuffBoard: false,
    createdAt: created,
  },
];

export const TAKEN_HANDLES = new Set(DEMO_FRIENDS.map((f) => f.handle));
