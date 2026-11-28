// 每個素材怎麼請 AI 重畫：描述、不要畫的東西、相依（先畫好的當設計參考）、要不要統一膚色。
// 圖層名稱與表情對應的唯一來源：src/domain/avatarCatalog.json（v2：3D 公仔 3.5 頭身換裝）。
// 提示詞用英文（模型比較聽話）；健康安全：不描述「胖／瘦」好壞，round 體型一律「圓滾滾、可愛、有精神」。
import fs from 'node:fs';

export const AVATAR_CATALOG = JSON.parse(
  fs.readFileSync(new URL('../../src/domain/avatarCatalog.json', import.meta.url), 'utf8'),
);

/** 三種候選畫風（style 指令各畫一張樣張給人類挑） */
export const STYLES = {
  A: {
    name: '日系動畫賽璐璐',
    prompt:
      'Japanese TV-anime style (二次元): crisp clean dark-brown line art, two-tone cel shading with sharp shadow shapes, large expressive anime eyes with gradient irises and two white highlights, glossy hair drawn in clumps with a ribbon-like highlight band, soft pink blush, warm pastel palette.',
  },
  B: {
    name: '手遊立繪',
    prompt:
      'polished mobile gacha-game character illustration (二次元 key-art quality): fine line art, soft gradient shading with a gentle rim light, sparkling detailed anime eyes with layered highlights, hair in defined clumps and strands with glossy shine, subtle fabric folds, vivid but soft colors.',
  },
  C: {
    name: 'VTuber／Live2D 風',
    prompt:
      'VTuber / Live2D model style (二次元): soft anime illustration, airbrushed gradient shading, big shiny eyes with layered highlights and sparkles, fluffy hair with fine strand details, pastel candy colors, clean edges like a 2D model rig.',
  },
};

/** 可以「重新設計形狀」的圖層（對位比較寬鬆） */
const REFINE = /^(hair_|eyes_|mouth_|hood_|extra_|sprite_)/;

export const GROUPS = ['avatar', 'sprite', 'platform', 'apple', 'moves'];
export const DEFAULT_GROUPS = ['avatar', 'sprite', 'platform', 'apple'];

/** 預設角色（樣張、預覽用，照 avatarCatalog.json default） */
export const SAMPLE_AVATAR = {
  ...AVATAR_CATALOG.default,
  hood: null,
  extra: null,
};

/** 預覽表（v2）：涵蓋 3 種體型、多套上衣／下裝／鞋子、頭套、配件、多種髮型與表情 */
export const PREVIEW_AVATARS = [
  { ...SAMPLE_AVATAR },
  {
    ...SAMPLE_AVATAR,
    top: 'top_hoodie',
    bottom: 'bottom_joggers',
    shoes: 'shoes_runner',
    hair: 'hair_7',
    expression: 'expr_laugh',
  },
  {
    ...SAMPLE_AVATAR,
    top: 'top_crop',
    bottom: 'bottom_skirt_cream',
    shoes: 'shoes_high',
    hair: 'hair_3',
    hairColor: '#A8744F',
    expression: 'expr_wink',
  },
  {
    ...SAMPLE_AVATAR,
    top: 'top_track',
    bottom: 'bottom_track_pants',
    shoes: 'shoes_dark',
    hair: 'hair_11',
    hairColor: '#3A2E2B',
    expression: 'expr_smirk',
  },
  {
    ...SAMPLE_AVATAR,
    base: 'chubby',
    face: 'face_2',
    top: 'top_polo',
    bottom: 'bottom_cargo_shorts',
    shoes: 'shoes_green',
    hair: 'hair_13',
    expression: 'expr_content',
    extra: 'extra_glasses',
  },
  {
    ...SAMPLE_AVATAR,
    base: 'round',
    face: 'face_3',
    puff: true,
    top: 'top_varsity',
    bottom: 'bottom_cargo_gray',
    shoes: 'shoes_white',
    hair: 'hair_15',
    hairColor: '#D9A066',
    expression: 'expr_wow',
    extra: 'extra_bottle',
  },
  {
    ...SAMPLE_AVATAR,
    top: 'top_vest',
    bottom: 'bottom_skirt_green',
    shoes: 'shoes_slipon',
    hair: 'hair_4',
    hairColor: '#C97B84',
    expression: 'expr_star',
    hood: 'hood_strawberry',
  },
  {
    ...SAMPLE_AVATAR,
    top: 'top_bomber',
    bottom: 'bottom_cream_joggers',
    shoes: 'shoes_green_high',
    hair: 'hair_12',
    hairColor: '#3A2E2B',
    expression: 'expr_smile',
    hood: 'hood_apple',
  },
  {
    ...SAMPLE_AVATAR,
    top: 'top_sweat',
    bottom: 'bottom_cream_shorts',
    shoes: 'shoes_classic',
    hair: 'hair_6',
    hairColor: '#7E8CC4',
    expression: 'expr_laugh',
    extra: 'extra_headphones',
  },
  {
    ...SAMPLE_AVATAR,
    base: 'chubby',
    top: 'top_zip_hoodie',
    bottom: 'bottom_leggings',
    shoes: 'shoes_runner',
    hair: 'hair_9',
    hairColor: '#6B4A3A',
    expression: 'expr_wink',
    extra: 'extra_headband',
  },
  {
    ...SAMPLE_AVATAR,
    top: 'top_tank',
    bottom: 'bottom_bike_shorts',
    shoes: 'shoes_classic',
    hair: 'hair_10',
    hairColor: '#A8744F',
    expression: 'expr_content',
    extra: 'extra_towel',
  },
  {
    ...SAMPLE_AVATAR,
    base: 'round',
    top: 'top_tee_green',
    bottom: 'bottom_cargo_cream',
    shoes: 'shoes_dark',
    hair: 'hair_19',
    hairColor: '#3A2E2B',
    expression: 'expr_star',
    extra: 'extra_cap',
  },
];

