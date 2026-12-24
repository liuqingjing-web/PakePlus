/* 你问我答：直接和已接入的大模型聊天，支持语音输入与朗读 */
(function (global) {
  var M = global.HDModules = global.HDModules || {};

  var currentSessionId = null;
  var sending = false;

  var SR = global.SpeechRecognition || global.webkitSpeechRecognition;
  var TTS = !!(global.speechSynthesis && global.SpeechSynthesisUtterance);
  var C = global.HDCore || {};

  var EXAMPLES = [
    '他回我消息越来越慢，只有"嗯""好"，我不知道他在想什么',
    '跟同事讨论方案，她说"你决定就好"，我感觉她不太高兴',
    '我妈又催我相亲，我说了不想去，她沉默了很久',
    '男朋友说"随便你"，这是生气了吗'
  ];

  function cleanForSpeech(text) {
    return String(text || '')
      .replace(/```[\s\S]*?```/g, '')
      .replace(/[*_`>#]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 500);
  }

  function speak(text) {
    if (!TTS) { return false; }
    var t = cleanForSpeech(text);
    if (!t) { return false; }
    try {
      var u = new global.SpeechSynthesisUtterance(t);
      u.lang = 'zh-CN';
      u.rate = 1.02;
      global.speechSynthesis.cancel();
      global.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }
  /* 旧版本存下来的"四段推测"消息仍可展开查看，仅作历史兼容 */
  function analysisBlock(a) {
    if (!a) { return null; }
    var items = [
      { k: '情绪走向', v: a.emotion },
      { k: '潜台词推测', v: a.subtext },
      { k: '对方可能想说的话', v: a.theyMightSay },
      { k: '可参考的回应方向', v: a.reply }
    ].filter(function (x) { return x.v; });

    var body = U.el('div', { class: 'analysis-body hidden' },
      items.map(function (x) {
        return U.el('div', { class: 'analysis-item' }, [
          U.el('b', { text: x.k }),
          U.el('span', { text: x.v })
        ]);
      }));
    var btn = U.el('button', {
      class: 'analysis-toggle', text: '展开旧版推测记录 ▾',
      onclick: function () {
        var hidden = body.classList.toggle('hidden');
        btn.textContent = hidden ? '展开旧版推测记录 ▾' : '收起旧版推测 ▴';
      }
    });
    return U.el('div', { class: 'analysis' }, [btn, body]);
  }

  function msgNode(m) {
    var isUser = m.role === 'user';
    var pics = (m.photos && m.photos.length) ? m.photos : (m.photo ? [m.photo] : []);
    var bubble = U.el('div', { class: 'bubble', text: m.content });
    if (pics.length) {
      bubble.classList.add('has-photo');
      var strip = U.el('div', { class: 'msg-photos' }, pics.map(function (src) {
        return U.el('div', { class: 'msg-photo' }, [U.el('img', { src: src, alt: '上传的图片' })]);
      }));
      bubble.insertBefore(strip, bubble.firstChild);
    }
    var node = U.el('div', { class: 'msg ' + (isUser ? 'user' : 'bot') }, [
      U.el('div', { class: 'msg-avatar', text: isUser ? '我' : '她' }),
      U.el('div', {}, [bubble])
    ]);
    if (!isUser && m.analysis) {
      node.querySelector('div:last-child').appendChild(analysisBlock(m.analysis));
    }
    return node;
  }

  async function ensureSession(firstText) {
    if (currentSessionId) { return currentSessionId; }
    var title = (firstText || '新对话').slice(0, 12);
    var rec = await STORE.sessions.save({ title: title, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
    currentSessionId = rec.id;
    return rec.id;
  }

  M.ask = {
    title: '你问我答',
    icon: '💬',
    render: function (el) {
      var wrap = U.el('div', {});
      el.appendChild(wrap);

      var sessionBar = U.el('div', { class: 'session-bar' });
      var log = U.el('div', { class: 'chat-log' });
      var input = UI.textarea({ placeholder: '想说什么就说，也可以点麦克风讲出来…（Enter 发送，Shift+Enter 换行）', rows: 2 });
      var sendBtn = U.el('button', { class: 'btn btn-primary', text: '发送' });
      var hint = U.el('div', { class: 'small', style: { marginTop: '8px' }, text: '回答由已接入的大模型直接生成，仅供参考，不构成心理或医疗诊断。' });

      /* 贴图：相册多选 / 拍照，最多 3 张 */
      var photos = [];
      var MAX_ASK_PHOTOS = 3;
      var photoStrip = U.el('div', { class: 'ask-photos hidden' });
      var galleryInput = U.el('input', { type: 'file', accept: 'image/*', multiple: true, style: { display: 'none' } });
      var cameraInput = U.el('input', { type: 'file', accept: 'image/*', capture: 'environment', style: { display: 'none' } });

      function renderPhotoStrip() {
        photoStrip.innerHTML = '';
        photoStrip.classList.toggle('hidden', !photos.length);
        photos.forEach(function (p, i) {
          photoStrip.appendChild(U.el('div', { class: 'ask-photo' }, [
            U.el('img', { src: p, alt: '待发送的图片' }),
            U.el('button', {
              class: 'ask-photo-del', html: '&times;', title: '移除这张',
              onclick: function () { photos.splice(i, 1); renderPhotoStrip(); }
            })
          ]));
        });
        if (photos.length) {
          photoStrip.appendChild(U.el('span', { class: 'ask-photo-tip', text: '共 ' + photos.length + ' 张，随下一条一起发' }));
        }
      }

      function addFiles(files) {
        files = Array.prototype.slice.call(files || []);
        if (!files.length) { return; }
        var room = MAX_ASK_PHOTOS - photos.length;
        if (room <= 0) { UI.toast('最多 ' + MAX_ASK_PHOTOS + ' 张图', 'warn'); return; }
        files = files.slice(0, room);
        Promise.all(files.map(function (f) { return U.compressImage(f, 1280, 0.75); }))
          .then(function (list) {
            photos = photos.concat(list);
            renderPhotoStrip();
            UI.toast('已加 ' + list.length + ' 张图');
          })
          .catch(function (e) { UI.toast(e.message, 'err'); });
      }

      galleryInput.addEventListener('change', function () { addFiles(galleryInput.files); galleryInput.value = ''; });
      cameraInput.addEventListener('change', function () { addFiles(cameraInput.files); cameraInput.value = ''; });

      var camBtn = U.el('button', { class: 'ask-tool', type: 'button', html: '<span>📷</span>拍照', onclick: function () { cameraInput.click(); } });
      var galBtn = U.el('button', { class: 'ask-tool', type: 'button', html: '<span>🖼️</span>相册', onclick: function () { galleryInput.click(); } });

      /* 语音：麦克风说话转文字，回答可自动朗读；手机 WebView 没有这两个 API 时就收起来 */
      var VOICE = (function () {
        var loc = global.location || {};
        var ua = (global.navigator && global.navigator.userAgent) || '';
        var isApp = /^(tauri|app|file|capacitor|ionic):/i.test(loc.protocol || '') || /PakePlus|Tauri|; wv\)/i.test(ua);
        if (C.voiceCapability) { return C.voiceCapability({ hasSR: !!SR, hasTTS: TTS, isApp: isApp }); }
        return {
          mic: SR ? 'native' : 'unavailable', speak: TTS,
          hideMic: !SR, hideSpeak: !TTS,
          tip: SR ? '按住麦克风说话，会自动转成文字' : '当前浏览器不支持语音输入'
        };
      })();
      var speakReplies = false;
      try { speakReplies = localStorage.getItem('hd_ask_voice') === '1'; } catch (e) { }

      var micBtn = U.el('button', { class: 'ask-tool ask-mic', type: 'button', html: '<span>🎤</span>语音' });
      var speakBtn = U.el('button', {
        class: 'ask-tool ask-speak' + (speakReplies ? ' on' : ''),
        type: 'button',
        title: '打开后，回答会自动念出来',
        html: '<span>🔊</span>朗读'
      });
      var recog = null;
      var listening = false;

      function setListening(on) {
        listening = on;
        micBtn.classList.toggle('on', on);
        micBtn.innerHTML = on ? '<span>🎙️</span>在听…' : '<span>🎤</span>语音';
      }

      function buildRecog() {
        var r = new SR();
        r.lang = 'zh-CN';
        r.continuous = false;
        r.interimResults = true;
        r.onstart = function () { setListening(true); };
        r.onresult = function (ev) {
          var txt = '';
          for (var i = ev.resultIndex; i < ev.results.length; i++) { txt += ev.results[i][0].transcript; }
          input.value = txt.trim();
          var last = ev.results[ev.results.length - 1];
          if (last && last.isFinal) {
            setTimeout(function () { if (!sending && input.value.trim()) { send(); } }, 150);
          }
        };
        r.onerror = function (ev) {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            UI.toast('麦克风权限被拒绝了，允许后再试一次', 'warn');
          } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
            UI.toast('语音识别中断：' + ev.error, 'warn');
          }
        };
        r.onend = function () { setListening(false); };
        return r;
      }

      if (VOICE.mic !== 'native') {
        // 手机 WebView 没有 Web Speech：直接收起，不给一个点了没反应的假按钮
        micBtn.disabled = true;
        micBtn.classList.add('hidden');
        micBtn.title = VOICE.tip;
      } else {
        micBtn.addEventListener('click', function () {
          if (listening) { if (recog) { try { recog.stop(); } catch (e) { } } return; }
          recog = recog || buildRecog();
          try { recog.start(); } catch (e) { UI.toast('没能启动录音：' + e.message, 'err'); }
        });
      }

      speakBtn.addEventListener('click', function () {
        if (!TTS) { UI.toast('当前浏览器不支持朗读', 'warn'); return; }
        speakReplies = !speakReplies;
        speakBtn.classList.toggle('on', speakReplies);
        try { localStorage.setItem('hd_ask_voice', speakReplies ? '1' : '0'); } catch (e) { }
        if (!speakReplies && global.speechSynthesis) { global.speechSynthesis.cancel(); }
        UI.toast(speakReplies ? '回答会自动念出来' : '已关掉自动朗读');
      });
      if (VOICE.hideSpeak) { speakBtn.classList.add('hidden'); speakBtn.disabled = true; }

      var voiceTip = VOICE.tip;
      var composeTools = U.el('div', { class: 'ask-tools' }, [
        camBtn,
        galBtn,
        micBtn,
        speakBtn,
        U.el('span', { class: 'ask-tools-tip', text: voiceTip })
      ]);
      var composeRow = U.el('div', { class: 'ask-compose-row' }, [input, sendBtn]);
      var compose = U.el('div', { class: 'chat-compose' }, [photoStrip, composeTools, composeRow]);
      var chatWrap = U.el('div', { class: 'chat-wrap' }, [log, compose, hint]);

      function scrollBottom() {
        setTimeout(function () { log.scrollTop = log.scrollHeight; }, 30);
      }

      function renderSessions(sessions) {
        sessionBar.innerHTML = '';
        var newBtn = U.el('button', {
          class: 'btn btn-sm btn-primary', text: '＋ 新对话',
          onclick: function () {
            currentSessionId = null;
            Router.render();
          }
        });
        sessionBar.appendChild(newBtn);

        sessions.slice(0, 8).forEach(function (s) {
          var active = s.id === currentSessionId;
          var b = U.el('button', {
            class: 'pill' + (active ? ' active' : ''),
            text: s.title || '未命名',
            onclick: function () { currentSessionId = s.id; Router.render(); }
          });
          sessionBar.appendChild(b);
        });

        if (currentSessionId) {
          sessionBar.appendChild(U.el('button', {
            class: 'btn-link', style: { marginLeft: 'auto', color: '#a94442' }, text: '删除当前对话',
            onclick: function () {
              UI.confirm({ title: '删除这个对话？', text: '对话记录会一起删除。', danger: true, okText: '删除' }).then(function (ok) {
                if (!ok) { return; }
                return STORE.bySession(currentSessionId).then(function (msgs) {
                  return Promise.all(msgs.map(function (m) { return STORE.messages.remove(m.id); })).then(function () {
                    return STORE.sessions.remove(currentSessionId);
                  });
                }).then(function () {
                  currentSessionId = null;
                  UI.toast('已删除');
                  Router.render();
                });
              });
            }
          }));
        }
      }

      function renderMessages(msgs) {
        log.innerHTML = '';
        if (!msgs.length) {
          var box = U.el('div', { style: { margin: '20px 0' } }, [
            U.el('div', { class: 'card' }, [
              U.el('div', { class: 'card-body' }, [
                U.el('h3', { class: 'card-title', text: '今天想聊点什么？' }),
                U.el('p', { class: 'muted', style: { marginTop: '6px' }, text: '把那段对话贴进来、说说你的困惑，或者只是随口聊聊都行。也可以点麦克风直接说，我会像朋友一样接着聊。' }),
                U.el('div', { class: 'pill-row', style: { marginTop: '14px' } },
                  EXAMPLES.map(function (t) {
                    return UI.pill(t.slice(0, 14) + '…', false, function () { input.value = t; input.focus(); });
                  }))
              ])
            ])
          ]);
          log.appendChild(box);
          return;
        }
        msgs.forEach(function (m) { log.appendChild(msgNode(m)); });
        scrollBottom();
      }

      function load() {
        return STORE.sessions.all().then(function (sessions) {
          sessions.sort(function (a, b) { return (b.updatedAt || '') > (a.updatedAt || '') ? 1 : -1; });
          if (currentSessionId && !sessions.some(function (s) { return s.id === currentSessionId; })) {
            currentSessionId = null;
          }
          if (!currentSessionId && sessions.length) { currentSessionId = sessions[0].id; }
          renderSessions(sessions);
          if (!currentSessionId) { renderMessages([]); return; }
          return STORE.bySession(currentSessionId).then(function (msgs) {
            msgs.sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
            renderMessages(msgs);
          });
        });
      }

      function historyFor(msgs, extraUser) {
        var arr = msgs.slice(-10).map(function (m) {
          if (m.role === 'assistant' && m.analysis) {
            var a = m.analysis;
            return {
              role: 'assistant',
              content: '情绪：' + (a.emotion || '') + '；潜台词：' + (a.subtext || '') +
                '；对方可能想说的话：' + (a.theyMightSay || '') + '；回应建议：' + (a.reply || '')
            };
          }
          return { role: m.role, content: m.content };
        });
        arr.push({ role: 'user', content: extraUser });
        return arr;
      }

      function send() {
        var text = input.value.trim();
        if (!text && !photos.length) { UI.toast('说点什么，或者先加一张图', 'warn'); return; }
        if (sending) { return; }
        sending = true;
        sendBtn.disabled = true;
        var outgoing = photos.slice();
        photos = [];
        renderPhotoStrip();
        var sentText = text || '帮我看看这张图';
        input.value = '';

        var pending = null;

        STORE.getSettings().then(function (s) {
          if (!s.ai.apiKey) {
            throw new Error('还没有配置 API Key，去「设置 → AI 接口」填一下就能用了');
          }
          return ensureSession(sentText);
        }).then(function (sid) {
          return STORE.messages.save({
            sessionId: sid, role: 'user', content: sentText, photos: outgoing,
            createdAt: new Date().toISOString()
          })
            .then(function () { return STORE.bySession(sid); })
            .then(function (msgs) {
              msgs.sort(function (a, b) { return (a.createdAt || '') < (b.createdAt || '') ? -1 : 1; });
              log.appendChild(msgNode({ role: 'user', content: sentText, photos: outgoing }));

              var bubble = U.el('div', { class: 'bubble', text: '…' });
              var node = U.el('div', { class: 'msg bot' }, [
                U.el('div', { class: 'msg-avatar', text: '她' }),
                U.el('div', {}, [bubble])
              ]);
              log.appendChild(node);
              scrollBottom();
              pending = { node: node, bubble: bubble };

              var acc = '';
              var prior = msgs.slice();
              if (prior.length && prior[prior.length - 1].role === 'user' && prior[prior.length - 1].content === sentText) {
                prior.pop();
              }
              return STORE.askAI(historyFor(prior, sentText), function (delta) {
                acc += delta;
                bubble.textContent = acc;
                scrollBottom();
              }, { images: outgoing }).then(function (r) {
                var content = r.text || acc;
                bubble.textContent = content;
                if (speakReplies) { speak(content); }
                return STORE.messages.save({
                  sessionId: sid, role: 'assistant', content: content,
                  createdAt: new Date().toISOString()
                });
              }).then(function () {
                return STORE.sessions.save(Object.assign({ id: sid, title: sentText.slice(0, 12) }, { updatedAt: new Date().toISOString() }));
              });
            }).then(function () {
              return load();
            });
        }).catch(function (e) {
          if (outgoing.length && !photos.length) { photos = outgoing; renderPhotoStrip(); }
          if (pending) {
            pending.bubble.textContent = '（没能拿到回复：' + e.message + '）';
            pending.bubble.style.color = '#a94442';
          } else {
            UI.toast(e.message, 'err');
          }
          if (e.code === 'NO_KEY') {
            setTimeout(function () {
              UI.confirm({ title: '还没有配置接口', text: '去设置里填写 API Key 与模型 ID 吗？', okText: '去设置' }).then(function (ok) {
                if (ok) { Router.go('settings'); }
              });
            }, 200);
          }
        }).then(function () {
          sending = false;
          sendBtn.disabled = false;
          input.focus();
        });
      }

      sendBtn.addEventListener('click', send);
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
      });

      wrap.appendChild(sessionBar);
      wrap.appendChild(chatWrap);
      wrap.appendChild(galleryInput);
      wrap.appendChild(cameraInput);
      return load();
    }
  };

  M.ask.speak = speak;
  M.ask.cleanForSpeech = cleanForSpeech;
  M.ask.voiceSupport = function () { return { stt: !!SR, tts: TTS }; };
})(window);
