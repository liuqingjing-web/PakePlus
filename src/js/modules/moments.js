/* 美好瞬间：分类记录 + 时间线 / 月历 / 分类视图 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};
  var CATS = global.MOMENT_CATEGORIES || [];
  var MAX_PHOTOS = 6;

  var MOODS = [
    { key: '开心', color: '#e8a33d', icon: '😊' },
    { key: '平静', color: '#7f9c8b', icon: '🙂' },
    { key: '疲惫', color: '#8d857d', icon: '😪' },
    { key: '低落', color: '#5b8ff9', icon: '🥺' },
    { key: '心动', color: '#c96f6f', icon: '💗' },
    { key: '其他', color: '#a06fb5', icon: '✨' }
  ];

  function moodMeta(key) {
    for (var i = 0; i < MOODS.length; i++) { if (MOODS[i].key === key) { return MOODS[i]; } }
    return MOODS[5];
  }

  function catMeta(key) {
    if (global.momentCategory) { return global.momentCategory(key); }
    return { key: 'other', name: '其他惊喜', icon: '✨', color: '#9aa0a6' };
  }

  var state = { view: 'timeline', category: '', mood: '', keyword: '', calMonth: null, selectedDate: '' };

  function todayMonth() {
    var t = HDCore.todayStr().split('-');
    return { y: Number(t[0]), m: Number(t[1]) };
  }

  /* ---------------- 编辑抽屉 ---------------- */
  function openEditor(item, onSaved) {
    return STORE.getSettings().then(function () {
      var photos = (item && item.photos ? item.photos.slice() : []);
      var tags = (item && item.tags ? item.tags.slice() : []);
      var mood = (item && item.mood) || '平静';
      var category = (item && item.category) || 'leisure';

      var dateInput = UI.input({ type: 'date', value: (item && item.date) || HDCore.todayStr() });
      var textInput = UI.textarea({ placeholder: '今天发生了什么值得留下的？', value: (item && item.text) || '' });
      var tagInput = UI.input({ placeholder: '回车添加标签，最多 5 个', value: tags.join(' ') });

      /* 分类 */
      var catRow = U.el('div', { class: 'cat-pick' });
      CATS.forEach(function (c) {
        var b = U.el('button', {
          class: 'cat-pick-item' + (c.key === category ? ' active' : ''),
          dataset: { cat: c.key }
        }, [
          U.el('span', { class: 'cp-ico', text: c.icon }),
          U.el('span', { class: 'cp-name', text: c.name })
        ]);
        b.addEventListener('click', function () {
          category = c.key;
          U.qsa('.cat-pick-item', catRow).forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
        });
        catRow.appendChild(b);
      });

      /* 心情 */
      var moodRow = U.el('div', { class: 'pill-row' });
      MOODS.forEach(function (m) {
        var b = U.el('button', {
          class: 'pill' + (m.key === mood ? ' active' : ''),
          text: m.icon + ' ' + m.key
        });
        b.addEventListener('click', function () {
          mood = m.key;
          U.qsa('.pill', moodRow).forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
        });
        moodRow.appendChild(b);
      });

      /* 标签 */
      var tagBox = U.el('div', { class: 'pill-row', style: { marginTop: '8px' } });
      function renderTags() {
        tagBox.innerHTML = '';
        tags.forEach(function (t, i) {
          tagBox.appendChild(U.el('span', { class: 'badge' }, [
            '#' + t,
            U.el('button', {
              class: 'icon-btn', style: { fontSize: '13px', padding: '0 2px', marginLeft: '2px' },
              html: '&times;', onclick: function () { tags.splice(i, 1); renderTags(); }
            })
          ]));
        });
      }
      renderTags();

      tagInput.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') { return; }
        e.preventDefault();
        var v = tagInput.value.trim().replace(/^#/, '');
        if (!v) { return; }
        if (tags.length >= 5) { UI.toast('最多 5 个标签', 'warn'); return; }
        if (tags.indexOf(v) < 0) { tags.push(v); }
        tagInput.value = '';
        renderTags();
      });

      /* 照片：相册多选 + 拍照 */
      var photoBox = U.el('div', { class: 'photo-grid' });
      var galleryInput = U.el('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
      var cameraInput = U.el('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });

      function addFiles(files) {
        files = Array.prototype.slice.call(files || []);
        if (!files.length) { return; }
        var room = MAX_PHOTOS - photos.length;
        if (room <= 0) { UI.toast('最多 ' + MAX_PHOTOS + ' 张照片', 'warn'); return; }
        files = files.slice(0, room);
        Promise.all(files.map(function (f) { return U.compressImage(f, 1600, 0.8); }))
          .then(function (list) {
            list.forEach(function (d) { photos.push(d); });
            renderPhotos();
            UI.toast('已添加 ' + list.length + ' 张照片');
          })
          .catch(function (e) { UI.toast(e.message, 'err'); });
      }

      function renderPhotos() {
        photoBox.innerHTML = '';
        photos.forEach(function (p, i) {
          photoBox.appendChild(U.el('div', { class: 'photo-cell' }, [
            U.el('img', { src: p, alt: '照片' }),
            U.el('button', {
              class: 'photo-del', html: '&times;', title: '删除这张',
              onclick: function () { photos.splice(i, 1); renderPhotos(); }
            })
          ]));
        });
        if (photos.length < MAX_PHOTOS) {
          photoBox.appendChild(U.el('button', {
            class: 'photo-add', html: '<span>＋</span><span>相册</span>',
            onclick: function () { galleryInput.click(); }
          }));
          photoBox.appendChild(U.el('button', {
            class: 'photo-add photo-cam', html: '<span>📷</span><span>拍照</span>',
            onclick: function () { cameraInput.click(); }
          }));
        }
      }
      renderPhotos();

      galleryInput.addEventListener('change', function () {
        addFiles(galleryInput.files);
        galleryInput.value = '';
      });
      cameraInput.addEventListener('change', function () {
        addFiles(cameraInput.files);
        cameraInput.value = '';
      });

      var body = U.el('div', {}, [
        UI.field('日期', dateInput),
        U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '放进哪个分类' }), catRow]),
        UI.field('内容', textInput),
        U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '心情' }), moodRow]),
        U.el('div', { class: 'field' }, [U.el('span', { class: 'field-label', text: '标签' }), tagInput, tagBox]),
        U.el('div', { class: 'field' }, [
          U.el('span', { class: 'field-label', text: '照片（最多 ' + MAX_PHOTOS + ' 张，自动压缩）' }),
          photoBox, galleryInput, cameraInput
        ])
      ]);

      UI.drawer({
        title: item ? '编辑这条瞬间' : '记录一个瞬间',
        subtitle: '文字必填，其余可以留空',
        body: body,
        onOk: function () {
          var text = textInput.value.trim();
          if (!text) { throw new Error('写一句话再保存吧'); }
          if (text.length > 500) { throw new Error('内容最多 500 字'); }
          var extra = tagInput.value.trim().replace(/^#/, '');
          var finalTags = tags.slice();
          if (extra && finalTags.length < 5 && finalTags.indexOf(extra) < 0) { finalTags.push(extra); }

          return STORE.getWeather(true).catch(function () { return null; }).then(function (w) {
            var snapshot = w && w.data ? { temp: w.data.temp, code: w.data.code, text: HDCore.weatherText(w.data.code) } : null;
            return STORE.moments.save({
              id: item ? item.id : undefined,
              date: dateInput.value || HDCore.todayStr(),
              text: text,
              category: category,
              mood: mood,
              tags: finalTags,
              photos: photos,
              weatherSnapshot: snapshot,
              createdAt: item ? item.createdAt : new Date().toISOString()
            });
          }).then(function () {
            UI.toast(item ? '已更新' : '已记下');
            if (onSaved) { onSaved(); }
          });
        }
      });
    });
  }

  /* ---------------- 卡片 ---------------- */
  function momentCard(m, refresh) {
    var mm = moodMeta(m.mood);
    var cm = catMeta(m.category);
    var photos = m.photos || [];
    var gridCls = 'moment-photos' + (photos.length > 1 ? ' multi' : '') + (photos.length > 3 ? ' many' : '');
    return U.el('article', { class: 'moment' }, [
      photos.length ? U.el('div', { class: gridCls }, photos.map(function (p) {
        return U.el('img', { src: p, loading: 'lazy', alt: '瞬间照片' });
      })) : null,
      U.el('div', { class: 'moment-body' }, [
        U.el('div', { class: 'moment-head' }, [
          U.el('div', { class: 'moment-date' }, [
            HDCore.relativeDay(m.date) + (m.weatherSnapshot ? ' · ' + HDCore.round(m.weatherSnapshot.temp, 0) + '℃ ' + (m.weatherSnapshot.text || '') : '')
          ]),
          U.el('div', { class: 'moment-badges' }, [
            U.el('span', {
              class: 'badge cat-badge',
              style: { color: cm.color, background: cm.color + '1f' },
              text: cm.icon + ' ' + cm.name
            }),
            U.el('span', { class: 'badge', style: { color: mm.color, background: mm.color + '18' }, text: mm.icon + ' ' + (m.mood || '其他') })
          ])
        ]),
        U.el('div', { class: 'moment-text', text: m.text }),
        m.tags && m.tags.length ? U.el('div', { class: 'moment-tags' },
          m.tags.map(function (t) { return U.el('span', { class: 'badge', text: '#' + t }); })) : null,
        U.el('div', { class: 'moment-foot' }, [
          U.el('span', { class: 'small', text: m.date }),
          U.el('div', { style: { display: 'flex', gap: '4px' } }, [
            U.el('button', { class: 'btn btn-ghost btn-sm', text: '编辑', onclick: function () { openEditor(m, refresh); } }),
            U.el('button', {
              class: 'btn btn-ghost btn-sm', text: '删除',
              onclick: function () {
                UI.confirm({ title: '删除这条瞬间？', text: '删除后无法恢复。', danger: true, okText: '删除' }).then(function (ok) {
                  if (!ok) { return; }
                  STORE.moments.remove(m.id).then(function () { UI.toast('已删除'); refresh(); });
                });
              }
            })
          ])
        ])
      ])
    ]);
  }

  function groupByDate(items) {
    var groups = [];
    var map = {};
    items.forEach(function (m) {
      if (!map[m.date]) { map[m.date] = { date: m.date, items: [] }; groups.push(map[m.date]); }
      map[m.date].items.push(m);
    });
    return groups;
  }

  /* ---------------- 月历（可视化） ---------------- */
  function renderCalendar(container, items, refresh) {
    var mon = state.calMonth || todayMonth();
    var first = new Date(mon.y, mon.m - 1, 1);
    var startDow = first.getDay();
    var daysInMonth = new Date(mon.y, mon.m, 0).getDate();
    var today = HDCore.todayStr();

    var byDate = {};
    items.forEach(function (m) { (byDate[m.date] = byDate[m.date] || []).push(m); });

    var grid = U.el('div', { class: 'cal-grid' });
    ['日', '一', '二', '三', '四', '五', '六'].forEach(function (d) {
      grid.appendChild(U.el('div', { class: 'cal-dow', text: d }));
    });
    for (var i = 0; i < startDow; i++) { grid.appendChild(U.el('div', { class: 'cal-pad' })); }

    for (var d = 1; d <= daysInMonth; d++) {
      var ds = mon.y + '-' + HDCore.pad2(mon.m) + '-' + HDCore.pad2(d);
      var list = byDate[ds] || [];
      var cell = U.el('button', {
        class: 'cal-cell' + (ds === today ? ' today' : '') + (ds === state.selectedDate ? ' sel' : '') +
          (list.length ? ' has-moment' : '')
      }, [U.el('span', { class: 'cal-day', text: String(d) })]);
      cell.dataset.date = ds;
      cell.addEventListener('click', function () {
        var date = this.dataset.date;
        state.selectedDate = state.selectedDate === date ? '' : date;
        refresh();
      });
      if (list.length) {
        var mark = U.el('div', { class: 'cal-marks' });
        list.slice(0, 3).forEach(function (m) {
          var cm = catMeta(m.category);
          mark.appendChild(U.el('span', {
            class: 'cal-emoji', style: { background: cm.color + '26' }, text: cm.icon, title: cm.name
          }));
        });
        if (list.length > 3) { mark.appendChild(U.el('span', { class: 'cal-more', text: '+' + (list.length - 3) })); }
        cell.appendChild(mark);
      }
      grid.appendChild(cell);
    }

    var monthItems = items.filter(function (m) { return m.date.slice(0, 7) === mon.y + '-' + HDCore.pad2(mon.m); });
    var usedCats = {};
    monthItems.forEach(function (m) { usedCats[m.category || 'other'] = true; });
    var legend = U.el('div', { class: 'cal-legend' });
    CATS.forEach(function (c) {
      if (!usedCats[c.key]) { return; }
      legend.appendChild(U.el('span', { class: 'legend-item', style: { color: c.color } }, [c.icon + ' ' + c.name]));
    });

    container.appendChild(U.el('div', { class: 'cal cal-cute' }, [
      U.el('div', { class: 'cal-head' }, [
        U.el('button', {
          class: 'icon-btn', html: '‹', title: '上个月', onclick: function () {
            var m = mon.m - 1, y = mon.y;
            if (m < 1) { m = 12; y--; }
            state.calMonth = { y: y, m: m }; refresh();
          }
        }),
        U.el('strong', { text: mon.y + ' 年 ' + mon.m + ' 月 · ' + monthItems.length + ' 条' }),
        U.el('button', {
          class: 'icon-btn', html: '›', title: '下个月', onclick: function () {
            var m = mon.m + 1, y = mon.y;
            if (m > 12) { m = 1; y++; }
            state.calMonth = { y: y, m: m }; refresh();
          }
        })
      ]),
      grid,
      legend.childElementCount ? legend : null
    ]));

    if (state.selectedDate) {
      var dayList = byDate[state.selectedDate] || [];
      var box = U.el('div', { style: { marginTop: '16px' } });
      box.appendChild(U.el('div', { class: 'section-title' }, [
        U.el('h2', { text: HDCore.relativeDay(state.selectedDate) + ' 的记录（' + dayList.length + '）' })
      ]));
      if (!dayList.length) {
        box.appendChild(UI.empty({ icon: '🌷', title: '这一天还没有记录', desc: '点右上角「记一条」补上', actionText: '记一条', onAction: function () { openEditor(null, refresh); } }));
      } else {
        var grid2 = U.el('div', { class: 'moment-grid' });
        dayList.forEach(function (m) { grid2.appendChild(momentCard(m, refresh)); });
        box.appendChild(grid2);
      }
      container.appendChild(box);
    }
  }

  /* ---------------- 分类视图 ---------------- */
  function renderCategories(container, items, refresh) {
    var counts = {}, latest = {};
    items.forEach(function (m) {
      var k = m.category || 'other';
      counts[k] = (counts[k] || 0) + 1;
      if (!latest[k] || (m.date || '') > latest[k].date) { latest[k] = m; }
    });
    var grid = U.el('div', { class: 'cat-grid' });
    CATS.forEach(function (c) {
      var n = counts[c.key] || 0;
      var top = latest[c.key];
      var card = U.el('div', {
        class: 'cat-card' + (n ? '' : ' empty-cat'),
        style: { '--cat-color': c.color },
        onclick: function () {
          state.category = c.key;
          state.view = 'timeline';
          refresh();
        }
      }, [
        U.el('div', { class: 'cat-card-ico', text: c.icon }),
        U.el('div', { class: 'cat-card-name', text: c.name }),
        U.el('div', { class: 'cat-card-count', text: n ? n + ' 条' : '还没记录' }),
        U.el('div', { class: 'cat-card-desc', text: top ? top.text.slice(0, 26) : c.desc })
      ]);
      grid.appendChild(card);
    });
    container.appendChild(grid);
  }

  M.moments = {
    title: '美好瞬间',
    icon: '🌸',
    render: function (el, params) {
      // 每次进入模块都回到干净的时间线，不把上次的筛选带过来
      state.view = 'timeline';
      state.category = '';
      state.mood = '';
      state.keyword = '';
      state.selectedDate = '';
      state.calMonth = null;

      var listBox = U.el('div', {});
      var statLine = U.el('span', { class: 'muted' });
      var allCache = [];

      function refresh() {
        return STORE.moments.all().then(function (all) {
          all.sort(function (a, b) {
            if (a.date === b.date) { return (b.createdAt || '') > (a.createdAt || '') ? 1 : -1; }
            return a.date < b.date ? 1 : -1;
          });
          allCache = all;
          var items = all.filter(function (m) {
            if (state.category && (m.category || 'other') !== state.category) { return false; }
            if (state.mood && m.mood !== state.mood) { return false; }
            if (state.keyword && (m.text || '').indexOf(state.keyword) < 0) { return false; }
            return true;
          });
          statLine.textContent = '共 ' + all.length + ' 条' + (items.length !== all.length ? '，筛选出 ' + items.length + ' 条' : '');
          renderCatFilter(all);
          listBox.innerHTML = '';

          if (!all.length) {
            listBox.appendChild(UI.empty({
              icon: '🌷', title: '还没有记录',
              desc: '一顿好吃的、一次晚霞、一句想记住的话，都可以放进来',
              actionText: '记下第一个瞬间',
              onAction: function () { openEditor(null, refresh); }
            }));
            return;
          }
          if (!items.length) {
            listBox.appendChild(UI.empty({ icon: '🔎', title: '没有符合条件的结果', desc: '换个关键词或清掉筛选试试' }));
            return;
          }
          if (state.view === 'category') { renderCategories(listBox, all, refresh); return; }
          if (state.view === 'calendar') { renderCalendar(listBox, items, refresh); return; }
          groupByDate(items).forEach(function (g) {
            listBox.appendChild(U.el('div', { class: 'section-title' }, [
              U.el('h2', { text: HDCore.relativeDay(g.date) + '（' + g.date.slice(5) + '）' }),
              U.el('span', { class: 'small', text: g.items.length + ' 条' })
            ]));
            var grid = U.el('div', { class: 'moment-grid' });
            g.items.forEach(function (m) { grid.appendChild(momentCard(m, refresh)); });
            listBox.appendChild(grid);
          });
        });
      }

      function renderCatFilter(all) {
        catRow.innerHTML = '';
        var counts = {};
        all.forEach(function (m) { var k = m.category || 'other'; counts[k] = (counts[k] || 0) + 1; });
        catRow.appendChild(UI.pill('全部 ' + all.length, state.category === '', function () {
          state.category = ''; refresh();
        }));
        CATS.forEach(function (c) {
          catRow.appendChild(UI.pill(c.icon + ' ' + c.name + ' ' + (counts[c.key] || 0), state.category === c.key, function () {
            state.category = state.category === c.key ? '' : c.key;
            refresh();
          }));
        });
      }

      // 顶部工具条
      var searchInput = UI.input({ placeholder: '搜索内容关键词', style: { width: '200px' } });
      searchInput.addEventListener('input', U.debounce(function () { state.keyword = searchInput.value.trim(); refresh(); }, 250));

      var viewRow = U.el('div', { class: 'pill-row' });
      var views = [
        { key: 'timeline', label: '🕒 时间线' },
        { key: 'calendar', label: '🗓 月历' },
        { key: 'category', label: '🗂 分类' }
      ];
      views.forEach(function (v) {
        var b = UI.pill(v.label, state.view === v.key, function () {
          state.view = v.key;
          U.qsa('.pill', viewRow).forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          refresh();
        });
        b.dataset.view = v.key;
        viewRow.appendChild(b);
      });

      var catRow = U.el('div', { class: 'pill-row', style: { marginTop: '10px' } });

      var head = U.el('div', { class: 'card moments-toolbar' }, [
        U.el('div', { class: 'card-body' }, [
          U.el('div', { style: { display: 'flex', gap: '10px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' } }, [
            viewRow,
            U.el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } }, [
              searchInput,
              U.el('button', { class: 'btn btn-primary', text: '＋ 记一条', onclick: function () { openEditor(null, refresh); } })
            ])
          ]),
          catRow,
          U.el('div', { style: { marginTop: '10px' } }, [statLine])
        ])
      ]);

      el.appendChild(head);
      el.appendChild(listBox);

      return refresh().then(function () {
        if (params && params.date) {
          state.selectedDate = params.date;
          state.view = 'calendar';
          U.qsa('.pill', viewRow).forEach(function (x) {
            x.classList.toggle('active', x.dataset.view === 'calendar');
          });
          return refresh();
        }
      });
    }
  };

  M.moments.openEditor = openEditor;
  M.moments.CATEGORIES = CATS;
})(window);