// ---------------------------------------------------------------------------
// v2 部件英文描述（對應概念圖與任務 A 規格）
// ---------------------------------------------------------------------------
const BUILD = {
  normal: 'average 3.5-head toy-figure build',
  chubby: 'chubby, soft and round 3.5-head toy-figure build',
  round:
    'very round 3.5-head toy-figure build like a cute inflated balloon — cheerful, tidy and full of energy, never sloppy',
};

const FACE = {
  face_1: 'a cute round face',
  face_2: 'a soft oval face',
  face_3: 'a soft rounded-square face',
};

const TOPS = {
  top_raglan:
    'the garment AND both arms with hands: a cream sporty raglan T-shirt with forest-green short raglan sleeves, forest-green crew neckband, and a small forest-green shield emblem on the left chest, bare lower arms and cute rounded hands',
  top_polo:
    'the garment AND both arms with hands: a cream short-sleeve polo shirt with a forest-green collar, forest-green buttoned placket, forest-green sleeve cuff trim, and a small shield emblem on the chest, bare lower arms and cute rounded hands',
  top_tee_green:
    'the garment AND both arms with hands: a forest-green sporty short-sleeve T-shirt with a dark-green neckband and a small cream shield emblem on the chest, bare lower arms and cute rounded hands',
  top_tee_cream:
    'the garment AND both arms with hands: a cream sporty short-sleeve T-shirt with a soft beige neckband and a small forest-green shield emblem on the chest, bare lower arms and cute rounded hands',
  top_tank:
    'the garment AND both arms with hands: a sleeveless cream athletic tank top with forest-green neckline and armhole trim, bare shoulders, bare arms and cute rounded hands',
  top_singlet:
    'the garment AND both arms with hands: a sleeveless forest-green athletic singlet with dark-green trim and a small cream shield emblem on the chest, bare shoulders, bare arms and cute rounded hands',
  top_crop:
    'the garment AND both arms with hands: a sleeveless forest-green cropped athletic sports top with a cream bottom elastic band and cream neckline trim (short hem exposing the waist below), bare shoulders, bare arms and cute rounded hands',
  top_hoodie:
    'the garment AND both arms with hands: a pullover hoodie with a cream torso, forest-green long sleeves with dark-green ribbed cuffs, a forest-green hood visible behind the collar, a front kangaroo pocket, drawstrings, and forest-green ribbed hem; cute bare rounded hands extending from the wrists',
  top_zip_hoodie:
    'the garment AND both arms with hands: a forest-green full-zip hoodie with long sleeves, a dark-green hood behind the collar, cream front zipper, split front pockets, drawstrings, and ribbed cuffs and hem; cute bare rounded hands extending from the wrists',
  top_track:
    'the garment AND both arms with hands: a cream athletic track jacket with a forest-green stand collar, front zipper, small shield emblem, forest-green long sleeves with cream outer stripes, and ribbed cuffs and hem; cute bare rounded hands extending from the wrists',
  top_sweat:
    'the garment AND both arms with hands: a cozy cream long-sleeve crewneck sweatshirt with soft beige ribbed collar, cuffs, and bottom hem; cute bare rounded hands extending from the wrists',
  top_bomber:
    'the garment AND both arms with hands: a forest-green long-sleeve bomber jacket with cream striped ribbed collar, cuffs, and hem, front zipper, and diagonal welt pockets; cute bare rounded hands extending from the wrists',
  top_varsity:
    'the garment AND both arms with hands: a sporty varsity jacket with a forest-green torso, cream long sleeves, front snap buttons, small cream shield emblem, and green-and-cream striped ribbed collar, cuffs, and hem; cute bare rounded hands extending from the wrists',
  top_vest:
    'the garment AND both arms with hands: a sleeveless cream V-neck knit sweater vest with forest-green striped V-neck, armhole, and bottom hem trim, bare shoulders, bare arms and cute rounded hands',
};

/** 兩腿之間（畫布中線 ±20 px、胯下 y≈965 往下）：下裝、身體只在這裡清細縫（褲頭、抽繩的亮部反光不能動） */
const SEAM_ZONE = { x0: 492, x1: 532, y0: 950, y1: 1536 };

/** 奶油色單品：第一輪 GPT 畫成跟皮膚一樣的桃色（短褲貼著光腿，看起來像沒穿）→ 指定色號、明講不要膚色 */
const ivory = (what) =>
  `${what} pale ivory off-white cream (about #F3EBDD where lit), clearly paler and less orange than the skin — never peach, beige, tan or skin-colored`;

const BOTTOMS = {
  bottom_trim_shorts:
    'forest-green athletic shorts with cream side trim stripes and curved cream hem trim',
  bottom_cream_shorts: `clean pale ivory cream athletic shorts with subtle soft seams; ${ivory('the fabric is')}`,
  bottom_drawstring_shorts:
    'forest-green athletic shorts with a cream front waistband drawstring bow and cream hem trim',
  bottom_cargo_shorts: 'forest-green sporty cargo shorts with boxy flap side pockets',
  bottom_bike_shorts: 'fitted forest-green mid-thigh athletic bike shorts',
  bottom_track_pants:
    'long forest-green athletic track pants with cream side stripes running down both legs to the ankles',
  bottom_joggers: 'long forest-green athletic jogger sweatpants with ribbed gathered ankle cuffs',
  bottom_cream_joggers: `long pale ivory cream athletic jogger sweatpants with ribbed gathered ankle cuffs; ${ivory('the fabric is')}`,
  bottom_cargo_green:
    'long forest-green cargo pants with mid-thigh side flap pockets and ankle cuffs',
  bottom_cargo_gray: 'long stone-gray cargo pants with mid-thigh side flap pockets and ankle cuffs',
  bottom_cargo_cream: `long pale ivory cream cargo pants with mid-thigh side flap pockets and ankle cuffs; ${ivory('the fabric is')}`,
  bottom_leggings: 'fitted forest-green 3/4 cropped athletic leggings ending just below the knees',
  bottom_skirt_green: 'a forest-green A-line pleated tennis skirt',
  bottom_skirt_cream: 'a cream A-line pleated tennis skirt with forest-green hem stripes',
};

