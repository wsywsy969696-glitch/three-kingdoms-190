import { hexKey, hexLine, MAP_COLS, MAP_ROWS } from '../engine/hexMath.js';

export const TERRAIN_META = {
  water: { name: '水域', cost: 99, passable: false, defBonus: 0, elev: 0.08, color: 0x3b6e82 },
  plain: { name: '平原', cost: 1.0, passable: true, defBonus: 0, elev: 0.42, color: 0x8ea263 },
  road: { name: '官道', cost: 0.8, passable: true, defBonus: 0, elev: 0.45, color: 0xc8ae7d },
  forest: { name: '树林', cost: 1.5, passable: true, defBonus: 0.15, elev: 0.54, color: 0x5c7d48 },
  desert: { name: '戈壁', cost: 1.3, passable: true, defBonus: 0.05, elev: 0.56, color: 0xc6a574 },
  ford: { name: '渡口', cost: 1.2, passable: true, defBonus: -0.05, elev: 0.34, color: 0x7ca2a0 },
  mountain: { name: '山脉', cost: 99, passable: false, defBonus: 0.3, elev: 1.1, color: 0x7a776a },
  city: { name: '城池', cost: 0.9, passable: true, defBonus: 0.28, elev: 0.58, color: 0xb99d73 },
  pass: { name: '关隘', cost: 0.95, passable: true, defBonus: 0.35, elev: 0.72, color: 0x9b8e78 },
};

export const FACTIONS = {
  liuBei: { id: 'liuBei', name: '刘备', leader: '刘备', char: '刘', color: '#1f8a63', hex: 0x26a374, isPlayer: true },
  dongZhuo: { id: 'dongZhuo', name: '董卓', leader: '董卓', char: '董', color: '#9c2828', hex: 0xb03030, isPlayer: false },
  caoCao: { id: 'caoCao', name: '曹操', leader: '曹操', char: '曹', color: '#2b5ca3', hex: 0x356cb8, isPlayer: false },
  yuanShao: { id: 'yuanShao', name: '袁绍', leader: '袁绍', char: '袁', color: '#c99628', hex: 0xd9a632, isPlayer: false },
  hanFu: { id: 'hanFu', name: '韩馥', leader: '韩馥', char: '韩', color: '#7b8c3b', hex: 0x899b44, isPlayer: false },
  gongsunZan: { id: 'gongsunZan', name: '公孙瓒', leader: '公孙瓒', char: '公', color: '#c76f2a', hex: 0xd97d34, isPlayer: false },
  gongsunDu: { id: 'gongsunDu', name: '公孙度', leader: '公孙度', char: '辽', color: '#5c6b7a', hex: 0x6c7c8c, isPlayer: false },
  kongRong: { id: 'kongRong', name: '孔融', leader: '孔融', char: '孔', color: '#398f8c', hex: 0x44a39f, isPlayer: false },
  taoQian: { id: 'taoQian', name: '陶谦', leader: '陶谦', char: '陶', color: '#548c4f', hex: 0x629f5b, isPlayer: false },
  liuDai: { id: 'liuDai', name: '刘岱', leader: '刘岱', char: '岱', color: '#8f6b47', hex: 0xa17a52, isPlayer: false },
  kongZhou: { id: 'kongZhou', name: '孔伷', leader: '孔伷', char: '伷', color: '#7a5a8c', hex: 0x8c689e, isPlayer: false },
  yuanShu: { id: 'yuanShu', name: '袁术', leader: '袁术', char: '术', color: '#c95770', hex: 0xd9667e, isPlayer: false },
  zhangYang: { id: 'zhangYang', name: '张杨', leader: '张杨', char: '杨', color: '#7c6f59', hex: 0x8f8168, isPlayer: false },
  maTeng: { id: 'maTeng', name: '马腾', leader: '马腾', char: '马', color: '#8a5534', hex: 0x9e633d, isPlayer: false },
  liuBiao: { id: 'liuBiao', name: '刘表', leader: '刘表', char: '表', color: '#2b7d94', hex: 0x3690a8, isPlayer: false },
  sunJian: { id: 'sunJian', name: '孙坚', leader: '孙坚', char: '孙', color: '#b53f2f', hex: 0xc94938, isPlayer: false },
  liuYan: { id: 'liuYan', name: '刘焉', leader: '刘焉', char: '焉', color: '#6b4fa3', hex: 0x7b5db8, isPlayer: false },
  zhangLu: { id: 'zhangLu', name: '张鲁', leader: '张鲁', char: '鲁', color: '#4f7a66', hex: 0x5c8f78, isPlayer: false },
  liuYao: { id: 'liuYao', name: '刘繇', leader: '刘繇', char: '繇', color: '#2f8270', hex: 0x3b9682, isPlayer: false },
  yanBaihu: { id: 'yanBaihu', name: '严白虎', leader: '严白虎', char: '严', color: '#85583a', hex: 0x996644, isPlayer: false },
  wangLang: { id: 'wangLang', name: '王朗', leader: '王朗', char: '王', color: '#6c68a3', hex: 0x7c78b8, isPlayer: false },
  neutral: { id: 'neutral', name: '空城', leader: '无主', char: '空', color: '#857d70', hex: 0x9c9486, isPlayer: false },
};

