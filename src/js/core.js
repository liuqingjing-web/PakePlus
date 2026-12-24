/*
 * 智慧飞哥 · 纯计算核心
 * 浏览器与 Node 双用（Node 下 require 用于单元测试）
 * 本文件不含任何 DOM / 存储依赖，所有函数必须是纯函数
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.HDCore = api; }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* ---------------- 日期 ---------------- */

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function fmtDate(d) {
    if (typeof d === 'string') { return d.slice(0, 10); }
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseDate(str) {
    if (str instanceof Date) { return new Date(str.getFullYear(), str.getMonth(), str.getDate()); }
    var p = String(str).slice(0, 10).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function todayStr() { return fmtDate(new Date()); }

  function addDays(dateStr, n) {
    var d = parseDate(dateStr);
    d.setDate(d.getDate() + n);
    return fmtDate(d);
  }

  // b - a 的天数差（正数表示 b 晚于 a）
  function diffDays(a, b) {
    var ms = parseDate(b).getTime() - parseDate(a).getTime();
    return Math.round(ms / 86400000);
  }

  var WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  function weekdayCN(dateStr) { return WEEK[parseDate(dateStr).getDay()]; }

  function monthLabel(dateStr) {
    var p = String(dateStr).slice(0, 7).split('-');
    return Number(p[0]) + '年' + Number(p[1]) + '月';
  }

  // 本周一（周一为一周起点）
  function weekStart(dateStr) {
    var d = parseDate(dateStr);
    var wd = d.getDay(); // 0=周日
    var back = (wd === 0 ? 6 : wd - 1);
    return addDays(dateStr, -back);
  }

  function relativeDay(dateStr, today) {
    today = today || todayStr();
    var d = diffDays(today, dateStr);
    if (d === 0) { return '今天'; }
    if (d === -1) { return '昨天'; }
    if (d === -2) { return '前天'; }
    if (d === 1) { return '明天'; }
    return dateStr.slice(5).replace('-', '月') + '日';
  }

  // "HH:mm" -> 分钟数；非法返回 null
  function timeToMinutes(t) {
    if (!t || typeof t !== 'string') { return null; }
    var m = t.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) { return null; }
    var h = Number(m[1]), mi = Number(m[2]);
    if (h > 23 || mi > 59) { return null; }
    return h * 60 + mi;
  }

  function minutesToTime(min) {
    if (min == null || isNaN(min)) { return ''; }
    var m = ((Math.round(min) % 1440) + 1440) % 1440;
    return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
  }

  function nowTime() {
    var d = new Date();
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* ---------------- 数字 ---------------- */

  function round(v, n) {
    if (v == null || isNaN(v)) { return null; }
    var f = Math.pow(10, n == null ? 1 : n);
    return Math.round(v * f) / f;
  }

  function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }

  function fmtHM(minutes) {
    if (minutes == null || isNaN(minutes)) { return '—'; }
    var m = Math.max(0, Math.round(minutes));
    var h = Math.floor(m / 60), r = m % 60;
    if (h === 0) { return r + ' 分钟'; }
    if (r === 0) { return h + ' 小时'; }
    return h + ' 小时 ' + r + ' 分';
  }

  /* ---------------- BMI ---------------- */

  var BMI_BANDS = [
    { key: 'thin', label: '偏瘦', max: 18.5, color: '#5b8ff9' },
    { key: 'normal', label: '正常', max: 24.0, color: '#3aa675' },
    { key: 'over', label: '偏胖', max: 28.0, color: '#e8a33d' },
    { key: 'obese', label: '肥胖', max: Infinity, color: '#d9534f' }
  ];

  function bmiBand(v) {
    if (v == null || isNaN(v)) { return null; }
    for (var i = 0; i < BMI_BANDS.length; i++) {
      if (v < BMI_BANDS[i].max) { return BMI_BANDS[i]; }
    }
    return BMI_BANDS[BMI_BANDS.length - 1];
  }

  // 中国成人标准：<18.5 偏瘦 / 18.5–23.9 正常 / 24.0–27.9 偏胖 / ≥28 肥胖
  function bmi(kg, heightCm) {
    if (!kg || !heightCm || kg <= 0 || heightCm <= 0) { return null; }
    var m = heightCm / 100;
    var v = round(kg / (m * m), 1);
    var band = bmiBand(v);
    return { value: v, band: band.label, key: band.key, color: band.color };
  }

  // 标准体重区间（BMI 18.5–23.9 对应体重）
  function healthyWeightRange(heightCm) {
    if (!heightCm) { return null; }
    var m = heightCm / 100;
    return { min: round(18.5 * m * m, 1), max: round(23.9 * m * m, 1) };
  }

  /* ---------------- 摸鱼队长 ---------------- */

  var FISH_LEVELS = [
    { name: '摸鱼新手', icon: '🐣', at: 0 },
    { name: '摸鱼学徒', icon: '🐟', at: 60 },
    { name: '摸鱼达人', icon: '🐠', at: 180 },
    { name: '摸鱼队长', icon: '🐬', at: 360 },
    { name: '摸鱼宗师', icon: '🐳', at: 720 },
    { name: '摸鱼传说', icon: '🐉', at: 1200 }
  ];

  // 累计摸鱼时长 -> 称号与升级进度
  function fishingLevel(totalMinutes) {
    var t = Math.max(0, Number(totalMinutes) || 0);
    var idx = 0;
    for (var i = 0; i < FISH_LEVELS.length; i++) {
      if (t >= FISH_LEVELS[i].at) { idx = i; }
    }
    var cur = FISH_LEVELS[idx];
    var next = FISH_LEVELS[idx + 1] || null;
    var progress = next ? Math.round((t - cur.at) / (next.at - cur.at) * 100) : 100;
    return {
      index: idx,
      name: cur.name,
      icon: cur.icon,
      at: cur.at,
      nextAt: next ? next.at : null,
      nextName: next ? next.name : null,
      remain: next ? Math.max(0, next.at - t) : 0,
      progress: Math.max(0, Math.min(100, progress)),
      total: t
    };
  }

  /**
   * 摸鱼统计
   * records: [{date, event, minutes, joy, category}]
   */
  function fishingStats(records, today) {
    today = today || todayStr();
    var list = (records || []).filter(function (r) { return r && r.date; });
    var todays = list.filter(function (r) { return r.date === today; });
    var ws = weekStart(today), we = addDays(ws, 6);
    var week = list.filter(function (r) { return r.date >= ws && r.date <= we; });
    var month = list.filter(function (r) { return String(r.date).slice(0, 7) === today.slice(0, 7); });

    function sumMin(l) {
      return l.reduce(function (t, r) { return t + (Number(r.minutes) || 0); }, 0);
    }

    var joySum = 0, joyN = 0;
    todays.forEach(function (r) {
      var j = Number(r.joy);
      if (j > 0) { joySum += j; joyN++; }
    });

    var set = {};
    list.forEach(function (r) { set[r.date] = 1; });
    var cursor = set[today] ? today : addDays(today, -1);
    var streak = 0;
    while (set[cursor]) { streak++; cursor = addDays(cursor, -1); }

    var catCount = {};
    list.forEach(function (r) {
      var k = r.category || '其他';
      catCount[k] = (catCount[k] || 0) + 1;
    });
    var topCategory = null;
    Object.keys(catCount).forEach(function (k) {
      if (!topCategory || catCount[k] > catCount[topCategory]) { topCategory = k; }
    });

    var totalMinutes = sumMin(list);
    return {
      todayCount: todays.length,
      todayMinutes: sumMin(todays),
      todayJoy: joyN ? round(joySum / joyN, 1) : null,
      weekCount: week.length,
      weekMinutes: sumMin(week),
      monthCount: month.length,
      monthMinutes: sumMin(month),
      streak: streak,
      totalMinutes: totalMinutes,
      level: fishingLevel(totalMinutes),
      topCategory: topCategory,
      categories: catCount,
      list: list
    };
  }

  /* ---------------- 经期 ---------------- */

  var PHASE_LABEL = {
    period: '经期中',
    post: '经期后',
    ovulation: '排卵期',
    pre: '经期前',
    unknown: '暂无数据'
  };

  function sortedCycles(cycles) {
    return (cycles || [])
      .filter(function (c) { return c && c.startDate; })
      .slice()
      .sort(function (a, b) { return a.startDate < b.startDate ? -1 : (a.startDate > b.startDate ? 1 : 0); });
  }

  /**
   * 周期预估
   * 平均周期：最近 3 次实际间隔的平均值四舍五入；不足 2 次记录时用设置值
   */
  function predictCycle(cycles, settings, today) {
    today = today || todayStr();
    settings = settings || {};
    var out = {
      avgCycle: Number(settings.cycleLength) || 28,
      auto: false,
      lastStart: null,
      nextStart: null,
      daysToNext: null,
      phase: 'unknown',
      phaseLabel: PHASE_LABEL.unknown,
      dayInPeriod: null,
      ongoing: false,
      ovulation: null,
      overdueDays: null,
      lastPeriodLength: null
    };
    var list = sortedCycles(cycles);
    if (!list.length) { return out; }

    if (list.length >= 2) {
      var intervals = [];
      for (var i = 1; i < list.length; i++) {
        intervals.push(diffDays(list[i - 1].startDate, list[i].startDate));
      }
      var last3 = intervals.slice(-3).filter(function (n) { return n > 0; });
      if (last3.length) {
        var avg = Math.round(last3.reduce(function (a, b) { return a + b; }, 0) / last3.length);
        if (avg >= 15 && avg <= 60) { out.avgCycle = avg; out.auto = true; }
      }
    }

    var last = list[list.length - 1];
    out.lastStart = last.startDate;
    if (last.endDate) { out.lastPeriodLength = diffDays(last.startDate, last.endDate) + 1; }
    out.nextStart = addDays(last.startDate, out.avgCycle);
    out.daysToNext = diffDays(today, out.nextStart);
    out.ovulation = { start: addDays(out.nextStart, -16), end: addDays(out.nextStart, -12) };

    out.ongoing = !last.endDate;
    if (out.ongoing) {
      out.phase = 'period';
      out.phaseLabel = PHASE_LABEL.period;
      out.dayInPeriod = diffDays(last.startDate, today) + 1;
      out.overdueDays = null;
    } else if (today < out.nextStart) {
      if (today >= out.ovulation.start && today <= out.ovulation.end) { out.phase = 'ovulation'; }
      else if (out.daysToNext <= 5) { out.phase = 'pre'; }
      else { out.phase = 'post'; }
      out.phaseLabel = PHASE_LABEL[out.phase];
      out.overdueDays = out.daysToNext < 0 ? -out.daysToNext : null;
    } else {
      out.phase = 'pre';
      out.phaseLabel = PHASE_LABEL.pre;
      out.overdueDays = out.daysToNext <= 0 ? -out.daysToNext : null;
    }
    return out;
  }

  /**
   * 首页经期提醒卡片的状态
   * 返回 { show, kind, title, desc, action }
   */
  function cycleCard(predict, today) {
    today = today || todayStr();
    if (!predict || !predict.lastStart) {
      return {
        show: true, kind: 'guide',
        title: '记录一次经期，就能开始预估',
        desc: '记录开始与结束日期后，这里会在临近时提醒你',
        action: null
      };
    }
    if (predict.ongoing) {
      var day = predict.dayInPeriod || 1;
      return {
        show: true, kind: 'period',
        title: '经期第 ' + day + ' 天',
        desc: day <= 2 ? '前两天通常最难受，记得保暖、多喝温水' : '注意休息，避免剧烈运动',
        action: { label: '今天结束了', act: 'end' }
      };
    }
    var d = predict.daysToNext;
    if (d > 0 && d <= 3) {
      return {
        show: true, kind: 'soon',
        title: '预计还有 ' + d + ' 天到来',
        desc: '可以开始准备了，包里记得放好卫生用品',
        action: { label: '已经来了', act: 'start' }
      };
    }
    if (d <= 0 && d >= -5) {
      return {
        show: true, kind: 'late',
        title: '预计时间已过 ' + (-d) + ' 天',
        desc: '是推迟了，还是刚好没记录？',
        action: { label: '已经来了', act: 'start' }
      };
    }
    if (d < -5) {
      return {
        show: true, kind: 'stale',
        title: '上次记录已过去 ' + (predict.avgCycle - d) + ' 天',
        desc: '补充最近一次记录，预估会更准',
        action: { label: '记一次', act: 'start' }
      };
    }
    // 结束后 1 天内
    var justEnded = predict.lastPeriodLength && diffDays(predict.lastStart, today) === predict.lastPeriodLength;
    if (justEnded) {
      return {
        show: true, kind: 'done',
        title: '本次经期已记录完成',
        desc: '共 ' + predict.lastPeriodLength + ' 天，辛苦了',
        action: null
      };
    }
    return { show: false };
  }

  /* ---------------- 运动 ---------------- */

  var INTENSITY_COEF = { '轻': 3, '中': 5, '高': 7 };

  // 常见运动 MET（代谢当量），按「类型 × 强度 × 体重 × 时长」科学折算
  var MET = {
    '走路': 3.5, '跑步': 8.3, '瑜伽': 3.0, '力量训练': 5.0,
    '游泳': 7.0, '骑行': 6.8, '拉伸': 2.5, '跳绳': 10.0,
    '羽毛球': 5.5, '跳操': 6.0, '其他': 4.0
  };
  var INTENSITY_MULT = { '轻': 0.85, '中': 1, '高': 1.25 };

  function workoutMet(type) { return MET[type] || MET['其他']; }

  /**
   * 自动算消耗：MET × 强度系数 × 体重(kg) × 时长(h)
   */
  function workoutKcalByType(type, minutes, intensity, kg) {
    var m = Number(minutes) || 0;
    if (m <= 0) { return 0; }
    var met = workoutMet(type);
    var mult = INTENSITY_MULT[intensity] || 1;
    var w = Number(kg) > 0 ? Number(kg) : 60;
    return Math.max(1, Math.round(met * mult * m * w / 60));
  }

  // 消耗换算成好懂的量：几碗米饭、相当于走多久
  function kcalToFood(kcal) {
    var k = Number(kcal) || 0;
    return {
      rice: Math.round(k / 200 * 10) / 10,
      walkMin: Math.round(k / (3.5 * 60 / 60)),
      milkTea: Math.round(k / 350 * 10) / 10
    };
  }

  function workoutKcal(minutes, intensity, kg) {
    var coef = INTENSITY_COEF[intensity] || 4;
    var w = Number(kg) > 0 ? Number(kg) : 60;
    return Math.round((Number(minutes) || 0) * coef * w / 60);
  }

  function weekWorkouts(workouts, today) {
    today = today || todayStr();
    var start = weekStart(today);
    var end = addDays(start, 6);
    return (workouts || []).filter(function (w) { return w.date >= start && w.date <= end; });
  }

  function monthWorkouts(workouts, today) {
    today = today || todayStr();
    var prefix = today.slice(0, 7);
    return (workouts || []).filter(function (w) { return String(w.date).slice(0, 7) === prefix; });
  }

  function sumBy(list, key) {
    return (list || []).reduce(function (t, x) { return t + (Number(x[key]) || 0); }, 0);
  }

  // 连续运动天数：今天有记录从今天起算；今天没有则从昨天起算
  function streakDays(workouts, today) {
    today = today || todayStr();
    var set = {};
    (workouts || []).forEach(function (w) { if (w.date) { set[w.date] = 1; } });
    var cursor = set[today] ? today : addDays(today, -1);
    var n = 0;
    while (set[cursor]) { n++; cursor = addDays(cursor, -1); }
    return n;
  }

  /* ---------------- 饮食 ---------------- */

  // 常见份量单位（长的放前面，避免「小碗」被「碗」抢先匹配）
  var PORTION_UNITS = ['小碗', '小盘', '小份', '大碗', '碗', '盘', '个', '根', '片', '杯', '瓶', '盒', '袋', '块', '串', '只', '份', '笼', '勺', 'g', 'ml'];

  /**
   * 从份量文本里自动拆出 数量 / 单位 / 克数
   * '1 碗（150g）' -> {qty:1, unit:'碗', grams:150}
   * '10 个'        -> {qty:10, unit:'个', grams:null}
   * '40g 干重'     -> {qty:40, unit:'g', grams:40}
   */
  function parsePortion(text) {
    var s = String(text == null ? '' : text).trim();
    var qty = null, unit = '', grams = null;
    var g = /(\d+(?:\.\d+)?)\s*(?:g|克)\b/i.exec(s) || /(\d+(?:\.\d+)?)\s*(?:g|克)/i.exec(s);
    if (g) { grams = Number(g[1]); }

    var num = /^(\d+(?:\.\d+)?)\s*/.exec(s);
    if (num) {
      qty = Number(num[1]);
      var rest = s.slice(num[0].length);
      for (var i = 0; i < PORTION_UNITS.length; i++) {
        if (rest.indexOf(PORTION_UNITS[i]) === 0) { unit = PORTION_UNITS[i]; break; }
      }
    } else {
      for (var j = 0; j < PORTION_UNITS.length; j++) {
        if (s.indexOf(PORTION_UNITS[j]) === 0) { unit = PORTION_UNITS[j]; break; }
      }
      if (!unit && grams != null) { unit = 'g'; qty = grams; }
      if (qty == null) { qty = 1; }
    }
    if (unit === 'g' && grams == null) { grams = qty; }
    return { qty: qty == null ? 1 : qty, unit: unit || '份', grams: grams };
  }

  // 没有对应食物时，按名字猜一个每份热量（粗略但有依据）
  var KCAL_RULES = [
    { k: /奶茶|奶盖|星冰乐/, per: 350, unit: '杯' },
    { k: /可乐|汽水|果汁|饮料|啤酒/, per: 130, unit: '杯' },
    { k: /蛋糕|奶油|甜品|冰淇淋|雪糕|布丁/, per: 300, unit: '份' },
    { k: /炸鸡|薯条|汉堡|披萨|炸串/, per: 450, unit: '份' },
    { k: /火锅|麻辣烫|串串|烧烤/, per: 600, unit: '份' },
    { k: /面|粉|米线|馄饨|饺子|抄手/, per: 400, unit: '碗' },
    { k: /炒饭|盖饭|拌饭|饭团|寿司/, per: 450, unit: '份' },
    { k: /粥/, per: 150, unit: '碗' },
    { k: /包子|馒头|花卷|面包|吐司|饼/, per: 200, unit: '个' },
    { k: /蛋/, per: 80, unit: '个' },
    { k: /牛奶|豆浆|酸奶|豆奶/, per: 120, unit: '杯' },
    { k: /苹果|香蕉|橙|葡萄|西瓜|水果|莓/, per: 100, unit: '份' },
    { k: /沙拉|青菜|蔬菜|西兰花|生菜/, per: 120, unit: '份' },
    { k: /排骨|鸡翅|牛肉|猪肉|鱼|虾|肉/, per: 350, unit: '份' },
    { k: /汤|羹/, per: 100, unit: '碗' },
    { k: /水|茶|美式|黑咖啡/, per: 5, unit: '杯' }
  ];

  /**
   * 按名字估算每份热量
   * -> {kcal, per, unit, basis}
   */
  function estimateKcal(name, unit, qty) {
    var n = String(name || '');
    var per = 250, u = '份';
    for (var i = 0; i < KCAL_RULES.length; i++) {
      if (KCAL_RULES[i].k.test(n)) { per = KCAL_RULES[i].per; u = KCAL_RULES[i].unit; break; }
    }
    var q = Number(qty);
    if (!q || isNaN(q)) { q = 1; }
    return {
      per: per,
      unit: unit || u,
      kcal: Math.round(per * q),
      basis: '按名字估算 ≈ ' + per + ' kcal / ' + (unit || u)
    };
  }

  // 食物按份数换算热量
  function foodKcal(food, qty) {
    var per = Number(food && food.kcal) || 0;
    var q = Number(qty);
    if (!q || isNaN(q)) { q = 1; }
    return Math.round(per * q);
  }

  /**
   * 按 BMI 区间给出每日建议能量（每公斤体重系数法，粗略估算）
   * -> {band, factor, target, min, max, note}
   */
  var KCAL_FACTOR = { '偏瘦': 35, '正常': 30, '偏胖': 25, '肥胖': 22 };

  function dietPlan(band, kg) {
    var b = KCAL_FACTOR[band] ? band : '正常';
    var factor = KCAL_FACTOR[b];
    var w = Number(kg);
    var target = (w > 0) ? Math.round(w * factor / 10) * 10 : null;
    var notes = {
      '偏瘦': '偏瘦就先吃够，别急着减，三餐规律比数字重要',
      '正常': '正常区间，保持现在的节奏，注意蛋白质和蔬菜',
      '偏胖': '偏胖不用极端节食，把主食换成杂粮、少油炸就够了',
      '肥胖': '先从小份、少油、多蔬菜开始，目标每天比需要量略低'
    };
    return {
      band: b,
      factor: factor,
      target: target,
      min: target ? target - 100 : null,
      max: target ? target + 100 : null,
      note: '按每公斤 ' + factor + ' kcal 估算 · ' + notes[b]
    };
  }

  /**
   * 按 BMI 区间挑菜谱，每个餐次给 1–2 个选择
   * recipes: [{meal, name, kcal, band:[]}]
   */
  function pickRecipes(recipes, band, perMeal) {
    var meals = ['早餐', '午餐', '晚餐', '加餐'];
    var limit = perMeal || 2;
    return meals.map(function (meal) {
      var options = (recipes || []).filter(function (r) {
        return r && r.meal === meal && (r.band || []).indexOf(band) >= 0;
      }).slice(0, limit);
      return { meal: meal, options: options };
    });
  }

  function mealTotal(meal) {
    if (!meal || !meal.items) { return 0; }
    return meal.items.reduce(function (t, it) {
      var k = Number(it && it.kcal);
      return t + (isNaN(k) ? 0 : k);
    }, 0);
  }

  function mealsTotal(meals) {
    return (meals || []).reduce(function (t, m) { return t + mealTotal(m); }, 0);
  }

  function mealsByType(meals) {
    var map = { '早餐': 0, '午餐': 0, '晚餐': 0, '加餐': 0 };
    (meals || []).forEach(function (m) {
      if (map[m.type] == null) { map[m.type] = 0; }
      map[m.type] += mealTotal(m);
    });
    return map;
  }

  /* ---------------- 天气与穿搭 ---------------- */

  var WMO = {
    0: '晴', 1: '晴间多云', 2: '多云', 3: '阴',
    45: '雾', 48: '雾凇',
    51: '毛毛雨', 53: '毛毛雨', 55: '毛毛雨',
    56: '冻雨', 57: '冻雨',
    61: '小雨', 63: '中雨', 65: '大雨',
    66: '冻雨', 67: '冻雨',
    71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒',
    80: '阵雨', 81: '阵雨', 82: '强阵雨',
    85: '阵雪', 86: '阵雪',
    95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '雷阵雨伴冰雹'
  };

  function weatherText(code) { return WMO[code] || '未知'; }

  function isRainy(code) {
    return (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || (code >= 95);
  }
  function isSnowy(code) {
    return (code >= 71 && code <= 77) || code === 85 || code === 86;
  }

  var BAND_DEF = [
    { key: 'hot', label: '炎热', min: 30 },
    { key: 'warm', label: '温暖', min: 22 },
    { key: 'cool', label: '凉爽', min: 14 },
    { key: 'cold', label: '寒冷', min: 5 },
    { key: 'freezing', label: '严寒', min: -Infinity }
  ];

  function weatherBand(temp) {
    var t = Number(temp);
    if (isNaN(t)) { return { key: 'unknown', label: '未知' }; }
    for (var i = 0; i < BAND_DEF.length; i++) {
      if (t >= BAND_DEF[i].min) { return { key: BAND_DEF[i].key, label: BAND_DEF[i].label }; }
    }
    return BAND_DEF[BAND_DEF.length - 1];
  }

  var OUTFIT = {
    hot: { '内搭': '短袖 / 吊带 / 薄衬衫', '外套': '可省略，备一件防晒薄外套', '下装': '短裤 / 薄裙 / 阔腿裤', '鞋': '凉鞋 / 透气运动鞋', '配饰': '遮阳帽、太阳镜、防晒' },
    warm: { '内搭': '短袖 / T 恤', '外套': '薄衬衫 / 薄开衫', '下装': '长裙 / 薄长裤', '鞋': '运动鞋 / 平底单鞋', '配饰': '遮阳伞、轻便包' },
    cool: { '内搭': '长袖 T / 薄针织', '外套': '风衣 / 牛仔外套 / 针织开衫', '下装': '直筒长裤 / 半身裙', '鞋': '板鞋 / 短单鞋', '配饰': '丝巾、帆布包' },
    cold: { '内搭': '保暖打底 + 毛衣', '外套': '呢子大衣 / 轻羽绒', '下装': '加绒长裤 / 厚裙配打底', '鞋': '短靴 / 加厚运动鞋', '配饰': '围巾、手套' },
    freezing: { '内搭': '保暖内衣 + 厚毛衣', '外套': '厚羽绒服 / 棉服', '下装': '加绒裤 + 保暖裤', '鞋': '雪地靴 / 厚袜短靴', '配饰': '围巾、帽子、手套' },
    unknown: { '内搭': '按平时习惯', '外套': '看体感增减', '下装': '按平时习惯', '鞋': '舒适为主', '配饰': '—' }
  };

  var SCENE_TIP = {
    '通勤': '通勤：选一双好走的鞋，办公室空调冷可以多带一件薄外套',
    '居家': '居家：以宽松舒适为主，别穿太紧',
    '休闲': '休闲：便于活动，浅色系更显气色'
  };

  /**
   * 穿搭建议
   * weather: { temp, tmax, tmin, code, precipProb, humidity, wind }
   * 返回 { band, bandLabel, layers, tips, summary }
   */
  function outfitAdvice(weather, scene) {
    weather = weather || {};
    scene = scene || '通勤';
    var temp = weather.temp;
    var band = weatherBand(temp);
    var layers = OUTFIT[band.key] || OUTFIT.unknown;
    var tips = [];
    var tmax = Number(weather.tmax), tmin = Number(weather.tmin);
    var spread = (!isNaN(tmax) && !isNaN(tmin)) ? (tmax - tmin) : null;
    var code = Number(weather.code);

    if (spread != null && spread >= 8) {
      tips.push('早晚温差 ' + round(spread, 0) + '℃，一定要带一件外套');
    }
    if (Number(weather.precipProb) >= 40) {
      tips.push('降水概率 ' + round(weather.precipProb, 0) + '%，记得带伞');
    } else if (isRainy(code)) {
      tips.push('今天有雨，出门带伞、鞋子选防水的');
    }
    if (isSnowy(code)) { tips.push('有雪，注意防滑，穿防水的鞋'); }
    if (Number(weather.wind) >= 20) { tips.push('风力较大，注意防风，裙子建议选有分量的'); }
    if (Number(weather.humidity) >= 80 && Number(temp) >= 26) { tips.push('湿度高、闷热，选透气速干的面料'); }
    if (Number(weather.humidity) >= 80 && Number(temp) <= 15) { tips.push('湿冷，比温度看起来更冷，多穿一层'); }

    var summaryTip = tips.length ? tips[0] : ('体感' + band.label + '，按上面的搭配即可');
    var summary = round(temp, 0) + '℃ ' + weatherText(code) + ' · ' + summaryTip;

    return {
      band: band.key,
      bandLabel: band.label,
      layers: layers,
      tips: tips,
      sceneTip: SCENE_TIP[scene] || '',
      summary: summary
    };
  }

  /* ---------------- 穿搭组合（多套可选） ---------------- */

  // 每个温度档给 4 个部位的候选，第 i 套取第 i 个，保证四套真的不一样
  var COMBO_POOL = {
    hot: {
      '内搭': ['白色短袖衬衫', '吊带 + 薄针织', '速干短袖 T', '冰丝长袖'],
      '外套': ['薄防晒衫', '薄开衫（空调房备用）', '防晒运动外套', 'UPF50 防晒衣'],
      '下装': ['直筒薄长裤', '印花半身裙', '运动短裤', '阔腿防晒裤'],
      '鞋': ['小白鞋', '细带凉鞋', '运动鞋', '透气凉鞋'],
      '配饰': ['托特包 + 渔夫帽', '小挎包 + 发夹', '运动腰包 + 水壶', '遮阳伞 + 墨镜']
    },
    warm: {
      '内搭': ['短袖 T', '方领短袖上衣', '速干短袖', '薄长袖'],
      '外套': ['薄衬衫', '薄开衫', '薄运动外套', '防晒薄外套'],
      '下装': ['直筒牛仔裤', '中长半身裙', '运动长裤', '薄阔腿裤'],
      '鞋': ['帆布鞋', '平底单鞋', '运动鞋', '乐福鞋'],
      '配饰': ['帆布包', '小挎包 + 耳夹', '运动腰包', '折叠遮阳伞']
    },
    cool: {
      '内搭': ['长袖 T', '针织打底', '薄卫衣', '薄毛衣'],
      '外套': ['风衣', '牛仔外套', '运动夹克', '针织开衫'],
      '下装': ['直筒长裤', '长裙 + 打底', '运动长裤', '阔腿裤'],
      '鞋': ['板鞋', '短单鞋', '运动鞋', '乐福鞋'],
      '配饰': ['丝巾 + 帆布包', '小挎包', '运动腰包', '折叠伞']
    },
    cold: {
      '内搭': ['保暖打底 + 毛衣', '高领针织', '抓绒卫衣', '厚毛衣'],
      '外套': ['呢子大衣', '短款羽绒', '冲锋衣', '加厚针织开衫'],
      '下装': ['加绒长裤', '厚裙 + 加绒打底', '加绒运动裤', '加厚阔腿裤'],
      '鞋': ['短靴', '加绒单鞋', '加厚运动鞋', '厚底乐福鞋'],
      '配饰': ['围巾 + 手套', '贝雷帽', '保暖手套', '围巾 + 保温杯']
    },
    freezing: {
      '内搭': ['保暖内衣 + 厚毛衣', '高领羊毛衫 + 打底', '抓绒 + 卫衣', '厚毛衣 + 围脖'],
      '外套': ['厚羽绒服', '长款羽绒', '冲锋衣 + 抓绒内胆', '厚棉服'],
      '下装': ['加绒裤 + 保暖裤', '厚裙 + 加绒打底 + 保暖袜', '加绒运动裤', '加厚阔腿裤 + 秋裤'],
      '鞋': ['雪地靴', '厚底短靴', '加绒运动鞋', '厚袜 + 短靴'],
      '配饰': ['围巾 + 帽子 + 手套', '暖宝宝 + 手袋', '保暖手套 + 耳罩', '围巾 + 保温杯']
    },
    unknown: {
      '内搭': ['按平时习惯', '按平时习惯', '按平时习惯', '按平时习惯'],
      '外套': ['看体感增减', '看体感增减', '看体感增减', '看体感增减'],
      '下装': ['按平时习惯', '按平时习惯', '按平时习惯', '按平时习惯'],
      '鞋': ['舒适为主', '舒适为主', '舒适为主', '舒适为主'],
      '配饰': ['—', '—', '—', '—']
    }
  };

  var COMBO_NAME = {
    hot: ['清爽通勤', '甜甜约会', '清凉运动', '防晒出游'],
    warm: ['轻职通勤', '温柔出门', '轻便运动', '防晒出行'],
    cool: ['通勤轻职', '温柔约会', '休闲运动', '防风出行'],
    cold: ['通勤保暖', '温柔保暖', '运动保暖', '厚暖出行'],
    freezing: ['极寒通勤', '温柔厚穿', '运动保暖', '防冻出门'],
    unknown: ['日常一套', '休闲一套', '运动一套', '备用一套']
  };

  var COMBO_ICON = ['💼', '💗', '🏃', '🌂'];

  /**
   * 多套穿搭组合
   * @returns Array<{key,name,icon,layers,warmth,reason}>
   */
  function outfitCombos(weather, scene) {
    weather = weather || {};
    scene = scene || '通勤';
    var band = weatherBand(weather.temp);
    var pool = COMBO_POOL[band.key] || COMBO_POOL.unknown;
    var names = COMBO_NAME[band.key] || COMBO_NAME.unknown;
    var temp = Number(weather.temp);
    var rainy = Number(weather.precipProb) >= 40 || isRainy(Number(weather.code));
    var windy = Number(weather.wind) >= 20;

    var out = [];
    for (var i = 0; i < 4; i++) {
      var layers = {};
      Object.keys(pool).forEach(function (slot) { layers[slot] = pool[slot][i]; });
      var base = '当前 ' + round(temp, 0) + '℃ · ' + band.label;
      var reason = base;
      if (i === 3 && rainy) { reason = base + '，今天可能下雨：优先防水鞋、带伞，包选能防水的'; }
      else if (i === 2 && scene === '通勤') { reason = base + '，要走路或骑车就选这套，鞋更稳、活动方便'; }
      else if (windy) { reason = base + '，风有点大，这套外层挡风，裙装换成有分量的'; }
      out.push({
        key: 'c' + (i + 1),
        name: names[i],
        icon: COMBO_ICON[i],
        layers: layers,
        warmth: band.key === 'freezing' ? 4 : (band.key === 'cold' ? 3 : (band.key === 'hot' ? 1 : 2)),
        reason: reason
      });
    }
    return out;
  }

  /* ---------------- 体重趋势 ---------------- */

  function weightStats(weights, today) {
    today = today || todayStr();
    var list = (weights || []).filter(function (w) { return w && w.kg; })
      .slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    if (!list.length) { return null; }
    var latest = list[list.length - 1];
    function pickBefore(days) {
      var target = addDays(today, -days);
      var found = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].date <= target) { found = list[i]; }
      }
      return found;
    }
    var w7 = pickBefore(7), w30 = pickBefore(30);
    return {
      latest: latest,
      count: list.length,
      change7: w7 ? round(latest.kg - w7.kg, 1) : null,
      change30: w30 ? round(latest.kg - w30.kg, 1) : null,
      min: Math.min.apply(null, list.map(function (x) { return Number(x.kg); })),
      max: Math.max.apply(null, list.map(function (x) { return Number(x.kg); })),
      list: list
    };
  }

  function weightProgress(latestKg, targetKg) {
    if (latestKg == null || targetKg == null || isNaN(latestKg) || isNaN(targetKg)) { return null; }
    var gap = round(latestKg - targetKg, 1);
    return { gap: gap, reached: Math.abs(gap) < 0.05, direction: gap > 0 ? 'down' : (gap < 0 ? 'up' : 'keep') };
  }

  /* ---------------- 备份校验 ---------------- */

  var CURRENT_SCHEMA = 2;

  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object') { return { ok: false, error: '文件内容不是有效的备份数据' }; }
    if (!obj.schemaVersion) { return { ok: false, error: '缺少版本信息，可能不是本应用的备份文件' }; }
    if (Number(obj.schemaVersion) > CURRENT_SCHEMA) {
      return { ok: false, error: '备份来自更新版本的应用（v' + obj.schemaVersion + '），请先升级应用', newer: true };
    }
    if (!obj.data || typeof obj.data !== 'object') { return { ok: false, error: '备份缺少数据内容' }; }
    var counts = {};
    var total = 0;
    Object.keys(obj.data).forEach(function (k) {
      var v = obj.data[k];
      var n = Array.isArray(v) ? v.length : (v ? 1 : 0);
      counts[k] = n;
      total += n;
    });
    return { ok: true, counts: counts, total: total, exportedAt: obj.exportedAt || null, schemaVersion: obj.schemaVersion };
  }

  /* ---------------- 汇总 ---------------- */

  function todayOverview(data, today) {
    today = today || todayStr();
    var fish = fishingStats(data.fishing, today);
    var meals = (data.meals || []).filter(function (m) { return m.date === today; });
    var weights = data.weights || [];
    var latestWeight = weights.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; }).pop();
    var weekList = weekWorkouts(data.workouts, today);
    return {
      fishCount: fish.todayCount,
      fishMinutes: fish.todayMinutes,
      fishLevel: fish.level,
      kcal: mealsTotal(meals),
      weight: latestWeight || null,
      bmi: latestWeight && data.settings ? bmi(latestWeight.kg, data.settings.height) : null,
      weekMinutes: sumBy(weekList, 'minutes'),
      weekGoal: (data.settings && data.settings.weeklyGoal) || 150
    };
  }

  /* AI 请求走哪条路：
   * - 电脑上用 app\启动.bat 起的本地服务（127.0.0.1 / localhost）→ 同源 /api/ark/chat，由 serve.ps1 注入 Key
   * - 手机 APP（tauri://、http://tauri.localhost 等，没有本地服务）→ 配置的云端代理（Supabase Edge Function）
   * - 两者都没有 → 直连方舟（浏览器会被 CORS 挡，只作兜底提示用）
   * 入参：{protocol, hostname, proxyUrl, baseUrl}，返回 {mode, url}
   */
  function aiRoute(env) {
    env = env || {};
    var protocol = String(env.protocol || '');
    var host = String(env.hostname || '');
    var proxyUrl = String(env.proxyUrl || '').trim();
    var base = String(env.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '');
    var isLocalHost = /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(host);
    if (/^https?:$/i.test(protocol) && isLocalHost) { return { mode: 'local', url: '/api/ark/chat' }; }
    if (proxyUrl) { return { mode: 'cloud', url: proxyUrl }; }
    return { mode: 'direct', url: base + '/chat/completions' };
  }

  /* 语音能力：电脑浏览器有 Web Speech，手机 WebView（PakePlus/Tauri/Capacitor）几乎都没有。
   * 有就直接用；没有时不要给个灰按钮装样子——手机上把麦克风藏掉，并提示用输入法自带的语音键。
   * 入参：{hasSR, hasTTS, isApp, platform}
   * 返回：{mic, speak, hideMic, hideSpeak, tip}
   */
  function voiceCapability(env) {
    env = env || {};
    var hasSR = !!env.hasSR;
    var hasTTS = !!env.hasTTS;
    var isApp = !!env.isApp;
    var tip = '';
    if (hasSR) {
      tip = '按住麦克风说话，会自动转成文字';
    } else if (isApp) {
      tip = '手机版不支持语音输入，用输入法上的语音键或直接打字吧';
    } else {
      tip = '当前浏览器不支持语音输入，先用文字说也一样';
    }
    return {
      mic: hasSR ? 'native' : 'unavailable',
      speak: hasTTS,
      hideMic: !hasSR,
      hideSpeak: !hasTTS,
      tip: tip
    };
  }

  /* 键盘弹起时，输入框要不要滚、滚多少（纯数值，不碰 DOM）。
   * rect: {top, bottom, height} 相对可视视口的 getBoundingClientRect；
   * viewportH: 可视高度（可视视口优先，别用被地址栏/键盘干扰的 window.innerHeight）；
   * opts: {reservedBottom: 底部 tab 栏/键盘预留, topGap: 顶部留白, preferredTop: 目标顶部位置}
   * 返回 {needScroll, delta, block}：delta 为正=页面向下滚（元素上移），为负=向上滚。
   */
  function fitInputOnScreen(rect, viewportH, opts) {
    opts = opts || {};
    var top = Number(rect.top) || 0;
    var bottom = Number(rect.bottom) || 0;
    var height = Number(rect.height) || Math.max(0, bottom - top);
    var vh = Number(viewportH) || 800;
    var reservedBottom = Number(opts.reservedBottom) || 64;
    var topGap = opts.topGap == null ? 16 : Number(opts.topGap);
    var preferredTop = opts.preferredTop == null ? topGap + 12 : Number(opts.preferredTop);
    var safeTop = topGap;
    var safeBottom = vh - reservedBottom;
    if (top >= safeTop - 1 && bottom <= safeBottom + 1) {
      return { needScroll: false, delta: 0, block: 'none' };
    }
    var targetTop;
    if (height >= safeBottom - safeTop) {
      targetTop = safeTop;
      return { needScroll: true, delta: top - targetTop, block: 'start' };
    }
    if (bottom > safeBottom) { targetTop = preferredTop; }
    else if (top < safeTop) { targetTop = safeTop; }
    else { targetTop = preferredTop; }
    return { needScroll: true, delta: top - targetTop, block: 'center' };
  }

  return {
    CURRENT_SCHEMA: CURRENT_SCHEMA,
    aiRoute: aiRoute,
    voiceCapability: voiceCapability,
    fitInputOnScreen: fitInputOnScreen,
    pad2: pad2, fmtDate: fmtDate, parseDate: parseDate, todayStr: todayStr,
    addDays: addDays, diffDays: diffDays, weekdayCN: weekdayCN, monthLabel: monthLabel,
    weekStart: weekStart, relativeDay: relativeDay,
    timeToMinutes: timeToMinutes, minutesToTime: minutesToTime, nowTime: nowTime,
    round: round, clamp: clamp, fmtHM: fmtHM,
    bmi: bmi, bmiBand: bmiBand, healthyWeightRange: healthyWeightRange,
    fishingStats: fishingStats, fishingLevel: fishingLevel, FISH_LEVELS: FISH_LEVELS,
    predictCycle: predictCycle, cycleCard: cycleCard, sortedCycles: sortedCycles, PHASE_LABEL: PHASE_LABEL,
    workoutKcal: workoutKcal, workoutKcalByType: workoutKcalByType, workoutMet: workoutMet, kcalToFood: kcalToFood, MET: MET, weekWorkouts: weekWorkouts, monthWorkouts: monthWorkouts,
    streakDays: streakDays, sumBy: sumBy,
    mealTotal: mealTotal, mealsTotal: mealsTotal, mealsByType: mealsByType,
    parsePortion: parsePortion, estimateKcal: estimateKcal, foodKcal: foodKcal,
    dietPlan: dietPlan, pickRecipes: pickRecipes,
    weatherBand: weatherBand, weatherText: weatherText, outfitAdvice: outfitAdvice, outfitCombos: outfitCombos, isRainy: isRainy, isSnowy: isSnowy,
    weightStats: weightStats, weightProgress: weightProgress,
    validateBackup: validateBackup, todayOverview: todayOverview
  };
});
