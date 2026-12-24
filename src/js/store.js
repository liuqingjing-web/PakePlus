/* 业务层：设置、各表读写、天气、AI、首页聚合、备份恢复 */
(function (global) {
  'use strict';

  var C = global.HDCore;
  var DB = global.DB;

  var APP_VERSION = '2.2.0';
  var STORE = {};

  var DEFAULT_SETTINGS = {
    id: 'app',
    city: '贵阳市',
    lat: 26.647,
    lon: 106.630,
    height: null,
    targetWeight: null,
    weeklyGoal: 150,
    cycleLength: 28,
    periodLength: 5,
    lastExportAt: null,
    ai: {
      apiKey: '',
      model: 'doubao-seed-evolving',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3'
    },
    cloud: {
      enabled: true,        // 配好地址和 Key 后自动同步
      url: '',
      anonKey: '',
      cursor: null,         // 上次拉取到的云端时间戳
      lastSyncAt: null,
      lastError: '',
      needsFullPush: false  // 恢复备份后置 true，下次同步把本地全量重传
    }
  };

  var settingsCache = null;

  /* ---------------- 事件 ---------------- */

  function emit(table) {
    try {
      document.dispatchEvent(new CustomEvent('herday:changed', { detail: { table: table } }));
    } catch (e) { }
    try {
      if (global.BroadcastChannel) {
        if (!STORE._bc) { STORE._bc = new BroadcastChannel('herday'); }
        if (!STORE.pageId) { STORE.pageId = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
        STORE._bc.postMessage({ table: table, from: STORE.pageId, at: Date.now() });
      }
    } catch (e) { }
  }
  STORE.emit = emit;

  /* ---------------- 初始化 ---------------- */

  STORE.init = function () {
    return DB.open().then(function () {
      return STORE.getSettings(true);
    }).then(function (s) {
      return s;
    });
  };

  STORE.getSettings = function (force) {
    if (settingsCache && !force) { return Promise.resolve(settingsCache); }
    return DB.get('settings', 'app').then(function (rec) {
      var base = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      if (!rec) {
        // 首次运行：合并本地配置文件里的 AI 配置
        var cfg = global.HD_CONFIG || {};
        if (cfg.ai) {
          base.ai = Object.assign(base.ai, cfg.ai);
        }
        if (cfg.city) { base.city = cfg.city; base.lat = cfg.lat; base.lon = cfg.lon; }
        if (cfg.supabase) {
          base.cloud.url = cfg.supabase.url || '';
          base.cloud.anonKey = cfg.supabase.anonKey || '';
        }
        settingsCache = base;
        return DB.put('settings', base).then(function () { return base; });
      }
      var merged = Object.assign(base, rec);
      merged.ai = Object.assign(base.ai, rec.ai || {});
      merged.cloud = Object.assign(base.cloud, rec.cloud || {});
      // 已有记录但没有 Key 时，补上本地配置
      var cfg = global.HD_CONFIG || {};
      if (!merged.ai.apiKey && cfg.ai && cfg.ai.apiKey) {
        merged.ai.apiKey = cfg.ai.apiKey;
        merged.ai.model = merged.ai.model || cfg.ai.model;
        merged.ai.baseUrl = merged.ai.baseUrl || cfg.ai.baseUrl;
        DB.put('settings', merged);
      }
      // 云端配置同理：本地配置文件优先补齐空白项
      if (cfg.supabase && (!merged.cloud.url || !merged.cloud.anonKey)) {
        merged.cloud.url = merged.cloud.url || cfg.supabase.url || '';
        merged.cloud.anonKey = merged.cloud.anonKey || cfg.supabase.anonKey || '';
        DB.put('settings', merged);
      }
      settingsCache = merged;
      return merged;
    });
  };

  STORE.saveSettings = function (patch) {
    return STORE.getSettings().then(function (s) {
      var next = Object.assign({}, s, patch);
      next.id = 'app';
      if (patch && patch.ai) { next.ai = Object.assign({}, s.ai, patch.ai); }
      if (patch && patch.cloud) { next.cloud = Object.assign({}, s.cloud, patch.cloud); }
      settingsCache = next;
      return DB.put('settings', next).then(function () { emit('settings'); return next; });
    });
  };

  /* ---------------- 通用表操作 ---------------- */

  function normalize(table, data) {
    var now = new Date().toISOString();
    var rec = Object.assign({}, data);
    if (!rec.id) { rec.id = U.uid(); }
    if (!rec.createdAt) { rec.createdAt = now; }
    rec.updatedAt = now;
    return rec;
  }

  function tableApi(name) {
    return {
      all: function () { return DB.all(name); },
      get: function (id) { return DB.get(name, id); },
      save: function (data) {
        return DB.put(name, normalize(name, data)).then(function (r) {
          queueCloud(name, r.id, 'upsert');
          emit(name);
          return r;
        });
      },
      remove: function (id) {
        return DB.del(name, id).then(function () {
          queueCloud(name, id, 'delete');
          emit(name);
          return true;
        });
      }
    };
  }

  /* 云同步待办：只记标记，不阻塞本地写入；真正的上传由 HDCloud 消费 */
  function queueCloud(table, id, op) {
    if (!id || !global.HDCloudCore) { return; }
    if (!global.HDCloudCore.syncable(table)) { return; }
    DB.put('outbox', { id: table + ':' + id, table: table, recordId: String(id), op: op, at: Date.now() })
      .catch(function () { });
  }

  STORE.outboxCount = function () {
    return DB.count('outbox').catch(function () { return 0; });
  };
  STORE.markCloudFullPush = function (flag) {
    return STORE.saveSettings({ cloud: { needsFullPush: flag !== false } });
  };

  STORE.moments = tableApi('moments');
  STORE.outfits = tableApi('outfits');
  STORE.shifts = tableApi('shifts');
  STORE.fishing = tableApi('fishing');
  STORE.meals = tableApi('meals');
  STORE.weights = tableApi('weights');
  STORE.cycles = tableApi('cycles');
  STORE.workouts = tableApi('workouts');
  STORE.sessions = tableApi('chatSessions');
  STORE.messages = tableApi('messages');

  STORE.byDate = function (table, date) { return DB.byIndex(table, 'date', date); };
  STORE.bySession = function (sessionId) { return DB.byIndex('messages', 'sessionId', sessionId); };

  /* ---------------- 天气 ---------------- */

  var WEATHER_TTL = 60 * 60 * 1000;

  function weatherUrl(lat, lon) {
    return 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&timezone=Asia%2FShanghai&forecast_days=1';
  }

  function fetchWithTimeout(url, ms) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, ms || 8000);
    return fetch(url, { signal: ctrl.signal }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) { throw new Error('天气服务返回 ' + r.status); }
      return r.json();
    }).catch(function (e) {
      clearTimeout(timer);
      throw e;
    });
  }

  function parseWeather(json, city) {
    var cur = json.current || {};
    var daily = json.daily || {};
    return {
      date: C.todayStr(),
      city: city,
      temp: cur.temperature_2m,
      feels: cur.apparent_temperature,
      humidity: cur.relative_humidity_2m,
      wind: cur.wind_speed_10m,
      code: cur.weather_code,
      tmax: (daily.temperature_2m_max || [])[0],
      tmin: (daily.temperature_2m_min || [])[0],
      precipProb: (daily.precipitation_probability_max || [])[0]
    };
  }

  /**
   * 取今日天气
   * 返回 {data, cached, stale, fetchedAt, error}
   */
  STORE.getWeather = function (force) {
    return STORE.getSettings().then(function (s) {
      var key = 'w-' + C.todayStr();
      return DB.get('weather', key).then(function (cache) {
        // 离线优先：先判定网络状态，命中缓存也要标注「离线·缓存」
        if (!U.online()) {
          if (cache) {
            return { data: cache.payload, cached: true, stale: true, fetchedAt: cache.fetchedAt, error: '当前处于离线状态，显示的是缓存数据' };
          }
          return Promise.reject(new Error('当前处于离线状态，无法获取天气'));
        }
        var fresh = cache && cache.city === s.city && (Date.now() - (cache.fetchedAt || 0) < WEATHER_TTL);
        if (fresh && !force) {
          return { data: cache.payload, cached: true, fetchedAt: cache.fetchedAt };
        }
        return fetchWithTimeout(weatherUrl(s.lat, s.lon), 8000)
          .catch(function () {
            return new Promise(function (res) { setTimeout(res, 800); })
              .then(function () { return fetchWithTimeout(weatherUrl(s.lat, s.lon), 8000); });
          })
          .then(function (json) {
            var payload = parseWeather(json, s.city);
            var rec = { id: key, date: payload.date, city: s.city, payload: payload, fetchedAt: Date.now() };
            return DB.put('weather', rec).then(function () {
              return { data: payload, cached: false, fetchedAt: rec.fetchedAt };
            });
          })
          .catch(function (e) {
            if (cache) {
              return { data: cache.payload, cached: true, stale: true, fetchedAt: cache.fetchedAt, error: '天气获取失败，显示的是缓存数据' };
            }
            throw new Error('天气获取失败：' + (e.message || '网络不可用'));
          });
      });
    });
  };

  // 城市搜索
  STORE.searchCity = function (keyword) {
    var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(keyword) +
      '&count=6&language=zh&format=json';
    return fetchWithTimeout(url, 8000).then(function (json) {
      return (json.results || []).map(function (r) {
        return {
          name: r.name,
          admin: r.admin1 || '',
          country: r.country || '',
          lat: r.latitude,
          lon: r.longitude
        };
      });
    });
  };

  /* ---------------- 首页聚合 ---------------- */

  function hhmm(iso) {
    if (!iso) { return '00:00'; }
    var d = new Date(iso);
    if (isNaN(d.getTime())) { return '00:00'; }
    return C.pad2(d.getHours()) + ':' + C.pad2(d.getMinutes());
  }

  function feedItem(type, label, color, icon, date, time, title, summary, id) {
    return {
      type: type, label: label, color: color, icon: icon,
      date: date, time: time || '00:00',
      title: title, summary: summary,
      id: id,
      sortKey: (date || '') + ' ' + (time || '00:00')
    };
  }

  STORE.getData = function () {
    return Promise.all([
      STORE.getSettings(),
      DB.all('moments'), DB.all('fishing'), DB.all('meals'),
      DB.all('weights'), DB.all('cycles'), DB.all('workouts')
    ]).then(function (arr) {
      return {
        settings: arr[0],
        moments: arr[1], fishing: arr[2], meals: arr[3],
        weights: arr[4], cycles: arr[5], workouts: arr[6]
      };
    });
  };

  STORE.getOverview = function (data) {
    return C.todayOverview(data, C.todayStr());
  };

  STORE.getPredict = function (cycles, settings, today) {
    return C.predictCycle(cycles, settings, today || C.todayStr());
  };

  STORE.getFeed = function (data, filter, limit) {
    var items = [];
    var today = C.todayStr();

    (data.moments || []).forEach(function (m) {
      var cm = (typeof global.momentCategory === 'function')
        ? global.momentCategory(m.category)
        : { name: '瞬间', icon: '❀', color: '#c96f6f' };
      items.push(feedItem('moment', cm.name, cm.color, cm.icon, m.date, hhmm(m.createdAt),
        m.mood || '美好瞬间', (m.text || '').slice(0, 46), m.id));
    });
    (data.fishing || []).forEach(function (f) {
      items.push(feedItem('fishing', '摸鱼', '#f08fae', '🐟', f.date, hhmm(f.createdAt),
        f.category || '摸鱼', f.event + ' · ' + f.minutes + ' 分钟', f.id));
    });
    (data.meals || []).forEach(function (m) {
      var total = C.mealTotal(m);
      items.push(feedItem('meal', '饮食', '#3aa675', '◎', m.date, m.time || '12:00',
        m.type || '用餐', (m.items || []).length + ' 样 · ' + total + ' kcal', m.id));
    });
    (data.weights || []).forEach(function (w) {
      var b = C.bmi(w.kg, data.settings.height);
      items.push(feedItem('weight', '体重', '#e8a33d', '▽', w.date, hhmm(w.createdAt),
        '体重', w.kg + ' kg' + (b ? ' · BMI ' + b.value + ' ' + b.band : ''), w.id));
    });
    (data.cycles || []).forEach(function (c) {
      var txt = c.endDate
        ? ('经期 ' + c.startDate.slice(5) + ' → ' + c.endDate.slice(5) + ' · 共 ' + (C.diffDays(c.startDate, c.endDate) + 1) + ' 天')
        : ('经期第 ' + (C.diffDays(c.startDate, today) + 1) + ' 天 · 进行中');
      items.push(feedItem('cycle', '经期', '#a06fb5', '☾', c.startDate, hhmm(c.createdAt), '每月一访', txt, c.id));
    });
    (data.workouts || []).forEach(function (w) {
      items.push(feedItem('workout', '运动', '#4c9a9a', '△', w.date, hhmm(w.createdAt),
        w.type || '运动', w.minutes + ' 分钟 · ' + (w.intensity || '中') + '强度 · ' + (w.kcal || C.workoutKcal(w.minutes, w.intensity)) + ' kcal', w.id));
    });

    if (filter && filter !== 'all') {
      var map = { moment: 'moment', fishing: 'fishing', meal: 'meal', weight: 'weight', cycle: 'cycle', workout: 'workout' };
      items = items.filter(function (i) { return i.type === map[filter]; });
    }
    items.sort(function (a, b) { return a.sortKey < b.sortKey ? 1 : -1; });
    return limit ? items.slice(0, limit) : items;
  };

  var FEED_GROUP_ORDER = ['moment', 'fishing', 'meal', 'weight', 'cycle', 'workout'];
  var FEED_GROUP_NAMES = {
    moment: '美好瞬间', fishing: '摸鱼队长', meal: '饮食管理',
    weight: '体重管理', cycle: '每月一访', workout: '运动健康'
  };

  /**
   * 把混在一起的动态按类型收拢成组，组内保持时间倒序，组间按模块固定顺序
   * @param {Array} items getFeed 的结果
   * @returns {Array<{type,label,color,icon,count,items}>}
   */
  STORE.groupFeed = function (items) {
    var map = {};
    (items || []).forEach(function (it) {
      if (!map[it.type]) { map[it.type] = []; }
      map[it.type].push(it);
    });
    return FEED_GROUP_ORDER.filter(function (t) { return map[t] && map[t].length; }).map(function (t) {
      var list = map[t];
      return {
        type: t,
        label: FEED_GROUP_NAMES[t] || list[0].label,
        color: list[0].color,
        icon: list[0].icon,
        count: list.length,
        items: list
      };
    });
  };

  /* ---------------- 备份 ---------------- */

  function stripAI(s) {
    var copy = JSON.parse(JSON.stringify(s));
    delete copy.ai;
    copy.ai = { apiKey: '', model: '', baseUrl: '' };
    return copy;
  }

  STORE.exportBackup = function (includeAI) {
    return STORE.getSettings().then(function (s) {
      var tables = DB.tables.slice();
      return Promise.all(tables.map(function (t) { return DB.all(t); })).then(function (lists) {
        var data = {};
        tables.forEach(function (t, i) { data[t] = lists[i] || []; });
        if (!includeAI && data.settings && data.settings.length) {
          data.settings = data.settings.map(stripAI);
        }
        var payload = {
          app: 'herday',
          appVersion: APP_VERSION,
          schemaVersion: C.CURRENT_SCHEMA,
          exportedAt: new Date().toISOString(),
          data: data
        };
        var counts = {};
        var total = 0;
        tables.forEach(function (t) { counts[t] = data[t].length; total += data[t].length; });
        var now = new Date();
        var stamp = '' + now.getFullYear() + C.pad2(now.getMonth() + 1) + C.pad2(now.getDate()) +
          '-' + C.pad2(now.getHours()) + C.pad2(now.getMinutes());
        var json = JSON.stringify(payload, null, 1);
        return STORE.saveSettings({ lastExportAt: new Date().toISOString() }).then(function () {
          return {
            filename: 'herday-backup-' + stamp + '.json',
            json: json,
            counts: counts,
            total: total,
            bytes: json.length
          };
        });
      });
    });
  };

  STORE.importBackup = function (text) {
    var parsed;
    try { parsed = JSON.parse(text); }
    catch (e) { return Promise.reject(new Error('文件不是有效的 JSON，无法导入')); }
    var check = C.validateBackup(parsed);
    if (!check.ok) { return Promise.reject(new Error(check.error)); }
    return DB.replaceAll(parsed.data).then(function () {
      settingsCache = null;
      emit('restore');
      return check;
    }).then(function (c) {
      // 恢复后本地和云端可能不一致，标记下次同步做一次全量上传
      return STORE.markCloudFullPush(true).catch(function () { }).then(function () { return c; });
    });
  };

  STORE.clearAllData = function () {
    return DB.clearAll().then(function () {
      settingsCache = null;
      emit('restore');
      return true;
    });
  };

  STORE.APP_VERSION = APP_VERSION;

  /* ---------------- AI 对话 ---------------- */

  var SYS_PROMPT = [
    '你是「智慧飞哥」里陪她聊天的朋友，语气自然、温和、不评判、不说教。',
    '她可能贴一段聊天记录、说说自己的困惑，也可能只是随口聊两句。你就按自己的理解直接回答：先接住她的情绪，再给具体、能马上用上的建议。',
    '不要套固定模板，不要输出 JSON、代码块，也不要再列"情绪走向／潜台词／对方可能想说的话"这类固定栏位，像朋友聊天那样自然地说就好。',
    '不确定的地方用"可能""我觉得"这类措辞，不替别人下结论，也不做心理诊断；碰到健康、法律这类专业问题，提醒她找专业人士。',
    '默认回答控制在 150 字左右，她要求展开时再详细说。'
  ].join('\n');
  STORE.AI_SYSTEM_PROMPT = SYS_PROMPT;

  function classifyAIError(status, bodyText, err, model) {
    var code = '';
    var raw = '';
    var account = '';
    try {
      var j = JSON.parse(bodyText);
      code = (j.error && j.error.code) || '';
      raw = (j.error && j.error.message) || '';
      var m = raw.match(/account\s+(\d+)/i);
      if (m) { account = m[1]; }
    } catch (e) { }
    if (code === 'AuthenticationError' || status === 401 || status === 403) {
      return '接口鉴权失败：API Key 无效或没有该模型的权限';
    }
    if (code === 'ModelNotOpen') {
      return '账号 ' + (account || '当前账号') + ' 还没开通模型「' + (model || '所填模型') +
        '」（ModelNotOpen）。请到火山方舟控制台 → 开通管理 → 开通该模型，再回来点「测试连接」；' +
        '如果已经建了推理接入点，也可以把模型 ID 换成 ep- 开头的接入点 ID。';
    }
    if (code === 'InvalidEndpointOrModel.NotFound' || status === 404) {
      return '模型名不存在或不可用：请检查设置里的模型 ID（注意大小写）';
    }
    if (status === 429) { return '请求过于频繁或额度不足（429），稍等一会儿再试'; }
    if (status >= 500) { return '模型服务暂时不可用（' + status + '），稍后再试'; }
    if (err && err.name === 'AbortError') { return '请求超时，请检查网络后重试'; }
    if (err && /Failed to fetch|NetworkError/i.test(err.message || '')) {
      return '网络不通或请求被浏览器拦截，请确认已联网后重试';
    }
    return '请求失败：' + (code || (err && err.message) || ('HTTP ' + status));
  }

  /**
   * 对话请求
   * @param {Array} history [{role:'user'|'assistant', content}]
   * @param {Function} onDelta 增量文本回调
   * @returns Promise<{text, analysis}>
   */
  // 当前 AI 该走哪条路：电脑本地服务 / 云端代理 / 直连（见 core.js 的 aiRoute）
  function currentAiRoute(s) {
    var loc = typeof location !== 'undefined' ? location : {};
    var proxyUrl = (s && s.ai && s.ai.proxyUrl) || (global.HD_CONFIG && HD_CONFIG.ai && HD_CONFIG.ai.proxyUrl) || '';
    return C.aiRoute({ protocol: loc.protocol, hostname: loc.hostname, proxyUrl: proxyUrl, baseUrl: (s && s.ai && s.ai.baseUrl) || '' });
  }

  // 云端代理要带的鉴权头：用 Supabase 的 publishable key（公开的），服务端再换成真 Key
  function cloudProxyHeaders(s) {
    var sbKey = (s && s.cloud && s.cloud.anonKey) || '';
    var h = {};
    if (sbKey) { h.apikey = sbKey; h.Authorization = 'Bearer ' + sbKey; }
    return h;
  }

  STORE.askAI = function (history, onDelta, opts) {
    opts = opts || {};
    return STORE.getSettings().then(function (s) {
      var key = (s.ai && s.ai.apiKey || '').trim();
      var route = currentAiRoute(s);
      if (!key && route.mode === 'local') {
        var e = new Error('还没有配置 API Key，请到「设置 → AI 接口」填写');
        e.code = 'NO_KEY';
        throw e;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        var off = new Error('现在没有网络（离线），AI 暂时用不了，恢复联网后再试');
        off.code = 'OFFLINE';
        throw off;
      }
      var base = (s.ai.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '');
      var images = (opts.images || []).filter(Boolean).slice(0, 3);
      var hist = history.slice(-10).map(function (m) { return { role: m.role, content: m.content }; });
      if (images.length && hist.length) {
        var last = hist[hist.length - 1];
        if (last.role === 'user') {
          last.content = [{ type: 'text', text: String(last.content || '') }].concat(images.map(function (src) {
            return { type: 'image_url', image_url: { url: src } };
          }));
        }
      }
      var body = {
        model: s.ai.model || 'doubao-seed-evolving',
        messages: [{ role: 'system', content: SYS_PROMPT }].concat(hist),
        temperature: 0.7,
        stream: true
      };

      // 电脑上走同源本地服务（serve.ps1 注入 Key）；手机 APP 走云端代理（Edge Function 注入 Key）
      var useProxy = route.mode !== 'direct';
      var target = route.url;
      var payload = route.mode === 'local'
        ? { baseUrl: base, apiKey: key, model: body.model, messages: body.messages, temperature: body.temperature }
        : route.mode === 'cloud'
          ? { model: body.model, messages: body.messages, temperature: body.temperature }
          : body;
      var headers = { 'Content-Type': 'application/json' };
      if (route.mode === 'cloud') {
        var ch = cloudProxyHeaders(s);
        if (ch.apikey) { headers.apikey = ch.apikey; headers.Authorization = ch.Authorization; }
      }
      if (route.mode === 'direct') { headers.Authorization = 'Bearer ' + key; }

      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, useProxy ? 90000 : 60000);

      return fetch(target, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify(payload),
        signal: ctrl.signal
      }).then(function (resp) {
        if (!resp.ok) {
          return resp.text().then(function (txt) {
            clearTimeout(timer);
            if (images.length) {
              // 当前模型不支持读图时，退回纯文字再分析一次
              return STORE.askAI(history, onDelta, {}).then(function (r) {
                return {
                  text: '（这张图我暂时还看不了，先按你说的文字来分析）\n\n' + (r.text || ''),
                  analysis: r.analysis,
                  visionFallback: true
                };
              });
            }
            var msg = classifyAIError(resp.status, txt, null, body.model);
            var err = new Error(msg);
            err.status = resp.status;
            err.code = 'AI_HTTP';
            throw err;
          });
        }
        if (!useProxy) {
          if (!resp.body || !resp.body.getReader) {
            return resp.json().then(function (json) {
              clearTimeout(timer);
              var text = (json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || '';
              if (onDelta) { onDelta(text); }
              return { text: text, analysis: null };
            });
          }
        } else {
          return resp.json().then(function (json) {
            clearTimeout(timer);
            var text = (json && json.choices && json.choices[0] && json.choices[0].message && json.choices[0].message.content) || '';
            if (onDelta) { onDelta(text); }
            return { text: text, analysis: null };
          });
        }
        var reader = resp.body.getReader();
        var decoder = new TextDecoder('utf-8');
        var buffer = '';
        var full = '';
        function pump() {
          return reader.read().then(function (r) {
            if (r.done) {
              clearTimeout(timer);
              return { text: full, analysis: null };
            }
            buffer += decoder.decode(r.value, { stream: true });
            var lines = buffer.split('\n');
            buffer = lines.pop();
            lines.forEach(function (line) {
              line = line.trim();
              if (!line || line.indexOf('data:') !== 0) { return; }
              var payload = line.slice(5).trim();
              if (payload === '[DONE]') { return; }
              try {
                var j = JSON.parse(payload);
                var delta = j.choices && j.choices[0] && (j.choices[0].delta || {});
                var piece = delta.content || '';
                if (piece) { full += piece; if (onDelta) { onDelta(piece); } }
              } catch (e) { }
            });
            return pump();
          });
        }
        return pump();
      }).catch(function (err) {
        clearTimeout(timer);
        if (err && err.message && /接口|模型|额度|鉴权/.test(err.message)) { throw err; }
        var msg = classifyAIError(0, '', err);
        var e2 = new Error(msg);
        throw e2;
      });
    });
  };

  STORE.AI_CONSOLE_URL = 'https://console.volcengine.com/ark/region:ark+cn-beijing/openManagement';

  /**
   * 接口体检：先验 Key 与网络（/models），再发一条极短对话验模型是否开通
   * @returns Promise<{ok, stage, code, model, account, ms, message, content}>
   */
  STORE.checkAI = function () {
    return STORE.getSettings().then(function (s) {
      var key = (s.ai && s.ai.apiKey || '').trim();
      var model = (s.ai && s.ai.model || 'doubao-seed-evolving').trim();
      var base = (s.ai && s.ai.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/+$/, '');
      var route = currentAiRoute(s);
      if (!key && route.mode === 'local') {
        return { ok: false, stage: 'key', code: 'NO_KEY', model: model, message: '还没有填 API Key，先粘贴再测试' };
      }
      if (route.mode === 'direct') {
        return {
          ok: false, stage: 'route', code: 'NO_PROXY', model: model,
          message: '当前不是本机打开，也没配云端 AI 代理：请在下面填「云端 AI 代理地址」，否则浏览器跨域会挡掉请求'
        };
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return {
          ok: false, stage: 'network', code: 'OFFLINE', model: model,
          message: '现在没有网络（离线），恢复联网后再试'
        };
      }
      var msgs = [{ role: 'user', content: '请只回复两个字：正常' }];
      var target = route.url;
      var payload = route.mode === 'local'
        ? { baseUrl: base, apiKey: key, model: model, messages: msgs, max_tokens: 16 }
        : { model: model, messages: msgs, max_tokens: 16, stream: false };
      var headers = { 'Content-Type': 'application/json' };
      if (route.mode === 'cloud') {
        var ch = cloudProxyHeaders(s);
        if (ch.apikey) { headers.apikey = ch.apikey; headers.Authorization = ch.Authorization; }
      }
      if (route.mode === 'direct') { headers.Authorization = 'Bearer ' + key; }
      var started = Date.now();
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, 90000);
      return fetch(target, { method: 'POST', headers: headers, body: JSON.stringify(payload), signal: ctrl.signal })
        .then(function (resp) {
          return resp.text().then(function (txt) {
            clearTimeout(timer);
            var ms = Date.now() - started;
            if (!resp.ok) {
              var parsed = {};
              try { parsed = JSON.parse(txt); } catch (e) { }
              var code = (parsed.error && parsed.error.code) || ('HTTP_' + resp.status);
              var account = '';
              var mm = ((parsed.error && parsed.error.message) || '').match(/account\s+(\d+)/i);
              if (mm) { account = mm[1]; }
              return {
                ok: false,
                stage: code === 'ModelNotOpen' ? 'model' : (resp.status === 401 || resp.status === 403 ? 'auth' : 'chat'),
                status: resp.status, code: code, account: account, model: model, ms: ms,
                message: classifyAIError(resp.status, txt, null, model)
              };
            }
            var content = '';
            try { content = JSON.parse(txt).choices[0].message.content || ''; } catch (e) { }
            return { ok: true, stage: 'ok', code: 'OK', model: model, ms: ms, content: content };
          });
        })
        .catch(function (e) {
          clearTimeout(timer);
          return {
            ok: false, stage: 'network', code: 'NETWORK', model: model,
            ms: Date.now() - started, message: classifyAIError(0, '', e, model)
          };
        });
    });
  };

  STORE.classifyAIError = classifyAIError;

  /* ---------------- 调试与验收数据 ---------------- */

  STORE.debugStats = function () { return DB.stats(); };

  STORE.seedDemo = function (kind) {
    var today = C.todayStr();
    if (kind === 'weather') {
      var cold = {
        id: 'w-cold', date: '2026-01-15', city: '测试城市-寒冷', fetchedAt: Date.now(),
        payload: { date: '2026-01-15', city: '测试城市-寒冷', temp: 5, feels: 2, humidity: 65, wind: 12, code: 3, tmax: 8, tmin: -1, precipProb: 70 }
      };
      var hot = {
        id: 'w-hot', date: '2026-07-20', city: '测试城市-炎热', fetchedAt: Date.now(),
        payload: { date: '2026-07-20', city: '测试城市-炎热', temp: 32, feels: 35, humidity: 72, wind: 6, code: 0, tmax: 35, tmin: 28, precipProb: 5 }
      };
      return DB.putMany('weather', [cold, hot]).then(function () { emit('weather'); return true; });
    }
    if (kind === 'cycle') {
      var list = [
        { id: 'cy-d3', startDate: C.addDays(today, -26), endDate: C.addDays(today, -22), flow: '中', symptoms: ['腰酸'], note: '验收数据：D-3 场景' },
        { id: 'cy-late', startDate: C.addDays(today, -31), endDate: C.addDays(today, -27), flow: '中', symptoms: [], note: '验收数据：逾期场景' }
      ];
      return DB.putMany('cycles', list).then(function () { emit('cycles'); return true; });
    }
    if (kind === 'ongoing') {
      return DB.putMany('cycles', [
        { id: 'cy-now', startDate: C.addDays(today, -1), endDate: '', flow: '中', symptoms: ['痛经'], note: '验收数据：进行中' }
      ]).then(function () { emit('cycles'); return true; });
    }
    if (kind === 'feed') {
      var many = [];
      for (var i = 0; i < 10; i++) {
        var d = C.addDays(today, -Math.floor(i / 3));
        many.push({
          id: 'm-demo-' + i, date: d, text: '验收数据第 ' + (i + 1) + ' 条瞬间', mood: '平静',
          tags: ['验收'], photos: [], createdAt: new Date().toISOString()
        });
      }
      return DB.putMany('moments', many).then(function () { emit('moments'); return true; });
    }
    if (kind === 'bulk') {
      var moments = [], others = [];
      for (var n = 0; n < 500; n++) {
        moments.push({
          id: 'bulk-m-' + n, date: C.addDays(today, -(n % 180)),
          text: '压测数据 ' + n, mood: '平静', tags: [], photos: [],
          createdAt: new Date(Date.now() - n * 60000).toISOString()
        });
      }
      for (var k = 0; k < 100; k++) {
        var day = C.addDays(today, -(k % 100));
        others.push({ id: 'bulk-w-' + k, date: day, kg: 60 + (k % 5) * 0.3, note: '' });
      }
      return DB.putMany('moments', moments).then(function () {
        return DB.putMany('weights', others);
      }).then(function () {
        emit('moments'); emit('weights');
        return true;
      });
    }
    return Promise.resolve(false);
  };

  global.STORE = STORE;
})(window);
