const CONFIG_VERSION = 15;
const MATCH_START_SECONDS = -90;
const INITIAL_REMINDER_SECONDS = -55;
const MAX_REMINDER_LATE_SECONDS = 18;
const STORAGE_KEY = "dota2-coach-state-v15";
const LEGACY_STORAGE_KEYS = [
  "dota2-coach-state-v14",
  "dota2-coach-state-v13",
  "dota2-coach-state-v12",
  "dota2-coach-state-v11",
  "dota2-coach-state-v10",
  "dota2-coach-state-v9",
  "dota2-coach-state-v8",
  "dota2-coach-state-v7",
  "dota2-coach-state-v6",
];
const DB_NAME = "dota2-coach-db";
const DB_VERSION = 1;
const VOICE_STORE = "voices";
const OPENDOTA_MATCH_API = "https://api.opendota.com/api/matches/";
const LOCAL_COACH_ORIGIN = "http://127.0.0.1:41234";

const BUNDLED_VOICES = [
  {
    id: "builtin-control-group",
    name: "按 Control + F1 编队",
    type: "audio/wav",
    url: "assets/按 control 加 f1 编队.wav",
    builtin: true,
  },
  {
    id: "builtin-mid-ward",
    name: "中路买假眼",
    type: "audio/wav",
    url: "assets/中路买假眼.wav",
    builtin: true,
  },
  {
    id: "builtin-rune-soon",
    name: "中路神符快要刷新",
    type: "audio/wav",
    url: "assets/中路神符快要刷新.wav",
    builtin: true,
  },
  {
    id: "builtin-rune-spawned",
    name: "中路神符已经刷新",
    type: "audio/wav",
    url: "assets/中路神符已经刷新.wav",
    builtin: true,
  },
  {
    id: "builtin-rune-six-soon",
    name: "中路六分钟神符马上刷新",
    type: "audio/wav",
    url: "assets/中路六分钟神符马上刷新。.wav",
    builtin: true,
  },
  {
    id: "builtin-pull-camp",
    name: "准备拉野",
    type: "audio/wav",
    url: "assets/准备拉野。.wav",
    builtin: true,
  },
  {
    id: "builtin-pull-and-rune",
    name: "准备拉野 + 六分钟神符",
    type: "audio/wav",
    url: "assets/准备拉野！中路六分钟神符马上刷新。.wav",
    builtin: true,
  },
  {
    id: "builtin-lotus",
    name: "莲花马上刷新",
    type: "audio/wav",
    url: "assets/莲花马上刷新.wav",
    builtin: true,
  },
  {
    id: "builtin-lotus-spawned",
    name: "莲花已经刷新",
    type: "audio/wav",
    url: "assets/莲花已经刷新.wav",
    builtin: true,
  },
  {
    id: "builtin-wisdom-soon",
    name: "经验符马上刷新",
    type: "audio/wav",
    url: "assets/经验符马上刷新，请注意！.wav",
    builtin: true,
  },
  {
    id: "builtin-wisdom-spawned",
    name: "经验符已经刷新",
    type: "audio/wav",
    url: "assets/经验符已经刷新.wav",
    builtin: true,
  },
  {
    id: "builtin-bounty-soon",
    name: "赏金符快刷新",
    type: "audio/wav",
    url: "assets/赏金符快刷新.wav",
    builtin: true,
  },
];

// Fallback rules used when opened directly via file:// (overridden by coach-rules.json over HTTP)
const FALLBACK_RULES = {
  version: 11,
  defaultPreset: "chen",
  categories: [
    { id: "hero_alert", name: "本体挨打预警", description: "英雄被打或被控时立刻警报", defaultEnabled: true },
    { id: "lane_pull", name: "控线拉野", description: "对线期小野拉线窗口", defaultEnabled: true },
    { id: "stack", name: "囤双野", description: "53秒拉双野，避让莲花与经验符", defaultEnabled: true },
    { id: "lotus", name: "抢莲花", description: "提前30秒推线 + 提前10秒占池", defaultEnabled: true },
    { id: "wisdom", name: "抢经验符", description: "提前40秒推线 + 提前18秒动身", defaultEnabled: true },
    { id: "rune", name: "赏金 / 河道符", description: "4/8/12赏金与中路神符", defaultEnabled: true },
    { id: "coach_core", name: "陈 / 节奏与GSI体检", description: "编队、魔晶死节点、防脱节与GSI体检", defaultEnabled: true },
  ],
  presets: {
    chen: {
      name: "陈专属",
      subtitle: "前15分钟宝宝囤野 + 莲花/经验符两段式 + 15分魔晶死节点",
      reminders: [
        { seconds: 5, category: "coach_core", message: "按 Ctrl + F1 编队", speakText: "按 Control 加 F1 编队", tip: "顺手把宝宝编好队", voiceId: "builtin-control-group" },
        { seconds: 48, category: "lane_pull", message: "野怪马上刷新，招第一只怪并检查封野眼", speakText: "野怪马上首次刷新，准备招第一只怪并检查封野眼", tip: "01:00 刷野", voiceId: "" },
        { seconds: 70, category: "lane_pull", message: "小野拉线窗口（01:15），看兵线决定拉不拉", speakText: "小野拉线时间快到了，兵线太前就顺手拉一波", tip: "01:15 拉小野控线", voiceId: "" },
        { seconds: 103, category: "stack", message: "宝宝走位囤双野（01:53 拉出）", speakText: "切宝宝走位，准备五十三秒拉双野", tip: "本体压线，宝宝远程囤野", voiceId: "" },
        { seconds: 150, category: "lotus", message: "提前推线！30秒后抢第一朵莲花", speakText: "提前推兵线，三十秒后抢第一朵莲花", tip: "把 02:30 兵线推进塔", voiceId: "" },
        { seconds: 170, category: "lotus", message: "莲花马上刷新，立刻占池", speakText: "莲花马上刷新，立刻占池", tip: "占池吃第一朵莲花", voiceId: "builtin-lotus" },
        { seconds: 223, category: "rune", message: "4分钟赏金符 + 宝宝顺手囤双野", speakText: "赏金符快刷新，顺手用宝宝拉双野", tip: "04:00 赏金与囤野同步", voiceId: "builtin-bounty-soon" },
        { seconds: 283, category: "stack", message: "宝宝囤双野，准备 5 分钟攻城车磨塔", speakText: "宝宝准备拉双野，同时注意五分钟攻城车推进", tip: "05:00 攻城车配合宝宝磨塔", voiceId: "" },
        { seconds: 330, category: "lotus", message: "提前推线！30秒后 6 分钟莲花 + 中路首波功能符", speakText: "提前推线，三十秒后六分钟莲花和中路功能符", tip: "看状态帮中路控 6 分钟符", voiceId: "" },
        { seconds: 350, category: "lotus", message: "莲花马上刷新（同时中路 6 分钟神符）", speakText: "莲花和中路六分钟神符马上刷新", tip: "先占莲花池或帮中路控符", voiceId: "" },
        { seconds: 380, category: "wisdom", message: "40秒后 7 分钟经验符！立刻推线留状态", speakText: "四十秒后七分钟经验符，立刻推线留状态，别去拉野", tip: "战略优先级最高", voiceId: "" },
        { seconds: 402, category: "wisdom", message: "经验符马上刷新！立刻动身占点", speakText: "经验符马上刷新，请注意！立刻动身占点", tip: "留足 3 秒站圈时间", voiceId: "builtin-wisdom-soon" },
        { seconds: 463, category: "rune", message: "8分钟赏金符 + 宝宝顺手囤一波大野", speakText: "赏金符快刷新，宝宝顺手囤一波大野", tip: "08:00 赏金符", voiceId: "builtin-bounty-soon" },
        { seconds: 510, category: "lotus", message: "提前推线！30秒后抢 9 分钟莲花", speakText: "提前推线，三十秒后抢九分钟莲花", tip: "抢线权占莲花池", voiceId: "" },
        { seconds: 530, category: "lotus", message: "莲花马上刷新", speakText: "莲花马上刷新", tip: "吃掉 09:00 莲花", voiceId: "builtin-lotus" },
        { seconds: 583, category: "stack", message: "宝宝囤双野，10分钟攻城车准备拔外塔", speakText: "宝宝准备拉双野，十分钟攻城车到了，准备抱团拔一塔", tip: "拔完一塔喊队友抱团推中", voiceId: "" },
        { seconds: 643, category: "stack", message: "用宝宝帮大哥囤一波远古或大野", speakText: "顺手用宝宝帮大哥囤一波远古或大野", tip: "帮大哥提速发育", voiceId: "" },
        { seconds: 690, category: "lotus", message: "30秒后 12 分钟莲花与赏金符，顺便补假眼", speakText: "三十秒后十二分钟莲花和赏金符，顺便检查假眼库存", tip: "保持进攻视野不断档", voiceId: "" },
        { seconds: 710, category: "lotus", message: "莲花和赏金符马上刷新", speakText: "莲花马上刷新", tip: "收 12:00 莲花和赏金符", voiceId: "builtin-lotus" },
        { seconds: 735, category: "coach_core", message: "进入中期节奏：跟紧核心抱团推塔，别单人深插眼", speakText: "进入十二分钟中期节奏，跟紧核心抱团推塔，别单人深入野区送节奏", tip: "避免 12-17 分钟游走脱节", voiceId: "" },
        { seconds: 763, category: "stack", message: "宝宝顺手囤一波远古野", speakText: "宝宝顺手囤一波远古野", tip: "15分钟魔晶后直接收远古", voiceId: "" },
        { seconds: 800, category: "wisdom", message: "40秒后 14 分钟经验符！同时留 1400 块买魔晶", speakText: "四十秒后十四分钟经验符，立刻提前走位，同时留好一千四买十五分钟魔晶", tip: "提前动身且留够魔晶钱", voiceId: "" },
        { seconds: 822, category: "wisdom", message: "14分钟经验符马上刷新，立刻抢点", speakText: "经验符马上刷新，请注意！立刻抢点", tip: "抢点拉开经验差", voiceId: "builtin-wisdom-soon" },
        { seconds: 870, category: "coach_core", message: "30秒后 15 分钟大节点：准备买魔晶 + 魔方刷新", speakText: "三十秒后十五分钟大节点，准备买魔晶招远古，同时魔方刷新！", tip: "7.42 版本魔方 15:00 刷新", voiceId: "xy-node-15m-chen" },
        { seconds: 895, category: "coach_core", message: "15分钟到！立刻买魔晶招远古黑龙或花岗岩傀儡", speakText: "十五分钟到！立刻买魔晶招远古怪！", tip: "陈中期攻城质变点", voiceId: "xy-chen-shard-15" },
        { seconds: 1225, category: "wisdom", message: "35秒后 21 分钟第三次经验符，提前靠拢", speakText: "三十五秒后二十一分钟经验符，提前靠拢准备抢点。", tip: "21:00 最后一次经验符提醒", voiceId: "xy-wisdom-21m-prep" },
        { seconds: 1242, category: "wisdom", message: "21分钟经验符马上刷新，立刻占点", speakText: "二十一分钟经验符马上刷新，立刻占点！", tip: "抢下第三次经验符", voiceId: "xy-wisdom-21m-now" },
      ],
    },
    support: {
      name: "双辅助 (4/5)",
      subtitle: "通用边路辅助：前15分钟控线拉野 + 囤双野 + 两段式莲花与经验符",
      reminders: [
        { seconds: 5, category: "coach_core", message: "按 Ctrl + F1 编队", speakText: "按 Control 加 F1 编队", tip: "检查出门眼位", voiceId: "builtin-control-group" },
        { seconds: 48, category: "lane_pull", message: "野怪马上刷新，检查封野眼与反眼", speakText: "野怪马上首次刷新，检查封野眼", tip: "01:00 刷野", voiceId: "" },
        { seconds: 70, category: "lane_pull", message: "01:15 小野拉线窗口（看兵线位置）", speakText: "小野拉线窗口快到了", tip: "控线拉小野", voiceId: "" },
        { seconds: 103, category: "stack", message: "准备拉双野（01:53 拉出）", speakText: "准备五十三秒拉双野", tip: "53–55秒拉出刷新框", voiceId: "builtin-pull-camp" },
        { seconds: 150, category: "lotus", message: "提前推线！30秒后抢第一朵莲花", speakText: "提前推线，三十秒后抢第一朵莲花", tip: "把 02:30 兵线推进塔", voiceId: "" },
        { seconds: 170, category: "lotus", message: "莲花马上刷新，立刻占池", speakText: "莲花马上刷新", tip: "占池吃花", voiceId: "builtin-lotus" },
        { seconds: 223, category: "rune", message: "4分钟赏金符 + 顺手拉双野", speakText: "赏金符快刷新，顺手拉一波双野", tip: "赏金与囤野同步", voiceId: "builtin-bounty-soon" },
        { seconds: 325, category: "lotus", message: "提前推线！35秒后 6 分钟莲花 + 中路首波功能符", speakText: "提前推线，准备六分钟莲花和中路首个功能符", tip: "看机会游中控符", voiceId: "" },
        { seconds: 350, category: "lotus", message: "莲花与 6 分钟中路神符马上刷新", speakText: "莲花和中路六分钟神符马上刷新", tip: "抢莲花或控中符", voiceId: "" },
        { seconds: 380, category: "wisdom", message: "40秒后 7 分钟经验符！立刻推线留状态", speakText: "四十秒后七分钟经验符，立刻推线留状态", tip: "放弃拉野全力抢经验", voiceId: "" },
        { seconds: 402, category: "wisdom", message: "经验符马上刷新！立刻动身占点", speakText: "经验符马上刷新，请注意", tip: "提前占位读条 3 秒", voiceId: "builtin-wisdom-soon" },
        { seconds: 510, category: "lotus", message: "提前推线！30秒后抢 9 分钟莲花", speakText: "提前推线，三十秒后抢九分钟莲花", tip: "抢线权", voiceId: "" },
        { seconds: 530, category: "lotus", message: "莲花马上刷新", speakText: "莲花马上刷新", tip: "吃 09:00 莲花", voiceId: "builtin-lotus" },
        { seconds: 583, category: "stack", message: "帮大哥囤野，注意 10 分钟攻城车", speakText: "准备拉野帮大哥囤双野", tip: "53秒囤野", voiceId: "builtin-pull-camp" },
        { seconds: 690, category: "lotus", message: "30秒后 12 分钟莲花 + 赏金符，顺便补假眼", speakText: "三十秒后十二分钟莲花和赏金符，检查假眼", tip: "补进攻视野", voiceId: "" },
        { seconds: 710, category: "lotus", message: "莲花与赏金符马上刷新", speakText: "莲花马上刷新", tip: "收花与赏金", voiceId: "builtin-lotus" },
        { seconds: 800, category: "wisdom", message: "40秒后 14 分钟经验符！提前集合抢点", speakText: "四十秒后十四分钟经验符，提前动身占点", tip: "提前 40 秒走过去", voiceId: "" },
        { seconds: 822, category: "wisdom", message: "14分钟经验符马上刷新，立刻抢点", speakText: "经验符马上刷新，请注意", tip: "站圈抢经验", voiceId: "builtin-wisdom-soon" },
        { seconds: 870, category: "coach_core", message: "30秒后 15 分钟节点：魔晶 + 魔方刷新", speakText: "三十秒后十五分钟节点，魔晶和魔方同时刷新。", tip: "7.42 魔方 15:00 刷新", voiceId: "xy-node-15m-supp" },
        { seconds: 1225, category: "wisdom", message: "35秒后 21 分钟第三次经验符，提前靠拢", speakText: "三十五秒后二十一分钟经验符，提前靠拢准备抢点。", tip: "21:00 最后一次经验符提醒", voiceId: "xy-wisdom-21m-prep" },
        { seconds: 1242, category: "wisdom", message: "21分钟经验符马上刷新，立刻占点", speakText: "二十一分钟经验符马上刷新，立刻占点！", tip: "抢下第三次经验符", voiceId: "xy-wisdom-21m-now" },
      ],
    },
    mid: {
      name: "中路 (2)",
      subtitle: "中路前15分钟：提前推线抢圣水/功能符 + 顺手囤野 + 关键视野",
      reminders: [
        { seconds: 5, category: "coach_core", message: "按 Ctrl + F1 编队", speakText: "按 Control 加 F1 编队", tip: "卡好第一波兵线", voiceId: "builtin-control-group" },
        { seconds: 100, category: "rune", message: "20秒后 2 分钟圣水符，提前推兵线", speakText: "二十秒后两分钟圣水符，提前推兵线", tip: "把兵线推进塔下河道", voiceId: "" },
        { seconds: 112, category: "rune", message: "中路圣水符快要刷新", speakText: "中路神符快要刷新", tip: "抢圣水符顺手拉近点野", voiceId: "builtin-rune-soon" },
        { seconds: 220, category: "rune", message: "20秒后 4 分钟圣水符，推线准备控符", speakText: "二十秒后四分钟圣水符，推线准备控符", tip: "03:53 顺路拉野", voiceId: "" },
        { seconds: 232, category: "rune", message: "中路 4 分钟圣水符快要刷新", speakText: "中路神符快要刷新", tip: "吃符补瓶子准备到 6", voiceId: "builtin-rune-soon" },
        { seconds: 325, category: "coach_core", message: "准备买中路假眼，准备争 6 分钟首个功能符", speakText: "中路买假眼", tip: "运假眼抢视野", voiceId: "builtin-mid-ward" },
        { seconds: 340, category: "rune", message: "20秒后 6 分钟首个功能符！把兵线推进去", speakText: "二十秒后六分钟首个功能符，立刻推线占位", tip: "控到好符直接带节奏", voiceId: "" },
        { seconds: 351, category: "rune", message: "中路六分钟神符马上刷新", speakText: "中路六分钟神符马上刷新", tip: "第一时间吃符", voiceId: "builtin-rune-six-soon" },
        { seconds: 462, category: "rune", message: "18秒后 8 分钟功能符，提前推线", speakText: "中路神符快要刷新", tip: "控 8 分钟符", voiceId: "builtin-rune-soon" },
        { seconds: 582, category: "rune", message: "18秒后 10 分钟功能符 + 攻城车", speakText: "中路神符快要刷新", tip: "控符保中塔", voiceId: "builtin-rune-soon" },
        { seconds: 705, category: "rune", message: "12分钟功能符快要刷新", speakText: "中路神符快要刷新", tip: "带队推塔", voiceId: "builtin-rune-soon" },
        { seconds: 805, category: "wisdom", message: "35秒后 14 分钟经验符，准备带队抢点", speakText: "三十五秒后十四分钟经验符，配合辅助抢点", tip: "中单带队打经验团", voiceId: "" },
      ],
    },
  },
};

