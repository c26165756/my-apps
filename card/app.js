(function () {
  'use strict';

  const HTTPS = 'https:' + '/' + '/';
  const GAS_URL = window.CARD_GAS_URL || 'https://script.google.com/macros/s/AKfycbw6DYAh1HISq1WWhMVxX6pYoxYujH7F5vIYd6n4gMSrKMbNJ4vYsFQlYPdAN5kOdISh3w/exec';

  const STORAGE_KEY_SECRET = 'card_app_secret_key';
  const STORAGE_KEY_FULL = 'card_picker_manual_full_v3';
  const STORAGE_KEY_CACHE = 'card_picker_sheet_cache_v4';
  const STORAGE_KEY_JPY_CASH = 'card_picker_jpy_cash_v3';
  const STORAGE_KEY_RECENT = 'card_picker_recent_v4';
  const STORAGE_KEY_TX_MEM = 'card_tx_memory_v1';

  const DEFAULT_DATA = {
    version: '',
    syncedAt: '',
    sheetUpdatedAt: '2026/11/27',
    jpyRate: 4.8683,
    jpyCash: 41976,
    hasApiKey: true,
    cards: [
      { bank: '永豐銀行', name: '永豐SPORT卡', channels: '實體行動支付感應 (Apple Pay、Samsung Pay、Google Pay)', rateText: '5% (超過5,000元後4.5%)', cap: 10000, spent: 1451, remaining: 8549, quotaStatus: '額度內正常使用', billingCycle: '每月5~6日扣繳 (日曆月結算)', expiry: '2026/12/31', notes: '10,000元額度全數保留給日常實體行動支付無腦感應，需維持運動數據達標', cardState: '使用中', rateNum: 5, keywords: '實體感應, Apple Pay, Google Pay, Samsung Pay, 屈臣氏, 寶雅, 全聯, 餐廳, 飲料, 加油, 超市, 一般實體', fallbackRole: '實體感應保底', gamingRole: '非課金主力' },
      { bank: '永豐銀行', name: '永豐現金回饋JCB卡', channels: '網購 (PChome、蝦皮購物)、全支付、日本實體', rateText: '網購最高5%、日本實體最高5%', cap: 10000, spent: 0, remaining: 10000, quotaStatus: '未動用', billingCycle: '每月5~6日扣繳 (帳單週期)', expiry: '2026/12/31', notes: '網購加碼上限300元(可刷7,500元)，日本實體上限10,000元', cardState: '使用中', rateNum: 5, keywords: 'PChome, 蝦皮, momo, 酷澎, 網購, 全支付, 日本實體, 電商', fallbackRole: '網購保底', gamingRole: '一般網購備用' },
      { bank: '永豐銀行', name: '永豐現金回饋Green卡', channels: '固定扣繳 World Gym 健身房 888元、電競遊戲 (Google Play、Nintendo、PlayStation、Steam 備用)、保費代扣繳 1% 無上限', rateText: '綠色通路 5%、保費 1% 無上限', cap: 7500, spent: 958, remaining: 6542, quotaStatus: '額度內正常使用', billingCycle: '每月5~6日扣繳 (帳單週期)', expiry: '2026/12/31', notes: '扣除 World Gym 888元後，剩餘約 6,612 元供電競與綠色通路使用', cardState: '使用中', rateNum: 5, keywords: 'World Gym@5, 健身房@5, Google Play@5, Google Play課金@5, 課金@5, 手遊課金@5, Nintendo@5, 任天堂@5, PlayStation@5, PS@5, Steam@5, 電競@5, 遊戲@5, 捷運@5, 台中捷運@5, 台北捷運@5, 高雄捷運@5, 桃園捷運@5, 台鐵@5, 誠品@5, iRent@5, WeMo@5, GoShare@5, 綠色通路@5, 保費@1', fallbackRole: '無', gamingRole: 'Google Play / 電競遊戲備用 (5%)' },
      { bank: '永豐銀行', name: '永豐日圓幣倍卡', channels: '日本實體消費、日圓線上消費、海外旅遊特選', rateText: '國外 2%~6% (新申辦行動支付享最高 8%)', cap: 20000, spent: 17717, remaining: 2283, quotaStatus: '額度內正常使用', billingCycle: '每月5~6日外幣帳戶扣繳 (帳單週期)', expiry: '2026/12/31', notes: '雙幣卡直接扣繳日圓帳戶，出國日本大額主力', cardState: '使用中', rateNum: 6, keywords: '日本實體@6, 日本網購@6, 日本VPN課金@6, 日區課金@6, 日圓課金@6, 日圓線上@6, 手遊課金@6, 課金@6, 遊戲儲值@6, DMM@6, 雙幣@6, 海外旅遊@6, 機票@6, 飯店@6, Agoda@6, Booking@6, Klook@6, KKday@6, 保費@1.2, 產險@1.2, 國泰產險@1.2, 機車險@1.2, 旅平險@1.2, 東橫INN@6', fallbackRole: '日本大額保底', gamingRole: '日本VPN日圓線上課金主力 (雙幣扣日圓)' },
      { bank: '玉山銀行', name: '玉山Unicard', channels: 'LINE Pay、街口支付、百大特店、海外消費', rateText: '3%~5% (UP選最高 4.5%~5%)', cap: 142857, spent: 1440, remaining: 141417, quotaStatus: '額度內正常使用', billingCycle: '每月24日前後扣款 (日曆月結算)', expiry: '2026/12/31', notes: '當月一般消費過 14,900 元切換「UP選」效益最高', cardState: '使用中', rateNum: 4.5, keywords: 'LINE Pay, 街口支付, 百大特店, 餐廳, 百貨, 新光三越, SOGO, 遠百, 全聯, 家樂福, 屈臣氏, 寶雅, 康是美, 麥當勞, Uber, 蝦皮, momo, PChome, 酷澎, 海外消費, 日本VPN課金, 日區課金, 日圓課金, 大額課金, 高鐵, 台灣高鐵, 咖米, Kamee', fallbackRole: '行動掃碼與大額保底', gamingRole: '日本VPN大額課金保底 (海外4.5%~5%)' },
      { bank: '玉山銀行', name: '玉山U Bear卡', channels: 'AI工具訂閱 (ChatGPT、Gemini)、Steam、Nintendo、指定影音串流、一般網購', rateText: '網購最高3%、指定影音串流與AI工具訂閱10%', cap: 7500, spent: 1702, remaining: 5798, quotaStatus: '額度內正常使用', billingCycle: '每月24日前後扣款 (當期帳單折抵)', expiry: '2027/02/28', notes: '串流/AI訂閱10%上限100元(可刷1,000元)，網購2%加碼上限150元(可刷7,500元)，2026/9/1~2027/2/28', cardState: '使用中', rateNum: 10, keywords: 'ChatGPT@10, ChatGPT Plus@10, Gemini@10, Claude@10, AI訂閱@10, Netflix@10, Disney+@10, YouTube@10, Spotify@10, Steam@10, Nintendo@10, 任天堂@10, OpenAI@3, GPT API@3, 課金@3, 遊戲儲值@3, 日本VPN課金@3, 日區課金@3, 網購@3, 蝦皮@3, momo@3, PChome@3, 露天@3, 露天市集@3, 遠大售票@3, 售票@3, 中租租車@3, PayPal@3, Patreon@3', fallbackRole: '網購與訂閱保底', gamingRole: '線上遊戲 / 日區網購課金備用 (網購3%)' },
      { bank: '玉山銀行', name: '玉山熊本熊雙幣卡', channels: '日本指定特店 (交通Suica/PASMO儲值、指定藥妝、熱門景點)、日本消費', rateText: '日本指定特店最高8.5% (需收1.5%國外交易手續費，淨賺7%)', cap: 8333, spent: 5495, remaining: 2838, quotaStatus: '額度內正常使用', billingCycle: '每月24日前後日圓帳戶扣繳', expiry: '2026/12/31', notes: '日本旅遊專用雙幣神卡，日圓帳戶扣款', cardState: '使用中', rateNum: 8.5, keywords: '日本, Suica, PASMO, ICOCA, 交通卡, 松本清, 大國藥妝, 唐吉訶德, Bic Camera, Yodobashi, 藥妝, 日本景點, 日本實體', fallbackRole: '無', gamingRole: '非線上課金主力 (限日本指定特店)' },
      { bank: '中國信託', name: '中信uniopen卡', channels: '統一集團指定通路 (7-ELEVEN、康是美、統一時代、星巴克等)、日韓海外', rateText: '統一集團最高11%、日韓實體最高11%', cap: 3570, spent: 8960, remaining: 0, quotaStatus: '已達上限', billingCycle: '每月23日扣繳 (日曆月結算)', expiry: '2026/12/31', notes: '統一超商與集團實體消費專用，日韓海外加碼上限6,250元', cardState: '使用中', rateNum: 11, keywords: '7-11, 7-ELEVEN, 康是美, 星巴克, 統一時代, 夢時代, 家樂福, 博客來, 聖娜, 酷聖石, 21世紀, 統一集團, 日韓實體', fallbackRole: '無', gamingRole: '非課金主力' },
      { bank: '星展銀行', name: '星展傳說對決聯名卡', channels: 'Google Play、MyCard、任天堂、Steam、巴哈姆特、外送、速食、蝦皮、Spotify', rateText: '指定通路10%、海外指定最高5%', cap: 5555, spent: 1607, remaining: 3948, quotaStatus: '額度內正常使用', billingCycle: '每月24日前後繳款 (日曆月結算)', expiry: '2026/12/31', notes: '手遊課金、外送速食與音樂串流首選，扣除Spotify後剩餘5,387元', cardState: '使用中', rateNum: 10, keywords: 'Google Play@10, Google Play課金@10, 課金@10, 手遊課金@10, 遊戲儲值@10, MyCard@10, 任天堂@10, Nintendo@10, Steam@10, 巴哈姆特@10, Uber Eats@10, foodpanda@10, 外送@10, 麥當勞@10, 肯德基@10, 摩斯@10, 速食@10, 蝦皮@10, Spotify@10, 日本VPN課金@5', fallbackRole: '無', gamingRole: 'Google Play / 手遊課金首選 (10%)' },
      { bank: '星展銀行', name: '星展eco永續卡', channels: '電車電池資費 (Gogoro)、威秀影城、日韓美歐海外實體', rateText: '電車資費10%、日韓泰美歐實體5%', cap: 3333, spent: 1998, remaining: 1335, quotaStatus: '額度內正常使用', billingCycle: '每月24日前後繳款 (帳單週期)', expiry: '2026/12/31', notes: 'Gogoro電池資費專用，海外加碼上限15,000元', cardState: '使用中', rateNum: 10, keywords: 'Gogoro@10, 電車@10, 電池資費@10, 威秀影城@5, 電影@5, 日本實體@5, 韓國@5, 泰國@5, 美國@5, 歐洲@5, 海外實體@5', fallbackRole: '無', gamingRole: '非課金主力' },
      { bank: '聯邦銀行', name: '聯邦綠卡', channels: '遠傳電信費代扣、綠能消費', rateText: '電信費1%、綠色消費最高6%', cap: 5000, spent: 1433, remaining: 3567, quotaStatus: '額度內正常使用', billingCycle: '每月24日繳款', expiry: '2026/12/31', notes: '目前僅代扣遠傳電信 1% (約14元回饋)，評估停用中', cardState: '評估剪卡', rateNum: 6, keywords: '遠傳@1, 電信費@1, 手機費@1, 綠能@6, 綠色消費@6, 高鐵@6, 台鐵@6, 共享運具@6', fallbackRole: '無', gamingRole: '非課金主力' }
    ],
    japanCards: [
      { rank: 1, name: '中信uniopen卡', rateText: '日韓實體 11%', capTwd: 6250, capJpy: 30427, netText: '扣1.5%手續費後淨賺約9.5%', desc: '日韓所有實體刷卡皆優先刷滿（不限藥妝/超商/餐廳/百貨，先刷到上限再換卡）', netRate: 9.5, scenes: '日本實體全通路, 超商, 7-11, Lawson, FamilyMart, 藥妝, 松本清, 大國藥妝, 杉藥局, 唐吉訶德, 餐廳, 拉麵, 燒肉, 百貨, 服飾, 電器, 統一相關', cardState: '使用中' },
      { rank: 2, name: '玉山熊本熊雙幣卡', rateText: '日本指定特店 8.5%', capTwd: 8333, capJpy: 40567, netText: '需收1.5%手續費，實質淨賺7.0%', desc: '指定日本商店最高8.5%（需登錄）｜藥妝：松本清/大國藥妝/唐吉訶德｜家電：BicCamera/Yodobashi｜服飾：UNIQLO/GU/無印良品/Montbell/MITSUI/LaLaport｜交通：Suica/PASMO/ICOCA/JR/日航｜美食：一蘭/敘敘苑/牛角/鳥貴族/松屋/SUKIYA/壽司郎/藏壽司｜樂園：迪士尼/環球影城/哈利波特/吉伊卡哇', netRate: 7.0, scenes: '藥妝, 松本清, 大國藥妝, 唐吉訶德, Donki, BicCamera, Yodobashi, 電器, 家電, UNIQLO, GU, 無印良品, MUJI, Montbell, Alpen, MITSUI, LaLaport, 服飾, 購物, Suica, 西瓜卡, PASMO, ICOCA, 交通卡, JR, 日本航空, 租車, TOYOTA, Times, OTS, ORIX, 樂天旅遊, 東橫INN, 星野集團, Prince Hotel, 飯店, 敘敘苑, 牛角, 勝烈亭, 力丸燒肉, 六歌仙, 一蘭拉麵, 鳥貴族, 松屋, SUKIYA, 壽司郎, 藏壽司, 人形町今半, Shake Shack, DOUTOR, Fuglen, 美食, 餐廳, 東京迪士尼, 迪士尼, 環球影城, USJ, 哈利波特影城, 豪斯登堡, 樂高樂園, 吉伊卡哇樂園, 樂園, PayPay', cardState: '使用中' },
      { rank: 3, name: '永豐日圓幣倍卡', rateText: '日本實體與行動支付 6%~8%', capTwd: 20000, capJpy: 97366, netText: '扣1.5%手續費後淨賺4.5%~6.5%', desc: '雙幣卡直接扣日圓帳戶，日本一般實體、行動支付(Apple/Google Pay)、大額購物與飯店訂房主力', netRate: 6.5, scenes: '日本實體全通路, 行動支付, Apple Pay, Google Pay, 超商, 藥妝, 杉藥局, OS Drug, 百貨, 大額消費, 飯店, 餐廳, 日本網購, 免稅店', cardState: '使用中' },
      { rank: 4, name: '星展傳說對決卡', rateText: '指定海外 5%', capTwd: 12500, capJpy: 60854, netText: '扣1.5%手續費後淨賺3.5%', desc: '海外實體備用（前 3 張額度刷滿或不在指定名單時接手）', netRate: 3.5, scenes: '日本實體備用, 超商, 餐廳, 藥妝, 杉藥局, 一般實體, 海外備用', cardState: '使用中' },
      { rank: 5, name: '永豐JCB現金回饋卡', rateText: '日本實體 5%', capTwd: 10000, capJpy: 48683, netText: '扣1.5%手續費後淨賺3.5%', desc: '日本實體消費備用（JCB 通路適用，前幾張刷滿後接手）', netRate: 3.5, scenes: '日本實體備用, 超商, 餐廳, 藥妝, 百貨, 一般實體', cardState: '使用中' },
      { rank: 6, name: '星展eco永續卡', rateText: '日韓美歐 5%', capTwd: 15000, capJpy: 73024, netText: '扣1.5%手續費後淨賺3.5%', desc: '日韓泰美歐海外實體備用（無指定店家限制）', netRate: 3.5, scenes: '日本實體備用, 日韓美歐實體, 超商, 餐廳, 藥妝, 一般實體', cardState: '使用中' },
      { rank: 7, name: '玉山Unicard (UP選)', rateText: '海外實體與線上 4.5%', capTwd: 142857, capJpy: 695469, netText: '扣1.5%手續費後淨賺3.0%', desc: '超大額保底無腦刷（上限逾 69 萬日圓，買精品、大額百貨、飯店訂房或日本網購首選保底）', netRate: 3.0, scenes: '超大額保底, 精品, 百貨, 一般實體, 日本網購, 飯店訂房, 機票, 免稅店, 藥妝, 電器', cardState: '使用中' }
    ],
    subscriptions: [
      { item: 'Gemini 訂閱 (Google AI Pro)', amountText: '3,250 元 / 年 (黑五5折，至2027/11)', monthlyEst: 0, card: '星展 傳說對決聯名卡', rateText: '10%', benefit: 'Google Play 10% 加碼 (約回饋 325 點)', note: '已於 2026/11/21 改為年繳，明年 11 月續訂前重新評估', isInstallment: false, isAnnual: true },
      { item: 'PayPal 訂閱 (Patreon)', amountText: '5.25 USD (約 170 元)', monthlyEst: 170, card: '玉山 U Bear 卡', rateText: '3%', benefit: '網路消費 (扣 1.5% 手續費後淨賺 1.5%)', note: '網購 3% 額度尚餘 9,830 元可供其他電商採買', isInstallment: false, isAnnual: false },
      { item: 'Spotify 音樂串流', amountText: '168 元 / 月', monthlyEst: 168, card: '星展 傳說對決聯名卡', rateText: '10%', benefit: '生活玩家特店加碼 (每月回饋約 17 元)', note: '傳說卡尚餘 5,387 元供手遊課金、外送、Steam', isInstallment: false, isAnnual: false },
      { item: 'Gogoro 電池資費', amountText: '529 ~ 750 元 / 月', monthlyEst: 640, card: '星展 eco 永續卡', rateText: '10%', benefit: '指定電動機車資費加碼 (每月回饋約 53 ~ 75 元)', note: '完全落在 3,333 元加碼上限內', isInstallment: false, isAnnual: false },
      { item: 'World Gym 健身房會費', amountText: '888 元 / 月', monthlyEst: 888, card: '永豐 現金回饋 Green 卡', rateText: '5%', benefit: 'Green 健身通路加碼 (每月回饋 44.4 元)', note: 'Green 卡尚餘 6,612 元供電競/課金/Nintendo/Steam', isInstallment: false, isAnnual: false },
      { item: '遠傳電信費', amountText: '約 1,385~1,465 元 / 月', monthlyEst: 1425, card: '聯邦 綠卡 (評估中)', rateText: '1%', benefit: '生活代扣繳 (每月回饋約 14 元)', note: '評估整併停用，減少管理一家銀行帳務', isInstallment: false, isAnnual: false },
      { item: '手機分期款 (至 2027/03)', amountText: '3,848 元 / 月', monthlyEst: 3848, card: '星展 eco 永續卡', rateText: '分期不享回饋', benefit: '固定分期債務支出 (繳至 2027 年 3 月止)', note: '每期星展帳單固定基本盤；不影響 Gogoro 電車 10% 加碼額度 (每月 24 日前需備妥至少約 4,377~4,598 元扣款)', isInstallment: true, isAnnual: false },
      { item: 'ChatGPT Plus 訂閱', amountText: '20 USD / 月 (約 650 元)', monthlyEst: 650, card: '玉山 U Bear 卡', rateText: '10%', benefit: '指定數位訂閱 (扣1.5%手續費後淨賺8.5%，每月回饋約65元)', note: 'Gemini改年繳後，U Bear 每月1,000元(10%上限100元)訂閱額度剛好留給ChatGPT Plus', isInstallment: false, isAnnual: false }
    ],
    bankSchedules: [
      { bank: '永豐銀行', schedule: '每月 5~6日', dueDay: 5 },
      { bank: '中國信託', schedule: '每月 23日', dueDay: 23 },
      { bank: '聯邦銀行', schedule: '每月 24日', dueDay: 24 },
      { bank: '星展銀行', schedule: '每月 24日前後', dueDay: 24 },
      { bank: '玉山銀行', schedule: '每月 24日前後', dueDay: 24 }
    ],
    otherCards: [
      { bank: '永豐銀行', name: '永豐DAWAY卡' },
      { bank: '中國信託', name: '中信ALL ME卡' },
      { bank: '中國信託', name: '中信英雄聯盟卡' }
    ]
  };

  const QUICK_SCENARIOS = [
    { label: '實體感應支付', query: '實體感應' },
    { label: '7-11 / 星巴克', query: '7-11' },
    { label: 'LINE Pay / 街口', query: 'LINE Pay' },
    { label: '網購 / 蝦皮', query: '蝦皮' },
    { label: 'Google Play 課金', query: 'Google Play課金' },
    { label: '日本 VPN 課金', query: '日本VPN課金' },
    { label: '外送 / 速食', query: '外送' },
    { label: 'AI / 影音訂閱', query: 'AI訂閱' }
  ];

  const JAPAN_SCENES = [
    { id: 'all', label: '全部排序', match: '' },
    { id: 'drugstore', label: '藥妝（松本清/大國/唐吉）', match: '藥妝|松本清|大國藥妝|唐吉訶德|Donki' },
    { id: 'shop', label: '電器 / 服飾（Bic/UQ/GU）', match: 'BicCamera|Yodobashi|電器|UNIQLO|GU|無印良品|百貨|服飾' },
    { id: 'transit', label: 'Suica / 交通 / 租車', match: 'Suica|PASMO|ICOCA|交通卡|JR|租車|日本航空' },
    { id: 'food', label: '美食（一蘭/敘敘苑/壽司郎）', match: '敘敘苑|牛角|一蘭|鳥貴族|松屋|壽司郎|藏壽司|餐廳|美食' },
    { id: 'park', label: '樂園（迪士尼/環球/吉伊）', match: '迪士尼|環球影城|哈利波特|樂高樂園|吉伊卡哇|樂園' },
    { id: 'general', label: '超商 / 大額 / 飯店', match: '超商|大額|飯店|日本網購|日本實體全通路' }
  ];

  const ALL_FILTERS = [
    { id: 'active', label: '使用中' },
    { id: 'full', label: '本月已滿' },
    { id: 'expiring', label: '即將到期' },
    { id: 'all', label: '全部（含評估）' },
    { id: 'other', label: '其他備用卡' }
  ];

  // 口語簡稱 → 試算表關鍵字容錯字典
  const SYNONYM_MAP = {
    '711': '7-11',
    '小七': '7-11',
    '7eleven': '7-11',
    '統一超商': '7-11',
    '星巴': '星巴克',
    'starbucks': '星巴克',
    '麥當當': '麥當勞',
    '老麥': '麥當勞',
    'mcd': '麥當勞',
    'kfc': '肯德基',
    '肯爺爺': '肯德基',
    'mos': '摩斯',
    'ubereats': 'Uber Eats',
    '熊貓': 'foodpanda',
    'panda': 'foodpanda',
    '西瓜卡': 'Suica',
    '全家': '實體感應',
    '萊爾富': '實體感應',
    '好市多': '一般實體',
    'costco': '一般實體',
    '中油': '加油',
    '買菜': '全聯',
    '保險': '保費',
    '抽卡': 'Google Play課金',
    '手遊': '手遊課金',
    '儲值': '遊戲儲值',
    'vpn': '日本VPN課金',
    '日幣課金': '日本VPN課金',
    '日區': '日區課金',
    'gpt': 'ChatGPT',
    'switch': 'Nintendo',
    'eshop': 'Nintendo',
    'thsr': '高鐵',
    'mrt': '捷運',
    '北捷': '台北捷運',
    '中捷': '台中捷運',
    'wg': 'World Gym',
    'worldgym': 'World Gym',
    '威秀': '威秀影城',
    '唐吉': '唐吉訶德',
    '驚安': '唐吉訶德',
    '無印': '無印良品',
    '優衣庫': 'UNIQLO',
    'uq': 'UNIQLO',
    '松本': '松本清',
    '大國': '大國藥妝',
    '蝦皮購物': '蝦皮',
    'pchome24': 'PChome',
    'coupang': '酷澎'
  };

  // 會產生海外交易手續費 1.5% 的常見關鍵字提示
  const FX_KEYWORDS = [
    'vpn', '日區', '日圓', '海外', '國外', '日本', '韓國', '美國', '歐洲', '泰國',
    'chatgpt', 'openai', 'claude', 'patreon', 'paypal', 'dmm', 'agoda', 'booking',
    'spotify', 'netflix', 'disney', 'youtube', 'steam', 'nintendo', 'google play'
  ];

  const DEFAULT_BANK_CYCLES = [
    { bank: '永豐銀行', closingDay: 19, dueDay: 5, note: '上月20日～當月19日結帳；5～6日扣繳（含日幣帳戶）' },
    { bank: '玉山銀行', closingDay: 1, dueDay: 23, note: '每月初結帳（可微調）；23～24日扣繳（含日幣帳戶）' },
    { bank: '星展銀行', closingDay: 1, dueDay: 24, note: '每月1日前後結帳；24日前後扣繳' },
    { bank: '中國信託', closingDay: 6, dueDay: 23, note: '約每月6日前後結帳（可微調）；23日扣繳' },
    { bank: '聯邦銀行', closingDay: 9, dueDay: 24, note: '約每月9～10日結帳（可微調）；24日繳款' }
  ];

  let appData = loadInitialData();
  let currentTab = 'picker';
  let activeBillsSub = 'ledger';
  let ledgerFilterBank = '';
  let ledgerFilterStatus = '本期';
  let activeQuick = '';
  let activeJapanScene = 'all';
  let activeAllFilter = 'active';
  let manualFullSet = loadManualFull();
  let localJpyCash = loadLocalJpyCash();
  let recentSearches = loadRecentSearches();
  let taxFreeOn = false;
  let expandedJapanStores = new Set();
  let toastTimer = null;
  let recentSaveTimer = null;
  let pendingImageBase64 = '';
  let pendingImageMime = 'image/jpeg';
  let parsedSpendItems = [];
  let quickEditCardName = '';
  let quickEditMode = 'set';
  let txEditingId = '';
  let txEditingOrigTwd = 0;
  let txEditingOrigCard = '';
  let txCurrency = 'TWD';
  let txPayAccount = '台幣帳戶';
  let txLocalMemory = loadTxLocalMemory();
  let v5BannerDismissed = false;
  let capAlertDismissed = false;
  let cycleDraftBanks = null;
  let cycleDraftCards = null;
  let subEditingRowIndex = 0;
  let subEditingType = 'monthly';

  /* ==================== 工具函式 ==================== */

  function $(id) { return document.getElementById(id); }

  function todayIso() {
    const d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  function isDualJpyCard(card) {
    if (!card) return false;
    if (typeof card.isDualJpy === 'boolean') return card.isDualJpy;
    const hay = [card.name, card.billingCycle, card.notes, card.channels].join(' ');
    return /雙幣|幣倍|日圓帳戶|外幣帳戶|日幣扣/.test(hay);
  }

  function computeCycleInfoClient(dateIso, resetMode, closingDay) {
    const clean = String(dateIso || todayIso()).slice(0, 10);
    const p = clean.split('-').map(Number);
    const y = p[0] || new Date().getFullYear();
    const m = p[1] || (new Date().getMonth() + 1);
    const d = p[2] || new Date().getDate();
    const daysIn = function (yr, mo) { return new Date(Date.UTC(yr, mo, 0)).getUTCDate(); };
    const clamp = function (yr, mo, dy) { return Math.min(Math.max(1, Math.min(31, Number(dy) || 1)), daysIn(yr, mo)); };
    const fmt = function (yr, mo, dy) { return yr + '-' + ('0' + mo).slice(-2) + '-' + ('0' + dy).slice(-2); };
    const addD = function (iso, delta) {
      const a = iso.split('-').map(Number);
      const dt = new Date(Date.UTC(a[0], a[1] - 1, a[2] + delta));
      return fmt(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
    };
    const md = function (iso) { const x = iso.split('-'); return Number(x[1]) + '/' + Number(x[2]); };

    let start = '';
    let end = '';
    let label = '';
    if (resetMode === 'calendar') {
      start = fmt(y, m, 1);
      end = fmt(y, m, daysIn(y, m));
      label = y + '/' + ('0' + m).slice(-2) + ' 日曆月';
    } else {
      const cDay = clamp(y, m, closingDay || 1);
      if (d <= cDay) {
        end = fmt(y, m, cDay);
        const py = m === 1 ? y - 1 : y;
        const pm = m === 1 ? 12 : m - 1;
        start = addD(fmt(py, pm, clamp(py, pm, closingDay || 1)), 1);
      } else {
        start = addD(fmt(y, m, cDay), 1);
        const ny = m === 12 ? y + 1 : y;
        const nm = m === 12 ? 1 : m + 1;
        end = fmt(ny, nm, clamp(ny, nm, closingDay || 1));
      }
      label = md(start) + '～' + md(end);
    }
    const ta = Date.UTC(y, m - 1, d);
    const eb = end.split('-').map(Number);
    const tb = Date.UTC(eb[0], eb[1] - 1, eb[2]);
    return {
      start: start,
      end: end,
      label: label,
      daysToSettle: Math.max(0, Math.round((tb - ta) / 86400000))
    };
  }

  function getCycleSettingsSafe() {
    const cs = (appData && appData.cycleSettings) || {};
    const banks = Array.isArray(cs.banks) && cs.banks.length ? cs.banks : DEFAULT_BANK_CYCLES;
    const cards = Array.isArray(cs.cards) ? cs.cards : [];
    return { banks: banks, cards: cards };
  }

  function getCardCycleMeta(card) {
    if (!card) return { closingDay: 1, dueDay: 15, resetMode: 'calendar', label: '', end: '', daysToSettle: 0 };
    if (card.cycleLabel && card.cycleEnd != null && card.daysToSettle != null) {
      return {
        closingDay: Number(card.closingDay) || 1,
        dueDay: Number(card.dueDay) || 15,
        resetMode: card.resetMode === 'calendar' ? 'calendar' : 'statement',
        label: card.cycleLabel,
        end: card.cycleEnd,
        daysToSettle: Number(card.daysToSettle) || 0
      };
    }
    const cs = getCycleSettingsSafe();
    const bankShort = String(card.bank || '').replace(/銀行|中國信託/g, function (m) { return m === '中國信託' ? '中信' : ''; });
    const b = cs.banks.find(function (x) { return x.bank === card.bank || (bankShort && x.bank.indexOf(bankShort) >= 0); });
    const r = cs.cards.find(function (x) { return normalizeCardKey(x.name) === normalizeCardKey(card.name); });
    const resetMode = r ? r.resetMode : (String(card.billingCycle || '').indexOf('日曆月') >= 0 ? 'calendar' : 'statement');
    const closingDay = b ? Number(b.closingDay) || 1 : 1;
    const dueDay = b ? Number(b.dueDay) || 15 : 15;
    const cy = computeCycleInfoClient(todayIso(), resetMode, closingDay);
    return {
      closingDay: closingDay,
      dueDay: dueDay,
      resetMode: resetMode,
      label: cy.label,
      end: cy.end,
      daysToSettle: cy.daysToSettle
    };
  }

  function isV5BackendReady() {
    const v = String((appData && appData.apiVersion) || '');
    return parseFloat(v) >= 5;
  }

  function updateV5UpgradeBanner() {
    const el = $('v5UpgradeBanner');
    if (!el) return;
    const syncedFromOld = Boolean(appData && appData.syncedAt && !isV5BackendReady());
    el.classList.toggle('hidden', v5BannerDismissed || !syncedFromOld);
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatSimpleMarkdown(text) {
    return esc(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong style="color:#FDE68A;">$1</strong>')
      .replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.08);padding:1px 5px;border-radius:5px;font-size:12px;">$1</code>');
  }

  function fmtNum(n) {
    return Math.round(Number(n) || 0).toLocaleString('zh-TW');
  }

  function showToast(msg, duration) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.add('hidden'); }, duration || 2800);
  }

  function getAuthKey() {
    try { return String(localStorage.getItem(STORAGE_KEY_SECRET) || '').trim(); } catch (_) { return ''; }
  }

  function setAuthKey(k) {
    try { localStorage.setItem(STORAGE_KEY_SECRET, String(k || '').trim()); } catch (_) {}
  }

  function clearAuthKey() {
    try { localStorage.removeItem(STORAGE_KEY_SECRET); } catch (_) {}
  }

  function getCurrentMonthKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  function normalizeCardKey(name) {
    return String(name || '')
      .replace(/\(.*?\)/g, '')
      .replace(/聯名卡|現金回饋|雙幣卡|卡/g, '')
      .replace(/\s+/g, '')
      .toLowerCase();
  }

  function loadManualFull() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_FULL);
      if (!raw) return new Set();
      const obj = JSON.parse(raw);
      if (obj.month !== getCurrentMonthKey()) {
        localStorage.removeItem(STORAGE_KEY_FULL);
        return new Set();
      }
      return new Set(Array.isArray(obj.cards) ? obj.cards : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveManualFull() {
    try {
      localStorage.setItem(STORAGE_KEY_FULL, JSON.stringify({
        month: getCurrentMonthKey(),
        cards: Array.from(manualFullSet)
      }));
    } catch (_) {}
  }

  function isManuallyFull(name) {
    return manualFullSet.has(normalizeCardKey(name));
  }

  function toggleManualFull(name) {
    const key = normalizeCardKey(name);
    if (manualFullSet.has(key)) {
      manualFullSet.delete(key);
      showToast('已取消「' + name + '」本月已滿標記');
    } else {
      manualFullSet.add(key);
      showToast('已標記「' + name + '」本月已滿（將移至排序底部）');
    }
    saveManualFull();
    renderAllViews();
  }

  function loadInitialData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CACHE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.cards) && parsed.cards.length > 0) {
          // 補齊舊快取可能缺少的新欄位
          if (!Array.isArray(parsed.subscriptions)) parsed.subscriptions = DEFAULT_DATA.subscriptions;
          if (!Array.isArray(parsed.bankSchedules)) parsed.bankSchedules = DEFAULT_DATA.bankSchedules;
          if (!Array.isArray(parsed.otherCards)) parsed.otherCards = DEFAULT_DATA.otherCards;
          if (!Array.isArray(parsed.ledger)) parsed.ledger = [];
          if (!Array.isArray(parsed.settlements)) parsed.settlements = [];
          if (!parsed.cycleSettings) parsed.cycleSettings = { banks: DEFAULT_BANK_CYCLES, cards: [] };
          return parsed;
        }
      }
    } catch (_) {}
    const def = JSON.parse(JSON.stringify(DEFAULT_DATA));
    def.ledger = [];
    def.settlements = [];
    def.cycleSettings = { banks: DEFAULT_BANK_CYCLES, cards: [] };
    return def;
  }

  function saveDataCache(data) {
    try { localStorage.setItem(STORAGE_KEY_CACHE, JSON.stringify(data)); } catch (_) {}
  }

  function loadLocalJpyCash() {
    try {
      const v = localStorage.getItem(STORAGE_KEY_JPY_CASH);
      if (v !== null && !isNaN(Number(v))) return Number(v);
    } catch (_) {}
    return Number(appData.jpyCash) || 41976;
  }

  function saveLocalJpyCash(val) {
    localJpyCash = Math.max(0, Math.round(val));
    try { localStorage.setItem(STORAGE_KEY_JPY_CASH, String(localJpyCash)); } catch (_) {}
  }

  function loadRecentSearches() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_RECENT);
      const arr = JSON.parse(raw || '[]');
      return Array.isArray(arr) ? arr.slice(0, 5) : [];
    } catch (_) { return []; }
  }

  function pushRecentSearch(q) {
    const clean = String(q || '').trim();
    if (!clean || clean.length < 2) return;
    recentSearches = [clean].concat(recentSearches.filter(function (x) { return x !== clean; })).slice(0, 5);
    try { localStorage.setItem(STORAGE_KEY_RECENT, JSON.stringify(recentSearches)); } catch (_) {}
    renderRecentChips();
  }

  /* ==================== 記帳記憶庫（仿驗收系統 HISTORY_MAP）、重複偵測與滿額提醒 ==================== */

  function normalizeMerchantKey(name) {
    return String(name || '').trim().toLowerCase().replace(/[\s\-_\/()（）【】\[\]・·]/g, '');
  }

  function loadTxLocalMemory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TX_MEM);
      const parsed = JSON.parse(raw || '{}');
      return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveTxLocalMemory() {
    try {
      const keys = Object.keys(txLocalMemory);
      if (keys.length > 80) {
        keys.sort(function (a, b) {
          return String((txLocalMemory[b] && txLocalMemory[b].lastDate) || '').localeCompare(String((txLocalMemory[a] && txLocalMemory[a].lastDate) || ''));
        });
        const trimmed = {};
        keys.slice(0, 80).forEach(function (k) { trimmed[k] = txLocalMemory[k]; });
        txLocalMemory = trimmed;
      }
      localStorage.setItem(STORAGE_KEY_TX_MEM, JSON.stringify(txLocalMemory));
    } catch (_) {}
  }

  function rememberTxEntry(entry) {
    const merchant = String((entry && entry.merchant) || '').trim();
    const key = normalizeMerchantKey(merchant);
    if (!key || merchant === '一般消費') return;
    const prev = txLocalMemory[key] || {};
    txLocalMemory[key] = {
      merchant: merchant,
      cardName: String(entry.cardName || prev.cardName || '').trim(),
      currency: entry.currency === 'JPY' ? 'JPY' : 'TWD',
      origAmount: Math.round(Number(entry.origAmount || entry.amountTwd || prev.origAmount || 0)),
      payAccount: entry.payAccount === '日幣帳戶' ? '日幣帳戶' : '台幣帳戶',
      note: String(entry.note || '').trim(),
      lastDate: String(entry.date || todayIso()).slice(0, 10),
      count: (Number(prev.count) || 0) + 1
    };
    saveTxLocalMemory();
  }

  /**
   * 合併試算表歷史帳本 + 本機記憶庫（跨裝置同步），回傳依最近與常用排序的記憶項目清單
   */
  function buildTxMemoryList() {
    const map = {};
    // 1. 先讀試算表 ledger（依時間新到舊，保留最新那筆的卡片/金額，同時累加次數）
    const ledger = Array.isArray(appData.ledger) ? appData.ledger : [];
    ledger.forEach(function (t) {
      const m = String(t.merchant || '').trim();
      const key = normalizeMerchantKey(m);
      if (!key || m === '一般消費') return;
      const dt = String(t.date || '').slice(0, 10);
      if (!map[key]) {
        map[key] = {
          key: key,
          merchant: m,
          cardName: t.cardName || '',
          currency: t.currency === 'JPY' ? 'JPY' : 'TWD',
          origAmount: Math.round(Number(t.currency === 'JPY' ? t.origAmount : t.amountTwd) || 0),
          payAccount: t.payAccount === '日幣帳戶' ? '日幣帳戶' : '台幣帳戶',
          note: t.note || '',
          lastDate: dt,
          count: 1,
          source: 'sheet'
        };
      } else {
        map[key].count += 1;
        if (dt && dt > map[key].lastDate) {
          map[key].merchant = m;
          map[key].cardName = t.cardName || map[key].cardName;
          map[key].currency = t.currency === 'JPY' ? 'JPY' : 'TWD';
          map[key].origAmount = Math.round(Number(t.currency === 'JPY' ? t.origAmount : t.amountTwd) || 0);
          map[key].payAccount = t.payAccount === '日幣帳戶' ? '日幣帳戶' : '台幣帳戶';
          map[key].note = t.note || '';
          map[key].lastDate = dt;
        }
      }
    });

    // 2. 合併本機記憶（補齊剛記完還沒重刷的項目）
    Object.keys(txLocalMemory || {}).forEach(function (k) {
      const loc = txLocalMemory[k];
      if (!loc || !loc.merchant) return;
      if (!map[k]) {
        map[k] = Object.assign({ key: k, source: 'local' }, loc);
      } else if (loc.lastDate && loc.lastDate >= map[k].lastDate) {
        map[k].cardName = loc.cardName || map[k].cardName;
        map[k].currency = loc.currency || map[k].currency;
        map[k].origAmount = loc.origAmount || map[k].origAmount;
        map[k].payAccount = loc.payAccount || map[k].payAccount;
        map[k].note = loc.note != null ? loc.note : map[k].note;
        map[k].lastDate = loc.lastDate;
        map[k].count = Math.max(map[k].count, Number(loc.count) || 1);
      }
    });

    return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      const cntDiff = (Number(b.count) || 0) - (Number(a.count) || 0);
      if (cntDiff !== 0) return cntDiff;
      return String(b.lastDate || '').localeCompare(String(a.lastDate || ''));
    });
  }

  function getShortCardLabel(cardName) {
    const n = String(cardName || '').trim();
    if (!n) return '';
    if (n.indexOf('幣倍') >= 0) return '幣倍卡';
    if (n.indexOf('熊本熊') >= 0) return '熊本熊';
    if (n.indexOf('Unicard') >= 0) return 'Unicard';
    if (n.indexOf('Bear') >= 0) return 'U Bear';
    if (n.indexOf('SPORT') >= 0) return 'SPORT';
    if (n.indexOf('Green') >= 0) return 'Green';
    if (n.indexOf('JCB') >= 0) return '永豐JCB';
    if (n.indexOf('uniopen') >= 0) return 'uniopen';
    if (n.indexOf('傳說') >= 0) return '傳說對決';
    if (n.indexOf('eco') >= 0) return 'eco永續';
    if (n.indexOf('綠卡') >= 0) return '聯邦綠卡';
    return n.replace(/銀行|聯名卡|現金回饋|雙幣卡|信用卡/g, '').trim().slice(0, 6);
  }

  /**
   * 偵測相同項目 + 相同價格的潛在重複記帳
   */
  function findDuplicateTxMatches(opts) {
    const merchant = String((opts && opts.merchant) || '').trim();
    const normM = normalizeMerchantKey(merchant);
    const origAmt = Math.round(Number(opts && opts.origAmount) || 0);
    const amtTwd = Math.round(Number(opts && opts.amountTwd) || 0);
    const currency = (opts && opts.currency) === 'JPY' ? 'JPY' : 'TWD';
    const targetDate = String((opts && opts.date) || todayIso()).slice(0, 10);
    const excludeId = String((opts && opts.excludeId) || '');
    if (!normM || origAmt <= 0) return [];

    const targetMs = new Date(targetDate + 'T00:00:00').getTime();
    const ledger = Array.isArray(appData.ledger) ? appData.ledger : [];

    return ledger.filter(function (t) {
      if (excludeId && t.id === excludeId) return false;
      if (normalizeMerchantKey(t.merchant) !== normM) return false;
      const samePrice = (t.currency === currency && Math.round(Number(t.origAmount) || 0) === origAmt)
        || (amtTwd > 0 && Math.round(Number(t.amountTwd) || 0) === amtTwd);
      if (!samePrice) return false;
      if (t.status === '本期') return true;
      const rowMs = new Date(String(t.date || '').slice(0, 10) + 'T00:00:00').getTime();
      if (!isNaN(targetMs) && !isNaN(rowMs)) {
        return Math.abs(targetMs - rowMs) <= 14 * 86400000;
      }
      return false;
    }).slice(0, 3);
  }

  /**
   * 頂部「回饋額度已滿」提醒橫幅（掃描所有使用中且已達上限的卡片）
   */
  function renderCapAlertStrip() {
    const el = $('capAlertStrip');
    if (!el) return;
    if (capAlertDismissed) {
      el.classList.add('hidden');
      return;
    }
    const fullCards = (appData.cards || []).filter(function (c) {
      return isActiveCard(c.cardState) && Number(c.cap) > 0 && Number(c.spent) >= Number(c.cap);
    });
    if (!fullCards.length) {
      el.classList.add('hidden');
      return;
    }
    el.innerHTML = '' +
      '<div class="cap-alert-head">' +
        '<span>🚨 本期有 ' + fullCards.length + ' 張卡回饋額度已滿（建議換卡刷）</span>' +
        '<button type="button" data-dismiss-cap-strip="1" class="modal-close" style="width:24px;height:24px;font-size:11px;" aria-label="暫時隱藏">✕</button>' +
      '</div>' +
      '<div class="cap-alert-items">' +
        fullCards.map(function (c) {
          const marked = isManuallyFull(c.name);
          return '<span class="cap-alert-pill tabular">' +
            '<span>' + esc(c.name) + '（$' + fmtNum(c.spent) + ' / $' + fmtNum(c.cap) + '）</span>' +
            '<button type="button" data-cap-mark-full="' + esc(c.name) + '">' + (marked ? '✓ 已標記已滿' : '標記已滿') + '</button>' +
          '</span>';
        }).join('') +
      '</div>';
    el.classList.remove('hidden');
  }

  function getExpiryInfo(expiryStr) {
    const s = String(expiryStr || '').trim();
    if (!s) return null;
    const parts = s.split(/[\/\-]/);
    if (parts.length < 3) return null;
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 23, 59, 59);
    if (isNaN(dt.getTime())) return null;
    const diffDays = Math.ceil((dt.getTime() - Date.now()) / 86400000);
    if (diffDays < 0) return { type: 'expired', text: '權益已到期 · 請查新制', days: diffDays };
    if (diffDays <= 45) return { type: 'soon', text: '權益剩 ' + diffDays + ' 天到期', days: diffDays };
    return { type: 'ok', text: '權益至 ' + s, days: diffDays };
  }

  function getBankStripClass(bank, name) {
    const t = (bank || '') + ' ' + (name || '');
    if (t.indexOf('永豐') >= 0) return 'bank-sinopac';
    if (t.indexOf('玉山') >= 0) return 'bank-esun';
    if (t.indexOf('中信') >= 0 || t.indexOf('中國信託') >= 0) return 'bank-ctbc';
    if (t.indexOf('星展') >= 0) return 'bank-dbs';
    if (t.indexOf('聯邦') >= 0) return 'bank-ubot';
    return 'bank-default';
  }

  function isActiveCard(cardState) {
    const s = String(cardState || '使用中').trim();
    return s !== '已剪卡' && s !== '冰凍中';
  }

  function daysUntilDue(dueDay) {
    if (!dueDay || dueDay > 31) return 99;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let target = new Date(now.getFullYear(), now.getMonth(), dueDay);
    if (target < today) {
      target = new Date(now.getFullYear(), now.getMonth() + 1, dueDay);
    }
    return Math.round((target - today) / 86400000);
  }

  function isOverseasQuery(query) {
    const ql = String(query || '').toLowerCase();
    if (!ql) return false;
    return FX_KEYWORDS.some(function (k) { return ql.indexOf(k) >= 0; });
  }

  function getCardTierHint(card) {
    const n = String(card.name || '');
    const spent = Number(card.spent) || 0;
    if (n.indexOf('Unicard') >= 0) {
      const gap = 14900 - spent;
      if (gap > 0) {
        return '💡 距切換「UP選」建議門檻 $14,900 還差 $' + fmtNum(gap) + '（目前試算表已刷 $' + fmtNum(spent) + '）';
      }
      return '✨ 試算表已刷 $' + fmtNum(spent) + ' ≥ $14,900，本月切換「UP選」效益最高！';
    }
    if (n.indexOf('SPORT') >= 0) {
      const tier1Left = Math.max(0, 5000 - spent);
      if (tier1Left > 0) {
        return '💡 5% 高回饋區間（前 $5,000）參考尚餘 $' + fmtNum(tier1Left) + '，超過後降為 4.5%（上限 $10,000）';
      }
      return '💡 已過 $5,000 門檻，目前為 4.5% 區間（上限 $10,000）';
    }
    return '';
  }

  /* ==================== API 連線（直連 GAS JSON API） ==================== */

  function showLockScreen(errText) {
    $('lockScreen').classList.remove('hidden');
    $('lockErrMsg').textContent = errText || '';
    setTimeout(function () { $('lockKeyInput').focus(); }, 60);
  }

  function hideLockScreen() {
    $('lockScreen').classList.add('hidden');
    $('lockErrMsg').textContent = '';
  }

  async function parseApiResponse(res) {
    const raw = await res.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch (_) {
      if (raw.indexOf('AUTH_FAILED') >= 0) {
        clearAuthKey();
        showLockScreen('暗號錯誤，請重新輸入！');
        throw new Error('AUTH_FAILED');
      }
      if (raw.indexOf('<html') >= 0 || raw.indexOf('<!DOCTYPE') >= 0) {
        const err = new Error('GAS_LEGACY_HTML');
        err.code = 'GAS_LEGACY_HTML';
        throw err;
      }
      throw new Error('伺服器回應格式異常');
    }
    if (data && data.authFailed) {
      clearAuthKey();
      showLockScreen(data.error || '暗號錯誤，請重新輸入！');
      const err = new Error(data.error || 'AUTH_FAILED');
      err.code = 'AUTH_FAILED';
      throw err;
    }
    return data;
  }

  async function apiGet(action, params, overrideKey) {
    const key = overrideKey !== undefined ? overrideKey : getAuthKey();
    const qs = new URLSearchParams(Object.assign({}, params || {}, {
      action: action,
      key: key,
      t: String(Date.now())
    }));
    const res = await fetch(GAS_URL + '?' + qs.toString(), {
      method: 'GET',
      redirect: 'follow'
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return parseApiResponse(res);
  }

  async function apiPost(action, payload) {
    const res = await fetch(GAS_URL, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        key: getAuthKey(),
        action: action,
        payload: payload || {}
      })
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return parseApiResponse(res);
  }

  function publishCardBrief() {
    if (!window.XiaoaiEmbed || !window.XiaoaiEmbed.brief) return;
    const bills = Array.isArray(appData.billings) ? appData.billings : [];
    const dueList = bills
      .map(function (b) {
        const d = daysUntilDue(b.dueDay);
        return { name: b.bank || b.name || '', dueDay: b.dueDay, daysLeft: d };
      })
      .filter(function (x) { return x.name && x.daysLeft >= 0 && x.daysLeft <= 3; })
      .sort(function (a, b) { return a.daysLeft - b.daysLeft; });

    window.XiaoaiEmbed.brief.update('card', {
      dueSoonCount: dueList.length,
      nextDue: dueList[0] || null,
      jpyCash: Number(localJpyCash) || 0,
      cardsCount: Array.isArray(appData.cards) ? appData.cards.length : 0
    });
  }

  function applyFreshData(fresh) {
    if (!fresh || !Array.isArray(fresh.cards)) return;
    if (!Array.isArray(fresh.ledger)) fresh.ledger = [];
    if (!Array.isArray(fresh.settlements)) fresh.settlements = [];
    if (!fresh.cycleSettings) fresh.cycleSettings = { banks: DEFAULT_BANK_CYCLES, cards: [] };
    appData = fresh;
    cycleDraftBanks = null;
    cycleDraftCards = null;
    saveDataCache(fresh);
    if (fresh.jpyCash !== undefined && localStorage.getItem(STORAGE_KEY_JPY_CASH) === null) {
      localJpyCash = Number(fresh.jpyCash) || localJpyCash;
    }
    updateV5UpgradeBanner();
    renderAllViews();
    publishCardBrief();
  }

  async function syncFromSheet(options) {
    const opts = options || {};
    const force = Boolean(opts.force);
    const key = opts.overrideKey !== undefined ? opts.overrideKey : getAuthKey();
    if (!key) {
      showLockScreen('');
      return false;
    }

    const btnText = $('syncBtnText');
    const icon = $('syncIcon');
    btnText.textContent = '同步中';
    icon.classList.add('spinning');

    try {
      let res = null;
      if (!force && !opts.overrideKey && window.__cardPrefetch && window.__cardPrefetch.promise) {
        const p = window.__cardPrefetch.promise;
        window.__cardPrefetch = null;
        const rawRes = await p;
        if (rawRes.ok) res = await parseApiResponse(rawRes);
      }
      if (!res) {
        const params = {};
        if (force) params.force = '1';
        else if (appData && appData.version) params.clientVersion = String(appData.version);
        res = await apiGet('init', params, key);
      }

      icon.classList.remove('spinning');
      if (res && res.ok) {
        if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
          window.XiaoaiEmbed.auth.remember(key);
        }
        if (res.notModified) {
          appData.syncedAt = res.syncedAt || appData.syncedAt;
          saveDataCache(appData);
          updateSyncMeta();
          publishCardBrief();
          btnText.textContent = '最新 ✓';
        } else {
          applyFreshData(res);
          btnText.textContent = '已同步 ✓';
        }
        setTimeout(function () { btnText.textContent = '同步'; }, 1800);
        return true;
      }

      btnText.textContent = '失敗';
      showToast((res && res.error) ? res.error : '同步失敗，目前顯示離線快取');
      setTimeout(function () { btnText.textContent = '同步'; }, 2000);
      return false;
    } catch (err) {
      icon.classList.remove('spinning');
      btnText.textContent = '離線';
      if (err && err.code === 'GAS_LEGACY_HTML') {
        showToast('後端尚未更新 v4.0 Code.gs，目前以離線資料運行', 4200);
      } else if (!err || err.code !== 'AUTH_FAILED') {
        showToast('無法連線試算表，已使用本機離線快取');
      }
      setTimeout(function () { btnText.textContent = '同步'; }, 2200);
      return false;
    }
  }

  /* ==================== Tab 1: 刷哪張（台灣快查 + 拆刷 + 同義詞） ==================== */

  function expandQueryTokens(query) {
    const rawTokens = String(query || '').toLowerCase().split(/[\s,、/]+/).filter(Boolean);
    const out = [];
    const seen = {};
    function pushTok(t) {
      const clean = String(t || '').trim().toLowerCase();
      if (clean && !seen[clean]) {
        seen[clean] = true;
        out.push(clean);
      }
    }
    rawTokens.forEach(function (tk) {
      pushTok(tk);
      if (SYNONYM_MAP[tk]) {
        pushTok(SYNONYM_MAP[tk]);
      }
      // 部分包含比對常見別名（例如「去小七買咖啡」）
      Object.keys(SYNONYM_MAP).forEach(function (alias) {
        if (alias.length >= 2 && tk.indexOf(alias) >= 0) {
          pushTok(SYNONYM_MAP[alias]);
        }
      });
    });
    return out;
  }

  function evaluateCardMatch(card, query) {
    const baseRate = Number(card.rateNum) || 0;
    if (!query) return { score: 1, effectiveRate: baseRate, hasOverride: false };

    const tokens = expandQueryTokens(query);

    const kwEntries = String(card.keywords || '')
      .split(/[,，、]/)
      .map(function (raw) {
        const s = raw.trim();
        if (!s) return null;
        const atIdx = s.lastIndexOf('@');
        if (atIdx > 0) {
          const term = s.slice(0, atIdx).trim().toLowerCase();
          const r = parseFloat(s.slice(atIdx + 1));
          return { term: term, rate: isNaN(r) ? null : r };
        }
        return { term: s.toLowerCase(), rate: null };
      })
      .filter(Boolean);

    let score = 0;
    const matchedRates = [];

    for (let i = 0; i < tokens.length; i++) {
      const tk = tokens[i];
      let hitKw = false;
      for (let j = 0; j < kwEntries.length; j++) {
        const ent = kwEntries[j];
        if (ent.term === tk || ent.term.indexOf(tk) >= 0 || tk.indexOf(ent.term) >= 0) {
          score += (ent.term === tk ? 14 : 10);
          hitKw = true;
          if (ent.rate !== null) matchedRates.push(ent.rate);
        }
      }
      if (!hitKw) {
        const hayCh = String(card.channels || '').toLowerCase();
        const hayGame = String(card.gamingRole || '').toLowerCase();
        const hayName = (String(card.bank || '') + ' ' + String(card.name || '') + ' ' + String(card.notes || '')).toLowerCase();
        if (hayCh.indexOf(tk) >= 0) score += 8;
        else if (hayGame.indexOf(tk) >= 0 && hayGame.indexOf('非課金') < 0 && hayGame.indexOf('非線上') < 0) score += 7;
        else if (hayName.indexOf(tk) >= 0) score += 4;
      }
    }

    let effectiveRate = baseRate;
    let hasOverride = false;
    if (matchedRates.length > 0) {
      effectiveRate = Math.max.apply(null, matchedRates);
      hasOverride = effectiveRate !== baseRate;
    }

    return { score: score, effectiveRate: effectiveRate, hasOverride: hasOverride };
  }

  function renderQuotaBarHtml(card) {
    const cap = Number(card.cap) || 0;
    const spent = Number(card.spent) || 0;
    const rem = Number(card.remaining);
    const pct = cap > 0 ? Math.min(100, Math.round((spent / cap) * 100)) : 0;
    const barCls = pct >= 100 ? 'quota-full' : (pct >= 80 ? 'quota-warn' : 'quota-ok');
    const remCls = rem <= 0 && cap > 0 ? 'quota-rem-full' : 'quota-rem-ok';

    return '' +
      '<div class="quota-wrap">' +
        '<div class="quota-meta tabular">' +
          '<span>試算表已刷 $' + fmtNum(spent) + ' / 上限 $' + fmtNum(cap) + '</span>' +
          '<span>參考剩餘 <strong class="' + remCls + '">$' + fmtNum(rem) + '</strong></span>' +
        '</div>' +
        '<div class="quota-track"><div class="quota-fill ' + barCls + '" style="width:' + pct + '%;"></div></div>' +
      '</div>';
  }

  function renderSplitAdvisor(items, amount) {
    const el = $('splitAdvisor');
    if (!amount || amount <= 0 || items.length < 2) {
      el.classList.add('hidden');
      return;
    }

    const usable = items.filter(function (x) { return !isManuallyFull(x.card.name); });
    if (usable.length < 2) {
      el.classList.add('hidden');
      return;
    }

    const first = usable[0];
    const second = usable[1];
    const cap1 = Number(first.card.cap) || 0;
    const rem1 = Number(first.card.remaining) || 0;

    // 判斷是否需要拆刷：超過首選卡月上限，或試算表有部分剩餘且低於本次消費金額
    let splitLimit = 0;
    let limitLabel = '';
    if (cap1 > 0 && amount > cap1) {
      splitLimit = cap1;
      limitLabel = '依首選卡月上限';
    } else if (rem1 > 0 && rem1 < cap1 && amount > rem1) {
      splitLimit = rem1;
      limitLabel = '依試算表參考剩餘';
    } else {
      el.classList.add('hidden');
      return;
    }

    const part1 = splitLimit;
    const part2 = Math.max(0, amount - part1);
    const cap2 = Number(second.card.cap) || amount;
    const reward1 = Math.round(part1 * (first.effectiveRate / 100));
    const reward2 = Math.round(Math.min(part2, cap2) * (second.effectiveRate / 100));
    const totalReward = reward1 + reward2;

    el.innerHTML =
      '<div class="split-head">' +
        '<span>💡 建議拆刷組合（' + esc(limitLabel) + '）</span>' +
        '<span class="mono">合計估賺 $' + fmtNum(totalReward) + '</span>' +
      '</div>' +
      '<div class="split-steps tabular">' +
        '<div class="split-step">' +
          '<span>① 先刷 <strong>' + esc(first.card.name) + '</strong> (' + first.effectiveRate + '%)</span>' +
          '<span>$' + fmtNum(part1) + ' → <strong class="txt-emerald mono">+$' + fmtNum(reward1) + '</strong></span>' +
        '</div>' +
        '<div class="split-step">' +
          '<span>② 尾款改刷 <strong>' + esc(second.card.name) + '</strong> (' + second.effectiveRate + '%)</span>' +
          '<span>$' + fmtNum(part2) + ' → <strong class="txt-emerald mono">+$' + fmtNum(reward2) + '</strong></span>' +
        '</div>' +
      '</div>';
    el.classList.remove('hidden');
  }

  function renderPicker() {
    const query = ($('searchInput').value || '').trim();
    const amount = parseFloat($('amountInput').value) || 0;
    const activeCards = (appData.cards || []).filter(function (c) { return isActiveCard(c.cardState); });
    const isFx = isOverseasQuery(query);

    let items = [];
    let isFallback = false;

    if (!query) {
      items = activeCards.map(function (c) {
        return { card: c, score: 1, effectiveRate: Number(c.rateNum) || 0, hasOverride: false };
      });
    } else {
      items = activeCards
        .map(function (c) {
          const ev = evaluateCardMatch(c, query);
          return { card: c, score: ev.score, effectiveRate: ev.effectiveRate, hasOverride: ev.hasOverride };
        })
        .filter(function (x) { return x.score > 0; });

      if (items.length === 0) {
        isFallback = true;
        items = activeCards
          .filter(function (c) { return c.fallbackRole && c.fallbackRole !== '無'; })
          .map(function (c) {
            return { card: c, score: 1, effectiveRate: Number(c.rateNum) || 0, hasOverride: false };
          });
      }
    }

    // 只依「手動標記本月已滿」沉底，避免試算表忘記清零時誤殺好卡
    items.sort(function (a, b) {
      const aFull = isManuallyFull(a.card.name) ? 1 : 0;
      const bFull = isManuallyFull(b.card.name) ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;
      if (b.effectiveRate !== a.effectiveRate) return b.effectiveRate - a.effectiveRate;
      return b.score - a.score;
    });

    renderSplitAdvisor(items, amount);

    const titleEl = $('pickerTitle');
    const fbEl = $('fallbackBanner');
    if (isFallback) {
      titleEl.textContent = '萬用保底推薦（' + items.length + ' 張）';
      fbEl.classList.remove('hidden');
      $('fallbackSearchLabel').textContent = 'Google 查「' + query + '」刷哪張卡最划算 ↗';
    } else {
      fbEl.classList.add('hidden');
      titleEl.textContent = query
        ? ('「' + query + '」找到 ' + items.length + ' 張推薦卡（依此情境回饋排序）')
        : ('全部使用中卡片（' + items.length + ' 張 · 回饋率優先）');
    }

    const emvChipSvg = '<svg class="card-emv-chip" viewBox="0 0 36 26" fill="none" aria-hidden="true">'
      + '<rect x="1" y="1" width="34" height="24" rx="4.5" fill="url(#emvGoldPk)" stroke="#d9a646" stroke-opacity="0.8" stroke-width="1"/>'
      + '<path d="M12 1v24M24 1v24M1 9h11M24 9h11M1 17h11M24 17h11" stroke="#6c4910" stroke-opacity="0.45" stroke-width="1"/>'
      + '<defs><linearGradient id="emvGoldPk" x1="0" y1="0" x2="36" y2="26" gradientUnits="userSpaceOnUse">'
      + '<stop stop-color="#f9e2ad"/><stop offset="0.5" stop-color="#d7a444"/><stop offset="1" stop-color="#f0cb78"/>'
      + '</linearGradient></defs></svg>';

    const contactlessSvg = '<svg class="card-contactless" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'
      + '<path d="M8.5 16.5a6.5 6.5 0 0 1 0-9"/><path d="M12 19a10 10 0 0 1 0-14"/><path d="M15.5 21.5a13.5 13.5 0 0 1 0-19"/>'
      + '</svg>';

    const container = $('pickerResults');
    container.innerHTML = items.map(function (item, idx) {
      const c = item.card;
      const effRate = item.effectiveRate;
      const full = isManuallyFull(c.name);
      const sheetFull = (Number(c.cap) > 0 && Number(c.remaining) <= 0);
      const isTop = idx === 0 && !full;
      const expInfo = getExpiryInfo(c.expiry);
      const bankStrip = getBankStripClass(c.bank, c.name);
      const capNum = Number(c.cap) || 0;
      const remNum = Number(c.remaining) || 0;
      const estReward = amount > 0 && effRate > 0 ? Math.round(Math.min(amount, capNum || amount) * (effRate / 100)) : 0;
      const overCap = amount > 0 && capNum > 0 && amount > capNum;
      const overRem = !overCap && amount > 0 && remNum > 0 && amount > remNum;

      const rankBadge = full
        ? '<span class="badge badge-rose">已標記本月滿</span>'
        : (isTop
            ? '<span class="badge badge-gold">★ TOP PICK · 首選</span>'
            : '<span class="badge badge-rank">順位 #' + (idx + 1) + '</span>');

      const sheetFullBadge = (!full && sheetFull)
        ? '<span class="badge badge-amber">試算表參考已滿</span>'
        : '';

      const stateBadge = c.cardState === '評估剪卡'
        ? '<span class="badge badge-slate">評估剪卡</span>'
        : '';

      const roleTag = (isFallback && c.fallbackRole && c.fallbackRole !== '無')
        ? '<span class="badge badge-emerald">' + esc(c.fallbackRole) + '</span>'
        : ((query.indexOf('課金') >= 0 || query.indexOf('Google Play') >= 0 || query.indexOf('遊戲') >= 0 || query.indexOf('VPN') >= 0 || query.indexOf('vpn') >= 0) && c.gamingRole && c.gamingRole.indexOf('非') !== 0
            ? '<span class="badge badge-indigo">' + esc(c.gamingRole) + '</span>'
            : '');

      const expBadge = expInfo && expInfo.type !== 'ok'
        ? '<span class="badge ' + (expInfo.type === 'expired' ? 'badge-rose' : 'badge-amber') + '">⚠️ ' + esc(expInfo.text) + '</span>'
        : '';

      let fxHintHtml = '';
      if (isFx && effRate > 0) {
        const netFx = Math.max(0, Math.round((effRate - 1.5) * 10) / 10);
        const isDual = (c.name.indexOf('雙幣') >= 0 || c.name.indexOf('幣倍') >= 0);
        fxHintHtml = '<div class="fx-note-box">🌐 外幣請款扣 1.5% 手續費 → <strong>實質淨回饋約 ' + netFx + '%</strong>' + (isDual ? '（雙幣卡直扣外幣帳戶）' : '') + '</div>';
      }

      const tierHint = getCardTierHint(c);
      const tierHtml = tierHint ? '<div class="tier-hint">' + esc(tierHint) + '</div>' : '';

      let amountBox = '';
      if (amount > 0) {
        let msg = '✓ 在每月上限 $' + fmtNum(capNum) + ' 內';
        let cls = 'sim-ok';
        if (overCap) {
          msg = '⚠️ 超過每月上限 $' + fmtNum(capNum) + '，建議參考上方拆刷';
          cls = 'sim-warn';
        } else if (overRem) {
          msg = '⚠️ 超過試算表參考剩餘 $' + fmtNum(remNum) + '（上限 $' + fmtNum(capNum) + '）';
          cls = 'sim-warn';
        }
        amountBox = '<div class="sim-box ' + cls + '"><span>' + msg + '</span><strong class="mono">估賺約 $' + fmtNum(estReward) + '</strong></div>';
      }

      const spentInfo = getCardCurrentLedger(c.name);
      const detailLabel = spentInfo.count > 0 ? ('已刷 ' + spentInfo.count + ' 筆 · 詳情 ▸') : '詳情・已刷 ▸';

      if (isTop) {
        const recentTxPreview = spentInfo.list.slice(0, 2).map(function (t) {
          const isJpy = t.currency === 'JPY' || t.payAccount === '日幣帳戶';
          const amt = isJpy ? ('¥' + fmtNum(t.origAmount || 0)) : ('$' + fmtNum(t.amountTwd || 0));
          return '<span class="hero-mini-tx">' + esc(String(t.date || '').slice(5)) + ' ' + esc(t.merchant || '消費') + ' <strong class="mono">' + amt + '</strong></span>';
        }).join('');

        return '' +
          '<article class="card card-top hero-stage ' + bankStrip + '" data-open-card="' + esc(c.name) + '" data-detail-ctx="picker">' +
            '<div class="hero-card-face">' +
              '<div class="hero-face-top">' +
                '<div class="badge-row" style="margin:0;">' + rankBadge + sheetFullBadge + '</div>' +
                '<div class="hero-chip-group">' + emvChipSvg + contactlessSvg + '</div>' +
              '</div>' +
              '<div class="hero-face-mid">' +
                '<div style="min-width:0;">' +
                  '<div class="hero-face-bank">' + esc(c.bank) + '</div>' +
                  '<h2 class="card-name">' + esc(c.name) + '</h2>' +
                '</div>' +
                '<div class="card-rate-col">' +
                  '<div class="rate-big mono">' + (effRate ? (esc(effRate) + '%') : '—') + '</div>' +
                  '<div class="cap-small tabular">' + (item.hasOverride ? '此情境 · ' : '') + '上限 $' + fmtNum(capNum) + '</div>' +
                '</div>' +
              '</div>' +
              '<div class="hero-rate-teaser">' + esc(c.rateText) + '</div>' +
              fxHintHtml +
              amountBox +
              renderQuotaBarHtml(c) +
              '<div class="hero-face-cta">' +
                '<button type="button" data-action="add-tx-picker" data-card="' + esc(c.name) + '" class="mini-btn mini-btn-gold">＋ 記這筆</button>' +
                '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="picker" class="hero-detail-pill">' + detailLabel + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="hero-details hero-details-desktop-only">' +
              '<div class="hero-details-top">' +
                '<div class="badge-row" style="margin:0;">' +
                  '<span class="section-kicker mono" style="margin:0;margin-right:4px;">BEST PICK BRIEF</span>' +
                  stateBadge + roleTag + expBadge +
                '</div>' +
                '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="picker" class="detail-trigger-btn">完整詳情與已刷 ▸</button>' +
              '</div>' +
              '<div class="rate-pill-box" style="margin-top:0;">' + esc(c.rateText) + '</div>' +
              tierHtml +
              '<p class="card-desc"><span class="card-desc-lbl">主力通路：</span>' + esc(c.channels) + '</p>' +
              (recentTxPreview ? '<div class="hero-mini-tx-row"><span class="card-desc-lbl">本期已刷：</span>' + recentTxPreview + '</div>' : '') +
              '<div class="card-foot" style="margin-top:auto;">' +
                '<div class="foot-actions">' +
                  '<button type="button" data-action="edit-spent" data-card="' + esc(c.name) + '" class="mini-btn">改已刷</button>' +
                  '<button type="button" data-action="toggle-full" data-card="' + esc(c.name) + '" class="mini-btn ' + (full ? 'mini-btn-full' : '') + '">' + (full ? '取消已滿' : '標記已滿') + '</button>' +
                '</div>' +
                '<button type="button" data-action="web-card" data-bank="' + esc(c.bank) + '" data-card="' + esc(c.name) + '" class="mini-btn">查權益 ↗</button>' +
              '</div>' +
            '</div>' +
          '</article>';
      }

      return '' +
        '<article class="card card-compact ' + bankStrip + (full ? ' card-dimmed' : '') + '" data-open-card="' + esc(c.name) + '" data-detail-ctx="picker">' +
          '<div class="card-head">' +
            '<div style="min-width:0;">' +
              '<div class="badge-row">' + rankBadge + sheetFullBadge + stateBadge + roleTag + expBadge + '</div>' +
              '<div class="card-name-row">' +
                '<h2 class="card-name">' + esc(c.name) + '</h2>' +
                '<span class="card-bank">' + esc(c.bank) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="card-rate-col">' +
              '<div class="rate-big mono">' + (effRate ? (esc(effRate) + '%') : '—') + '</div>' +
              '<div class="cap-small tabular">' + (item.hasOverride ? '此情境 · ' : '') + '上限 $' + fmtNum(capNum) + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="compact-teaser">' + esc(c.rateText) + '</div>' +
          fxHintHtml +
          amountBox +
          renderQuotaBarHtml(c) +

          '<div class="card-foot card-foot-compact">' +
            '<button type="button" data-action="add-tx-picker" data-card="' + esc(c.name) + '" class="mini-btn mini-btn-gold">＋ 記這筆</button>' +
            '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="picker" class="detail-trigger-btn">' + detailLabel + '</button>' +
          '</div>' +
        '</article>';
    }).join('');
  }

  function renderQuickChips() {
    $('quickChips').innerHTML = QUICK_SCENARIOS.map(function (item) {
      const isAct = activeQuick === item.query;
      return '<button type="button" data-quick="' + esc(item.query) + '" class="chip-btn ' + (isAct ? 'active' : '') + '">' + esc(item.label) + '</button>';
    }).join('');
  }

  function renderRecentChips() {
    const sec = $('recentSection');
    if (!recentSearches.length) {
      sec.classList.add('hidden');
      return;
    }
    sec.classList.remove('hidden');
    $('recentChips').innerHTML = recentSearches.map(function (q) {
      return '<button type="button" data-recent="' + esc(q) + '" class="recent-chip">' + esc(q) + '</button>';
    }).join('');
  }

  /* ==================== Tab 2: 日本旅遊（免稅 + 現金寫回 + 日本 AI） ==================== */

  function renderJapanSceneChips() {
    $('japanSceneChips').innerHTML = JAPAN_SCENES.map(function (sc) {
      const isAct = activeJapanScene === sc.id;
      return '<button type="button" data-jp-scene="' + sc.id + '" class="chip-btn ' + (isAct ? 'active' : '') + '">' + esc(sc.label) + '</button>';
    }).join('');
  }

  function renderJapanStoreTags(card, jpTokens, matchParts) {
    const tags = String(card.scenes || '')
      .split(/[,，、]/)
      .map(function (t) { return t.trim(); })
      .filter(Boolean);
    if (tags.length === 0) return '';

    const isExpanded = expandedJapanStores.has(card.name);
    const hasFilter = jpTokens.length > 0 || matchParts.length > 0;

    const annotated = tags.map(function (t) {
      const tl = t.toLowerCase();
      let hit = false;
      if (jpTokens.length > 0) {
        hit = jpTokens.some(function (tk) { return tl.indexOf(tk) >= 0 || tk.indexOf(tl) >= 0; });
      } else if (matchParts.length > 0) {
        hit = matchParts.some(function (p) { return tl.indexOf(p.toLowerCase()) >= 0; });
      }
      return { text: t, hit: hit };
    });
    if (hasFilter) {
      annotated.sort(function (a, b) { return (b.hit ? 1 : 0) - (a.hit ? 1 : 0); });
    }

    const limit = isExpanded ? annotated.length : 10;
    const shown = annotated.slice(0, limit);
    const moreCount = annotated.length - shown.length;

    const pills = shown.map(function (item) {
      return '<span class="store-tag ' + (item.hit ? 'store-tag-hit' : '') + '">' + esc(item.text) + '</span>';
    }).join('');

    const toggleBtn = annotated.length > 10
      ? '<button type="button" data-action="toggle-jp-stores" data-card="' + esc(card.name) + '" class="store-toggle-btn">' + (isExpanded ? '收合完整店家名單 ▲' : ('展開全部 ' + annotated.length + ' 個適用店家（還有 ' + moreCount + ' 個）▼')) + '</button>'
      : '';

    return '<div class="store-tags">' + pills + '</div>' + toggleBtn;
  }

  function renderJapan() {
    const rate = Number(appData.jpyRate) || 4.8683;
    const rateInput = $('jpyRateInput');
    if (document.activeElement !== rateInput) rateInput.value = rate.toFixed(4);

    const rawJpyAmt = Math.max(0, parseFloat($('jpyAmountInput').value) || 0);
    const effectiveJpy = taxFreeOn ? Math.round(rawJpyAmt / 1.1) : rawJpyAmt;
    const baseTwd = effectiveJpy / rate;

    const tfHint = $('taxFreeHint');
    if (taxFreeOn) {
      tfHint.textContent = rawJpyAmt >= 5500
        ? ('已折算免稅未稅價 ¥' + fmtNum(effectiveJpy) + '（省稅 ¥' + fmtNum(rawJpyAmt - effectiveJpy) + '）')
        : '⚠️ 一般免稅門檻為含稅 ¥5,500（目前仍以未稅價 ¥' + fmtNum(effectiveJpy) + ' 試算）';
    } else {
      tfHint.textContent = '開啟後以未稅價 (÷1.1) 試算免稅滿額到手台幣';
    }

    $('jpyBaseTwd').textContent = (taxFreeOn ? '免稅後付現金約 NT$ ' : '付日幣現金約 NT$ ') + fmtNum(baseTwd);
    $('jpyCashDisplay').textContent = '¥' + fmtNum(localJpyCash);
    $('jpyCashTwdDisplay').textContent = '≈ NT$ ' + fmtNum(localJpyCash / rate);

    const jpQuery = ($('japanSearchInput').value || '').trim();
    const jpTokens = jpQuery ? expandQueryTokens(jpQuery) : [];
    const sceneObj = JAPAN_SCENES.find(function (s) { return s.id === activeJapanScene; }) || JAPAN_SCENES[0];
    const matchParts = sceneObj.match ? sceneObj.match.split('|') : [];

    let list = (appData.japanCards || []).filter(function (c) { return isActiveCard(c.cardState); });
    if (jpTokens.length > 0) {
      list = list.filter(function (c) {
        const hay = (String(c.name || '') + ' ' + String(c.scenes || '') + ' ' + String(c.desc || '')).toLowerCase();
        return jpTokens.some(function (tk) { return hay.indexOf(tk) >= 0; });
      });
    } else if (matchParts.length > 0) {
      list = list.filter(function (c) {
        const hay = (String(c.scenes || '') + ' ' + String(c.desc || '')).toLowerCase();
        return matchParts.some(function (p) { return hay.indexOf(p.toLowerCase()) >= 0; });
      });
    }

    list.sort(function (a, b) {
      const aFull = isManuallyFull(a.name) ? 1 : 0;
      const bFull = isManuallyFull(b.name) ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;
      if ((Number(b.netRate) || 0) !== (Number(a.netRate) || 0)) return (Number(b.netRate) || 0) - (Number(a.netRate) || 0);
      return (Number(a.rank) || 99) - (Number(b.rank) || 99);
    });

    const container = $('japanResults');
    if (list.length === 0) {
      container.innerHTML =
        '<div class="fallback-box">' +
          '<div class="fallback-title">未在指定日本特店名單中找到「' + esc(jpQuery) + '」</div>' +
          '<p class="fallback-desc">日本一般實體消費不限店家：優先刷 <strong>中信uniopen卡 (11%)</strong> → 刷滿改 <strong>永豐日圓幣倍卡 (6%~8%)</strong> → 超大額用 <strong>玉山Unicard (4.5%)</strong>；也可直接點上方「✨ 日本 AI 連網快查」。</p>' +
        '</div>';
      return;
    }

    const emvChipSvg = '<svg class="card-emv-chip" viewBox="0 0 36 26" fill="none" aria-hidden="true">'
      + '<rect x="1" y="1" width="34" height="24" rx="4.5" fill="url(#emvGoldJp)" stroke="#d9a646" stroke-opacity="0.8" stroke-width="1"/>'
      + '<path d="M12 1v24M24 1v24M1 9h11M24 9h11M1 17h11M24 17h11" stroke="#6c4910" stroke-opacity="0.45" stroke-width="1"/>'
      + '<defs><linearGradient id="emvGoldJp" x1="0" y1="0" x2="36" y2="26" gradientUnits="userSpaceOnUse">'
      + '<stop stop-color="#f9e2ad"/><stop offset="0.5" stop-color="#d7a444"/><stop offset="1" stop-color="#f0cb78"/>'
      + '</linearGradient></defs></svg>';

    const contactlessSvg = '<svg class="card-contactless" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'
      + '<path d="M8.5 16.5a6.5 6.5 0 0 1 0-9"/><path d="M12 19a10 10 0 0 1 0-14"/><path d="M15.5 21.5a13.5 13.5 0 0 1 0-19"/>'
      + '</svg>';

    container.innerHTML = list.map(function (c, idx) {
      const full = isManuallyFull(c.name);
      const isTop = idx === 0 && !full;
      const netRate = Number(c.netRate) || 0;
      const capTwd = Number(c.capTwd) || 0;
      const capJpyLive = Math.round(capTwd * rate);
      const netSavedTwd = baseTwd * (netRate / 100);
      const effectiveTwd = Math.max(0, baseTwd - netSavedTwd);
      const overCap = capTwd > 0 && baseTwd > capTwd;
      const bankStrip = getBankStripClass('', c.name);
      const spentInfo = getCardCurrentLedger(c.name);
      const storeCount = String(c.scenes || '').split(/[,，、]/).filter(function (s) { return s.trim(); }).length;
      const detailLabel = spentInfo.count > 0
        ? ('已刷 ' + spentInfo.count + ' 筆 · 店家 ▸')
        : (storeCount > 0 ? (storeCount + ' 店家 · 詳情 ▸') : '詳情 ▸');

      if (isTop) {
        return '' +
          '<article class="card card-top hero-stage ' + bankStrip + '" data-open-card="' + esc(c.name) + '" data-detail-ctx="japan">' +
            '<div class="hero-card-face">' +
              '<div class="hero-face-top">' +
                '<span class="badge badge-gold">★ JAPAN TOP PICK</span>' +
                '<div class="hero-chip-group">' + emvChipSvg + contactlessSvg + '</div>' +
              '</div>' +
              '<div class="hero-face-mid">' +
                '<div style="min-width:0;">' +
                  '<div class="hero-face-bank">' + esc(c.rateText) + '</div>' +
                  '<h3 class="card-name">' + esc(c.name) + '</h3>' +
                '</div>' +
                '<div class="card-rate-col">' +
                  '<div class="rate-big-emerald mono">淨賺 ' + netRate.toFixed(1) + '%</div>' +
                  '<div class="cap-small tabular">上限 ¥' + fmtNum(capJpyLive) + '</div>' +
                '</div>' +
              '</div>' +
              (effectiveJpy > 0 ? (
                '<div class="jp-compare">' +
                  '<div>' +
                    '<div class="jp-compare-lbl">' + (taxFreeOn ? '免稅＋扣手續費實付' : '扣手續費回饋實付') + '</div>' +
                    '<div class="jp-compare-val mono">NT$ ' + fmtNum(effectiveTwd) + '</div>' +
                  '</div>' +
                  '<div style="text-align:right;">' +
                    '<div class="jp-compare-lbl">比現金省</div>' +
                    '<div class="jp-compare-save mono">+NT$ ' + fmtNum(netSavedTwd) + '</div>' +
                  '</div>' +
                '</div>'
              ) : '') +
              '<div class="hero-face-cta">' +
                '<button type="button" data-action="add-tx-jp" data-card="' + esc(c.name) + '" class="mini-btn mini-btn-gold">＋ 記這筆日幣</button>' +
                '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="japan" class="hero-detail-pill">' + detailLabel + '</button>' +
              '</div>' +
            '</div>' +
            '<div class="hero-details hero-details-desktop-only">' +
              '<div class="hero-details-top">' +
                '<span class="section-kicker mono" style="margin:0;">JAPAN CARD BRIEFING</span>' +
                '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="japan" class="detail-trigger-btn">完整詳情與已刷 ▸</button>' +
              '</div>' +
              (overCap ? '<div class="sim-box sim-warn" style="margin-top:0;"><span>⚠️ 此筆超過建議上限 NT$ ' + fmtNum(capTwd) + '（約 ¥' + fmtNum(capJpyLive) + '），建議拆刷下一順位卡</span></div>' : '') +
              '<p class="card-desc" style="margin-top:0;">' + esc(c.desc) + '</p>' +
              renderJapanStoreTags(c, jpTokens, matchParts) +
            '</div>' +
          '</article>';
      }

      // Show only matched store chips inline when searching on compact cards
      let matchedStoreHtml = '';
      if (jpTokens.length > 0 || matchParts.length > 0) {
        const hits = String(c.scenes || '').split(/[,，、]/).map(function (t) { return t.trim(); }).filter(function (t) {
          if (!t) return false;
          const tl = t.toLowerCase();
          if (jpTokens.length > 0) return jpTokens.some(function (tk) { return tl.indexOf(tk) >= 0 || tk.indexOf(tl) >= 0; });
          return matchParts.some(function (p) { return tl.indexOf(p.toLowerCase()) >= 0; });
        }).slice(0, 4);
        if (hits.length) {
          matchedStoreHtml = '<div class="store-tags" style="margin-top:6px;">' + hits.map(function (h) {
            return '<span class="store-tag store-tag-hit">' + esc(h) + '</span>';
          }).join('') + '</div>';
        }
      }

      return '' +
        '<article class="card card-compact ' + bankStrip + (full ? ' card-dimmed' : '') + '" data-open-card="' + esc(c.name) + '" data-detail-ctx="japan">' +
          '<div class="card-head">' +
            '<div style="min-width:0;">' +
              '<div class="badge-row">' +
                (full
                  ? '<span class="badge badge-rose">本月已滿</span>'
                  : '<span class="badge badge-rank">順位 #' + (idx + 1) + '</span>') +
                '<span class="txt-muted" style="font-size:11px;">' + esc(c.rateText) + '</span>' +
              '</div>' +
              '<h3 class="card-name">' + esc(c.name) + '</h3>' +
            '</div>' +
            '<div class="card-rate-col">' +
              '<div class="rate-big-emerald mono">淨賺 ' + netRate.toFixed(1) + '%</div>' +
              '<div class="cap-small tabular">上限 ¥' + fmtNum(capJpyLive) + '</div>' +
            '</div>' +
          '</div>' +

          (effectiveJpy > 0 ? (
            '<div class="jp-compare">' +
              '<div>' +
                '<div class="jp-compare-lbl">' + (taxFreeOn ? '免稅＋扣手續費實付' : '扣手續費回饋實付') + '</div>' +
                '<div class="jp-compare-val mono">NT$ ' + fmtNum(effectiveTwd) + '</div>' +
              '</div>' +
              '<div style="text-align:right;">' +
                '<div class="jp-compare-lbl">比現金省</div>' +
                '<div class="jp-compare-save mono">+NT$ ' + fmtNum(netSavedTwd) + '</div>' +
              '</div>' +
            '</div>'
          ) : '') +

          (overCap ? '<div class="txt-gold" style="margin-top:6px;font-size:11px;font-weight:600;">⚠️ 超過建議上限，建議拆刷</div>' : '') +
          '<div class="compact-teaser">' + esc(c.desc) + '</div>' +
          matchedStoreHtml +
          '<div class="card-foot card-foot-compact">' +
            '<button type="button" data-action="add-tx-jp" data-card="' + esc(c.name) + '" class="mini-btn mini-btn-gold">＋ 記這筆</button>' +
            '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="japan" class="detail-trigger-btn">' + detailLabel + '</button>' +
          '</div>' +
        '</article>';
    }).join('');
  }

  /* ==================== Tab 3: 記帳、雙幣應備、結算日與固定訂閱 ==================== */

  function switchBillsSub(sub) {
    if (['ledger', 'cycles', 'history', 'subs'].indexOf(sub) < 0) return;
    activeBillsSub = sub;
    document.querySelectorAll('.subtab-btn[data-bills-sub]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-bills-sub') === sub);
    });
    ['ledger', 'cycles', 'history', 'subs'].forEach(function (k) {
      const pane = $('billsPane-' + k);
      if (pane) pane.classList.toggle('hidden', k !== sub);
    });
    renderBills();
  }

  function renderBills() {
    renderBillsLedger();
    renderCycleSettings();
    renderSettlementsHistory();
    renderSubscriptions();
  }

  function renderBillsLedger() {
    const cards = appData.cards || [];
    const subs = appData.subscriptions || [];
    const ledger = Array.isArray(appData.ledger) ? appData.ledger : [];
    const cs = getCycleSettingsSafe();
    const jpyRate = Number(appData.jpyRate) || 4.8683;

    const totalMonthlyFixed = subs.reduce(function (acc, s) { return acc + (Number(s.monthlyEst) || 0); }, 0);
    if ($('billsTotalMonthly')) {
      $('billsTotalMonthly').textContent = '固定月扣約 $' + fmtNum(totalMonthlyFixed);
    }

    // 1. 計算雙幣帳戶本期總額（台幣帳戶 vs 日幣帳戶分開加總）
    const activeTx = ledger.filter(function (t) { return t.status === '本期'; });
    let totalTwdAccount = 0;
    let totalJpyAccount = 0;
    const jpyByBank = {};
    const twdByBank = {};

    if (activeTx.length > 0) {
      activeTx.forEach(function (t) {
        const bk = t.bank || '其他';
        if (t.payAccount === '日幣帳戶') {
          const jpy = Number(t.origAmount) || 0;
          totalJpyAccount += jpy;
          jpyByBank[bk] = (jpyByBank[bk] || 0) + jpy;
        } else {
          const twd = Number(t.amountTwd) || 0;
          totalTwdAccount += twd;
          twdByBank[bk] = (twdByBank[bk] || 0) + twd;
        }
      });
    }
    // 若某張卡還沒記帳但試算表 F 欄已有舊數字，補入各行參考顯示
    cards.forEach(function (c) {
      const hasTx = activeTx.some(function (t) { return normalizeCardKey(t.cardName) === normalizeCardKey(c.name); });
      if (!hasTx && Number(c.spent) > 0) {
        const bk = c.bank || '其他';
        totalTwdAccount += Number(c.spent);
        twdByBank[bk] = (twdByBank[bk] || 0) + Number(c.spent);
      }
    });

    const jpyBreakdownParts = Object.keys(jpyByBank)
      .filter(function (bk) { return jpyByBank[bk] > 0; })
      .map(function (bk) {
        const shortB = bk.replace(/銀行/g, '');
        return shortB + ' ¥' + fmtNum(jpyByBank[bk]);
      });

    const dualBox = $('dualCurrencySummary');
    if (dualBox) {
      dualBox.innerHTML = '' +
        '<div class="dual-summary-tile">' +
          '<div class="dual-summary-lbl">💵 本期台幣帳戶合計</div>' +
          '<div class="dual-summary-val mono">NT$ ' + fmtNum(totalTwdAccount) + '</div>' +
          '<div class="dual-summary-sub">本期已記 ' + activeTx.length + ' 筆 · 固定月扣約 $' + fmtNum(totalMonthlyFixed) + '</div>' +
        '</div>' +
        '<div class="dual-summary-tile is-jpy">' +
          '<div class="dual-summary-lbl">💴 本期日幣帳戶應備（永豐／玉山雙幣）</div>' +
          '<div class="dual-summary-val mono">¥' + fmtNum(totalJpyAccount) + '</div>' +
          '<div class="dual-summary-sub">' +
            (jpyBreakdownParts.length
              ? (esc(jpyBreakdownParts.join(' · ')) + '（≈ NT$' + fmtNum(totalJpyAccount / jpyRate) + '）')
              : '尚無日幣帳戶記帳，記日幣消費時選幣倍/熊本熊即自動計入') +
          '</div>' +
        '</div>';
    }

    // 2. 各銀行結帳、扣款與雙幣卡片
    const enriched = cs.banks.map(function (b) {
      const bankShort = b.bank.replace(/銀行|中國信託/g, function (m) { return m === '中國信託' ? '中信' : ''; });
      const bankCards = cards.filter(function (c) {
        return c.bank === b.bank || (bankShort && c.bank.indexOf(bankShort) >= 0);
      });
      const cy = computeCycleInfoClient(todayIso(), 'statement', b.closingDay);
      const dueDays = daysUntilDue(b.dueDay);
      const hasDualJpy = bankCards.some(isDualJpyCard);
      const bankTwdAcct = Math.round(twdByBank[b.bank] || bankCards.reduce(function (s, c) { return s + (Number(c.currentTwdAccountSpent != null ? c.currentTwdAccountSpent : c.spent) || 0); }, 0));
      const bankJpyAcct = Math.round(jpyByBank[b.bank] || bankCards.reduce(function (s, c) { return s + (Number(c.currentJpySpent) || 0); }, 0));
      const bankSubs = subs.filter(function (s) { return bankShort && s.card.indexOf(bankShort) >= 0; });
      const bankFixedMonthly = bankSubs.reduce(function (s, x) { return s + (Number(x.monthlyEst) || 0); }, 0);
      return {
        bank: b.bank,
        closingDay: b.closingDay,
        dueDay: b.dueDay,
        cycleLabel: cy.label,
        daysToClose: cy.daysToSettle,
        dueDays: dueDays,
        hasDualJpy: hasDualJpy,
        bankTwdAcct: bankTwdAcct,
        bankJpyAcct: bankJpyAcct,
        bankFixedMonthly: bankFixedMonthly
      };
    });

    enriched.sort(function (a, b) { return a.daysToClose - b.daysToClose; });

    $('bankScheduleList').innerHTML = enriched.map(function (b) {
      const strip = getBankStripClass(b.bank, '');
      const isSelected = ledgerFilterBank === b.bank;
      const closeBadgeCls = b.daysToClose <= 3 ? 'badge-amber' : 'badge-sky';
      const closeText = b.daysToClose === 0 ? '今天結帳' : ('剩 ' + b.daysToClose + ' 天結帳');

      return '' +
        '<div class="bank-due-card is-clickable ' + strip + (isSelected ? ' is-selected' : '') + '" data-bank-filter="' + esc(b.bank) + '">' +
          '<div class="bank-due-top">' +
            '<div>' +
              '<span class="bank-due-name">' + esc(b.bank) + '</span>' +
              '<span class="txt-muted" style="font-size:11px;margin-left:6px;">' + b.closingDay + '號結帳 · ' + b.dueDay + '號扣繳</span>' +
            '</div>' +
            '<span class="badge ' + closeBadgeCls + ' tabular">' + esc(closeText) + '</span>' +
          '</div>' +
          '<div class="bank-due-meta tabular">' +
            '台幣 <strong class="txt-main mono">$' + fmtNum(b.bankTwdAcct) + '</strong>' +
            (b.hasDualJpy ? (' ｜ 日幣 <strong class="txt-emerald mono">¥' + fmtNum(b.bankJpyAcct) + '</strong>') : '') +
            (b.bankFixedMonthly > 0 ? (' · 固定約 $' + fmtNum(b.bankFixedMonthly)) : '') +
          '</div>' +
          '<div class="txt-muted" style="font-size:10.5px;margin-top:4px;">本期區間：' + esc(b.cycleLabel) + ' · 距扣繳剩 ' + b.dueDays + ' 天</div>' +
        '</div>';
    }).join('');

    // 3. 篩選列與消費明細列表
    const settledCount = ledger.filter(function (t) { return t.status === '已結算'; }).length;
    const filterBox = $('ledgerFilterChips');
    if (filterBox) {
      filterBox.innerHTML = '' +
        '<button type="button" data-ledger-status="本期" class="chip-btn ' + (ledgerFilterStatus === '本期' ? 'active' : '') + '">本期明細 (' + activeTx.length + ')</button>' +
        '<button type="button" data-ledger-status="all" class="chip-btn ' + (ledgerFilterStatus === 'all' ? 'active' : '') + '">全部含已結算 (' + ledger.length + ')</button>' +
        (ledgerFilterBank ? '<button type="button" data-ledger-clear-bank="1" class="chip-btn active">✕ ' + esc(ledgerFilterBank) + '</button>' : '');
    }

    const filtered = ledger.filter(function (t) {
      if (ledgerFilterStatus === '本期' && t.status !== '本期') return false;
      if (ledgerFilterBank && t.bank !== ledgerFilterBank) return false;
      return true;
    });

    const titleEl = $('ledgerHeaderTitle');
    if (titleEl) {
      titleEl.textContent = (ledgerFilterBank ? (ledgerFilterBank + ' · ') : '') + (ledgerFilterStatus === '本期' ? '本期消費明細' : '全部消費明細') + '（' + filtered.length + ' 筆）';
    }
    const clearBtn = $('ledgerClearFilterBtn');
    if (clearBtn) clearBtn.classList.toggle('hidden', !ledgerFilterBank && ledgerFilterStatus === '本期');

    const listEl = $('ledgerList');
    if (!listEl) return;
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-ledger">' +
        (ledger.length === 0
          ? '目前還沒有站內記帳紀錄！點上方「＋ 記一筆消費」，或在「刷哪張／日本旅遊」卡片點「＋ 記這筆」，就會自動寫入試算表並隨結算日自動歸零。'
          : ('目前篩選條件下沒有符合的消費明細' + (settledCount > 0 ? '（可切換「全部含已結算」查看歷史紀錄）' : '') + '。')) +
        '</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (t) {
      const isJpy = t.currency === 'JPY';
      const isJpyAcct = t.payAccount === '日幣帳戶';
      const isSettled = t.status === '已結算';
      return '' +
        '<div class="tx-row-card' + (isSettled ? ' is-settled' : '') + '" data-edit-tx="' + esc(t.id) + '">' +
          '<div class="tx-row-left">' +
            '<div class="tx-row-merchant">' +
              '<span>' + esc(t.merchant || '一般消費') + '</span>' +
              (isJpyAcct ? '<span class="badge badge-emerald">日幣扣款</span>' : '') +
              (isSettled ? '<span class="badge badge-slate">已結算</span>' : '') +
            '</div>' +
            '<div class="tx-row-meta">' +
              '<span class="tabular">' + esc(t.date) + '</span>' +
              '<span>·</span>' +
              '<span class="txt-sub" style="font-weight:700;">' + esc(t.cardName) + '</span>' +
              (t.cycleLabel ? ('<span>· ' + esc(t.cycleLabel) + '</span>') : '') +
              (t.note ? ('<span>· ' + esc(t.note) + '</span>') : '') +
            '</div>' +
          '</div>' +
          '<div class="tx-row-right tabular">' +
            '<div class="tx-row-amt mono' + (isJpyAcct ? ' is-jpy' : '') + '">' +
              (isJpy ? ('¥' + fmtNum(t.origAmount)) : ('NT$ ' + fmtNum(t.amountTwd))) +
            '</div>' +
            '<div class="tx-row-sub">' +
              (isJpy ? ('≈ NT$' + fmtNum(t.amountTwd) + ' · ' + esc(t.payAccount)) : esc(t.payAccount)) +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function renderCycleSettings() {
    const cs = getCycleSettingsSafe();
    const cards = (appData.cards || []).filter(function (c) { return isActiveCard(c.cardState); });

    if (!cycleDraftBanks) {
      cycleDraftBanks = cs.banks.map(function (b) { return Object.assign({}, b); });
    }
    if (!cycleDraftCards) {
      cycleDraftCards = cards.map(function (c) {
        const meta = getCardCycleMeta(c);
        return { name: c.name, bank: c.bank, resetMode: meta.resetMode, spent: c.spent };
      });
    }

    const hintEl = $('lastAutoSettleHint');
    if (hintEl) {
      hintEl.textContent = appData.lastAutoSettleDate
        ? ('✓ 系統上次自動結算檢查日期：' + appData.lastAutoSettleDate + '（每日凌晨自動巡檢，開頁亦會自動補檢）')
        : 'ℹ️ 部署新版 Code.gs v5.0 後，每次同步與每日排程都會自動檢查結算日並歸零';
    }

    const banksEl = $('cycleBanksList');
    if (banksEl) {
      banksEl.innerHTML = cycleDraftBanks.map(function (b, idx) {
        const cy = computeCycleInfoClient(todayIso(), 'statement', b.closingDay);
        const strip = getBankStripClass(b.bank, '');
        return '' +
          '<div class="cycle-bank-card ' + strip + '">' +
            '<div class="row-between" style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<strong class="txt-main" style="font-size:14px;">' + esc(b.bank) + '</strong>' +
              '<span class="badge badge-sky tabular">本期 ' + esc(cy.label) + '</span>' +
            '</div>' +
            (b.note ? '<div class="txt-muted" style="font-size:11px;margin-top:4px;">' + esc(b.note) + '</div>' : '') +
            '<div class="cycle-inputs-row">' +
              '<div>' +
                '<label class="field-label" style="margin-bottom:4px;">每月結帳日</label>' +
                '<div class="cycle-day-box"><input type="number" min="1" max="31" class="input-num tabular" data-cycle-bank-idx="' + idx + '" data-cycle-field="closingDay" value="' + esc(b.closingDay) + '"><span class="txt-sub" style="font-size:12px;">號結帳</span></div>' +
              '</div>' +
              '<div>' +
                '<label class="field-label" style="margin-bottom:4px;">每月扣繳日</label>' +
                '<div class="cycle-day-box"><input type="number" min="1" max="31" class="input-num tabular" data-cycle-bank-idx="' + idx + '" data-cycle-field="dueDay" value="' + esc(b.dueDay) + '"><span class="txt-sub" style="font-size:12px;">號扣款</span></div>' +
              '</div>' +
            '</div>' +
          '</div>';
      }).join('');
    }

    const cardsEl = $('cycleCardsList');
    if (cardsEl) {
      cardsEl.innerHTML = cycleDraftCards.map(function (r, idx) {
        const fullCard = (appData.cards || []).find(function (x) { return normalizeCardKey(x.name) === normalizeCardKey(r.name); });
        const bankObj = cycleDraftBanks.find(function (b) { return b.bank === r.bank; });
        const cDay = bankObj ? bankObj.closingDay : 1;
        const cy = computeCycleInfoClient(todayIso(), r.resetMode, cDay);
        return '' +
          '<div class="cycle-card-item">' +
            '<div style="min-width:0;">' +
              '<div class="txt-main" style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(r.name) + '</div>' +
              '<div class="txt-muted" style="font-size:10.5px;margin-top:2px;">' + esc(r.bank) + ' · 本期 ' + esc(cy.label) + '（剩 ' + cy.daysToSettle + ' 天）</div>' +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
              '<div class="cycle-mode-btns">' +
                '<button type="button" class="cycle-mode-btn' + (r.resetMode === 'calendar' ? ' active' : '') + '" data-cycle-card-idx="' + idx + '" data-mode="calendar">日曆月</button>' +
                '<button type="button" class="cycle-mode-btn' + (r.resetMode === 'statement' ? ' active' : '') + '" data-cycle-card-idx="' + idx + '" data-mode="statement">結帳日</button>' +
              '</div>' +
              (fullCard && Number(fullCard.spent) > 0 ? '<button type="button" class="mini-btn" data-force-settle="' + esc(r.name) + '" title="提前手動結算歸零此卡">結算</button>' : '') +
            '</div>' +
          '</div>';
      }).join('');
    }
  }

  function renderSettlementsHistory() {
    const list = Array.isArray(appData.settlements) ? appData.settlements : [];
    const cntEl = $('settlementsCountText');
    if (cntEl) cntEl.textContent = '共 ' + list.length + ' 筆歷史結算';
    const box = $('settlementsList');
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<div class="empty-ledger" style="grid-column:1 / -1;">尚無歷史結算紀錄。每當任何一張卡到達結算日隔天，系統就會自動把該期總額歸檔在這裡！</div>';
      return;
    }
    box.innerHTML = list.map(function (st) {
      const strip = getBankStripClass(st.bank, st.cardName);
      return '' +
        '<div class="settlement-card ' + strip + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div>' +
              '<div class="txt-main" style="font-size:13.5px;font-weight:700;">' + esc(st.cardName) + '</div>' +
              '<div class="txt-muted" style="font-size:11px;margin-top:2px;">' + esc(st.bank) + ' · ' + esc(st.cycleLabel) + '（' + esc(st.resetMode) + '）</div>' +
            '</div>' +
            '<span class="badge badge-emerald tabular">' + (st.txCount ? (st.txCount + ' 筆') : '結算') + '</span>' +
          '</div>' +
          '<div class="tabular txt-sub" style="margin-top:8px;font-size:13px;">' +
            '台幣帳戶 <strong class="txt-main mono">NT$ ' + fmtNum(st.twdAccountTotal) + '</strong>' +
            (st.jpyAccountTotal > 0 ? (' ｜ 日幣帳戶 <strong class="txt-emerald mono">¥' + fmtNum(st.jpyAccountTotal) + '</strong>') : '') +
          '</div>' +
          '<div class="txt-muted" style="margin-top:4px;font-size:10.5px;">結算時間：' + esc(st.settledAt) + ' · 總額折合 NT$' + fmtNum(st.totalTwd) + '</div>' +
        '</div>';
    }).join('');
  }

  function findMatchedCardForSub(subCardText) {
    const cards = appData.cards || [];
    const target = normalizeCardKey(subCardText || '');
    if (!target) return null;
    return cards.find(function (c) {
      const ck = normalizeCardKey(c.name);
      return ck === target || target.indexOf(ck) >= 0 || ck.indexOf(target) >= 0;
    }) || null;
  }

  function isSubLoggedThisCycle(s) {
    const activeLedger = (appData.ledger || []).filter(function (t) { return t.status === '本期'; });
    const itemTitle = String(s.item || '').split('(')[0].trim();
    const normItem = normalizeMerchantKey(itemTitle);
    const matchedCard = findMatchedCardForSub(s.card);
    return activeLedger.some(function (tx) {
      const sameTitle = normalizeMerchantKey(tx.merchant).indexOf(normItem) >= 0
        || normItem.indexOf(normalizeMerchantKey(tx.merchant)) >= 0;
      if (!sameTitle) return false;
      if (!matchedCard) return true;
      return normalizeCardKey(tx.cardName) === normalizeCardKey(matchedCard.name);
    });
  }

  function renderSubscriptions() {
    const subs = appData.subscriptions || [];
    $('subsHeaderTitle').textContent = '🔁 固定扣款、訂閱與分期（共 ' + subs.length + ' 筆）';
    $('subscriptionsList').innerHTML = subs.map(function (s, idx) {
      const strip = getBankStripClass('', s.card);
      const tag = s.isInstallment
        ? '<span class="badge badge-rose">分期</span>'
        : (s.isAnnual ? '<span class="badge badge-indigo">年繳</span>' : '<span class="badge badge-emerald">月扣</span>');
      const rateBadge = s.rateText
        ? '<span class="badge badge-gold">' + esc(s.rateText) + '</span>'
        : '';
      const logged = isSubLoggedThisCycle(s);
      const loggedBadge = logged
        ? '<span class="badge badge-emerald">✓ 本期已入帳</span>'
        : '';

      return '' +
        '<div class="sub-item-card ' + strip + '">' +
          '<div class="sub-top">' +
            '<div>' +
              '<div class="badge-row">' + tag + rateBadge + loggedBadge + '</div>' +
              '<div class="sub-name">' + esc(s.item) + '</div>' +
            '</div>' +
            '<div class="sub-amt mono">' + esc(s.amountText) + '</div>' +
          '</div>' +
          '<div class="sub-meta">💳 <strong>' + esc(s.card) + '</strong>' + (s.benefit ? (' · ' + esc(s.benefit)) : '') + '</div>' +
          (s.note ? '<div class="sub-note">' + esc(s.note) + '</div>' : '') +
          '<div class="sub-actions-row">' +
            '<span class="' + (logged ? 'txt-emerald' : 'txt-muted') + '" style="font-size:10.5px;">' +
              (logged ? '已計入本期卡費' : '可單獨加入本期卡費') +
            '</span>' +
            '<div class="sub-actions-btns">' +
              '<button type="button" data-sub-add-tx="' + idx + '" class="mini-btn mini-btn-gold">＋ 加入卡費</button>' +
              '<button type="button" data-sub-edit="' + idx + '" class="mini-btn">✏️ 調整</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  function addSingleSubToTx(idx) {
    const subs = appData.subscriptions || [];
    const s = subs[idx];
    if (!s) return;
    const matchedCard = findMatchedCardForSub(s.card);
    const itemTitle = String(s.item || '').split('(')[0].trim();
    // 若年繳則嘗試從 amountText 抓數字，月扣/分期直接用 monthlyEst
    let amt = Math.round(Number(s.monthlyEst) || 0);
    if (!amt && s.amountText) {
      const m = String(s.amountText).replace(/,/g, '').match(/\d+/);
      if (m) amt = parseInt(m[0], 10) || 0;
    }
    openTxModal({
      cardName: matchedCard ? matchedCard.name : '',
      merchant: itemTitle,
      amount: amt,
      currency: 'TWD',
      note: s.isInstallment ? '固定分期扣款' : (s.isAnnual ? '固定年繳扣款' : '固定月扣')
    });
  }

  async function importMonthlySubscriptions() {
    const subs = (appData.subscriptions || []).filter(function (s) {
      return !s.isAnnual && Number(s.monthlyEst) > 0;
    });
    const toAdd = [];
    const today = todayIso();
    subs.forEach(function (s) {
      const matchedCard = findMatchedCardForSub(s.card);
      if (!matchedCard) return;
      if (isSubLoggedThisCycle(s)) return;
      const itemTitle = String(s.item || '').split('(')[0].trim();
      toAdd.push({
        date: today,
        cardName: matchedCard.name,
        merchant: itemTitle,
        currency: 'TWD',
        origAmount: Math.round(Number(s.monthlyEst)),
        amountTwd: Math.round(Number(s.monthlyEst)),
        payAccount: '台幣帳戶',
        note: '固定月扣帶入'
      });
    });

    if (toAdd.length === 0) {
      showToast('本期固定月扣／分期都已經記在帳本裡囉 ✓');
      return;
    }

    const total = toAdd.reduce(function (acc, x) { return acc + x.amountTwd; }, 0);
    const preview = toAdd.map(function (x) { return '・' + x.merchant + '（' + x.cardName + '）$' + fmtNum(x.amountTwd); }).join('\n');
    if (!window.confirm('即將帶入 ' + toAdd.length + ' 筆本月固定扣款（合計 $' + fmtNum(total) + '）：\n\n' + preview + '\n\n確定寫入試算表？')) return;

    showToast('正在寫入固定扣款至試算表...');
    try {
      const res = await apiPost('add_tx_batch', { items: toAdd });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ 已帶入 ' + res.addedCount + ' 筆固定扣款並更新各卡已刷！');
      } else {
        showToast((res && res.error) || '寫入失敗（請確認已部署 Code.gs v5.1）');
      }
    } catch (err) {
      showToast('寫入失敗：' + String(err.message || err));
    }
  }

  /* ==================== 新增 / 編輯固定訂閱彈窗 (#subModal) ==================== */

  function populateSubCardSelect(selectedCardText) {
    const sel = $('subCardSelect');
    if (!sel) return;
    const cards = (appData.cards || []).filter(function (c) { return c.cardState !== '已剪卡'; });
    const matched = findMatchedCardForSub(selectedCardText);
    const matchedName = matched ? matched.name : '';
    let html = cards.map(function (c) {
      const isSel = matchedName ? (c.name === matchedName) : false;
      return '<option value="' + esc(c.name) + '"' + (isSel ? ' selected' : '') + '>' + esc(c.name + ' (' + c.bank.replace(/銀行/g, '') + ')') + '</option>';
    }).join('');
    if (selectedCardText && !matchedName) {
      html = '<option value="' + esc(selectedCardText) + '" selected>' + esc(selectedCardText) + '</option>' + html;
    }
    sel.innerHTML = html;
  }

  function setSubTypeUI(type, autoUpdateText) {
    subEditingType = (type === 'installment' || type === 'annual') ? type : 'monthly';
    $('subTypeMonthly').classList.toggle('active', subEditingType === 'monthly');
    $('subTypeInstallment').classList.toggle('active', subEditingType === 'installment');
    $('subTypeAnnual').classList.toggle('active', subEditingType === 'annual');
    if (autoUpdateText) syncSubAmountText();
  }

  function syncSubAmountText() {
    const num = Math.round(parseFloat(($('subAmountNumInput') && $('subAmountNumInput').value) || '0') || 0);
    if (num <= 0) return;
    const suffix = subEditingType === 'annual' ? ' 元 / 年' : ' 元 / 月';
    $('subAmountTextInput').value = fmtNum(num) + suffix;
  }

  function openSubModal(idx) {
    const subs = appData.subscriptions || [];
    const isEdit = typeof idx === 'number' && idx >= 0 && subs[idx];
    const s = isEdit ? subs[idx] : null;
    subEditingRowIndex = s ? (Number(s.rowIndex) || 0) : 0;

    $('subModalTitle').textContent = s ? '✏️ 調整固定訂閱項目' : '＋ 新增固定訂閱／分期';
    $('subSaveBtn').textContent = s ? '✓ 儲存修改至試算表' : '✓ 新增訂閱至試算表';
    $('subDeleteBtn').classList.toggle('hidden', !subEditingRowIndex);

    $('subItemInput').value = s ? (s.item || '') : '';
    const initType = s ? (s.isInstallment ? 'installment' : (s.isAnnual ? 'annual' : 'monthly')) : 'monthly';
    setSubTypeUI(initType, false);

    let initNum = s ? (Number(s.monthlyEst) || 0) : 0;
    if (!initNum && s && s.amountText) {
      const m = String(s.amountText).replace(/,/g, '').match(/\d+/);
      if (m) initNum = parseInt(m[0], 10) || 0;
    }
    $('subAmountNumInput').value = initNum > 0 ? String(Math.round(initNum)) : '';
    $('subAmountTextInput').value = s ? (s.amountText || '') : '';
    populateSubCardSelect(s ? s.card : '');
    $('subRateInput').value = s ? (s.rateText || '') : '';
    $('subBenefitInput').value = s ? (s.benefit || '') : '';
    $('subNoteInput').value = s ? (s.note || '') : '';

    $('subModal').classList.remove('hidden');
    setTimeout(function () { $('subItemInput').focus(); }, 60);
  }

  function closeSubModal() {
    $('subModal').classList.add('hidden');
    subEditingRowIndex = 0;
  }

  async function submitSubModal() {
    let item = ($('subItemInput').value || '').trim();
    let amountText = ($('subAmountTextInput').value || '').trim();
    const amtNum = Math.round(parseFloat($('subAmountNumInput').value) || 0);
    const card = ($('subCardSelect').value || '').trim();
    const rateText = ($('subRateInput').value || '').trim();
    let benefit = ($('subBenefitInput').value || '').trim();
    const note = ($('subNoteInput').value || '').trim();

    if (!item) {
      showToast('請輸入訂閱／固定扣款項目名稱');
      $('subItemInput').focus();
      return;
    }
    if (!amountText && amtNum > 0) {
      amountText = fmtNum(amtNum) + (subEditingType === 'annual' ? ' 元 / 年' : ' 元 / 月');
    }
    if (!amountText) {
      showToast('請輸入金額數字或金額文字');
      $('subAmountNumInput').focus();
      return;
    }
    if (subEditingType === 'installment' && item.indexOf('分期') < 0 && benefit.indexOf('分期') < 0) {
      benefit = benefit ? ('分期 · ' + benefit) : '固定分期扣款';
    }
    if (subEditingType === 'annual' && amountText.indexOf('年') < 0) {
      amountText += ' / 年';
    }

    const btn = $('subSaveBtn');
    btn.disabled = true;
    btn.textContent = '寫入試算表中...';
    try {
      const res = await apiPost('save_subscription', {
        rowIndex: subEditingRowIndex,
        item: item,
        amountText: amountText,
        card: card,
        rateText: rateText,
        benefit: benefit,
        note: note
      });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '已儲存訂閱'));
        closeSubModal();
      } else {
        showToast((res && res.error) || '儲存失敗（請先部署新版 Code.gs v5.1）', 3600);
      }
    } catch (err) {
      showToast('連線失敗：' + String(err.message || err));
    } finally {
      btn.disabled = false;
      btn.textContent = subEditingRowIndex ? '✓ 儲存修改至試算表' : '✓ 新增訂閱至試算表';
    }
  }

  async function deleteSubModal() {
    if (!subEditingRowIndex) return;
    if (!window.confirm('確定要從試算表刪除這筆固定訂閱項目？（不會影響右側其他卡片資料）')) return;
    const btn = $('subDeleteBtn');
    btn.disabled = true;
    btn.textContent = '刪除中...';
    try {
      const res = await apiPost('delete_subscription', { rowIndex: subEditingRowIndex });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '已刪除訂閱'));
        closeSubModal();
      } else {
        showToast((res && res.error) || '刪除失敗（請先部署新版 Code.gs v5.1）', 3600);
      }
    } catch (err) {
      showToast('刪除失敗：' + String(err.message || err));
    } finally {
      btn.disabled = false;
      btn.textContent = '刪除';
    }
  }

  async function saveCycleSettings() {
    if (!cycleDraftBanks || !cycleDraftCards) return;
    const btn = $('saveCycleSettingsBtn');
    if (btn) { btn.disabled = true; btn.textContent = '儲存中...'; }
    try {
      const res = await apiPost('save_cycle_settings', {
        banks: cycleDraftBanks,
        cards: cycleDraftCards.map(function (r) { return { name: r.name, resetMode: r.resetMode }; })
      });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '已儲存結算設定'));
      } else {
        showToast((res && res.error) || '儲存失敗（請確認已部署 Code.gs v5.1）');
      }
    } catch (err) {
      showToast('儲存失敗：' + String(err.message || err));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '✓ 儲存結算設定至試算表'; }
    }
  }

  async function runManualSettlement(forceCardName) {
    if (forceCardName) {
      if (!window.confirm('確定要立刻結算「' + forceCardName + '」本期已刷並歸檔至歷史結算？')) return;
    }
    const btn = $('runSettlementNowBtn');
    if (btn && !forceCardName) { btn.disabled = true; btn.textContent = '結算檢查中...'; }
    try {
      const res = await apiPost('run_settlement', { cardName: forceCardName || '' });
      if (res && res.ok) {
        if (res.settledCards && res.settledCards.length) {
          res.settledCards.forEach(function (nm) { manualFullSet.delete(normalizeCardKey(nm)); });
          saveManualFull();
        }
        if (res.data) applyFreshData(res.data);
        showToast('✓ ' + (res.message || '結算檢查完成'), 3600);
      } else {
        showToast((res && res.error) || '結算失敗（請確認已部署 Code.gs v5.1）');
      }
    } catch (err) {
      showToast('結算失敗：' + String(err.message || err));
    } finally {
      if (btn && !forceCardName) { btn.disabled = false; btn.textContent = '⚡ 立即檢查結算'; }
    }
  }

  /* ==================== 快速記帳 / 編輯消費彈窗 (#txModal) ==================== */

  function populateTxCardSelect(selectedName) {
    const sel = $('txCardSelect');
    if (!sel) return;
    const cards = (appData.cards || []).filter(function (c) { return c.cardState !== '已剪卡'; });
    const targetNorm = normalizeCardKey(selectedName || '');
    sel.innerHTML = cards.map(function (c) {
      const isSel = targetNorm && (normalizeCardKey(c.name) === targetNorm || normalizeCardKey(c.name).indexOf(targetNorm) >= 0 || targetNorm.indexOf(normalizeCardKey(c.name)) >= 0);
      const tag = isDualJpyCard(c) ? ' [雙幣日圓]' : '';
      const fullTag = (Number(c.cap) > 0 && Number(c.spent) >= Number(c.cap)) ? ' [已滿]' : '';
      return '<option value="' + esc(c.name) + '"' + (isSel ? ' selected' : '') + '>' + esc(c.name + ' (' + c.bank.replace(/銀行/g, '') + ')' + tag + fullTag) + '</option>';
    }).join('');
  }

  function renderTxQuickAmtRow() {
    const row = $('txQuickAmtRow');
    if (!row) return;
    const steps = txCurrency === 'JPY'
      ? [{ label: '+1,000', delta: 1000 }, { label: '+5,000', delta: 5000 }, { label: '+1萬', delta: 10000 }]
      : [{ label: '+100', delta: 100 }, { label: '+500', delta: 500 }, { label: '+1,000', delta: 1000 }];
    row.innerHTML = steps.map(function (s) {
      return '<button type="button" class="tx-qamt-btn tabular" data-tx-qamt="' + s.delta + '">' + s.label + '</button>';
    }).join('') + '<button type="button" class="tx-qamt-btn" data-tx-qamt="0">清除</button>';
  }

  function renderTxMemoryChips() {
    const sec = $('txMemorySection');
    const box = $('txMemoryChips');
    if (!sec || !box) return;
    const all = buildTxMemoryList();
    const frequent = all.filter(function (m) { return (Number(m.count) || 0) >= 2; });
    const list = (frequent.length >= 2 ? frequent : all).slice(0, 4);
    if (!list.length) {
      sec.classList.add('hidden');
      return;
    }
    const headSpan = sec.querySelector('.tx-mem-head span');
    if (headSpan) {
      headSpan.textContent = frequent.length >= 2
        ? '⚡ 最常刷記憶快選（點一下帶入）'
        : '⚡ 常用記憶快選（點一下帶入）';
    }
    box.innerHTML = list.map(function (m) {
      const amtStr = m.currency === 'JPY' ? ('¥' + fmtNum(m.origAmount)) : ('$' + fmtNum(m.origAmount));
      const shortCard = getShortCardLabel(m.cardName);
      const freqTag = (Number(m.count) || 0) >= 2 ? (' ×' + m.count) : '';
      return '<button type="button" class="tx-mem-chip" data-tx-mem-key="' + esc(m.key) + '">' +
        '<span>' + esc(m.merchant) + '</span>' +
        (m.origAmount > 0 ? ('<span class="mem-amt tabular">' + amtStr + freqTag + '</span>') : '') +
        (shortCard ? ('<span class="mem-card">' + esc(shortCard) + '</span>') : '') +
      '</button>';
    }).join('');
    sec.classList.remove('hidden');
  }

  function hideTxMerchantSuggest() {
    const box = $('txMerchantSuggest');
    if (box) box.classList.add('hidden');
  }

  function renderTxMerchantSuggest(query) {
    const box = $('txMerchantSuggest');
    if (!box) return;
    const q = String(query || '').trim().toLowerCase();
    // 沒打字時不主動彈出下拉選單，避免擋住下方欄位與上方快選重複
    if (!q) {
      box.classList.add('hidden');
      return;
    }
    const memList = buildTxMemoryList();
    // 把尚未在記憶裡的固定訂閱也納入搜尋建議
    const memKeys = new Set(memList.map(function (m) { return m.key; }));
    const subItems = (appData.subscriptions || []).map(function (s) {
      const title = String(s.item || '').split('(')[0].trim();
      const matchedCard = findMatchedCardForSub(s.card);
      return {
        key: normalizeMerchantKey(title),
        merchant: title,
        cardName: matchedCard ? matchedCard.name : s.card,
        currency: 'TWD',
        origAmount: Math.round(Number(s.monthlyEst) || 0),
        payAccount: '台幣帳戶',
        note: '固定扣款',
        count: 0,
        source: 'sub'
      };
    }).filter(function (x) { return x.key && !memKeys.has(x.key); });

    const all = memList.concat(subItems);
    const matches = all.filter(function (m) {
      return m.merchant.toLowerCase().indexOf(q) >= 0 || (m.cardName || '').toLowerCase().indexOf(q) >= 0;
    }).slice(0, 4);

    if (!matches.length) {
      box.classList.add('hidden');
      return;
    }

    box.innerHTML = matches.map(function (m) {
      const amtStr = m.origAmount > 0 ? (m.currency === 'JPY' ? ('¥' + fmtNum(m.origAmount)) : ('NT$ ' + fmtNum(m.origAmount))) : '';
      const badge = m.source === 'sub' ? '🔁 訂閱' : (m.count > 1 ? ('⚡ ' + m.count + '次') : '⚡ 上次');
      return '<button type="button" class="tx-suggest-item" data-suggest-mem="' + esc(m.key) + '">' +
        '<div style="min-width:0;">' +
          '<div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(m.merchant) + '</div>' +
          '<div class="tx-suggest-sub">' + esc(m.cardName || '') + (m.note ? (' · ' + esc(m.note)) : '') + '</div>' +
        '</div>' +
        '<div style="text-align:right;flex-shrink:0;" class="tabular">' +
          '<div style="font-size:12px;font-weight:700;color:#FDE68A;">' + esc(amtStr) + '</div>' +
          '<div style="font-size:10px;color:#94A3B8;">' + badge + '</div>' +
        '</div>' +
      '</button>';
    }).join('');
    box.classList.remove('hidden');
  }

  function findMemoryByKey(key) {
    if (!key) return null;
    const hit = buildTxMemoryList().find(function (m) { return m.key === key; });
    if (hit) return hit;
    const sub = (appData.subscriptions || []).find(function (s) {
      return normalizeMerchantKey(String(s.item || '').split('(')[0].trim()) === key;
    });
    if (!sub) return null;
    const mc = findMatchedCardForSub(sub.card);
    return {
      key: key,
      merchant: String(sub.item || '').split('(')[0].trim(),
      cardName: mc ? mc.name : '',
      currency: 'TWD',
      origAmount: Math.round(Number(sub.monthlyEst) || 0),
      payAccount: '台幣帳戶',
      note: '固定扣款'
    };
  }

  function showTxMemoryAppliedBar(html) {
    const bar = $('txMemoryAppliedBar');
    if (!bar) return;
    if (!html) {
      bar.classList.add('hidden');
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = html;
    bar.classList.remove('hidden');
  }

  function applyTxMemoryEntry(entry, opts) {
    if (!entry) return;
    const o = opts || {};
    $('txMerchantInput').value = entry.merchant || '';
    if (entry.cardName) populateTxCardSelect(entry.cardName);
    setTxCurrencyUI(entry.currency || 'TWD', !entry.payAccount);
    if (entry.payAccount) setTxPayAccountUI(entry.payAccount);
    if (entry.origAmount > 0 && (!o.keepAmount || !$('txAmountInput').value)) {
      $('txAmountInput').value = String(Math.round(entry.origAmount));
    }
    if (entry.note && (!o.keepNote || !$('txNoteInput').value)) {
      $('txNoteInput').value = entry.note;
    }
    hideTxMerchantSuggest();
    const amtLabel = entry.origAmount > 0 ? (entry.currency === 'JPY' ? ('¥' + fmtNum(entry.origAmount)) : ('$' + fmtNum(entry.origAmount))) : '';
    showTxMemoryAppliedBar(
      '<span>⚡ 已套用記憶：' + esc(entry.cardName || '預設卡') + (amtLabel ? (' · ' + amtLabel) : '') + '</span>' +
      '<span style="font-size:10px;opacity:0.85;">金額不同可直接修改</span>'
    );
    updateTxModalHints();
  }

  function checkExactMerchantMemoryOnInput() {
    const raw = ($('txMerchantInput').value || '').trim();
    const key = normalizeMerchantKey(raw);
    if (!key) {
      showTxMemoryAppliedBar('');
      return;
    }
    const entry = findMemoryByKey(key);
    if (!entry) {
      showTxMemoryAppliedBar('');
      return;
    }
    const amtLabel = entry.origAmount > 0 ? (entry.currency === 'JPY' ? ('¥' + fmtNum(entry.origAmount)) : ('$' + fmtNum(entry.origAmount))) : '';
    showTxMemoryAppliedBar(
      '<span>💡 記憶命中「' + esc(entry.merchant) + '」：' + esc(entry.cardName || '') + (amtLabel ? (' · ' + amtLabel) : '') + '</span>' +
      '<button type="button" class="mini-btn mini-btn-gold" style="padding:2px 8px;font-size:10.5px;" data-apply-mem-key="' + esc(entry.key) + '">一鍵套用</button>'
    );
  }

  function setTxCurrencyUI(curr, autoAccount) {
    txCurrency = curr === 'JPY' ? 'JPY' : 'TWD';
    $('txCurrTwd').classList.toggle('active', txCurrency === 'TWD');
    $('txCurrJpy').classList.toggle('active', txCurrency === 'JPY');
    $('txAmountLabel').textContent = txCurrency === 'JPY' ? '消費金額 (¥ 日幣)' : '消費金額 (NT$ 台幣)';
    renderTxQuickAmtRow();

    if (autoAccount) {
      const cardName = $('txCardSelect') ? $('txCardSelect').value : '';
      const card = (appData.cards || []).find(function (c) { return c.name === cardName; });
      if (txCurrency === 'JPY' && isDualJpyCard(card)) {
        setTxPayAccountUI('日幣帳戶');
      } else {
        setTxPayAccountUI('台幣帳戶');
      }
    }
    updateTxModalHints();
  }

  function setTxPayAccountUI(acct) {
    txPayAccount = acct === '日幣帳戶' ? '日幣帳戶' : '台幣帳戶';
    $('txAcctTwd').classList.toggle('active', txPayAccount === '台幣帳戶');
    $('txAcctJpy').classList.toggle('active', txPayAccount === '日幣帳戶');
    updateTxModalHints();
  }

  function renderTxQuotaAlert(card, amountTwd) {
    const box = $('txQuotaAlert');
    if (!box) return;
    if (!card || !(Number(card.cap) > 0)) {
      box.classList.add('hidden');
      return;
    }
    const cap = Number(card.cap);
    const currentSpent = Number(card.spent) || 0;
    const baseSpent = (txEditingId && normalizeCardKey(txEditingOrigCard) === normalizeCardKey(card.name))
      ? Math.max(0, currentSpent - txEditingOrigTwd)
      : currentSpent;
    const projected = baseSpent + Math.max(0, amountTwd);
    const pct = Math.round((projected / cap) * 100);
    const barW = Math.min(100, Math.max(0, pct));

    if (projected >= cap) {
      const over = Math.max(0, projected - cap);
      const fillColor = '#FB7185';
      box.className = 'tx-alert-box is-danger tabular';
      box.innerHTML =
        '<div><strong>🚨 回饋額度已滿！</strong>' +
          (amountTwd > 0 ? ('記完這筆累計 <strong>$' + fmtNum(projected) + '</strong>') : ('目前已刷 <strong>$' + fmtNum(currentSpent) + '</strong>')) +
          ' / 上限 $' + fmtNum(cap) +
          (over > 0 ? ('（超出 <strong>$' + fmtNum(over) + '</strong>）') : '（已達 100% 上限）') +
          '，超出部分可能降為基本回饋，建議換卡刷！' +
        '</div>' +
        '<div class="tx-quota-bar"><div class="tx-quota-fill" style="width:100%;background:' + fillColor + ';"></div></div>';
      box.classList.remove('hidden');
    } else if (pct >= 85) {
      const rem = Math.max(0, cap - projected);
      box.className = 'tx-alert-box is-warn tabular';
      box.innerHTML =
        '<div><strong>⚠️ 回饋額度即將滿額（' + pct + '%）</strong>：' +
          '記完這筆累計 $' + fmtNum(projected) + ' / $' + fmtNum(cap) + '，僅剩 <strong>$' + fmtNum(rem) + '</strong>' +
        '</div>' +
        '<div class="tx-quota-bar"><div class="tx-quota-fill" style="width:' + barW + '%;background:#F5B942;"></div></div>';
      box.classList.remove('hidden');
    } else if (amountTwd > 0) {
      const rem = Math.max(0, cap - projected);
      box.className = 'tx-alert-box is-ok tabular';
      box.innerHTML =
        '<div>✓ 額度安全：記完這筆累計 $' + fmtNum(projected) + ' / $' + fmtNum(cap) + '（剩餘 $' + fmtNum(rem) + '，' + pct + '%）</div>' +
        '<div class="tx-quota-bar"><div class="tx-quota-fill" style="width:' + barW + '%;background:#34D399;"></div></div>';
      box.classList.remove('hidden');
    } else {
      box.classList.add('hidden');
    }
  }

  function renderTxDuplicateAlert(merchant, origAmount, amountTwd, date) {
    const box = $('txDuplicateAlert');
    if (!box) return;
    const dupes = findDuplicateTxMatches({
      merchant: merchant,
      currency: txCurrency,
      origAmount: origAmount,
      amountTwd: amountTwd,
      date: date,
      excludeId: txEditingId
    });
    if (!dupes.length) {
      box.classList.add('hidden');
      return;
    }
    const rowsHtml = dupes.map(function (d) {
      const amtStr = d.currency === 'JPY' ? ('¥' + fmtNum(d.origAmount)) : ('NT$ ' + fmtNum(d.amountTwd));
      return '<div>・' + esc(d.date) + '｜' + esc(d.cardName) + '｜' + esc(d.merchant) + ' <strong>' + amtStr + '</strong></div>';
    }).join('');
    box.innerHTML = '<div><strong>⚠️ 提醒：已存在相同項目與金額的紀錄，避免重複輸入！</strong></div>' + rowsHtml;
    box.classList.remove('hidden');
  }

  function updateTxModalHints() {
    const cardName = $('txCardSelect') ? $('txCardSelect').value : '';
    const card = (appData.cards || []).find(function (c) { return c.name === cardName; });
    const cycleHint = $('txCardCycleHint');
    if (cycleHint && card) {
      const meta = getCardCycleMeta(card);
      cycleHint.textContent = '週期：' + meta.label + '（剩 ' + meta.daysToSettle + ' 天結算）· 目前已刷 $' + fmtNum(card.spent) + ' / 上限 $' + fmtNum(card.cap)
        + (isDualJpyCard(card) ? ' · 支援日幣帳戶扣款' : '');
    }
    const convEl = $('txConvertHint');
    const origAmt = Math.round(parseFloat(($('txAmountInput') && $('txAmountInput').value) || '0') || 0);
    const rate = Number(appData.jpyRate) || 4.8683;
    const amountTwd = txCurrency === 'JPY' ? Math.round(origAmt / rate) : origAmt;
    if (convEl) {
      if (txCurrency === 'JPY' && origAmt > 0) {
        convEl.textContent = '≈ NT$ ' + fmtNum(amountTwd) + '（匯率 ' + rate.toFixed(4) + '，' + (txPayAccount === '日幣帳戶' ? '將計入日幣帳戶應備' : '以台幣帳單請款') + '）';
      } else {
        convEl.textContent = '';
      }
    }
    renderTxQuotaAlert(card, amountTwd);
    const merchant = ($('txMerchantInput') && $('txMerchantInput').value || '').trim();
    const date = ($('txDateInput') && $('txDateInput').value) || todayIso();
    renderTxDuplicateAlert(merchant, origAmt, amountTwd, date);
  }

  function openTxModal(opts) {
    const o = opts || {};
    txEditingId = o.id || '';
    txEditingOrigTwd = txEditingId ? Math.round(Number(o.origAmountTwd != null ? o.origAmountTwd : o.amount) || 0) : 0;
    txEditingOrigCard = txEditingId ? String(o.cardName || '') : '';
    $('txModalTitle').textContent = txEditingId ? '✏️ 編輯消費紀錄' : '＋ 快速記一筆消費';
    $('txSaveBtn').textContent = txEditingId ? '✓ 儲存修改並重算試算表' : '✓ 記帳並同步試算表';
    $('txDeleteBtn').classList.toggle('hidden', !txEditingId);

    renderTxMemoryChips();
    hideTxMerchantSuggest();
    showTxMemoryAppliedBar('');

    populateTxCardSelect(o.cardName || '');
    $('txDateInput').value = o.date || todayIso();
    $('txMerchantInput').value = o.merchant || '';
    $('txNoteInput').value = o.note || '';
    $('txAmountInput').value = o.amount > 0 ? String(Math.round(o.amount)) : '';

    const wantCurr = o.currency === 'JPY' ? 'JPY' : 'TWD';
    setTxCurrencyUI(wantCurr, !o.payAccount);
    if (o.payAccount) setTxPayAccountUI(o.payAccount);

    $('txModal').classList.remove('hidden');
    if ($('txMerchantInput').value && !$('txAmountInput').value) {
      setTimeout(function () { $('txAmountInput').focus(); }, 60);
    }
  }

  window.openCardQuickTx = function (opts) {
    openTxModal(opts || {});
  };

  function closeTxModal() {
    $('txModal').classList.add('hidden');
    hideTxMerchantSuggest();
    txEditingId = '';
    txEditingOrigTwd = 0;
    txEditingOrigCard = '';
  }

  async function submitTxModal() {
    const cardName = ($('txCardSelect').value || '').trim();
    const origAmount = Math.round(parseFloat($('txAmountInput').value) || 0);
    const date = $('txDateInput').value || todayIso();
    const merchant = ($('txMerchantInput').value || '').trim() || '一般消費';
    const note = ($('txNoteInput').value || '').trim();
    const rate = Number(appData.jpyRate) || 4.8683;
    const amountTwd = txCurrency === 'JPY' ? Math.round(origAmount / rate) : origAmount;

    if (!cardName || origAmount <= 0) {
      showToast('請選擇卡片並輸入大於 0 的消費金額');
      return;
    }

    // 重複輸入雙重確認防呆
    if (!txEditingId) {
      const dupes = findDuplicateTxMatches({
        merchant: merchant,
        currency: txCurrency,
        origAmount: origAmount,
        amountTwd: amountTwd,
        date: date,
        excludeId: ''
      });
      if (dupes.length > 0) {
        const d = dupes[0];
        const amtStr = d.currency === 'JPY' ? ('¥' + fmtNum(d.origAmount)) : ('NT$ ' + fmtNum(d.amountTwd));
        const okDup = window.confirm(
          '⚠️ 偵測到重複消費！\n\n' +
          '帳本中已有相同項目與金額：\n' +
          '・' + d.date + '｜' + d.cardName + '｜' + d.merchant + ' ' + amtStr + '\n\n' +
          '確定沒有重複輸入，仍要再記這筆嗎？'
        );
        if (!okDup) return;
      }
    }

    const prevCard = (appData.cards || []).find(function (c) { return c.name === cardName; });
    const wasFullBefore = Boolean(prevCard && Number(prevCard.cap) > 0 && Number(prevCard.spent) >= Number(prevCard.cap));

    const btn = $('txSaveBtn');
    btn.disabled = true;
    btn.textContent = '寫入試算表中...';

    try {
      const payload = {
        id: txEditingId,
        date: date,
        cardName: cardName,
        merchant: merchant,
        currency: txCurrency,
        origAmount: origAmount,
        amountTwd: amountTwd,
        payAccount: txPayAccount,
        note: note
      };
      const action = txEditingId ? 'update_tx' : 'add_tx';
      const res = await apiPost(action, payload);
      if (res && res.ok) {
        rememberTxEntry(payload);
        if (res.data) applyFreshData(res.data);
        const amtLabel = txCurrency === 'JPY' ? ('¥' + fmtNum(origAmount) + '（約 $' + fmtNum(amountTwd) + '）') : ('$' + fmtNum(amountTwd));

        const updatedCard = (appData.cards || []).find(function (c) { return c.name === cardName; });
        const isFullNow = Boolean(updatedCard && Number(updatedCard.cap) > 0 && Number(updatedCard.spent) >= Number(updatedCard.cap));
        if (isFullNow) {
          capAlertDismissed = false;
          renderCapAlertStrip();
          showToast('🚨 已記帳！提醒：「' + cardName + '」本期已刷 $' + fmtNum(updatedCard.spent) + ' 已達回饋上限 $' + fmtNum(updatedCard.cap) + '，下次建議換卡！', 5200);
          if (!wasFullBefore && window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
            window.XiaoaiEmbed.emitAction('card_cap_full', {
              cardName: cardName,
              spent: updatedCard.spent,
              cap: updatedCard.cap,
              mood: 'surprised'
            });
          }
        } else {
          showToast((txEditingId ? '✓ 已更新記帳：' : '✓ 已記帳並同步試算表：') + cardName + ' ' + amtLabel);
        }

        if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
          window.XiaoaiEmbed.emitAction('tx_logged', {
            cardName: cardName,
            merchant: merchant,
            amountTwd: amountTwd,
            currency: txCurrency,
            mood: 'happy',
            affectionDelta: 1
          });
        }
        closeTxModal();
      } else {
        showToast((res && res.error) || '記帳失敗（請先部署新版 card/gas/Code.gs v5.1）', 3600);
      }
    } catch (err) {
      showToast('連線失敗：' + String(err.message || err));
    } finally {
      btn.disabled = false;
      btn.textContent = txEditingId ? '✓ 儲存修改並重算試算表' : '✓ 記帳並同步試算表';
    }
  }

  async function deleteTxModal() {
    if (!txEditingId) return;
    if (!window.confirm('確定要刪除這筆消費紀錄？刪除後會自動重算該卡試算表已刷金額。')) return;
    const btn = $('txDeleteBtn');
    btn.disabled = true;
    btn.textContent = '刪除中...';
    try {
      const res = await apiPost('delete_tx', { id: txEditingId });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ 已刪除紀錄並重算試算表額度');
        closeTxModal();
      } else {
        showToast((res && res.error) || '刪除失敗');
      }
    } catch (err) {
      showToast('刪除失敗：' + String(err.message || err));
    } finally {
      btn.disabled = false;
      btn.textContent = '刪除';
    }
  }

  /* ==================== Tab 4: 全卡總覽 + 2027 AI 權益健檢 ==================== */

  function renderAllFilters() {
    $('allFilterChips').innerHTML = ALL_FILTERS.map(function (f) {
      const isAct = activeAllFilter === f.id;
      return '<button type="button" data-all-filter="' + f.id + '" class="chip-btn ' + (isAct ? 'active' : '') + '">' + esc(f.label) + '</button>';
    }).join('');
  }

  function renderAllCards() {
    const cards = appData.cards || [];
    const activeList = cards.filter(function (c) { return c.cardState === '使用中'; });
    const fullList = cards.filter(function (c) { return isActiveCard(c.cardState) && isManuallyFull(c.name); });
    const expList = cards.filter(function (c) {
      if (!isActiveCard(c.cardState)) return false;
      const info = getExpiryInfo(c.expiry);
      return info && info.type !== 'ok';
    });
    const totalSpent = cards.reduce(function (acc, c) { return acc + (Number(c.spent) || 0); }, 0);

    $('statActiveCount').textContent = String(activeList.length);
    $('statFullCount').textContent = String(fullList.length);
    $('statExpiryCount').textContent = String(expList.length);
    $('statTotalSpent').textContent = '$' + fmtNum(totalSpent);

    const container = $('allCardsList');

    if (activeAllFilter === 'other') {
      const others = appData.otherCards || [];
      if (!others.length) {
        container.innerHTML = '<div class="panel txt-muted" style="text-align:center;font-size:12px;">試算表《所有卡片》中目前沒有其他備用卡</div>';
        return;
      }
      container.innerHTML = others.map(function (o) {
        return '' +
          '<div class="card ' + getBankStripClass(o.bank, o.name) + '">' +
            '<div class="card-head">' +
              '<div>' +
                '<div class="badge-row"><span class="badge badge-slate">未列主力 / 備用</span></div>' +
                '<div class="card-name-row"><span class="card-name">' + esc(o.name) + '</span><span class="card-bank">' + esc(o.bank) + '</span></div>' +
              '</div>' +
              '<button type="button" data-action="renewal-ai" data-card="' + esc(o.name) + '" class="mini-btn mini-btn-indigo">✨ AI 查新權益</button>' +
            '</div>' +
          '</div>';
      }).join('');
      return;
    }

    let filtered = cards.slice();
    if (activeAllFilter === 'active') filtered = activeList;
    else if (activeAllFilter === 'full') filtered = fullList;
    else if (activeAllFilter === 'expiring') filtered = expList;

    if (filtered.length === 0) {
      container.innerHTML = '<div class="panel txt-muted" style="text-align:center;font-size:12px;">這個分類目前沒有卡片</div>';
      return;
    }

    container.innerHTML = filtered.map(function (c) {
      const full = isManuallyFull(c.name);
      const expInfo = getExpiryInfo(c.expiry);
      const bankStrip = getBankStripClass(c.bank, c.name);
      const stateCls = c.cardState === '使用中' ? 'badge-emerald' : (c.cardState === '評估剪卡' ? 'badge-amber' : 'badge-slate');
      const cyMeta = getCardCycleMeta(c);
      const dualBadge = isDualJpyCard(c) ? '<span class="badge badge-sky">雙幣日圓</span>' : '';
      const spentInfo = getCardCurrentLedger(c.name);
      const detailLabel = spentInfo.count > 0 ? ('已刷 ' + spentInfo.count + ' 筆 · 詳情 ▸') : '詳情 ▸';

      return '' +
        '<div class="card card-compact ' + bankStrip + (!isActiveCard(c.cardState) ? ' card-dimmed' : '') + '" data-open-card="' + esc(c.name) + '" data-detail-ctx="all">' +
          '<div class="card-head">' +
            '<div style="min-width:0;">' +
              '<div class="badge-row">' +
                '<span class="badge ' + stateCls + '">' + esc(c.cardState) + '</span>' +
                dualBadge +
                '<span class="badge badge-slate tabular">剩 ' + cyMeta.daysToSettle + ' 天結算</span>' +
                (expInfo && expInfo.type !== 'ok' ? '<span class="badge ' + (expInfo.type === 'expired' ? 'badge-rose' : 'badge-amber') + '">⚠️ ' + esc(expInfo.text) + '</span>' : '') +
              '</div>' +
              '<div class="card-name-row">' +
                '<span class="card-name">' + esc(c.name) + '</span>' +
                '<span class="card-bank">' + esc(c.bank) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="card-rate-col">' +
              '<div class="txt-gold mono" style="font-size:20px;font-weight:800;line-height:1.05;">' + (c.rateNum ? esc(c.rateNum) + '%' : '—') + '</div>' +
              '<div class="cap-small tabular">上限 $' + fmtNum(c.cap) + '</div>' +
            '</div>' +
          '</div>' +

          '<div class="compact-teaser">' + esc(c.rateText) + '</div>' +
          renderQuotaBarHtml(c) +

          '<div class="card-foot card-foot-compact">' +
            '<div class="foot-actions">' +
              '<button type="button" data-action="add-tx-card" data-card="' + esc(c.name) + '" class="mini-btn mini-btn-gold">＋ 記帳</button>' +
              (full ? '<span class="badge badge-rose">本月已滿</span>' : '') +
            '</div>' +
            '<button type="button" data-action="open-detail" data-card="' + esc(c.name) + '" data-context="all" class="detail-trigger-btn">' + detailLabel + '</button>' +
          '</div>' +
        '</div>';
    }).join('');
  }

  /* ==================== AI 連網查詢（台灣 / 日本 / 2027 健檢 + 一鍵學起來） ==================== */

  function getManualFullNames() {
    return (appData.cards || [])
      .filter(function (c) { return isManuallyFull(c.name); })
      .map(function (c) { return c.name; });
  }

  async function runAiTaiwan() {
    const query = ($('searchInput').value || '').trim();
    const amount = parseFloat($('amountInput').value) || 0;
    if (!query) {
      showToast('請先輸入店家或消費項目，再點 AI 連網快查');
      $('searchInput').focus();
      return;
    }
    pushRecentSearch(query);

    const cardEl = $('aiResultCard');
    const titleEl = $('aiResultTitle');
    const bodyEl = $('aiResultBody');
    const srcEl = $('aiResultSources');
    const learnEl = $('aiLearnBar');
    const btn = $('aiOnlineBtn');

    cardEl.classList.remove('hidden');
    learnEl.classList.add('hidden');
    titleEl.textContent = '✨ AI 正在連網查詢「' + query + '」...';
    bodyEl.textContent = '正在比對你的卡片餘額與最新網路實測，請稍候幾秒...';
    srcEl.innerHTML = '';
    btn.disabled = true;

    try {
      const res = await apiPost('ask_ai', {
        mode: 'tw',
        query: query,
        amount: amount,
        manualFull: getManualFullNames()
      });
      btn.disabled = false;

      if (res && res.ok) {
        const tag = res.usedSearch ? ' · 已連網' : ' · 模型分析';
        titleEl.textContent = '✨ AI 即時建議 · ' + query + tag;
        bodyEl.innerHTML = formatSimpleMarkdown(res.answer || '');
        srcEl.innerHTML = (res.sources || []).map(function (s) {
          return '<a class="ai-src-link" href="' + esc(s.uri) + '" target="_blank" rel="noopener">🔗 ' + esc(s.title) + '</a>';
        }).join('');

        if (res.suggestedLearn && res.suggestedLearn.cardName) {
          const sl = res.suggestedLearn;
          const rateLabel = sl.rate !== null ? (' ' + sl.rate + '%') : '';
          learnEl.innerHTML =
            '<span class="ai-learn-text">💡 記住這家店？下次離線 0.1 秒命中：<strong>' + esc(sl.keyword) + ' → ' + esc(sl.cardName) + esc(rateLabel) + '</strong></span>' +
            '<button type="button" id="confirmLearnBtn" class="mini-btn mini-btn-emerald">＋ 寫入試算表</button>';
          learnEl.classList.remove('hidden');
          $('confirmLearnBtn').onclick = function () {
            saveLearnedKeyword(sl.cardName, sl.keyword, sl.rate, this);
          };
        }
      } else {
        titleEl.textContent = '⚠️ 無法完成 AI 查詢';
        bodyEl.textContent = (res && res.error) ? res.error : '查詢發生未知錯誤，請稍後再試或點「複製問 Gemini ↗」。';
      }
    } catch (err) {
      btn.disabled = false;
      titleEl.textContent = '⚠️ 連線失敗';
      bodyEl.textContent = (err && err.code === 'GAS_LEGACY_HTML')
        ? '請先將新版 card/gas/Code.gs 貼入 Apps Script 並「管理部署作業 → 建立新版本」，即可啟用直連 AI API。'
        : ('無法連線至後端：' + String(err && err.message ? err.message : err));
    }
  }

  async function saveLearnedKeyword(cardName, keyword, rate, btnEl) {
    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '寫入中...';
    }
    try {
      const res = await apiPost('add_keyword', { cardName: cardName, keyword: keyword, rate: rate });
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        showToast('✓ 已將「' + res.entry + '」寫入 ' + res.cardName + '！');
        if (btnEl) btnEl.textContent = '已寫入 ✓';
      } else {
        showToast((res && res.error) || '寫入失敗');
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = '＋ 寫入試算表'; }
      }
    } catch (err) {
      showToast('寫入失敗：' + String(err.message || err));
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = '＋ 寫入試算表'; }
    }
  }

  async function runAiJapan() {
    const query = ($('japanSearchInput').value || '').trim();
    const amount = parseFloat($('jpyAmountInput').value) || 0;
    if (!query) {
      showToast('請先輸入日本店家、PayPay、Suica 或消費項目再查');
      $('japanSearchInput').focus();
      return;
    }

    const cardEl = $('jpAiResultCard');
    const titleEl = $('jpAiResultTitle');
    const bodyEl = $('jpAiResultBody');
    const srcEl = $('jpAiResultSources');
    const btn = $('jpAiOnlineBtn');

    cardEl.classList.remove('hidden');
    titleEl.textContent = '✨ AI 正在連網查日本「' + query + '」...';
    bodyEl.textContent = '正在比對你的 7 張日本卡與最新特店實測...';
    srcEl.innerHTML = '';
    btn.disabled = true;

    try {
      const res = await apiPost('ask_ai', {
        mode: 'jp',
        query: query,
        amount: amount,
        manualFull: getManualFullNames()
      });
      btn.disabled = false;

      if (res && res.ok) {
        titleEl.textContent = '✨ 日本旅遊 AI 建議 · ' + query + (res.usedSearch ? ' · 已連網' : '');
        bodyEl.innerHTML = formatSimpleMarkdown(res.answer || '');
        srcEl.innerHTML = (res.sources || []).map(function (s) {
          return '<a class="ai-src-link" href="' + esc(s.uri) + '" target="_blank" rel="noopener">🔗 ' + esc(s.title) + '</a>';
        }).join('');
      } else {
        titleEl.textContent = '⚠️ 無法完成查詢';
        bodyEl.textContent = (res && res.error) || '查詢失敗，請稍後再試。';
      }
    } catch (err) {
      btn.disabled = false;
      titleEl.textContent = '⚠️ 連線失敗';
      bodyEl.textContent = String(err.message || err);
    }
  }

  async function runAiRenewal(cardName) {
    const nextYear = new Date().getFullYear() + 1;
    $('renewalModal').classList.remove('hidden');
    $('renewalModalTitle').textContent = '✨ ' + cardName + ' · ' + nextYear + ' 權益健檢';
    $('renewalModalBody').textContent = '正在透過 Google 搜尋查詢「' + cardName + '」最新 ' + nextYear + ' 權益公告與變動...';
    $('renewalModalSources').innerHTML = '';

    try {
      const res = await apiPost('ask_ai', {
        mode: 'card_renewal',
        cardName: cardName
      });
      if (res && res.ok) {
        $('renewalModalBody').innerHTML = formatSimpleMarkdown(res.answer || '');
        $('renewalModalSources').innerHTML = (res.sources || []).map(function (s) {
          return '<a class="ai-src-link" href="' + esc(s.uri) + '" target="_blank" rel="noopener">🔗 ' + esc(s.title) + '</a>';
        }).join('');
      } else {
        $('renewalModalBody').textContent = (res && res.error) || '查詢失敗';
      }
    } catch (err) {
      $('renewalModalBody').textContent = '連線失敗：' + String(err.message || err);
    }
  }

  async function runTestAi() {
    const out = $('aiTestResult');
    const btn = $('testAiBtn');
    btn.disabled = true;
    out.textContent = '正在測試 Gemini API 與 Google 搜尋連線...';
    out.style.color = '#94A3B8';
    try {
      const res = await apiPost('test_ai', {});
      btn.disabled = false;
      if (res && res.ok) {
        out.style.color = '#6EE7B7';
        out.textContent = '✓ 連線正常｜模型：' + res.model + '｜Google 連網搜尋：' + (res.usedSearch ? '已啟用' : '未啟用') + '｜耗時 ' + res.latencyMs + 'ms';
      } else {
        out.style.color = '#FDA4AF';
        out.textContent = '✕ 測試失敗：' + ((res && res.error) || '未知錯誤');
      }
    } catch (err) {
      btn.disabled = false;
      out.style.color = '#FDA4AF';
      out.textContent = '✕ 連線錯誤：' + String(err.message || err);
    }
  }

  /* ==================== 懶人批次更新已刷（截圖 / 一句話 + 手動清單） ==================== */

  function openSpendModal(mode) {
    $('spendModal').classList.remove('hidden');
    switchSpendModalTab(mode || 'ai');
  }

  function closeSpendModal() {
    $('spendModal').classList.add('hidden');
  }

  function switchSpendModalTab(tab) {
    const isAi = tab === 'ai';
    $('spendTabAi').classList.toggle('active', isAi);
    $('spendTabManual').classList.toggle('active', !isAi);
    $('spendPaneAi').classList.toggle('hidden', !isAi);
    $('spendPaneManual').classList.toggle('hidden', isAi);
    if (!isAi) renderManualBatchList();
  }

  function renderManualBatchList() {
    const cards = (appData.cards || []).filter(function (c) { return isActiveCard(c.cardState); });
    $('manualBatchList').innerHTML = cards.map(function (c, idx) {
      return '' +
        '<div class="batch-row">' +
          '<div style="min-width:0;">' +
            '<div class="txt-main" style="font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(c.name) + '</div>' +
            '<div class="txt-muted tabular" style="font-size:10.5px;">目前 $' + fmtNum(c.spent) + ' / 上限 $' + fmtNum(c.cap) + '</div>' +
          '</div>' +
          '<input type="number" inputmode="numeric" class="input-num tabular" data-batch-card="' + esc(c.name) + '" data-orig="' + Math.round(Number(c.spent) || 0) + '" value="' + Math.round(Number(c.spent) || 0) + '">' +
          '<button type="button" data-batch-zero="' + idx + '" class="mini-btn" style="padding:7px 0;text-align:center;">0</button>' +
        '</div>';
    }).join('');
  }

  function compressImageFile(file) {
    return new Promise(function (resolve, reject) {
      const reader = new FileReader();
      reader.onerror = function () { reject(new Error('讀取圖片失敗')); };
      reader.onload = function (ev) {
        const img = new Image();
        img.onerror = function () { reject(new Error('圖片格式不支援')); };
        img.onload = function () {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round(h * (maxDim / w)); w = maxDim; }
            else { w = Math.round(w * (maxDim / h)); h = maxDim; }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
          const base64 = dataUrl.split(',')[1] || '';
          resolve({ dataUrl: dataUrl, base64: base64, mimeType: 'image/jpeg' });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function runParseSpendAi() {
    const text = ($('spendTextInput').value || '').trim();
    if (!text && !pendingImageBase64) {
      showToast('請先選一張網銀截圖，或輸入一句話（例：sport 3500、傳說 2800）');
      return;
    }

    const btn = $('runParseSpendBtn');
    btn.disabled = true;
    btn.textContent = '✨ AI 正在辨識中...';
    $('parsedSpendWrap').classList.add('hidden');

    try {
      const res = await apiPost('parse_spend_ai', {
        text: text,
        imageBase64: pendingImageBase64,
        imageMimeType: pendingImageMime
      });
      btn.disabled = false;
      btn.textContent = '✨ 讓 AI 解析並預覽更新';

      if (!res || !res.ok) {
        showToast((res && res.error) || '解析失敗', 3500);
        return;
      }

      parsedSpendItems = Array.isArray(res.updates) ? res.updates : [];
      if (!parsedSpendItems.length) {
        showToast('沒有辨識到對應的信用卡消費，請再補充卡名或金額', 3500);
        return;
      }

      $('parsedSpendSummary').textContent = '✓ ' + (res.summary || ('共解析出 ' + parsedSpendItems.length + ' 張卡，請確認後寫入：'));
      $('parsedSpendList').innerHTML = parsedSpendItems.map(function (it, idx) {
        const modeLbl = it.mode === 'add' ? '累加 +' : (it.mode === 'reset' ? '歸零' : '覆寫為');
        const modeCls = it.mode === 'add' ? 'badge-emerald' : (it.mode === 'reset' ? 'badge-rose' : 'badge-gold');
        return '' +
          '<div class="parsed-row">' +
            '<label style="display:flex;align-items:flex-start;gap:8px;min-width:0;flex:1;cursor:pointer;">' +
              '<input type="checkbox" checked data-parsed-chk="' + idx + '" style="margin-top:3px;">' +
              '<div style="min-width:0;">' +
                '<div class="txt-main" style="font-size:13px;font-weight:700;">' + esc(it.cardName) + ' <span class="badge ' + modeCls + '">' + modeLbl + '</span></div>' +
                '<div class="txt-muted" style="font-size:10.5px;">原已刷 $' + fmtNum(it.currentSpent) + (it.note ? (' · ' + esc(it.note)) : '') + '</div>' +
              '</div>' +
            '</label>' +
            '<input type="number" inputmode="numeric" data-parsed-amt="' + idx + '" value="' + Math.round(it.amount) + '" class="input-num tabular" style="width:92px;flex:none;">' +
          '</div>';
      }).join('');
      $('parsedSpendWrap').classList.remove('hidden');
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '✨ 讓 AI 解析並預覽更新';
      showToast('解析失敗：' + String(err.message || err), 3500);
    }
  }

  async function applyParsedSpend() {
    const updates = [];
    parsedSpendItems.forEach(function (it, idx) {
      const chk = document.querySelector('[data-parsed-chk="' + idx + '"]');
      const amtEl = document.querySelector('[data-parsed-amt="' + idx + '"]');
      if (chk && chk.checked) {
        updates.push({
          cardName: it.cardName,
          mode: it.mode,
          amount: parseFloat(amtEl ? amtEl.value : it.amount) || 0
        });
      }
    });
    if (!updates.length) {
      showToast('請至少勾選一張卡片');
      return;
    }

    const btn = $('applyParsedSpendBtn');
    btn.disabled = true;
    btn.textContent = '寫入試算表中...';
    try {
      const res = await apiPost('update_spent', { updates: updates });
      btn.disabled = false;
      btn.textContent = '✓ 確認寫入試算表';
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        closeSpendModal();
        clearSpendImage();
        $('spendTextInput').value = '';
        $('parsedSpendWrap').classList.add('hidden');
        const updatedCount = res.applied ? res.applied.length : updates.length;
        showToast('✓ 已更新 ' + updatedCount + ' 張卡的本月已刷！');
        if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
          window.XiaoaiEmbed.emitAction('spend_updated', {
            count: updatedCount,
            mood: 'happy',
            affectionDelta: 2
          });
        }
      } else {
        showToast((res && res.error) || '更新失敗');
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '✓ 確認寫入試算表';
      showToast('寫入失敗：' + String(err.message || err));
    }
  }

  async function applyManualBatch() {
    const inputs = document.querySelectorAll('[data-batch-card]');
    const updates = [];
    inputs.forEach(function (inp) {
      const orig = Number(inp.getAttribute('data-orig')) || 0;
      const nextVal = Math.max(0, Math.round(parseFloat(inp.value) || 0));
      if (nextVal !== orig) {
        updates.push({
          cardName: inp.getAttribute('data-batch-card'),
          mode: nextVal === 0 ? 'reset' : 'set',
          amount: nextVal
        });
      }
    });
    if (!updates.length) {
      showToast('沒有任何數字變動');
      return;
    }

    const btn = $('applyManualBatchBtn');
    btn.disabled = true;
    btn.textContent = '寫入試算表中...';
    try {
      const res = await apiPost('update_spent', { updates: updates });
      btn.disabled = false;
      btn.textContent = '✓ 儲存變更至試算表';
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        closeSpendModal();
        showToast('✓ 已儲存 ' + updates.length + ' 張卡的已刷金額！');
      } else {
        showToast((res && res.error) || '儲存失敗');
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '✓ 儲存變更至試算表';
      showToast('儲存失敗：' + String(err.message || err));
    }
  }

  function clearSpendImage() {
    pendingImageBase64 = '';
    $('spendImageInput').value = '';
    $('spendPreviewWrap').classList.add('hidden');
    $('spendImageMeta').textContent = '自動壓縮辨識各卡未出帳/已刷總額';
  }

  /* ==================== 單卡快速修改已刷 Modal ==================== */

  function openQuickEditModal(cardName) {
    const card = (appData.cards || []).find(function (c) { return c.name === cardName; });
    if (!card) return;
    quickEditCardName = card.name;
    quickEditMode = 'set';
    $('quickEditTitle').textContent = '更新「' + card.name + '」已刷';
    $('quickEditMeta').textContent = '目前試算表已刷：NT$ ' + fmtNum(card.spent) + ' ／ 上限 NT$ ' + fmtNum(card.cap) + '（剩餘 $' + fmtNum(card.remaining) + '）';
    $('qeModeSet').classList.add('active');
    $('qeModeAdd').classList.remove('active');
    $('qeAmountLabel').textContent = '覆寫為目前本月大概已刷總額 (NT$)';
    $('qeAmountInput').value = Math.round(Number(card.spent) || 0);
    $('quickEditModal').classList.remove('hidden');
    setTimeout(function () { $('qeAmountInput').focus(); $('qeAmountInput').select(); }, 50);
  }

  function closeQuickEditModal() {
    $('quickEditModal').classList.add('hidden');
  }

  async function submitQuickEdit(forceReset) {
    const amt = forceReset ? 0 : (parseFloat($('qeAmountInput').value) || 0);
    const mode = forceReset ? 'reset' : quickEditMode;
    const btn = $('qeSaveBtn');
    btn.disabled = true;
    btn.textContent = '寫入中...';

    try {
      const res = await apiPost('update_spent', {
        updates: [{ cardName: quickEditCardName, mode: mode, amount: amt }]
      });
      btn.disabled = false;
      btn.textContent = '✓ 寫入試算表';
      if (res && res.ok) {
        if (res.data) applyFreshData(res.data);
        closeQuickEditModal();
        showToast(forceReset ? ('✓ 已將 ' + quickEditCardName + ' 歸零') : ('✓ 已更新 ' + quickEditCardName + ' 已刷金額'));
      } else {
        showToast((res && res.error) || '更新失敗');
      }
    } catch (err) {
      btn.disabled = false;
      btn.textContent = '✓ 寫入試算表';
      showToast('更新失敗：' + String(err.message || err));
    }
  }

  /* ==================== 外部連結與複製問 Gemini ==================== */

  function buildGoogleSearchUrl(q) {
    return HTTPS + 'www.google.com/search?q=' + encodeURIComponent(q);
  }

  function openWebSearchCard(bank, name) {
    const yr = new Date().getFullYear();
    const q = (bank ? bank + ' ' : '') + name + ' ' + yr + ' ' + (yr + 1) + ' 權益 回饋 上限';
    window.open(buildGoogleSearchUrl(q), '_blank', 'noopener');
  }

  function openWebSearchGeneral() {
    const term = ($('searchInput').value || '').trim();
    const yr = new Date().getFullYear();
    const q = term
      ? (term + ' 刷哪張卡 ' + yr + ' 永豐 玉山 中信 星展 回饋')
      : ('台灣信用卡 回饋 推薦 ' + yr + ' 永豐 玉山 中信 星展');
    window.open(buildGoogleSearchUrl(q), '_blank', 'noopener');
  }

  function askGeminiDirect() {
    const term = ($('searchInput').value || '').trim();
    const amt = parseFloat($('amountInput').value) || 0;
    const activeNames = (appData.cards || [])
      .filter(function (c) { return isActiveCard(c.cardState); })
      .map(function (c) { return c.name; })
      .join('、');

    const prompt = term
      ? ('我現在要在「' + term + '」消費' + (amt > 0 ? ('約 NT$ ' + fmtNum(amt)) : '') + '，請幫我上網查最新實測，從我目前持有的信用卡（' + activeNames + '）中推薦最划算的一張，並提醒有沒有排除回饋或需登錄。')
      : ('請幫我上網查最新台灣信用卡權益，檢視我目前持有的卡片（' + activeNames + '）近期有沒有回饋改動或需要注意的新活動。');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(prompt).then(function () {
        showToast('已複製提問，開啟 Gemini 後貼上即可！');
      }).catch(function () {
        showToast('正在開啟 Gemini...');
      });
    } else {
      showToast('正在開啟 Gemini...');
    }
    window.open(HTTPS + 'gemini.google.com/app', '_blank', 'noopener');
  }

  function copyGeminiCardUpdatePrompt() {
    const cards = appData.cards || [];
    const cardSummary = cards.map(function (c, i) {
      return (i + 1) + '. ' + c.bank + '｜' + c.name + '｜狀態:' + c.cardState + '｜回饋:' + c.rateText + '｜上限:$' + fmtNum(c.cap) + '｜到期:' + (c.expiry || '未填');
    }).join('\n');
    const prompt = [
      '請幫我上網查最新台灣信用卡權益公告，並協助我更新 Google 試算表《帳單明細》與《日本刷卡建議》（以下為我目前卡片現況）：',
      '',
      cardSummary,
      '',
      '【更新規則（請嚴格對齊以下試算表欄位，方便我直接貼上，保留原本已刷金額 F 欄）】',
      '1. 工作表《帳單明細》欄位（A～P 欄，共 16 欄）：',
      '   A銀行 | B卡片名稱 | C主力通路 | D回饋率說明 | E月刷上限(數字) | F當月已刷(留空勿蓋) | G剩餘額度(保留公式) | H額度狀態(保留公式) | I扣繳與結算說明 | J權益到期日(YYYY/MM/DD) | K備註 | L卡片狀態(使用中/評估剪卡/已冷凍/已剪卡) | M最高回饋數字(純數字) | N關鍵字與加碼(逗號分隔，可寫 店名@回饋數字) | O保底定位 | P課金定位',
      '2. 工作表《日本刷卡建議》欄位（A～J 欄，共 10 欄）：',
      '   A優先順序 | B信用卡名稱 | C國外/日本回饋率 | D建議上限(TWD) | E日圓上限(保留公式) | F實質淨回饋說明 | G適用情境 | H實質淨回饋率(%) | I適用日本場景(逗號分隔) | J卡片狀態',
      '3. 若有新增卡片請直接排在最後一列；若要剪卡/冷凍，請把 L 欄改為「已剪卡」或「已冷凍」即可，不要刪除歷史列。',
      '',
      '這次我想處理的變動是：（在這裡寫你要新辦哪張卡、剪哪張卡，或請它全面健檢最新年度權益）'
    ].join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(prompt).then(function () {
        showToast('✨ 已複製給 Gemini 的換卡／權益更新指令！直接貼給 Gemini 即可', 3600);
      }).catch(function () {
        showToast('無法自動複製，請允許剪貼簿權限');
      });
    } else {
      showToast('目前瀏覽器不支援自動複製');
    }
  }

  /* ==================== 導覽與整體渲染 ==================== */

  function switchTab(tab) {
    if (['picker', 'japan', 'bills', 'all'].indexOf(tab) < 0) return;
    currentTab = tab;
    ['picker', 'japan', 'bills', 'all'].forEach(function (t) {
      const panel = $('panel-' + t);
      if (panel) panel.classList.toggle('hidden', t !== tab);
    });
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === tab);
    });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function updateSyncMeta() {
    const el = $('syncMeta');
    const activeCnt = (appData.cards || []).filter(function (c) { return isActiveCard(c.cardState); }).length;
    if (appData.syncedAt) {
      el.textContent = activeCnt + ' 張卡 · 同步 ' + appData.syncedAt;
    } else {
      el.textContent = activeCnt + ' 張卡 · 離線基準 ' + (appData.sheetUpdatedAt || '最新');
    }
  }

  /* ==================== Card Detail Sheet（卡片詳情與本期已刷明細） ==================== */
  let detailModalCardName = '';
  let detailModalContext = '';

  function findCardByName(cardName) {
    const target = normalizeCardKey(cardName || '');
    if (!target) return null;
    const list = appData.cards || [];
    return list.find(function (c) { return normalizeCardKey(c.name) === target; })
      || list.find(function (c) {
        const k = normalizeCardKey(c.name);
        return k && (k.indexOf(target) >= 0 || target.indexOf(k) >= 0);
      })
      || null;
  }

  function findJapanCardByName(cardName) {
    const target = normalizeCardKey(cardName || '');
    if (!target) return null;
    const list = appData.japanCards || [];
    return list.find(function (c) { return normalizeCardKey(c.name) === target; })
      || list.find(function (c) {
        const k = normalizeCardKey(c.name);
        return k && (k.indexOf(target) >= 0 || target.indexOf(k) >= 0);
      })
      || null;
  }

  function getCardCurrentLedger(cardName) {
    const target = normalizeCardKey(cardName || '');
    const ledger = Array.isArray(appData.ledger) ? appData.ledger : [];
    const list = ledger.filter(function (t) {
      if (t.status !== '本期') return false;
      const k = normalizeCardKey(t.cardName || '');
      if (!k || !target) return false;
      return k === target || k.indexOf(target) >= 0 || target.indexOf(k) >= 0;
    });
    list.sort(function (a, b) {
      const da = String(a.date || '');
      const db = String(b.date || '');
      if (db !== da) return db.localeCompare(da);
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
    let twdTotal = 0;
    let jpyTotal = 0;
    list.forEach(function (t) {
      if (t.payAccount === '日幣帳戶') jpyTotal += Number(t.origAmount) || 0;
      else twdTotal += Number(t.amountTwd) || 0;
    });
    return { list: list, count: list.length, twdTotal: twdTotal, jpyTotal: jpyTotal };
  }

  function openCardDetailModal(cardName, ctx) {
    if (!cardName) return;
    detailModalCardName = cardName;
    detailModalContext = ctx || '';
    renderCardDetailModal();
    const modal = $('cardDetailModal');
    if (modal) modal.classList.remove('hidden');
  }

  function closeCardDetailModal() {
    detailModalCardName = '';
    detailModalContext = '';
    const modal = $('cardDetailModal');
    if (modal) modal.classList.add('hidden');
  }

  function renderCardDetailModal() {
    const box = $('cardDetailContent');
    if (!box || !detailModalCardName) return;

    const card = findCardByName(detailModalCardName);
    const jpCard = findJapanCardByName(detailModalCardName);
    const displayName = (card && card.name) || (jpCard && jpCard.name) || detailModalCardName;
    const bank = (card && card.bank) || '';
    const full = isManuallyFull(displayName);
    const bankStrip = getBankStripClass(bank, displayName);
    const expInfo = card ? getExpiryInfo(card.expiry) : null;
    const cyMeta = card ? getCardCycleMeta(card) : null;
    const spentInfo = getCardCurrentLedger(displayName);
    const nextYear = new Date().getFullYear() + 1;
    const addAction = detailModalContext === 'japan' ? 'add-tx-jp' : 'add-tx-card';

    const badges = [];
    if (full) badges.push('<span class="badge badge-rose">已標記本月滿</span>');
    else if (card && Number(card.cap) > 0 && Number(card.remaining) <= 0) badges.push('<span class="badge badge-amber">試算表參考已滿</span>');
    if (card && isDualJpyCard(card)) badges.push('<span class="badge badge-sky">雙幣日圓</span>');
    if (cyMeta) badges.push('<span class="badge badge-slate tabular">剩 ' + cyMeta.daysToSettle + ' 天結算</span>');
    if (expInfo && expInfo.type !== 'ok') {
      badges.push('<span class="badge ' + (expInfo.type === 'expired' ? 'badge-rose' : 'badge-amber') + '">⚠️ ' + esc(expInfo.text) + '</span>');
    }

    // Current-cycle ledger rows
    let txHtml = '';
    if (spentInfo.count > 0) {
      txHtml = '<div class="detail-tx-list">' + spentInfo.list.map(function (t) {
        const isJpy = t.currency === 'JPY' || t.payAccount === '日幣帳戶';
        const amtLabel = isJpy
          ? ('¥' + fmtNum(t.origAmount || 0) + (t.payAccount === '日幣帳戶' ? '' : (' ≈ $' + fmtNum(t.amountTwd || 0))))
          : ('$' + fmtNum(t.amountTwd || 0));
        const dStr = String(t.date || '').slice(5);
        return '<button type="button" class="detail-tx-row" data-detail-edit-tx="' + esc(t.id) + '">' +
          '<div class="detail-tx-left">' +
            '<span class="detail-tx-date mono">' + esc(dStr || '本期') + '</span>' +
            '<div style="min-width:0;">' +
              '<div class="detail-tx-merchant">' + esc(t.merchant || '未命名消費') + '</div>' +
              (t.note ? '<div class="detail-tx-note">' + esc(t.note) + '</div>' : '') +
            '</div>' +
          '</div>' +
          '<div class="detail-tx-right">' +
            '<span class="detail-tx-amt mono ' + (t.payAccount === '日幣帳戶' ? 'txt-emerald' : 'txt-main') + '">' + esc(amtLabel) + '</span>' +
            '<span class="detail-tx-edit">編輯 ›</span>' +
          '</div>' +
        '</button>';
      }).join('') + '</div>';
    } else {
      const sheetSpent = card ? (Number(card.spent) || 0) : 0;
      txHtml = '<div class="detail-tx-empty">' +
        (sheetSpent > 0
          ? ('試算表本月參考已刷 <strong class="mono">$' + fmtNum(sheetSpent) + '</strong>，目前尚無站內逐筆紀錄；點右上「＋記一筆」後就能在這裡看到每筆消費！')
          : '這張卡本期尚無消費紀錄，點右上「＋記一筆」即可快速記帳並寫入試算表。') +
      '</div>';
    }

    const totalParts = [];
    if (spentInfo.twdTotal > 0) totalParts.push('NT$ ' + fmtNum(spentInfo.twdTotal));
    if (spentInfo.jpyTotal > 0) totalParts.push('¥' + fmtNum(spentInfo.jpyTotal));

    // Japan tags inside detail sheet if this card is in japanCards
    let jpBlockHtml = '';
    if (jpCard) {
      const allTags = String(jpCard.scenes || '').split(/[,，、]/).map(function (s) { return s.trim(); }).filter(Boolean);
      const netRate = Number(jpCard.netRate) || 0;
      jpBlockHtml = '' +
        '<div class="detail-section">' +
          '<div class="detail-sec-head">' +
            '<span class="detail-sec-title">🇯🇵 日本旅遊淨賺與適用店家</span>' +
            '<span class="badge badge-emerald mono">淨賺 ' + netRate.toFixed(1) + '%</span>' +
          '</div>' +
          '<p class="card-desc" style="margin:0 0 6px;">' + esc(jpCard.desc) + '</p>' +
          (allTags.length
            ? ('<div class="store-tags" style="margin-top:4px;">' + allTags.map(function (t) {
                return '<span class="store-tag">' + esc(t) + '</span>';
              }).join('') + '</div>')
            : '') +
        '</div>';
    }

    const rateHeadline = card && card.rateNum
      ? (esc(card.rateNum) + '%')
      : (jpCard ? ('淨賺 ' + (Number(jpCard.netRate) || 0).toFixed(1) + '%') : '—');
    const capHeadline = card && Number(card.cap) > 0
      ? ('上限 $' + fmtNum(card.cap))
      : (jpCard && Number(jpCard.capTwd) > 0 ? ('建議上限 $' + fmtNum(jpCard.capTwd)) : '');

    box.innerHTML = '' +
      '<div class="detail-hero ' + bankStrip + '">' +
        '<div class="detail-hero-top">' +
          '<div style="min-width:0;">' +
            '<div class="detail-hero-bank">' + esc(bank || '信用卡詳情') + '</div>' +
            '<h2 class="detail-hero-name">' + esc(displayName) + '</h2>' +
          '</div>' +
          '<div class="detail-hero-right">' +
            '<div style="text-align:right;">' +
              '<div class="detail-hero-rate mono">' + rateHeadline + '</div>' +
              (capHeadline ? '<div class="cap-small tabular">' + capHeadline + '</div>' : '') +
            '</div>' +
            '<button type="button" data-detail-close class="modal-close" aria-label="關閉">✕</button>' +
          '</div>' +
        '</div>' +
        (badges.length ? '<div class="badge-row" style="margin-top:8px;margin-bottom:0;">' + badges.join('') + '</div>' : '') +
        (card ? renderQuotaBarHtml(card) : '') +
      '</div>' +

      '<div class="detail-section">' +
        '<div class="detail-sec-head">' +
          '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">' +
            '<span class="detail-sec-title">🧾 本期已刷明細 (' + spentInfo.count + ' 筆)</span>' +
            (totalParts.length ? '<span class="detail-sec-sum mono">' + esc(totalParts.join(' · ')) + '</span>' : '') +
          '</div>' +
          '<button type="button" data-action="' + addAction + '" data-card="' + esc(displayName) + '" class="mini-btn mini-btn-gold">＋ 記一筆</button>' +
        '</div>' +
        txHtml +
      '</div>' +

      (card ? (
        '<div class="detail-section">' +
          '<div class="detail-sec-head"><span class="detail-sec-title">📋 回饋規則與主力通路</span></div>' +
          '<div class="rate-pill-box" style="margin-top:0;">' + esc(card.rateText) + '</div>' +
          '<p class="card-desc"><span class="card-desc-lbl">主力通路：</span>' + esc(card.channels) + '</p>' +
          (card.notes ? '<p class="card-note">' + esc(card.notes) + '</p>' : '') +
          (card.gamingRole && card.gamingRole.indexOf('非') !== 0 ? '<div class="txt-indigo" style="font-size:11.5px;margin-top:6px;font-weight:600;">🎮 課金定位：' + esc(card.gamingRole) + '</div>' : '') +
          (card.fallbackRole && card.fallbackRole !== '無' ? '<div class="txt-emerald" style="font-size:11.5px;margin-top:4px;font-weight:600;">🛡️ 保底定位：' + esc(card.fallbackRole) + '</div>' : '') +
          '<div class="detail-meta-line">' +
            '<span>' + esc(card.billingCycle || (cyMeta ? cyMeta.label : '')) + '</span>' +
            (card.expiry ? '<span>權益截止 ' + esc(card.expiry) + '</span>' : '') +
          '</div>' +
        '</div>'
      ) : '') +

      jpBlockHtml +

      '<div class="detail-actions-bar">' +
        '<button type="button" data-action="edit-spent" data-card="' + esc(displayName) + '" class="mini-btn">改已刷</button>' +
        '<button type="button" data-action="toggle-full" data-card="' + esc(displayName) + '" class="mini-btn ' + (full ? 'mini-btn-full' : '') + '">' + (full ? '取消已滿' : '標記已滿') + '</button>' +
        '<button type="button" data-action="renewal-ai" data-card="' + esc(displayName) + '" class="mini-btn mini-btn-indigo">✨ AI ' + nextYear + '</button>' +
        '<button type="button" data-action="web-card" data-bank="' + esc(bank) + '" data-card="' + esc(displayName) + '" class="mini-btn">查權益 ↗</button>' +
      '</div>';
  }

  function renderAllViews() {
    updateSyncMeta();
    updateV5UpgradeBanner();
    renderCapAlertStrip();
    renderRecentChips();
    renderQuickChips();
    renderPicker();
    renderJapanSceneChips();
    renderJapan();
    renderBills();
    renderAllFilters();
    renderAllCards();
    if (detailModalCardName) renderCardDetailModal();
  }

  /* ==================== 事件綁定 ==================== */

  function bindEvents() {
    // Lock screen
    async function tryUnlock() {
      const k = ($('lockKeyInput').value || '').trim();
      if (!k) return;
      const btn = $('lockSubmitBtn');
      btn.disabled = true;
      btn.textContent = '驗證連線中...';
      $('lockErrMsg').textContent = '';
      setAuthKey(k);
      const ok = await syncFromSheet({ overrideKey: k, force: true });
      btn.disabled = false;
      btn.textContent = '進入 App';
      if (ok || getAuthKey()) {
        // 若網路離線但未明確驗證失敗，允許進入查看離線資料
        hideLockScreen();
      }
    }
    $('lockSubmitBtn').addEventListener('click', tryUnlock);
    $('lockKeyInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') tryUnlock(); });

    // Header
    $('syncBtn').addEventListener('click', function () { syncFromSheet({ force: true }); });
    $('openTxBtn').addEventListener('click', function () { openTxModal(); });
    if ($('dismissV5BannerBtn')) {
      $('dismissV5BannerBtn').addEventListener('click', function () {
        v5BannerDismissed = true;
        updateV5UpgradeBanner();
      });
    }
    if ($('capAlertStrip')) {
      $('capAlertStrip').addEventListener('click', function (e) {
        if (e.target.closest('[data-dismiss-cap-strip]')) {
          capAlertDismissed = true;
          renderCapAlertStrip();
          return;
        }
        const markBtn = e.target.closest('[data-cap-mark-full]');
        if (markBtn) {
          toggleManualFull(markBtn.getAttribute('data-cap-mark-full') || '');
        }
      });
    }

    // Top (embed) & Bottom (standalone) nav
    document.querySelectorAll('.nav-btn[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
    });

    // Picker search & chips
    $('searchInput').addEventListener('input', function () {
      activeQuick = '';
      renderQuickChips();
      renderPicker();
      if (recentSaveTimer) clearTimeout(recentSaveTimer);
      const val = ($('searchInput').value || '').trim();
      if (val.length >= 2) {
        recentSaveTimer = setTimeout(function () { pushRecentSearch(val); }, 1400);
      }
    });
    $('searchInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        const val = ($('searchInput').value || '').trim();
        if (val) pushRecentSearch(val);
        $('searchInput').blur();
      }
    });
    $('amountInput').addEventListener('input', renderPicker);
    $('clearSearchBtn').addEventListener('click', function () {
      activeQuick = '';
      $('searchInput').value = '';
      $('amountInput').value = '';
      $('aiResultCard').classList.add('hidden');
      renderQuickChips();
      renderPicker();
    });
    $('clearRecentBtn').addEventListener('click', function () {
      recentSearches = [];
      try { localStorage.removeItem(STORAGE_KEY_RECENT); } catch (_) {}
      renderRecentChips();
    });
    $('aiOnlineBtn').addEventListener('click', runAiTaiwan);
    $('askGeminiBtn').addEventListener('click', askGeminiDirect);
    $('closeAiBtn').addEventListener('click', function () { $('aiResultCard').classList.add('hidden'); });
    $('webSearchGeneralBtn').addEventListener('click', openWebSearchGeneral);
    $('fallbackSearchBtn').addEventListener('click', openWebSearchGeneral);

    $('quickChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-quick]');
      if (!btn) return;
      const q = btn.getAttribute('data-quick');
      if (activeQuick === q) {
        activeQuick = '';
        $('searchInput').value = '';
      } else {
        activeQuick = q;
        $('searchInput').value = q;
      }
      renderQuickChips();
      renderPicker();
    });

    $('recentChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-recent]');
      if (!btn) return;
      activeQuick = '';
      $('searchInput').value = btn.getAttribute('data-recent');
      renderQuickChips();
      renderPicker();
    });

    // Japan controls
    $('jpyRateInput').addEventListener('input', function () {
      const v = parseFloat($('jpyRateInput').value);
      if (v > 0) {
        appData.jpyRate = v;
        renderJapan();
      }
    });
    $('jpyAmountInput').addEventListener('input', renderJapan);
    $('japanSearchInput').addEventListener('input', function () {
      activeJapanScene = 'all';
      renderJapanSceneChips();
      renderJapan();
    });
    $('clearJapanSearchBtn').addEventListener('click', function () {
      $('japanSearchInput').value = '';
      activeJapanScene = 'all';
      renderJapanSceneChips();
      renderJapan();
    });
    $('japanSceneChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-jp-scene]');
      if (!btn) return;
      activeJapanScene = btn.getAttribute('data-jp-scene');
      $('japanSearchInput').value = '';
      renderJapanSceneChips();
      renderJapan();
    });
    $('taxFreeSwitch').addEventListener('click', function () {
      taxFreeOn = !taxFreeOn;
      this.classList.toggle('on', taxFreeOn);
      this.setAttribute('aria-checked', String(taxFreeOn));
      renderJapan();
    });
    document.querySelectorAll('[data-jpy-delta]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        saveLocalJpyCash(localJpyCash + Number(btn.getAttribute('data-jpy-delta')));
        renderJapan();
      });
    });
    $('resetJpyCashBtn').addEventListener('click', function () {
      saveLocalJpyCash(Number(appData.jpyCash) || 41976);
      renderJapan();
      showToast('已重設為試算表日幣餘額');
    });
    $('syncJpyCashBtn').addEventListener('click', async function () {
      const btn = this;
      btn.disabled = true;
      btn.textContent = '同步中';
      try {
        const res = await apiPost('update_jpy_cash', { jpyCash: localJpyCash });
        if (res && res.ok) {
          if (res.data) applyFreshData(res.data);
          publishCardBrief();
          showToast('✓ 已將 ¥' + fmtNum(localJpyCash) + ' 寫回試算表 E1');
          if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
            window.XiaoaiEmbed.emitAction('jpy_cash_updated', {
              jpyCash: localJpyCash,
              mood: 'happy',
              affectionDelta: 1
            });
          }
        } else {
          showToast((res && res.error) || '寫回失敗');
        }
      } catch (err) {
        showToast('寫回失敗：' + String(err.message || err));
      } finally {
        btn.disabled = false;
        btn.textContent = '寫回E1';
      }
    });
    $('jpPayCashBtn').addEventListener('click', function () {
      const rawAmt = Math.max(0, parseFloat($('jpyAmountInput').value) || 0);
      const eff = taxFreeOn ? Math.round(rawAmt / 1.1) : rawAmt;
      if (!eff) return;
      saveLocalJpyCash(localJpyCash - eff);
      renderJapan();
      publishCardBrief();
      showToast('已扣除日幣現金 ¥' + fmtNum(eff) + '（點「寫回E1」可同步回試算表）');
      if (window.XiaoaiEmbed && window.XiaoaiEmbed.emitAction) {
        window.XiaoaiEmbed.emitAction('jpy_cash_updated', {
          jpyCash: localJpyCash,
          deducted: eff,
          mood: 'happy',
          affectionDelta: 1
        });
      }
    });
    $('jpAiOnlineBtn').addEventListener('click', runAiJapan);
    $('closeJpAiBtn').addEventListener('click', function () { $('jpAiResultCard').classList.add('hidden'); });

    // Bills tab (Ledger, Cycles, History, Subscriptions)
    document.querySelectorAll('.subtab-btn[data-bills-sub]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchBillsSub(btn.getAttribute('data-bills-sub'));
      });
    });
    $('billsAddTxBtn').addEventListener('click', function () { openTxModal(); });
    $('billsImportSubsBtn').addEventListener('click', importMonthlySubscriptions);
    $('subsImportBtn').addEventListener('click', importMonthlySubscriptions);
    if ($('subsAddBtn')) {
      $('subsAddBtn').addEventListener('click', function () { openSubModal(-1); });
    }
    if ($('subscriptionsList')) {
      $('subscriptionsList').addEventListener('click', function (e) {
        const addBtn = e.target.closest('[data-sub-add-tx]');
        if (addBtn) {
          addSingleSubToTx(parseInt(addBtn.getAttribute('data-sub-add-tx'), 10));
          return;
        }
        const editBtn = e.target.closest('[data-sub-edit]');
        if (editBtn) {
          openSubModal(parseInt(editBtn.getAttribute('data-sub-edit'), 10));
        }
      });
    }
    $('billsOpenAiBtn').addEventListener('click', function () { openSpendModal('ai'); });
    $('billsOpenManualBtn').addEventListener('click', function () { openSpendModal('manual'); });
    $('saveCycleSettingsBtn').addEventListener('click', saveCycleSettings);
    $('runSettlementNowBtn').addEventListener('click', function () { runManualSettlement(''); });

    $('bankScheduleList').addEventListener('click', function (e) {
      const cardEl = e.target.closest('[data-bank-filter]');
      if (!cardEl) return;
      const bank = cardEl.getAttribute('data-bank-filter') || '';
      ledgerFilterBank = (ledgerFilterBank === bank) ? '' : bank;
      renderBillsLedger();
    });
    $('ledgerFilterChips').addEventListener('click', function (e) {
      const statusBtn = e.target.closest('[data-ledger-status]');
      if (statusBtn) {
        ledgerFilterStatus = statusBtn.getAttribute('data-ledger-status') || '本期';
        renderBillsLedger();
        return;
      }
      if (e.target.closest('[data-ledger-clear-bank]')) {
        ledgerFilterBank = '';
        renderBillsLedger();
      }
    });
    $('ledgerClearFilterBtn').addEventListener('click', function () {
      ledgerFilterBank = '';
      ledgerFilterStatus = '本期';
      renderBillsLedger();
    });
    $('ledgerList').addEventListener('click', function (e) {
      const row = e.target.closest('[data-edit-tx]');
      if (!row) return;
      const id = row.getAttribute('data-edit-tx');
      const tx = (appData.ledger || []).find(function (t) { return t.id === id; });
      if (!tx) return;
      openTxModal({
        id: tx.id,
        cardName: tx.cardName,
        date: tx.date,
        merchant: tx.merchant,
        currency: tx.currency,
        amount: tx.currency === 'JPY' ? tx.origAmount : tx.amountTwd,
        origAmountTwd: tx.amountTwd,
        payAccount: tx.payAccount,
        note: tx.note
      });
    });
    $('cycleBanksList').addEventListener('input', function (e) {
      const inp = e.target.closest('[data-cycle-bank-idx]');
      if (!inp || !cycleDraftBanks) return;
      const idx = parseInt(inp.getAttribute('data-cycle-bank-idx'), 10);
      const field = inp.getAttribute('data-cycle-field');
      const v = Math.max(1, Math.min(31, parseInt(inp.value, 10) || 1));
      if (cycleDraftBanks[idx] && field) {
        cycleDraftBanks[idx][field] = v;
        if (field === 'closingDay') {
          const cardEl = inp.closest('.cycle-bank-card');
          const badge = cardEl && cardEl.querySelector('.badge-sky');
          if (badge) {
            const cy = computeCycleInfoClient(todayIso(), 'statement', v);
            badge.textContent = '本期 ' + cy.label;
          }
        }
      }
    });
    $('cycleBanksList').addEventListener('change', function (e) {
      if (e.target.closest('[data-cycle-bank-idx]')) {
        renderCycleSettings();
      }
    });
    $('cycleCardsList').addEventListener('click', function (e) {
      const modeBtn = e.target.closest('[data-cycle-card-idx]');
      if (modeBtn && cycleDraftCards) {
        const idx = parseInt(modeBtn.getAttribute('data-cycle-card-idx'), 10);
        const mode = modeBtn.getAttribute('data-mode') === 'statement' ? 'statement' : 'calendar';
        if (cycleDraftCards[idx]) {
          cycleDraftCards[idx].resetMode = mode;
          renderCycleSettings();
        }
        return;
      }
      const settleBtn = e.target.closest('[data-force-settle]');
      if (settleBtn) {
        const cardName = settleBtn.getAttribute('data-force-settle') || '';
        if (cardName) runManualSettlement(cardName);
      }
    });

    // All Cards tab & settings
    $('allFilterChips').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-all-filter]');
      if (!btn) return;
      activeAllFilter = btn.getAttribute('data-all-filter');
      renderAllFilters();
      renderAllCards();
    });
    if ($('copyGeminiUpdateBtn')) {
      $('copyGeminiUpdateBtn').addEventListener('click', copyGeminiCardUpdatePrompt);
    }
    $('testAiBtn').addEventListener('click', runTestAi);
    $('clearAllFullBtn').addEventListener('click', function () {
      manualFullSet.clear();
      saveManualFull();
      renderAllViews();
      showToast('已清除所有本月已滿標記');
    });
    $('forceSyncBtn').addEventListener('click', function () { syncFromSheet({ force: true }); });
    $('logoutKeyBtn').addEventListener('click', function () {
      clearAuthKey();
      showLockScreen('已登出，請重新輸入存取暗號');
    });

    // Shared card action dispatcher (used by main card lists and #cardDetailModal)
    function handleCardAction(btn) {
      const action = btn.getAttribute('data-action');
      const card = btn.getAttribute('data-card') || '';
      if (action === 'open-detail') {
        openCardDetailModal(card, btn.getAttribute('data-context') || '');
      } else if (action === 'toggle-full') {
        toggleManualFull(card);
      } else if (action === 'edit-spent') {
        openQuickEditModal(card);
      } else if (action === 'add-tx-picker') {
        openTxModal({
          cardName: card,
          merchant: ($('searchInput').value || '').trim(),
          amount: Math.max(0, parseFloat($('amountInput').value) || 0),
          currency: 'TWD'
        });
      } else if (action === 'add-tx-jp') {
        const rawAmt = Math.max(0, parseFloat($('jpyAmountInput').value) || 0);
        const effAmt = taxFreeOn ? Math.round(rawAmt / 1.1) : rawAmt;
        const jpQ = ($('japanSearchInput').value || '').trim();
        const sceneObj = JAPAN_SCENES.find(function (s) { return s.id === activeJapanScene; });
        const sceneLabel = (activeJapanScene !== 'all' && sceneObj) ? sceneObj.label.replace(/^[^\u4e00-\u9fffA-Za-z]+/, '') : '';
        openTxModal({
          cardName: card,
          merchant: jpQ || sceneLabel || '日本消費',
          amount: effAmt,
          currency: 'JPY',
          note: taxFreeOn ? '免稅 -10%' : ''
        });
      } else if (action === 'add-tx-card') {
        openTxModal({ cardName: card, currency: 'TWD' });
      } else if (action === 'web-card') {
        openWebSearchCard(btn.getAttribute('data-bank') || '', card);
      } else if (action === 'renewal-ai') {
        runAiRenewal(card);
      } else if (action === 'toggle-jp-stores') {
        if (expandedJapanStores.has(card)) expandedJapanStores.delete(card);
        else expandedJapanStores.add(card);
        renderJapan();
      }
    }

    // Card list delegated actions (picker, japan, all) + tap card body to open detail sheet
    document.querySelector('main').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-action]');
      if (btn) {
        handleCardAction(btn);
        return;
      }
      if (e.target.closest('button, a, input, select, textarea, label')) return;
      const cardEl = e.target.closest('[data-open-card]');
      if (cardEl) {
        openCardDetailModal(
          cardEl.getAttribute('data-open-card') || '',
          cardEl.getAttribute('data-detail-ctx') || ''
        );
      }
    });

    // Card Detail Bottom Sheet (#cardDetailModal)
    if ($('cardDetailModal')) {
      $('cardDetailModal').addEventListener('click', function (e) {
        if (e.target === this) {
          closeCardDetailModal();
          return;
        }
        if (e.target.closest('[data-detail-close]')) {
          closeCardDetailModal();
          return;
        }
        const txRow = e.target.closest('[data-detail-edit-tx]');
        if (txRow) {
          const id = txRow.getAttribute('data-detail-edit-tx');
          const tx = (appData.ledger || []).find(function (t) { return t.id === id; });
          if (tx) {
            openTxModal({
              id: tx.id,
              cardName: tx.cardName,
              date: tx.date,
              merchant: tx.merchant,
              currency: tx.currency,
              amount: tx.currency === 'JPY' ? tx.origAmount : tx.amountTwd,
              origAmountTwd: tx.amountTwd,
              payAccount: tx.payAccount,
              note: tx.note
            });
          }
          return;
        }
        const btn = e.target.closest('[data-action]');
        if (btn) {
          handleCardAction(btn);
        }
      });
    }

    // Quick Add / Edit Transaction Modal (#txModal)
    $('closeTxModalBtn').addEventListener('click', closeTxModal);
    $('txModal').addEventListener('click', function (e) { if (e.target === this) closeTxModal(); });
    if ($('txMemoryChips')) {
      $('txMemoryChips').addEventListener('click', function (e) {
        const chip = e.target.closest('[data-tx-mem-key]');
        if (!chip) return;
        const entry = findMemoryByKey(chip.getAttribute('data-tx-mem-key') || '');
        if (entry) applyTxMemoryEntry(entry);
      });
    }
    $('txMerchantInput').addEventListener('focus', function () {
      renderTxMerchantSuggest(this.value);
    });
    $('txMerchantInput').addEventListener('input', function () {
      renderTxMerchantSuggest(this.value);
      checkExactMerchantMemoryOnInput();
      updateTxModalHints();
    });
    $('txMerchantInput').addEventListener('blur', function () {
      setTimeout(hideTxMerchantSuggest, 160);
    });
    if ($('txMerchantSuggest')) {
      $('txMerchantSuggest').addEventListener('mousedown', function (e) {
        const item = e.target.closest('[data-suggest-mem]');
        if (!item) return;
        e.preventDefault();
        const entry = findMemoryByKey(item.getAttribute('data-suggest-mem') || '');
        if (entry) applyTxMemoryEntry(entry);
      });
      $('txMerchantSuggest').addEventListener('click', function (e) {
        const item = e.target.closest('[data-suggest-mem]');
        if (!item) return;
        const entry = findMemoryByKey(item.getAttribute('data-suggest-mem') || '');
        if (entry) applyTxMemoryEntry(entry);
      });
    }
    if ($('txMemoryAppliedBar')) {
      $('txMemoryAppliedBar').addEventListener('click', function (e) {
        const btn = e.target.closest('[data-apply-mem-key]');
        if (!btn) return;
        const entry = findMemoryByKey(btn.getAttribute('data-apply-mem-key') || '');
        if (entry) applyTxMemoryEntry(entry);
      });
    }
    if ($('txQuickAmtRow')) {
      $('txQuickAmtRow').addEventListener('click', function (e) {
        const btn = e.target.closest('[data-tx-qamt]');
        if (!btn) return;
        const delta = parseInt(btn.getAttribute('data-tx-qamt'), 10) || 0;
        if (delta === 0) {
          $('txAmountInput').value = '';
        } else {
          const cur = Math.round(parseFloat($('txAmountInput').value) || 0);
          $('txAmountInput').value = String(cur + delta);
        }
        updateTxModalHints();
      });
    }
    $('txCardSelect').addEventListener('change', function () {
      const card = (appData.cards || []).find(function (c) { return c.name === $('txCardSelect').value; });
      if (txCurrency === 'JPY' && isDualJpyCard(card)) {
        setTxPayAccountUI('日幣帳戶');
      } else if (txCurrency === 'TWD') {
        setTxPayAccountUI('台幣帳戶');
      } else if (!isDualJpyCard(card)) {
        setTxPayAccountUI('台幣帳戶');
      } else {
        updateTxModalHints();
      }
    });
    $('txCurrTwd').addEventListener('click', function () { setTxCurrencyUI('TWD', true); });
    $('txCurrJpy').addEventListener('click', function () { setTxCurrencyUI('JPY', true); });
    $('txAcctTwd').addEventListener('click', function () { setTxPayAccountUI('台幣帳戶'); });
    $('txAcctJpy').addEventListener('click', function () { setTxPayAccountUI('日幣帳戶'); });
    $('txAmountInput').addEventListener('input', updateTxModalHints);
    $('txDateInput').addEventListener('change', updateTxModalHints);
    $('txSaveBtn').addEventListener('click', submitTxModal);
    $('txDeleteBtn').addEventListener('click', deleteTxModal);

    // Add / Edit Subscription Modal (#subModal)
    if ($('subModal')) {
      $('closeSubModalBtn').addEventListener('click', closeSubModal);
      $('subModal').addEventListener('click', function (e) { if (e.target === this) closeSubModal(); });
      $('subTypeMonthly').addEventListener('click', function () { setSubTypeUI('monthly', true); });
      $('subTypeInstallment').addEventListener('click', function () { setSubTypeUI('installment', true); });
      $('subTypeAnnual').addEventListener('click', function () { setSubTypeUI('annual', true); });
      $('subAmountNumInput').addEventListener('input', syncSubAmountText);
      $('subSaveBtn').addEventListener('click', submitSubModal);
      $('subDeleteBtn').addEventListener('click', deleteSubModal);
    }

    // Spend Modal
    $('closeSpendModalBtn').addEventListener('click', closeSpendModal);
    $('spendModal').addEventListener('click', function (e) { if (e.target === this) closeSpendModal(); });
    $('spendTabAi').addEventListener('click', function () { switchSpendModalTab('ai'); });
    $('spendTabManual').addEventListener('click', function () { switchSpendModalTab('manual'); });
    $('spendImageInput').addEventListener('change', async function () {
      const file = this.files && this.files[0];
      if (!file) return;
      $('spendImageMeta').textContent = '壓縮處理圖片中...';
      try {
        const res = await compressImageFile(file);
        pendingImageBase64 = res.base64;
        pendingImageMime = res.mimeType;
        $('spendImagePreview').src = res.dataUrl;
        $('spendPreviewWrap').classList.remove('hidden');
        $('spendImageMeta').textContent = '✓ 已備妥截圖（' + Math.round(res.base64.length * 0.75 / 1024) + ' KB）';
      } catch (err) {
        $('spendImageMeta').textContent = '圖片處理失敗，請換一張試試';
      }
    });
    $('clearSpendImgBtn').addEventListener('click', clearSpendImage);
    $('runParseSpendBtn').addEventListener('click', runParseSpendAi);
    $('applyParsedSpendBtn').addEventListener('click', applyParsedSpend);
    $('applyManualBatchBtn').addEventListener('click', applyManualBatch);
    $('manualBatchList').addEventListener('click', function (e) {
      const btn = e.target.closest('[data-batch-zero]');
      if (!btn) return;
      const row = btn.closest('.batch-row');
      const inp = row && row.querySelector('input');
      if (inp) inp.value = '0';
    });

    // Quick Edit Modal
    $('closeQuickEditBtn').addEventListener('click', closeQuickEditModal);
    $('quickEditModal').addEventListener('click', function (e) { if (e.target === this) closeQuickEditModal(); });
    $('qeModeSet').addEventListener('click', function () {
      quickEditMode = 'set';
      $('qeModeSet').classList.add('active');
      $('qeModeAdd').classList.remove('active');
      $('qeAmountLabel').textContent = '覆寫為目前本月大概已刷總額 (NT$)';
      const c = (appData.cards || []).find(function (x) { return x.name === quickEditCardName; });
      $('qeAmountInput').value = c ? Math.round(Number(c.spent) || 0) : '';
    });
    $('qeModeAdd').addEventListener('click', function () {
      quickEditMode = 'add';
      $('qeModeAdd').classList.add('active');
      $('qeModeSet').classList.remove('active');
      $('qeAmountLabel').textContent = '要累加的新消費金額 (NT$，會接在試算表公式後)';
      $('qeAmountInput').value = '';
      $('qeAmountInput').focus();
    });
    $('qeSaveBtn').addEventListener('click', function () { submitQuickEdit(false); });
    $('qeResetZeroBtn').addEventListener('click', function () { submitQuickEdit(true); });

    // Renewal Modal
    $('closeRenewalModalBtn').addEventListener('click', function () { $('renewalModal').classList.add('hidden'); });
    $('renewalModal').addEventListener('click', function (e) { if (e.target === this) $('renewalModal').classList.add('hidden'); });
  }

  /* ==================== 啟動 ==================== */

  bindEvents();
  const bootParams = new URLSearchParams(location.search);
  const bootQ = (bootParams.get('q') || '').trim();
  if (bootQ && $('searchInput')) {
    $('searchInput').value = bootQ;
  }
  const bootTab = (bootParams.get('tab') || '').trim();
  if (['picker', 'japan', 'bills', 'all'].indexOf(bootTab) >= 0) {
    switchTab(bootTab);
  }
  const bootSub = (bootParams.get('sub') || '').trim();
  if (bootTab === 'bills' && ['ledger', 'cycles', 'history', 'subs'].indexOf(bootSub) >= 0) {
    switchBillsSub(bootSub);
  }
  renderAllViews();

  // 跨分頁即時同步（從小愛主頁快速記帳後自動刷新快取與記憶）
  window.addEventListener('storage', function (e) {
    if (!e || !e.key) return;
    if (e.key === STORAGE_KEY_TX_MEM) {
      txLocalMemory = loadTxLocalMemory();
    } else if (e.key === STORAGE_KEY_CACHE && e.newValue) {
      try {
        const fresh = JSON.parse(e.newValue);
        if (fresh && Array.isArray(fresh.cards)) {
          appData = Object.assign({}, DEFAULT_DATA, fresh);
          cycleDraftBanks = null;
          cycleDraftCards = null;
          renderAllViews();
        }
      } catch (_) {}
    }
  });

  const resetReq = bootParams.get('reset') === '1';
  const wantQuickTx = bootParams.get('quicktx') === '1';
  if (resetReq) {
    clearAuthKey();
    showLockScreen('請輸入新的專屬暗號');
  } else if (!getAuthKey()) {
    const sharedKey = (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) ? window.XiaoaiEmbed.auth.getCandidate() : '';
    if (sharedKey) {
      apiGet('init', {}, sharedKey).then(function (res) {
        if (res && res.ok) {
          setAuthKey(sharedKey);
          hideLockScreen();
          applyFreshData(res);
          showToast('🔓 已自動沿用小愛通行暗號');
          if (wantQuickTx) openTxModal();
        } else {
          showLockScreen('');
        }
      }).catch(function () {
        showLockScreen('');
      });
    } else {
      showLockScreen('');
    }
  } else {
    if (window.XiaoaiEmbed && window.XiaoaiEmbed.auth) {
      window.XiaoaiEmbed.auth.remember(getAuthKey());
    }
    hideLockScreen();
    if (wantQuickTx) openTxModal();
    syncFromSheet();
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }
})();
