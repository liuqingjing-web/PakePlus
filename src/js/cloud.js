/* Supabase 云同步：匿名登录（无需注册）+ 增量上传 / 拉取 + 云端统计
 * 设计原则：本机 IndexedDB 永远是主库，云端是备份与多端同步；离线照常写本地。
 */
(function (global) {
  'use strict';

  var CC = global.HDCloudCore;
  var DB = global.DB;
  var STORE = global.STORE;

  var TABLE = 'hd_records';
  var SESSION_KEY = 'hd_sb_session';
  var PAGE = 500;
  var BATCH = 200;
  // 单次上传请求的体积上限（照片记录可能几百 KB，分批免得被网关拒掉）
  var BYTES = 3 * 1024 * 1024;

  var HDCloud = {};
  var mem = { session: null, syncing: false, lastError: '', lastStats: null };

  /* 网络出口：E2E 测试可以整体替换成假实现 */
  HDCloud._fetch = function (url, init) { return global.fetch(url, init); };

  function mkError(message, code) {
    var e = new Error(message);
    e.code = code || 'CLOUD';
    return e;
  }

  function readSession() {
    try {
      var raw = global.localStorage.getItem(SESSION_KEY);
      if (!raw) { return null; }
      var s = JSON.parse(raw);
      return s && s.access_token ? s : null;
    } catch (e) { return null; }
  }

  function writeSession(s) {
    try {
      if (s) { global.localStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
      else { global.localStorage.removeItem(SESSION_KEY); }
    } catch (e) { }
  }

  function saveSession(conf, payload) {
    var s = {
      url: conf.url,
      key: conf.anonKey,
      access_token: payload.access_token,
      refresh_token: payload.refresh_token,
      expires_at: payload.expires_at || (Math.floor(Date.now() / 1000) + (payload.expires_in || 3600)),
      user: payload.user || null
    };
    writeSession(s);
    mem.session = s;
    return s;
  }

  function headers(conf, token) {
    var h = { apikey: conf.anonKey, 'Content-Type': 'application/json' };
    if (token) { h.Authorization = 'Bearer ' + token; }
    return h;
  }

  async function request(url, init, label) {
    var res;
    try {
      res = await HDCloud._fetch(url, init);
    } catch (e) {
      var n = CC.classifyError(0, '', e);
      throw mkError(n.message, n.code);
    }
    var text = '';
    try { text = await res.text(); } catch (e) { }
    var body = null;
    if (text) { try { body = JSON.parse(text); } catch (e) { body = text; } }
    if (!res.ok) {
      var info = CC.classifyError(res.status, body, null);
      throw mkError(info.message, info.code);
    }
    return body;
  }

  HDCloud.getConfig = function () {
    return STORE.getSettings().then(function (s) {
      var cloud = s.cloud || {};
      return {
        url: cloud.url || '',
        anonKey: cloud.anonKey || '',
        enabled: cloud.enabled !== false,
        cursor: cloud.cursor || null,
        lastSyncAt: cloud.lastSyncAt || null,
        lastError: cloud.lastError || '',
        needsFullPush: !!cloud.needsFullPush
      };
    });
  };

  HDCloud.isConfigured = function (cfg) {
    return CC.normalizeConfig(cfg || {}).ok;
  };

  async function signInAnon(conf) {
    var body = await request(conf.url + '/auth/v1/signup', {
      method: 'POST',
      headers: headers(conf, null),
      body: '{}'
    });
    if (!body || !body.access_token) { throw mkError('匿名登录没有返回会话，请确认 Supabase 项目状态正常', 'AUTH'); }
    return saveSession(conf, body);
  }

  async function refreshSession(conf, refreshToken) {
    var body = await request(conf.url + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: headers(conf, null),
      body: JSON.stringify({ refresh_token: refreshToken })
    });
    if (!body || !body.access_token) { throw mkError('登录已过期，请重新连接', 'AUTH'); }
    return saveSession(conf, body);
  }

  /**
   * 保证有一个可用会话：优先复用本机匿名身份，过期用 refresh_token 续，续不了再重新匿名登录
   */
  HDCloud.ensureSession = async function (cfg) {
    cfg = cfg || await HDCloud.getConfig();
    var conf = CC.normalizeConfig(cfg);
    if (!conf.ok) { throw mkError(conf.error, 'CONFIG'); }

    var s = readSession();
    if (s && s.url === conf.url && s.refresh_token) {
      var fresh = s.expires_at && (s.expires_at * 1000 - Date.now() > 60000);
      if (fresh) { mem.session = s; return s; }
      try { return await refreshSession(conf, s.refresh_token); }
      catch (e) {
        // 续不上期就只能重新匿名登录，等于换了一台「设备身份」：
        // 云端旧副本从此看不到，所以标记「需要全量上传」，把本机数据重新推一份，
        // 避免用户以为数据丢了（本机永远是真身）。
        var resigned = await signInAnon(conf);
        try { await STORE.saveSettings({ cloud: { needsFullPush: true } }); } catch (e2) { }
        mem.identityReset = true;
        return resigned;
      }
    }
    return signInAnon(conf);
  };

  HDCloud.resetSession = function () {
    writeSession(null);
    mem.session = null;
  };

  /* ---------------- 跨设备同账号（可选） ----------------
   * 默认是「匿名身份」：不登录、不用密码，但每台设备身份不同，云端数据互不相通。
   * 想手机和电脑看同一份数据时：一台「绑定邮箱」，另一台用同一邮箱密码「登录」。
   * 密码只走 Supabase 的 Auth 接口，本机只存会话 token，不存明文密码。
   */

  HDCloud.account = function () {
    var s = readSession();
    var u = (s && s.user) || null;
    return {
      signedIn: !!(u && u.id),
      userId: (u && u.id) || '',
      email: (u && u.email) || '',
      anonymous: u ? (u.is_anonymous !== false) : true
    };
  };

  // 把当前匿名身份升级成「邮箱 + 密码」账号（不换 user_id，云端已有数据不丢）
  HDCloud.bindEmail = async function (email, password) {
    var v = CC.validateAccount(email, password);
    if (!v.ok) { throw mkError(v.error, 'ACCOUNT'); }
    var cfg = await HDCloud.getConfig();
    var conf = CC.normalizeConfig(cfg);
    if (!conf.ok) { throw mkError(conf.error, 'CONFIG'); }

    var session = await HDCloud.ensureSession(cfg);
    var body = await request(conf.url + '/auth/v1/user', {
      method: 'PUT',
      headers: headers(conf, session.access_token),
      body: JSON.stringify({ email: v.email, password: v.password })
    });
    if (body && body.id) {
      session.user = body;
      writeSession(session);
      mem.session = session;
    }
    // 项目若开了「邮箱确认」，服务端会把邮箱放进 new_email，点完确认邮件才正式生效
    var needConfirm = !!(body && body.new_email && !body.email);
    return {
      ok: true,
      userId: (body && body.id) || (session.user && session.user.id) || '',
      email: (body && (body.email || body.new_email)) || v.email,
      needConfirm: needConfirm
    };
  };

  // 换设备：用同一邮箱密码登录，拿到同一个 user_id，云端数据自动拉到本机
  HDCloud.signInWithPassword = async function (email, password) {
    var v = CC.validateAccount(email, password);
    if (!v.ok) { throw mkError(v.error, 'ACCOUNT'); }
    var cfg = await HDCloud.getConfig();
    var conf = CC.normalizeConfig(cfg);
    if (!conf.ok) { throw mkError(conf.error, 'CONFIG'); }

    var body = await request(conf.url + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: headers(conf, null),
      body: JSON.stringify({ email: v.email, password: v.password })
    });
    if (!body || !body.access_token) { throw mkError('登录没有返回会话，请确认邮箱和密码', 'AUTH'); }
    var s = saveSession(conf, body);
    // 换了账号：游标清空要重新拉一遍；不要把本机旧数据当新账号的全量覆盖上去
    await STORE.saveSettings({ cloud: { cursor: null, needsFullPush: false, lastError: '' } });
    mem.identityReset = false;
    return {
      ok: true,
      userId: (s.user && s.user.id) || '',
      email: (s.user && s.user.email) || v.email
    };
  };

  // 退出账号，回到本机匿名身份（本机数据不动）
  HDCloud.signOut = async function () {
    HDCloud.resetSession();
    await STORE.saveSettings({ cloud: { cursor: null, needsFullPush: false, lastError: '' } });
    mem.identityReset = false;
    return { ok: true };
  };

  /**
   * 现有匿名身份是不是就是这个项目（地址 + Key 都没变）
   * 只有换了项目才该换身份，否则每次点「测试连接」都会变成新用户，历史数据就对不上了
   */
  HDCloud.sessionMatches = function (cfg) {
    var conf = CC.normalizeConfig(cfg || {});
    if (!conf.ok) { return false; }
    var s = readSession();
    if (!s || !s.refresh_token) { return false; }
    if (s.url !== conf.url) { return false; }
    return !s.key || s.key === conf.anonKey;
  };

  async function rest(cfg, method, path, body, extraHeaders) {
    var conf = CC.normalizeConfig(cfg);
    if (!conf.ok) { throw mkError(conf.error, 'CONFIG'); }
    var session = await HDCloud.ensureSession(cfg);
    var h = Object.assign(headers(conf, session.access_token), extraHeaders || {});
    return request(conf.url + '/rest/v1/' + path, {
      method: method,
      headers: h,
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  }

  /**
   * 把待办队列里的改动分批上传
   * @returns {{pushed:number, remaining:number, userId:string}}
   */
  HDCloud.push = async function (limit) {
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }
    var out = await DB.all('outbox');
    if (!out.length) { return { pushed: 0, remaining: 0 }; }

    out.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
    var batch = out.slice(0, limit || BATCH);
    var session = await HDCloud.ensureSession(cfg);
    var userId = session.user && session.user.id;

    var rows = [];
    for (var i = 0; i < batch.length; i++) {
      var it = batch[i];
      if (!CC.syncable(it.table)) { rows.push(null); continue; }
      if (it.op === 'delete') {
        rows.push(Object.assign(CC.rowFrom(it.table, { id: it.recordId }, 'delete', new Date(it.at || Date.now()).toISOString()), { user_id: userId }));
        continue;
      }
      var rec = await DB.get(it.table, it.recordId);
      if (!rec) {
        rows.push(Object.assign(CC.rowFrom(it.table, { id: it.recordId }, 'delete', new Date(it.at || Date.now()).toISOString()), { user_id: userId }));
      } else {
        rows.push(Object.assign(CC.rowFrom(it.table, rec, 'upsert'), { user_id: userId }));
      }
    }
    var payload = rows.filter(Boolean);
    if (payload.length) {
      var groups = CC.splitByBytes(payload, BYTES);
      for (var g = 0; g < groups.length; g++) {
        await rest(cfg, 'POST', TABLE + '?on_conflict=user_id,module,id', groups[g], {
          Prefer: 'resolution=merge-duplicates,return=minimal'
        });
      }
    }
    for (var j = 0; j < batch.length; j++) { await DB.del('outbox', batch[j].id); }
    return { pushed: payload.length, remaining: out.length - batch.length };
  };

  /**
   * 拉取云端比游标更新的行，按 updated_at 做「后写赢」
   */
  HDCloud.pull = async function () {
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }

    var q = 'select=module,id,payload,updated_at,deleted&order=updated_at.asc&limit=' + PAGE;
    if (cfg.cursor) { q += '&updated_at=gt.' + encodeURIComponent(cfg.cursor); }
    var rows = await rest(cfg, 'GET', TABLE + '?' + q);
    rows = Array.isArray(rows) ? rows : [];

    var applied = 0;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      if (!CC.syncable(row.module)) { continue; }
      var pending = await DB.get('outbox', row.module + ':' + row.id);
      if (pending) { continue; }   // 本地还有没上传的改动，等上传完再说
      if (row.deleted) {
        var gone = await DB.get(row.module, row.id);
        if (gone) { await DB.del(row.module, row.id); applied++; }
        continue;
      }
      var local = await DB.get(row.module, row.id);
      if (!local || CC.shouldApply(local.updatedAt, row.updated_at)) {
        var rec = Object.assign({}, row.payload || {});
        rec.id = row.id;
        rec.updatedAt = row.updated_at;
        await DB.put(row.module, rec);
        applied++;
      }
    }

    var cursor = cfg.cursor;
    if (rows.length) { cursor = CC.pickCursor(rows[rows.length - 1].updated_at, rows.length >= PAGE); }
    await STORE.saveSettings({ cloud: { cursor: cursor, lastSyncAt: new Date().toISOString(), lastError: '' } });
    return { pulled: rows.length, applied: applied, cursor: cursor };
  };

  /**
   * 全量上传本地数据（首次接入、或恢复备份后重建云端用）
   */
  HDCloud.fullPush = async function (onProgress) {
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }
    var session = await HDCloud.ensureSession(cfg);
    var userId = session.user && session.user.id;
    var total = 0;

    for (var t = 0; t < CC.CLOUD_TABLES.length; t++) {
      var table = CC.CLOUD_TABLES[t];
      var list = await DB.all(table);
      if (!list.length) { continue; }
      var chunks = CC.chunk(list, BATCH);
      for (var c = 0; c < chunks.length; c++) {
        var rows = chunks[c].map(function (rec) {
          return Object.assign(CC.rowFrom(table, rec, 'upsert'), { user_id: userId });
        });
        var groups = CC.splitByBytes(rows, BYTES);
        for (var gi = 0; gi < groups.length; gi++) {
          await rest(cfg, 'POST', TABLE + '?on_conflict=user_id,module,id', groups[gi], {
            Prefer: 'resolution=merge-duplicates,return=minimal'
          });
        }
        total += rows.length;
        if (onProgress) { onProgress({ table: table, done: total }); }
      }
    }
    await DB.clear('outbox');
    await STORE.saveSettings({ cloud: { needsFullPush: false, lastSyncAt: new Date().toISOString(), lastError: '' } });
    return { pushed: total };
  };

  /**
   * 一次完整同步：按需全量 → 清空待办 → 增量拉取
   */
  HDCloud.sync = async function (opts) {
    opts = opts || {};
    if (mem.syncing) { return { skipped: true, reason: 'syncing' }; }
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }
    if (global.navigator && global.navigator.onLine === false) {
      throw mkError('现在没有网络，数据已存在本机，联网后会自动补同步', 'OFFLINE');
    }

    mem.syncing = true;
    var startedAt = Date.now();
    var result = { pushed: 0, pulled: 0, applied: 0, full: false };
    try {
      if (cfg.needsFullPush) {
        var full = await HDCloud.fullPush(opts.onProgress);
        result.pushed += full.pushed;
        result.full = true;
      }
      for (var i = 0; i < 8; i++) {
        var p = await HDCloud.push();
        result.pushed += p.pushed;
        if (!p.remaining) { break; }
      }
      for (var k = 0; k < 10; k++) {
        var pl = await HDCloud.pull();
        result.pulled += pl.pulled;
        result.applied += pl.applied;
        if (pl.pulled < PAGE) { break; }
      }
      await STORE.saveSettings({ cloud: { lastSyncAt: new Date().toISOString(), lastError: '' } });
      result.ms = Date.now() - startedAt;
      mem.lastError = '';
      if (result.pushed || result.applied) { STORE.emit('cloud'); }
      return result;
    } catch (e) {
      mem.lastError = e.message;
      await STORE.saveSettings({ cloud: { lastError: e.message } }).catch(function () { });
      throw e;
    } finally {
      mem.syncing = false;
    }
  };

  /**
   * 云端统计（RPC hd_stats，服务端聚合，不把明细拉下来）
   */
  HDCloud.stats = async function () {
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }
    var body = await rest(cfg, 'POST', 'rpc/hd_stats', {});
    var modules = (body && body.modules) || {};
    var sum = CC.summarize(modules);
    mem.lastStats = sum;
    return sum;
  };

  /**
   * 体检：登录 + 读一次统计，返回可直接展示的结果
   */
  HDCloud.test = async function () {
    var t0 = Date.now();
    var cfg = await HDCloud.getConfig();
    var conf = CC.normalizeConfig(cfg);
    if (!conf.ok) { return { ok: false, stage: 'config', message: conf.error, ms: 0 }; }
    try {
      var session = await HDCloud.ensureSession(cfg);
      var stats = await HDCloud.stats();
      return {
        ok: true,
        stage: 'ready',
        ms: Date.now() - t0,
        userId: (session.user && session.user.id) || '',
        anonymous: !!(session.user && session.user.is_anonymous),
        total: stats.total,
        modules: stats.modules,
        host: conf.url.replace(/^https:\/\//, '')
      };
    } catch (e) {
      return { ok: false, stage: e.code || 'error', message: e.message, ms: Date.now() - t0 };
    }
  };

  /**
   * 读云端中文视图 hd_view（只读，给「云端数据」页用）
   * 视图没建时抛出 VIEW_MISSING，页面据此提示去跑 views.sql
   * @param {number} limit 最多取多少行（默认 300）
   */
  HDCloud.viewRows = async function (limit) {
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }
    var cols = (CC.VIEW_COLUMNS || []).join(',');
    var q = 'select=' + encodeURIComponent(cols)
      + '&order=' + encodeURIComponent('最后修改') + '.desc.nullslast'
      + '&limit=' + (Number(limit) || 300);
    var rows = await rest(cfg, 'GET', 'hd_view?' + q);
    return Array.isArray(rows) ? rows : [];
  };

  /**
   * 读云端统计视图 hd_stats_view（只读）：每模块条数 + 合计
   */
  HDCloud.viewStats = async function () {
    var cfg = await HDCloud.getConfig();
    if (!HDCloud.isConfigured(cfg)) { throw mkError('还没配置 Supabase 地址和 Key', 'CONFIG'); }
    var rows = await rest(cfg, 'GET', 'hd_stats_view?select=' + encodeURIComponent('模块,条数,最早日期,最近日期,照片合计'));
    return Array.isArray(rows) ? rows : [];
  };

  HDCloud.status = async function () {
    var cfg = await HDCloud.getConfig();
    var conf = CC.normalizeConfig(cfg);
    var pending = await STORE.outboxCount();
    var s = readSession();
    return {
      configured: conf.ok,
      configError: conf.ok ? '' : conf.error,
      enabled: cfg.enabled,
      pending: pending,
      syncing: mem.syncing,
      lastSyncAt: cfg.lastSyncAt,
      lastError: cfg.lastError || mem.lastError,
      cursor: cfg.cursor,
      userId: (s && s.user && s.user.id) || '',
      identityReset: !!mem.identityReset,
      online: !(global.navigator && global.navigator.onLine === false)
    };
  };

  /* ---------------- 自动同步 ---------------- */

  var timer = null;
  var debounceTimer = null;

  function schedule(delay) {
    if (timer) { clearTimeout(timer); }
    timer = setTimeout(function () {
      HDCloud.sync().catch(function () { });
    }, delay);
  }

  HDCloud.autoStart = function () {
    var started = false;
    function boot() {
      HDCloud.getConfig().then(function (cfg) {
        if (!HDCloud.isConfigured(cfg) || !cfg.enabled) { return; }
        started = true;
        schedule(1500);
      }).catch(function () { });
    }
    boot();

    document.addEventListener('herday:changed', function (e) {
      var table = e && e.detail && e.detail.table;
      if (!started) { return; }
      if (table === 'outbox' || table === 'settings' || table === 'cloud') { return; }
      if (debounceTimer) { clearTimeout(debounceTimer); }
      debounceTimer = setTimeout(function () { HDCloud.sync().catch(function () { }); }, 8000);
    });

    global.addEventListener('online', function () { if (started) { schedule(2000); } });
    setInterval(function () {
      if (!started) { return; }
      if (global.navigator && global.navigator.onLine === false) { return; }
      if (document.hidden) { return; }
      HDCloud.sync().catch(function () { });
    }, 5 * 60 * 1000);
  };

  global.HDCloud = HDCloud;
})(window);