const state = {
  rules: FALLBACK_RULES,
  reminders: [],
  categories: {},
  voices: [],
  running: false,
  paused: false,
  alertsEnabled: true,
  elapsedBeforeRun: MATCH_START_SECONDS,
  startedAt: 0,
  firedIds: new Set(),
  editingId: null,
  activePreset: "chen",
  syncTimeSign: -1,
  reminderTimeSign: 1,
  syncDirty: false,
  audioContext: null,
  audioBufferCache: new Map(),
  audioQueue: [],
  audioPlaying: false,
  activeSourceNode: null,
  activeHtmlAudio: null,
  wakeLock: null,
  wakeLockWanted: false,
  toastTimerId: null,
  timerWorker: null,
  fallbackIntervalId: null,
  activeView: "reminder",
  recentAlerts: [],
  // Local Win11 GSI bridge state
  coachApiBase: "",
  coachBackendOnline: false,
  coachPollFailures: 0,
  gsiState: null,
  lastGsiAlertSeq: 0,
  gsiPollTimerId: null,
  // Render diff keys (prevents DOM thrashing!)
  reminderRenderKey: "",
  voiceRenderKey: "",
  voiceSelectRenderKey: "",
  categoryRenderKey: "",
  progressMarkerKey: "",
  upcomingRenderKey: "",
  alertsRenderKey: "",
  // Replay state
  replayUrl: "",
  replayMatchId: "",
  selectedReplayFile: null,
  replayProcessorWorker: null,
};

const elements = {
  toolNavButtons: document.querySelectorAll("[data-view]"),
  toolViewPanels: document.querySelectorAll("[data-view-panel]"),
  modeBadge: document.querySelector("#modeBadge"),
  gsiStrip: document.querySelector("#gsiStrip"),
  gsiDot: document.querySelector("#gsiDot"),
  gsiStatusTitle: document.querySelector("#gsiStatusTitle"),
  gsiStatusDetail: document.querySelector("#gsiStatusDetail"),
  gsiTelemetry: document.querySelector("#gsiTelemetry"),
  gsiHeroPill: document.querySelector("#gsiHeroPill"),
  gsiGoldPill: document.querySelector("#gsiGoldPill"),
  gsiShardPill: document.querySelector("#gsiShardPill"),
  gsiPausePill: document.querySelector("#gsiPausePill"),
  pcAudioSwitchLabel: document.querySelector("#pcAudioSwitchLabel"),
  pcAudioSwitch: document.querySelector("#pcAudioSwitch"),
  pcAudioSwitchText: document.querySelector("#pcAudioSwitchText"),
  overlaySwitchLabel: document.querySelector("#overlaySwitchLabel"),
  overlaySwitch: document.querySelector("#overlaySwitch"),
  overlaySwitchText: document.querySelector("#overlaySwitchText"),
  overlayPositionSelect: document.querySelector("#overlayPositionSelect"),
  testVoiceButton: document.querySelector("#testVoiceButton"),
  simulateChenButton: document.querySelector("#simulateChenButton"),
  presetSubtitle: document.querySelector("#presetSubtitle"),
  presetButtons: document.querySelectorAll("[data-preset]"),
  clock: document.querySelector("#clock"),
  runStatePill: document.querySelector("#runStatePill"),
  nextCountdown: document.querySelector("#nextCountdown"),
  nextTime: document.querySelector("#nextTime"),
  nextCategory: document.querySelector("#nextCategory"),
  nextMessage: document.querySelector("#nextMessage"),
  nextTip: document.querySelector("#nextTip"),
  categoryToggles: document.querySelector("#categoryToggles"),
  progressFill: document.querySelector("#progressFill"),
  progressMarkers: document.querySelector("#progressMarkers"),
  upcomingList: document.querySelector("#upcomingList"),
  manualControlsWrap: document.querySelector("#manualControlsWrap"),
  startButton: document.querySelector("#startButton"),
  pauseButton: document.querySelector("#pauseButton"),
  resetButton: document.querySelector("#resetButton"),
  enabledSwitch: document.querySelector("#enabledSwitch"),
  enabledSwitchLabel: document.querySelector("#enabledSwitchLabel"),
  enabledSwitchText: document.querySelector("#enabledSwitchText"),
  soundButton: document.querySelector("#soundButton"),
  syncAnchorButtons: document.querySelectorAll("[data-sync-anchor]"),
  syncBeforeButton: document.querySelector("#syncBeforeButton"),
  syncAfterButton: document.querySelector("#syncAfterButton"),
  syncMinuteInput: document.querySelector("#syncMinuteInput"),
  syncSecondInput: document.querySelector("#syncSecondInput"),
  syncTimeButton: document.querySelector("#syncTimeButton"),
  syncStepButtons: document.querySelectorAll("[data-sync-step]"),
  recentAlertsList: document.querySelector("#recentAlertsList"),
  alertCountHint: document.querySelector("#alertCountHint"),
  editorDrawer: document.querySelector("#editorDrawer"),
  reminderList: document.querySelector("#reminderList"),
  reminderForm: document.querySelector("#reminderForm"),
  timeInput: document.querySelector("#timeInput"),
  reminderBeforeButton: document.querySelector("#reminderBeforeButton"),
  reminderAfterButton: document.querySelector("#reminderAfterButton"),
  reminderMinuteInput: document.querySelector("#reminderMinuteInput"),
  reminderSecondInput: document.querySelector("#reminderSecondInput"),
  reminderQuickButtons: document.querySelectorAll("[data-reminder-time]"),
  reminderStepButtons: document.querySelectorAll("[data-reminder-step]"),
  messageInput: document.querySelector("#messageInput"),
  categorySelect: document.querySelector("#categorySelect"),
  voiceSelect: document.querySelector("#voiceSelect"),
  reminderEnabledInput: document.querySelector("#reminderEnabledInput"),
  saveReminderButton: document.querySelector("#saveReminderButton"),
  resetDefaultsButton: document.querySelector("#resetDefaultsButton"),
  toast: document.querySelector("#toast"),
  toastKicker: document.querySelector("#toastKicker"),
  toastMessage: document.querySelector("#toastMessage"),
  dismissToastButton: document.querySelector("#dismissToastButton"),
  importVoicesButton: document.querySelector("#importVoicesButton"),
  voiceFileInput: document.querySelector("#voiceFileInput"),
  voiceList: document.querySelector("#voiceList"),
  exportConfigButton: document.querySelector("#exportConfigButton"),
  importConfigButton: document.querySelector("#importConfigButton"),
  configFileInput: document.querySelector("#configFileInput"),
  replayForm: document.querySelector("#replayForm"),
  matchIdInput: document.querySelector("#matchIdInput"),
  lookupReplayButton: document.querySelector("#lookupReplayButton"),
  manualReplayForm: document.querySelector("#manualReplayForm"),
  replayClusterInput: document.querySelector("#replayClusterInput"),
  replaySaltInput: document.querySelector("#replaySaltInput"),
  replayEmptyState: document.querySelector("#replayEmptyState"),
  replayEmptyIcon: document.querySelector("#replayEmptyIcon"),
  replayEmptyTitle: document.querySelector("#replayEmptyTitle"),
  replayEmptyMessage: document.querySelector("#replayEmptyMessage"),
  replayErrorState: document.querySelector("#replayErrorState"),
  replayErrorTitle: document.querySelector("#replayErrorTitle"),
  replayErrorMessage: document.querySelector("#replayErrorMessage"),
  replayResult: document.querySelector("#replayResult"),
  replayMatchId: document.querySelector("#replayMatchId"),
  replayStatus: document.querySelector("#replayStatus"),
  replayMeta: document.querySelector("#replayMeta"),
  replayUrlText: document.querySelector("#replayUrlText"),
  replayDownloadButton: document.querySelector("#replayDownloadButton"),
  copyReplayButton: document.querySelector("#copyReplayButton"),
  replayDropzone: document.querySelector("#replayDropzone"),
  replayFileInput: document.querySelector("#replayFileInput"),
  selectReplayFileButton: document.querySelector("#selectReplayFileButton"),
  processorFileName: document.querySelector("#processorFileName"),
  processorFileMeta: document.querySelector("#processorFileMeta"),
  processorOutputName: document.querySelector("#processorOutputName"),
  processorStatus: document.querySelector("#processorStatus"),
  processorProgress: document.querySelector("#processorProgress"),
  processReplayButton: document.querySelector("#processReplayButton"),
};