const SHOES = {
  shoes_classic:
    'a pair of chunky rounded cream low-top toy sneakers with forest-green side accents and white tall crew socks with two forest-green horizontal stripes',
  shoes_white:
    'a pair of chunky rounded clean white low-top toy sneakers with short white ankle socks',
  shoes_green:
    'a pair of chunky rounded forest-green low-top toy sneakers with cream soles, cream laces, and cream crew socks',
  shoes_high:
    'a pair of chunky rounded cream high-top toy sneakers with forest-green accents and short white socks peeking at the top',
  shoes_green_high:
    'a pair of chunky rounded forest-green high-top toy sneakers with cream toe caps, cream soles, and cream socks peeking at the top',
  shoes_runner:
    'a pair of chunky cream athletic running sneakers with sculpted forest-green soles and white tall socks with a forest-green stripe',
  shoes_slipon: `a pair of chunky rounded pale ivory cream slip-on sneakers with no socks; ${ivory('the shoes are')}`,
  shoes_dark:
    'a pair of chunky dark forest-green athletic running sneakers with cream soles and white tall socks with two dark-green stripes',
};

const EYES = {
  eyes_dot:
    'a pair of small glossy dark-brown oval dot eyes, each with one crisp white highlight dot, and tiny soft curved eyebrows above',
  eyes_laugh: 'a pair of cheerful laughing eyes shaped like thick rounded > < marks',
  eyes_wink:
    'a winking pair of eyes: the left eye is a small glossy dark-brown dot eye with a white highlight, and the right eye is happily closed in an upward ^ arc',
  eyes_star: 'a pair of cute golden five-pointed star-shaped eyes with soft highlights',
  eyes_happy: 'a pair of happy closed smiling eyes shaped like two soft upward ^ ^ arcs',
  eyes_closed: 'a pair of gently closed blinking eyes shaped like two soft downward curved lines',
};

const MOUTH = {
  mouth_smile: 'a cute gentle curved smiling mouth',
  mouth_laugh: 'a cheerful open D-shaped laughing mouth with a small pink tongue inside',
  mouth_o: "a cute small surprised 'o'-shaped oval mouth",
  mouth_grin: 'a big wide open happy grinning mouth showing upper teeth and a little pink tongue',
  mouth_smirk: 'a playful confident lopsided smiling smirk',
};

const HAIR_DESC = {
  1: 'a short rounded bob with choppy bangs and a cute single ahoge strand on top',
  2: 'long straight hair with neat blunt straight bangs',
  3: 'hair tied up in a cute high top bun with soft parted bangs',
  4: 'twin low pigtails with soft center-parted bangs and small hair ties',
  5: 'neat short boyish hair with spiky textured bangs',
  6: 'fluffy medium curly bob hair with soft bouncy curls',
  7: 'layered medium shoulder-length hair with wispy bangs and a small ahoge on top',
  8: 'a neat chin-length bob with full straight blunt bangs',
  9: 'long wavy hair with big soft voluminous waves and soft bangs',
  10: 'hair styled into a single side braid draped over one shoulder with a small green tie',
  11: 'short fluffy tousled boy hair with a cute little stray cowlick on top',
  12: 'short textured spiky boy hair with dynamic layered bangs',
  13: 'short neat boy hair with a soft side-parted comma fringe',
  14: 'short stylish boy hair with swept-up front quiff bangs',
  15: 'short fluffy curly hair with tight bouncy curls on top',
  16: 'a super short tidy buzz-cut hairstyle',
  17: 'short softly wavy boy hair with full rounded bangs',
  18: 'short boy hair with soft fluffy side-swept bangs',
  19: 'short boy hair with soft center-parted curtain bangs',
};

const HOODS = {
  hood_apple:
    'a big fruit-shaped hood shell around the head with an oval face opening: glossy red apple shell with a warm lighter-red inner rim, curved brown stem, and cute green leaf on top',
  hood_strawberry:
    'a big fruit-shaped hood shell around the head with an oval face opening: bright red strawberry shell dotted with tiny yellow seeds, pinkish-red inner rim, and a lush green leafy calyx crown with stem on top',
  hood_pineapple:
    'a big fruit-shaped hood shell around the head with an oval face opening: golden-yellow pineapple shell with subtle sculpted diamond crisscross texture, pale yellow inner rim, and a spiky green leaf crown on top',
  hood_peach:
    'a big fruit-shaped hood shell around the head with an oval face opening: soft pastel pink peach shell with a subtle top cleft dimple, pale peach inner rim, tiny stem, and green leaf on top',
  hood_orange:
    'a big fruit-shaped hood shell around the head with an oval face opening: bright tangerine orange shell with light orange inner rim, tiny stem, green leaf on top, and a cute little orange slice accent on the upper right',
  hood_grape:
    'a big fruit-shaped hood shell around the head with an oval face opening: plump purple grape-cluster shell made of glossy rounded grape spheres around the face, lavender inner rim, brown stem, and green leaf on top',
  hood_watermelon:
    'a big fruit-shaped hood shell around the head with an oval face opening: green watermelon shell with dark-green wavy vertical stripes, pale-green rind and bright red inner rim, and a curly green tendril stem on top',
  hood_lemon:
    'a big fruit-shaped hood shell around the head with an oval face opening: bright sunny yellow lemon shell with cute subtle pointed tips, pale yellow inner rim, tiny stem, and green leaf on top',
  hood_dragonfruit:
    'a big fruit-shaped hood shell around the head with an oval face opening: vibrant magenta-pink dragonfruit shell with green-tipped sculpted scales around the outside and a creamy white inner rim dotted with tiny black seeds',
  hood_blueberry:
    'a big fruit-shaped hood shell around the head with an oval face opening: deep blue-purple blueberry shell with soft periwinkle inner rim and a cute star-shaped five-point calyx crown on top',
  hood_kiwi:
    'a big fruit-shaped hood shell around the head with an oval face opening: warm fuzzy brown kiwi shell with a vibrant green inner rim dotted with tiny black kiwi seeds',
  hood_cherry:
    'a big fruit-shaped hood shell around the head with an oval face opening: glossy cherry-red shell with lighter red inner rim, tall curved green-brown stem, and a green leaf on top',
};

