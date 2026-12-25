/* PBRMAX 2.0 Creator & Workshop Marketplace Catalog (Early-Stage Seed Data)
 * Strict isolation from official 0% GenAI scan library and Mind Palace 4-view assets.
 * Binary AI Disclosure:
 *   - 'human'       -> 不含 AI (no card badge)
 *   - 'ai_assisted' / 'ai_generated' -> 含 AI (compact "AI" badge)
 */
(function () {
  var CREATORS = {
    'cr-qingwa': {
      id: 'cr-qingwa',
      name: '青瓦构筑社',
      handle: '@qingwa_studio',
      avatar: '青',
      badge: '认证工作室',
      verified: true,
      location: '杭州',
      joined: '2025 年加入',
      followers: 428,
      bio: '专注传统中式古建模块化构件与石雕陈设，坚持纯手工四边面拓扑与 4K PBR 材质制作标准，支持 UE5 / Blender 直接装配。',
      cover: 'assets/live/banners/27_SC70m841.webp',
      specialty: '古建模块化 · 传统石雕构件',
      worksCount: 18,
      salesCount: 642,
      rating: '4.9'
    },
    'cr-linmo': {
      id: 'cr-linmo',
      name: '林墨',
      handle: '@linmo_3d',
      avatar: '林',
      badge: '认证创作者',
      verified: true,
      location: '上海',
      joined: '2025 年加入',
      followers: 315,
      bio: '十年硬表面游戏资产美术师，主攻战术装备、复古工业通讯器材与高精度交互道具，全部作品保留可动分件与干净枢轴。',
      cover: 'assets/live/banners/25_SCk6mfay.webp',
      specialty: '硬表面武器 · 复古工业道具',
      worksCount: 24,
      salesCount: 418,
      rating: '4.9'
    },
    'cr-tiexiu': {
      id: 'cr-tiexiu',
      name: '铁锈车间',
      handle: '@rustworks_lab',
      avatar: '铁',
      badge: '认证工作室',
      verified: true,
      location: '成都',
      joined: '2025 年加入',
      followers: 274,
      bio: '专注写实工业设施、近未来装备与做旧金属道具，提供多套独立材质槽与磨损锈蚀细节。',
      cover: 'assets/live/banners/7_SCbr5gws.webp',
      specialty: '工业设备 · 近未来道具',
      worksCount: 15,
      salesCount: 389,
      rating: '4.8'
    },
    'cr-azhe': {
      id: 'cr-azhe',
      name: '阿哲',
      handle: '@azhe_levelart',
      avatar: '哲',
      badge: '工坊先锋创作者',
      verified: true,
      location: '深圳',
      joined: '2026 年加入',
      followers: 196,
      bio: '关卡美术师，擅长使用 PBRMAX 工坊快速探索科幻与废土道具剪影，再经 Blender 重拓扑与贴图细化。',
      cover: 'assets/live/banners/8_SCx53s9i.webp',
      specialty: '科幻关卡 · 工业概念道具',
      worksCount: 12,
      salesCount: 214,
      rating: '4.8'
    },
    'cr-beian': {
      id: 'cr-beian',
      name: '北岸数字工坊',
      handle: '@northshore_cg',
      avatar: '北',
      badge: '认证工作室',
      verified: true,
      location: '北京',
      joined: '2025 年加入',
      followers: 238,
      bio: '影视与动画场景材质团队，提供风格化与写实无缝 PBR 材质球与建筑地表贴图集，兼顾画面质感与渲染效率。',
      cover: 'assets/live/banners/31_SC95nxuw.webp',
      specialty: 'PBR 材质球 · 风格化地表',
      worksCount: 11,
      salesCount: 276,
      rating: '4.9'
    },
    'cr-sunian': {
      id: 'cr-sunian',
      name: '苏念',
      handle: '@sunian_props',
      avatar: '苏',
      badge: '认证创作者',
      verified: true,
      location: '广州',
      joined: '2026 年加入',
      followers: 261,
      bio: '年代感生活道具与复古灯具创作者，注重金属氧化、玻璃通透与手工做旧质感，欢迎私信定制成套室内陈设。',
      cover: 'assets/live/banners/4_SC1tgcxd.webp',
      specialty: '复古生活道具 · 室内陈设',
      worksCount: 19,
      salesCount: 305,
      rating: '4.8'
    },
    'cr-chenche': {
      id: 'cr-chenche',
      name: '陈澈',
      handle: '@chenche_id',
      avatar: '澈',
      badge: '独立雕塑师',
      verified: false,
      location: '苏州',
      joined: '2026 年加入',
      followers: 112,
      bio: '数字雕塑与风格化器物创作者，专注东方神话纹样、青铜古器物与桌面摆件造型设计。',
      cover: 'assets/live/banners/5_SCyvqga7.webp',
      specialty: '青铜纹样 · 风格化雕塑',
      worksCount: 9,
      salesCount: 128,
      rating: '4.7'
    },
    'cr-xiaolu': {
      id: 'cr-xiaolu',
      name: '小陆',
      handle: '@xiaolu_indie',
      avatar: '陆',
      badge: '独立开发者',
      verified: false,
      location: '武汉',
      joined: '2026 年加入',
      followers: 84,
      bio: '独立游戏开发者与潮玩视觉设计师，日常用 PBRMAX 工坊快速产出潮流概念道具，免费或低价共享给同好做场景验证。',
      cover: 'assets/profile-default-cover.jpg?v=2',
      specialty: '潮流概念道具 · 快速原型',
      worksCount: 7,
      salesCount: 96,
      rating: '4.6'
    }
  };

  var ASSETS = [
    {
      id: 'mkt-glb-01',
      isMarket: true,
      originTier: 'human',
      originLabel: '不含 AI',
      aiPercent: '不含 AI（纯手工雕刻与 4K PBR 贴图制作）',
      title: '东方庭院石灯笼',
      en: 'Traditional Stone Garden Lantern',
      category: '建筑与场景',
      categoryPath: '创作者市场 / 建筑与场景',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'creator',
      source: 'creator',
      creatorId: 'cr-qingwa',
      image: 'assets/hero-models/thumb_01.png',
      glbUrl: 'assets/hero-models/hero_01_stone_lantern.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 32,
      priceEnterprise: 160,
      downloads: 286,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '24.2k Tris',
        topology: '规范游戏拓扑',
        uv: '无重叠单套 UV · 4K PBR',
        manifold: '封闭流形',
        tools: 'ZBrush + Blender + Substance 3D Painter',
        dims: '0.86 × 0.86 × 1.72 m'
      },
      summary: '中式六角石灯笼，含完整 4K PBR 贴图与花岗岩风化肌理，适用于庭院及古建场景。',
      tags: ['石灯笼', '古建园林', '3D模型', '不含 AI']
    },
    {
      id: 'mkt-glb-02',
      isMarket: true,
      originTier: 'human',
      originLabel: '不含 AI',
      aiPercent: '不含 AI（纯手工数字雕刻与铜锈贴图绘制）',
      title: '商周饕餮纹青铜三足鼎',
      en: 'Ancient Bronze Ritual Ding Tripod',
      category: '道具与器物',
      categoryPath: '创作者市场 / 道具与器物',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'creator',
      source: 'creator',
      creatorId: 'cr-chenche',
      image: 'assets/hero-models/thumb_02.png',
      glbUrl: 'assets/hero-models/hero_02_bronze_ding.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 36,
      priceEnterprise: 180,
      downloads: 241,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '23.9k Tris',
        topology: '高精度法线烘焙',
        uv: '无重叠 UV · 4K PBR',
        manifold: '封闭流形',
        tools: 'ZBrush + Substance 3D Painter',
        dims: '0.58 × 0.58 × 0.74 m'
      },
      summary: '商周形制青铜三足圆鼎，表面带云雷饕餮浮雕与青绿铜锈材质。',
      tags: ['青铜鼎', '古器物', '国风', '3D模型', '不含 AI']
    },
    {
      id: 'mkt-glb-03',
      isMarket: true,
      originTier: 'ai_assisted',
      originLabel: '含 AI',
      aiPercent: '含 AI（工坊初模 + 人工硬表面精修与金属材质重绘）',
      title: '近未来黑银手提探照灯',
      en: 'Sci-Fi Industrial Portable Beacon Lantern',
      category: '道具与器物',
      categoryPath: '创作者市场 / 道具与器物',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'workshop_ai',
      source: 'ai_assisted',
      creatorId: 'cr-tiexiu',
      image: 'assets/hero-models/thumb_03.png',
      glbUrl: 'assets/hero-models/hero_03_scifi_lantern.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 18,
      priceEnterprise: 18,
      downloads: 194,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '23.2k Tris',
        topology: '优化三角面',
        uv: '完整 UV · 4K PBR',
        manifold: '封闭流形',
        tools: 'PBRMAX 工坊 + Blender',
        dims: '0.22 × 0.22 × 0.38 m'
      },
      summary: '工业风黑银手提探照灯，含金属外壳与透明灯罩结构。',
      tags: ['科幻', '灯具', '硬表面', '含 AI']
    },
    {
      id: 'mkt-glb-04',
      isMarket: true,
      originTier: 'human',
      originLabel: '不含 AI',
      aiPercent: '不含 AI（纯手工古典建筑雕刻与大理石材质）',
      title: '古典科林斯大理石雕花柱',
      en: 'Classical Corinthian Carved Marble Column',
      category: '建筑与场景',
      categoryPath: '创作者市场 / 建筑与场景',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'creator',
      source: 'creator',
      creatorId: 'cr-beian',
      image: 'assets/hero-models/thumb_04.png',
      glbUrl: 'assets/hero-models/hero_04_carved_pillar.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 38,
      priceEnterprise: 190,
      downloads: 215,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '24.9k Tris',
        topology: '建筑模块化拓扑',
        uv: '无重叠 UV · 4K PBR',
        manifold: '封闭流形',
        tools: 'ZBrush + Maya + Substance 3D Painter',
        dims: '0.72 × 0.72 × 3.20 m'
      },
      summary: '欧式古典科林斯大理石雕花柱，适用于神殿、大厅与古典遗迹场景。',
      tags: ['雕花柱', '欧式建筑', '大理石', '不含 AI']
    },
    {
      id: 'mkt-glb-05',
      isMarket: true,
      originTier: 'ai_generated',
      originLabel: '含 AI',
      aiPercent: '含 AI（工坊雕塑白模直出，适合二次雕刻与贴图绘制）',
      title: '传统镇宅石狮白模雕塑',
      en: 'Guardian Stone Lion Clay Sculpt Base Mesh',
      category: '建筑与场景',
      categoryPath: '创作者市场 / 建筑与场景',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'workshop_ai',
      source: 'ai_generated',
      creatorId: 'cr-qingwa',
      image: 'assets/hero-models/thumb_05.png',
      glbUrl: 'assets/hero-models/hero_05_stone_lion.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '白模 · 25k',
      pricePersonal: 0,
      priceEnterprise: 0,
      downloads: 328,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '25.0k Tris',
        topology: '雕塑网格（白模）',
        uv: '未贴图白模',
        manifold: '封闭流形',
        tools: 'PBRMAX 工坊',
        dims: '0.52 × 0.76 × 0.88 m'
      },
      summary: '传统石狮雕塑白模，适用于二次雕刻或自定义石材贴图。',
      tags: ['石狮', '白模', '雕塑', '免费', '含 AI']
    },
    {
      id: 'mkt-glb-06',
      isMarket: true,
      originTier: 'ai_generated',
      originLabel: '含 AI',
      aiPercent: '含 AI（工坊概念白模，适合科幻角色原型与涂装练习）',
      title: '重装机甲胸像概念白模',
      en: 'Heavy Mecha Bust Concept Clay Mesh',
      category: '角色与生物',
      categoryPath: '创作者市场 / 角色与生物',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'workshop_ai',
      source: 'ai_generated',
      creatorId: 'cr-azhe',
      image: 'assets/hero-models/thumb_06.png',
      glbUrl: 'assets/hero-models/hero_06_mecha_bust.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '白模 · 24.4k',
      pricePersonal: 12,
      priceEnterprise: 12,
      downloads: 162,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '24.4k Tris',
        topology: '硬表面白模',
        uv: '未贴图白模',
        manifold: '封闭流形',
        tools: 'PBRMAX 工坊',
        dims: '0.48 × 0.44 × 0.56 m'
      },
      summary: '带展示底座的重装机甲胸像白模，适用于科幻概念原型与二次涂装。',
      tags: ['机甲', '赛博科幻', '白模', '胸像', '含 AI']
    },
    {
      id: 'mkt-glb-07',
      isMarket: true,
      originTier: 'ai_assisted',
      originLabel: '含 AI',
      aiPercent: '含 AI（工坊生成 + 人工硬表面修型白模）',
      title: '复古双反胶片相机白模',
      en: 'Vintage Twin-Lens Reflex Camera Clay Mesh',
      category: '道具与器物',
      categoryPath: '创作者市场 / 道具与器物',
      type: 'Models',
      typeZh: '3D 模型',
      stage: 'workshop_ai',
      source: 'ai_assisted',
      creatorId: 'cr-linmo',
      image: 'assets/hero-models/thumb_07.png',
      glbUrl: 'assets/hero-models/hero_07_vintage_camera.glb',
      alpha: true,
      ratio: 1.0,
      resolution: '白模 · 23.2k',
      pricePersonal: 15,
      priceEnterprise: 15,
      downloads: 147,
      publishedAt: '2026-12-24',
      topoPassed: true,
      qa: {
        polys: '23.2k Tris',
        topology: '硬表面白模',
        uv: '未贴图白模',
        manifold: '封闭流形',
        tools: 'PBRMAX 工坊 + Blender',
        dims: '0.14 × 0.14 × 0.21 m'
      },
      summary: '复古双反胶片相机结构白模，保留双镜头与机身旋钮结构。',
      tags: ['双反相机', '复古', '白模', '道具', '含 AI']
    },
    {
      id: 'mkt-mat-01',
      isMarket: true,
      originTier: 'human',
      originLabel: '不含 AI',
      aiPercent: '不含 AI（实景摄影测量无缝 PBR 材质 · Quixel Megascans 免费授权）',
      title: '北欧青苔风化粗岩材质',
      en: 'Forest Nordic Rock Mossy Rough 03',
      category: '自然与环境',
      categoryPath: '创作者市场 / 自然与环境',
      type: 'Materials',
      typeZh: '材质',
      stage: 'creator',
      source: 'creator',
      creatorId: 'cr-beian',
      image: 'assets/market-materials/mat_01/thumb.png',
      materialMaps: {
        albedo: 'assets/market-materials/mat_01/albedo.jpg',
        normal: 'assets/market-materials/mat_01/normal.jpg',
        roughness: 'assets/market-materials/mat_01/roughness.jpg',
        ao: 'assets/market-materials/mat_01/ao.jpg',
        disp: 'assets/market-materials/mat_01/disp.jpg'
      },
      maps: ['Albedo', 'Normal', 'Roughness', 'AO', 'Displacement'],
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 0,
      priceEnterprise: 0,
      downloads: 342,
      publishedAt: '2026-12-25',
      topoPassed: true,
      qa: {
        polys: '无缝平铺 · 2×2 m',
        topology: 'PBR 材质球',
        uv: 'Albedo / Normal / Roughness / AO / Disp',
        manifold: '无缝平铺',
        tools: 'Quixel Megascans (Fab Free)',
        dims: '2.00 × 2.00 m'
      },
      summary: '北欧林地苔藓风化粗糙花岗岩无缝 PBR 材质，含完整 5 通道贴图，适用于山体、遗址与自然地表。',
      tags: ['岩石', '苔藓', '自然材质', '无缝 PBR', '免费']
    },
    {
      id: 'mkt-mat-02',
      isMarket: true,
      originTier: 'human',
      originLabel: '不含 AI',
      aiPercent: '不含 AI（实景摄影测量无缝 PBR 材质 · Quixel Megascans 免费授权）',
      title: '湿润苔藓裂纹岩面材质',
      en: 'Forest Nordic Rock Mossy Rough 05',
      category: '自然与环境',
      categoryPath: '创作者市场 / 自然与环境',
      type: 'Materials',
      typeZh: '材质',
      stage: 'creator',
      source: 'creator',
      creatorId: 'cr-beian',
      image: 'assets/market-materials/mat_02/thumb.png',
      materialMaps: {
        albedo: 'assets/market-materials/mat_02/albedo.jpg',
        normal: 'assets/market-materials/mat_02/normal.jpg',
        roughness: 'assets/market-materials/mat_02/roughness.jpg',
        ao: 'assets/market-materials/mat_02/ao.jpg',
        disp: 'assets/market-materials/mat_02/disp.jpg'
      },
      maps: ['Albedo', 'Normal', 'Roughness', 'AO', 'Displacement'],
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 0,
      priceEnterprise: 0,
      downloads: 298,
      publishedAt: '2026-12-25',
      topoPassed: true,
      qa: {
        polys: '无缝平铺 · 2×2 m',
        topology: 'PBR 材质球',
        uv: 'Albedo / Normal / Roughness / AO / Disp',
        manifold: '无缝平铺',
        tools: 'Quixel Megascans (Fab Free)',
        dims: '2.00 × 2.00 m'
      },
      summary: '潮湿裂纹岩面覆盖深绿林间苔藓的无缝 PBR 材质，高对比粗糙度与法线细节适合写实峡谷与古建基座。',
      tags: ['湿润岩石', '青苔', '自然材质', '无缝 PBR', '免费']
    },
    {
      id: 'mkt-mat-03',
      isMarket: true,
      originTier: 'human',
      originLabel: '不含 AI',
      aiPercent: '不含 AI（实景摄影测量无缝 PBR 材质 · Quixel Megascans 免费授权）',
      title: '浅灰粗粒风化花岗岩材质',
      en: 'Forest Nordic Rock Stone Rough 01',
      category: '自然与环境',
      categoryPath: '创作者市场 / 自然与环境',
      type: 'Materials',
      typeZh: '材质',
      stage: 'creator',
      source: 'creator',
      creatorId: 'cr-qingwa',
      image: 'assets/market-materials/mat_03/thumb.png',
      materialMaps: {
        albedo: 'assets/market-materials/mat_03/albedo.jpg',
        normal: 'assets/market-materials/mat_03/normal.jpg',
        roughness: 'assets/market-materials/mat_03/roughness.jpg',
        ao: 'assets/market-materials/mat_03/ao.jpg',
        disp: 'assets/market-materials/mat_03/disp.jpg'
      },
      maps: ['Albedo', 'Normal', 'Roughness', 'AO', 'Displacement'],
      alpha: true,
      ratio: 1.0,
      resolution: '4K PBR',
      pricePersonal: 0,
      priceEnterprise: 0,
      downloads: 274,
      publishedAt: '2026-12-25',
      topoPassed: true,
      qa: {
        polys: '无缝平铺 · 2×2 m',
        topology: 'PBR 材质球',
        uv: 'Albedo / Normal / Roughness / AO / Disp',
        manifold: '无缝平铺',
        tools: 'Quixel Megascans (Fab Free)',
        dims: '2.00 × 2.00 m'
      },
      summary: '浅灰暖调粗粒花岗岩无缝 PBR 材质，表面颗粒细腻均匀，适用于石雕、建筑墙体与自然崖壁。',
      tags: ['花岗岩', '石材', '自然材质', '无缝 PBR', '免费']
    }
  ];

  var CREATOR_PROFILE_KEY = 'pbrmax.creator.profile.v1';
  var MARKET_PUB_KEY = 'pbrmax.market.published.v1';
  var CREATOR_LEDGER_KEY = 'pbrmax.creator.ledger.v1';
  var ENTERPRISE_CERT_KEY = 'pbrmax.enterprise.cert.v1';

  var DEFAULT_CREATOR_PROFILE = {
    status: 'unverified', // 'unverified' | 'verified' (轻入驻：签协议即可上架，免身份证)
    displayName: '林蔚',
    handle: 'linwei_3d',
    specialty: '写实建筑道具 · 硬表面 3D',
    portfolioUrl: '',
    agreedTerms: false,
    revenueShare: 80,
    certifiedAt: '',
    // 提现强实名 KYC（仅绑定收款账户/提现时触发）
    payoutKycStatus: 'unverified', // 'unverified' | 'verified'
    payoutKycAt: '',
    realName: '',
    idMask: '',
    payoutMethod: 'bank', // 'bank' | 'alipay'
    payoutAccount: ''
  };

  var DEFAULT_ENTERPRISE_CERT = {
    status: 'unverified', // 'unverified' | 'pending' | 'verified'
    entityType: 'enterprise', // 'enterprise' | 'studio'
    entityName: '',
    creditCode: '',
    licenseFileName: '',
    contactName: '林蔚',
    contactPhone: '138****6620',
    certifiedAt: ''
  };

  function loadCreatorProfile() {
    try {
      var raw = localStorage.getItem(CREATOR_PROFILE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return Object.assign({}, DEFAULT_CREATOR_PROFILE, parsed);
        }
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_CREATOR_PROFILE);
  }

  function saveCreatorProfile(next) {
    var merged = Object.assign({}, DEFAULT_CREATOR_PROFILE, next || {});
    try { localStorage.setItem(CREATOR_PROFILE_KEY, JSON.stringify(merged)); } catch (_) {}
    syncSelfCreatorEntry();
    return merged;
  }

  function loadMyWorks() {
    try {
      var raw = localStorage.getItem(MARKET_PUB_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (x) { return x && x.id && (x.glbUrl || x.materialMaps); }).map(function (x) {
        if (!x.status) x.status = 'published';
        return x;
      });
    } catch (_) { return []; }
  }

  function saveMyWorks(arr) {
    try { localStorage.setItem(MARKET_PUB_KEY, JSON.stringify(arr || [])); } catch (_) {}
    syncSelfCreatorEntry();
  }

  function loadLedger() {
    try {
      var raw = localStorage.getItem(CREATOR_LEDGER_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) { return []; }
  }

  function saveLedger(arr) {
    try { localStorage.setItem(CREATOR_LEDGER_KEY, JSON.stringify(arr || [])); } catch (_) {}
  }

  function syncSelfCreatorEntry() {
    var prof = loadCreatorProfile();
    var works = loadMyWorks().filter(function (w) { return w.status !== 'offline'; });
    var nm = prof.displayName || '林蔚';
    var totalSales = works.reduce(function (acc, w) { return acc + (Number(w.salesCount) || 0); }, 0);
    CREATORS['cr-me'] = {
      id: 'cr-me',
      name: nm,
      handle: '@linwei_3d',
      avatar: nm.charAt(0) || '林',
      badge: prof.status === 'verified' ? '认证创作者' : '个人创作者',
      verified: prof.status === 'verified',
      location: '上海',
      joined: '2026 年加入',
      followers: 128,
      bio: prof.specialty || 'PBRMAX 3D 资产与材质创作者',
      cover: 'assets/profile-default-cover.jpg?v=2',
      specialty: prof.specialty || '写实建筑道具 · 硬表面 3D',
      worksCount: works.filter(function (w) { return w && w.status === 'published'; }).length,
      salesCount: totalSales,
      rating: '5.0'
    };
  }

  function getEarningsSummary() {
    var works = loadMyWorks();
    var ledger = loadLedger();
    var publishedCount = works.filter(function (w) { return w.status === 'published'; }).length;
    var offlineCount = works.filter(function (w) { return w.status === 'offline'; }).length;
    var reviewCount = works.filter(function (w) { return w.status === 'reviewing'; }).length;
    var totalSales = works.reduce(function (s, w) { return s + (Number(w.salesCount) || 0); }, 0);
    var pendingBalance = ledger
      .filter(function (x) { return x.kind === 'sale' && x.settled === false; })
      .reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0);
    var settledIncome = ledger
      .filter(function (x) { return x.kind === 'sale' && x.settled !== false; })
      .reduce(function (s, x) { return s + (Number(x.amount) || 0); }, 0);
    var totalIncome = pendingBalance + settledIncome;
    var totalWithdrawn = ledger.filter(function (x) { return x.kind === 'withdraw'; }).reduce(function (s, x) { return s + Math.abs(Number(x.amount) || 0); }, 0);
    var withdrawable = Math.max(0, Math.round((settledIncome - totalWithdrawn) * 100) / 100);
    return {
      totalWorks: works.length,
      publishedCount: publishedCount,
      offlineCount: offlineCount,
      reviewCount: reviewCount,
      totalSales: totalSales,
      pendingBalance: Math.round(pendingBalance * 100) / 100,
      settledIncome: Math.round(settledIncome * 100) / 100,
      totalIncome: Math.round(totalIncome * 100) / 100,
      withdrawable: withdrawable,
      ledger: ledger
    };
  }

  function maskIdCard(raw) {
    var s = String(raw || '').replace(/\s+/g, '').toUpperCase();
    if (s.length >= 10) return s.slice(0, 3) + '***********' + s.slice(-4);
    if (s.length >= 4) return '***' + s.slice(-4);
    return '310***********1234';
  }

  function loadEnterpriseCert() {
    try {
      var raw = localStorage.getItem(ENTERPRISE_CERT_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return Object.assign({}, DEFAULT_ENTERPRISE_CERT, parsed);
        }
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_ENTERPRISE_CERT);
  }

  function saveEnterpriseCert(next) {
    var merged = Object.assign({}, DEFAULT_ENTERPRISE_CERT, next || {});
    try { localStorage.setItem(ENTERPRISE_CERT_KEY, JSON.stringify(merged)); } catch (_) {}
    if (merged.entityName) {
      try {
        var crRaw = localStorage.getItem('pbrmax.credits.v2');
        var crObj = crRaw ? JSON.parse(crRaw) : {};
        crObj.enterpriseProfile = Object.assign({}, crObj.enterpriseProfile || {}, { company: merged.entityName });
        localStorage.setItem('pbrmax.credits.v2', JSON.stringify(crObj));
      } catch (_) {}
    }
    try { window.dispatchEvent(new CustomEvent('pbrmax:enterprise-changed', { detail: merged })); } catch (_) {}
    return merged;
  }

  var PBRMAX_ENTERPRISE = {
    CERT_KEY: ENTERPRISE_CERT_KEY,
    getCert: loadEnterpriseCert,
    saveCert: saveEnterpriseCert,
    isVerified: function () { return loadEnterpriseCert().status === 'verified'; },
    certify: function (payload) {
      var cur = loadEnterpriseCert();
      var today = new Date().toISOString().slice(0, 10);
      return saveEnterpriseCert(Object.assign({}, cur, payload || {}, {
        status: 'verified',
        certifiedAt: cur.certifiedAt || today
      }));
    },
    resetCert: function () {
      try { localStorage.removeItem(ENTERPRISE_CERT_KEY); } catch (_) {}
      var updated = Object.assign({}, DEFAULT_ENTERPRISE_CERT);
      try { window.dispatchEvent(new CustomEvent('pbrmax:enterprise-changed', { detail: updated })); } catch (_) {}
      return updated;
    }
  };

  var PBRMAX_CREATOR = {
    PROFILE_KEY: CREATOR_PROFILE_KEY,
    WORKS_KEY: MARKET_PUB_KEY,
    LEDGER_KEY: CREATOR_LEDGER_KEY,
    CATEGORIES: ['建筑与场景', '道具与器物', '角色与生物', '自然与环境', '交通与载具', '其他'],
    getProfile: loadCreatorProfile,
    saveProfile: saveCreatorProfile,
    isVerified: function () { return loadCreatorProfile().status === 'verified'; },
    isPayoutKycVerified: function () { return loadCreatorProfile().payoutKycStatus === 'verified'; },
    certify: function (payload) {
      var cur = loadCreatorProfile();
      var today = new Date().toISOString().slice(0, 10);
      var updated = saveCreatorProfile(Object.assign({}, cur, payload || {}, {
        status: 'verified',
        agreedTerms: true,
        revenueShare: 80,
        certifiedAt: cur.certifiedAt || today
      }));
      try { window.dispatchEvent(new CustomEvent('pbrmax:creator-changed', { detail: updated })); } catch (_) {}
      return updated;
    },
    completePayoutKyc: function (payload) {
      var cur = loadCreatorProfile();
      var today = new Date().toISOString().slice(0, 10);
      var p = payload || {};
      var updated = saveCreatorProfile(Object.assign({}, cur, {
        realName: (p.realName || cur.realName || '林蔚').trim(),
        idMask: p.idCard ? maskIdCard(p.idCard) : (cur.idMask || '310***********1234'),
        payoutMethod: p.payoutMethod || cur.payoutMethod || 'bank',
        payoutAccount: (p.payoutAccount || cur.payoutAccount || '').trim(),
        payoutKycStatus: 'verified',
        payoutKycAt: today
      }));
      try { window.dispatchEvent(new CustomEvent('pbrmax:creator-changed', { detail: updated })); } catch (_) {}
      return updated;
    },
    resetPayoutKyc: function () {
      var cur = loadCreatorProfile();
      var updated = saveCreatorProfile(Object.assign({}, cur, {
        payoutKycStatus: 'unverified',
        payoutKycAt: '',
        realName: '',
        idMask: '',
        payoutAccount: ''
      }));
      try { window.dispatchEvent(new CustomEvent('pbrmax:creator-changed', { detail: updated })); } catch (_) {}
      return updated;
    },
    resetCertification: function () {
      try {
        localStorage.removeItem(CREATOR_PROFILE_KEY);
        localStorage.removeItem(MARKET_PUB_KEY);
        localStorage.removeItem(CREATOR_LEDGER_KEY);
      } catch (_) {}
      var updated = Object.assign({}, DEFAULT_CREATOR_PROFILE);
      syncSelfCreatorEntry();
      try { window.dispatchEvent(new CustomEvent('pbrmax:creator-changed', { detail: updated })); } catch (_) {}
      return updated;
    },
    getMyWorks: loadMyWorks,
    saveMyWorks: saveMyWorks,
    publishWork: function (item) {
      var list = loadMyWorks();
      var now = new Date().toISOString().slice(0, 10);
      var prof = loadCreatorProfile();
      var isAi = Boolean(item.isAi || (item.originTier && item.originTier !== 'human'));
      var isMat = item.type === 'Materials';
      var priceP = Math.max(0, parseInt(item.pricePersonal, 10) || 0);
      var priceE = isAi ? priceP : (priceP > 0 ? Math.max(priceP, parseInt(item.priceEnterprise, 10) || priceP * 5) : 0);
      var rec = {
        id: item.id || ('mkt-u-' + Date.now()),
        isMarket: true,
        originTier: isAi ? 'ai_assisted' : 'human',
        originLabel: isAi ? '含 AI' : '不含 AI',
        aiPercent: isAi ? '含 AI（创作者声明含 AI 辅助或生成，支持 AI 训练，不签发授权证书）' : '不含 AI（创作者声明纯原创制作，支持项目商用授权）',
        title: (item.title || '').trim() || (isMat ? '未命名 PBR 材质' : '未命名 3D 资产'),
        en: item.en || '',
        category: item.category || '道具与器物',
        categoryPath: '创作者市场 / ' + (item.category || '道具与器物'),
        type: isMat ? 'Materials' : 'Models',
        typeZh: isMat ? '材质' : '3D 模型',
        stage: isAi ? 'workshop_ai' : 'creator',
        source: isAi ? 'ai_assisted' : 'creator',
        creatorId: 'cr-me',
        creatorName: prof.displayName || '林蔚',
        image: item.image || (isMat ? 'assets/market-materials/mat_01/thumb.png' : 'assets/hero-models/thumb_01.png'),
        glbUrl: isMat ? '' : (item.glbUrl || 'assets/hero-models/hero_01_stone_lantern.glb'),
        materialMaps: isMat ? (item.materialMaps || {
          albedo: 'assets/market-materials/mat_01/albedo.jpg',
          normal: 'assets/market-materials/mat_01/normal.jpg',
          roughness: 'assets/market-materials/mat_01/roughness.jpg',
          ao: 'assets/market-materials/mat_01/ao.jpg',
          disp: 'assets/market-materials/mat_01/disp.jpg'
        }) : null,
        maps: isMat ? ['Albedo', 'Normal', 'Roughness', 'AO', 'Displacement'] : ['Albedo', 'Normal', 'Roughness', 'AO'],
        alpha: true,
        ratio: 1.0,
        resolution: item.resolution || '4K PBR',
        pricePersonal: priceP,
        priceEnterprise: priceE,
        downloads: 0,
        salesCount: 0,
        status: item.status || 'published',
        publishedAt: now,
        topoPassed: true,
        formats: Array.isArray(item.formats) ? item.formats : (isMat ? ['4K PBR Textures (PNG)', 'OpenUSD + MaterialX'] : ['GLB / glTF', 'FBX', 'OpenUSD + MaterialX']),
        gallery: Array.isArray(item.gallery) ? item.gallery : [],
        enable3dPreview: item.enable3dPreview !== false,
        qa: {
          polys: item.polys || (isMat ? '无缝平铺 · 2×2 m' : '24.0k Tris'),
          verts: item.verts || (isMat ? 'PBR 贴图包' : '12.6k Verts'),
          tex: item.resolution || '4K PBR',
          topology: item.topology || (isMat ? 'PBR 材质球' : '规范四边面拓扑'),
          uv: item.uv !== undefined ? item.uv : (isMat ? 'Albedo / Normal / Roughness / AO / Disp' : '无重叠 UV · 4K PBR'),
          pbr: item.pbr !== false,
          manifold: item.manifold !== undefined ? item.manifold : (isMat ? '无缝平铺' : '封闭流形'),
          tileable: item.tileable !== false,
          rigged: Boolean(item.rigged),
          animated: Boolean(item.animated),
          lods: Boolean(item.lods),
          normalFormat: item.normalFormat || 'OpenGL',
          bitDepth: item.bitDepth || '16-bit PNG',
          tools: item.tools || (isAi ? 'PBRMAX 工坊 + Blender' : 'Blender + Substance 3D Painter'),
          dims: item.dims || (isMat ? '2.00 × 2.00 m' : '0.80 × 0.80 × 1.00 m')
        },
        summary: (item.summary || '').trim() || (isMat ? '创作者上传的无缝 4K PBR 材质包。' : '创作者上传的 3D 资产模型。'),
        tags: Array.isArray(item.tags) && item.tags.length ? item.tags : [item.category || '道具与器物', isMat ? '材质' : '3D模型', isAi ? '含 AI' : '不含 AI']
      };
      var existIdx = list.findIndex(function (x) { return x.id === rec.id; });
      if (existIdx >= 0) {
        rec.downloads = list[existIdx].downloads || 0;
        rec.salesCount = list[existIdx].salesCount || 0;
        list[existIdx] = rec;
      } else {
        list.unshift(rec);
      }
      saveMyWorks(list);
      return rec;
    },
    updateWork: function (id, patch) {
      var list = loadMyWorks();
      var found = null;
      list.forEach(function (w) {
        if (w.id === id) {
          Object.assign(w, patch || {});
          found = w;
        }
      });
      if (found) saveMyWorks(list);
      return found;
    },
    deleteWork: function (id) {
      var next = loadMyWorks().filter(function (w) { return w.id !== id; });
      saveMyWorks(next);
      return next;
    },
    recordDemoSale: function (workId) {
      var list = loadMyWorks();
      var w = list.find(function (x) { return x.id === workId; });
      if (!w) return null;
      var unitPts = Math.max(10, Number(w.pricePersonal) || 20);
      var grossYuan = Math.round(unitPts * 100) / 100; // 1 积分 = ¥1
      var netYuan = Math.round(grossYuan * 0.8 * 100) / 100; // 80% 创作者分成
      w.salesCount = (Number(w.salesCount) || 0) + 1;
      w.downloads = (Number(w.downloads) || 0) + 1;
      saveMyWorks(list);
      var ledger = loadLedger();
      var row = {
        id: 'led-' + Date.now(),
        kind: 'sale',
        settled: false,
        time: new Date().toISOString().slice(0, 16).replace('T', ' '),
        title: w.title,
        workId: w.id,
        buyer: '个人非商业授权',
        gross: grossYuan,
        amount: netYuan,
        status: '账期中（T+7）'
      };
      ledger.unshift(row);
      saveLedger(ledger);
      return row;
    },
    settlePendingDemo: function () {
      var ledger = loadLedger();
      var moved = 0;
      ledger.forEach(function (r) {
        if (r.kind === 'sale' && r.settled === false) {
          r.settled = true;
          r.status = '已过账期 · 可提现';
          moved += Number(r.amount) || 0;
        }
      });
      if (moved > 0) saveLedger(ledger);
      return Math.round(moved * 100) / 100;
    },
    requestWithdrawal: function (amount) {
      if (loadCreatorProfile().payoutKycStatus !== 'verified') {
        return { error: 'KYC_REQUIRED' };
      }
      var sum = getEarningsSummary();
      var amt = Math.min(sum.withdrawable, Math.round((Number(amount) || 0) * 100) / 100);
      if (amt <= 0) return null;
      var prof = loadCreatorProfile();
      var ledger = loadLedger();
      var row = {
        id: 'wd-' + Date.now(),
        kind: 'withdraw',
        time: new Date().toISOString().slice(0, 16).replace('T', ' '),
        title: '提现至 ' + (prof.payoutMethod === 'bank' ? '银行卡' : '支付宝') + (prof.payoutAccount ? (' (' + prof.payoutAccount + ')') : ''),
        workId: '',
        buyer: '实名结算打款',
        gross: amt,
        amount: -amt,
        status: '打款中（1–3 工作日）'
      };
      ledger.unshift(row);
      saveLedger(ledger);
      return row;
    },
    getEarningsSummary: getEarningsSummary
  };

  syncSelfCreatorEntry();
  window.PBRMAX_CREATOR = PBRMAX_CREATOR;
  window.PBRMAX_ENTERPRISE = PBRMAX_ENTERPRISE;
  window.PBRMAX_MARKET_CREATORS = CREATORS;
  window.PBRMAX_MARKET_ASSETS = ASSETS;
  window.PBRMAX_MARKET_CATALOG = ASSETS;
})();
