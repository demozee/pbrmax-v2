/* PBRMAX Unified Asset Store (WP-01) — scoped by workspace */
(function () {
  if (window.PBRMAX_STORE) return;

  // Bind writes to the space that opened this frame, including async work.
  let space = 'personal';
  try {
    if (JSON.parse(localStorage.getItem('pbrmax.credits.v2'))?.accountType === 'enterprise') space='enterprise';
  } catch (_) {}
  const scopedKey = key => key + '.' + space;
  const STORE_KEY = scopedKey('pbrmax.assets.v1');

  var ASSETS_ROOT = (function () {
    try {
      var h = window.parent && window.parent.location && window.parent.location.href;
      if (h && h.indexOf('http') === 0) return new URL('assets/', h).href;
    } catch (_) {}
    return 'assets/';
  })();

  var ROCK_MESH = {
    url: ASSETS_ROOT + 'rock/rock_mesh.json',
    albedo: ASSETS_ROOT + 'rock/8bit_T_Rock_Albedo_1K.png',
    normal: ASSETS_ROOT + 'rock/8bit_T_Rock_Normal_1K_LOD3.png',
    roughness: ASSETS_ROOT + 'rock/8bit_T_Rock_Roughness_1K.png',
    ao: ASSETS_ROOT + 'rock/8bit_T_Rock_AO_1K.png',
    defaultPitch: 0.14,
    scale: 1.0
  };

  var PEACH_MESH = {
    url: ASSETS_ROOT + 'peach/peach_mesh.json',
    albedo: ASSETS_ROOT + 'peach/peach_albedo_1k.png',
    normal: ASSETS_ROOT + 'peach/peach_normal_1k.png',
    roughness: ASSETS_ROOT + 'peach/peach_roughness_1k.png',
    ao: ASSETS_ROOT + 'peach/peach_ao_1k.png',
    defaultPitch: -0.54,
    scale: 0.78
  };

  var LANTERN_MESH = {
    url: ASSETS_ROOT + 'lantern_rakszo/lantern.glb',
    albedo: ASSETS_ROOT + 'lantern_rakszo/albedo_1k.jpg',
    normal: ASSETS_ROOT + 'lantern_rakszo/normal_1k.jpg',
    roughness: ASSETS_ROOT + 'lantern_rakszo/roughness_1k.jpg',
    ao: ASSETS_ROOT + 'lantern_rakszo/ao_1k.jpg',
    defaultPitch: 0.08,
    scale: 1.0
  };

  var BUILTIN = [
    {
      id: 'ast-004',
      title: '雕花石灯塔',
      stage: 'scan',
      source: 'scan',
      category: 'oriental',
      tags: { style: ['中式古建', '寺院园林'], material: ['青石雕刻', '风化哑光'], detail: ['莲花宝顶', '实景扫描'] },
      surface: 'rough',
      rough: 0.82,
      metal: 0.0,
      polyCount: '120.3K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 1.0,
      image: ASSETS_ROOT + 'lantern_rakszo/lantern.png',
      channelRenders: {
        albedo: ASSETS_ROOT + 'lantern_rakszo/render_albedo.png',
        normal: ASSETS_ROOT + 'lantern_rakszo/render_normal.png',
        roughness: ASSETS_ROOT + 'lantern_rakszo/render_roughness.png',
        ao: ASSETS_ROOT + 'lantern_rakszo/render_ao.png'
      },
      glbUrl: ASSETS_ROOT + 'lantern_rakszo/lantern.glb',
      renderStyle: 'photo',
      palette: ['#6D6E68', '#4A4B46', '#161616'],
      mesh: LANTERN_MESH,
      priceCredits: 150,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000001000
    },
    {
      id: 'ast-013',
      title: '鲜切水蜜桃',
      stage: 'scan',
      source: 'scan',
      category: 'organic',
      tags: { style: ['写实静物', '影视特写'], material: ['湿润果肉', '光滑'], detail: ['纤维果核', '无烘焙光照'] },
      surface: 'smooth',
      rough: 0.26,
      metal: 0.0,
      polyCount: '36.8K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 0.96,
      image: ASSETS_ROOT + 'peach/Peach.jpg',
      renderStyle: 'photo',
      palette: ['#E9D8A6', '#A82632', '#C58A63'],
      mesh: PEACH_MESH,
      priceCredits: 120,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000002000
    },
    {
      id: 'ast-001',
      title: '卡拉拉大理石柱础',
      stage: 'scan',
      source: 'scan',
      category: 'western',
      tags: { style: ['古典建筑', '欧陆遗迹'], material: ['卡拉拉大理石', '光滑'], detail: ['天然矿脉', '无烘焙光照'] },
      surface: 'smooth',
      rough: 0.28,
      metal: 0.0,
      polyCount: '184K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'OBJ', 'GLB'],
      aspect: 1.12,
      image: '',
      renderStyle: 'romanColumn',
      palette: ['#E5E1D6', '#A49E92', '#2E2C28'],
      mesh: { url: ROCK_MESH.url, tint: [0.92, 0.90, 0.85], rough: 0.28, defaultPitch: 0.16, scale: 0.96 },
      priceCredits: 150,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000003000
    },
    {
      id: 'ast-003',
      title: '柱状玄武岩火山崖块',
      stage: 'scan',
      source: 'scan',
      category: 'nature',
      tags: { style: ['写实自然', '火山地貌'], material: ['致密玄武岩', '粗糙'], detail: ['柱状节理', '锐利棱线'] },
      surface: 'rough',
      rough: 0.78,
      metal: 0.0,
      polyCount: '126K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'OBJ', 'GLB'],
      aspect: 1.24,
      image: '',
      renderStyle: 'basaltCols',
      palette: ['#484C53', '#272A30', '#121417'],
      mesh: { url: ROCK_MESH.url, tint: [0.34, 0.36, 0.40], rough: 0.78, defaultPitch: 0.18, scale: 1.0 },
      priceCredits: 160,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000004000
    },
    {
      id: 'ast-008',
      title: '罗马石灰岩科林斯柱头',
      stage: 'scan',
      source: 'scan',
      category: 'western',
      tags: { style: ['欧陆遗迹', '古典石雕'], material: ['多孔石灰岩', '粗糙'], detail: ['卷草雕刻', '残缺断面'] },
      surface: 'rough',
      rough: 0.72,
      metal: 0.0,
      polyCount: '210K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 1.04,
      image: '',
      renderStyle: 'romanColumn',
      palette: ['#C8C0AF', '#857C6B', '#282520'],
      mesh: { url: ROCK_MESH.url, tint: [0.80, 0.76, 0.68], rough: 0.72, defaultPitch: 0.14, scale: 0.98 },
      priceCredits: 180,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000005000
    },
    {
      id: 'ast-007',
      title: '明清青砖墙段',
      stage: 'scan',
      source: 'creator',
      category: 'oriental',
      tags: { style: ['东方古建', '明清建筑'], material: ['风化青砖', '粗糙'], detail: ['灰缝剥落', '无缝拼接'] },
      surface: 'rough',
      rough: 0.82,
      metal: 0.0,
      polyCount: '158K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.92,
      image: '',
      renderStyle: 'concrete',
      palette: ['#8C8479', '#57524C', '#1F1E1C'],
      mesh: { url: ROCK_MESH.url, tint: [0.58, 0.54, 0.50], rough: 0.82, defaultPitch: 0.12, scale: 0.96 },
      priceCredits: 120,
      owner: 'creator-01',
      isPublic: true,
      history: [],
      createdAt: 1796000006000
    },
    {
      id: 'ast-009',
      title: '汉白玉螭首古建排水兽',
      stage: 'scan',
      source: 'artist',
      category: 'oriental',
      tags: { style: ['东方古建', '宫殿石雕'], material: ['汉白玉', '半哑'], detail: ['云纹浮雕', '雨水侵蚀'] },
      surface: 'satin',
      rough: 0.54,
      metal: 0.0,
      polyCount: '142K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB', 'OBJ'],
      aspect: 1.14,
      image: '',
      renderStyle: 'carvedStone',
      palette: ['#DDD9CE', '#9D978A', '#312F2B'],
      mesh: { url: ROCK_MESH.url, tint: [0.86, 0.84, 0.79], rough: 0.54, defaultPitch: 0.18, scale: 0.95 },
      priceCredits: 150,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000007000
    },
    {
      id: 'ast-010',
      title: '商周铜绿饕餮纹方鼎',
      stage: 'scan',
      source: 'artist',
      category: 'oriental',
      tags: { style: ['东方古建', '青铜礼器'], material: ['氧化青铜', '半哑'], detail: ['饕餮纹饰', '铜绿锈蚀'] },
      surface: 'satin',
      rough: 0.46,
      metal: 0.85,
      polyCount: '165K 面',
      resolution: '8K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.08,
      image: '',
      renderStyle: 'bronzeDing',
      palette: ['#53786B', '#6A5B3E', '#19221F'],
      mesh: { url: ROCK_MESH.url, tint: [0.36, 0.52, 0.45], rough: 0.44, defaultPitch: 0.16, scale: 0.94 },
      priceCredits: 180,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000008000
    },
    {
      id: 'ast-014',
      title: '苔藓石灯笼',
      stage: 'ai3d',
      source: 'ai',
      category: 'oriental',
      tags: { style: ['东方古建', '禅意庭院'], material: ['花岗麻石', '粗糙'], detail: ['镂空火袋', '局部青苔'] },
      surface: 'rough',
      rough: 0.76,
      metal: 0.0,
      polyCount: '64K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.26,
      image: '',
      renderStyle: 'lantern',
      palette: ['#7E8077', '#4D6B44', '#1E211D'],
      mesh: { url: ROCK_MESH.url, tint: [0.48, 0.56, 0.44], rough: 0.76, defaultPitch: 0.14, scale: 0.95 },
      priceCredits: 20,
      owner: 'creator-02',
      isPublic: true,
      history: [],
      createdAt: 1796000009000
    },
    {
      id: 'ast-015',
      title: '爆裂钢筋混凝土路障',
      stage: 'ai3d',
      source: 'ai',
      category: 'industrial',
      tags: { style: ['工业废土', '现代战损'], material: ['粗骨料混凝土', '粗糙'], detail: ['裸露钢筋', '爆裂碎茬'] },
      surface: 'rough',
      rough: 0.86,
      metal: 0.18,
      polyCount: '52K 面',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.90,
      image: '',
      renderStyle: 'concrete',
      palette: ['#8B8983', '#524F49', '#1D1D1C'],
      mesh: { url: ROCK_MESH.url, tint: [0.56, 0.55, 0.52], rough: 0.86, defaultPitch: 0.12, scale: 0.96 },
      priceCredits: 20,
      owner: 'creator-03',
      isPublic: true,
      history: [],
      createdAt: 1796000010000
    },
    {
      id: 'ast-016',
      title: '唐代风化青石狮',
      stage: 'concept',
      source: 'ai',
      category: 'oriental',
      tags: { style: ['东方古建', '盛唐石雕'], material: ['青灰花岗岩', '粗糙'], detail: ['局部青苔', '风化剥落'] },
      surface: 'rough',
      rough: 0.78,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.22,
      image: '',
      renderStyle: 'carvedStone',
      palette: ['#8C8B84', '#4B5B43', '#232422'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000011000
    },
    {
      id: 'ast-017',
      title: '宋代官窑开片青瓷破损瓶',
      stage: 'concept',
      source: 'ai',
      category: 'oriental',
      tags: { style: ['东方古建', '宋式器皿'], material: ['冰裂釉瓷', '光滑'], detail: ['冰裂开片', '瓶口断茬'] },
      surface: 'smooth',
      rough: 0.22,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.18,
      image: '',
      renderStyle: 'celadonVase',
      palette: ['#93AEA8', '#526A67', '#1C2322'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000012000
    },
    {
      id: 'ast-018',
      title: '锈蚀铸铁工业接线箱',
      stage: 'concept',
      source: 'ai',
      category: 'industrial',
      tags: { style: ['工业废土', '硬表面道具'], material: ['涂漆铸铁', '半哑'], detail: ['边缘掉漆', '氧化铁锈'] },
      surface: 'satin',
      rough: 0.58,
      metal: 0.78,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.14,
      image: '',
      renderStyle: 'rustBox',
      palette: ['#6E4A39', '#3F474E', '#181A1E'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000013000
    },
    {
      id: 'ast-019',
      title: '氧化黄铜高压蒸汽阀门',
      stage: 'concept',
      source: 'ai',
      category: 'industrial',
      tags: { style: ['工业废土', '机械管线'], material: ['拉丝黄铜', '光滑'], detail: ['手轮磨损', '油污接缝'] },
      surface: 'smooth',
      rough: 0.32,
      metal: 0.90,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.96,
      image: '',
      renderStyle: 'brassValve',
      palette: ['#B79455', '#5C4A2B', '#1C1710'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000014000
    },
    {
      id: 'ast-020',
      title: '湿润冷杉腐木树桩',
      stage: 'concept',
      source: 'ai',
      category: 'nature',
      tags: { style: ['写实自然', '温带雨林'], material: ['裂纹树皮', '粗糙'], detail: ['年轮断截面', '蕨苔附着'] },
      surface: 'rough',
      rough: 0.68,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.10,
      image: '',
      renderStyle: 'mossStump',
      palette: ['#6F543D', '#3E5E35', '#1B1510'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000015000
    },
    {
      id: 'ast-021',
      title: '裂面黑曜石火山矿簇',
      stage: 'concept',
      source: 'ai',
      category: 'nature',
      tags: { style: ['写实自然', '奇幻矿石'], material: ['火山玻璃', '光滑'], detail: ['锋利折面', '镜面断口'] },
      surface: 'smooth',
      rough: 0.14,
      metal: 0.05,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.16,
      image: '',
      renderStyle: 'obsidian',
      palette: ['#2F3542', '#171A21', '#0B0C10'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000016000
    },
    {
      id: 'ast-022',
      title: '哥特式雨蚀石像鬼',
      stage: 'concept',
      source: 'ai',
      category: 'western',
      tags: { style: ['欧陆遗迹', '哥特教堂'], material: ['烟熏灰岩', '粗糙'], detail: ['水渍竖痕', '锐利翼骨'] },
      surface: 'rough',
      rough: 0.80,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 1.20,
      image: '',
      renderStyle: 'gargoyle',
      palette: ['#696A6E', '#3D3E42', '#17171A'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000017000
    },
    {
      id: 'ast-023',
      title: '裂口红石榴',
      stage: 'concept',
      source: 'ai',
      category: 'organic',
      tags: { style: ['写实静物', '影视特写'], material: ['晶莹果籽', '光滑'], detail: ['革质果皮', '湿润反光'] },
      surface: 'smooth',
      rough: 0.20,
      metal: 0.0,
      polyCount: '—',
      resolution: '4K PBR',
      formats: ['FBX', 'GLB'],
      aspect: 0.98,
      image: '',
      renderStyle: 'pomegranate',
      palette: ['#B5383E', '#7F1B26', '#261012'],
      mesh: null,
      priceCredits: 0,
      owner: 'pbrmax',
      isPublic: true,
      history: [],
      createdAt: 1796000018000
    }
  ];

  // Everyday objects. Preserve the existing IDs so saved references keep working.
  var everydayObjects = [
    ["mug", "陶瓷马克杯", "prop", "scene-mug"],
    ["kettle", "电热水壶", "prop", "scene-kettle"],
    ["lamp", "可调节台灯", "furniture", "scene-lamp"],
    ["backpack", "帆布双肩包", "prop", "scene-backpack"],
    ["sneaker", "复古运动鞋", "prop", "scene-sneaker"],
    ["chair", "木质餐椅", "furniture", "scene-chair"],
    ["fan", "桌面风扇", "furniture", "scene-fan"],
    ["watering-can", "园艺浇水壶", "tool", "scene-watering-can"],
    ["headphones", "头戴式耳机", "prop", "scene-headphones"],
    ["suitcase", "登机行李箱", "prop", "scene-suitcase"],
    ["toaster", "双槽烤面包机", "prop", "object-toaster"],
    ["camera", "复古便携相机", "tool", "object-camera"],
    ["gamepad", "游戏手柄", "prop", "object-gamepad"],
    ["alarm-clock", "双铃闹钟", "prop", "object-alarm-clock"],
    ["vacuum", "手持吸尘器", "tool", "object-vacuum"],
    ["blender", "台式搅拌机", "prop", "object-blender"],
    ["stapler", "桌面订书机", "tool", "object-stapler"],
    ["tape-measure", "卷尺", "tool", "object-tape-measure"],
    ["safety-helmet", "安全帽", "tool", "object-safety-helmet"],
    ["speaker", "便携蓝牙音箱", "prop", "object-speaker"]
  ];
  var everydayProfiles = {
    "mug": {
      "nameEn": "Ceramic Mug",
      "type": "饮具",
      "summary": "带单侧把手的陶瓷杯，常用来盛咖啡、茶或其他热饮。这款参考图保留了杯身的釉色变化和无釉底圈。",
      "materials": "釉面陶瓷",
      "structure": "圆筒杯身、环形把手、无釉底圈",
      "use": "早餐桌、咖啡吧、餐厨道具",
      "patina": "handcrafted",
      "color": "sage"
    },
    "kettle": {
      "nameEn": "Electric Kettle",
      "type": "厨房小电器",
      "summary": "用电加热水的厨房器具，适合茶饮和冲泡场景。这款参考图采用奶白色壶身，侧面的水位窗与黑色提手形成对比。",
      "materials": "奶白色外壳、深色提手、金属壶嘴",
      "structure": "顶部提手、短壶嘴、水位窗、底座",
      "use": "厨房台面、茶水间、家电陈列",
      "patina": "clean",
      "color": "ivory"
    },
    "lamp": {
      "nameEn": "Adjustable Desk Lamp",
      "type": "照明器具",
      "summary": "可通过关节调整灯罩位置的台灯，用于照亮桌面局部区域。圆底座和外露的连杆是这款参考图的主要轮廓。",
      "materials": "涂装金属、金属连接件",
      "structure": "圆形底座、两段连杆、半球灯罩",
      "use": "书桌照明、工作台、复古办公布景",
      "patina": "clean",
      "color": "yellow"
    },
    "backpack": {
      "nameEn": "Canvas Backpack",
      "type": "随身包具",
      "summary": "用两条肩带背负的软质包具，适合通勤和短途出行。前置拉链袋与背面的肩带可以帮助辨别正反面。",
      "materials": "帆布、织带、拉链",
      "structure": "主袋、前置拉链袋、双肩带、顶部提环",
      "use": "玄关、校园、通勤和旅行道具",
      "patina": "textured",
      "color": "forest"
    },
    "sneaker": {
      "nameEn": "Retro Sneaker",
      "type": "鞋履",
      "summary": "采用网布和拼接鞋面的休闲运动鞋。参考图表现了鞋底纹路、鞋头包边和侧面的深浅撞色。",
      "materials": "织物网面、仿麂皮拼片、橡胶外底",
      "structure": "系带鞋面、包覆鞋头、分层鞋底",
      "use": "鞋架、服装搭配、零售陈列",
      "patina": "textured",
      "color": "ivory"
    },
    "chair": {
      "nameEn": "Wooden Dining Chair",
      "type": "家具",
      "summary": "适合围绕餐桌摆放的靠背椅。竖条靠背和编织座面构成这把椅子的造型特征。",
      "materials": "木制椅架、编织座面",
      "structure": "竖条靠背、编织座面、四腿及横撑",
      "use": "餐厅、民宿、家居场景",
      "patina": "textured",
      "color": "wood"
    },
    "fan": {
      "nameEn": "Table Fan",
      "type": "家用电器",
      "summary": "可摆放在桌面或矮柜上的风扇。圆形网罩包围扇叶，背部电机罩和底座在其他视角清晰可见。",
      "materials": "涂装外壳、金属丝网",
      "structure": "三片扇叶、圆形护罩、背部电机罩、圆底座",
      "use": "卧室、书桌、夏季居家布景",
      "patina": "used",
      "color": "blue"
    },
    "watering-can": {
      "nameEn": "Garden Watering Can",
      "type": "园艺工具",
      "summary": "借助长壶嘴给盆栽浇水。喷头上的孔将水流分散，后侧弧形把手用于握持和倾倒。",
      "materials": "绿色金属壶身、黄铜色喷头",
      "structure": "圆筒壶身、长壶嘴、多孔喷头、后置把手",
      "use": "阳台花架、温室、园艺工具陈列",
      "patina": "used",
      "color": "sage"
    },
    "headphones": {
      "nameEn": "Over-Ear Headphones",
      "type": "音频设备",
      "summary": "通过头梁将耳罩固定在双耳周围的耳机。左右耳罩的按钮细节可以用于区分侧面。",
      "materials": "深色外壳、软质耳垫",
      "structure": "弧形头梁、包耳耳罩、侧面按键",
      "use": "办公桌、音乐空间、设备陈列",
      "patina": "matte",
      "color": "charcoal"
    },
    "suitcase": {
      "nameEn": "Carry-On Suitcase",
      "type": "旅行箱包",
      "summary": "用于携带旅行物品的硬壳箱。参考图突出竖向箱纹、底部滚轮以及背面的拉杆区。",
      "materials": "硬质外壳、滚轮、金属拉杆件",
      "structure": "竖纹箱壳、侧边合缝、伸缩拉杆、四角滚轮",
      "use": "酒店、机场、玄关和旅行布景",
      "patina": "clean",
      "color": "teal"
    },
    "toaster": {
      "nameEn": "Two-Slot Toaster",
      "type": "厨房小电器",
      "summary": "用顶部插槽加热面包片的小家电。拨杆、旋钮和机身的圆角构成正面辨识点。",
      "materials": "奶油黄外壳、金属拨杆和槽口",
      "structure": "两个顶部插槽、升降拨杆、旋钮、底脚",
      "use": "早餐台、厨房台面、家电陈列",
      "patina": "clean",
      "color": "yellow"
    },
    "camera": {
      "nameEn": "Compact Camera",
      "type": "摄影器材",
      "summary": "机身紧凑的便携相机。参考图采用银黑配色，前部是突出的镜头和闪光窗，背部是屏幕和按键。",
      "materials": "金属质感上盖、纹理饰面、镜头玻璃",
      "structure": "固定镜头、闪光窗、液晶屏、腕带挂点",
      "use": "旅行、摄影桌、复古电子产品陈列",
      "patina": "textured",
      "color": "charcoal"
    },
    "gamepad": {
      "nameEn": "Game Controller",
      "type": "游戏外设",
      "summary": "用于控制电子游戏的手持输入设备。双摇杆、方向键和四个彩色按键分布在正面，肩键位于上缘。",
      "materials": "哑光塑料质感外壳、软质摇杆帽",
      "structure": "双握柄、摇杆、方向键、面键、肩键",
      "use": "客厅娱乐区、电竞桌、游戏道具",
      "patina": "matte",
      "color": "purple"
    },
    "alarm-clock": {
      "nameEn": "Twin-Bell Alarm Clock",
      "type": "计时器具",
      "summary": "带双铃外观的指针式闹钟。正面是数字表盘，背面可看到调节件和盖板。",
      "materials": "红色涂装外壳、金属铃罩、透明表镜",
      "structure": "双铃、指针表盘、支脚、后置调节件",
      "use": "床头柜、复古卧室、时间主题静物",
      "patina": "clean",
      "color": "red"
    },
    "vacuum": {
      "nameEn": "Handheld Vacuum",
      "type": "清洁工具",
      "summary": "适合吸除桌面、缝隙或车内碎屑的便携清洁器具。透明集尘杯和窄吸嘴是主要外观特征。",
      "materials": "塑料质感机壳、透明集尘杯",
      "structure": "一体把手、窄吸嘴、集尘杯、尾部出风口",
      "use": "车内清洁、储物区、家务场景",
      "patina": "clean",
      "color": "blue"
    },
    "blender": {
      "nameEn": "Countertop Blender",
      "type": "厨房小电器",
      "summary": "用杯内刀组搅打食材的台式电器。带把手的透明杯体装在底座上，便于区分正面控制区和侧面握持区。",
      "materials": "透明杯体、涂装底座、深色杯盖",
      "structure": "带把手杯体、杯盖、刀组、底座旋钮",
      "use": "厨房吧台、饮品制作、家电陈列",
      "patina": "clean",
      "color": "teal"
    },
    "stapler": {
      "nameEn": "Desktop Stapler",
      "type": "办公工具",
      "summary": "通过压柄将订书钉压入纸张的桌面工具。侧面可见压柄、金属钉槽以及与底座相连的转轴。",
      "materials": "红色外壳、金属钉槽、深色底座",
      "structure": "压柄、钉槽、转轴、底座压板",
      "use": "办公桌、文件整理、文具陈列",
      "patina": "clean",
      "color": "red"
    },
    "tape-measure": {
      "nameEn": "Retractable Tape Measure",
      "type": "测量工具",
      "summary": "带卷收外壳的便携测量工具。参考图呈现尺带收回时的端钩、握持包胶和背部挂夹。",
      "materials": "塑料质感外壳、防滑包胶、金属夹",
      "structure": "卷尺外壳、尺带端钩、侧边握持区、背夹",
      "use": "维修工具箱、工作台、施工道具",
      "patina": "textured",
      "color": "yellow"
    },
    "safety-helmet": {
      "nameEn": "Work Helmet",
      "type": "防护用品",
      "summary": "以施工防护帽为造型参考。橙色硬壳带有前帽檐和顶部加强筋，下缘可见内衬结构。",
      "materials": "橙色硬质外壳、浅色内衬",
      "structure": "前帽檐、拱形帽壳、加强筋、内衬",
      "use": "施工场景、仓储布景、装备陈列",
      "patina": "clean",
      "color": "orange"
    },
    "speaker": {
      "nameEn": "Portable Bluetooth Speaker",
      "type": "音频设备",
      "summary": "可随身携带的小型音箱。大面积织物网罩位于正面，顶部有控制键，侧面织环方便提拿。",
      "materials": "织物网罩、软质端盖、织带",
      "structure": "前部网罩、顶面按键、提环、后部接口盖",
      "use": "书桌、野餐、电子用品陈列",
      "patina": "textured",
      "color": "forest"
    }
  };
  function inferMaterials(text) {
    var s = String(text || '');
    var out = [];
    if (/金属|铁|钢|铜|铝|镀|铆|合金|铃罩|喷头|拉杆|钉槽/.test(s)) out.push('metal');
    if (/石|砖|瓦|混凝土|岩|玄武|砂岩|陶瓦|粉墙/.test(s)) out.push('stone');
    if (/木|竹|藤|编织座面/.test(s)) out.push('wood');
    if (/瓷|陶|釉|玻璃|琉璃|透明|镜/.test(s)) out.push('ceramic');
    if (/织物|帆布|布|皮|麂皮|绒|网面|耳垫|织带/.test(s)) out.push('fabric');
    if (/塑料|橡胶|硬壳|硬质|包胶|涂装外壳|奶白色外壳|奶油黄外壳|红色涂装|红色外壳/.test(s)) out.push('plastic');
    return out.length ? out : ['metal'];
  }
  function mapColorGroup(rawColor, text) {
    var c = String(rawColor || '').toLowerCase();
    if (c === 'wood' || c === 'yellow' || c === 'orange') return 'warm';
    if (c === 'red' || c === 'terracotta') return 'red';
    if (c === 'sage' || c === 'teal' || c === 'forest' || c === 'green') return 'green';
    if (c === 'blue' || c === 'purple') return 'blue';
    if (c === 'ivory' || c === 'charcoal' || c === 'gray' || c === 'stone') return 'neutral';
    var t = String(text || '');
    if (/朱漆|红砖|红砂岩|砖红|红/.test(t)) return 'red';
    if (/琉璃|青苔|松石|绿|铜绿/.test(t)) return 'green';
    if (/蓝|紫/.test(t)) return 'blue';
    if (/木|黄|橙|铜|金/.test(t)) return 'warm';
    return 'neutral';
  }
  function mapCondition(patina, slug) {
    if (patina === 'handcrafted' || patina === 'glaze') return 'glaze';
    if (patina === 'used') return 'used';
    if (patina === 'weathered') return 'weathered';
    if (patina === 'rust') return 'rust';
    if (slug === 'sneaker' || slug === 'camera' || slug === 'chair') return 'used';
    if (slug === 'basalt') return 'weathered';
    return 'clean';
  }
  everydayObjects.forEach(function (entry) {
    var slug = entry[0];
    var title = entry[1];
    var kind = entry[2];
    var profile = everydayProfiles[slug];
    var folder = 'assets/everyday-cutouts/' + slug + '/';
    var views = ['front', 'left', 'right', 'back'].map(function (angle) {
      return folder + angle + '.png';
    });
    var objCat = kind === 'furniture' ? 'furniture' : (slug === 'watering-can' || slug === 'stapler' || slug === 'tape-measure' || slug === 'safety-helmet' ? 'industrial' : 'daily');
    var mats = inferMaterials((profile && profile.materials) + ' ' + title);
    BUILTIN.push({
      id: entry[3],
      title: title,
      category: 'everyday',
      stage: 'concept',
      source: 'ai',
      owner: 'pbrmax',
      isPublic: true,
      createdAt: 0,
      image: views[0],
      referenceViews: views,
      referenceArchive: folder + 'four-views.zip',
      prompt: '透明背景 PNG · AI 生成',
      encyclopedia: profile,
      tags: { style: ['现代日常', '透明背景'] },
      worldTags: {
        category: objCat,
        style: 'modern',
        material: mats[0],
        materials: mats,
        condition: mapCondition(profile.patina, slug),
        color: mapColorGroup(profile.color, title)
      }
    });
  });

  // Transparent reference sets used by the Mind Palace and workshop.
  const landmarks = [
    ['gate','朱漆院门','Courtyard Gate','oriental','town','used','structure','传统门楼','木材、灰瓦、砖石与铜饰','双扇木门、门钉、灰瓦坡顶、两侧粉墙','街巷入口、宅院围墙、古镇街景','朱漆门扇与白墙形成对比，门环和成排的门钉标出正面。侧视图可用于估计门楼进深和挑檐长度。'],
    ['pavilion','琉璃瓦方亭','Garden Pavilion','oriental','temple','glaze','structure','园林建筑','彩绘木材、琉璃瓦与石材','方形台基、木柱、围栏、攒尖顶','古典园林、寺院庭园、临水景观','四面开敞的方亭以立柱承托屋顶，适合布置在园路交会处。建模时可先确定柱距，再处理屋檐的曲线。'],
    ['chapel','石砌小礼拜堂','Stone Chapel','western','town','weathered','structure','宗教建筑','浅色石材、陶瓦、木材与金属','圆拱门、玫瑰窗、钟架、双坡屋顶','山村街角、老城广场、修道院庭院','正立面由圆拱入口、花窗与顶部钟架组成。侧墙仅开窄窗，适合在狭长的街巷中作为视觉焦点。'],
    ['clocktower','铜顶砖砌钟楼','Brick Clock Tower','western','town','glaze','landmark','市政建筑','红砖、浅色石材与铜板','拱门、钟盘、双联拱窗、锥形塔顶','老城广场、城市天际线、街道尽端','砖红塔身以浅色石带分层，顶部覆盖带铜绿的尖顶。钟盘所在的立面适合朝向广场或主要街道。'],
    ['pump','红砖蒸汽泵房','Steam Pump House','industrial','factory','used','structure','工业建筑','红砖、铁件与金属管道','拱窗、坡屋顶、烟囱、外露管线','老工业区、铁路场站、供水厂','高烟囱与低矮厂房形成鲜明的高差。外墙管线可作为连接附近水塔和设备间的布景线索。'],
    ['watertower','铆接钢架水塔','Riveted Water Tower','industrial','factory','rust','landmark','工业设施','铆接钢板、锈蚀型钢','圆筒水箱、支撑框架、环形检修平台','老厂区、铁路沿线、废弃聚落','高架水箱由细长的钢架支撑，便于从远处识别厂区位置。近景可重点表现铆钉和钢板接缝上的锈迹。'],
    ['outpost','荒漠科考站','Desert Field Station','cyber','desert','weathered','structure','模块化建筑','涂装金属板、橡胶与钢架','箱式舱体、橙色舱门、百叶窗、屋顶天线','荒漠营地、废土聚落、无人观测站','预制舱体由短支脚架起，外壳有风沙磨损和掉漆痕迹。可将数个舱体错落排列，组成临时营地。'],
    ['relay','废土通信塔','Relay Tower','cyber','desert','rust','landmark','通信设施','金属桁架、混凝土与涂装钢板','塔架、抛物面天线、底部设备间','废土通信站、荒漠科研基地、远景地标','高处的碟形天线决定了建筑的朝向，底部设备间为塔架提供视觉重心。适合作为荒漠基地的方向标记。'],
    ['rockarch','红砂岩风蚀拱门','Sandstone Arch','nature','desert','weathered','landmark','自然岩体','层状红砂岩','天然拱洞、不对称岩脚、层状岩壁','峡谷入口、戈壁穿行路线、远景构图','天然岩拱的两侧厚度不同，层理沿拱顶延伸。正面可以框住远景，侧面则适合表现岩壁厚度。'],
    ['basalt','柱状玄武岩群','Basalt Columns','nature','rock','textured','landmark','自然岩体','深色玄武岩','多边形岩柱、错落断面、纵向裂隙','火山岩坡、海岸断崖、峡谷边缘','多根深色岩柱聚集成高低错落的岩体。顶部断面与纵向节理可作为拆分模块和拼接地形的参考。']
  ];
  landmarks.forEach(function(row) {
    const [slug,title,nameEn,era,biome,patina,scale,type,materials,structure,use,summary]=row;
    const root='assets/landmarks/'+slug+'/';
    const views=['front','left','right','back'].map(angle=>root+angle+'.png');
    const styleMap={oriental:'oriental',western:'western',industrial:'industrial',cyber:'scifi',nature:''};
    const styleName={oriental:'古风',western:'欧式',industrial:'工业',cyber:'废土',nature:'自然'}[era];
    const lmCat = era==='nature' ? 'nature' : ((slug==='watertower'||slug==='relay') ? 'industrial' : 'architecture');
    const mats = inferMaterials(materials + ' ' + title);
    const colMap = {gate:'red',pavilion:'green',chapel:'neutral',clocktower:'red',pump:'red',watertower:'warm',outpost:'neutral',relay:'neutral',rockarch:'red',basalt:'neutral'};
    BUILTIN.push({
      id:'landmark-'+slug,title,stage:'concept',source:'ai',owner:'pbrmax',isPublic:true,createdAt:0,
      category:era,image:views[0],referenceViews:views,referenceArchive:root+'four-views.zip',
      prompt:'透明背景 PNG · AI 生成',
      worldTags:{category:lmCat,style:styleMap[era]||'',material:mats[0],materials:mats,condition:mapCondition(patina,slug),color:colMap[slug]||mapColorGroup('',title)},
      tags:{style:[styleName,era==='nature'?'自然':'建筑'],material:[materials],detail:[type,structure]},
      encyclopedia:{nameEn,type,summary,materials,structure,use,patina}
    });
  });

  var STAGE_RANK = { scan: 4, refining: 3, ai3d: 2, making3d: 1, concept: 0 };
  var listeners = [];

  function loadUserMap() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveUserList(arr) {
    localStorage.setItem(STORE_KEY, JSON.stringify(arr));
    notify();
  }

  function allItems() {
    var userArr = loadUserMap();
    var byId = {};
    var out = [];
    const existing=new Set(userArr.map(item=>item.id));
    // Unscoped legacy drafts stay intact. Only explicitly public copies are references.
    for (const key of ['pbrmax.assets.v1','pbrmax.assets.v1.'+(space==='enterprise'?'personal':'enterprise')]) {
      try {
        for(const item of JSON.parse(localStorage.getItem(key) || '[]')){
          if(item.isPublic===true && !existing.has(item.id)){
            userArr.push({...item,owner:'community'});
            existing.add(item.id);
          }
        }
      } catch (_) {}
    }
    userArr.forEach(function (item) {
      // Attach the current catalog reference and attributes to locally saved copies.
      if (item.referenceViews || item.sceneViews) {
        var updated = BUILTIN.find(function (asset) {
          return asset.id === item.id && asset.referenceViews;
        });
        if (updated) {
          item = Object.assign({}, item, {
            image: item.sceneViews && item.image === item.sceneViews[0] ? updated.image : item.image,
            referenceViews: updated.referenceViews,
            referenceArchive: updated.referenceArchive,
            worldTags: updated.worldTags,
            encyclopedia: updated.encyclopedia,
            prompt: updated.prompt
          });
          delete item.sceneViews;
          delete item.sceneArchive;
        }
      }
      byId[item.id] = item;
      out.push(item);
    });
    BUILTIN.forEach(function (b) {
      if (!byId[b.id]) out.push(JSON.parse(JSON.stringify(b)));
    });
    return out;
  }

  function notify() {
    var items = allItems();
    listeners.forEach(function (fn) { try { fn(items); } catch (_) {} });
  }

  function get(id) {
    var items = allItems();
    for (var i = 0; i < items.length; i++) {
      if (items[i].id === id) return items[i];
    }
    return null;
  }

  function upsert(asset) {
    var userArr = loadUserMap();
    var idx = -1;
    for (var i = 0; i < userArr.length; i++) {
      if (userArr[i].id === asset.id) { idx = i; break; }
    }
    var copy = JSON.parse(JSON.stringify(asset));
    copy.workspace = space;
    if (!copy.createdAt) copy.createdAt = Date.now();
    if (idx >= 0) userArr[idx] = copy;
    else userArr.unshift(copy);
    saveUserList(userArr);
    return copy;
  }

  function advance(id, nextStage, extraPatch) {
    var cur = get(id);
    if (!cur) return null;
    cur.stage = nextStage;
    if (nextStage === 'ai3d') {
      if (!cur.mesh) {
        cur.mesh = {
          url: ROCK_MESH.url,
          tint: hexToRgbNorm((cur.palette && cur.palette[0]) || '#B8B0A2'),
          rough: typeof cur.rough === 'number' ? cur.rough : 0.65,
          defaultPitch: 0.16,
          scale: 0.96
        };
      }
      if (!cur.polyCount || cur.polyCount === '—') cur.polyCount = '68K 面';
      if (!cur.source) cur.source = 'ai';
    } else if (nextStage === 'scan') {
      cur.source = 'artist';
      cur.resolution = '8K PBR';
      cur.polyCount = '148K 面';
      cur.priceCredits = 150;
    }
    if (extraPatch) {
      Object.keys(extraPatch).forEach(function (k) { cur[k] = extraPatch[k]; });
    }
    return upsert(cur);
  }

  function hexToRgbNorm(hex) {
    var h = (hex || '#B8B0A2').replace('#', '');
    if (h.length !== 6) return [0.72, 0.69, 0.64];
    return [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
  }

  function list(filter) {
    filter = filter || {};
    return allItems().filter(function (it) {
      if (filter.owner && it.owner !== filter.owner) return false;
      if (filter.category && filter.category !== 'all' && it.category !== filter.category) return false;
      if (filter.surface && filter.surface !== 'all' && it.surface !== filter.surface) return false;
      if (filter.has3d === '3d' && !(it.stage === 'scan' || it.stage === 'ai3d' || it.stage === 'refining')) return false;
      if (filter.has3d === 'concept' && it.stage !== 'concept') return false;
      if (filter.stage && filter.stage !== 'all' && it.stage !== filter.stage) return false;
      return true;
    }).sort(function (a, b) {
      var sr = (STAGE_RANK[b.stage] || 0) - (STAGE_RANK[a.stage] || 0);
      if (sr !== 0) return sr;
      return (b.createdAt || 0) - (a.createdAt || 0);
    });
  }

  var WB_OPTIONS = {
    category: {
      label: '品类',
      stateKey: 'wbCat',
      opts: [
        { v: '', n: '全部' },
        { v: 'architecture', n: '建筑' },
        { v: 'furniture', n: '家具' },
        { v: 'daily', n: '日用' },
        { v: 'industrial', n: '工业' },
        { v: 'nature', n: '自然' }
      ]
    },
    style: {
      label: '风格',
      stateKey: 'wbStyle',
      opts: [
        { v: '', n: '全部' },
        { v: 'modern', n: '现代' },
        { v: 'oriental', n: '古风' },
        { v: 'western', n: '欧式' },
        { v: 'industrial', n: '工业' },
        { v: 'scifi', n: '废土' }
      ]
    },
    material: {
      label: '材质',
      stateKey: 'wbMat',
      opts: [
        { v: '', n: '全部' },
        { v: 'metal', n: '金属' },
        { v: 'stone', n: '石砖' },
        { v: 'wood', n: '木材' },
        { v: 'ceramic', n: '陶瓷' },
        { v: 'fabric', n: '织物' },
        { v: 'plastic', n: '塑料' }
      ]
    },
    condition: {
      label: '成色',
      stateKey: 'wbCond',
      opts: [
        { v: '', n: '全部' },
        { v: 'clean', n: '全新' },
        { v: 'used', n: '做旧' },
        { v: 'weathered', n: '风化' },
        { v: 'rust', n: '锈蚀' },
        { v: 'glaze', n: '釉面' }
      ]
    }
  };

  var WB_COLORS = [
    { v: 'warm', n: '暖棕', hex: '#B5844C' },
    { v: 'red', n: '砖红', hex: '#B34C3E' },
    { v: 'green', n: '青绿', hex: '#4D8369' },
    { v: 'blue', n: '冷蓝', hex: '#55769B' },
    { v: 'neutral', n: '灰白', hex: '#88888F' }
  ];

  function getWbLabel(dim, val) {
    if (dim === 'color') {
      var cf = WB_COLORS.find(function (c) { return c.v === val; });
      return cf ? cf.n : '';
    }
    var cfg = WB_OPTIONS[dim];
    if (!cfg) return '';
    var found = cfg.opts.find(function (o) { return o.v === val; });
    return found ? found.n : '';
  }

  function worldLabels(tags){
    var out = [];
    Object.keys(WB_OPTIONS).forEach(function (k) {
      var val = tags && tags[k];
      if (Array.isArray(val)) val.forEach(function (v) { var l = getWbLabel(k, v); if (l) out.push(l); });
      else { var l = getWbLabel(k, val); if (l) out.push(l); }
    });
    if (tags && Array.isArray(tags.materials)) {
      tags.materials.forEach(function (m) {
        var l = getWbLabel('material', m);
        if (l && out.indexOf(l) === -1) out.push(l);
      });
    }
    if (tags && tags.color) {
      var cl = getWbLabel('color', tags.color);
      if (cl) out.push(cl);
    }
    return out;
  }

  function search(query, filter) {
    var base = list(filter);
    var q = (query || '').trim().toLowerCase();
    if (!q) return base;
    var tokens = q.split(/[\s,，/]+/).filter(Boolean);
    var exactTerms = tokens.some(function (token) { return /[a-z0-9]/.test(token); });
    var scored = [];
    base.forEach(function (it) {
      var tg = it.tags || {};
      var profile = it.encyclopedia;
      var info = profile ? [profile.nameEn, profile.type, profile.materials, profile.structure, profile.use] : [];
      // Match the same translated terms that are shown in the gallery.
      if (exactTerms && window.pbrLanguage?.english) {
        info = info.concat(info.concat(worldLabels(it.worldTags)).filter(Boolean).map(window.pbrLanguage.english));
      }
      var hay = [it.title, it.category].concat(tg.style || [], tg.material || [], tg.detail || [], info, worldLabels(it.worldTags)).join(' ').toLowerCase();
      if (exactTerms && !tokens.every(function (token) { return hay.includes(token); })) return;
      var score = 0;
      tokens.forEach(function (tk) {
        if (hay.indexOf(tk) !== -1) score += 30;
        else {
          var hit = 0;
          for (var i = 0; i < tk.length; i++) if (hay.indexOf(tk[i]) !== -1) hit++;
          if (hit >= Math.max(2, Math.ceil(tk.length * 0.65))) score += 12;
        }
      });
      if (score > 0) scored.push({ it: it, score: score });
    });
    scored.sort(function (a, b) {
      var sr = (STAGE_RANK[b.it.stage] || 0) - (STAGE_RANK[a.it.stage] || 0);
      if (sr !== 0) return sr;
      return b.score - a.score;
    });
    return scored.map(function (x) { return x.it; });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === STORE_KEY) notify();
  });

  window.PBRMAX_STORE = {
    space, scopedKey,
    referenceCatalog: function(){return BUILTIN.filter(it=>it.referenceViews?.length===4);},
    worldOptions: WB_OPTIONS, worldColors: WB_COLORS, worldLabel: getWbLabel, worldLabels: worldLabels,
    ASSETS_ROOT: ASSETS_ROOT,
    ROCK_MESH: ROCK_MESH,
    PEACH_MESH: PEACH_MESH,
    LANTERN_MESH: LANTERN_MESH,
    list: list,
    get: get,
    search: search,
    upsert: upsert,
    advance: advance,
    subscribe: function (fn) { listeners.push(fn); }
  };
})();
