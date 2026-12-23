/* IndexedDB 数据层：建库、迁移、通用增删改查 */
(function (global) {
  'use strict';

  // 允许测试页通过 window.HD_DB_NAME 使用独立的库，避免自检清掉用户数据
  var DB_NAME = (global && global.HD_DB_NAME) || 'herday';
  var DB_VERSION = 3;

  var SCHEMA = {
    moments: { keyPath: 'id', indexes: [['date', 'date']] },
    outfits: { keyPath: 'id', indexes: [['date', 'date']] },
    weather: { keyPath: 'id', indexes: [['date', 'date']] },
    shifts: { keyPath: 'id', indexes: [['date', 'date']] },   // 旧打卡数据，保留以兼容旧备份，界面不再使用
    fishing: { keyPath: 'id', indexes: [['date', 'date']] },  // 摸鱼记录
    meals: { keyPath: 'id', indexes: [['date', 'date']] },
    weights: { keyPath: 'id', indexes: [['date', 'date']] },
    cycles: { keyPath: 'id', indexes: [['startDate', 'startDate']] },
    workouts: { keyPath: 'id', indexes: [['date', 'date']] },
    chatSessions: { keyPath: 'id', indexes: [] },
    messages: { keyPath: 'id', indexes: [['sessionId', 'sessionId'], ['createdAt', 'createdAt']] },
    settings: { keyPath: 'id', indexes: [] },
    meta: { keyPath: 'id', indexes: [] },
    // 云同步待办：记录本地哪些改动还没上传（不上云、不进备份）
    outbox: { keyPath: 'id', indexes: [['at', 'at']] }
  };

  var INTERNAL_TABLES = ['outbox'];

  var dbPromise = null;
  var DB = {
    SCHEMA: SCHEMA,
    NAME: DB_NAME,
    VERSION: DB_VERSION,
    INTERNAL: INTERNAL_TABLES,
    tables: Object.keys(SCHEMA).filter(function (t) { return INTERNAL_TABLES.indexOf(t) < 0; }),
    allTables: Object.keys(SCHEMA)
  };

  function openDB() {
    if (dbPromise) { return dbPromise; }
    dbPromise = new Promise(function (resolve, reject) {
      if (!global.indexedDB) { reject(new Error('当前浏览器不支持本地数据库（IndexedDB）')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { reject(e); return; }

      req.onupgradeneeded = function (ev) {
        var db = req.result;
        Object.keys(SCHEMA).forEach(function (name) {
          var def = SCHEMA[name];
          var store;
          if (!db.objectStoreNames.contains(name)) {
            store = db.createObjectStore(name, { keyPath: def.keyPath });
          } else {
            store = ev.target.transaction.objectStore(name);
          }
          (def.indexes || []).forEach(function (pair) {
            if (!store.indexNames.contains(pair[0])) {
              store.createIndex(pair[0], pair[1], { unique: false });
            }
          });
        });
      };
      req.onsuccess = function () {
        var db = req.result;
        db.onversionchange = function () { db.close(); };
        resolve(db);
      };
      req.onerror = function () { reject(req.error || new Error('本地数据库打开失败')); };
      req.onblocked = function () { reject(new Error('数据库被其他标签页占用，请关闭其他窗口后刷新')); };
    });
    return dbPromise;
  }

  function run(storeName, mode, fn) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx, store;
        try {
          tx = db.transaction(storeName, mode);
          store = tx.objectStore(storeName);
        } catch (e) { reject(e); return; }
        var result;
        try { result = fn(store, tx); }
        catch (e) { reject(e); return; }
        tx.oncomplete = function () {
          if (result && typeof result === 'object' && '__val' in result) { resolve(result.__val); }
          else { resolve(result); }
        };
        tx.onerror = function () { reject(tx.error || new Error('数据库写入失败')); };
        tx.onabort = function () { reject(tx.error || new Error('数据库操作被中断')); };
      });
    });
  }

  function reqVal(req) {
    var box = { __val: undefined };
    req.onsuccess = function () { box.__val = req.result; };
    return box;
  }

  DB.open = openDB;

  /* 关闭当前连接（下次调用会自动重开），用于验证数据已落盘 */
  DB.close = function () {
    if (!dbPromise) { return Promise.resolve(); }
    var p = dbPromise;
    dbPromise = null;
    return p.then(function (db) { try { db.close(); } catch (e) { } }, function () { });
  };

  DB.put = function (store, record) {
    // 返回写入后的记录本身，调用方才能拿到生成的 id
    return run(store, 'readwrite', function (s) { s.put(record); return record; });
  };

  DB.putMany = function (store, list) {
    return run(store, 'readwrite', function (s) {
      (list || []).forEach(function (r) { s.put(r); });
      return true;
    });
  };

  DB.get = function (store, id) {
    return run(store, 'readonly', function (s) {
      var box = { __val: undefined };
      var r = s.get(id);
      r.onsuccess = function () { box.__val = r.result; };
      return box;
    });
  };

  DB.all = function (store) {
    return run(store, 'readonly', function (s) {
      var box = { __val: [] };
      var r = s.getAll();
      r.onsuccess = function () { box.__val = r.result || []; };
      return box;
    });
  };

  DB.del = function (store, id) {
    return run(store, 'readwrite', function (s) { s.delete(id); return true; });
  };

  DB.count = function (store) {
    return run(store, 'readonly', function (s) {
      var box = { __val: 0 };
      var r = s.count();
      r.onsuccess = function () { box.__val = r.result; };
      return box;
    });
  };

  DB.clear = function (store) {
    return run(store, 'readwrite', function (s) { s.clear(); return true; });
  };

  DB.clearAll = function () {
    return Promise.all(DB.allTables.map(function (t) { return DB.clear(t); }));
  };

  // 覆盖式恢复：单一事务内清空并写入，任一失败整体回滚
  DB.replaceAll = function (data) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try { tx = db.transaction(DB.allTables, 'readwrite'); }
        catch (e) { reject(e); return; }
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { reject(tx.error || new Error('恢复写入失败')); };
        tx.onabort = function () { reject(tx.error || new Error('恢复被中断，原数据未受影响')); };
        try {
          DB.allTables.forEach(function (t) {
            var store = tx.objectStore(t);
            store.clear();
            if (DB.tables.indexOf(t) < 0) { return; }  // 内部表（云同步待办）只清空
            (data[t] || []).forEach(function (rec) {
              if (rec && rec.id) { store.put(rec); }
            });
          });
        } catch (e) {
          try { tx.abort(); } catch (x) { }
          reject(e);
        }
      });
    });
  };

  // 按索引查（索引不存在时退化为全表过滤）
  DB.byIndex = function (store, indexName, value) {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(store, 'readonly');
        var s = tx.objectStore(store);
        if (!s.indexNames.contains(indexName)) {
          var all = s.getAll();
          all.onsuccess = function () {
            resolve((all.result || []).filter(function (x) { return x[indexName] === value; }));
          };
          return;
        }
        var idx = s.index(indexName);
        var r = idx.getAll(value);
        r.onsuccess = function () { resolve(r.result || []); };
        r.onerror = function () { resolve([]); };
      });
    });
  };

  // 统计每张表条数
  DB.stats = function () {
    return Promise.all(DB.tables.map(function (t) {
      return DB.count(t).then(function (n) { return { table: t, count: n }; }).catch(function () { return { table: t, count: -1 }; });
    }));
  };

  global.DB = DB;
})(window);