// All 42 classic Romance of the Three Kingdoms XI cities (AD 190 Anti-Dong Zhuo Coalition)
export const CITIES_42 = [
  // 河北・辽东 (Hebei & Liaodong) — 5 cities
  { id: 'xiangping', name: '襄平', province: '幽州', col: 32, row: 2, faction: 'gongsunDu', size: 'normal', troops: 5500, defense: 1800, commerce: 40, farm: 45, bossName: '公孙度' },
  { id: 'beiping', name: '北平', province: '幽州', col: 27, row: 4, faction: 'gongsunZan', size: 'major', troops: 7500, defense: 2100, commerce: 55, farm: 55, bossName: '公孙瓒' },
  { id: 'ji', name: '蓟', province: '幽州', col: 24, row: 5, faction: 'gongsunZan', size: 'normal', troops: 5500, defense: 1800, commerce: 50, farm: 50, bossName: '赵云' },
  { id: 'nanpi', name: '南皮', province: '冀州', col: 25, row: 7, faction: 'yuanShao', size: 'major', troops: 9000, defense: 2200, commerce: 68, farm: 70, bossName: '颜良' },
  { id: 'ye', name: '邺', province: '冀州', col: 22, row: 8, faction: 'hanFu', size: 'major', troops: 7800, defense: 2400, commerce: 78, farm: 82, bossName: '韩馥' },

  // 并州・凉州 (Bing & Liang) — 5 cities
  { id: 'jinyang', name: '晋阳', province: '并州', col: 18, row: 7, faction: 'zhangYang', size: 'normal', troops: 6000, defense: 2000, commerce: 52, farm: 52, bossName: '张杨' },
  { id: 'wuwei', name: '武威', province: '凉州', col: 4, row: 6, faction: 'maTeng', size: 'major', troops: 8200, defense: 2100, commerce: 48, farm: 50, bossName: '马超' },
  { id: 'anding', name: '安定', province: '凉州', col: 8, row: 9, faction: 'dongZhuo', size: 'normal', troops: 6200, defense: 1900, commerce: 44, farm: 48, bossName: '李傕' },
  { id: 'tianshui', name: '天水', province: '凉州', col: 6, row: 12, faction: 'dongZhuo', size: 'normal', troops: 6400, defense: 2000, commerce: 50, farm: 55, bossName: '郭汜' },
  { id: 'changan', name: '长安', province: '司隶', col: 11, row: 12, faction: 'dongZhuo', size: 'capital', troops: 11000, defense: 2900, commerce: 88, farm: 82, bossName: '张济' },

  // 青州・兖州・司隶 (Qing, Yan & Sili) — 7 cities
  { id: 'pingyuan', name: '平原', province: '冀州', col: 25, row: 9, faction: 'liuBei', size: 'normal', troops: 8000, defense: 1900, commerce: 62, farm: 65, bossName: '刘备' },
  { id: 'beihai', name: '北海', province: '青州', col: 29, row: 9, faction: 'kongRong', size: 'normal', troops: 5200, defense: 1750, commerce: 65, farm: 62, bossName: '太史慈' },
  { id: 'puyang', name: '濮阳', province: '兖州', col: 24, row: 11, faction: 'liuDai', size: 'normal', troops: 5800, defense: 1900, commerce: 58, farm: 60, bossName: '刘岱' },
  { id: 'luoyang', name: '洛阳', province: '司隶', col: 17, row: 12, faction: 'dongZhuo', size: 'capital', troops: 14000, defense: 3200, commerce: 95, farm: 85, bossKey: 'luBu', bossName: '吕布' },
  { id: 'chenliu', name: '陈留', province: '兖州', col: 22, row: 12, faction: 'caoCao', size: 'major', troops: 9200, defense: 2200, commerce: 74, farm: 72, bossName: '夏侯惇' },
  { id: 'xuchang', name: '许昌', province: '豫州', col: 21, row: 14, faction: 'kongZhou', size: 'major', troops: 6200, defense: 2050, commerce: 70, farm: 74, bossName: '孔伷' },
  { id: 'runan', name: '汝南', province: '豫州', col: 22, row: 16, faction: 'yuanShu', size: 'normal', troops: 6000, defense: 1850, commerce: 58, farm: 64, bossName: '纪灵' },

  // 徐州・扬州 (Xu & Yang) — 8 cities
  { id: 'xiaopei', name: '小沛', province: '徐州', col: 26, row: 13, faction: 'neutral', size: 'normal', troops: 2400, defense: 1400, commerce: 46, farm: 52, bossName: '守军' },
  { id: 'xiapi', name: '下邳', province: '徐州', col: 29, row: 13, faction: 'taoQian', size: 'major', troops: 7400, defense: 2150, commerce: 68, farm: 72, bossName: '陶谦' },
  { id: 'shouchun', name: '寿春', province: '扬州', col: 26, row: 16, faction: 'neutral', size: 'major', troops: 3200, defense: 1650, commerce: 62, farm: 66, bossName: '守军' },
  { id: 'lujiang', name: '庐江', province: '扬州', col: 25, row: 18, faction: 'neutral', size: 'normal', troops: 2600, defense: 1500, commerce: 52, farm: 56, bossName: '守军' },
  { id: 'jianye', name: '建业', province: '扬州', col: 29, row: 17, faction: 'liuYao', size: 'capital', troops: 7200, defense: 2400, commerce: 80, farm: 76, bossName: '刘繇' },
  { id: 'wu', name: '吴', province: '扬州', col: 32, row: 18, faction: 'yanBaihu', size: 'normal', troops: 4800, defense: 1750, commerce: 64, farm: 62, bossName: '严白虎' },
  { id: 'kuaiji', name: '会稽', province: '扬州', col: 32, row: 21, faction: 'wangLang', size: 'normal', troops: 4800, defense: 1750, commerce: 58, farm: 60, bossName: '王朗' },
  { id: 'chaisang', name: '柴桑', province: '扬州', col: 25, row: 21, faction: 'neutral', size: 'normal', troops: 2600, defense: 1550, commerce: 56, farm: 58, bossName: '守军' },

  // 荆州 (Jingzhou) — 9 cities
  { id: 'wan', name: '宛', province: '荆州', col: 17, row: 14, faction: 'yuanShu', size: 'major', troops: 7800, defense: 2100, commerce: 66, farm: 68, bossName: '袁术' },
  { id: 'xinye', name: '新野', province: '荆州', col: 17, row: 16, faction: 'neutral', size: 'normal', troops: 2200, defense: 1400, commerce: 44, farm: 48, bossName: '守军' },
  { id: 'xiangyang', name: '襄阳', province: '荆州', col: 17, row: 18, faction: 'liuBiao', size: 'capital', troops: 9200, defense: 2550, commerce: 82, farm: 80, bossName: '刘表' },
  { id: 'jiangxia', name: '江夏', province: '荆州', col: 21, row: 19, faction: 'liuBiao', size: 'normal', troops: 5800, defense: 1850, commerce: 56, farm: 58, bossName: '黄祖' },
  { id: 'jiangling', name: '江陵', province: '荆州', col: 18, row: 21, faction: 'liuBiao', size: 'major', troops: 7400, defense: 2200, commerce: 68, farm: 72, bossName: '蔡瑁' },
  { id: 'wuling', name: '武陵', province: '荆州', col: 15, row: 23, faction: 'neutral', size: 'normal', troops: 2200, defense: 1400, commerce: 42, farm: 46, bossName: '守军' },
  { id: 'changsha', name: '长沙', province: '荆州', col: 21, row: 23, faction: 'sunJian', size: 'major', troops: 9000, defense: 2150, commerce: 70, farm: 70, bossName: '孙坚' },
  { id: 'lingling', name: '零陵', province: '荆州', col: 17, row: 25, faction: 'neutral', size: 'normal', troops: 2000, defense: 1350, commerce: 40, farm: 45, bossName: '守军' },
  { id: 'guiyang', name: '桂阳', province: '荆州', col: 21, row: 26, faction: 'neutral', size: 'normal', troops: 2000, defense: 1350, commerce: 40, farm: 44, bossName: '守军' },

  // 益州・汉中・南中 (Yi, Hanzhong & Nanzhong) — 8 cities
  { id: 'shangyong', name: '上庸', province: '益州', col: 13, row: 16, faction: 'neutral', size: 'normal', troops: 2200, defense: 1450, commerce: 38, farm: 42, bossName: '守军' },
  { id: 'hanzhong', name: '汉中', province: '益州', col: 9, row: 15, faction: 'zhangLu', size: 'major', troops: 6800, defense: 2200, commerce: 60, farm: 64, bossName: '张鲁' },
  { id: 'yongan', name: '永安', province: '益州', col: 13, row: 20, faction: 'neutral', size: 'normal', troops: 2600, defense: 1650, commerce: 46, farm: 48, bossName: '守军' },
  { id: 'zitong', name: '梓潼', province: '益州', col: 6, row: 17, faction: 'liuYan', size: 'normal', troops: 5400, defense: 1900, commerce: 50, farm: 54, bossName: '张任' },
  { id: 'chengdu', name: '成都', province: '益州', col: 5, row: 20, faction: 'liuYan', size: 'capital', troops: 10500, defense: 2800, commerce: 88, farm: 92, bossName: '刘焉' },
  { id: 'jiangzhou', name: '江州', province: '益州', col: 9, row: 21, faction: 'liuYan', size: 'normal', troops: 6000, defense: 1900, commerce: 56, farm: 58, bossName: '严颜' },
  { id: 'jianning', name: '建宁', province: '南中', col: 6, row: 24, faction: 'neutral', size: 'normal', troops: 2200, defense: 1400, commerce: 38, farm: 42, bossName: '守军' },
  { id: 'yunnan', name: '云南', province: '南中', col: 3, row: 25, faction: 'neutral', size: 'normal', troops: 2200, defense: 1400, commerce: 36, farm: 40, bossName: '守军' },
];