function makeId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function defaultCategoriesMap() {
  const map = {};
  for (const cat of state.rules.categories || []) {
    map[cat.id] = cat.defaultEnabled !== false;
  }
  return map;
}

function categoryMeta(categoryId) {
  return (
    (state.rules.categories || []).find((cat) => cat.id === categoryId) || {
      id: categoryId || "coach_core",
      name: "节奏提醒",
      description: "",
    }
  );
}

function isCategoryEnabled(categoryId) {
  if (!categoryId) {
    return true;
  }
  return state.categories[categoryId] !== false;
}

function clonePresetReminders(presetName) {
  const presets = state.rules.presets || FALLBACK_RULES.presets;
  const preset = presets[presetName] || presets[state.rules.defaultPreset] || presets.chen;
  return (preset.reminders || []).map((item) => ({
    id: makeId(),
    seconds: Number(item.seconds),
    category: String(item.category || "coach_core"),
    message: String(item.message || ""),
    speakText: String(item.speakText || item.message || ""),
    tip: String(item.tip || ""),
    enabled: item.enabled !== false,
    voiceId: String(item.voiceId || ""),
  }));
}

function sanitizeReminders(items) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((reminder) => {
      const item = reminder && typeof reminder === "object" ? reminder : {};
      const message = String(item.message || "").trim();
      return {
        id: typeof item.id === "string" ? item.id : makeId(),
        seconds: Number(item.seconds),
        category: String(item.category || "coach_core"),
        message,
        speakText: String(item.speakText || message).trim(),
        tip: String(item.tip || "").trim(),
        enabled: item.enabled !== false,
        voiceId: typeof item.voiceId === "string" ? item.voiceId : "",
      };
    })
    .filter((reminder) => Number.isFinite(reminder.seconds) && reminder.message);
}

function sanitizeVoices(items) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .map((voice) => ({
      id: typeof voice.id === "string" ? voice.id : makeId(),
      name: String(voice.name || "Untitled voice").trim(),
      type: String(voice.type || "audio/mpeg").trim(),
      size: Number(voice.size) || 0,
      dataUrl: String(voice.dataUrl || "").trim(),
      url: String(voice.url || "").trim(),
      builtin: Boolean(voice.builtin),
    }))
    .filter((voice) => voice.name && (voice.dataUrl.startsWith("data:audio/") || voice.url));
}

function loadState() {
  const defaultPreset = state.rules.defaultPreset || "chen";
  const fallback = {
    preset: defaultPreset,
    reminders: clonePresetReminders(defaultPreset),
    categories: defaultCategoriesMap(),
    alertsEnabled: true,
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return fallback;
    }
    const saved = JSON.parse(raw);
    if (!saved || !Array.isArray(saved.reminders)) {
      return fallback;
    }
    const reminders = sanitizeReminders(saved.reminders);
    const categories = { ...defaultCategoriesMap(), ...(saved.categories || {}) };
    const preset =
      saved.preset && state.rules.presets[saved.preset] ? saved.preset : defaultPreset;
    return {
      preset,
      reminders: reminders.length ? reminders : fallback.reminders,
      categories,
      alertsEnabled: saved.alertsEnabled !== false,
    };
  } catch {
    return fallback;
  }
}

function saveState() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: CONFIG_VERSION,
        preset: state.activePreset,
        categories: state.categories,
        reminders: state.reminders,
        alertsEnabled: state.alertsEnabled,
      }),
    );
  } catch {
    // Browser storage may be unavailable in restricted contexts.
  }
}

function sortedReminders() {
  return [...state.reminders].sort(
    (a, b) => a.seconds - b.seconds || a.message.localeCompare(b.message),
  );
}

function activeManualReminders() {
  return sortedReminders().filter(
    (reminder) => reminder.enabled && isCategoryEnabled(reminder.category),
  );
}

function sortedVoices() {
  return [...state.voices].sort((a, b) => a.name.localeCompare(b.name));
}

function isGsiLiveMatch() {
  return Boolean(state.coachBackendOnline && state.gsiState?.inMatch);
}

function currentElapsedSeconds() {
  if (isGsiLiveMatch()) {
    return Math.trunc(Number(state.gsiState.clockTime) || 0);
  }
  if (!state.running || state.paused) {
    return Math.floor(state.elapsedBeforeRun);
  }
  return Math.floor(state.elapsedBeforeRun + (Date.now() - state.startedAt) / 1000);
}

function formatTime(totalSeconds) {
  const wholeSeconds = Math.trunc(totalSeconds);
  const sign = wholeSeconds < 0 ? "-" : "";
  const absoluteSeconds = Math.abs(wholeSeconds);
  const hours = Math.floor(absoluteSeconds / 3600);
  const minutes = Math.floor((absoluteSeconds % 3600) / 60);
  const seconds = absoluteSeconds % 60;
  if (hours > 0) {
    return `${sign}${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${sign}${pad(minutes)}:${pad(seconds)}`;
}

function formatCountdown(deltaSeconds) {
  const sec = Math.max(0, Math.trunc(deltaSeconds));
  if (sec === 0) {
    return "就是现在！";
  }
  if (sec < 60) {
    return `还有 ${sec} 秒`;
  }
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem === 0 ? `还有 ${mins} 分钟` : `还有 ${mins} 分 ${rem} 秒`;
}

function pad(value) {
  return String(value).padStart(2, "0");
}

function pickerControls(kind) {
  if (kind === "sync") {
    return {
      beforeButton: elements.syncBeforeButton,
      afterButton: elements.syncAfterButton,
      minuteInput: elements.syncMinuteInput,
      secondInput: elements.syncSecondInput,
    };
  }
  return {
    beforeButton: elements.reminderBeforeButton,
    afterButton: elements.reminderAfterButton,
    minuteInput: elements.reminderMinuteInput,
    secondInput: elements.reminderSecondInput,
  };
}

function pickerSign(kind) {
  return kind === "sync" ? state.syncTimeSign : state.reminderTimeSign;
}

function setPickerSign(kind, sign, markDirty = false) {
  if (kind === "sync") {
    state.syncTimeSign = sign < 0 ? -1 : 1;
    if (markDirty) {
      state.syncDirty = true;
    }
  } else {
    state.reminderTimeSign = sign < 0 ? -1 : 1;
  }
  const controls = pickerControls(kind);
  const isBefore = pickerSign(kind) < 0;
  controls.beforeButton.classList.toggle("is-active", isBefore);
  controls.afterButton.classList.toggle("is-active", !isBefore);
  if (kind === "reminder") {
    updateReminderTimeInput();
  }
}

function normalizeNumberInput(input, min, max) {
  const value = Math.trunc(Number(input.value));
  const safeValue = Number.isFinite(value) ? value : min;
  const clampedValue = Math.min(max, Math.max(min, safeValue));
  input.value = String(clampedValue);
  return clampedValue;
}

function pickerSeconds(kind) {
  const controls = pickerControls(kind);
  const minutes = normalizeNumberInput(controls.minuteInput, 0, 180);
  const seconds = normalizeNumberInput(controls.secondInput, 0, 59);
  const totalSeconds = minutes * 60 + seconds;
  return pickerSign(kind) < 0 && totalSeconds !== 0 ? -totalSeconds : totalSeconds;
}

function setPickerSeconds(kind, totalSeconds) {
  const controls = pickerControls(kind);
  const wholeSeconds = Math.trunc(totalSeconds);
  const absoluteSeconds = Math.abs(wholeSeconds);
  setPickerSign(kind, wholeSeconds < 0 ? -1 : 1, false);
  controls.minuteInput.value = String(Math.floor(absoluteSeconds / 60));
  controls.secondInput.value = String(absoluteSeconds % 60);
  if (kind === "reminder") {
    updateReminderTimeInput();
  }
}

function adjustReminderTime(deltaSeconds) {
  setPickerSeconds("reminder", pickerSeconds("reminder") + deltaSeconds);
}

function adjustSyncTime(deltaSeconds) {
  syncToSeconds(currentElapsedSeconds() + deltaSeconds);
}

function updateReminderTimeInput() {
  elements.timeInput.value = formatTime(pickerSeconds("reminder"));
}

function syncToSeconds(seconds) {
  unlockAudioEngine();
  state.running = true;
  state.paused = false;
  state.syncDirty = false;
  state.elapsedBeforeRun = Math.trunc(seconds);
  state.startedAt = Date.now();
  markPastRemindersFired(state.elapsedBeforeRun);
  hideToast();
  setPickerSeconds("sync", state.elapsedBeforeRun);
  requestScreenWakeLock();
  render(true);
}

// =========================================================================
// IndexedDB Custom Voice Storage
// =========================================================================

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("当前浏览器不支持本地语音库"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(VOICE_STORE)) {
        db.createObjectStore(VOICE_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("打开语音库失败"));
  });
}

async function getAllVoices() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(VOICE_STORE, "readonly");
    const request = transaction.objectStore(VOICE_STORE).getAll();
    request.onsuccess = () => resolve(sanitizeVoices(request.result || []));
    request.onerror = () => reject(request.error || new Error("读取语音库失败"));
    transaction.oncomplete = () => db.close();
  });
}

async function saveVoice(voice) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(VOICE_STORE, "readwrite");
    transaction.objectStore(VOICE_STORE).put(voice);
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("保存语音失败"));
    };
  });
}

async function deleteVoiceRecord(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(VOICE_STORE, "readwrite");
    transaction.objectStore(VOICE_STORE).delete(id);
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("删除语音失败"));
    };
  });
}

