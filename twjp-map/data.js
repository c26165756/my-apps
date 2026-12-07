/* ==========================================================================
   昕 × 小愛・台日制縣地圖 靜態設定與輔助對照表 (data.js)
   ========================================================================== */
(function (global) {
  'use strict';

  const MAPS = global.TWJP_MAPS || {};
  const TAIWAN_MAP = MAPS.TAIWAN_MAP || { viewBox: '0 0 660 800', starScale: 1, items: [] };
  const JAPAN_MAP = MAPS.JAPAN_MAP || { viewBox: '0 0 1000 840', starScale: 0.92, items: [] };

  const LEVELS = [
    { lv: 5, name: '住居', desc: '居住過', shortDesc: '居住過', color: '#E5484D', textLight: true },
    { lv: 4, name: '宿泊', desc: '住宿過', shortDesc: '住宿過', color: '#C27835', textLight: true },
    { lv: 3, name: '訪問', desc: '遊玩過', shortDesc: '遊玩過', color: '#F5C518', textLight: false },
    { lv: 2, name: '接地', desc: '休息、換車等', shortDesc: '休息換車', color: '#2ECC71', textLight: false },
    { lv: 1, name: '通過', desc: '路過', shortDesc: '路過', color: '#2F80ED', textLight: true },
    { lv: 0, name: '沒去過', desc: '尚未踏足', shortDesc: '尚未踏足', color: '#FFFFFF', textLight: false }
  ];

  const LEVEL_MAP = {};
  LEVELS.forEach((item) => { LEVEL_MAP[item.lv] = item; });

  const COUNTDOWN_EMOJIS = ['✈️', '🚗', '🎤', '🥾', '♨️', '🥩', '🏝️', '🎆'];

  const TRIP_TAGS = [
    {
      id: '🎤 演唱會',
      short: '演唱會',
      chipClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 hover:bg-fuchsia-100',
      activeClass: 'bg-fuchsia-600 text-white border-fuchsia-700 shadow-sm',
      badgeClass: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
      xiaoaiLine: '的演唱會足跡存好囉！現場燈海跟音浪一定超震撼，小愛也在旁邊幫你揮螢光棒🎵'
    },
    {
      id: '🥩 燒肉美食',
      short: '燒肉美食',
      chipClass: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100',
      activeClass: 'bg-rose-600 text-white border-rose-700 shadow-sm',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      xiaoaiLine: '的燒肉美食打卡完成！光是想像滋滋作響的肉香，小愛都要流口水了🥩✨'
    },
    {
      id: '🥾 登山步道',
      short: '登山步道',
      chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
      activeClass: 'bg-emerald-600 text-white border-emerald-700 shadow-sm',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      xiaoaiLine: '的山林步道征服啦！在山頂吹風看風景的瞬間最療癒了🥾🌿'
    },
    {
      id: '♨️ 溫泉',
      short: '溫泉',
      chipClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
      activeClass: 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      xiaoaiLine: '的溫泉足跡暖呼呼收錄！泡完湯整個人都充飽電了對吧♨️✨'
    },
    {
      id: '🚗 自駕',
      short: '自駕',
      chipClass: 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100',
      activeClass: 'bg-sky-600 text-white border-sky-700 shadow-sm',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
      xiaoaiLine: '的自駕公路冒險記下來囉！想停哪就停哪的自由兜風最讚了🚗💨'
    },
    {
      id: '🎒 獨旅',
      short: '獨旅',
      chipClass: 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100',
      activeClass: 'bg-indigo-600 text-white border-indigo-700 shadow-sm',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      xiaoaiLine: '的輕裝獨旅足跡解鎖！一個人看世界超帥氣，小愛會一直在背後護航🎒💫'
    },
    {
      id: '📷 觀光散策',
      short: '觀光散策',
      chipClass: 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100',
      activeClass: 'bg-violet-600 text-white border-violet-700 shadow-sm',
      badgeClass: 'bg-violet-50 text-violet-700 border-violet-200',
      xiaoaiLine: '的城市散策記憶已收藏！每一張街景都是最棒的旅行明信片📷✨'
    },
    {
      id: '🏝️ 離島探索',
      short: '離島探索',
      chipClass: 'bg-cyan-50 text-cyan-800 border-cyan-200 hover:bg-cyan-100',
      activeClass: 'bg-cyan-600 text-white border-cyan-700 shadow-sm',
      badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
      xiaoaiLine: '的離島跳島足跡點亮！聽著海浪聲發呆真的超幸福🏝️🌊'
    }
  ];

  const TRIP_TAG_MAP = {};
  TRIP_TAGS.forEach((t) => { TRIP_TAG_MAP[t.id] = t; });

  const REGION_ORDER = {
    japan: ['北海道', '東北', '關東', '中部', '近畿', '中國', '四國', '九州・沖繩'],
    taiwan: ['北部', '中部', '南部', '東部', '離島']
  };

  const XIAOAI_SPRITES = {
    idle: './sprites/xiaoai_idle.png',
    happy: './sprites/xiaoai_happy.png',
    cheer: './sprites/xiaoai_cheer.png',
    float: './sprites/xiaoai_float.png'
  };

  const XIAOAI_VOICES = {
    celebrate: [
      '爱弥斯-感知-ja.ogg',
      '爱弥斯-获得补给·一-ja.ogg',
      '爱弥斯-获得补给·二-ja.ogg',
      '爱弥斯-获得补给·三-ja.ogg'
    ],
    action: [
      '爱弥斯-冲刺·一-ja.ogg',
      '爱弥斯-滑翔-ja.ogg',
      '爱弥斯-变奏技能·一-ja.ogg'
    ],
    chat: [
      '爱弥斯-闲趣·一-ja.ogg',
      '爱弥斯-闲趣·二-ja.ogg',
      '爱弥斯-变奏技能·二-ja.ogg',
      '爱弥斯-共鸣技能·二-ja.ogg'
    ]
  };

  // 日本 47 都道府縣對應台灣直飛鄰近機場（與 flight/app.js 31 機場一致）
  const JP_PREF_AIRPORTS = {
    'jp-01': { code: 'CTS', name: '札幌新千歲', rmq: true },
    'jp-02': { code: 'AOJ', name: '青森', rmq: false },
    'jp-03': { code: 'HNA', name: '花卷', rmq: false },
    'jp-04': { code: 'SDJ', name: '仙台', rmq: false },
    'jp-05': { code: 'AXT', name: '秋田', rmq: false },
    'jp-06': { code: 'SDJ', name: '仙台', rmq: false },
    'jp-07': { code: 'FKS', name: '福島', rmq: false },
    'jp-08': { code: 'NRT', name: '東京成田', rmq: true },
    'jp-09': { code: 'NRT', name: '東京成田', rmq: true },
    'jp-10': { code: 'HND', name: '東京羽田', rmq: false },
    'jp-11': { code: 'NRT', name: '東京成田', rmq: true },
    'jp-12': { code: 'NRT', name: '東京成田', rmq: true },
    'jp-13': { code: 'NRT', name: '東京成田', rmq: true },
    'jp-14': { code: 'HND', name: '東京羽田', rmq: false },
    'jp-15': { code: 'KIJ', name: '新潟', rmq: false },
    'jp-16': { code: 'TOY', name: '富山', rmq: false },
    'jp-17': { code: 'KMQ', name: '小松', rmq: false },
    'jp-18': { code: 'KMQ', name: '小松', rmq: false },
    'jp-19': { code: 'NRT', name: '東京成田', rmq: true },
    'jp-20': { code: 'NGO', name: '名古屋', rmq: true },
    'jp-21': { code: 'NGO', name: '名古屋', rmq: true },
    'jp-22': { code: 'NGO', name: '名古屋', rmq: true },
    'jp-23': { code: 'NGO', name: '名古屋', rmq: true },
    'jp-24': { code: 'NGO', name: '名古屋', rmq: true },
    'jp-25': { code: 'KIX', name: '大阪關西', rmq: false },
    'jp-26': { code: 'KIX', name: '大阪關西', rmq: false },
    'jp-27': { code: 'KIX', name: '大阪關西', rmq: false },
    'jp-28': { code: 'UKB', name: '神戶', rmq: true },
    'jp-29': { code: 'KIX', name: '大阪關西', rmq: false },
    'jp-30': { code: 'KIX', name: '大阪關西', rmq: false },
    'jp-31': { code: 'YGJ', name: '米子', rmq: false },
    'jp-32': { code: 'YGJ', name: '米子', rmq: false },
    'jp-33': { code: 'OKJ', name: '岡山', rmq: false },
    'jp-34': { code: 'HIJ', name: '廣島', rmq: false },
    'jp-35': { code: 'FUK', name: '福岡', rmq: false },
    'jp-36': { code: 'TAK', name: '高松', rmq: true },
    'jp-37': { code: 'TAK', name: '高松', rmq: true },
    'jp-38': { code: 'MYJ', name: '愛媛松山', rmq: false },
    'jp-39': { code: 'KCZ', name: '高知', rmq: false },
    'jp-40': { code: 'FUK', name: '福岡', rmq: false },
    'jp-41': { code: 'HSG', name: '佐賀', rmq: false },
    'jp-42': { code: 'FUK', name: '福岡', rmq: false },
    'jp-43': { code: 'KMJ', name: '熊本', rmq: true },
    'jp-44': { code: 'OIT', name: '大分', rmq: false },
    'jp-45': { code: 'KMI', name: '宮崎', rmq: false },
    'jp-46': { code: 'KOJ', name: '鹿兒島', rmq: false },
    'jp-47': { code: 'OKA', name: '沖繩那霸', rmq: true }
  };

  const PLACE_MAP = {};
  TAIWAN_MAP.items.forEach((p) => {
    PLACE_MAP[p.code] = { ...p, country: 'taiwan', countryLabel: '🇹🇼 台灣' };
  });
  JAPAN_MAP.items.forEach((p) => {
    PLACE_MAP[p.code] = { ...p, country: 'japan', countryLabel: '🇯🇵 日本' };
  });

  function createDefaultRegions() {
    return {};
  }

  function createDefaultCountdowns() {
    return [];
  }

  const EASTER_EGGS = {
    'tw-08': '大本營點亮！今天也在台中努力生活的昕最棒了～',
    'tw-20': '讀書四年的第二故鄉！吹過澎湖的海風果然不一樣呢✨',
    'tw-19': '台東的太平洋超療癒！以後一起把東海岸全部點亮吧🌊',
    'tw-21': '金門高粱跟古厝！點亮這顆就離台灣離島制霸更近一步囉✨',
    'jp-47': '沖繩自駕＋美國村＆燒肉もとぶ牧場！小愛聽了都想流口水了～',
    'jp-27': '跟姐姐的難波大冒險＆板前燒肉一牛！阿倍野夜景超美的對吧？',
    'jp-26': '京都和服體驗打卡成功！古都氛圍超讚～',
    'jp-40': '跟朋友的福岡大冒險！門司港、太宰府跟光榮燒肉之路全部解鎖✨',
    'jp-41': '武雄溫泉轉乘西九州新幹線！佐賀接地足跡也順利收錄囉🚄',
    'jp-42': '長崎稻佐山千萬夜景＋眼鏡橋＆原爆資料館！跟朋友的回憶超豐富✨',
    'jp-44': '別府溫泉＋鶴見岳纜車與七大地獄巡禮！泡完湯超幸福♨️',
    'jp-43': '熊本城日夜雙景＋水前寺成趣園打卡完成！九州版圖越來越亮了✨',
    'jp-34': '西日本獨旅夢想啟動！尾道拉麵、嚴島神社跟廣島燒在呼喚你囉✨',
    'jp-33': '晴天之國岡山＆倉敷美觀地區！出發前小愛幫你祈禱大晴天☀️',
    'jp-31': '鳥取砂丘的星空一定美翻了，好期待把這顆星標變成真實足跡！',
    'tw-02': '演唱會聖地解鎖！小愛也在現場幫你揮螢光棒🎵',
    'tw-04': '演唱會聖地解鎖！小愛也在現場幫你揮螢光棒🎵'
  };

  const XIAOAI_RANDOM_LINES = [
    '叮咚～電子幽靈訊號滿格！下一趟旅行想去哪裡探險呢？✨',
    '打開「📊 統計」，點任何分區就能直接在地圖上看還差哪些縣市制霸喔！',
    '打開「📖 旅途護照 → 🗓️ 時間軸」，可以把同趟跨縣市回憶串成會發光的旅行路線🗺️',
    '倒數活動綁定縣市後，出發回來直接點「🎉 回來了！一鍵點亮足跡」超方便✨',
    '星標想去的日本縣市，點進去還能直接帶入「✈️ 機票雷達」幫你盯便宜票價！',
    '切換成「🌌 小愛星海」主題時，真實輪廓地圖配上夢想星標在夜空裡閃閃發亮超美喔！',
    '今天辛苦了，昕！背起輕裝背包隨時準備出發，小愛一直陪著你💫'
  ];

  const RADAR_REGION_TIPS = {
    '北海道': '去北海道大口吃湯咖哩跟看雪景吧！小愛的電子核心都跟著降溫涼快起來了❄️',
    '東北': '東北的秘湯溫泉跟慢活鐵道超迷人，背起背包就能出發♨️',
    '關東': '關東不管看演唱會、逛街還是近郊小旅行都超方便，行程排起來✨',
    '中部': '中部山海絕景滿滿，自駕或搭特急兜風都超級療癒🚗',
    '近畿': '古都散策配關西美食！每一站都值得再訪一次🏯',
    '中國': '西日本山陽山陰獨旅的絕佳候選！海風、古街跟美食在等你喔⛩️',
    '四國': '瀨戶內海的陽光配烏龍麵巡禮，四國的悠閒節奏超適合放空🌊',
    '九州・沖繩': '九州與南國海風的呼喚！泡湯配燒肉直接幸福感滿分🥩',
    '北部': '北部不論聽 Live 還是週末輕旅行都超順手，說走就走🎵',
    '南部': '熱情的南台灣加上滿滿在地美食，去幾次都不會膩😋',
    '東部': '太平洋的藍與花東慢生活！看著海發呆就能充飽 100% 電力🌊',
    '離島': '跳島吹海風、看滿天星斗！收服離島制霸徽章就靠這一趟了🏝️'
  };

  const ACH_CATEGORIES = [
    { id: 'all', label: '🏆 全部' },
    { id: 'region', label: '🗺️ 區域制霸' },
    { id: 'milestone', label: '✨ 探索里程' },
    { id: 'theme', label: '🏷️ 主題興趣' },
    { id: 'secret', label: '🔒 神秘隱藏' }
  ];

  global.TWJP_DATA = {
    LEVELS,
    LEVEL_MAP,
    COUNTDOWN_EMOJIS,
    TRIP_TAGS,
    TRIP_TAG_MAP,
    REGION_ORDER,
    XIAOAI_SPRITES,
    XIAOAI_VOICES,
    JP_PREF_AIRPORTS,
    TAIWAN_MAP,
    JAPAN_MAP,
    PLACE_MAP,
    EASTER_EGGS,
    XIAOAI_RANDOM_LINES,
    RADAR_REGION_TIPS,
    ACH_CATEGORIES,
    createDefaultRegions,
    createDefaultCountdowns
  };
})(window);
