/* 云同步纯逻辑：不碰网络、不碰 DOM，Node 与浏览器共用，便于单元测试 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.HDCloudCore = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // 只同步用户数据；settings 里有 API Key，weather 是缓存，meta 是内部状态，都不上云
  var CLOUD_TABLES = ['moments', 'outfits', 'fishing', 'meals', 'weights', 'cycles', 'workouts', 'chatSessions', 'messages'];

  function syncable(table) { return CLOUD_TABLES.indexOf(table) >= 0; }

  function trimUrl(url) {
    return String(url || '').trim().replace(/\/+$/, '');
  }

  /**
   * 规整 Supabase 配置
   * @returns {{ok:boolean, url:string, anonKey:string, error:string}}
   */
  function normalizeConfig(cfg) {
    cfg = cfg || {};
    var url = trimUrl(cfg.url);
    var key = String(cfg.anonKey || '').trim();
    if (!url && !key) { return { ok: false, url: '', anonKey: '', error: '还没填 Supabase 地址和 Key' }; }
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)) {
      return { ok: false, url: url, anonKey: key, error: '地址应形如 https://xxxx.supabase.co（不要带 /rest/v1）' };
    }
    if (key.length < 40) { return { ok: false, url: url, anonKey: key, error: 'anon public key 看起来不完整' }; }
    return { ok: true, url: url, anonKey: key, error: '' };
  }

  function chunk(list, size) {
    var out = [];
    var n = Math.max(1, Number(size) || 200);
    for (var i = 0; i < (list || []).length; i += n) { out.push(list.slice(i, i + n)); }
    return out;
  }

  /**
   * 本地记录 → 云端一行
   * @param {string} table 表名（也作为 module）
   * @param {object} rec 本地记录
   * @param {string} op 'upsert' | 'delete'
   * @param {string} nowIso 兜底时间
   */
  function rowFrom(table, rec, op, nowIso) {
    var isDel = op === 'delete';
    var at = (rec && rec.updatedAt) || nowIso || new Date().toISOString();
    return {
      module: table,
      id: String((rec && rec.id) || ''),
      payload: isDel ? {} : JSON.parse(JSON.stringify(rec || {})),
      deleted: !!isDel,
      updated_at: at
    };
  }

  // 云端更晚才覆盖本地；相等不动（避免无意义重渲染）
  function shouldApply(localUpdatedAt, remoteUpdatedAt) {
    if (!remoteUpdatedAt) { return false; }
    var r = Date.parse(remoteUpdatedAt);
    if (isNaN(r)) { return false; }
    var l = Date.parse(localUpdatedAt || '');
    if (isNaN(l)) { return true; }
    return r > l;
  }

  // 拉满一页时把游标回退 1ms，防止同一毫秒的多条被跳过（重复拉到的行会被 LWW 判掉）
  function pickCursor(lastUpdatedAt, fullBatch) {
    if (!lastUpdatedAt) { return null; }
    if (!fullBatch) { return lastUpdatedAt; }
    var t = Date.parse(lastUpdatedAt);
    if (isNaN(t)) { return lastUpdatedAt; }
    return new Date(t - 1).toISOString();
  }

  // 云端聚合结果 → 便于展示的数组（按条数倒序）
  function summarize(counts) {
    counts = counts || {};
    var modules = Object.keys(counts).map(function (k) {
      return { module: k, name: MODULE_NAMES[k] || k, count: Number(counts[k]) || 0 };
    }).sort(function (a, b) { return b.count - a.count; });
    var total = modules.reduce(function (s, m) { return s + m.count; }, 0);
    return { total: total, modules: modules };
  }

  var MODULE_NAMES = {
    moments: '美好瞬间', outfits: '穿搭存档', fishing: '摸鱼队长', meals: '饮食管理',
    weights: '体重管理', cycles: '每月一访', workouts: '运动健康',
    chatSessions: '问答会话', messages: '问答消息'
  };

  /**
   * 按序列化后的字节数把行分组：照片记录可能几百 KB，一次别塞太多
   * 单行超上限时也单独成组（否则会永远发不出去）
   * @param {Array} rows 待上传的行
   * @param {number} limit 单次请求的字节上限
   */
  function splitByBytes(rows, limit) {
    var cap = Math.max(64 * 1024, Number(limit) || 3 * 1024 * 1024);
    var groups = [];
    var cur = [];
    var size = 0;
    for (var i = 0; i < (rows || []).length; i++) {
      var row = rows[i];
      var n = 0;
      try { n = JSON.stringify(row).length; } catch (e) { n = cap; }
      if (cur.length && size + n > cap) { groups.push(cur); cur = []; size = 0; }
      cur.push(row);
      size += n;
    }
    if (cur.length) { groups.push(cur); }
    return groups;
  }

  /**
   * 把 Supabase / 网络错误翻译成能直接照做的中文
   * @param {number} status HTTP 状态（0 表示网络层失败）
   * @param {object|string} body 响应体
   * @param {Error} err 原始异常
   */
  function classifyError(status, body, err) {
    var code = '';
    var msg = '';
    if (body && typeof body === 'object') {
      code = body.error_code || body.code || (body.error && body.error.code)
        || (typeof body.error === 'string' ? body.error : '') || '';
      msg = body.msg || body.message || body.error_description
        || (body.error && body.error.message) || '';
    } else if (typeof body === 'string') { msg = body; }
    var all = String(code + ' ' + msg + ' ' + (err && err.message || ''));

    if (/anonymous_provider_disabled|Anonymous sign-ins are disabled/i.test(all)) {
      return { code: 'ANON_DISABLED', message: 'Supabase 还没开启「匿名登录」：到 Authentication → Sign In / Providers → 打开 Anonymous sign-ins 即可（不用建账号）' };
    }
    if (/invalid login credentials|invalid_grant|Invalid login/i.test(all)) {
      return { code: 'BAD_LOGIN', message: '邮箱或密码不对；忘了密码就到 Supabase → Authentication → Users 里重置，或重新绑定一次' };
    }
    if (/email not confirmed|Email not confirmed/i.test(all)) {
      return { code: 'EMAIL_UNCONFIRMED', message: '邮箱还没确认：先去邮箱点确认链接；不想收邮件就在 Supabase → Authentication → Sign In / Providers → 关掉 Confirm email' };
    }
    if (/user already registered|already been registered|email address is already/i.test(all)) {
      return { code: 'EMAIL_TAKEN', message: '这个邮箱已经绑过账号了：请用「在这台设备登录已有账号」，或换一个邮箱' };
    }
    if (/hd_view|hd_stats_view/i.test(all) && /42P01|PGRST205|does not exist|could not find/i.test(all)) {
      return { code: 'VIEW_MISSING', message: '云端还没有中文表格：在 SQL Editor 里跑一次 supabase/views.sql（本页「复制视图 SQL」可一键复制），跑完点刷新' };
    }
    if (/42P01|relation .*hd_records.* does not exist/i.test(all)) {
      return { code: 'TABLE_MISSING', message: '云端表还没建：在 Supabase 的 SQL Editor 里执行设置页「复制建表 SQL」里的内容，一次就够' };
    }
    if (/42501|row-level security|permission denied/i.test(all)) {
      return { code: 'RLS', message: 'RLS 权限没配好：确认建表 SQL 里的策略已执行，且你用的 Key 是 anon public key' };
    }
    if (/invalid api key|Invalid API key|No API key/i.test(all) || status === 401) {
      return { code: 'AUTH', message: 'Key 不对：请复制 Project Settings → API 里的 anon public key（一长串 JWT）' };
    }
    if (status === 429) { return { code: 'RATE', message: '请求太频繁或超出免费额度，等一会儿再同步' }; }
    if (/project .*paused|is paused|paused project|project is inactive/i.test(msg) || status === 540) {
      return { code: 'PAUSED', message: '免费版项目太久没用会自动休眠：到 Supabase 控制台点一下 Restore / Resume 唤醒，然后再点「立即同步」' };
    }
    if (status === 413 || /payload too large|request entity too large/i.test(all)) {
      return { code: 'TOO_LARGE', message: '这次要上传的内容太大（多半是照片），已自动改成分批上传；反复出现就换成小一点的图片' };
    }
    if (status >= 500) { return { code: 'SERVER', message: 'Supabase 服务暂时不可用（' + status + '），稍后再试' }; }
    if (/Failed to fetch|NetworkError|ENOTFOUND|ECONNREFUSED/i.test(all) || status === 0) {
      return { code: 'NETWORK', message: '连不上 Supabase：请确认电脑已联网（离线时数据仍会存本地，联网后自动补同步）' };
    }
    return { code: 'UNKNOWN', message: '同步失败：' + (msg || code || ('HTTP ' + status)) };
  }

  /* ---------------- 云端中文视图（hd_view / hd_stats_view） ---------------- */

  // 页面上展示、以及导出 CSV 的列（顺序即显示顺序）
  var VIEW_COLUMNS = ['模块', '日期', '摘要', '主要数值', '单位', '照片数', '已删除', '最后修改'];

  // 单元格 → 可读文本：空就是空，布尔翻成是/否，数字不带多余小数
  function cellText(v) {
    if (v === null || v === undefined) { return ''; }
    if (v === true) { return '是'; }
    if (v === false) { return '否'; }
    if (typeof v === 'number') { return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100); }
    return String(v);
  }

  /**
   * 筛选：模块（'全部' 或中文模块名）+ 关键字（匹配 日期/摘要/主要数值/最后修改）
   */
  function filterRows(rows, opts) {
    opts = opts || {};
    var module = opts.module && opts.module !== '全部' ? String(opts.module) : '';
    var kw = String(opts.keyword || '').trim().toLowerCase();
    return (rows || []).filter(function (r) {
      if (!r || typeof r !== 'object') { return false; }
      if (module && String(r['模块'] || '') !== module) { return false; }
      if (!kw) { return true; }
      return VIEW_COLUMNS.some(function (c) {
        return cellText(r[c]).toLowerCase().indexOf(kw) >= 0;
      });
    });
  }

  // 数据里出现过的模块，按出现顺序去重（给下拉用）
  function moduleList(rows) {
    var seen = {};
    var out = [];
    (rows || []).forEach(function (r) {
      var m = r && r['模块'];
      if (!m || seen[m]) { return; }
      seen[m] = 1;
      out.push(m);
    });
    return out;
  }

  function csvCell(v) {
    var s = cellText(v);
    if (/[",\r\n]/.test(s)) { return '"' + s.replace(/"/g, '""') + '"'; }
    return s;
  }

  /**
   * 行 → CSV 文本（含 BOM，Excel 直接双击不乱码）
   * @param {Array} rows hd_view 的行
   * @param {Array} columns 列名，默认 VIEW_COLUMNS
   */
  function toCSV(rows, columns) {
    var cols = columns && columns.length ? columns : VIEW_COLUMNS;
    var lines = [cols.map(csvCell).join(',')];
    (rows || []).forEach(function (r) {
      lines.push(cols.map(function (c) { return csvCell(r && r[c]); }).join(','));
    });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }

  // 导出文件名：带日期，方便留档
  function csvFileName(now, module) {
    var d = now instanceof Date ? now : new Date(now || Date.now());
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    var stamp = d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
    return '智慧飞哥-云端数据-' + (module && module !== '全部' ? module + '-' : '') + stamp + '.csv';
  }

  /* 导出通道选择：桌面浏览器用 a[download] 直接下载；手机 APP（WebView）里下载常被静默吞掉，
   * 所以优先系统分享面板（navigator.share 带文件），退到剪贴板，最后给一个可长按复制的文本框。
   * env: {protocol, ua, hasDownload, hasShare, hasClipboard, isApp}
   */
  function pickExportChannel(env) {
    env = env || {};
    var protocol = String(env.protocol || '');
    var ua = String(env.ua || '');
    var isApp = env.isApp != null ? !!env.isApp
      : (/^(tauri|app|file|capacitor|ionic):/i.test(protocol) || /PakePlus|Tauri|; wv\)/i.test(ua));
    if (!isApp && env.hasDownload !== false && /^https?:$/i.test(protocol)) { return 'download'; }
    if (isApp && env.hasShare) { return 'share'; }
    if (env.hasClipboard) { return 'clipboard'; }
    return 'manual';
  }

  /**
   * 校验「跨设备同账号」的邮箱与密码（Supabase 密码最少 6 位）
   * @returns {{ok:boolean, email:string, password:string, error:string}}
   */
  function validateAccount(email, password) {
    var e = String(email || '').trim().toLowerCase();
    var p = String(password || '');
    if (!e) { return { ok: false, email: e, password: p, error: '请填邮箱' }; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) { return { ok: false, email: e, password: p, error: '邮箱格式不对，形如 name@example.com' }; }
    if (!p) { return { ok: false, email: e, password: p, error: '请填密码' }; }
    if (p.length < 6) { return { ok: false, email: e, password: p, error: '密码至少 6 位' }; }
    return { ok: true, email: e, password: p, error: '' };
  }

  return {
    CLOUD_TABLES: CLOUD_TABLES,
    MODULE_NAMES: MODULE_NAMES,
    VIEW_COLUMNS: VIEW_COLUMNS,
    pickExportChannel: pickExportChannel,
    validateAccount: validateAccount,
    syncable: syncable,
    normalizeConfig: normalizeConfig,
    chunk: chunk,
    splitByBytes: splitByBytes,
    rowFrom: rowFrom,
    shouldApply: shouldApply,
    pickCursor: pickCursor,
    summarize: summarize,
    classifyError: classifyError,
    cellText: cellText,
    filterRows: filterRows,
    moduleList: moduleList,
    toCSV: toCSV,
    csvFileName: csvFileName
  };
});
