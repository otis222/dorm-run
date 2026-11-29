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

/**
 * 還不是好友的示範使用者：布丁（已經送邀請給你，測「接受／忽略」）、
 * 小凱（輸入 kai_walks 找得到，測「加好友」；Demo 裡幾秒後會自動接受）。
 */
export const DEMO_OTHERS: Profile[] = [
  {
    id: '00000000-0000-4000-8000-000000000005',
    handle: 'pudding_tw',
    displayName: '布丁',
    avatar: { ...DEFAULT_AVATAR, hair: 'hair_7', hairColor: '#A8744F', top: 'top_polo' },
    level: 3,
    exp: 80,
    roastLevel: 1,
    sharePuff: true,
    joinPuffBoard: true,
    createdAt: created,
  },
  {
    id: '00000000-0000-4000-8000-000000000006',
    handle: 'kai_walks',
    displayName: '小凱',
    avatar: {
      ...DEFAULT_AVATAR,
      hair: 'hair_13',
      extra: 'extra_glasses',
      top: 'top_vest',
      bottom: 'bottom_cargo_shorts',
    },
    level: 5,
    exp: 210,
    roastLevel: 1,
    sharePuff: true,
    joinPuffBoard: false,
    createdAt: created,
  },
];

/** Demo 裡所有「別人」（好友＋還不是好友的） */
export const DEMO_PEOPLE: Profile[] = [...DEMO_FRIENDS, ...DEMO_OTHERS];

export const TAKEN_HANDLES = new Set(DEMO_PEOPLE.map((f) => f.handle));

/** Demo 送出的好友邀請：這麼久之後對方「自動接受」（模擬朋友在另一支手機按接受） */
export const DEMO_AUTO_ACCEPT_MS = 4000;

/** 一開始的好友關係：3 位好友（小星星是摯友）、布丁送來一個邀請 */
export const initialDemoSocial = () => ({
  friends: DEMO_FRIENDS.map((f, i) => ({ userId: f.id, isClose: i === 0, since: created })),
  requestsIn: [{ userId: DEMO_OTHERS[0]?.id ?? '', createdAt: '2026-11-28T12:00:00.000Z' }],
  requestsOut: [] as { userId: string; createdAt: string }[],
  blocked: [] as { userId: string; createdAt: string }[],
});