async function replaceVoiceLibrary(voices) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(VOICE_STORE, "readwrite");
    const store = transaction.objectStore(VOICE_STORE);
    store.clear();
    for (const voice of voices) {
      store.put(voice);
    }
    transaction.oncomplete = () => {
      db.close();
      resolve();
    };
    transaction.onerror = () => {
      db.close();
      reject(transaction.error || new Error("替换语音库失败"));
    };
  });
}

// =========================================================================
// Unlocked Web Audio + Queued WAV / Chinese TTS / Tone Playback
// =========================================================================

function ensureAudioContext() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  if (!state.audioContext) {
    state.audioContext = new AudioCtx();
  }
  return state.audioContext;
}

function unlockAudioEngine() {
  const ctx = ensureAudioContext();
  if (!ctx) {
    return;
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  try {
    // Silent 1-sample buffer unlocks iOS Safari / Chrome autoplay policy
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
  } catch {
    // Best-effort unlock
  }
}

function findVoice(voiceId) {
  if (!voiceId) {
    return null;
  }
  return state.voices.find((voice) => voice.id === voiceId) || null;
}

function voiceSource(voice) {
  return voice?.dataUrl || voice?.url || "";
}

async function decodeVoiceBuffer(voice) {
  const source = voiceSource(voice);
  if (!source) {
    return null;
  }
  const cached = state.audioBufferCache.get(voice.id);
  if (cached && cached.source === source && cached.buffer) {
    return cached.buffer;
  }
  const ctx = ensureAudioContext();
  if (!ctx) {
    return null;
  }
  try {
    const response = await fetch(source);
    if (!response.ok) {
      return null;
    }
    const arrayBuffer = await response.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer);
    state.audioBufferCache.set(voice.id, { source, buffer: decoded });
    return decoded;
  } catch {
    return null;
  }
}

function enqueueSpeech(item) {
  // Never play browser audio when PC Win11 backend is actively speaking (prevents double echo!)
  if (state.coachBackendOnline && state.gsiState?.settings?.pcAudioEnabled && !item.forceBrowser) {
    return;
  }
  state.audioQueue.push(item);
  if (!state.audioPlaying) {
    drainAudioQueue();
  }
}

async function drainAudioQueue() {
  if (state.audioPlaying) {
    return;
  }
  state.audioPlaying = true;
  try {
    while (state.audioQueue.length > 0) {
      const nextItem = state.audioQueue.shift();
      if (!nextItem) {
        continue;
      }
      await playSingleCue(nextItem);
    }
  } finally {
    state.audioPlaying = false;
  }
}

async function playSingleCue(item) {
  const voice = findVoice(item.voiceId);
  if (voice) {
    const playedBuffer = await playVoiceViaAudioContext(voice);
    if (playedBuffer) {
      return;
    }
    const playedElement = await playVoiceViaHtmlAudio(voice);
    if (playedElement) {
      return;
    }
  }

  const speakText = String(item.speakText || item.message || "").trim();
  if (speakText) {
    const spoken = await playChineseSpeechSynthesis(speakText);
    if (spoken) {
      return;
    }
  }

  await playTone();
}

async function playVoiceViaAudioContext(voice) {
  const ctx = ensureAudioContext();
  if (!ctx) {
    return false;
  }
  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const buffer = await decodeVoiceBuffer(voice);
    if (!buffer) {
      return false;
    }
    return await new Promise((resolve) => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      state.activeSourceNode = source;
      let settled = false;
      const done = (ok) => {
        if (settled) {
          return;
        }
        settled = true;
        if (state.activeSourceNode === source) {
          state.activeSourceNode = null;
        }
        resolve(ok);
      };
      source.onended = () => done(true);
      source.start(0);
      window.setTimeout(() => done(true), Math.ceil(buffer.duration * 1000) + 600);
    });
  } catch {
    return false;
  }
}

function playVoiceViaHtmlAudio(voice) {
  const source = voiceSource(voice);
  if (!source) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    try {
      const audio = new Audio(source);
      audio.playsInline = true;
      state.activeHtmlAudio = audio;
      let settled = false;
      const done = (ok) => {
        if (settled) {
          return;
        }
        settled = true;
        if (state.activeHtmlAudio === audio) {
          state.activeHtmlAudio = null;
        }
        resolve(ok);
      };
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      const p = audio.play();
      if (p?.catch) {
        p.catch(() => done(false));
      }
      window.setTimeout(() => done(true), 5000);
    } catch {
      resolve(false);
    }
  });
}

function playChineseSpeechSynthesis(text) {
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (ok) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(ok);
    };
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "zh-CN";
      utterance.rate = 1.08;
      const voices = window.speechSynthesis.getVoices();
      const zhVoice = voices.find((v) => /^zh/i.test(v.lang));
      if (zhVoice) {
        utterance.voice = zhVoice;
      }
      utterance.onend = () => done(true);
      utterance.onerror = () => done(false);
      window.speechSynthesis.speak(utterance);
      window.setTimeout(() => done(true), 8000);
    } catch {
      done(false);
    }
  });
}

async function playTone() {
  const ctx = ensureAudioContext();
  if (!ctx) {
    return;
  }
  try {
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(740, ctx.currentTime);
    oscillator.frequency.setValueAtTime(540, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.34);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + 0.36);
    await new Promise((resolve) => window.setTimeout(resolve, 380));
  } catch {
    // Audio support is optional.
  }
}

// =========================================================================
// Manual Timer Lifecycle & Web Worker Ticker (Resists Background Throttling)
// =========================================================================

function startTicker() {
  if ("Worker" in window && window.location.protocol !== "file:") {
    try {
      const worker = new Worker("timer-worker.js?v=1");
      worker.addEventListener("message", () => tick());
      worker.addEventListener("error", () => {
        worker.terminate();
        state.timerWorker = null;
        startFallbackInterval();
      });
      worker.postMessage({ command: "start", intervalMs: 250 });
      state.timerWorker = worker;
      return;
    } catch {
      // Fall through to setInterval
    }
  }
  startFallbackInterval();
}

function startFallbackInterval() {
  if (state.fallbackIntervalId !== null) {
    return;
  }
  state.fallbackIntervalId = window.setInterval(tick, 250);
}

function startMatch() {
  unlockAudioEngine();
  state.running = true;
  state.paused = false;
  state.syncDirty = false;
  state.elapsedBeforeRun = MATCH_START_SECONDS;
  state.startedAt = Date.now();
  state.firedIds.clear();
  setPickerSeconds("sync", MATCH_START_SECONDS);
  requestScreenWakeLock();
  showToast("开始计时", "已从 -01:30 开局倒计时开始（可随时按 00:00 一键对齐出兵）", 2600);
  render(true);
}

function syncMatchTime() {
  syncToSeconds(pickerSeconds("sync"));
}

function markPastRemindersFired(seconds) {
  state.firedIds = new Set(
    state.reminders
      .filter((reminder) => reminder.enabled && reminder.seconds <= seconds)
      .map((reminder) => reminder.id),
  );
}

function togglePause() {
  if (!state.running || isGsiLiveMatch()) {
    return;
  }
  unlockAudioEngine();
  if (state.paused) {
    state.paused = false;
    state.startedAt = Date.now();
    requestScreenWakeLock();
  } else {
    state.elapsedBeforeRun = currentElapsedSeconds();
    state.paused = true;
    releaseScreenWakeLock();
  }
  render(true);
}

function resetMatch() {
  state.running = false;
  state.paused = false;
  state.syncDirty = false;
  state.elapsedBeforeRun = MATCH_START_SECONDS;
  state.startedAt = 0;
  state.firedIds.clear();
  releaseScreenWakeLock();
  setPickerSeconds("sync", MATCH_START_SECONDS);
  hideToast();
  render(true);
}

async function requestScreenWakeLock() {
  state.wakeLockWanted = true;
  if (!("wakeLock" in navigator) || state.wakeLock || document.visibilityState !== "visible") {
    return;
  }
  try {
    state.wakeLock = await navigator.wakeLock.request("screen");
    state.wakeLock.addEventListener("release", () => {
      state.wakeLock = null;
    });
  } catch {
    state.wakeLock = null;
  }
}

function releaseScreenWakeLock() {
  state.wakeLockWanted = false;
  if (!state.wakeLock) {
    return;
  }
  state.wakeLock.release().catch(() => {});
  state.wakeLock = null;
}

function handleVisibilityChange() {
  if (document.visibilityState === "visible") {
    if (state.running && !state.paused && state.wakeLockWanted) {
      requestScreenWakeLock();
    }
    updateDueReminders();
    render(true);
  }
}

function updateDueReminders() {
  if (isGsiLiveMatch() || !state.running || state.paused || !state.alertsEnabled) {
    return;
  }

  const elapsed = currentElapsedSeconds();
  const dueReminders = [];
  for (const reminder of activeManualReminders()) {
    if (state.firedIds.has(reminder.id)) {
      continue;
    }
    if (reminder.seconds <= elapsed) {
      state.firedIds.add(reminder.id);
      if (elapsed - reminder.seconds <= MAX_REMINDER_LATE_SECONDS) {
        dueReminders.push(reminder);
      }
    }
  }

  // Queue every due reminder so simultaneous alerts never drop or cut each other off!
  for (const reminder of dueReminders) {
    alertReminder(reminder, elapsed);
  }
}

function alertReminder(reminder, elapsed) {
  const cat = categoryMeta(reminder.category);
  showToast(`${formatTime(elapsed)} · ${cat.name}`, reminder.message, 6500);
  state.recentAlerts.unshift({
    id: makeId(),
    clockText: formatTime(elapsed),
    category: reminder.category,
    message: reminder.message,
    tip: reminder.tip || "",
    source: "manual",
  });
  state.recentAlerts = state.recentAlerts.slice(0, 15);

  enqueueSpeech({
    voiceId: reminder.voiceId,
    speakText: reminder.speakText || reminder.message,
    message: reminder.message,
  });

  if (
    "Notification" in window &&
    Notification.permission === "granted" &&
    document.visibilityState !== "visible"
  ) {
    try {
      new Notification(`Dota2 Coach · ${cat.name}`, {
        body: reminder.message,
        tag: `dota2-coach-${reminder.id}`,
      });
    } catch {
      // Optional system notification
    }
  }
}

function showToast(kicker, message, autoHideMs = 3000) {
  if (state.toastTimerId !== null) {
    window.clearTimeout(state.toastTimerId);
    state.toastTimerId = null;
  }
  elements.toastKicker.textContent = kicker || "提醒";
  elements.toastMessage.textContent = message;
  elements.toast.hidden = false;
  if (autoHideMs > 0) {
    state.toastTimerId = window.setTimeout(() => {
      elements.toast.hidden = true;
      state.toastTimerId = null;
    }, autoHideMs);
  }
}

function showInlineMessage(message) {
  showToast("提示", message, 2600);
}

function hideToast() {
  if (state.toastTimerId !== null) {
    window.clearTimeout(state.toastTimerId);
    state.toastTimerId = null;
  }
  elements.toast.hidden = true;
}

async function enableBrowserNotifications() {
  unlockAudioEngine();
  await playTone();

  if (!("Notification" in window)) {
    showInlineMessage("当前浏览器不支持系统通知");
    return;
  }
  if (Notification.permission === "granted") {
    showInlineMessage("浏览器通知已开启");
    return;
  }
  if (Notification.permission === "denied") {
    showInlineMessage("浏览器通知已被拦截，请在地址栏设置里允许");
    return;
  }
  const permission = await Notification.requestPermission();
  showInlineMessage(permission === "granted" ? "浏览器通知已开启" : "浏览器通知未开启");
}

// =========================================================================
// Win11 Local GSI Coach Auto-Discovery & Live Polling
// =========================================================================