const EXTRAS = {
  extra_glasses: 'thin dark-brown round eyeglasses with subtle translucent lenses',
  extra_headphones:
    'chunky over-ear wireless headphones with a cream headband and forest-green ear cups',
  extra_headband: 'a sporty cream fabric forehead sweatband with a forest-green center stripe',
  extra_cap: 'a sporty forest-green baseball cap with a curved brim and cream top button',
  extra_wristband:
    'a sporty forest-green wrist sweatband with a cream center stripe on the left wrist',
  extra_watch: 'a sporty forest-green smartwatch with a dark square screen on the right wrist',
  extra_towel: 'a soft cream sports towel with forest-green end stripes draped around the neck',
  extra_bottle:
    'a cream insulated sports water bottle with a forest-green screw cap and small green emblem, held in the right hand with cute fingers gripping the side',
};

const SPRITE = {
  idle: 'relaxed, gentle smile',
  proud: 'proud, chest out, little sparkles',
  ok: 'content, small smile',
  full: 'happily full after a big meal',
  oily: 'a bit greasy-faced after fried food, wry smile',
  sugary: 'a little dizzy from a sugar rush, candy sparkles',
  late: 'drowsy late at night, tiny crescent moon',
  energy: 'energetic and ready to exercise',
  cheer: 'cheering with tiny arms up',
  sleepy: 'sleepy, eyes closed, little zzz',
};

const PLATFORM = {
  platform_basic: 'a round pastel stage platform (an oval disc seen from slightly above)',
  platform_rainbow: 'a round stage platform with soft rainbow stripes',
  platform_gold: 'a round golden stage platform with sparkles',
  platform_star: 'a round night-blue stage platform with little stars',
};

const APPLE = {
  apple_0_whole: 'a whole fresh red apple with a leaf',
  apple_1_bite: 'a red apple with one cute bite taken out',
  apple_2_healthy: 'an extra shiny, sparkling healthy apple with a leaf',
};

const MOVE = {
  march: 'marching in place',
  jack_low: 'a low-impact jumping jack (stepping out, arms up)',
  squat: 'a bodyweight squat',
  lunge: 'a forward lunge',
  plank: 'a forearm plank',
  climber: 'a slow mountain climber',
  leg_raise: 'a lying leg raise',
  stretch: 'a standing side stretch',
};

// 去背螢幕色指定：有綠色（墨綠服裝／鞋／配件、有葉子的頭套）用洋紅底；粉紅或紫色為主用綠底
const KEY_BY_ITEM = {
  // 上衣（含墨綠元素用洋紅底）
  top_raglan: 'magenta',
  top_polo: 'magenta',
  top_tee_green: 'magenta',
  top_tee_cream: 'magenta',
  top_tank: 'magenta',
  top_singlet: 'magenta',
  top_crop: 'magenta',
  top_hoodie: 'magenta',
  top_zip_hoodie: 'magenta',
  top_track: 'magenta',
  top_bomber: 'magenta',
  top_varsity: 'magenta',
  top_vest: 'magenta',
  // 下裝（含墨綠元素用洋紅底）
  bottom_trim_shorts: 'magenta',
  bottom_drawstring_shorts: 'magenta',
  bottom_cargo_shorts: 'magenta',
  bottom_bike_shorts: 'magenta',
  bottom_track_pants: 'magenta',
  bottom_joggers: 'magenta',
  bottom_cargo_green: 'magenta',
  bottom_leggings: 'magenta',
  bottom_skirt_green: 'magenta',
  bottom_skirt_cream: 'magenta',
  // 鞋子（含墨綠元素用洋紅底）
  shoes_classic: 'magenta',
  shoes_green: 'magenta',
  shoes_high: 'magenta',
  shoes_green_high: 'magenta',
  shoes_runner: 'magenta',
  shoes_dark: 'magenta',
  // 頭套：有葉子／綠色用洋紅底，粉紅或紫色為主用綠底
  hood_apple: 'magenta',
  hood_strawberry: 'magenta',
  hood_pineapple: 'magenta',
  hood_orange: 'magenta',
  hood_lemon: 'magenta',
  hood_watermelon: 'magenta',
  hood_kiwi: 'magenta',
  hood_cherry: 'magenta',
  hood_peach: 'green',
  hood_dragonfruit: 'green',
  hood_grape: 'green',
  hood_blueberry: 'green',
  // 配件（含墨綠用洋紅底）
  extra_headphones: 'magenta',
  extra_headband: 'magenta',
  extra_cap: 'magenta',
  extra_wristband: 'magenta',
  extra_watch: 'magenta',
  extra_towel: 'magenta',
  extra_bottle: 'magenta',
};

const HAIR_PAINT =
  'Paint the hair neutral light gray (#BDBDBD) with slightly darker gray cel shading, dark-brown (#3A2E2B) outlines and a few soft white highlights. Use no other hue — the app recolors the hair.';

