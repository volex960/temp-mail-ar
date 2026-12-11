// بريد مؤقت عربي — واجهة أمامية لـ Guerrilla Mail API (بدون تسجيل، CORS مفتوح)
var API = 'https://api.guerrillamail.com/ajax.php';
var KEY = 'vz_tempmail_v1';
var state = { sid: null, addr: null, timer: null, messages: [] };

function $(id) { return document.getElementById(id); }
function setStatus(t) { $('status').textContent = t || ''; }
function showErr(t) { var e = $('err'); if (!t) { e.hidden = true; e.textContent = ''; return; } e.hidden = false; e.textContent = t; }

function api(params) {
  var qs = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  return fetch(API + '?' + qs, { headers: { 'Accept': 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
}

function save() { try { localStorage.setItem(KEY, JSON.stringify({ sid: state.sid, addr: state.addr })); } catch (e) {} }
function load() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }

function newAddress() {
  setStatus('بنجهّز عنوان…');
  return api({ f: 'get_email_address', lang: 'ar', site: location.hostname || 'vizora' })
    .then(function (d) {
      if (!d || !d.email_addr || !d.sid_token) throw new Error('رد غير متوقع من الخدمة');
      state.sid = d.sid_token; state.addr = d.email_addr;
      save(); paintAddress(); setStatus('');
      return refresh(true);
    })
    .catch(function (e) { setStatus(''); showErr('مش قادر أجيب عنوان دلوقتي: ' + e.message + '. جرّب «عنوان جديد».'); });
}

function paintAddress() { $('addr').value = state.addr || ''; }

function refresh(silent) {
  if (!state.sid) return Promise.resolve();
  if (!silent) setStatus('بنحدّث…');
  return api({ f: 'get_email_list', offset: 0, sid_token: state.sid })
    .then(function (d) {
      var list = (d && d.list) || [];
      state.messages = list;
      renderList(list);
      if (!silent) setStatus('آخر تحديث: ' + new Date().toLocaleTimeString('ar-EG'));
      return list;
    })
    .catch(function (e) { if (!silent) setStatus(''); showErr('التحديث فشل: ' + e.message); });
}

function renderList(list) {
  var box = $('list');
  if (!list.length) { box.innerHTML = '<p class="empty">مفيش رسائل لسه. ابعت رسالة على العنوان فوق واضغط «تحديث الصندوق».</p>'; return; }
  box.innerHTML = '';
  list.forEach(function (m) {
    var row = document.createElement('div');
    row.className = 'msg';
    var left = document.createElement('div');
    var from = document.createElement('div'); from.className = 'from'; from.textContent = m.mail_from || 'مرسل غير معروف';
    var subj = document.createElement('div'); subj.className = 'subj'; subj.textContent = m.mail_subject || '(بدون موضوع)';
    left.appendChild(from); left.appendChild(subj);
    var time = document.createElement('div'); time.className = 'time'; time.textContent = m.mail_date || '';
    row.appendChild(left); row.appendChild(time);
    row.onclick = function () { openMessage(m.mail_id); };
    box.appendChild(row);
  });
}

function openMessage(id) {
  setStatus('بنفتح الرسالة…');
  api({ f: 'fetch_email', email_id: id, sid_token: state.sid })
    .then(function (d) {
      $('vsubj').textContent = d.mail_subject || 'رسالة';
      var body = d.mail_body || '';
      var doc = '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><base target="_blank"><style>body{font-family:Tahoma,Arial,sans-serif;padding:14px;line-height:1.7;color:#16202b;word-break:break-word}img{max-width:100%;height:auto}</style></head><body>' + body + '</body></html>';
      $('vframe').srcdoc = doc;
      $('viewer').classList.add('on');
      setStatus('');
    })
    .catch(function (e) { setStatus(''); showErr('مش قادر أفتح الرسالة: ' + e.message); });
}

function deleteBox() {
  if (!state.sid) return;
  setStatus('بنحذف الصندوق…');
  api({ f: 'forget_me', sid_token: state.sid })
    .then(function () {
      state.sid = null; state.addr = null; state.messages = [];
      try { localStorage.removeItem(KEY); } catch (e) {}
      $('addr').value = ''; $('list').innerHTML = '<p class="empty">الصندوق اتحذف. اضغط «عنوان جديد» لو محتاج واحد تاني.</p>';
      setStatus('اتحذف');
    })
    .catch(function (e) { setStatus(''); showErr('الحذف فشل: ' + e.message); });
}

function copyAddr() {
  var v = $('addr').value;
  if (!v) return;
  var done = function () { setStatus('اتنسخ ✓'); setTimeout(function () { setStatus(''); }, 1500); };
  if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(v).then(done, fallback); }
  else fallback();
  function fallback() { $('addr').select(); document.execCommand('copy'); done(); }
}

$('copy').onclick = copyAddr;
$('refresh').onclick = function () { showErr(''); refresh(false); };
$('newaddr').onclick = function () { showErr(''); newAddress(); };
$('del').onclick = function () { showErr(''); deleteBox(); };
$('close').onclick = function () { $('viewer').classList.remove('on'); $('vframe').srcdoc = ''; };

(function boot() {
  var saved = load();
  if (saved && saved.sid && saved.addr) {
    state.sid = saved.sid; state.addr = saved.addr; paintAddress();
    refresh(true);
  } else {
    newAddress();
  }
  state.timer = setInterval(function () { refresh(true); }, 15000);
})();
