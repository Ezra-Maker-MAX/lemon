/* 学习统计：语文 / 英语分科对比（v0.9.0）
   数据源：store.getSessions / getStudyStreak / getSubjectStats / getWrongBook / getEnWrongBook */
const store = require("../../utils/store");

const DAY = 86400e3;

/* 近 7 天按天聚合正确率（口径同错题本周报） */
function buildDays(sessions) {
  const today0 = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today0 - i * DAY);
    days.push({
      label: i === 0 ? "今天" : `${d.getMonth() + 1}/${d.getDate()}`,
      total: 0,
      correct: 0,
      pct: null,
      h: 0,
    });
  }
  sessions.forEach((s) => {
    const t = new Date(new Date(s.date).setHours(0, 0, 0, 0)).getTime();
    const idx = Math.round((today0 - t) / DAY);
    if (idx >= 0 && idx < 7) {
      days[6 - idx].total += s.total || 0;
      days[6 - idx].correct += s.correct || 0;
    }
  });
  const maxTotal = Math.max(1, ...days.map((d) => d.total));
  days.forEach((d) => {
    d.pct = d.total ? Math.round((d.correct / d.total) * 100) : null;
    d.h = d.total ? Math.max(10, Math.round((d.total / maxTotal) * 100)) : 0;
  });
  return days;
}

/* 错词阶段分布：stage 0-4 → 1/2/4/7/15 天 */
function buildStageBars(list) {
  const counts = [0, 0, 0, 0, 0];
  list.forEach((w) => {
    const s = Math.min(4, Math.max(0, w.stage || 0));
    counts[s] += 1;
  });
  const max = Math.max(1, ...counts);
  return counts.map((n, i) => ({
    label: ["1天", "2天", "4天", "7天", "15天"][i],
    count: n,
    h: Math.round((n / max) * 100),
  }));
}

function buildSubject(sessions, wrongList) {
  const total = sessions.reduce((a, s) => a + (s.total || 0), 0);
  const correct = sessions.reduce((a, s) => a + (s.correct || 0), 0);
  const days = buildDays(sessions);
  return {
    total,
    correct,
    pct: total ? Math.round((correct / total) * 100) : null,
    sessions: sessions.length,
    wrongCount: wrongList.length,
    stageBars: buildStageBars(wrongList),
    days,
  };
}

Page({
  data: {
    tab: "cn", // cn | en
    streak: 0,
    subject: { chinese: { pct: null }, english: { pct: null } },
    cn: null,
    en: null,
  },

  onShow() {
    this.refresh();
  },

  refresh() {
    const sessions = store.getSessions();
    const week = sessions.filter(
      (s) => Date.now() - new Date(s.date).getTime() < 7 * DAY
    );
    const isEn = (s) => s.mode === "english" || s.listType === "english";
    const cnSessions = week.filter((s) => !isEn(s));
    const enSessions = week.filter(isEn);

    const subject = store.getSubjectStats();
    this.setData({
      streak: store.getStudyStreak(),
      subject,
      cn: buildSubject(cnSessions, store.getWrongBook()),
      en: buildSubject(enSessions, store.getEnWrongBook()),
    });
  },

  onTab(e) {
    this.setData({ tab: e.currentTarget.dataset.tab });
  },

  goWrongBook() {
    wx.switchTab({ url: "/pages/wrong-book/wrong-book" });
  },
  goReview() {
    wx.navigateTo({ url: "/pages/review/review" });
  },
  goEnReview() {
    wx.navigateTo({ url: "/pages/en-stats/en-stats" });
  },
});