const HAIR_PAINT_3D =
  'Paint the hair neutral light gray (#BDBDBD) in smooth matte sculpted 3D clay/vinyl with soft studio shading and gentle white specular highlights, no ink outlines. Use no other hue — the app recolors the hair.';

/** 頭髮、五官、頭套、配件可以改成畫風本來的造型（refine） */
const REFINE_HINT =
  'natural anime forms in the target style (e.g. hair clumps and strands, anime eye shapes)';

// figure3d 拆件小圖對應表（只有約 100px，純當設計參考）
const P_GIRL = 'art-work/out/figure-parts-02';
const P_BOY = 'art-work/out/figure-parts';
const FIGURE3D_DESIGN_REFS = {
  // 上衣（14）
  top_raglan: `${P_GIRL}/tops/01.png`,
  top_polo: `${P_GIRL}/tops/02.png`,
  top_tee_green: `${P_BOY}/tops/03.png`,
  top_tee_cream: `${P_BOY}/tops/06.png`,
  top_tank: `${P_GIRL}/tops/06.png`,
  top_singlet: `${P_BOY}/tops/05.png`,
  top_crop: `${P_GIRL}/tops/07.png`,
  top_hoodie: `${P_GIRL}/tops/04.png`,
  top_zip_hoodie: `${P_BOY}/tops/08.png`,
  top_track: `${P_GIRL}/tops/05.png`,
  top_sweat: `${P_GIRL}/tops/08.png`,
  top_bomber: `${P_GIRL}/tops/09.png`,
  top_varsity: `${P_BOY}/tops/10.png`,
  top_vest: `${P_GIRL}/tops/10.png`,
  // 下裝（14）
  bottom_trim_shorts: `${P_GIRL}/bottoms/01.png`,
  bottom_cream_shorts: `${P_GIRL}/bottoms/02.png`,
  bottom_drawstring_shorts: `${P_GIRL}/bottoms/04.png`,
  bottom_cargo_shorts: `${P_BOY}/bottoms/03.png`,
  bottom_bike_shorts: `${P_GIRL}/bottoms/09.png`,
  bottom_track_pants: `${P_GIRL}/bottoms/05.png`,
  bottom_joggers: `${P_BOY}/bottoms/07.png`,
  bottom_cream_joggers: `${P_BOY}/bottoms/05.png`,
  bottom_cargo_green: `${P_BOY}/bottoms/06.png`,
  bottom_cargo_gray: `${P_BOY}/bottoms/08.png`,
  bottom_cargo_cream: `${P_BOY}/bottoms/09.png`,
  bottom_leggings: `${P_GIRL}/bottoms/10.png`,
  bottom_skirt_green: `${P_GIRL}/bottoms/07.png`,
  bottom_skirt_cream: `${P_GIRL}/bottoms/08.png`,
  // 鞋子（8）
  shoes_classic: `${P_GIRL}/shoes/01.png`,
  shoes_white: `${P_GIRL}/shoes/02.png`,
  shoes_green: `${P_GIRL}/shoes/06.png`,
  shoes_high: `${P_GIRL}/shoes/05.png`,
  shoes_green_high: `${P_GIRL}/shoes/03.png`,
  shoes_runner: `${P_BOY}/shoes/04.png`,
  shoes_slipon: `${P_GIRL}/shoes/04.png`,
  shoes_dark: `${P_BOY}/shoes/05.png`,
  // 表情（眼睛／嘴巴）
  eyes_dot: `${P_GIRL}/expressions/01.png`,
  eyes_laugh: `${P_GIRL}/expressions/02.png`,
  eyes_wink: `${P_GIRL}/expressions/04.png`,
  eyes_star: `${P_GIRL}/expressions/05.png`,
  eyes_happy: `${P_GIRL}/expressions/06.png`,
  mouth_smile: `${P_GIRL}/expressions/01.png`,
  mouth_laugh: `${P_GIRL}/expressions/02.png`,
  mouth_o: `${P_GIRL}/expressions/03.png`,
  mouth_grin: `${P_GIRL}/expressions/05.png`,
  mouth_smirk: `${P_BOY}/expressions/06.png`,
  // 髮型（1..19，除了沒有對應小圖的 hair_2）
  hair_1: `${P_GIRL}/hair/01.png`,
  hair_3: `${P_GIRL}/hair/04.png`,
  hair_4: `${P_GIRL}/hair/05.png`,
  hair_5: `${P_GIRL}/hair/06.png`,
  hair_6: `${P_GIRL}/hair/07.png`,
  hair_7: `${P_GIRL}/hair/02.png`,
  hair_8: `${P_GIRL}/hair/03.png`,
  hair_9: `${P_GIRL}/hair/08.png`,
  hair_10: `${P_GIRL}/hair/09.png`,
  hair_11: `${P_BOY}/hair/01.png`,
  hair_12: `${P_BOY}/hair/02.png`,
  hair_13: `${P_BOY}/hair/09.png`,
  hair_14: `${P_BOY}/hair/04.png`,
  hair_15: `${P_BOY}/hair/05.png`,
  hair_16: `${P_BOY}/hair/06.png`,
  hair_17: `${P_BOY}/hair/07.png`,
  hair_18: `${P_BOY}/hair/08.png`,
  hair_19: `${P_BOY}/hair/03.png`,
  // 水果頭套（12）
  hood_apple: `${P_GIRL}/headwear/01-apple.png`,
  hood_strawberry: `${P_GIRL}/headwear/02-strawberry.png`,
  hood_pineapple: `${P_GIRL}/headwear/03-pineapple.png`,
  hood_peach: `${P_GIRL}/headwear/04-peach.png`,
  hood_orange: `${P_GIRL}/headwear/05-orange.png`,
  hood_grape: `${P_GIRL}/headwear/06-grape.png`,
  hood_watermelon: `${P_GIRL}/headwear/07-watermelon.png`,
  hood_lemon: `${P_GIRL}/headwear/08-lemon.png`,
  hood_dragonfruit: `${P_GIRL}/headwear/09-dragonfruit.png`,
  hood_blueberry: `${P_GIRL}/headwear/10-blueberry.png`,
  hood_kiwi: `${P_GIRL}/headwear/11-kiwi.png`,
  hood_cherry: `${P_GIRL}/headwear/12-cherry.png`,
  // 配件（8）
  extra_glasses: `${P_GIRL}/accessories/01-glasses.png`,
  extra_headphones: `${P_GIRL}/accessories/02-headphones.png`,
  extra_headband: `${P_GIRL}/accessories/03-headband.png`,
  extra_cap: `${P_BOY}/hair/11.png`,
  extra_wristband: `${P_GIRL}/accessories/04-wristband.png`,
  extra_watch: `${P_BOY}/accessories/06-watch.png`,
  extra_towel: `${P_BOY}/accessories/05-towel.png`,
  extra_bottle: `${P_GIRL}/accessories/05-bottle.png`,
};