async function probeCoachBackend() {
  const candidates = [];
  if (window.location.protocol === "http:" || window.location.protocol === "https:") {
    candidates.push("");
  }
  if (window.location.origin !== LOCAL_COACH_ORIGIN) {
    candidates.push(LOCAL_COACH_ORIGIN);
  }

  for (const base of candidates) {
    try {
      const controller = new AbortController();
      const tid = window.setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(`${base}/api/state`, {
        cache: "no-store",
        signal: controller.signal,
      });
      window.clearTimeout(tid);
      if (resp.ok) {
        const data = await resp.json();
        if (data && typeof data === "object" && "clockTime" in data) {
          state.coachApiBase = base;
          state.coachBackendOnline = true;
          state.coachPollFailures = 0;
          applyGsiState(data);
          startGsiPolling();
          return true;
        }
      }
    } catch {
      // Backend not running on this candidate
    }
  }
  state.coachBackendOnline = false;
  renderGsiBar();

  // Keep retrying quietly when opened from local 127.0.0.1 / localhost
  if (
    (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost") &&
    state.gsiPollTimerId === null
  ) {
    state.coachApiBase = "";
    startGsiPolling();
  }
  return false;
}

function startGsiPolling() {
  if (state.gsiPollTimerId !== null) {
    return;
  }
  state.gsiPollTimerId = window.setInterval(pollGsiState, 600);
}

async function pollGsiState() {
  try {
    const controller = new AbortController();
    const tid = window.setTimeout(() => controller.abort(), 2500);
    const resp = await fetch(`${state.coachApiBase}/api/state`, {
      cache: "no-store",
      signal: controller.signal,
    });
    window.clearTimeout(tid);
    if (!resp.ok) {
      throw new Error("offline");
    }
    const data = await resp.json();
    if (data && typeof data === "object" && "clockTime" in data) {
      state.coachBackendOnline = true;
      state.coachPollFailures = 0;
      applyGsiState(data);
    }
  } catch {
    state.coachPollFailures += 1;
    // Only mark offline after 4 consecutive failures, and keep retrying automatically!
    if (state.coachPollFailures >= 4 && state.coachBackendOnline) {
      state.coachBackendOnline = false;
      state.gsiState = null;
      render(true);
    }
  }
}

function normalizeArray(value) {
  if (Array.isArray(value)) {
    return value.filter((item) => item && typeof item === "object");
  }
  if (value && typeof value === "object") {
    return [value];
  }
  return [];
}

function applyGsiState(data) {
  const prevPreset = state.gsiState?.activePreset;
  const normalized = {
    ...data,
    upcoming: normalizeArray(data.upcoming),
    recentAlerts: normalizeArray(data.recentAlerts),
  };
  state.gsiState = normalized;

  if (normalized.settings?.categories) {
    state.categories = { ...state.categories, ...normalized.settings.categories };
  }

  if (normalized.activePreset && state.rules.presets[normalized.activePreset]) {
    if (prevPreset !== normalized.activePreset && state.activePreset !== normalized.activePreset) {
      state.activePreset = normalized.activePreset;
      state.reminders = clonePresetReminders(normalized.activePreset);
    } else {
      state.activePreset = normalized.activePreset;
    }
  }

  if (typeof normalized.alertSeq === "number" && normalized.alertSeq > state.lastGsiAlertSeq) {
    const newAlerts = normalized.recentAlerts.filter((a) => a.id > state.lastGsiAlertSeq);
    state.lastGsiAlertSeq = normalized.alertSeq;
    const latest = newAlerts[0];
    if (latest) {
      const cat = categoryMeta(latest.category);
      showToast(`${latest.clockText || "--:--"} · ${cat.name}`, latest.message, 6500);
      // Only play in browser if PC backend audio is muted and browser audio is enabled
      if (!normalized.settings?.pcAudioEnabled && state.alertsEnabled) {
        enqueueSpeech({
          voiceId: latest.voiceId || "",
          speakText: latest.speakText || latest.message,
          message: latest.message,
          forceBrowser: true,
        });
      }
    }
  }

  render(false);
}

async function pushCoachSettings(patch) {
  if (!state.coachBackendOnline) {
    return;
  }
  try {
    const resp = await fetch(`${state.coachApiBase}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (resp.ok) {
      applyGsiState(await resp.json());
    }
  } catch {
    // Ignore transient network errors
  }
}

async function handleTestVoice() {
  unlockAudioEngine();
  if (state.coachBackendOnline && state.gsiState?.settings?.pcAudioEnabled) {
    try {
      const resp = await fetch(`${state.coachApiBase}/api/test-voice`, { method: "POST" });
      if (resp.ok) {
        showToast("语音测试", "已通过 Win11 电脑后台播报测试语音", 3500);
        pollGsiState();
        return;
      }
    } catch {
      // Fallback to browser voice
    }
  }
  enqueueSpeech({
    voiceId: "xy-test-voice",
    speakText: "大圣你好，知微已就绪，陈的前十五分钟节奏已开启。",
    message: "网页语音测试正常",
    forceBrowser: true,
  });
  showInlineMessage("正在试听语音提醒");
}

async function handleSimulateChen() {
  if (!state.coachBackendOnline) {
    showInlineMessage("请先双击 win11/2_启动语音教练.bat 再演练模拟对局");
    return;
  }
  try {
    const resp = await fetch(`${state.coachApiBase}/api/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preset: "chen" }),
    });
    if (resp.ok) {
      showToast("模拟演练", "正在加速演练陈 00:05 → 22:50 完整节奏与 GSI 体检！", 4500);
      pollGsiState();
    }
  } catch {
    showInlineMessage("无法连接本地教练服务");
  }
}

// =========================================================================
// Presets, Categories, Reminders CRUD & Config Export/Import
// =========================================================================

function applyPreset(presetName) {
  const presets = state.rules.presets || FALLBACK_RULES.presets;
  if (!presets[presetName]) {
    return;
  }
  const elapsed = currentElapsedSeconds();
  state.activePreset = presetName;
  state.reminders = clonePresetReminders(presetName);
  state.firedIds.clear();
  if (state.running) {
    markPastRemindersFired(elapsed);
  }
  state.editingId = null;
  elements.reminderForm.reset();
  setPickerSeconds("reminder", INITIAL_REMINDER_SECONDS);
  elements.messageInput.value = "";
  elements.voiceSelect.value = "";
  elements.reminderEnabledInput.checked = true;
  elements.saveReminderButton.textContent = "新增";
  saveState();
  pushCoachSettings({ preset: presetName });
  showInlineMessage(`已切换到「${presets[presetName].name}」模板`);
  render(true);
}

function toggleCategory(categoryId) {
  const nextVal = !isCategoryEnabled(categoryId);
  state.categories = { ...state.categories, [categoryId]: nextVal };
  saveState();
  pushCoachSettings({ categories: { [categoryId]: nextVal } });
  render(true);
}

function upsertReminder(event) {
  event.preventDefault();
  const seconds = pickerSeconds("reminder");
  const message = elements.messageInput.value.trim();
  if (!message) {
    showInlineMessage("提醒内容不能为空");
    elements.messageInput.focus();
    return;
  }

  const payload = {
    id: state.editingId || makeId(),
    seconds,
    category: elements.categorySelect.value || "coach_core",
    message,
    speakText: message,
    tip: "",
    enabled: elements.reminderEnabledInput.checked,
    voiceId: elements.voiceSelect.value,
  };

  if (state.editingId) {
    state.reminders = state.reminders.map((reminder) =>
      reminder.id === state.editingId ? { ...reminder, ...payload } : reminder,
    );
  } else {
    state.reminders = [...state.reminders, payload];
  }

  state.editingId = null;
  if (state.running && payload.seconds <= currentElapsedSeconds()) {
    state.firedIds.add(payload.id);
  } else {
    state.firedIds.delete(payload.id);
  }
  elements.reminderForm.reset();
  setPickerSeconds("reminder", seconds);
  elements.categorySelect.value = payload.category;
  elements.voiceSelect.value = payload.voiceId;
  elements.reminderEnabledInput.checked = true;
  elements.saveReminderButton.textContent = "新增";
  saveState();
  render(true);
}

function editReminder(id) {
  const reminder = state.reminders.find((item) => item.id === id);
  if (!reminder) {
    return;
  }
  state.editingId = reminder.id;
  elements.editorDrawer.open = true;
  setPickerSeconds("reminder", reminder.seconds);
  elements.messageInput.value = reminder.message;
  elements.categorySelect.value = reminder.category || "coach_core";
  elements.voiceSelect.value = findVoice(reminder.voiceId) ? reminder.voiceId : "";
  elements.reminderEnabledInput.checked = reminder.enabled;
  elements.saveReminderButton.textContent = "更新";
  elements.messageInput.focus();
}

function removeReminder(id) {
  state.reminders = state.reminders.filter((reminder) => reminder.id !== id);
  state.firedIds.delete(id);
  if (state.editingId === id) {
    state.editingId = null;
    elements.reminderForm.reset();
    setPickerSeconds("reminder", INITIAL_REMINDER_SECONDS);
    elements.saveReminderButton.textContent = "新增";
  }
  saveState();
  render(true);
}

function toggleReminder(id) {
  state.reminders = state.reminders.map((reminder) =>
    reminder.id === id ? { ...reminder, enabled: !reminder.enabled } : reminder,
  );
  state.firedIds.delete(id);
  saveState();
  render(true);
}

function resetDefaults() {
  state.categories = defaultCategoriesMap();
  applyPreset(state.activePreset || state.rules.defaultPreset || "chen");
  pushCoachSettings({ preset: state.activePreset, categories: state.categories });
}

async function importVoiceFiles(files) {
  const audioFiles = [...files].filter(isAudioFile);
  if (!audioFiles.length) {
    showInlineMessage("请选择 mp3、wav、ogg、m4a 等音频文件");
    return;
  }
  try {
    const voices = [];
    for (const file of audioFiles) {
      const voice = {
        id: makeId(),
        name: file.name.replace(/\.[^.]+$/, ""),
        type: file.type || "audio/mpeg",
        size: file.size,
        dataUrl: await readFileAsDataUrl(file),
      };
      await saveVoice(voice);
      voices.push(voice);
    }
    state.voices = sortedVoicesByName([...state.voices, ...voices]);
    showInlineMessage(`已导入 ${voices.length} 段语音`);
    render(true);
  } catch (error) {
    showInlineMessage(error.message || "导入语音失败");
  } finally {
    elements.voiceFileInput.value = "";
  }
}

function isAudioFile(file) {
  return file.type.startsWith("audio/") || /\.(aac|flac|m4a|mp3|ogg|wav|webm)$/i.test(file.name);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("读取文件失败"));
    reader.readAsDataURL(file);
  });
}

function sortedVoicesByName(voices) {
  return [...voices].sort((a, b) => a.name.localeCompare(b.name));
}

function allBuiltinVoices() {
  const fromRules = (state.rules.voices || [])
    .filter((v) => v && v.id && v.url)
    .map((v) => ({
      id: String(v.id),
      name: String(v.name || v.id),
      type: "audio/wav",
      url: String(v.url),
      builtin: true,
    }));
  const seen = new Set(fromRules.map((v) => v.id));
  const legacy = BUNDLED_VOICES.filter((v) => !seen.has(v.id));
  return [...fromRules, ...legacy];
}

async function deleteVoice(id) {
  if (allBuiltinVoices().some((voice) => voice.id === id)) {
    showInlineMessage("项目内置语音不能删除");
    return;
  }
  try {
    await deleteVoiceRecord(id);
    state.voices = state.voices.filter((voice) => voice.id !== id);
    state.audioBufferCache.delete(id);
    state.reminders = state.reminders.map((reminder) =>
      reminder.voiceId === id ? { ...reminder, voiceId: "" } : reminder,
    );
    if (elements.voiceSelect.value === id) {
      elements.voiceSelect.value = "";
    }
    saveState();
    render(true);
  } catch (error) {
    showInlineMessage(error.message || "删除语音失败");
  }
}

