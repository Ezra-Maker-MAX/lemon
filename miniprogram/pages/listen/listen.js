/* 视频精听页（v0.12.0）
   移植小鹦看看「视频播放与精听」能力，按小程序能力降级落地：
   - <video> 原生播放 + cover-view 字幕叠层（原生组件层级，普通 view 盖不住）
   - 倍速 / A-B 复读 / 单句循环（timeupdate + seek 实现）
   - 字幕轨：导入 SRT/VTT 或粘贴文本，解析时间轴；点句跳转、点词释义入错词本
   视频音轨自动转字幕在小程序不可行（无音轨提取 API），本版不做。 */
const store = require("../../utils/store");

const K_SRT = "listen_srt";
const K_RATE = "listen_rate";
const K_LOOP = "listen_loop";
const RATES = [0.75, 1, 1.25, 1.5, 2];

/* ---- 时间轴解析 ---- */
function parseTime(str) {
  const s = String(str).trim().replace(",", ".");
  const p = s.split(":");
  let h = 0, m = 0, sec = 0;
  if (p.length === 3) { h = +p[0] || 0; m = +p[1] || 0; sec = +p[2] || 0; }
  else if (p.length === 2) { m = +p[0] || 0; sec = +p[1] || 0; }
  else { sec = +p[0] || 0; }
  return h * 3600 + m * 60 + sec;
}

function parseSubtitle(raw) {
  const text = String(raw || "").replace(/\r/g, "");
  const blocks = text.split(/\n{2,}/);
  const lines = [];
  blocks.forEach((b) => {
    const ls = b.split("\n").map((x) => x.trim()).filter(Boolean);
    const ti = ls.findIndex((x) => x.indexOf("-->") >= 0);
    if (ti < 0) return;
    const tp = ls[ti].split("-->");
    if (tp.length < 2) return;
    const start = parseTime(tp[0]);
    const end = parseTime(tp[1].trim().split(/\s+/)[0]);
    const content = ls.slice(ti + 1).join(" ").replace(/<[^>]*>/g, "").trim();
    if (content && end > start) lines.push({ start, end, text: content });
  });
  return lines.sort((a, b) => a.start - b.start);
}

/* 把句子切成可点词（保留标点为普通文本） */
function tokenize(text) {
  const out = [];
  const re = /[A-Za-z]+(?:['’-][A-Za-z]+)*/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push({ t: text.slice(last, m.index), w: "" });
    out.push({ t: m[0], w: m[0].toLowerCase() });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ t: text.slice(last), w: "" });
  return out;
}

function fmt(sec) {
  if (sec === null || sec === undefined || !isFinite(sec)) return "--:--";
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60), ss = s % 60;
  return `${mm < 10 ? "0" : ""}${mm}:${ss < 10 ? "0" : ""}${ss}`;
}