// 3 Iconic Chokepoint Passes (雄关)
export const PASSES_3 = [
  { id: 'hulao', name: '虎牢关', province: '司隶', col: 19, row: 12, faction: 'dongZhuo', size: 'pass', troops: 8500, defense: 2600, commerce: 20, farm: 20, bossKey: 'huaXiong', bossName: '华雄' },
  { id: 'hangu', name: '函谷关', province: '司隶', col: 14, row: 12, faction: 'dongZhuo', size: 'pass', troops: 7200, defense: 2500, commerce: 20, farm: 20, bossName: '徐荣' },
  { id: 'jiange', name: '剑阁', province: '益州', col: 7, row: 16, faction: 'liuYan', size: 'pass', troops: 6000, defense: 2600, commerce: 15, farm: 15, bossName: '吴懿' },
];

export const ALL_SETTLEMENTS = [...CITIES_42, ...PASSES_3];

// Connected historical road network linking every city & pass
export const ROAD_LINKS = [
  ['xiangping', 'beiping'],
  ['beiping', 'ji'],
  ['ji', 'nanpi'],
  ['nanpi', 'ye'],
  ['nanpi', 'pingyuan'],
  ['ye', 'pingyuan'],
  ['ye', 'jinyang'],
  ['ye', 'puyang'],
  ['pingyuan', 'beihai'],
  ['pingyuan', 'puyang'],
  ['beihai', 'xiapi'],
  ['puyang', 'chenliu'],
  ['puyang', 'xiaopei'],
  ['xiaopei', 'xiapi'],
  ['xiaopei', 'chenliu'],
  ['xiaopei', 'shouchun'],
  ['xiapi', 'jianye'],
  ['chenliu', 'hulao'],
  ['chenliu', 'xuchang'],
  ['hulao', 'luoyang'],
  ['luoyang', 'hangu'],
  ['luoyang', 'wan'],
  ['luoyang', 'jinyang'],
  ['hangu', 'changan'],
  ['jinyang', 'anding'],
  ['changan', 'anding'],
  ['changan', 'tianshui'],
  ['changan', 'hanzhong'],
  ['changan', 'shangyong'],
  ['anding', 'wuwei'],
  ['anding', 'tianshui'],
  ['tianshui', 'wuwei'],
  ['tianshui', 'hanzhong'],
  ['hanzhong', 'jiange'],
  ['hanzhong', 'shangyong'],
  ['jiange', 'zitong'],
  ['zitong', 'chengdu'],
  ['chengdu', 'jiangzhou'],
  ['chengdu', 'jianning'],
  ['jianning', 'yunnan'],
  ['jiangzhou', 'yongan'],
  ['jiangzhou', 'jianning'],
  ['yongan', 'shangyong'],
  ['yongan', 'jiangling'],
  ['shangyong', 'xiangyang'],
  ['xuchang', 'wan'],
  ['xuchang', 'runan'],
  ['runan', 'shouchun'],
  ['runan', 'xinye'],
  ['wan', 'xinye'],
  ['xinye', 'xiangyang'],
  ['xiangyang', 'jiangxia'],
  ['xiangyang', 'jiangling'],
  ['jiangxia', 'chaisang'],
  ['jiangxia', 'lujiang'],
  ['jiangxia', 'changsha'],
  ['shouchun', 'lujiang'],
  ['shouchun', 'jianye'],
  ['lujiang', 'chaisang'],
  ['lujiang', 'jianye'],
  ['jianye', 'wu'],
  ['wu', 'kuaiji'],
  ['kuaiji', 'chaisang'],
  ['chaisang', 'changsha'],
  ['jiangling', 'wuling'],
  ['jiangling', 'changsha'],
  ['wuling', 'lingling'],
  ['wuling', 'changsha'],
  ['changsha', 'guiyang'],
  ['changsha', 'lingling'],
  ['lingling', 'guiyang'],
];