/** 畫風專屬的設定（參考圖、畫風描述、拆件小圖、頭髮畫法） */
export const STYLE_SETS = {
  storybook: {
    face: (shape) =>
      `the bare head only: ${shape} with ears, a tiny rounded pink nose and a soft round pink blush on each cheek, skin in the same soft flat coloring as the style reference`,
    faceExclude: 'no eyes, no eyebrows, no mouth, no hair, no neck, no body',
    refineHint:
      'natural forms of the target picture-book style (e.g. soft rounded hair shapes, small dot eyes)',
  },
  figure3d: {
    stylePrompt:
      'soft 3D collectible vinyl-toy figure: smooth matte clay/vinyl surfaces, soft rounded volumes, soft studio light from the upper left, gentle ambient occlusion and soft contact shadows, no ink outlines',
    face: (shape) =>
      `the bare head only: ${shape} with cute rounded ears, a tiny sculpted nose, and soft round pink blush on each cheek, smooth matte 3D vinyl-toy skin matching the style references`,
    faceExclude: 'no eyes, no eyebrows, no mouth, no hair, no neck, no body',
    hairPaint: HAIR_PAINT_3D,
    refineHint:
      'natural forms of the 3D toy style (e.g. sculpted hair clumps, small glossy dot eyes)',
    styleRefs: [
      {
        src: 'art-work/handoff/figure3d/concept_girl.jpg',
        name: 'concept_girl.jpg',
        note: 'STYLE REFERENCE (1/2): the 3D collectible vinyl-toy breakdown sheet (female set) showing target materials, lighting, colors and proportions.',
      },
      {
        src: 'art-work/handoff/figure3d/concept_boy.jpg',
        name: 'concept_boy.jpg',
        note: 'STYLE REFERENCE (2/2): the 3D collectible vinyl-toy breakdown sheet (male set) showing target materials, lighting, colors and proportions.',
      },
    ],
    designRefs: FIGURE3D_DESIGN_REFS,
    designRefNote: 'small, low-resolution crop: use it for the design only',
  },
};

/** 這個畫風用不到的占位圖層（收回時換成透明圖，套用時一起覆蓋） */
export const blankLayers = (style) => STYLE_SETS[style]?.blank ?? [];

/** 這個畫風指定的畫風參考圖（陣列）；沒列則回傳 null（改用 art-work/style/<style>.png） */
export const styleRefsFor = (style) => STYLE_SETS[style]?.styleRefs ?? null;

/**
 * 不交給 AI 的圖層（保留占位圖）：overlay_*（半透明特效）。
 *
 * 依素材清單（gen-placeholders --out 的 index.json）與 avatarCatalog.json 產生工作清單，
 * 順序就是生成順序：先畫的會被後面的拿去當設計參考（臉、身體 normal→chubby/round、上衣 normal→chubby/round、
 * 下裝 normal→chubby/round、鞋子、五官、膨脹臉頰、前髮→後髮、頭套、配件、台座、小精靈、蘋果、跟練）。
 */