Page({
  data: {
    videoSrc: "",
    hasVideo: false,
    playing: false,
    currentTime: 0,
    currentTimeFmt: "--:--",
    duration: 0,
    durationFmt: "--:--",
    currentText: "—",
    scrollTo: "",
    rateIdx: 1,
    rates: RATES,
    rate: 1,
    abA: null,
    abB: null,
    abAFmt: "--:--",
    abBFmt: "--:--",
    abOn: false,
    loopOne: false,
    lines: [],          // [{start,end,text,tokens,active}]
    activeIdx: -1,
    wordCard: null,     // {word, phonetic, meanings, example, busy, added}
    pasteText: "",
    showImport: false,
  },

  onLoad() {
    this.videoCtx = wx.createVideoContext("listenVideo", this);
    const raw = wx.getStorageSync(K_SRT) || "";
    const rate = wx.getStorageSync(K_RATE) || 1;
    const idx = RATES.indexOf(rate);
    this.setData({
      pasteText: raw,
      rate,
      rateIdx: idx < 0 ? 1 : idx,
      loopOne: !!wx.getStorageSync(K_LOOP),
    });
    if (raw) this.applySubtitle(raw, true);
  },

  onUnload() {
    if (this.videoCtx) this.videoCtx.pause();
  },

  /* ---------- 视频 ---------- */
  chooseVideo() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["video"],
      sourceType: ["album"],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        this._idx = -1;
        this.setData({ videoSrc: f.tempFilePath, hasVideo: true, playing: false, currentText: "—" });
      },
      fail: (e) => {
        if (e.errMsg && e.errMsg.indexOf("cancel") < 0) wx.showToast({ title: "选视频失败", icon: "none" });
      },
    });
  },

  onTimeUpdate(e) {
    const t = e.detail.currentTime || 0;
    const d = this.data;
    this.setData({ currentTime: t, currentTimeFmt: fmt(t) });

    // A-B 复读
    if (d.abOn && d.abA !== null && d.abB !== null && d.abB > d.abA + 0.3 && t >= d.abB) {
      this.videoCtx.seek(d.abA);
      return;
    }

    // 当前句：从缓存索引向后找，找不到再从头找（字幕按时间有序）
    const lines = d.lines;
    if (!lines.length) return;
    let i = typeof this._idx === "number" && this._idx >= 0 ? this._idx : 0;
    if (i >= lines.length || !lines[i] || t >= lines[i].end || t < lines[i].start) {
      i = lines.findIndex((l) => t >= l.start && t < l.end);
    }
    if (i < 0) {
      if (this._idx !== -1) this.setData({ activeIdx: -1, currentText: "—" });
      this._idx = -1;
      return;
    }
    if (i !== this._idx) {
      this._idx = i;
      const patch = { activeIdx: i, currentText: lines[i].text };
      // 单句循环：到句尾回跳
      if (d.loopOne && t >= lines[i].end - 0.15) {
        this.videoCtx.seek(lines[i].start);
      }
      // 自动滚动字幕列表到当前句
      patch.scrollTo = "line-" + i;
      this.setData(patch);
      return;
    }
    // 同一句内也要检查单句循环
    if (d.loopOne && t >= lines[i].end - 0.15) this.videoCtx.seek(lines[i].start);
  },

  onPlay() { this.setData({ playing: true }); },
  onPause() { this.setData({ playing: false }); },
  onEnded() { this.setData({ playing: false }); },
  onLoadedMeta(e) {
    const duration = e.detail.duration || 0;
    this.setData({ duration, durationFmt: fmt(duration) });
  },

  togglePlay() {
    if (!this.data.hasVideo) return;
    if (this.data.playing) this.videoCtx.pause();
    else this.videoCtx.play();
  },

  setRate(e) {
    const idx = Number(e.currentTarget.dataset.i);
    const rate = RATES[idx];
    if (!rate) return;
    this.videoCtx.playbackRate(rate);
    wx.setStorageSync(K_RATE, rate);
    this.setData({ rateIdx: idx, rate });
  },

  setA() {
    const t = this.data.currentTime;
    this.setData({ abA: t, abAFmt: fmt(t) });
    wx.showToast({ title: "A 点 " + fmt(t), icon: "none" });
  },
  setB() {
    const t = this.data.currentTime;
    this.setData({ abB: t, abBFmt: fmt(t) });
    wx.showToast({ title: "B 点 " + fmt(t), icon: "none" });
  },
  toggleAB() {
    const d = this.data;
    if (d.abA === null || d.abB === null || d.abB <= d.abA) {
      wx.showToast({ title: "先设 A、B 两点（B 晚于 A）", icon: "none" });
      return;
    }
    this.setData({ abOn: !d.abOn, loopOne: false });
    wx.setStorageSync(K_LOOP, false);
  },
  clearAB() {
    this.setData({ abA: null, abB: null, abAFmt: "--:--", abBFmt: "--:--", abOn: false });
  },
  toggleLoop() {
    const loopOne = !this.data.loopOne;
    this.setData({ loopOne, abOn: false });
    wx.setStorageSync(K_LOOP, loopOne);
  },

  /* ---------- 字幕 ---------- */
  toggleImport() { this.setData({ showImport: !this.data.showImport }); },
  onPaste(e) { this.setData({ pasteText: e.detail.value }); },

  importFile() {
    wx.chooseMessageFile({
      count: 1,
      type: "file",
      extension: ["srt", "vtt", "txt"],
      success: (res) => {
        const f = res.tempFiles && res.tempFiles[0];
        if (!f) return;
        try {
          const raw = wx.getFileSystemManager().readFileSync(f.path, "utf8");
          this.setData({ pasteText: raw });
          this.applySubtitle(raw);
        } catch (err) {
          wx.showToast({ title: "读取字幕文件失败", icon: "none" });
        }
      },
      fail: (e) => {
        if (e.errMsg && e.errMsg.indexOf("cancel") < 0) wx.showToast({ title: "选文件失败", icon: "none" });
      },
    });
  },

  applyFromPaste() { this.applySubtitle(this.data.pasteText); },

  applySubtitle(raw, silent) {
    const lines = parseSubtitle(raw);
    if (!lines.length) {
      if (!silent) wx.showToast({ title: "没解析出字幕（需 SRT/VTT 时间轴）", icon: "none" });
      return;
    }
    wx.setStorageSync(K_SRT, String(raw).slice(0, 500000));
    this._idx = -1;
    this.setData({
      lines: lines.map((l) => ({ ...l, tokens: tokenize(l.text), timeFmt: fmt(l.start) })),
      activeIdx: -1,
      currentText: lines[0].text,
    });
    if (!silent) wx.showToast({ title: `已载入 ${lines.length} 句字幕`, icon: "none" });
  },

  clearSubtitle() {
    wx.removeStorageSync(K_SRT);
    this._idx = -1;
    this.setData({ lines: [], activeIdx: -1, currentText: "—", pasteText: "" });
  },

  seekLine(e) {
    const i = Number(e.currentTarget.dataset.i);
    const l = this.data.lines[i];
    if (!l || !this.data.hasVideo) return;
    this.videoCtx.seek(l.start + 0.01);
    this.videoCtx.play();
  },

  /* ---------- 点词释义 → 错词本 ---------- */
  onWordTap(e) {
    const w = e.currentTarget.dataset.w;
    if (!w || this.data.wordCard && this.data.wordCard.busy) return;
    const existing = store.getEnWrongBook().find((x) => x.en === w);
    this.setData({
      wordCard: { word: w, phonetic: "", meanings: [], example: "", busy: true, added: !!existing },
    });
    wx.cloud
      .callFunction({ name: "ai", data: { action: "explain", lang: "en", word: w } })
      .then((res) => {
        const r = res && res.result;
        if (!r || r.code !== "OK" || (r.data && r.data.error)) {
          throw new Error((r && r.message) || (r && r.data && r.data.error) || "释义失败");
        }
        const d = r.data || {};
        this.setData({
          wordCard: {
            word: w,
            phonetic: d.phonetic || "",
            meanings: d.meanings || [],
            example: d.example || "",
            busy: false,
            added: !!existing,
          },
        });
      })
      .catch((err) => {
        const msg = String((err && err.errMsg) || (err && err.message) || "释义失败");
        const friendly = /429|限流|频繁/.test(msg) ? "释义服务有点忙，稍后再试" : "释义失败：" + msg.slice(0, 12);
        this.setData({
          wordCard: { word: w, phonetic: "", meanings: [], example: friendly, busy: false, added: !!existing },
        });
      });
  },

  closeWord() { this.setData({ wordCard: null }); },
  noop() {},

  addWord() {
    const c = this.data.wordCard;
    if (!c || c.added) return;
    store.updateEnWrongBook({ en: c.word, zh: (c.meanings || []).join("；") }, false);
    this.setData({ wordCard: { ...c, added: true } });
    wx.showToast({ title: "已加入英语错词本", icon: "none" });
  },
});
