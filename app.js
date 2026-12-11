// بريد مؤقت عربي — واجهة أمامية لـ Guerrilla Mail API (CORS مفتوح، بدون تسجيل)
(function () {
  var API = 'https://api.guerrillamail.com/ajax.php';
  var KEY = 'vz_tempmail_v2';
  var LIFE_MS = 60 * 60 * 1000;      // Guerrilla Mail بتحتفظ بالرسائل حوالي ساعة
  var state = { sid: null, addr: null, born: 0, messages: [], timer: null, tick: null, lastId: null, showImages: false };

  function $(id) { return document.getElementById(id); }
  function setStatus(t) { $('status').textContent = t || ''; }
  function showErr(t) {
    var e = $('err');
    if (!t) { e.hidden = true; e.textContent = ''; return; }
    e.hidden = false; e.textContent = t;
  }
  function api(params) {
    var qs = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
    return fetch(API + '?' + qs, { headers: { Accept: 'application/json' } }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ sid: state.sid, addr: state.addr, born: state.born })); } catch (e) {} }
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

  function paintAddress() { $('addr').value = state.addr || ''; }

  function tickLife() {
    if (!state.born) { $('life').hidden = true; return; }
    var left = state.born + LIFE_MS - Date.now();
    $('life').hidden = false;
    if (left <= 0) {
      $('left').textContent = 'انتهى';
      $('bar').style.width = '0%';
      return;
    }
    var mins = Math.floor(left / 60000);
    var secs = Math.floor((left % 60000) / 1000);
    $('left').textContent = mins + ':' + (secs < 10 ? '0' : '') + secs;
    $('bar').style.width = Math.max(0, Math.min(100, (left / LIFE_MS) * 100)).toFixed(1) + '%';
  }

  function newAddress() {
    setStatus('بنجهّز عنوان…');
    showErr('');
    return api({ f: 'get_email_address', lang: 'ar' }).then(function (d) {
      if (!d || !d.email_addr || !d.sid_token) throw new Error('رد غير متوقع من الخدمة');
      state.sid = d.sid_token;
      state.addr = d.email_addr;
      state.born = Date.now();
      state.lastId = null;
      save(); paintAddress(); tickLife(); setStatus('');
      return refresh(true);
    }).catch(function (e) {
      setStatus('');
      showErr('مش قادر أجيب عنوان دلوقتي (' + e.message + '). جرّب «عنوان جديد» بعد شوية.');
    });
  }

  function renderList(list) {
    var box = $('list');
    if (!list.length) {
      box.innerHTML = '<p class="empty">لسه مفيش رسائل. ابعت رسالة على العنوان فوق واضغط «تحديث».</p>';
      return;
    }
    box.innerHTML = '';
    list.forEach(function (m) {
      var row = document.createElement('div');
      row.className = 'msg' + (String(m.mail_read) === '0' ? ' unread' : '');
      var left = document.createElement('div');
      left.style.minWidth = '0';
      var from = document.createElement('div'); from.className = 'from'; from.textContent = m.mail_from || 'مرسل غير معروف';
      var subj = document.createElement('div'); subj.className = 'subj'; subj.textContent = m.mail_subject || '(بدون موضوع)';
      left.appendChild(from); left.appendChild(subj);
      var time = document.createElement('div'); time.className = 'time'; time.textContent = m.mail_date || '';
      row.appendChild(left); row.appendChild(time);
      row.addEventListener('click', function () { openMessage(m.mail_id, m); });
      box.appendChild(row);
    });
  }

  function refresh(silent) {
    if (!state.sid) return Promise.resolve();
    if (!silent) { setStatus('بنحدّث…'); showErr(''); }
    return api({ f: 'get_email_list', offset: 0, sid_token: state.sid }).then(function (d) {
      var list = (d && d.list) || [];
      state.messages = list;
      renderList(list);
      if (!silent) setStatus('آخر تحديث ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
      return list;
    }).catch(function (e) {
      if (!silent) { setStatus(''); showErr('التحديث فشل (' + e.message + '). لو الرسالة «Too many requests» استنى دقيقة وجرب تاني.'); }
    });
  }

  function buildDoc(body, allowImages) {
    var csp = "default-src 'none'; style-src 'unsafe-inline' data:; img-src " + (allowImages ? 'https: http: data:' : 'data:') + "; font-src data:";
    return '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' +
      '<base target="_blank">' +
      '<style>body{font-family:Tahoma,Arial,sans-serif;padding:14px;line-height:1.8;color:#141c26;word-break:break-word;margin:0}' +
      'img{max-width:100%;height:auto}a{color:#16587f}table{max-width:100%}</style></head><body>' + body + '</body></html>';
  }

  function openMessage(id, meta) {
    setStatus('بنفتح الرسالة…');
    api({ f: 'fetch_email', email_id: id, sid_token: state.sid }).then(function (d) {
      $('vsubj').textContent = d.mail_subject || 'رسالة';
      $('vmeta').textContent = (d.mail_from || '') + (d.mail_date ? ' · ' + d.mail_date : '');
      state.showImages = false;
      $('showimg').textContent = 'إظهار الصور';
      $('vframe').srcdoc = buildDoc(d.mail_body || '', false);
      $('viewer').classList.add('on');
      setStatus('');
    }).catch(function (e) {
      setStatus('');
      showErr('مش قادر أفتح الرسالة (' + e.message + ').');
    });
  }

  function deleteBox() {
    if (!state.sid) return;
    setStatus('بنحذف الصندوق…');
    api({ f: 'forget_me', sid_token: state.sid }).then(function () {
      state.sid = null; state.addr = null; state.born = 0; state.messages = [];
      try { localStorage.removeItem(KEY); } catch (e) {}
      paintAddress(); $('addr').value = ''; tickLife();
      $('list').innerHTML = '<p class="empty">الصندوق اتحذف. اضغط «عنوان جديد» لو محتاج واحد تاني.</p>';
      setStatus('اتحذف');
    }).catch(function (e) {
      setStatus('');
      showErr('الحذف فشل (' + e.message + ').');
    });
  }

  function copyAddr() {
    var v = $('addr').value;
    if (!v) return;
    function done() { setStatus('اتنسخ ✓'); setTimeout(function () { setStatus(''); }, 1600); }
    function fallback() { $('addr').select(); try { document.execCommand('copy'); } catch (e) {} done(); }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, fallback);
    else fallback();
  }

  $('copy').addEventListener('click', copyAddr);
  $('refresh').addEventListener('click', function () { refresh(false); });
  $('newaddr').addEventListener('click', newAddress);
  $('del').addEventListener('click', deleteBox);
  $('close').addEventListener('click', function () {
    $('viewer').classList.remove('on');
    $('vframe').srcdoc = '';
  });
  $('showimg').addEventListener('click', function () {
    state.showImages = !state.showImages;
    this.textContent = state.showImages ? 'إخفاء الصور' : 'إظهار الصور';
    var doc = $('vframe').srcdoc;
    var body = doc.replace(/^[\s\S]*<body>/, '').replace(/<\/body>[\s\S]*$/, '');
    $('vframe').srcdoc = buildDoc(body, state.showImages);
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refresh(true);
  });

  (function boot() {
    var saved = load();
    if (saved && saved.sid && saved.addr) {
      state.sid = saved.sid; state.addr = saved.addr; state.born = saved.born || Date.now();
      paintAddress(); tickLife(); refresh(true);
    } else {
      newAddress();
    }
    state.tick = setInterval(tickLife, 1000);
    state.timer = setInterval(function () { if (!document.hidden) refresh(true); }, 15000);
  })();
})();