function exportConfig() {
  const payload = {
    version: CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    preset: state.activePreset,
    categories: state.categories,
    alertsEnabled: state.alertsEnabled,
    reminders: sortedReminders(),
    customVoices: sortedVoices().filter((voice) => voice.dataUrl),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `dota2-coach-config-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

async function importConfigFile(file) {
  try {
    const payload = JSON.parse(await file.text());
    const reminders = sanitizeReminders(payload.reminders);
    const voices = sanitizeVoices(payload.customVoices || payload.voices);
    if (!reminders.length) {
      throw new Error("配置文件里没有可用提醒");
    }
    const customVoices = voices.filter((voice) => voice.dataUrl);
    state.voices = sortedVoicesByName([...allBuiltinVoices(), ...customVoices]);
    const voiceIds = new Set(state.voices.map((voice) => voice.id));
    state.reminders = reminders.map((reminder) => ({
      ...reminder,
      voiceId: voiceIds.has(reminder.voiceId) ? reminder.voiceId : "",
    }));
    if (payload.preset && state.rules.presets[payload.preset]) {
      state.activePreset = payload.preset;
    }
    if (payload.categories && typeof payload.categories === "object") {
      state.categories = { ...defaultCategoriesMap(), ...payload.categories };
    }
    state.alertsEnabled = payload.alertsEnabled !== false;
    state.firedIds.clear();
    state.editingId = null;

    await replaceVoiceLibrary(customVoices);
    saveState();
    render(true);
    showInlineMessage("配置已导入");
  } catch (error) {
    showInlineMessage(error.message || "导入配置失败");
  } finally {
    elements.configFileInput.value = "";
  }
}

// =========================================================================
// Diff-Checked Renderers (Zero DOM Thrashing!)
// =========================================================================

function renderGsiBar() {
  const online = state.coachBackendOnline;
  const gsi = state.gsiState;

  elements.gsiStrip.classList.toggle("is-online", online);
  elements.gsiStrip.classList.toggle("is-in-match", Boolean(online && gsi?.inMatch));
  elements.pcAudioSwitchLabel.hidden = !online;
  elements.overlaySwitchLabel.hidden = !online;
  elements.overlayPositionSelect.hidden = !online;
  elements.simulateChenButton.hidden = !online;

  if (!online) {
    elements.modeBadge.textContent = "纯网页模式";
    elements.gsiStatusTitle.textContent = "纯网页手动计时模式";
    elements.gsiStatusDetail.textContent =
      "在 Windows 11 双击 win11/2_启动语音教练.bat 即可自动同步 Dota 2 时钟、开启晓伊人声与游戏内透明浮窗。";
    elements.gsiTelemetry.hidden = true;
    elements.manualControlsWrap.classList.remove("is-gsi-override");
    return;
  }

  const pcAudioOn = gsi?.settings?.pcAudioEnabled !== false;
  elements.pcAudioSwitch.checked = pcAudioOn;
  elements.pcAudioSwitchText.textContent = pcAudioOn ? "晓伊后台播报" : "后台播报已关";
  elements.pcAudioSwitchLabel.classList.toggle("is-off", !pcAudioOn);

  const overlayOn = gsi?.settings?.overlayEnabled !== false;
  elements.overlaySwitch.checked = overlayOn;
  elements.overlaySwitchText.textContent = overlayOn ? "游戏内浮窗已开" : "游戏内浮窗已关";
  elements.overlaySwitchLabel.classList.toggle("is-off", !overlayOn);
  const overlayPos = gsi?.settings?.overlayPosition || "top-right";
  if (document.activeElement !== elements.overlayPositionSelect) {
    elements.overlayPositionSelect.value = overlayPos;
  }

  if (gsi?.inMatch) {
    elements.modeBadge.textContent = "Win11 GSI 实时联动";
    elements.gsiStatusTitle.textContent = gsi.paused
      ? "Dota 2 对局已暂停（计时自动冻结）"
      : `Dota 2 实时联动中 · ${gsi.presetName || ""}`;
    elements.gsiStatusDetail.textContent = pcAudioOn
      ? "电脑后台正在直接播报语音——即使关闭或最小化本网页也能准时提醒。"
      : "当前已关闭电脑后台播报，改为由本浏览器页面播报语音。";
    elements.gsiTelemetry.hidden = false;
    elements.gsiHeroPill.textContent = `英雄：${gsi.heroDisplayName || "--"}`;
    elements.gsiGoldPill.textContent = `金币：${gsi.gold ?? 0}`;
    elements.gsiShardPill.textContent = gsi.hasShard ? "魔晶：已拥有" : "魔晶：未买";
    elements.gsiShardPill.classList.toggle("is-good", Boolean(gsi.hasShard));
    elements.gsiPausePill.hidden = !gsi.paused;
    elements.manualControlsWrap.classList.add("is-gsi-override");
  } else {
    elements.modeBadge.textContent = "Win11 后台就绪";
    elements.gsiStatusTitle.textContent = gsi?.gsiConnected
      ? "已连上 Dota 2 客户端 · 等待进入对局"
      : "Win11 本地教练已就绪 · 等待 Dota 2 推送数据";
    elements.gsiStatusDetail.textContent =
      "进游戏选完英雄后将自动开始对时；也可以点击右侧「演练陈对局」提前试听整套节奏。";
    elements.gsiTelemetry.hidden = true;
    elements.manualControlsWrap.classList.remove("is-gsi-override");
  }
}

function renderCategoryControls(force = false) {
  const categories = state.rules.categories || [];
  const key = JSON.stringify(categories.map((cat) => [cat.id, isCategoryEnabled(cat.id)]));
  if (!force && key === state.categoryRenderKey) {
    return;
  }
  state.categoryRenderKey = key;

  elements.categoryToggles.replaceChildren(
    ...categories.map((cat) => {
      const enabled = isCategoryEnabled(cat.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `category-chip${enabled ? " is-active" : ""}`;
      btn.title = cat.description || cat.name;
      btn.setAttribute("aria-pressed", enabled ? "true" : "false");
      btn.textContent = `${enabled ? "✓ " : ""}${cat.name}`;
      btn.addEventListener("click", () => toggleCategory(cat.id));
      return btn;
    }),
  );

  // Sync category <select> inside reminder form
  const prevCat = elements.categorySelect.value;
  elements.categorySelect.replaceChildren(
    ...categories.map((cat) => createOption(cat.id, cat.name)),
  );
  elements.categorySelect.value = categories.some((c) => c.id === prevCat)
    ? prevCat
    : categories[0]?.id || "coach_core";
}

function renderVoiceSelect(force = false) {
  const voices = sortedVoices();
  const key = JSON.stringify(voices.map((v) => [v.id, v.name]));
  if (!force && key === state.voiceSelectRenderKey) {
    return;
  }
  state.voiceSelectRenderKey = key;

  const previousValue = elements.voiceSelect.value;
  const options = [
    createOption("", "自动中文 TTS 播报"),
    ...voices.map((voice) => createOption(voice.id, voice.name)),
  ];
  elements.voiceSelect.replaceChildren(...options);
  elements.voiceSelect.value = findVoice(previousValue) ? previousValue : "";
}

function createOption(value, label) {
  const option = document.createElement("option");
  option.value = value;
  option.textContent = label;
  return option;
}

function getUpcomingItems(limit = 4) {
  if (isGsiLiveMatch() && Array.isArray(state.gsiState?.upcoming)) {
    return state.gsiState.upcoming.slice(0, limit);
  }
  const elapsed = currentElapsedSeconds();
  return activeManualReminders()
    .filter((reminder) => !state.firedIds.has(reminder.id) && reminder.seconds >= elapsed)
    .slice(0, limit)
    .map((reminder) => ({
      seconds: reminder.seconds,
      timeText: formatTime(reminder.seconds),
      countdownSeconds: Math.max(0, reminder.seconds - elapsed),
      category: reminder.category,
      message: reminder.message,
      tip: reminder.tip || "",
    }));
}

function renderUpcomingAndNext() {
  const upcoming = getUpcomingItems(4);
  const next = upcoming[0] || null;

  if (next) {
    elements.nextTime.textContent = next.timeText;
    elements.nextCountdown.textContent = formatCountdown(next.countdownSeconds);
    elements.nextCountdown.classList.toggle("is-urgent", next.countdownSeconds <= 15);
    elements.nextCategory.textContent = categoryMeta(next.category).name;
    elements.nextMessage.textContent = next.message;
    elements.nextTip.textContent = next.tip || "";
  } else {
    elements.nextTime.textContent = "--:--";
    elements.nextCountdown.textContent = "本段节奏已完成";
    elements.nextCountdown.classList.remove("is-urgent");
    elements.nextCategory.textContent = "完成";
    elements.nextMessage.textContent = "后续无待触发提醒";
    elements.nextTip.textContent = "";
  }

  const tail = upcoming.slice(1, 4);
  const key = JSON.stringify(tail.map((i) => [i.timeText, i.countdownSeconds, i.message]));
  if (key === state.upcomingRenderKey) {
    return;
  }
  state.upcomingRenderKey = key;

  if (!tail.length) {
    const note = document.createElement("p");
    note.className = "empty-note compact-empty";
    note.textContent = "后续没有更多预告节点。";
    elements.upcomingList.replaceChildren(note);
    return;
  }

  elements.upcomingList.replaceChildren(
    ...tail.map((item) => {
      const row = document.createElement("div");
      row.className = "upcoming-row";

      const timeEl = document.createElement("span");
      timeEl.className = "upcoming-time";
      timeEl.textContent = item.timeText;

      const msgEl = document.createElement("span");
      msgEl.className = "upcoming-msg";
      msgEl.textContent = item.message;

      const cdEl = document.createElement("span");
      cdEl.className = "upcoming-cd";
      cdEl.textContent = formatCountdown(item.countdownSeconds);

      row.append(timeEl, msgEl, cdEl);
      return row;
    }),
  );
}

function renderRecentAlerts(force = false) {
  const alerts = state.coachBackendOnline
    ? normalizeArray(state.gsiState?.recentAlerts)
    : state.recentAlerts;

  const key = JSON.stringify(alerts.slice(0, 8).map((a) => [a.id, a.clockText, a.message]));
  if (!force && key === state.alertsRenderKey) {
    return;
  }
  state.alertsRenderKey = key;

  elements.alertCountHint.textContent = alerts.length ? `最近 ${alerts.length} 条` : "等待触发";
  if (!alerts.length) {
    const empty = document.createElement("p");
    empty.className = "empty-note compact-empty";
    empty.textContent = "进局后所有语音报点与陈专属体检（魔棒/魔晶/急救格/闲钱）都会显示在这里。";
    elements.recentAlertsList.replaceChildren(empty);
    return;
  }

  elements.recentAlertsList.replaceChildren(
    ...alerts.slice(0, 8).map((alert) => {
      const row = document.createElement("div");
      row.className = `alert-log-row${
        alert.priority === "urgent" || alert.source === "gsi_urgent"
          ? " is-urgent"
          : alert.source === "gsi_rule"
            ? " is-gsi-rule"
            : ""
      }`;

      const timeEl = document.createElement("span");
      timeEl.className = "alert-log-time";
      timeEl.textContent = alert.clockText || "--:--";

      const body = document.createElement("div");
      body.className = "alert-log-body";

      const msg = document.createElement("strong");
      msg.textContent = alert.message;
      body.append(msg);

      if (alert.tip) {
        const tip = document.createElement("small");
        tip.textContent = alert.tip;
        body.append(tip);
      }

      row.append(timeEl, body);
      return row;
    }),
  );
}

function renderProgress(force = false) {
  const reminders = activeManualReminders();
  const elapsed = currentElapsedSeconds();
  const timelineStart = Math.min(MATCH_START_SECONDS, elapsed, ...reminders.map((r) => r.seconds));
  const timelineEnd = Math.max(900, elapsed, ...reminders.map((r) => r.seconds));
  const timelineRange = Math.max(1, timelineEnd - timelineStart);
  const progress = Math.min(100, Math.max(0, ((elapsed - timelineStart) / timelineRange) * 100));

  elements.progressFill.style.width = `${progress}%`;

  const markerKey = JSON.stringify([timelineStart, timelineEnd, reminders.map((r) => r.seconds)]);
  if (!force && markerKey === state.progressMarkerKey) {
    return;
  }
  state.progressMarkerKey = markerKey;

  elements.progressMarkers.replaceChildren(
    ...reminders.map((reminder) => {
      const marker = document.createElement("span");
      marker.className = "marker";
      const left = ((reminder.seconds - timelineStart) / timelineRange) * 100;
      marker.style.left = `${Math.min(100, Math.max(0, left))}%`;
      return marker;
    }),
  );
}

function renderPresetButtons() {
  elements.presetButtons.forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.preset === state.activePreset);
  });
  const presetObj = state.rules.presets?.[state.activePreset];
  elements.presetSubtitle.textContent = presetObj?.subtitle || "";
}

function renderReminderList(force = false) {
  const key = JSON.stringify({
    reminders: sortedReminders(),
    categories: state.categories,
    voices: state.voices.map((v) => [v.id, v.name]),
    fired: [...state.firedIds],
  });
  if (!force && key === state.reminderRenderKey) {
    return;
  }
  state.reminderRenderKey = key;

  elements.reminderList.replaceChildren(
    ...sortedReminders().map((reminder) => {
      const catEnabled = isCategoryEnabled(reminder.category);
      const row = document.createElement("div");
      row.className = `reminder-row${state.firedIds.has(reminder.id) ? " is-fired" : ""}${
        !catEnabled || !reminder.enabled ? " is-muted" : ""
      }`;

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = reminder.enabled && catEnabled;
      checkbox.disabled = !catEnabled;
      checkbox.title = catEnabled ? "启用/停用此条" : "所属分类已关闭";
      checkbox.addEventListener("change", () => toggleReminder(reminder.id));

      const time = document.createElement("span");
      time.className = "row-time";
      time.textContent = formatTime(reminder.seconds);

      const messageWrap = document.createElement("div");
      messageWrap.className = "row-message-wrap";
      const badge = document.createElement("span");
      badge.className = "row-cat-pill";
      badge.textContent = categoryMeta(reminder.category).name;
      const message = document.createElement("span");
      message.className = "row-message";
      message.textContent = reminder.message;
      messageWrap.append(badge, message);

      const voice = document.createElement("span");
      voice.className = "row-voice";
      voice.textContent = findVoice(reminder.voiceId)?.name || "中文 TTS";

      const actions = document.createElement("div");
      actions.className = "row-actions";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "ghost-button";
      editButton.textContent = "改";
      editButton.title = "编辑";
      editButton.addEventListener("click", () => editReminder(reminder.id));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "ghost-button";
      deleteButton.textContent = "删";
      deleteButton.title = "删除";
      deleteButton.addEventListener("click", () => removeReminder(reminder.id));

      actions.append(editButton, deleteButton);
      row.append(checkbox, time, messageWrap, voice, actions);
      return row;
    }),
  );
}

function renderVoiceList(force = false) {
  const key = JSON.stringify(sortedVoices().map((voice) => [voice.id, voice.name, voice.size]));
  if (!force && key === state.voiceRenderKey) {
    return;
  }
  state.voiceRenderKey = key;

  if (!state.voices.length) {
    const empty = document.createElement("p");
    empty.className = "empty-note";
    empty.textContent = "还没有语音文件。未指定 WAV 时会自动使用中文 TTS 播报。";
    elements.voiceList.replaceChildren(empty);
    return;
  }

  elements.voiceList.replaceChildren(
    ...sortedVoices().map((voice) => {
      const row = document.createElement("div");
      row.className = "voice-row";

      const name = document.createElement("span");
      name.className = "voice-name";
      name.textContent = voice.name;

      const size = document.createElement("span");
      size.className = "voice-size";
      size.textContent = voice.builtin ? "内置" : formatBytes(voice.size);

      const actions = document.createElement("div");
      actions.className = "row-actions";

      const playButton = document.createElement("button");
      playButton.type = "button";
      playButton.className = "ghost-button";
      playButton.textContent = "试听";
      playButton.addEventListener("click", () => {
        unlockAudioEngine();
        enqueueSpeech({ voiceId: voice.id, speakText: voice.name, forceBrowser: true });
      });

      actions.append(playButton);

      if (!voice.builtin) {
        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "ghost-button";
        deleteButton.textContent = "删除";
        deleteButton.addEventListener("click", () => deleteVoice(voice.id));
        actions.append(deleteButton);
      }

      row.append(name, size, actions);
      return row;
    }),
  );
}

function formatBytes(bytes) {
  if (!bytes) {
    return "";
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function render(forceList = false) {
  const elapsed = currentElapsedSeconds();
  const gsiLive = isGsiLiveMatch();

  elements.clock.textContent = formatTime(elapsed);

  if (gsiLive) {
    elements.runStatePill.textContent = state.gsiState.paused ? "GSI 已暂停" : "GSI 自动同步";
    elements.runStatePill.className = `run-pill ${state.gsiState.paused ? "is-paused" : "is-live"}`;
  } else if (state.running) {
    elements.runStatePill.textContent = state.paused ? "手动已暂停" : "手动计时中";
    elements.runStatePill.className = `run-pill ${state.paused ? "is-paused" : "is-live"}`;
  } else {
    elements.runStatePill.textContent = "待开始";
    elements.runStatePill.className = "run-pill";
  }

  elements.startButton.textContent = state.running ? "重新开始" : "开始本局";
  elements.pauseButton.textContent = state.paused ? "继续" : "暂停";
  elements.pauseButton.disabled = !state.running || gsiLive;
  elements.enabledSwitch.checked = state.alertsEnabled;
  elements.enabledSwitchText.textContent = state.alertsEnabled ? "网页语音已开" : "网页语音已关";
  elements.enabledSwitchLabel.classList.toggle("is-off", !state.alertsEnabled);

  // Only update sync inputs when user is NOT editing them (fixes Safari/iOS overwrite bug!)
  if (!state.syncDirty) {
    setPickerSeconds("sync", elapsed);
  }

  renderGsiBar();
  renderPresetButtons();
  renderCategoryControls(forceList);
  renderUpcomingAndNext();
  renderRecentAlerts(forceList);
  renderProgress(forceList);
  renderVoiceSelect(forceList);
  renderReminderList(forceList);
  renderVoiceList(forceList);
}

function tick() {
  updateDueReminders();
  render(false);
}

// =========================================================================
// View Switching & Replay Download Workspace (Preserved & Polished)
// =========================================================================

function viewFromLocation() {
  return window.location.hash.toLowerCase().includes("replay") ? "replay" : "reminder";
}

function setActiveView(view, options = {}) {
  const nextView = view === "replay" ? "replay" : "reminder";
  state.activeView = nextView;
  document.documentElement.dataset.view = nextView;

  elements.toolNavButtons.forEach((button) => {
    const isActive = button.dataset.view === nextView;
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-current", isActive ? "page" : "false");
  });

  elements.toolViewPanels.forEach((panel) => {
    const isActive = panel.dataset.viewPanel === nextView;
    panel.classList.toggle("is-active", isActive);
    panel.setAttribute("aria-hidden", isActive ? "false" : "true");
    if (isActive) {
      panel.removeAttribute("hidden");
    } else {
      panel.setAttribute("hidden", "");
    }
  });

  if (options.updateHash !== false) {
    const nextHash = `#${nextView}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, "", nextHash);
    }
  }
}