function isWaterTile(col, row) {
  // Bohai Sea / Yellow Sea / East China Sea / South China Sea
  if (row <= 1 && col >= 28 && col <= 30) return true;
  if (row >= 3 && row <= 5 && col >= 30 && col <= 32) return true;
  if (row >= 5 && row <= 8 && col >= 28 && row < 8) return true;
  if (row === 6 && col >= 29) return true;
  if (row === 7 && col >= 29) return true;
  if (row === 8 && col >= 32) return true;
  if (row >= 9 && row <= 12 && col >= 33) return true;
  if (row >= 13 && row <= 16 && col >= 34) return true;
  if (row >= 17 && row <= 24 && col >= 34) return true;
  if (row >= 25 && col >= 31) return true;
  if (row === 27 && col >= 23) return true;
  // Yellow River (黄河) sweeping ribbon
  if (row === 10 && col >= 13 && col <= 26) return true;
  if (row === 11 && (col === 12 || col === 13 || col === 27)) return true;
  if (row === 9 && col === 12) return true;
  // Yangtze River (长江) winding west-to-east
  if (row === 19 && (col >= 15 && col <= 19 || col >= 23 && col <= 27)) return true;
  if (row === 18 && col >= 28 && col <= 31) return true;
  if (row === 20 && col >= 11 && col <= 15) return true;
  // Offshore Bohai corner
  if (col >= 34 && row <= 4) return true;
  if (col === 35) return true;
  return false;
}

