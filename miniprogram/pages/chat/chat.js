/* 口语陪练页（儿童场景）
   移植自小鹦看看 patch/ai/ChatFragment 的功能设计：
   场景切换 + 多轮对话 + 逐字输出 + TTS 朗读 + 更地道/自然度/提示 + 按场景持久化。
   LLM 走云函数 ai action=chat，TTS 复用 utils/tts.js。 */
const { SCENES, systemPrompt } = require("./scenes");
const tts = require("../../utils/tts");

const EN_VOICE = 101016; // 智甜·女童声，与英语模块一致
const PREFIX = "chat_history_";

Page({
  data: {
    scenes: SCENES.map((s) => ({ id: s.id, name: s.name, emoji: s.emoji })),
    sceneId: SCENES[0].id,
    sceneName: SCENES[0].name,
    sceneDesc: SCENES[0].desc,
    messages: [],
    input: "",
    busy: false,
    ttsOn: true,
    scrollToBottom: "",
    hint: "直接输入你的第一句，或点「陪练先开口」。每轮会给出更地道的说法和自然度评分。",
  },

  onLoad() {
    const savedScene = wx.getStorageSync("chat_scene") || SCENES[0].id;
    this.setData({ ttsOn: wx.getStorageSync("chat_tts") !== false });
    this.switchScene({ currentTarget: { dataset: { id: savedScene } } });
  },

  onUnload() {
    this.stopStream && this.stopStream();
  },

  /* ---------- 场景 ---------- */
  switchScene(e) {
    const id = e.currentTarget.dataset.id;
    const scene = SCENES.find((s) => s.id === id) || SCENES[0];
    this.scene = scene;
    const messages = wx.getStorageSync(PREFIX + scene.id) || [];
    wx.setStorageSync("chat_scene", scene.id);
    this.setData({
      sceneId: scene.id,
      sceneName: scene.name,
      sceneDesc: scene.desc,
      messages: this.decorate(messages),
      scrollToBottom: "msg-" + (messages.length - 1),
    });
  },

  newChat() {
    wx.setStorageSync(PREFIX + this.data.sceneId, []);
    this.setData({ messages: [], scrollToBottom: "" });
    wx.showToast({ title: "新对话已开始", icon: "none" });
  },

  toggleTts() {
    const ttsOn = !this.data.ttsOn;
    wx.setStorageSync("chat_tts", ttsOn);
    this.setData({ ttsOn });
  },

  /* ---------- 输入 ---------- */
  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  onSendTap() {
    const text = this.data.input.trim();
    if (text) this.send(text);
  },

  send(text) {
    if (this.data.busy || !text) return;
    const userMsg = { role: "user", content: text.slice(0, 300) };
    const messages = this.data.messages.concat([{ role: "user", content: text }]);
    this.setData({ input: "", messages, busy: true, hint: "陪练正在想…" });
    this.ask(messages);
  },

  /* 让陪练先开口（不经过用户） */
  startByCoach() {
    if (this.data.busy || this.data.messages.length) return;
    this.setData({ busy: true, hint: "陪练正在想…" });
    this.ask([]);
  },

  /* 调用云函数，历史只发已落盘的完整消息 */
  ask(displayMessages) {
    const history = this.data.messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => ({ role: m.role, content: m.content }));

    // startByCoach：displayMessages 为空，history 也为空，追加一句引导 user 消息让模型开口
    if (displayMessages.length === 0) {
      history.push({ role: "user", content: this.scene.start });
    }

    wx.cloud
      .callFunction({
        name: "ai",
        data: {
          action: "chat",
          system: systemPrompt(this.scene),
          history,
        },
      })
      .then((res) => {
        const r = res && res.result;
        if (!r || r.code !== "OK") {
          this.fail((r && r.message) || "陪练服务异常");
          return;
        }
        this.reveal(r.data || { reply: "", better: "", score: 0, tip: "" });
      })
      .catch((e) => this.fail(e.errMsg || e.message || "网络异常"));
  },

  fail(msg) {
    this.setData({ busy: false, hint: "出错了：" + msg });
    // 429 = Agnes 免费档限流，给可操作的等待提示
    const friendly = /429|限流|频繁/.test(msg)
      ? "陪练有点忙，稍等十几秒再试"
      : msg.slice(0, 14);
    wx.showToast({ title: friendly, icon: "none", duration: 2500 });
  },

  /* 逐字流式显示（云函数是整体返回，前端模拟打字效果） */
  reveal(data) {
    const reply = String(data.reply || "");
    const full = {
      role: "assistant",
      content: reply,
      better: data.better || "",
      score: data.score || 0,
      tip: data.tip || "",
    };
    // 逐字输出期间显示一个临时气泡
    const list = this.data.messages.concat([{ role: "assistant", content: "", streaming: true }]);
    this.setData({ messages: list, scrollToBottom: "msg-" + (list.length - 1) });
    let i = 0;
    const total = reply.length;
    this.stopStream = () => {
      clearInterval(timer);
      // 中断时把已显示部分落盘，避免丢字
      const cur = this.data.messages.slice();
      cur[cur.length - 1] = full;
      this.commit(cur);
    };
    const timer = setInterval(() => {
      i += 2;
      const list = this.data.messages.slice();
      list[list.length - 1] = {
        role: "assistant",
        content: reply.slice(0, i),
        streaming: true,
      };
      this.setData({ messages: list, scrollToBottom: "msg-" + (list.length - 1) });
      if (i >= total) {
        clearInterval(timer);
        this.stopStream = null;
        this.commit(this.data.messages.slice(0, -1).concat([full]));
      }
    }, 24);
    // 空回复直接落盘
    if (total === 0) {
      clearInterval(timer);
      this.commit(this.data.messages.slice(0, -1).concat([full]));
    }
  },

  commit(list) {
    const clean = list.map((m) => ({
      role: m.role,
      content: m.content,
      better: m.better || "",
      score: m.score || 0,
      tip: m.tip || "",
    }));
    wx.setStorageSync(PREFIX + this.data.sceneId, clean);
    this.setData({
      messages: this.decorate(clean),
      busy: false,
      hint: this.data.hint.replace("陪练正在想…", "点 AI 气泡可听发音"),
    });
    // 陪练先开口时自动朗读
    const last = clean[clean.length - 1];
    if (last && last.role === "assistant" && this.data.ttsOn) {
      tts.speak(last.content, { voiceType: EN_VOICE });
    }
  },

  /* 给消息加展示字段 */
  decorate(list) {
    return (list || []).map((m, i) => ({
      ...m,
      key: "m" + i,
      scoreText: m.score ? `${m.score}/100` : "",
    }));
  },

  /* 点 AI 气泡朗读 */
  speak(e) {
    if (!this.data.ttsOn) return;
    const i = e.currentTarget.dataset.i;
    const m = this.data.messages[i];
    if (m && m.role === "assistant" && m.content) {
      tts.speak(m.content, { voiceType: EN_VOICE });
    }
  },
});