function normalizeMatchId(value) {
  const raw = String(value || "").trim();
  const explicitMatch = raw.match(/(?:match(?:es)?[=/]|match(?:id)?=)(\d{5,})/i);
  const fallbackMatch = raw.match(/\b\d{5,}\b/);
  const matchId = explicitMatch?.[1] || fallbackMatch?.[0] || "";
  if (!/^\d{5,15}$/.test(matchId)) {
    return "";
  }
  return matchId;
}

function buildReplayUrl(matchId, cluster, replaySalt) {
  const normalizedMatchId = normalizeMatchId(matchId);
  const normalizedCluster = String(cluster ?? "").trim();
  const normalizedSalt = String(replaySalt ?? "").trim();
  if (
    !normalizedMatchId ||
    !/^\d{1,3}$/.test(normalizedCluster) ||
    !/^\d+$/.test(normalizedSalt)
  ) {
    return "";
  }
  return `http://replay${normalizedCluster}.valve.net/570/${normalizedMatchId}_${normalizedSalt}.dem.bz2`;
}

function normalizeReplayUrl(value) {
  if (!value) {
    return "";
  }
  try {
    const url = new URL(String(value));
    if (!/^https?:$/.test(url.protocol)) {
      return "";
    }
    return url.toString();
  } catch {
    return "";
  }
}

function formatReplayDuration(seconds) {
  const totalSeconds = Math.max(0, Math.trunc(Number(seconds)));
  if (!Number.isFinite(totalSeconds) || totalSeconds === 0) {
    return "--";
  }
  return `${Math.floor(totalSeconds / 60)}:${pad(totalSeconds % 60)}`;
}