function isMountainTile(col, row) {
  // Yanshan northern wall
  if (row <= 2 && col >= 10 && col <= 26) return true;
  // Taihang Range (太行山) between Bingzhou & Hebei
  if (col === 20 && row >= 4 && row <= 8) return true;
  // Qinling Range (秦岭) shielding Hanzhong & Sichuan
  if (row === 14 && col >= 5 && col <= 13) return true;
  // Wushan / Bashan (巫山) west of Jingzhou
  if (col === 11 && row >= 17 && row <= 19) return true;
  if (col === 12 && row === 22) return true;
  // Nanling Range (南岭) south rim
  if (row === 26 && col >= 9 && col <= 15) return true;
  // Western Kunlun/Qilian border peaks
  if (col <= 1 && row >= 3 && row <= 23) return true;
  if (row <= 4 && col <= 12 && !(col === 4 && row === 6)) return true;
  // Wuyi mountains in southeast
  if (col >= 29 && row >= 22 && row <= 25 && !(col === 32 && row <= 21)) return true;
  return false;
}

function isDesertTile(col, row) {
  if (col <= 7 && row >= 5 && row <= 11) return true;
  if (col <= 10 && row <= 5) return true;
  return false;
}

function isForestTile(col, row) {
  const hash = (col * 37 + row * 17) % 13;
  if (row >= 17 && row <= 25 && col >= 12 && col <= 28 && hash < 4) return true;
  if (row >= 1 && row <= 6 && col >= 22 && col <= 33 && hash < 3) return true;
  if (row >= 15 && row <= 24 && col >= 2 && col <= 10 && hash < 4) return true;
  return false;
}

