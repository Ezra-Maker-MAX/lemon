/* 练习单：官方站「一键出卷」的复刻（屏显版）
   选单元/词表 → 生成 A4 版式练习单：拼音在上、田字格在下
   家长截图即可打印；不涉及导出权限
   v0.9.0：支持多选单元批量生成，逐张存相册 */
const vocab = require("../../data/vocab/index");
const store = require("../../utils/store");

const LIST_NAME = { xiezi: "写字表", ciyu: "词语表", shizi: "识字表" };
const MAX_WORDS = 16;

Page({
  data: {
    phase: "pick", // pick | sheet
    units: [], // [{unit, title, selected}]
    selectedCount: 0,
    unit: 1,
    unitTitle: "",
    listType: "xiezi",
    listName: "",

    sheets: [], // 批量页 [{unit, unitTitle, rows, total}]
    sheetIndex: 0,
    rows: [], // 当前预览页 [{pinyin, cells:[{ch, empty}]}]
    total: 0,
  },

  onLoad(options) {
    this.isCustom = options.src === "custom";
    if (this.isCustom) {
      store.fillPinyinForCustom();
      this.customList = store.getCustomList(options.lid);
    }
    const profile = store.getProfile();
    this.grade = profile.grade || 3;
    this.term = profile.term || 1;
    const units = vocab.getUnits(this.grade, this.term).map((u) => ({
      ...u,
      selected: u.unit === 1,
    }));
    this.setData({
      isCustom: this.isCustom,
      customName: (this.customList || {}).name || "",
      units,
      selectedCount: 1,
      unitTitle: (units[0] || {}).title || "",
      bookLabel: `${this.grade}年级${this.term === 1 ? "上" : "下"}册`,
    });
  },

  /* 多选单元：至少保留一个（取消最后一个时提示） */
  onPickUnit(e) {
    const unit = Number(e.currentTarget.dataset.unit);
    const units = this.data.units.map((u) =>
      u.unit === unit ? { ...u, selected: !u.selected } : { ...u }
    );
    const count = units.filter((u) => u.selected).length;
    if (!count) {
      wx.showToast({ title: "至少选一个单元", icon: "none" });
      return;
    }
    this.setData({ units, selectedCount: count });
  },

  onPickList(e) {
    this.setData({ listType: e.currentTarget.dataset.list });
  },

  /* 生成当前选中单元的一页数据 */
  buildSheet(unit) {
    let words;
    if (this.isCustom) {
      words = ((this.customList || {}).words || []).slice(0, MAX_WORDS);
    } else {
      words = vocab.buildWordList(
        this.grade || 3,
        this.term || 1,
        unit,
        this.data.listType,
        MAX_WORDS,
        "random"
      );
    }
    const title = this.isCustom
      ? "自定义词单"
      : (this.data.units.find((u) => u.unit === unit) || {}).title || "";
    return {
      unit,
      unitTitle: title,
      rows: words.map((w) => ({
        pinyin: w.pinyin,
        cells: w.word.split("").map((ch) => ({ ch, empty: true })),
      })),
      total: words.length,
    };
  },

  onGenerate() {
    const picked = this.data.units.filter((u) => u.selected).map((u) => u.unit);
    const unitList = this.isCustom || !picked.length ? [1] : picked;
    const sheets = unitList.map((u) => this.buildSheet(u)).filter((s) => s.total > 0);
    if (!sheets.length) {
      wx.showToast({ title: "该词表为空", icon: "none" });
      return;
    }
    this.setData({
      phase: "sheet",
      listName: this.isCustom ? "自定义词单" : LIST_NAME[this.data.listType] || this.data.listType,
      sheets,
      sheetIndex: 0,
      rows: sheets[0].rows,
      unitTitle: sheets[0].unitTitle,
      total: sheets[0].total,
    });
  },

  onBack() {
    this.setData({ phase: "pick" });
  },

  onShuffle() {
    this.onGenerate(); // 重新随机全部选中单元
  },

  onPage(e) {
    const step = Number(e.currentTarget.dataset.step) || 0;
    const idx = Math.min(
      Math.max(0, this.data.sheetIndex + step),
      this.data.sheets.length - 1
    );
    const sheet = this.data.sheets[idx];
    if (!sheet) return;
    this.setData({
      sheetIndex: idx,
      rows: sheet.rows,
      unitTitle: sheet.unitTitle,
      total: sheet.total,
    });
  },

  /* ---------- 导出图片：canvas 绘 A4 练习单 → 逐张存相册 ---------- */
  onExport() {
    wx.showLoading({ title: "生成中…" });
    wx.createSelectorQuery()
      .in(this)
      .select("#sheetCanvas")
      .fields({ node: true })
      .exec((res) => {
        const node = res && res[0] && res[0].node;
        if (!node) {
          wx.hideLoading();
          wx.showToast({ title: "画布不可用", icon: "none" });
          return;
        }
        const sheets = this.data.sheets;
        const chain = sheets.reduce(
          (p, sheet, i) =>
            p.then(() => this.exportOne(node, sheet, i)),
          Promise.resolve()
        );
        chain
          .then(() => {
            wx.hideLoading();
            wx.showToast({
              title: sheets.length > 1 ? `已存 ${sheets.length} 张` : "已存相册",
              icon: "success",
            });
          })
          .catch(() => {
            wx.hideLoading();
            wx.showToast({ title: "导出失败", icon: "none" });
          });
      });
  },

  exportOne(node, sheet, index) {
    return new Promise((resolve, reject) => {
      try {
        this.drawSheet(node, sheet, () => {
          wx.canvasToTempFilePath({
            canvas: node,
            success: (r) => this.saveAlbum(r.tempFilePath, resolve, index),
            fail: reject,
          });
        });
      } catch (e) {
        reject(e);
      }
    });
  },

  drawSheet(node, sheet, done) {
    const ctx = node.getContext("2d");
    const W = 794, H = 1123;
    node.width = W * 2;
    node.height = H * 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0); // 批量重绘前重置，避免 scale 累积
    ctx.scale(2, 2);

    const rows = sheet.rows;
    const INK = "#2B3A55", GRID = "#D9D2BC", MUTED = "#9CA3AF";

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = INK;
    ctx.font = "700 34px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("语 文 练 习 单", W / 2, 70);
    ctx.font = "18px sans-serif";
    ctx.fillStyle = MUTED;
    ctx.fillText(
      `${this.data.bookLabel || "三年级上册"} · ${sheet.unitTitle} · ${this.data.listName}`,
      W / 2,
      100
    );

    ctx.textAlign = "left";
    ctx.fillStyle = "#374151";
    ctx.font = "16px sans-serif";
    ctx.fillText("姓名：__________", 60, 150);
    ctx.fillText("日期：______月______日", 330, 150);
    ctx.fillText("用时：________", 610, 150);

    ctx.fillStyle = INK;
    ctx.fillRect(60, 168, W - 120, 2);

    // 词行
    const top = 200;
    const rowH = Math.min(56, (H - top - 70) / Math.max(rows.length, 1));
    const box = Math.min(50, rowH - 8);
    rows.forEach((row, i) => {
      const y = top + i * rowH;
      ctx.fillStyle = INK;
      ctx.font = "18px sans-serif";
      ctx.fillText(row.pinyin, 60, y + box / 2 + 6);
      let x = W - 60 - row.cells.length * (box + 8);
      row.cells.forEach(() => {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x, y, box, box);
        ctx.strokeStyle = GRID;
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x + box / 2, y);
        ctx.lineTo(x + box / 2, y + box);
        ctx.moveTo(x, y + box / 2);
        ctx.lineTo(x + box, y + box / 2);
        ctx.stroke();
        ctx.setLineDash([]);
        x += box + 8;
      });
    });

    ctx.fillStyle = MUTED;
    ctx.font = "14px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("柠檬字词 · 柠檬黄陪每天进步一点点", W / 2, H - 36);
    done();
  },

  saveAlbum(path, resolve, index) {
    wx.saveImageToPhotosAlbum({
      filePath: path,
      success: () => resolve(),
      fail: (e) => {
        const msg = (e.errMsg || "") + "";
        // 批量首张失败才弹设置引导，避免连续弹窗；后续静默继续
        if (!index && (msg.indexOf("auth") > -1 || msg.indexOf("deny") > -1)) {
          wx.showModal({
            title: "需要相册权限",
            content: "请在设置里允许「保存到相册」后再导出。",
            confirmText: "去设置",
            success: (r) => r.confirm && wx.openSetting(),
          });
        } else if (!index && msg.indexOf("privacy") > -1) {
          wx.showToast({ title: "需先在隐私指引中声明相册权限", icon: "none", duration: 2500 });
        } else {
          wx.showToast({ title: index ? "部分未保存" : "保存取消", icon: "none" });
        }
        resolve(); // 不中断批量
      },
    });
  },
});
