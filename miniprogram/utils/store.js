/* 本地存储主存储层
   storage 优先，Turso 同步见 utils/turso.js（异步，不阻塞） */
const KEYS = {
  PROFILE: "profile",
  SETTINGS: "settings",
  SESSIONS: "dictation_sessions",
  WRONG: "wrong_book",
  EN_WRONG: "wrong_book_en",
  PROGRESS: "progress",
};

const DEFAULT_SETTINGS = {
  speechRate: 0,      // TTS 语速 -1~1
  intervalSec: 15,    // 报词间隔秒
  repeatCount: 1,     // 每词重复次数
  order: "seq",       // seq | random
  showPinyin: false,  // 报默时显示拼音提示
  voiceType: 101001,  // 腾讯云 TTS 音色（101001 智瑜·女声）
};

const DEFAULT_PROFILE = {
  grade: 3,
  term: 1,
  version: "人教版",
};

/* 可用音色白名单（基础音色，走基础语音合成资源包）
   大模型音色（403000/502007/403006 等）走独立资源包，耗尽后 API 报
   PkgExhausted → 无声；读取时校验，非法值回退默认 */
const VALID_VOICES = [101001, 101002, 101004, 101006, 101015, 101016];

function get(key, def) {
  try {
    const v = wx.getStorageSync(key);
    return v === "" || v === undefined || v === null ? def : v;
  } catch (e) {
    return def;
  }
}

function set(key, value) {
  try {
    wx.setStorageSync(key, value);
  } catch (e) {
    console.error("storage set fail", key, e);
  }
}

function initDefaults() {
  if (!get(KEYS.SETTINGS, null)) set(KEYS.SETTINGS, DEFAULT_SETTINGS);
  if (!get(KEYS.PROFILE, null)) set(KEYS.PROFILE, DEFAULT_PROFILE);
  if (!get(KEYS.SESSIONS, null)) set(KEYS.SESSIONS, []);
  if (!get(KEYS.WRONG, null)) set(KEYS.WRONG, []);
  if (!get(KEYS.EN_WRONG, null)) set(KEYS.EN_WRONG, []);
}

/* ---------- 教材 profile ---------- */
const getProfile = () => get(KEYS.PROFILE, DEFAULT_PROFILE);
const saveProfile = (p) => set(KEYS.PROFILE, p);

/* ---------- 报默参数 ----------
   本地为主存储；改动时推送 Turso settings 表（key='settings'，value=JSON+savedAt）
   启动时 pullSettingsFromCloud() 拉取合并（savedAt 新者胜），多设备设置跟随 */
const getSettings = () => {
  const s = Object.assign({}, DEFAULT_SETTINGS, get(KEYS.SETTINGS, {}));
  if (!VALID_VOICES.includes(Number(s.voiceType))) s.voiceType = DEFAULT_SETTINGS.voiceType;
  return s;
};
const saveSettings = (patch) => {
  const s = Object.assign(getSettings(), patch);
  s.savedAt = new Date().toISOString();
  set(KEYS.SETTINGS, s);
  syncSettingsToCloud(s);
  return s;
};

/* 设置上云：整包一行 upsert，失败静默 */
function syncSettingsToCloud(s) {
  const turso = require("./turso");
  turso
    .exec(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('settings', ?)",
      [JSON.stringify({ data: s, savedAt: s.savedAt })]
    )
    .catch(() => {});
}

/* 启动拉取：云端 savedAt 较新则采纳（多设备以最近修改为准） */
function pullSettingsFromCloud() {
  const turso = require("./turso");
  turso
    .execRaw("SELECT value FROM settings WHERE key = 'settings'")
    .then((rows) => {
      if (!rows.length) return;
      try {
        const cloud = JSON.parse(rows[0].value);
        if (!cloud || !cloud.data || !cloud.savedAt) return;
        const local = getSettings();
        if (String(cloud.savedAt) > String(local.savedAt || "")) {
          set(KEYS.SETTINGS, Object.assign({}, DEFAULT_SETTINGS, cloud.data));
        }
      } catch (e) {
        /* 云端数据异常，忽略 */
      }
    })
    .catch(() => {});
}