export function generateChinaGrid() {
  const cells = [];
  const cellMap = new Map();
  const settlementById = new Map();
  const settlementsByKey = new Map();

  for (let row = 0; row < MAP_ROWS; row++) {
    for (let col = 0; col < MAP_COLS; col++) {
      let terrain = 'plain';
      if (isWaterTile(col, row)) terrain = 'water';
      else if (isMountainTile(col, row)) terrain = 'mountain';
      else if (isDesertTile(col, row)) terrain = 'desert';
      else if (isForestTile(col, row)) terrain = 'forest';

      const meta = TERRAIN_META[terrain];
      const cell = {
        index: cells.length,
        col,
        row,
        terrain,
        passable: meta.passable,
        cost: meta.cost,
        elev: meta.elev,
        settlementId: null,
      };
      cells.push(cell);
      cellMap.set(hexKey(col, row), cell);
    }
  }

  for (const s of ALL_SETTLEMENTS) {
    settlementById.set(s.id, s);
  }

  // Carve guaranteed passable road network (turning rivers along roads into fords!)
  for (const [idA, idB] of ROAD_LINKS) {
    const a = settlementById.get(idA);
    const b = settlementById.get(idB);
    if (!a || !b) continue;
    const pts = hexLine(a, b);
    for (const pt of pts) {
      const cell = cellMap.get(hexKey(pt.col, pt.row));
      if (!cell) continue;
      if (cell.terrain === 'water') {
        cell.terrain = 'ford';
        cell.passable = true;
        cell.cost = TERRAIN_META.ford.cost;
        cell.elev = TERRAIN_META.ford.elev;
      } else {
        cell.terrain = 'road';
        cell.passable = true;
        cell.cost = TERRAIN_META.road.cost;
        cell.elev = TERRAIN_META.road.elev;
      }
    }
  }

  // Stamp all 42 cities + 3 great passes on top
  for (const s of ALL_SETTLEMENTS) {
    const key = hexKey(s.col, s.row);
    const cell = cellMap.get(key);
    if (!cell) continue;
    const tKey = s.size === 'pass' ? 'pass' : 'city';
    cell.terrain = tKey;
    cell.passable = true;
    cell.cost = TERRAIN_META[tKey].cost;
    cell.elev = TERRAIN_META[tKey].elev;
    cell.settlementId = s.id;
    settlementsByKey.set(key, s.id);
  }

  return { cols: MAP_COLS, rows: MAP_ROWS, cells, cellMap, settlementsByKey };
}
