// 每個素材怎麼請 AI 重畫：描述、不要畫的東西、相依（先畫好的當設計參考）、要不要統一膚色。
// 提示詞用英文（模型比較聽話）；健康安全：不描述「胖／瘦」好壞，round 體型一律「圓滾滾、可愛、有精神」。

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
const REFINE = /^(hair_|eyes_|brows_|mouth_|acc_|sprite_)/;

export const GROUPS = ['avatar', 'sprite', 'platform', 'apple', 'moves'];
export const DEFAULT_GROUPS = ['avatar', 'sprite', 'platform', 'apple'];

/** 預設角色（樣張、預覽用） */
export const SAMPLE_AVATAR = {
  face: 'face_1',
  eyes: 'eyes_2',
  brows: 'brows_1',
  mouth: 'mouth_1',
  hair: 'hair_1',
  hairColor: '#6B4A3A',
  outfit: 'outfit_1',
  acc: null,
};

/** 預覽表：每格一個組合（檢查換裝、體型、髮型、髮色、表情有沒有對齊） */
export const PREVIEW_AVATARS = [
  ...[1, 2, 3, 4, 5].map((n) => ({ ...SAMPLE_AVATAR, outfit: `outfit_${n}` })),
  { ...SAMPLE_AVATAR, base: 'chubby', face: 'face_2', outfit: 'outfit_2' },
  { ...SAMPLE_AVATAR, base: 'round', face: 'face_3', outfit: 'outfit_3', puff: true },
  { ...SAMPLE_AVATAR, hair: 'hair_2', hairColor: '#2B2B2B', eyes: 'eyes_1', mouth: 'mouth_2' },
  { ...SAMPLE_AVATAR, hair: 'hair_3', hairColor: '#E8A3AE', eyes: 'eyes_3', mouth: 'mouth_smile' },
  { ...SAMPLE_AVATAR, hair: 'hair_4', hairColor: '#F2C94C', eyes: 'eyes_4', brows: 'brows_2' },
  { ...SAMPLE_AVATAR, hair: 'hair_5', hairColor: '#8E9BB5', mouth: 'mouth_o', brows: 'brows_3' },
  { ...SAMPLE_AVATAR, hair: 'hair_6', hairColor: '#B5651D', acc: 'acc_crown', face: 'face_2' },
];

