/* 哈希路由：页面切换、导航高亮、标题联动 */
(function (global) {
  'use strict';

  var Router = {
    modules: {},
    current: null,
    order: ['home', 'moments', 'weather', 'fishing', 'meals', 'weight', 'cycle', 'workout', 'ask', 'cloudview']
  };

  // 每个模块的“封面小卡”：一句可爱的话 + 配色
  var HEROES = {
    moments: { icon: '🌸', tone: 'pink', tag: '今天也有值得收藏的小瞬间', sub: '照片、心情、一句话，都可以放进来' },
    weather: { icon: '🌈', tone: 'sky', tag: '穿得刚刚好，心情也会变好', sub: '按今天的温度，给你几套搭配' },
    fishing: { icon: '🐟', tone: 'mint', tag: '上班很累，摸鱼很快乐', sub: '把今天的小确幸记下来，不用打卡' },
    meals: { icon: '🍰', tone: 'peach', tag: '好好吃饭，是最小单位的幸福', sub: '点一点就有热量，不用算到头疼' },
    weight: { icon: '⚖️', tone: 'lilac', tag: '慢慢来，身体会记得你的努力', sub: '体重、身高、今天吃什么，都在这' },
    cycle: { icon: '🌙', tone: 'rose', tag: '照顾好自己的每一个周期', sub: '记录一次，就能开始预估' },
    workout: { icon: '🏃', tone: 'lemon', tag: '动一动，快乐和消耗都会来', sub: '选类型和时长，热量自动算' },
    ask: { icon: '💬', tone: 'blue', tag: '想聊什么都可以，我陪你一起想', sub: '可以打字、拍照，也可以直接说给我听' },
    cloudview: { icon: '🗂️', tone: 'mint', tag: '云端那份，也能看得明明白白', sub: '只读表格 + 一键导出 CSV，对账用' },
    settings: { icon: '⚙️', tone: 'gray', tag: '把这里调成你喜欢的样子', sub: '城市、身高、接口，都在这一页' }
  };

  function buildHero(key) {
    var info = HEROES[key];
    if (!info) { return null; }
    return U.el('section', { class: 'module-hero', dataset: { module: key, tone: info.tone } }, [
      U.el('div', { class: 'mh-blob' }, [
        U.el('span', { class: 'mh-emoji', text: info.icon }),
        U.el('span', { class: 'mh-spark s1', text: '✦' }),
        U.el('span', { class: 'mh-spark s2', text: '✧' })
      ]),
      U.el('div', { class: 'mh-text' }, [
        U.el('h2', { class: 'mh-tag', text: info.tag }),
        U.el('p', { class: 'mh-sub', text: info.sub })
      ]),
      U.el('div', { class: 'mh-deco' }, [
        U.el('span', { class: 'mh-heart h1', text: '♡' }),
        U.el('span', { class: 'mh-heart h2', text: '♡' }),
        U.el('span', { class: 'mh-dot' })
      ])
    ]);
  }

  Router.register = function (name, mod) { Router.modules[name] = mod; };

  Router.parse = function () {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('?');
    var name = parts[0] || 'home';
    var params = {};
    if (parts[1]) {
      parts[1].split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p[0]) { params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || ''); }
      });
    }
    return { name: name, params: params };
  };

  Router.go = function (name, params) {
    var q = '';
    if (params) {
      q = '?' + Object.keys(params).map(function (k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
      }).join('&');
    }
    location.hash = '#/' + name + q;
  };

  Router.highlight = function (name) {
    U.qsa('.nav-item').forEach(function (b) {
      b.classList.toggle('active', b.dataset.route === name);
    });
  };

  Router.renderNav = function () {
    var nav = document.getElementById('nav');
    nav.innerHTML = '';
    Router.order.forEach(function (key) {
      var mod = Router.modules[key];
      if (!mod) { return; }
      nav.appendChild(U.el('button', {
        class: 'nav-item',
        dataset: { route: key },
        onclick: function () { Router.go(key); }
      }, [
        U.el('span', { class: 'nav-ico', text: mod.icon || '·' }),
        U.el('span', { text: mod.title })
      ]));
    });
    // 侧栏底部的固定入口（设置）也要能点
    U.qsa('.sidebar-foot [data-route]').forEach(function (b) {
      b.onclick = function () { Router.go(b.dataset.route); };
    });
  };

  var renderToken = 0;

  Router.render = function (force) {
    var r = Router.parse();
    var mod = Router.modules[r.name] || Router.modules.home;
    var key = Router.modules[r.name] ? r.name : 'home';
    Router.current = { name: key, params: r.params };
    Router.highlight(key);
    var titleEl = document.getElementById('pageTitle');
    titleEl.textContent = mod.title;
    var left = titleEl.parentNode;
    var iconEl = document.getElementById('pageIcon');
    if (!iconEl) {
      iconEl = U.el('span', { id: 'pageIcon', class: 'topbar-ico' });
      left.insertBefore(iconEl, left.firstChild);
    }
    iconEl.textContent = mod.icon || '♡';
    document.title = mod.title + ' · 智慧飞哥';
    var view = document.getElementById('view');
    view.dataset.module = key;
    var token = ++renderToken;
    view.innerHTML = '';
    view.scrollTop = 0;
    var hero = buildHero(key);
    view.classList.toggle('has-hero', !!hero);
    if (hero) { view.appendChild(hero); }
    var content = U.el('div', { class: 'module-content' });
    view.appendChild(content);
    try {
      var ret = mod.render(content, r.params);
      if (ret && ret.catch) {
        ret.catch(function (e) {
          if (token !== renderToken) { return; }
          content.innerHTML = '';
          content.appendChild(errorBox(e));
        });
      }
    } catch (e) {
      content.appendChild(errorBox(e));
    }
  };

  function errorBox(e) {
    console.error(e);
    return U.el('div', { class: 'card' }, [
      U.el('div', { class: 'card-body' }, [
        U.el('h3', { class: 'card-title', text: '这个页面出错了' }),
        U.el('p', { class: 'muted', text: (e && e.message) || String(e) }),
        U.el('button', {
          class: 'btn btn-primary', text: '重试',
          onclick: function () { Router.render(true); }
        })
      ])
    ]);
  }

  Router.start = function () {
    Router.renderNav();
    window.addEventListener('hashchange', function () { Router.render(); });
    Router.render();
  };

  global.Router = Router;
})(window);