export function buildJobs(index, style) {
  const set = STYLE_SETS[style] ?? {};
  const byName = new Map(index.map((a) => [a.name, a]));
  const jobs = [];
  const designRefFor = (refKey) => {
    const src = set.designRefs?.[refKey];
    if (!src) return {};
    return {
      designRef: src,
      designRefNote: set.designRefNote ?? 'small, low-resolution crop: use it for the design only',
    };
  };

  const add = (name, group, spec) => {
    const a = byName.get(spec.kind === 'hair' ? `${name}_fill` : name);
    if (!a) return;
    jobs.push({
      name,
      group,
      dir: a.dir,
      w: a.w,
      h: a.h,
      kind: 'layer',
      deps: [],
      harmonize: false,
      refine: REFINE.test(name),
      refineHint: set.refineHint ?? REFINE_HINT,
      ...(set.stylePrompt && { stylePrompt: set.stylePrompt }),
      ...spec,
    });
  };

  // 1. 臉 3
  for (const name of AVATAR_CATALOG.faces) {
    const shape = FACE[name];
    add(name, 'avatar', {
      desc: set.face
        ? set.face(shape)
        : `the bare head only: ${shape} with ears, a tiny nose, and soft round pink cheek blush`,
      exclude: set.faceExclude ?? 'no eyes, no eyebrows, no mouth, no hair, no neck, no body',
      skinSource: name === 'face_1',
      harmonize: name !== 'face_1',
      ...(name !== 'face_1' && {
        deps: ['face_1'],
        designNote:
          'another face shape already drawn in this style — keep exactly the same skin color, material and shading.',
      }),
    });
  }

  // 1b. 身體 3（脖子、軀幹、腿、光腳、素色內搭短褲；手臂畫在上衣裡）：normal 照 face_1 的膚色，chubby／round 照 normal
  for (const base of AVATAR_CATALOG.builds) {
    add(`body_${base}`, 'avatar', {
      desc: `the bare base body only (${BUILD[base]}): the neck, the torso and both legs down to simple rounded bare feet, all in the same smooth matte 3D vinyl-toy skin, wearing only plain fitted light warm-gray inner shorts`,
      exclude:
        'no arms, no hands, no head, no face, no hair, no shirt, no other clothes, no socks, no shoes',
      harmonize: true,
      // 皮膚用綠底（洋紅底的話，皮膚的粉紅陰影會被細縫清理當成混到底色）；圓體型大腿貼在一起也要清縫
      key: 'green',
      seams: SEAM_ZONE,
      deps: [base === 'normal' ? 'face_1' : 'body_normal'],
      designNote:
        base === 'normal'
          ? 'the head already drawn for this rig — use exactly the same skin color, material and shading for all bare skin.'
          : 'the same base body already drawn on the average build — keep the skin color, material, shading and inner shorts identical; only the body shape changes to match the layout guide.',
    });
  }

  // 2. 上衣 14 × 3（每件先 normal，再 chubby／round 用 normal 當設計參考）
  for (const top of AVATAR_CATALOG.tops) {
    const desc = TOPS[top];
    const key = KEY_BY_ITEM[top];
    for (const base of AVATAR_CATALOG.builds) {
      add(`${top}_${base}`, 'avatar', {
        desc: `${desc} (${BUILD[base]})`,
        exclude:
          'no head, no face, no hair, no neck, no pants, no shorts, no skirt, no legs, no shoes',
        harmonize: true,
        ...(key && { key }),
        ...(base === 'normal'
          ? designRefFor(top)
          : {
              deps: [`${top}_normal`],
              designNote:
                'the same top already drawn on the average body — keep the design, colors and details identical; only the body shape changes to match the layout guide.',
            }),
      });
    }
  }

  // 3. 下裝 14 × 3（每件先 normal，再 chubby／round 用 normal 當設計參考）
  for (const bottom of AVATAR_CATALOG.bottoms) {
    const desc = BOTTOMS[bottom];
    const key = KEY_BY_ITEM[bottom];
    for (const base of AVATAR_CATALOG.builds) {
      add(`${bottom}_${base}`, 'avatar', {
        desc: `lower-body clothing only (${BUILD[base]}): ${desc}`,
        exclude:
          'no upper body, no shirt, no arms, no hands, no bare legs below the hem, no socks, no shoes',
        seams: SEAM_ZONE,
        ...(key && { key }),
        ...(base === 'normal'
          ? designRefFor(bottom)
          : {
              deps: [`${bottom}_normal`],
              designNote:
                'the same bottom already drawn on the average body — keep the design, colors and details identical; only the body shape changes to match the layout guide.',
            }),
      });
    }
  }

  // 4. 鞋子 8（三種體型共用、含襪子）
  for (const shoe of AVATAR_CATALOG.shoes) {
    const key = KEY_BY_ITEM[shoe];
    add(shoe, 'avatar', {
      desc: `footwear only: ${SHOES[shoe]}`,
      exclude: 'no pants, no shorts, no upper legs, no body, no floor, no ground shadow',
      ...(key && { key }),
      ...designRefFor(shoe),
    });
  }

  // 5. 眼睛 6、嘴巴 5（keepSize: true）
  for (const name of AVATAR_CATALOG.eyes) {
    add(name, 'avatar', {
      desc: `a pair of eyes only: ${EYES[name]}`,
      exclude: 'no face, no skin, no mouth, no blush, no hair',
      extra: 'Keep both sides at the same height and spacing as in the layout guide.',
      keepSize: true,
      ...designRefFor(name),
      // 眨眼用的閉眼：收圖時借點點眼的眉毛（不然眨眼那一下眉毛會不見）
      ...(name === 'eyes_closed' && { browsFrom: 'eyes_dot', deps: ['eyes_dot'] }),
    });
  }
  for (const name of AVATAR_CATALOG.mouths) {
    add(name, 'avatar', {
      desc: `a mouth only: ${MOUTH[name]}`,
      exclude: 'no face, no skin, no eyes, no nose, no blush',
      keepSize: true,
      ...designRefFor(name),
    });
  }

  // 6. 膨脹臉頰
  add('cheeks_puff', 'avatar', {
    desc: 'puffy cheeks only: two soft round cheek bulges on the left and right sides of the lower face, skin colored with soft round pink blush',
    exclude: 'no eyes, no mouth, no hair, no ears, no nose',
    harmonize: true,
  });

  // 7. 前髮 19（kind: 'hair'）
  const hairPaint = set.hairPaint ?? HAIR_PAINT;
  for (const h of AVATAR_CATALOG.hair) {
    const k = h.replace(/^hair_/, '');
    add(`hair_front_${k}`, 'avatar', {
      kind: 'hair',
      desc: `the FRONT hair only (bangs / fringe and the front locks in front of the face) of ${HAIR_DESC[k]}, matching the layout guide`,
      exclude: 'no face, no skin, no eyes, no back hair, no hat',
      extra: hairPaint,
      ...designRefFor(h),
    });
  }

  // 8. 後髮 19（用同編號的前髮當設計參考）
  for (const h of AVATAR_CATALOG.hair) {
    const k = h.replace(/^hair_/, '');
    add(`hair_back_${k}`, 'avatar', {
      kind: 'hair',
      desc: `the BACK hair only (the hair mass behind the head that shows around and below the face) of ${HAIR_DESC[k]}, matching the layout guide`,
      exclude: 'no face, no skin, no bangs, no hat',
      extra: hairPaint,
      deps: [`hair_front_${k}`],
      designNote: 'the matching front hair of the same hairstyle, already drawn.',
      ...designRefFor(h),
    });
  }

  // 9. 頭套 12（refine）
  for (const hood of AVATAR_CATALOG.hoods) {
    const key = KEY_BY_ITEM[hood];
    add(hood, 'avatar', {
      desc: HOODS[hood],
      exclude:
        'no face, no skin, no eyes, no mouth, no hair, no body — the oval face opening must stay completely empty flat background',
      refine: true,
      ...(key && { key }),
      ...designRefFor(hood),
    });
  }

  // 10. 配件：頭／臉 4 個各一張；身上 4 個 × 3 體型（normal 先畫）
  for (const [extraId, slot] of Object.entries(AVATAR_CATALOG.extras)) {
    const key = KEY_BY_ITEM[extraId];
    if (slot !== 'body') {
      add(extraId, 'avatar', {
        desc: `an accessory only: ${EXTRAS[extraId]}`,
        exclude: 'no head, no face, no hair, no body',
        ...(key && { key }),
        ...designRefFor(extraId),
      });
    } else {
      for (const base of AVATAR_CATALOG.builds) {
        add(`${extraId}_${base}`, 'avatar', {
          desc: `a body accessory only (${BUILD[base]}): ${EXTRAS[extraId]}`,
          exclude:
            extraId === 'extra_bottle'
              ? 'no body, no shirt, no arm, no head — draw only the bottle and the small gripping fingers shown in the layout guide'
              : 'no body, no shirt, no arm, no hand, no head',
          harmonize: extraId === 'extra_bottle',
          ...(key && { key }),
          ...(base === 'normal'
            ? designRefFor(extraId)
            : {
                deps: [`${extraId}_normal`],
                designNote:
                  'the same accessory already drawn on the average body — keep the design, colors and details identical; only adjust position and scale to match the layout guide.',
              }),
        });
      }
    }
  }

  // 11. 台座 4
  for (const [name, desc] of Object.entries(PLATFORM)) {
    add(name, 'platform', {
      desc: `${desc}, for the character to stand on`,
      exclude: 'no character, no text',
      ...(name !== 'platform_basic' && {
        deps: ['platform_basic'],
        designNote: 'the basic platform already drawn — same shape and perspective.',
      }),
    });
  }

  // 12. 小精靈 10
  for (const [mood, desc] of Object.entries(SPRITE)) {
    add(`sprite_${mood}`, 'sprite', {
      desc: `the mascot: a small round cat spirit wearing a sports headband — ${desc}`,
      exclude: 'no speech bubble, no text, no background scenery',
      ...(mood !== 'idle' && {
        deps: ['sprite_idle'],
        designNote:
          'the same cat mascot already drawn (idle) — keep the character design identical, only the expression and pose change.',
      }),
    });
  }

  // 13. 蘋果 3
  for (const [name, desc] of Object.entries(APPLE)) {
    add(name, 'apple', { desc, exclude: 'no text, no character' });
  }

  // 14. 跟練動作卡（moves 群組）
  for (const [name, desc] of Object.entries(MOVE)) {
    add(`move_${name}`, 'moves', {
      desc: `an exercise demo card: a friendly simple person doing ${desc}, in exactly the pose shown, on the rounded tile with a floor line`,
      exclude: 'no text, no arrows, no numbers',
    });
  }

  return jobs;
}