/* ---------- 报默记录 ---------- */
function addSession(session) {
  const list = get(KEYS.SESSIONS, []);
  const record = Object.assign(
    { id: `s_${Date.now()}`, date: new Date().toISOString() },
    session
  );
  list.unshift(record);
  if (list.length > 500) list.length = 500; // 防膨胀
  set(KEYS.SESSIONS, list);
  syncSessionToCloud(record);
  return record;
}

const getSessions = () => get(KEYS.SESSIONS, []);

/* 最近 n 天正确率（首页统计卡） */
function getWeeklyAccuracy() {
  const now = Date.now();
  const week = getSessions().filter(
    (s) => now - new Date(s.date).getTime() < 7 * 86400e3
  );
  const total = week.reduce((a, s) => a + s.total, 0);
  const correct = week.reduce((a, s) => a + s.correct, 0);
  return total ? Math.round((correct / total) * 100) : null;
}

/* ---------- 学习统计（v0.8.0 周报增强） ---------- */
/** 连续学习天数：从今天（或昨天）往前数有 session 的连续天数 */
function getStudyStreak() {
  const sessions = get(KEYS.SESSIONS, []);
  const active = new Set(
    sessions.map((s) => {
      const d = new Date(s.date);
      return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    })
  );
  const key = (offset) => {
    const d = new Date(Date.now() - offset * 86400e3);
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  };
  // 今天没学则从昨天起算（当天还没学不断签）
  let start = active.has(key(0)) ? 0 : 1;
  if (!active.has(key(start))) return 0;
  let streak = 0;
  while (active.has(key(start))) { streak++; start++; }
  return streak;
}

/** 近 7 天分科正确率：{ chinese: {total, correct, pct}, english: {...} } */
function getSubjectStats() {
  const DAY = 86400e3;
  const cutoff = Date.now() - 7 * DAY;
  const out = {
    chinese: { total: 0, correct: 0, pct: null },
    english: { total: 0, correct: 0, pct: null },
  };
  get(KEYS.SESSIONS, []).forEach((s) => {
    if (new Date(s.date).getTime() < cutoff) return;
    const isEn = s.mode === "english" || s.listType === "english";
    const k = isEn ? "english" : "chinese";
    out[k].total += s.total || 0;
    out[k].correct += s.correct || 0;
  });
  Object.keys(out).forEach((k) => {
    const v = out[k];
    v.pct = v.total ? Math.round((v.correct / v.total) * 100) : null;
  });
  return out;
}

/* ---------- 错题本（v0.7.0 艾宾浩斯间隔重复） ----------
   stage 0-4 → 间隔 [1,2,4,7,15] 天；答对 stage++，越过顶则毕业；答错 stage 归零。
   兼容旧数据：无 stage/dueAt 者按 stage=0、立即到期处理；correctStreak 保留展示但不再作为毕业依据。 */
const REVIEW_INTERVALS = [1, 2, 4, 7, 15]; // 天
const DAY_MS = 86400e3;