function formatReplayDate(timestamp) {
  const date = new Date(Number(timestamp) * 1000);
  if (!Number.isFinite(date.getTime()) || !timestamp) {
    return "--";
  }
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function replayOutcome(match) {
  if (typeof match?.radiant_win !== "boolean") {
    return "比赛信息已获取";
  }
  return match.radiant_win ? "天辉胜" : "夜魇胜";
}

function createReplayMetaItem(label, value) {
  const item = document.createElement("div");
  item.className = "replay-meta-item";
  const itemLabel = document.createElement("span");
  itemLabel.textContent = label;
  const itemValue = document.createElement("strong");
  itemValue.textContent = value;
  item.append(itemLabel, itemValue);
  return item;
}

function renderReplayResult(matchId, match, replayUrl, options = {}) {
  state.replayMatchId = matchId;
  state.replayUrl = replayUrl;
  elements.replayEmptyState.hidden = true;
  elements.replayEmptyState.classList.remove("is-loading");
  elements.replayErrorState.hidden = true;
  elements.replayResult.hidden = false;
  elements.replayMatchId.textContent = matchId;
  elements.replayStatus.textContent = options.manual ? "地址已生成" : "录像地址已生成";
  elements.replayUrlText.textContent = replayUrl;
  elements.replayDownloadButton.href = replayUrl;
  elements.replayDownloadButton.removeAttribute("download");
  if (!state.selectedReplayFile) {
    elements.processorOutputName.textContent = `${matchId}.dem`;
  }
  elements.replayMeta.replaceChildren(
    createReplayMetaItem("结果", options.manual ? "手动生成" : replayOutcome(match)),
    createReplayMetaItem("时长", options.manual ? "--" : formatReplayDuration(match.duration)),
    createReplayMetaItem("开始时间", options.manual ? "--" : formatReplayDate(match.start_time)),
    createReplayMetaItem("Cluster", String(match.cluster || "--")),
  );
}

function showReplayError(title, message) {
  state.replayUrl = "";
  state.replayMatchId = "";
  elements.replayEmptyState.hidden = true;
  elements.replayEmptyState.classList.remove("is-loading");
  elements.replayResult.hidden = true;
  elements.replayErrorState.hidden = false;
  elements.replayErrorTitle.textContent = title;
  elements.replayErrorMessage.textContent = message;
}

function showReplayLoading(matchId) {
  elements.replayErrorState.hidden = true;
  elements.replayResult.hidden = true;
  elements.replayEmptyState.hidden = false;
  elements.replayEmptyState.classList.add("is-loading");
  elements.replayEmptyIcon.textContent = "…";
  elements.replayEmptyTitle.textContent = "正在查询录像";
  elements.replayEmptyMessage.textContent = `正在获取比赛 ${matchId} 的服务器和录像信息。`;
}

function setReplayLoading(isLoading) {
  elements.lookupReplayButton.disabled = isLoading;
  elements.lookupReplayButton.textContent = isLoading ? "查询中…" : "查询录像";
}

async function lookupReplay(event) {
  event.preventDefault();
  const matchId = normalizeMatchId(elements.matchIdInput.value);
  if (!matchId) {
    showReplayError("比赛 ID 格式不正确", "请输入至少 5 位数字，或粘贴包含 match 参数的比赛链接。");
    elements.matchIdInput.focus();
    return;
  }
  elements.matchIdInput.value = matchId;
  setReplayLoading(true);
  showReplayLoading(matchId);

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${OPENDOTA_MATCH_API}${encodeURIComponent(matchId)}`, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (response.status === 404) {
      throw new Error("找不到这场比赛");
    }
    if (!response.ok) {
      if (response.status === 403 || response.status === 429) {
        throw new Error("查询服务暂时限流，请稍后再试");
      }
      throw new Error(`查询服务返回 ${response.status}`);
    }
    const match = await response.json();
    const replayUrl =
      normalizeReplayUrl(match.replay_url) ||
      buildReplayUrl(matchId, match.cluster, match.replay_salt);
    if (!replayUrl) {
      throw new Error("这场比赛没有可用的 replay salt");
    }
    renderReplayResult(matchId, match, replayUrl);
  } catch (error) {
    const message =
      error.name === "AbortError"
        ? "查询超过 12 秒，请稍后重试。"
        : error instanceof TypeError
          ? "查询服务暂时无法连接，请检查网络后重试。"
          : error.message || "暂时无法获取这场比赛的录像信息。";
    showReplayError("暂时无法获取录像", message);
  } finally {
    window.clearTimeout(timeoutId);
    setReplayLoading(false);
  }
}

function buildManualReplay(event) {
  event.preventDefault();
  const matchId = normalizeMatchId(elements.matchIdInput.value);
  const replayUrl = buildReplayUrl(
    matchId,
    elements.replayClusterInput.value,
    elements.replaySaltInput.value,
  );
  if (!matchId) {
    showReplayError("还缺比赛 ID", "先在上方输入比赛 ID，再生成录像地址。");
    elements.matchIdInput.focus();
    return;
  }
  if (!replayUrl) {
    showReplayError("参数不完整", "请填写数字格式的 Cluster 和 Replay salt。");
    return;
  }
  renderReplayResult(matchId, { cluster: elements.replayClusterInput.value }, replayUrl, {
    manual: true,
  });
}

async function copyReplayUrl() {
  if (!state.replayUrl) {
    return;
  }
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(state.replayUrl);
    } else {
      const input = document.createElement("textarea");
      input.value = state.replayUrl;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.append(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    elements.copyReplayButton.textContent = "地址已复制";
    window.setTimeout(() => {
      elements.copyReplayButton.textContent = "复制下载地址";
    }, 1800);
    showInlineMessage("下载地址已复制，请粘贴到新标签页打开");
  } catch {
    showInlineMessage("复制失败，请手动选择地址");
  }
}

function replayMatchIdFromFilename(filename) {
  const basename = String(filename || "")
    .trim()
    .replace(/\.bz2$/i, "")
    .replace(/\.dem$/i, "");
  const fileMatch = basename.match(/^(\d{5,15})(?:_\d+)?$/);
  return fileMatch?.[1] || state.replayMatchId || normalizeMatchId(elements.matchIdInput.value);
}

function outputReplayFilename(file) {
  const matchId = replayMatchIdFromFilename(file?.name);
  return matchId ? `${matchId}.dem` : "replay.dem";
}

function setReplayProcessorStatus(message, tone = "") {
  elements.processorStatus.textContent = message;
  elements.processorStatus.classList.toggle("is-error", tone === "error");
  elements.processorStatus.classList.toggle("is-success", tone === "success");
}

function selectReplayFile(file) {
  if (!file) {
    return;
  }
  if (!/\.bz2$/i.test(file.name)) {
    state.selectedReplayFile = null;
    elements.processReplayButton.disabled = true;
    setReplayProcessorStatus("请选择以 .bz2 结尾的 Dota 2 录像压缩包。", "error");
    return;
  }
  state.selectedReplayFile = file;
  elements.processorFileName.textContent = file.name;
  elements.processorFileMeta.textContent = `${formatBytes(file.size)} · 只在当前浏览器中处理`;
  elements.processorOutputName.textContent = outputReplayFilename(file);
  elements.processReplayButton.disabled = false;
  setReplayProcessorStatus("文件已就绪，点击下方按钮开始解压。");
}

function finishReplayProcessing() {
  state.replayProcessorWorker?.terminate();
  state.replayProcessorWorker = null;
  elements.processorProgress.hidden = true;
  elements.processReplayButton.disabled = !state.selectedReplayFile;
  elements.processReplayButton.textContent = "解压并下载 .dem";
}

function saveReplayBuffer(buffer, filename) {
  const blob = new Blob([buffer], { type: "application/octet-stream" });
  const objectUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = objectUrl;
  downloadLink.download = filename;
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

async function processReplayFile() {
  const file = state.selectedReplayFile;
  if (!file || state.replayProcessorWorker) {
    return;
  }
  if (!("Worker" in window)) {
    setReplayProcessorStatus("当前浏览器不支持本地解压，请换用新版 Chrome 或 Edge。", "error");
    return;
  }
  elements.processReplayButton.disabled = true;
  elements.processReplayButton.textContent = "正在解压…";
  elements.processorProgress.hidden = false;
  setReplayProcessorStatus(
    file.size > 200 * 1024 * 1024
      ? "录像较大，解压可能需要一分钟以上，请保持页面打开。"
      : "正在本机解压，较大的录像可能需要几十秒，请保持页面打开。",
  );

  try {
    const worker = new Worker("replay-worker.js?v=1");
    state.replayProcessorWorker = worker;
    worker.addEventListener("message", (event) => {
      if (event.data?.type === "complete") {
        const filename = outputReplayFilename(file);
        saveReplayBuffer(event.data.buffer, filename);
        setReplayProcessorStatus(`已完成：${filename} 已开始下载。`, "success");
        showInlineMessage(`解压完成，已生成 ${filename}`);
        finishReplayProcessing();
        return;
      }
      if (event.data?.type === "error") {
        setReplayProcessorStatus(`解压失败：${event.data.message || "文件可能不完整"}`, "error");
        finishReplayProcessing();
      }
    });
    worker.addEventListener("error", () => {
      const localHint =
        window.location.protocol === "file:"
          ? "请从本地服务或线上页面打开此工具后再试。"
          : "请刷新页面后重试。";
      setReplayProcessorStatus(`解压组件无法启动，${localHint}`, "error");
      finishReplayProcessing();
    });
    const buffer = await file.arrayBuffer();
    worker.postMessage({ buffer }, [buffer]);
  } catch (error) {
    setReplayProcessorStatus(
      error instanceof Error ? `无法读取文件：${error.message}` : "无法读取这个文件。",
      "error",
    );
    finishReplayProcessing();
  }
}

function handleReplayDrop(event) {
  event.preventDefault();
  elements.replayDropzone.classList.remove("is-dragging");
  selectReplayFile(event.dataTransfer?.files?.[0]);
}

// =========================================================================
// Event Binding & Initialization
// =========================================================================

function bindEvents() {
  elements.toolNavButtons.forEach((button) => {
    button.addEventListener("click", () => setActiveView(button.dataset.view));
  });
  window.addEventListener("hashchange", () =>
    setActiveView(viewFromLocation(), { updateHash: false }),
  );

  elements.presetButtons.forEach((btn) => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });

  elements.pcAudioSwitch.addEventListener("change", () => {
    pushCoachSettings({ pcAudioEnabled: elements.pcAudioSwitch.checked });
  });
  elements.overlaySwitch.addEventListener("change", () => {
    pushCoachSettings({ overlayEnabled: elements.overlaySwitch.checked });
  });
  elements.overlayPositionSelect.addEventListener("change", () => {
    pushCoachSettings({ overlayPosition: elements.overlayPositionSelect.value });
  });
  elements.testVoiceButton.addEventListener("click", handleTestVoice);
  elements.simulateChenButton.addEventListener("click", handleSimulateChen);

  elements.startButton.addEventListener("click", startMatch);
  elements.pauseButton.addEventListener("click", togglePause);
  elements.resetButton.addEventListener("click", resetMatch);

  elements.syncAnchorButtons.forEach((button) => {
    button.addEventListener("click", () => syncToSeconds(Number(button.dataset.syncAnchor)));
  });
  elements.syncTimeButton.addEventListener("click", syncMatchTime);
  elements.syncBeforeButton.addEventListener("click", () => setPickerSign("sync", -1, true));
  elements.syncAfterButton.addEventListener("click", () => setPickerSign("sync", 1, true));
  elements.syncMinuteInput.addEventListener("input", () => {
    state.syncDirty = true;
  });
  elements.syncSecondInput.addEventListener("input", () => {
    state.syncDirty = true;
  });
  elements.syncMinuteInput.addEventListener("change", () => pickerSeconds("sync"));
  elements.syncSecondInput.addEventListener("change", () => pickerSeconds("sync"));
  [elements.syncMinuteInput, elements.syncSecondInput].forEach((input) => {
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        syncMatchTime();
      }
    });
  });
  elements.syncStepButtons.forEach((button) => {
    button.addEventListener("click", () => adjustSyncTime(Number(button.dataset.syncStep)));
  });

  elements.reminderBeforeButton.addEventListener("click", () => setPickerSign("reminder", -1));
  elements.reminderAfterButton.addEventListener("click", () => setPickerSign("reminder", 1));
  elements.reminderMinuteInput.addEventListener("input", updateReminderTimeInput);
  elements.reminderSecondInput.addEventListener("input", updateReminderTimeInput);
  elements.reminderMinuteInput.addEventListener("change", updateReminderTimeInput);
  elements.reminderSecondInput.addEventListener("change", updateReminderTimeInput);
  elements.reminderQuickButtons.forEach((button) => {
    button.addEventListener("click", () =>
      setPickerSeconds("reminder", Number(button.dataset.reminderTime)),
    );
  });
  elements.reminderStepButtons.forEach((button) => {
    button.addEventListener("click", () => adjustReminderTime(Number(button.dataset.reminderStep)));
  });

  elements.enabledSwitch.addEventListener("change", () => {
    unlockAudioEngine();
    state.alertsEnabled = elements.enabledSwitch.checked;
    saveState();
    render(false);
  });
  elements.reminderForm.addEventListener("submit", upsertReminder);
  elements.resetDefaultsButton.addEventListener("click", resetDefaults);
  elements.dismissToastButton.addEventListener("click", hideToast);
  elements.soundButton.addEventListener("click", enableBrowserNotifications);
  elements.importVoicesButton.addEventListener("click", () => elements.voiceFileInput.click());
  elements.voiceFileInput.addEventListener("change", () =>
    importVoiceFiles(elements.voiceFileInput.files),
  );
  elements.exportConfigButton.addEventListener("click", exportConfig);
  elements.importConfigButton.addEventListener("click", () => elements.configFileInput.click());
  elements.configFileInput.addEventListener("change", () => {
    const [file] = elements.configFileInput.files;
    if (file) {
      importConfigFile(file);
    }
  });

  // Spacebar toggles pause/resume in manual mode when not typing
  document.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || state.activeView !== "reminder") {
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON") {
      return;
    }
    if (state.running && !isGsiLiveMatch()) {
      event.preventDefault();
      togglePause();
    }
  });

  // Replay workspace bindings
  elements.replayForm.addEventListener("submit", lookupReplay);
  elements.manualReplayForm.addEventListener("submit", buildManualReplay);
  elements.copyReplayButton.addEventListener("click", copyReplayUrl);
  elements.selectReplayFileButton.addEventListener("click", (event) => {
    event.stopPropagation();
    elements.replayFileInput.click();
  });
  elements.replayDropzone.addEventListener("click", () => elements.replayFileInput.click());
  elements.replayFileInput.addEventListener("change", () => {
    selectReplayFile(elements.replayFileInput.files?.[0]);
  });
  elements.replayDropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    elements.replayDropzone.classList.add("is-dragging");
  });
  elements.replayDropzone.addEventListener("dragleave", () => {
    elements.replayDropzone.classList.remove("is-dragging");
  });
  elements.replayDropzone.addEventListener("drop", handleReplayDrop);
  elements.processReplayButton.addEventListener("click", processReplayFile);
  document.addEventListener("visibilitychange", handleVisibilityChange);
}

async function loadSharedRules() {
  try {
    const resp = await fetch("coach-rules.json?v=15", { cache: "no-cache" });
    if (resp.ok) {
      const json = await resp.json();
      if (json?.presets?.chen) {
        state.rules = json;
      }
    }
  } catch {
    // Fallback to embedded FALLBACK_RULES (e.g. file://)
  }
}

async function init() {
  await loadSharedRules();

  const saved = loadState();
  state.activePreset = saved.preset;
  state.reminders = saved.reminders;
  state.categories = saved.categories;
  state.alertsEnabled = saved.alertsEnabled;
  saveState();

  try {
    state.voices = sortedVoicesByName([...allBuiltinVoices(), ...(await getAllVoices())]);
  } catch {
    state.voices = sortedVoicesByName(allBuiltinVoices());
  }

  setPickerSeconds("sync", MATCH_START_SECONDS);
  setPickerSeconds("reminder", INITIAL_REMINDER_SECONDS);

  bindEvents();
  setActiveView(viewFromLocation(), { updateHash: false });
  render(true);
  startTicker();
  probeCoachBackend();
}

init();