/** 單一圖層的任務說明（放在所有參考圖後面） */
export function layerTask(job, keyName, keyHex) {
  return [
    `Redraw ONLY this layer: ${job.desc}.`,
    'Rules:',
    job.stylePrompt
      ? `1. Match the style references exactly — ${job.stylePrompt}.`
      : '1. Match the style reference exactly: line color and weight, shading, color palette, level of detail.',
    job.keepSize
      ? '2. Center it exactly where the layout guide has it (same position, same spacing between left and right) so it stacks with the other layers of the rig. Its size and shape follow the style reference — it may be smaller or bigger than the placeholder. Do not crop, zoom or rotate the picture.'
      : job.refine
        ? `2. Keep the same position and overall size as the layout guide so it stacks with the other layers of the rig; you may refine the shape into ${job.refineHint} but stay within roughly the same area. Do not crop, zoom, rotate or move it.`
        : '2. Keep exactly the same position, size, silhouette and proportions as the layout guide so it stacks perfectly with the other layers of the rig. Do not crop, zoom, rotate or move it.',
    `3. Draw nothing else${job.exclude ? ` (${job.exclude})` : ''}.`,
    `4. Everything outside the drawing must be perfectly flat pure ${keyName} (${keyHex}) — no gradient, no shadow, no texture, no border, no ground. Never use ${keyName} or similar colors inside the drawing.`,
    '5. No text, no watermark, no signature.',
    job.extra ?? '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** 畫風樣張的提示詞（參考圖＝目前占位角色） */
export function styleTask(style) {
  return [
    'The image is a rough flat placeholder of a mobile-game character. Redraw it as polished, finished character art — not a flat vector icon.',
    `Art style: ${style.prompt}`,
    `Character: a cute college student figure, ${AVATAR_CATALOG.heads} heads tall; full body, front view, standing straight with arms slightly away from the body, calm friendly expression, cream raglan T-shirt with forest-green sleeves, forest-green athletic shorts with cream trim, white striped socks and cream sneakers, short brown hair.`,
    `Keep the same pose, the same ${AVATAR_CATALOG.heads}-heads-tall proportions, framing (same size and position in the picture) and outfit.`,
    'Background: plain solid white. No text, no logo, no border, no floor, no shadow, no extra objects.',
  ].join('\n');
}
