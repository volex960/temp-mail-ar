// بريد لحظة — واجهة أمامية لـ Guerrilla Mail API (CORS مفتوح، بدون تسجيل)
(function () {
  'use strict';
  var API = 'https://api.guerrillamail.com/ajax.php';
  var KEY = 'vz_lahza_v1';
  var LIFE_MS = 60 * 60 * 1000;
  var state = { sid: null, addr: null, born: 0, messages: [], open: null, images: false };

  function el(id) { return document.getElementById(id); }
  function setStatus(t) { var n = el('status'); if (n) n.textContent = t || ''; }
  function showErr(t) {
    var n = el('err');
    if (!n) return;
    if (!t) { n.hidden = true; n.textContent = ''; return; }
    n.hidden = false; n.textContent = t;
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

  function paint() {
    var n = el('addr');
    if (n) n.textContent = state.addr || 'جارٍ التجهيز…';
  }

  function tick() {
    var box = el('countdown'), left = el('left');
    if (!box || !left) return;
    if (!state.born) { box.hidden = true; return; }
    var ms = state.born + LIFE_MS - Date.now();
    box.hidden = false;
    if (ms <= 0) { left.textContent = 'انتهى'; return; }
    var m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    left.textContent = m + ':' + (s < 10 ? '0' : '') + s;
  }

  function newAddress() {
    setStatus('جارٍ تجهيز عنوان جديد…');
    showErr('');
    return api({ f: 'get_email_address', lang: 'ar' }).then(function (d) {
      if (!d || !d.email_addr || !d.sid_token) throw new Error('رد غير متوقع من الخدمة');
      state.sid = d.sid_token; state.addr = d.email_addr; state.born = Date.now();
      state.open = null; state.messages = [];
      save(); paint(); tick(); setStatus('');
      render([]);
      return refresh(true);
    }).catch(function (e) {
      setStatus('');
      showErr('مش قادر أجيب عنوان دلوقتي (' + e.message + '). اتأكد من الإنترنت واضغط «عنوان جديد».');
    });
  }

  function render(list) {
    var box = el('list');
    var badge = el('badge');
    if (badge) badge.textContent = String(list.length);
    if (!box) return;
    if (!list.length) {
      box.innerHTML = '<p class="empty">لا توجد رسائل بعد — أي رسالة جديدة على عنوانك هتظهر هنا على طول.</p>';
      return;
    }
    box.innerHTML = '';
    list.forEach(function (m) {
      var unread = String(m.mail_read) === '0';
      var row = document.createElement('div');
      row.className = 'mrow' + (unread ? ' unread' : '') + (state.open === m.mail_id ? ' open' : '');
      var who = document.createElement('div'); who.className = 'who'; who.textContent = m.mail_from || 'مرسل غير معروف';
      var what = document.createElement('div'); what.className = 'what'; what.textContent = m.mail_subject || '(بدون موضوع)';
      var when = document.createElement('div'); when.className = 'when'; when.textContent = m.mail_date || '';
      row.appendChild(who); row.appendChild(what); row.appendChild(when);
      row.addEventListener('click', function () {
        if (state.open === m.mail_id) { state.open = null; render(state.messages); return; }
        state.open = m.mail_id; render(state.messages); openMessage(m);
      });
      box.appendChild(row);
      if (state.open === m.mail_id) box.appendChild(readerShell());
    });
  }

  function readerShell() {
    var wrap = document.createElement('div');
    wrap.className = 'reader';
    wrap.innerHTML = '<div class="reader-in"><div class="reader-top"><div>' +
      '<h2 id="rsubj">جارٍ التحميل…</h2><div class="meta" id="rmeta"></div></div>' +
      '<div class="reader-actions"><button class="ghost" id="rimg" type="button">إظهار الصور</button>' +
      '<button class="ghost" id="rclose" type="button">إغلاق</button></div></div>' +
      '<iframe class="frame" id="rframe" sandbox="" referrerpolicy="no-referrer" title="محتوى الرسالة"></iframe></div>';
    wrap.querySelector('#rclose').addEventListener('click', function () { state.open = null; render(state.messages); });
    wrap.querySelector('#rimg').addEventListener('click', function () {
      state.images = !state.images;
      this.textContent = state.images ? 'إخفاء الصور' : 'إظهار الصور';
      var f = el('rframe');
      if (f && f.dataset.body) f.srcdoc = buildDoc(f.dataset.body, state.images);
    });
    return wrap;
  }

  function buildDoc(body, allowImages) {
    var csp = "default-src 'none'; style-src 'unsafe-inline' data:; img-src " + (allowImages ? 'https: http: data:' : 'data:') + "; font-src data:";
    return '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8">' +
      '<meta http-equiv="Content-Security-Policy" content="' + csp + '">' +
      '<base target="_blank">' +
      '<style>body{font-family:Tahoma,Arial,sans-serif;padding:12px;line-height:1.7;color:#111a24;word-break:break-word;margin:0;font-size:15px}' +
      'img{max-width:100%;height:auto}a{color:#16587f}table{max-width:100%}</style></head><body>' + body + '</body></html>';
  }

  function openMessage(m) {
    api({ f: 'fetch_email', email_id: m.mail_id, sid_token: state.sid }).then(function (d) {
      var subj = el('rsubj'), meta = el('rmeta'), frame = el('rframe');
      if (!subj || !frame) return;
      subj.textContent = d.mail_subject || '(بدون موضوع)';
      if (meta) meta.textContent = (d.mail_from || '') + (d.mail_date ? ' · ' + d.mail_date : '');
      state.images = false;
      var btn = el('rimg'); if (btn) btn.textContent = 'إظهار الصور';
      frame.dataset.body = d.mail_body || '';
      frame.srcdoc = buildDoc(frame.dataset.body, false);
    }).catch(function (e) { showErr('مش قادر أفتح الرسالة (' + e.message + ').'); });
  }

  function refresh(silent) {
    if (!state.sid) return Promise.resolve();
    if (!silent) { setStatus('جارٍ التحديث…'); showErr(''); }
    return api({ f: 'get_email_list', offset: 0, sid_token: state.sid }).then(function (d) {
      state.messages = (d && d.list) || [];
      render(state.messages);
      if (!silent) setStatus('آخر تحديث ' + new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }));
      return state.messages;
    }).catch(function (e) {
      if (!silent) { setStatus(''); showErr('التحديث فشل (' + e.message + ').'); }
    });
  }

  function deleteBox() {
    if (!state.sid) return;
    setStatus('جارٍ حذف الصندوق…');
    api({ f: 'forget_me', sid_token: state.sid }).then(function () {
      state.sid = null; state.addr = null; state.born = 0; state.messages = []; state.open = null;
      try { localStorage.removeItem(KEY); } catch (e) {}
      var n = el('addr'); if (n) n.textContent = '—';
      tick(); render([]); setStatus('اتحذف — اضغط «عنوان جديد» لو محتاج واحد تاني.');
    }).catch(function (e) { setStatus(''); showErr('الحذف فشل (' + e.message + ').'); });
  }

  function copy() {
    var v = (state.addr || '').trim();
    if (!v) { showErr('لسه مفيش عنوان. استنى ثانية أو اضغط «عنوان جديد».'); return; }
    function done() { setStatus('تم نسخ العنوان ✓'); setTimeout(function () { setStatus(''); }, 1800); }
    function fallback() {
      try {
        var node = el('addr'), r = document.createRange();
        r.selectNodeContents(node); var sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(r); document.execCommand('copy');
      } catch (e) {}
      done();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, fallback);
    else fallback();
  }

  function on(id, fn) { var n = el(id); if (n) n.addEventListener('click', fn); }

  on('copy', copy);
  on('refresh', function () { refresh(false); });
  on('newaddr', newAddress);
  on('del', deleteBox);
  on('addr', function () {
    try {
      var r = document.createRange(); r.selectNodeContents(this);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    } catch (e) {}
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(true); });

  function boot() {
    try {
      var saved = load();
      if (saved && saved.sid && saved.addr) {
        state.sid = saved.sid; state.addr = saved.addr; state.born = saved.born || Date.now();
        paint(); tick(); refresh(true);
      } else {
        newAddress();
      }
    } catch (e) {
      showErr('حصل خطأ في التحميل — حدّث الصفحة.');
    }
    setInterval(tick, 1000);
    setInterval(function () { if (!document.hidden) refresh(true); }, 15000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
