/**
 * Demo 假 AI（T3.6）：6 種台灣大學生常見餐點＋1 個「不是食物」，格式跟 AI 回傳的 JSON 一樣
 * （docs/02 §9 輸出 schema），一樣會經過 rules.sanitizeMealAnalysis 驗證與禁用詞過濾。
 * 數字是一般份量的估計值。
 */
export type DemoSampleId = 'mcd' | 'boba' | 'chicken' | 'buffet' | 'salad' | 'bento' | 'not_food';

export const DEMO_SAMPLE_IDS: readonly DemoSampleId[] = [
  'bento',
  'mcd',
  'boba',
  'chicken',
  'buffet',
  'salad',
  'not_food',
];

export function isDemoSampleId(v: unknown): v is DemoSampleId {
  return typeof v === 'string' && (DEMO_SAMPLE_IDS as readonly string[]).includes(v);
}

const item = (
  name: string,
  portion: string,
  kcal: number,
  [protein_g, fat_g, carbs_g]: [number, number, number],
  flags: string[],
  confidence: number,
) => ({ name, portion, kcal, protein_g, fat_g, carbs_g, flags, confidence });

export const DEMO_SAMPLES: Record<DemoSampleId, unknown> = {
  mcd: {
    is_food: true,
    brand: '麥當勞',
    items: [
      item('大麥克', '1 個', 530, [25, 27, 46], ['processed'], 0.85),
      item('薯條（中）', '1 份', 330, [4, 16, 42], ['fried'], 0.8),
      item('可樂（中）', '1 杯', 210, [0, 0, 53], ['sugary_drink'], 0.9),
    ],
    suggestion: '薯條可以換成玉米杯，飲料改無糖茶～',
    impact: '常吃油炸配含糖飲料，熱量和油脂容易超標，也比較容易覺得累。',
  },
  boba: {
    is_food: true,
    brand: null,
    items: [item('珍珠奶茶（全糖）', '700ml', 650, [5, 15, 120], ['sugary_drink'], 0.75)],
    suggestion: '下次試試微糖或無糖，珍珠減半也很讚～',
    impact: '含糖飲料喝多了，血糖容易忽高忽低，也會更想吃甜的。',
  },
  chicken: {
    is_food: true,
    brand: null,
    items: [item('炸雞排', '1 片', 650, [40, 38, 35], ['fried'], 0.8)],
    suggestion: '雞排配一份燙青菜，或改吃烤雞腿～',
    impact: '油炸食物吃多了，油脂和鈉容易過量，記得多喝水。',
  },
  buffet: {
    is_food: true,
    brand: null,
    items: [
      item('白飯（半碗）', '半碗', 140, [2.5, 0.3, 31], [], 0.8),
      item('滷雞腿', '1 支', 280, [26, 18, 3], ['high_protein'], 0.75),
      item('炒高麗菜', '1 份', 80, [1.5, 6, 5], ['veggie'], 0.8),
      item('番茄炒蛋', '1 份', 150, [8, 11, 6], [], 0.7),
    ],
    suggestion: '這盤很均衡！湯可以選清湯～',
    impact: '有菜有肉有飯，營養比較完整，飽足感也比較久。',
  },
  salad: {
    is_food: true,
    brand: null,
    items: [
      item('雞胸肉沙拉', '1 盒', 320, [28, 12, 22], ['veggie', 'high_protein'], 0.8),
      item('和風醬', '1 包', 60, [0.5, 5, 3], [], 0.7),
    ],
    suggestion: '可以加一顆水煮蛋或一小份全穀，比較有飽足感～',
    impact: '蔬菜和蛋白質都夠，搭配一點全穀類，下午會更有精神。',
  },
  bento: {
    is_food: true,
    brand: null,
    items: [
      item('白飯', '1 碗', 280, [5, 0.6, 62], [], 0.85),
      item('炸排骨', '1 片', 400, [22, 26, 18], ['fried'], 0.8),
      item('配菜三樣', '1 份', 150, [4, 9, 12], ['veggie'], 0.7),
    ],
    suggestion: '排骨可以換滷雞腿，配菜多選一樣青菜～',
    impact: '炸物便當油脂偏高，多配青菜和水，下午比較不會昏沉。',
  },
  not_food: {
    is_food: false,
    brand: null,
    items: [],
    suggestion: '',
    impact: '',
  },
};