const OUTFIT = {
  1: 'a light-blue sporty T-shirt with a small yellow star, orange athletic shorts, white sneakers',
  2: 'a pink hoodie with a front pocket and drawstrings, blue-gray sweatpants, white sneakers',
  3: 'mint-green pajamas with long sleeves and long pants, white buttons and polka dots, white sneakers',
  4: 'a white T-shirt under light-blue denim overalls with gold buttons, white sneakers',
  5: 'a white blouse with puffy short sleeves, a butter-yellow knit vest, a pink pleated skirt, white sneakers',
};
const BUILD = {
  normal: 'average build',
  chubby: 'chubby, soft and round build',
  round:
    'very round build like a cute inflated balloon — cheerful, tidy and full of energy, never sloppy',
};
const FACE = {
  face_1: 'a round face',
  face_2: 'an oval face',
  face_3: 'a soft rounded-square face',
};
const EYES = {
  eyes_1:
    'big brown anime eyes: gradient iris (dark top, light bottom), dark pupil, two white highlights, thick upper lash line',
  eyes_2: 'big sparkly blue anime eyes with a star-shaped sparkle and two white highlights',
  eyes_3:
    'happy closed eyes shaped like upside-down U arcs (^ ^) with a small lash at each outer corner',
  eyes_4: 'big purple anime eyes with long eyelashes at each outer corner',
  eyes_closed:
    'gently closed eyes for blinking: a soft downward-curved line with small lashes at each outer corner',
};
const BROWS = {
  brows_1: 'soft arched eyebrows',
  brows_2: 'thick straight eyebrows',
  brows_3: 'thin, high-arched eyebrows',
};
const MOUTH = {
  mouth_1: 'a small gentle smile (one curved line)',
  mouth_2: 'an open happy smile (D shape) with a little tongue',
  mouth_3: "a cat-like 'w' mouth",
  mouth_4: 'a playful lopsided smirk',
  mouth_smile: 'a big open laughing smile with a little tongue',
  mouth_o: "a small surprised 'o' mouth",
};
const ACC = {
  acc_chef_hat: 'a white chef hat on top of the head',
  acc_star_clip: 'a gold star hair clip',
  acc_shoe_clip: 'a tiny sneaker-shaped hair clip',
  acc_broccoli_hat: 'a cute broccoli-shaped hat',
  acc_moon_mask: 'a crescent-moon sleep mask pushed up on the forehead',
  acc_whistle: 'a coach whistle',
  acc_duo_band: 'a sporty buddy headband',
  acc_crown: 'a small golden crown',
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

const HAIR_PAINT =
  'Paint the hair neutral light gray (#BDBDBD) with slightly darker gray cel shading, dark-brown (#3A2E2B) outlines and a few soft white highlights. Use no other hue — the app recolors the hair.';

/**
 * 不交給 AI 的圖層（保留占位圖）：body_*（衣服圖層缺檔時的備用身體，平常看不到）、
 * blush、overlay_*（半透明特效，AI 重畫對不準又沒加分）。
 *
 * 依素材清單（gen-placeholders --out 的 index.json）產生工作清單，順序就是生成順序：
 * 先畫的會被後面的拿去當設計參考（同一套衣服三種體型、前後髮、小精靈各表情）。
 */
export function buildJobs(index) {
  const byName = new Map(index.map((a) => [a.name, a]));
  const jobs = [];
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
      // 頭髮、五官、頭飾、小精靈可以改成道地的二次元造型（範圍大致不變）；臉型、衣服要貼合身體，形狀不改
      refine: REFINE.test(name),
      ...spec,
    });
  };

  for (const [name, shape] of Object.entries(FACE)) {
    add(name, 'avatar', {
      desc: `the bare head only: ${shape} with ears and a tiny anime nose, skin with soft cel shading`,
      exclude: 'no eyes, no eyebrows, no mouth, no blush, no hair, no neck, no body',
      skinSource: name === 'face_1',
      harmonize: name !== 'face_1',
      ...(name !== 'face_1' && {
        deps: ['face_1'],
        designNote:
          'another face shape already drawn in this style — keep exactly the same skin color, outline and shading.',
      }),
    });
  }

  for (const base of ['normal', 'chubby', 'round']) {
    for (const n of [1, 2, 3, 4, 5]) {
      add(`outfit_${n}_${base}`, 'avatar', {
        desc: `the whole body below the head (${BUILD[base]}): neck, ${OUTFIT[n]}, arms and hands, legs and shoes`,
        exclude: 'no head, no face, no hair — everything above the neck stays empty background',
        harmonize: true,
        ...(base !== 'normal' && {
          deps: [`outfit_${n}_normal`],
          designNote:
            'the same outfit already drawn on the average body — keep the design, colors and details identical; only the body shape changes to match the layout guide.',
        }),
      });
    }
  }

  const feature = (table, what) => {
    for (const [name, desc] of Object.entries(table)) {
      add(name, 'avatar', {
        desc: `${what}: ${desc}`,
        exclude: 'no face, no skin, no other facial features',
        extra: 'Keep both sides at the same height and spacing as in the layout guide.',
      });
    }
  };
  feature(EYES, 'a pair of eyes only');
  feature(BROWS, 'a pair of eyebrows only');
  for (const [name, desc] of Object.entries(MOUTH)) {
    add(name, 'avatar', {
      desc: `a mouth only: ${desc}`,
      exclude: 'no face, no skin, no other facial features',
    });
  }

  add('cheeks_puff', 'avatar', {
    desc: 'puffy cheeks only: two round cheek bulges and the lower half of a puffed-out face outline, skin colored with a light blush',
    exclude: 'no eyes, no mouth, no hair, no ears',
    harmonize: true,
  });

  for (let k = 1; k <= 6; k++) {
    add(`hair_front_${k}`, 'avatar', {
      kind: 'hair',
      desc: `the FRONT hair only (bangs / fringe and the locks in front of the face) of hairstyle ${k}, exactly the shape in the layout guide`,
      exclude: 'no face, no skin, no eyes, no back hair',
      extra: HAIR_PAINT,
    });
  }
  for (let k = 1; k <= 6; k++) {
    add(`hair_back_${k}`, 'avatar', {
      kind: 'hair',
      desc: `the BACK hair only (the hair mass behind the head that shows around and below the face) of hairstyle ${k}, exactly the shape in the layout guide`,
      exclude: 'no face, no skin, no bangs',
      extra: HAIR_PAINT,
      deps: [`hair_front_${k}`],
      designNote: 'the matching front hair of the same hairstyle, already drawn.',
    });
  }

  for (const [name, desc] of Object.entries(ACC)) {
    add(name, 'avatar', {
      desc: `an accessory only: ${desc}`,
      exclude: 'no head, no hair, no face',
    });
  }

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

  for (const [name, desc] of Object.entries(APPLE)) {
    add(name, 'apple', { desc, exclude: 'no text, no character' });
  }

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
    '1. Match the style reference exactly: line color and weight, shading, color palette, level of detail.',
    job.refine
      ? '2. Keep the same position and overall size as the layout guide so it stacks with the other layers of the rig; you may refine the shape into natural anime forms in the target style (e.g. hair clumps and strands, anime eye shapes) but stay within roughly the same area. Do not crop, zoom, rotate or move it.'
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
    'The image is a rough flat placeholder of a mobile-game character. Redraw it as polished, finished 二次元 anime character art — not a flat vector icon.',
    `Art style: ${style.prompt}`,
    `Character: a cute anime college student, 4 heads tall (the head is about 1/4 of the total height): slim neck, natural torso, long straight legs; full body, front view, standing straight with arms slightly away from the body, calm friendly expression, ${OUTFIT[1]}, short brown hair.`,
    'Keep the same pose, the same 4-heads-tall proportions, framing (same size and position in the picture) and outfit; refine the hair and eyes into proper anime shapes (hair clumps and strands, big detailed anime eyes).',
    'Background: plain solid white. No text, no logo, no border, no floor, no shadow, no extra objects.',
  ].join('\n');
}