function dueAfter(stage) {
  const days = REVIEW_INTERVALS[Math.min(stage, REVIEW_INTERVALS.length - 1)];
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

function updateWrongBook(word, pinyin, isCorrect) {
  const list = get(KEYS.WRONG, []);
  let item = list.find((w) => w.word === word);
  if (!item) {
    if (isCorrect) return null;
    item = {
      word,
      pinyin: pinyin || "",
      wrongCount: 0,
      lastWrongAt: "",
      correctStreak: 0,
      stage: 0,
      dueAt: "",
      mastered: false,
    };
    list.push(item);
  }
  if (item.mastered) return item;
  if (typeof item.stage !== "number") item.stage = 0; // 旧数据兼容
  if (isCorrect) {
    item.correctStreak = (item.correctStreak || 0) + 1;
    item.stage += 1;
    if (item.stage >= REVIEW_INTERVALS.length) {
      item.mastered = true;
      item.dueAt = "";
    } else {
      item.dueAt = dueAfter(item.stage);
    }
  } else {
    item.wrongCount = (item.wrongCount || 0) + 1;
    item.correctStreak = 0;
    item.stage = 0;
    item.dueAt = dueAfter(0);
    item.lastWrongAt = new Date().toISOString();
    if (pinyin) item.pinyin = pinyin;
  }
  set(KEYS.WRONG, list);
  syncWrongToCloud();
  return item;
}

const getWrongBook = () =>
  get(KEYS.WRONG, []).filter((w) => !w.mastered);

/** 到期需复习的错词（含旧数据无 dueAt 者）；按"先到期、再错得多"排序 */
const getDueWrongBook = () =>
  getWrongBook()
    .filter((w) => !w.dueAt || new Date(w.dueAt).getTime() <= Date.now())
    .sort((a, b) => {
      const ta = a.dueAt ? new Date(a.dueAt).getTime() : 0;
      const tb = b.dueAt ? new Date(b.dueAt).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return (b.wrongCount || 0) - (a.wrongCount || 0);
    });

/** 下次复习日期文字（MM-DD），用于错题本展示 */
function dueText(w) {
  if (!w || !w.dueAt) return "待复习";
  const d = new Date(w.dueAt);
  const p = (n) => (n < 10 ? "0" + n : "" + n);
  return `${d.getMonth() + 1}-${p(d.getDate())}`;
}

/* ------- 英语错词池（v0.9.0 与语文对齐的间隔重复） -------
   独立 key wrong_book_en；{en, zh, wrongCount, okStreak, stage, dueAt, mastered}
   兼容旧数据：无 stage 按 0；okStreak 保留展示但毕业改由 stage 决定。 */
function updateEnWrongBook(w, ok) {
  const list = get(KEYS.EN_WRONG, []);
  let item = list.find((x) => x.en === w.en);
  if (!item) {
    if (ok) return null;
    item = {
      en: w.en,
      zh: w.zh || "",
      wrongCount: 0,
      okStreak: 0,
      stage: 0,
      dueAt: "",
      mastered: false,
    };
    list.push(item);
  }
  if (item.mastered) return item;
  if (typeof item.stage !== "number") item.stage = 0;
  if (ok) {
    item.okStreak = (item.okStreak || 0) + 1;
    item.stage += 1;
    if (item.stage >= REVIEW_INTERVALS.length) {
      item.mastered = true;
      item.dueAt = "";
    } else {
      item.dueAt = dueAfter(item.stage);
    }
  } else {
    item.wrongCount = (item.wrongCount || 0) + 1;
    item.okStreak = 0;
    item.stage = 0;
    item.dueAt = dueAfter(0);
    if (w.zh) item.zh = w.zh;
  }
  set(KEYS.EN_WRONG, list.filter((x) => !x.mastered).slice(-100));
  return item;
}

const getEnWrongBook = () => get(KEYS.EN_WRONG, []).filter((w) => !w.mastered);

/** 英语到期错词（含旧数据无 dueAt 者），按到期时间优先 */
const getEnDueWrongBook = () =>
  getEnWrongBook()
    .filter((w) => !w.dueAt || new Date(w.dueAt).getTime() <= Date.now())
    .sort((a, b) => {
      const ta = a.dueAt ? new Date(a.dueAt).getTime() : 0;
      const tb = b.dueAt ? new Date(b.dueAt).getTime() : 0;
      if (ta !== tb) return ta - tb;
      return (b.wrongCount || 0) - (a.wrongCount || 0);
    });

/* ---------- 报默断点 ---------- */
const getProgress = () => get(KEYS.PROGRESS, null);
const saveProgress = (p) => set(KEYS.PROGRESS, p);
const clearProgress = () => set(KEYS.PROGRESS, null);

/* ---------- 自定义词表（M2） ----------
   [{id, name, words:[{word, pinyin}], createdAt}] */
const getCustomLists = () => get("custom_lists", []);
const saveCustomList = (name, rawWords, id) => {
  const list = getCustomLists();
  const words = rawWords
    .map((w) => String(w).trim())
    .filter((w) => w)
    .map((w) => ({ word: w.slice(0, 10), pinyin: "" }));
  let lid = id;
  if (lid) {
    const it = list.find((x) => x.id === lid);
    if (it) {
      it.name = name;
      it.words = words;
    }
  } else {
    lid = "cl_" + Date.now();
    list.unshift({ id: lid, name, words, createdAt: new Date().toISOString() });
  }
  set("custom_lists", list.slice(0, 20)); // 防膨胀
  return lid;
};
const getCustomList = (lid) => getCustomLists().find((x) => x.id === lid) || null;
const deleteCustomList = (lid) => {
  set("custom_lists", getCustomLists().filter((x) => x.id !== lid));
};

/* 自定义词补拼音：从课本词库建 字→拼音 映射，逐字拼 */
function fillPinyinForCustom() {
  const vocab = require("../data/vocab/index");
  const grade = (module.exports.getProfile ? module.exports.getProfile().grade : 0) || 3;
  const charMap = {};
  let gradeWords = vocab.getAllWords(grade, 1).concat(vocab.getAllWords(grade, 2));
  gradeWords.forEach((w) => {
    const pys = String(w.pinyin || "").split(/\s+/);
    w.word.split("").forEach((ch, i) => {
      if (pys[i] && !charMap[ch]) charMap[ch] = pys[i];
    });
  });
  const lists = getCustomLists();
  let changed = false;
  lists.forEach((l) =>
    l.words.forEach((w) => {
      if (w.pinyin) return;
      const pys = w.word
        .split("")
        .map((ch) => charMap[ch] || "?")
        .join(" ");
      if (!pys.includes("?")) {
        w.pinyin = pys;
        changed = true;
      }
    })
  );
  if (changed) set("custom_lists", lists);
  return charMap;
}

/* ---------- Turso 云同步（fire-and-forget，失败静默） ---------- */
function syncSessionToCloud(record) {
  const turso = require("./turso");
  turso
    .exec(
      "INSERT OR REPLACE INTO sessions (id, created_at, unit, list_type, mode, total, correct, words_json) VALUES (?,?,?,?,?,?,?,?)",
      [
        record.id,
        record.date,
        record.unit || 0,
        record.listType || "",
        record.mode || "voice",
        record.total || 0,
        record.correct || 0,
        JSON.stringify(record.words || []),
      ]
    )
    .catch(() => {});
}

function syncWrongToCloud() {
  const turso = require("./turso");
  const list = get(KEYS.WRONG, []);
  Promise.all(
    list.map((w) =>
      turso
        .exec(
          "INSERT OR REPLACE INTO wrong_book (word, pinyin, wrong_count, last_wrong_at, correct_streak, mastered, review_stage, due_at) VALUES (?,?,?,?,?,?,?,?)",
          [
            w.word,
            w.pinyin || "",
            w.wrongCount,
            w.lastWrongAt || "",
            w.correctStreak,
            w.mastered ? 1 : 0,
            w.stage || 0,
            w.dueAt || "",
          ]
        )
        .catch(() => {})
    )
  );
}

/* 启动拉取：本地错词缺 stage/dueAt 时用云端补全（旧设备升级/多设备同步）
   只补空缺，不插入云端独有词、不覆盖本地已有进度 —— 本地仍是主存储 */
function pullWrongFromCloud() {
  const turso = require("./turso");
  turso
    .execRaw("SELECT word, review_stage, due_at FROM wrong_book")
    .then((rows) => {
      if (!rows || !rows.length) return;
      const cloud = {};
      rows.forEach((r) => {
        cloud[r.word] = { stage: Number(r.review_stage) || 0, dueAt: r.due_at || "" };
      });
      const list = get(KEYS.WRONG, []);
      let changed = false;
      list.forEach((w) => {
        const c = cloud[w.word];
        if (!c) return;
        if (typeof w.stage !== "number" && c.stage) { w.stage = c.stage; changed = true; }
        if (!w.dueAt && c.dueAt) { w.dueAt = c.dueAt; changed = true; }
      });
      if (changed) set(KEYS.WRONG, list);
    })
    .catch(() => {});
}

module.exports = {
  KEYS,
  DEFAULT_SETTINGS,
  initDefaults,
  getProfile,
  saveProfile,
  getSettings,
  saveSettings,
  pullSettingsFromCloud,
  pullWrongFromCloud,
  addSession,
  getSessions,
  getWeeklyAccuracy,
  getStudyStreak,
  getSubjectStats,
  updateWrongBook,
  getWrongBook,
  getDueWrongBook,
  dueText,
  updateEnWrongBook,
  getEnWrongBook,
  getEnDueWrongBook,
  REVIEW_INTERVALS,
  getProgress,
  saveProgress,
  clearProgress,
  getCustomLists,
  saveCustomList,
  getCustomList,
  deleteCustomList,
  fillPinyinForCustom,
};
