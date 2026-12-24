/* 设置页 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  function row(label, desc, right) {
    return U.el('div', { class: 'setting-row' }, [
      U.el('div', {}, [
        U.el('div', { class: 'setting-label', text: label }),
        desc ? U.el('div', { class: 'setting-desc', text: desc }) : null
      ]),
      U.el('div', { class: 'setting-value' }, [right])
    ]);
  }

  M.settings = {
    title: '设置',
    icon: '⚙️',
    render: function (el) {
      return STORE.getSettings().then(function (s) {
        var wrap = U.el('div', {});

        /* ---- 基本 ---- */
        var cityInput = UI.input({ value: s.city, placeholder: '输入城市名，如 贵阳市' });
        var cityBtn = U.el('button', { class: 'btn btn-sm', text: '搜索' });
        var cityResult = U.el('div', { class: 'muted', style: { marginTop: '8px' } });
        var basic = UI.card('基本信息');
        basic.body.appendChild(U.el('div', { class: 'field' }, [
          U.el('span', { class: 'field-label', text: '常用城市（用于天气）' }),
          U.el('div', { class: 'field-row' }, [cityInput, cityBtn])
        ]));
        basic.body.appendChild(cityResult);

        var heightInput = UI.input({ type: 'number', min: 100, max: 220, step: 0.5, value: s.height || '', placeholder: '如 165' });
        var targetInput = UI.input({ type: 'number', min: 30, max: 150, step: 0.1, value: s.targetWeight || '', placeholder: '如 55' });
        var goalInput = UI.input({ type: 'number', min: 30, max: 1000, step: 10, value: s.weeklyGoal || 150 });
        basic.body.appendChild(U.el('div', { class: 'field-row' }, [
          UI.field('身高（cm）', heightInput),
          UI.field('目标体重（kg）', targetInput)
        ]));
        basic.body.appendChild(UI.field('每周运动目标（分钟）', goalInput, '建议 150 分钟以上'));
        var saveBasic = U.el('button', { class: 'btn btn-primary', text: '保存基本信息' });
        basic.body.appendChild(saveBasic);

        saveBasic.addEventListener('click', function () {
          STORE.saveSettings({
            height: heightInput.value ? Number(heightInput.value) : null,
            targetWeight: targetInput.value ? Number(targetInput.value) : null,
            weeklyGoal: Number(goalInput.value) || 150
          }).then(function () {
            UI.toast('已保存');
          }).catch(function (e) { UI.toast(e.message, 'err'); });
        });

        cityBtn.addEventListener('click', function () {
          var kw = cityInput.value.trim();
          if (!kw) { UI.toast('请输入城市名', 'warn'); return; }
          cityResult.textContent = '搜索中…';
          STORE.searchCity(kw).then(function (list) {
            cityResult.innerHTML = '';
            if (!list.length) { cityResult.textContent = '没找到这个城市，换个写法试试'; return; }
            var rowBox = U.el('div', { class: 'pill-row' });
            list.forEach(function (c) {
              rowBox.appendChild(UI.pill(c.name + (c.admin ? ' · ' + c.admin : ''), c.name === s.city, function () {
                STORE.saveSettings({ city: c.name, lat: c.lat, lon: c.lon }).then(function () {
                  UI.toast('城市已改为 ' + c.name);
                  Router.render();
                });
              }));
            });
            cityResult.appendChild(U.el('div', { class: 'small', text: '点击选择：' }));
            cityResult.appendChild(rowBox);
          }).catch(function (e) {
            cityResult.textContent = '搜索失败：' + e.message;
          });
        });

        /* ---- 周期 ---- */
        var cycleCard = UI.card('经期参数');
        var cycleLen = UI.input({ type: 'number', min: 15, max: 60, value: s.cycleLength || 28 });
        var periodLen = UI.input({ type: 'number', min: 2, max: 14, value: s.periodLength || 5 });
        cycleCard.body.appendChild(U.el('div', { class: 'field-row' }, [
          UI.field('平均周期（天）', cycleLen),
          UI.field('平均经期（天）', periodLen)
        ]));
        cycleCard.body.appendChild(U.el('p', { class: 'muted', text: '当历史记录达到 2 次以上时，首页会优先用最近 3 次的平均值来预估；这里填的是没有足够记录时的默认值。' }));
        var saveCycle = U.el('button', { class: 'btn btn-primary', text: '保存周期参数' });
        cycleCard.body.appendChild(saveCycle);
        saveCycle.addEventListener('click', function () {
          STORE.saveSettings({
            cycleLength: Number(cycleLen.value) || 28,
            periodLength: Number(periodLen.value) || 5
          }).then(function () { UI.toast('已保存'); });
        });

        /* ---- AI ---- */
        var aiCard = UI.card('AI 接口（用于「你问我答」）');
        var keyInput = UI.input({ type: 'password', value: s.ai.apiKey, placeholder: '粘贴 API Key' });
        var modelInput = UI.input({ value: s.ai.model, placeholder: '如 doubao-seed-evolving' });
        var urlInput = UI.input({ value: s.ai.baseUrl, placeholder: 'https://ark.cn-beijing.volces.com/api/v3' });
        var proxyInput = UI.input({ value: s.ai.proxyUrl || '', placeholder: 'https://<项目>.supabase.co/functions/v1/ark-chat' });
        aiCard.body.appendChild(UI.field('API Key', keyInput, '只保存在这台电脑；手机版不放 Key，由云端代理保管'));
        aiCard.body.appendChild(UI.field('模型 ID', modelInput, '必须与控制台里开通的模型一致，注意大小写（通常全小写）'));
        aiCard.body.appendChild(UI.field('接口地址', urlInput));
        aiCard.body.appendChild(UI.field('云端 AI 代理地址', proxyInput, '手机 APP 必填：部署 supabase/functions/ark-chat 后把地址填这里；电脑本地打开时可留空'));
        var aiRow = U.el('div', { class: 'field-row' });
        var saveAI = U.el('button', { class: 'btn btn-primary', text: '保存接口配置' });
        var testAI = U.el('button', { class: 'btn btn-ghost', text: '测试连接' });
        aiRow.appendChild(saveAI); aiRow.appendChild(testAI);
        aiCard.body.appendChild(aiRow);
        aiCard.body.appendChild(U.el('p', { class: 'ai-help' }, [
          U.el('span', { text: '第一次用要先在火山方舟控制台的「开通管理」里开通模型，' }),
          U.el('a', {
            href: STORE.AI_CONSOLE_URL, target: '_blank', rel: 'noopener',
            text: '打开方舟控制台'
          }),
          U.el('span', { text: '。' })
        ]));
        var aiResult = U.el('div', { class: 'ai-result' });
        aiCard.body.appendChild(aiResult);

        function diagText(r) {
          return [
            '智慧飞哥 · AI 接口诊断',
            '时间：' + new Date().toLocaleString(),
            '接口地址：' + (urlInput.value.trim() || '(默认)'),
            '模型：' + (r.model || modelInput.value.trim()),
            '结果：' + (r.ok ? '连接成功' : '连接失败'),
            '阶段：' + (r.stage || ''),
            '错误码：' + (r.code || ''),
            r.account ? '账号：' + r.account : '',
            r.ms ? '耗时：' + r.ms + 'ms' : '',
            r.message ? '说明：' + r.message : '',
            '模型在目录中：' + (r.modelInCatalog ? '是' : '否')
          ].filter(Boolean).join('\n');
        }

        function renderDiag(r) {
          aiResult.innerHTML = '';
          var box = U.el('div', { class: 'ai-diag ' + (r.ok ? 'ok' : 'bad') });
          box.appendChild(U.el('div', { class: 'ai-diag-head' }, [
            U.el('span', { class: 'ai-diag-ico', text: r.ok ? '✅' : '⚠️' }),
            U.el('strong', {
              text: r.ok ? '接口连通正常' : (r.stage === 'model' ? '接口能连上，但账号还没开通这个模型' : '接口没连上')
            })
          ]));
          var rows = [
            ['模型', (r.model || '' ) + (r.modelInCatalog === false ? '（目录里没有这个 ID）' : '')],
            ['Key', keyInput.value.trim() ? (keyInput.value.trim().slice(0, 6) + '…' + keyInput.value.trim().slice(-4)) : '未填写'],
            ['耗时', r.ms ? r.ms + ' ms' : '—'],
            ['错误码', r.code || '—']
          ];
          if (r.account) { rows.splice(2, 0, ['账号', r.account]); }
          box.appendChild(U.el('div', { class: 'ai-diag-grid' }, rows.map(function (kv) {
            return U.el('div', { class: 'ai-diag-row' }, [
              U.el('span', { text: kv[0] }),
              U.el('b', { text: kv[1] })
            ]);
          })));
          if (r.ok) {
            box.appendChild(U.el('p', { class: 'ai-diag-msg', text: '模型返回：' + (r.content || '').slice(0, 60) }));
          } else {
            box.appendChild(U.el('p', { class: 'ai-diag-msg', text: r.message || '未知错误' }));
            if (r.stage === 'model') {
              box.appendChild(U.el('ol', { class: 'ai-diag-steps' }, [
                U.el('li', { text: '点下面的「打开方舟控制台」，进入「开通管理」。' }),
                U.el('li', { text: '找到「' + r.model + '」，点开通（开通后才能调用）。' }),
                U.el('li', { text: '如果已经建了推理接入点，把模型 ID 换成 ep- 开头的那串也行。' }),
                U.el('li', { text: '回到这里再点一次「测试连接」。' })
              ]));
            }
          }
          var acts = U.el('div', { class: 'ai-diag-acts' }, [
            U.el('button', {
              class: 'btn btn-ghost btn-sm', text: '打开方舟控制台',
              onclick: function () { window.open(STORE.AI_CONSOLE_URL, '_blank', 'noopener'); }
            }),
            U.el('button', {
              class: 'btn btn-ghost btn-sm', text: '复制诊断信息',
              onclick: function () {
                var txt = diagText(r);
                if (navigator.clipboard && navigator.clipboard.writeText) {
                  navigator.clipboard.writeText(txt).then(function () { UI.toast('已复制'); }, function () { UI.toast('复制失败，请手动选中文字', 'warn'); });
                } else {
                  UI.toast('浏览器不支持自动复制', 'warn');
                }
              }
            })
          ]);
          box.appendChild(acts);
          aiResult.appendChild(box);
        }

        saveAI.addEventListener('click', function () {
          STORE.saveSettings({
            ai: { apiKey: keyInput.value.trim(), model: modelInput.value.trim(), baseUrl: urlInput.value.trim(), proxyUrl: proxyInput.value.trim() }
          }).then(function () { UI.toast('接口配置已保存'); });
        });

        testAI.addEventListener('click', function () {
          testAI.disabled = true;
          aiResult.innerHTML = '';
          aiResult.appendChild(U.el('div', { class: 'ai-diag-loading', text: '正在体检接口：先验 Key，再试着说一句话…' }));
          STORE.saveSettings({
            ai: { apiKey: keyInput.value.trim(), model: modelInput.value.trim(), baseUrl: urlInput.value.trim(), proxyUrl: proxyInput.value.trim() }
          }).then(function () {
            return STORE.checkAI();
          }).then(function (r) {
            renderDiag(r);
          }).catch(function (e) {
            aiResult.innerHTML = '';
            aiResult.appendChild(U.el('div', { class: 'ai-diag bad' }, [
              U.el('p', { class: 'ai-diag-msg', text: '体检没跑完：' + e.message })
            ]));
          }).then(function () { testAI.disabled = false; });
        });

        /* ---- 云同步 ---- */
        var cloudCard = UI.card('云同步（Supabase）');
        var cloud = s.cloud || {};
        var cloudUrl = UI.input({ value: cloud.url || '', placeholder: 'https://xxxx.supabase.co' });
        var cloudKey = UI.input({ value: cloud.anonKey || '', placeholder: 'anon public key' });
        var cloudStatus = U.el('div', { class: 'cloud-status' });
        var cloudStats = U.el('div', { class: 'cloud-stats' });
        var cloudMsg = U.el('div', { class: 'cloud-msg hidden' });

        cloudCard.body.appendChild(U.el('p', { class: 'muted', style: { marginBottom: '12px' }, text: '本机数据永远是主库，云端只做备份和多端同步。没网时照常记录，联网后自动补传。' }));
        cloudCard.body.appendChild(UI.field('Project URL', cloudUrl, 'Supabase → Project Settings → API → Project URL，形如 https://xxxx.supabase.co'));
        cloudCard.body.appendChild(UI.field('anon public key', cloudKey, '同页面的 anon public key；它是公开密钥，真正的隔离靠 RLS 策略'));

        var cloudSave = U.el('button', { class: 'btn btn-primary btn-sm', text: '保存并连接' });
        var cloudTest = U.el('button', { class: 'btn btn-sm', text: '测试连接' });
        var cloudSync = U.el('button', { class: 'btn btn-sm', text: '立即同步' });
        var cloudFull = U.el('button', { class: 'btn btn-ghost btn-sm', text: '全量上传' });
        var cloudSql = U.el('button', { class: 'btn-link', style: { marginLeft: 'auto' }, text: '复制建表 SQL' });
        cloudCard.body.appendChild(U.el('div', { class: 'field-row', style: { marginTop: '12px', flexWrap: 'wrap' } },
          [cloudSave, cloudTest, cloudSync, cloudFull]));
        cloudCard.body.appendChild(U.el('div', { class: 'cloud-foot' }, [
          U.el('span', { class: 'small', text: '第一次接入：先复制 SQL 到 Supabase 跑一次，再回来点「保存并连接」。' }),
          cloudSql
        ]));
        cloudCard.body.appendChild(cloudStatus);
        cloudCard.body.appendChild(cloudStats);
        cloudCard.body.appendChild(cloudMsg);

        /* ---- 跨设备同账号（可选）：手机和电脑共用一份云端数据 ---- */
        var acctBox = U.el('div', { class: 'cloud-account' });
        var acctStatus = U.el('div', { class: 'cloud-status' });
        var acctEmail = UI.input({ type: 'email', placeholder: 'you@example.com' });
        var acctPwd = UI.input({ type: 'password', placeholder: '至少 6 位' });
        var bindBtn = U.el('button', { class: 'btn btn-sm', text: '绑定邮箱' });
        var loginBtn = U.el('button', { class: 'btn btn-ghost btn-sm', text: '登录已有账号' });
        var outBtn = U.el('button', { class: 'btn-link', style: { marginLeft: 'auto' }, text: '退出账号' });
        var acctMsg = U.el('div', { class: 'cloud-msg hidden' });

        acctBox.appendChild(U.el('div', { class: 'cloud-sub' }, [
          U.el('b', { text: '跨设备同账号（可选）' }),
          U.el('span', { class: 'small', text: ' 不绑定也能用，只是每台设备各存一份云端备份。想让手机和电脑看同一份数据，就在这里绑一个邮箱；绑定不会搬走已有记录。' })
        ]));
        acctBox.appendChild(acctStatus);
        acctBox.appendChild(UI.field('邮箱', acctEmail, '只用于登录同步，不收营销邮件'));
        acctBox.appendChild(UI.field('密码', acctPwd, '至少 6 位；只提交给 Supabase，本机不存明文'));
        acctBox.appendChild(U.el('div', { class: 'field-row', style: { flexWrap: 'wrap' } }, [bindBtn, loginBtn, outBtn]));
        acctBox.appendChild(acctMsg);
        cloudCard.body.appendChild(acctBox);

        function renderAccount() {
          acctStatus.innerHTML = '';
          if (!HDCloud.account) { return; }
          var a = HDCloud.account();
          if (a.signedIn && !a.anonymous) {
            acctStatus.appendChild(U.el('span', { class: 'cloud-chip ok', text: '已绑定账号' }));
            acctStatus.appendChild(U.el('span', { class: 'cloud-meta', text: (a.email || '（邮箱待确认）') + ' · 账号尾号 ' + String(a.userId).slice(0, 8) }));
          } else {
            acctStatus.appendChild(U.el('span', { class: 'cloud-chip idle', text: '匿名设备' }));
            acctStatus.appendChild(U.el('span', { class: 'cloud-meta', text: a.signedIn
              ? ('设备尾号 ' + String(a.userId).slice(0, 8) + ' · 其他设备看不到这份数据')
              : '还没连上云端' }));
          }
        }

        function acctMsgShow(text, ok) {
          acctMsg.classList.remove('hidden');
          acctMsg.className = 'cloud-msg ' + (ok ? 'ok' : 'bad');
          acctMsg.textContent = text;
        }

        function showCloudMsg(text, ok) {
          cloudMsg.classList.remove('hidden');
          cloudMsg.className = 'cloud-msg ' + (ok ? 'ok' : 'bad');
          cloudMsg.textContent = text;
        }

        function fmtTime(iso) {
          if (!iso) { return '从未同步'; }
          var d = new Date(iso);
          var diff = (Date.now() - d.getTime()) / 1000;
          if (diff < 60) { return '刚刚同步'; }
          if (diff < 3600) { return Math.round(diff / 60) + ' 分钟前同步'; }
          if (diff < 86400) { return Math.round(diff / 3600) + ' 小时前同步'; }
          return d.toLocaleDateString() + ' 同步';
        }

        function renderCloudStats(st) {
          cloudStats.innerHTML = '';
          if (!st) { return; }
          var head = U.el('div', { class: 'cloud-total' }, [
            U.el('b', { text: String(st.total) }),
            U.el('span', { text: ' 条数据在云端' })
          ]);
          cloudStats.appendChild(head);
          if (!st.modules.length) {
            cloudStats.appendChild(U.el('div', { class: 'small', text: '云端还是空的，点「全量上传」把本机数据传上去。' }));
            return;
          }
          var max = st.modules[0].count || 1;
          st.modules.forEach(function (m) {
            cloudStats.appendChild(U.el('div', { class: 'cloud-stat-row' }, [
              U.el('span', { class: 'cs-name', text: m.name }),
              U.el('span', { class: 'cs-bar' }, [U.el('i', { style: { width: Math.max(6, Math.round(m.count / max * 100)) + '%' } })]),
              U.el('span', { class: 'cs-num', text: String(m.count) })
            ]));
          });
        }

        function refreshCloud() {
          return HDCloud.status().then(function (st) {
            cloudStatus.innerHTML = '';
            var chip;
            if (!st.configured) {
              chip = U.el('span', { class: 'cloud-chip idle', text: '未配置' });
            } else if (!st.online) {
              chip = U.el('span', { class: 'cloud-chip offline', text: '离线 · 待上传 ' + st.pending + ' 条' });
            } else if (st.syncing) {
              chip = U.el('span', { class: 'cloud-chip busy', text: '同步中…' });
            } else if (st.lastError) {
              chip = U.el('span', { class: 'cloud-chip bad', text: '同步失败' });
            } else {
              chip = U.el('span', { class: 'cloud-chip ok', text: '已连接' });
            }
            cloudStatus.appendChild(chip);
            cloudStatus.appendChild(U.el('span', { class: 'cloud-meta', text: st.configured
              ? (fmtTime(st.lastSyncAt) + ' · 待上传 ' + st.pending + ' 条' + (st.userId ? ' · 设备尾号 ' + st.userId.slice(0, 8) : ''))
              : '填好地址和 Key 就能连上，不用注册账号' }));
            if (st.lastError) { showCloudMsg(st.lastError, false); }
            return st;
          }).catch(function (e) {
            cloudStatus.innerHTML = '';
            cloudStatus.appendChild(U.el('span', { class: 'cloud-chip bad', text: '状态读取失败' }));
            cloudStatus.appendChild(U.el('span', { class: 'cloud-meta', text: e.message }));
          });
        }

        function saveCloud() {
          var conf = HDCloudCore.normalizeConfig({ url: cloudUrl.value, anonKey: cloudKey.value });
          if (!conf.ok && (cloudUrl.value.trim() || cloudKey.value.trim())) {
            throw new Error(conf.error);
          }
          return STORE.saveSettings({ cloud: { url: conf.url, anonKey: conf.anonKey } }).then(function () {
            // 只有换了项目（地址或 Key 变了）才换匿名身份，避免每次点按钮都变成新用户
            if (!conf.ok || !HDCloud.sessionMatches(conf)) { HDCloud.resetSession(); }
            else if (HDCloud.ensureSession) { HDCloud.ensureSession(conf).catch(function () { }); }
            return conf;
          });
        }

        cloudSave.addEventListener('click', function () {
          cloudSave.disabled = true;
          Promise.resolve().then(saveCloud).then(function (conf) {
            showCloudMsg(conf.ok ? '已保存，正在试连…' : '已清空配置', conf.ok);
            return conf.ok ? HDCloud.test() : null;
          }).then(function (r) {
            if (!r) { return; }
            if (r.ok) { showCloudMsg('连接成功：云端已有 ' + r.total + ' 条数据（' + r.ms + ' ms）', true); }
            else { showCloudMsg(r.message, false); }
            return refreshCloud().then(function () { if (r.ok) { return HDCloud.stats().then(renderCloudStats).catch(function () { }); } });
          }).catch(function (e) {
            showCloudMsg(e.message, false);
          }).then(function () { cloudSave.disabled = false; });
        });

        cloudTest.addEventListener('click', function () {
          cloudTest.disabled = true;
          Promise.resolve().then(saveCloud).then(function (conf) {
            if (!conf.ok) { throw new Error(conf.error); }
            return HDCloud.test();
          }).then(function (r) {
            if (r.ok) {
              showCloudMsg('连接正常：账号 ' + (r.userId || '').slice(0, 8) + (r.anonymous ? '（匿名设备）' : '') +
                ' · 云端 ' + r.total + ' 条 · ' + r.ms + ' ms', true);
            } else {
              showCloudMsg(r.message, false);
            }
            return refreshCloud();
          }).catch(function (e) { showCloudMsg(e.message, false); })
            .then(function () { cloudTest.disabled = false; });
        });

        cloudSync.addEventListener('click', function () {
          cloudSync.disabled = true;
          Promise.resolve().then(saveCloud).then(function (conf) {
            if (!conf.ok) { throw new Error(conf.error); }
            return HDCloud.sync();
          }).then(function (r) {
            if (r.skipped) { showCloudMsg('正在同步中，稍等…', true); return; }
            showCloudMsg('同步完成：上传 ' + r.pushed + ' 条，拉取 ' + r.pulled + ' 条（更新 ' + r.applied + ' 条）· ' + r.ms + ' ms', true);
            UI.toast('已同步');
            return HDCloud.stats().then(renderCloudStats).catch(function () { });
          }).catch(function (e) { showCloudMsg(e.message, false); UI.toast(e.message, 'err'); })
            .then(function () { refreshCloud(); cloudSync.disabled = false; });
        });

        cloudFull.addEventListener('click', function () {
          UI.confirm({
            title: '把本机数据全部传到云端？',
            text: '会用本机现有记录覆盖云端同 id 的数据，适合首次接入或恢复备份后重建。',
            okText: '开始上传'
          }).then(function (ok) {
            if (!ok) { return; }
            cloudFull.disabled = true;
            showCloudMsg('正在上传…', true);
            return Promise.resolve().then(saveCloud).then(function (conf) {
              if (!conf.ok) { throw new Error(conf.error); }
              return HDCloud.fullPush(function (p) { showCloudMsg('正在上传 ' + p.table + '：' + p.done + ' 条', true); });
            }).then(function (r) {
              showCloudMsg('已上传 ' + r.pushed + ' 条到云端', true);
              UI.toast('上传完成');
              return HDCloud.stats().then(renderCloudStats).catch(function () { });
            }).catch(function (e) { showCloudMsg(e.message, false); })
              .then(function () { cloudFull.disabled = false; refreshCloud(); });
          });
        });

        cloudSql.addEventListener('click', function () {
          // 只用内联常量（js/data/sql-embed.js）：打包成手机 APP 后没有 ../supabase 目录，
          // 越界 fetch 只会 404，所以这里不留 file:// 或相对路径的兜底分支。
          var inline = global.HD_SQL && global.HD_SQL.schema;
          var p = inline
            ? Promise.resolve(inline)
            : Promise.reject(new Error('内联 SQL 没加载到（js/data/sql-embed.js 缺失），先跑 node tests/gen-sql-embed.js 再打包'));
          p.then(function (sql) {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              return navigator.clipboard.writeText(sql).then(function () { UI.toast('建表 SQL 已复制，去 Supabase SQL Editor 粘贴执行'); });
            }
            throw new Error('浏览器不允许自动复制，请到项目目录 app/supabase/schema.sql 手动复制（这一步只在电脑上做）');
          }).catch(function (e) {
            UI.toast(e.message, 'warn');
          });
        });

        refreshCloud();
        if (HDCloud.isConfigured(cloud)) {
          HDCloud.stats().then(renderCloudStats).catch(function () { });
        }

        bindBtn.addEventListener('click', function () {
          bindBtn.disabled = true;
          Promise.resolve().then(saveCloud).then(function (conf) {
            if (!conf.ok) { throw new Error(conf.error); }
            return HDCloud.bindEmail(acctEmail.value, acctPwd.value);
          }).then(function (r) {
            acctMsgShow(r.needConfirm
              ? '已提交绑定：去 ' + r.email + ' 收确认邮件，点完链接再回来点「登录已有账号」'
              : '已绑定 ' + r.email + '：手机端填同一邮箱密码、点「登录已有账号」，就能看到同一份数据', true);
            acctPwd.value = '';
            renderAccount();
            return refreshCloud();
          }).catch(function (e) { acctMsgShow(e.message, false); })
            .then(function () { bindBtn.disabled = false; });
        });

        loginBtn.addEventListener('click', function () {
          loginBtn.disabled = true;
          Promise.resolve().then(saveCloud).then(function (conf) {
            if (!conf.ok) { throw new Error(conf.error); }
            return HDCloud.signInWithPassword(acctEmail.value, acctPwd.value);
          }).then(function (r) {
            acctMsgShow('已登录 ' + r.email + '，正在把云端数据拉到本机…', true);
            acctPwd.value = '';
            renderAccount();
            return HDCloud.sync().then(function (s) {
              acctMsgShow('登录成功：拉取 ' + (s.pulled || 0) + ' 条、更新 ' + (s.applied || 0) + ' 条，云端已连通', true);
              UI.toast('已切换到账号数据');
              return HDCloud.stats().then(renderCloudStats).catch(function () { });
            }).catch(function (e) {
              acctMsgShow('已登录，但首次同步失败：' + e.message, false);
            }).then(function () { return refreshCloud(); });
          }).catch(function (e) { acctMsgShow(e.message, false); })
            .then(function () { loginBtn.disabled = false; });
        });

        outBtn.addEventListener('click', function () {
          UI.confirm({
            title: '退出账号？',
            text: '会回到本机匿名身份；本机数据不动，云端那份还在（下次登录还能看到）。',
            okText: '退出'
          }).then(function (ok) {
            if (!ok) { return; }
            return HDCloud.signOut().then(function () {
              acctMsgShow('已退出账号，回到匿名设备身份', true);
              renderAccount();
              return refreshCloud();
            });
          });
        });

        renderAccount();

        /* ---- 数据 ---- */
        var dataCard = UI.card('数据与备份');
        var includeAI = UI.input({ type: 'checkbox' });
        var exportBtn = U.el('button', { class: 'btn btn-primary', text: '导出备份' });
        var importBtn = U.el('button', { class: 'btn btn-ghost', text: '从备份恢复' });
        var importFile = U.el('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
        var dataInfo = U.el('div', { class: 'muted', style: { marginTop: '10px' } });

        dataCard.body.appendChild(U.el('p', { class: 'muted', style: { marginBottom: '12px' }, html: '数据主要存在<b>这台电脑的浏览器</b>里；开了云同步后，云端还有一份备份。清除浏览器数据会清掉本机这份，建议每周导出一次，或保持云同步常开。' }));
        dataCard.body.appendChild(row('上次导出', s.lastExportAt ? new Date(s.lastExportAt).toLocaleString() : '从未导出', ''));
        dataCard.body.appendChild(U.el('label', { class: 'setting-sub', style: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: 'var(--text-2)', padding: '8px 0' } }, [
          includeAI, U.el('span', { text: '备份中包含 API Key（默认不含，换电脑恢复时勾选更方便）' })
        ]));
        dataCard.body.appendChild(U.el('div', { class: 'field-row', style: { marginTop: '6px' } }, [exportBtn, importBtn]));
        dataCard.body.appendChild(importFile);
        dataCard.body.appendChild(dataInfo);

        exportBtn.addEventListener('click', function () {
          exportBtn.disabled = true;
          STORE.exportBackup(!!includeAI.checked).then(function (r) {
            U.downloadText(r.filename, r.json);
            dataInfo.textContent = '已导出 ' + r.total + ' 条记录（' + U.humanSize(r.bytes) + '）：' + r.filename;
            UI.toast('已导出 ' + r.total + ' 条记录');
          }).catch(function (e) {
            UI.toast('导出失败：' + e.message, 'err');
          }).then(function () { exportBtn.disabled = false; });
        });

        importBtn.addEventListener('click', function () { importFile.click(); });

        importFile.addEventListener('change', function () {
          var f = importFile.files && importFile.files[0];
          if (!f) { return; }
          U.readFileText(f).then(function (text) {
            var obj;
            try { obj = JSON.parse(text); } catch (e) { throw new Error('文件不是有效的 JSON'); }
            var check = HDCore.validateBackup(obj);
            if (!check.ok) { throw new Error(check.error); }
            var detail = Object.keys(check.counts).filter(function (k) { return check.counts[k] > 0; })
              .map(function (k) { return k + ' ' + check.counts[k]; }).join('、');
            return UI.confirm({
              title: '确认恢复备份',
              danger: true,
              text: '备份时间：' + (check.exportedAt ? new Date(check.exportedAt).toLocaleString() : '未知') +
                '<br>包含：' + (detail || '无记录') + '<br><br><b>当前数据将被完全替换，此操作无法撤销。</b>',
              okText: '覆盖恢复'
            }).then(function (ok) {
              if (!ok) { return; }
              return STORE.importBackup(text).then(function (r) {
                return UI.confirm({
                  title: '恢复完成',
                  text: '已恢复 ' + r.total + ' 条记录，需要重新加载页面才会全部生效。',
                  okText: '立即重新加载',
                  cancelText: '稍后'
                }).then(function (reload) { if (reload) { location.reload(); } });
              });
            });
          }).catch(function (e) {
            UI.toast(e.message, 'err');
          }).then(function () { importFile.value = ''; });
        });

        /* ---- 危险操作 ---- */
        var danger = UI.card('清除数据');
        danger.el.classList.add('danger-zone');
        var clearBtn = U.el('button', { class: 'btn btn-danger', text: '清空全部数据' });
        danger.body.appendChild(U.el('p', { class: 'muted', style: { marginBottom: '12px' }, text: '会删除所有记录与设置，包括照片。建议先导出备份。' }));
        danger.body.appendChild(clearBtn);
        clearBtn.addEventListener('click', function () {
          UI.prompt({
            title: '确认清空全部数据',
            text: '请输入 <b>清空全部数据</b> 六个字以确认：',
            placeholder: '清空全部数据'
          }).then(function (v) {
            if (v == null) { return; }
            if (v.trim() !== '清空全部数据') { UI.toast('输入不匹配，已取消', 'warn'); return; }
            return STORE.clearAllData().then(function () {
              UI.toast('已清空');
              setTimeout(function () { location.reload(); }, 600);
            });
          });
        });

        /* ---- 关于 ---- */
        var about = UI.card('关于');
        about.body.appendChild(row('应用版本', '', 'v' + STORE.APP_VERSION));
        about.body.appendChild(row('数据存储', '浏览器 IndexedDB · 仅本机', 'herday'));
        about.body.appendChild(row('诊断面板', '用于自检与验收', U.el('button', { class: 'btn btn-sm', text: '打开', onclick: function () { Router.go('debug'); } })));
        about.body.appendChild(U.el('p', { class: 'muted', style: { marginTop: '10px' }, text: '本应用不会把数据卖给任何人；联网请求只有三类：天气、AI 对话、以及你开启后的 Supabase 云同步。AI 输出为模型生成内容，仅供参考，不构成心理或医疗诊断。' }));

        wrap.appendChild(basic.el);
        wrap.appendChild(cycleCard.el);
        wrap.appendChild(aiCard.el);
        wrap.appendChild(cloudCard.el);
        wrap.appendChild(dataCard.el);
        wrap.appendChild(danger.el);
        wrap.appendChild(about.el);
        el.appendChild(wrap);
      });
    }
  };
})(window);
