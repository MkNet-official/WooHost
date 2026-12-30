export const PANEL_HTML = String.raw`<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>WooHost — پنل هاست ووکامرس</title>
<style>
:root{--bg:#020617;--panel:#0f172a;--card:#111c33;--border:#1e293b;--text:#e2e8f0;--muted:#94a3b8;--blue:#0284c7;--blue2:#38bdf8;--green:#22c55e;--red:#ef4444;--purple:#a78bfa}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font-family:system-ui,'Segoe UI',Tahoma,sans-serif;font-size:14px;line-height:1.6}
a{color:var(--blue2);text-decoration:none}
button,input,select,textarea{font:inherit}
.app{display:flex;min-height:100vh}
.side{width:255px;flex-shrink:0;background:var(--panel);border-left:1px solid var(--border);padding:1.1rem;display:flex;flex-direction:column;gap:.9rem}
.brand{font-size:1.3rem;font-weight:800;background:linear-gradient(90deg,#38bdf8,#a78bfa);-webkit-background-clip:text;color:transparent}
.brand small{display:block;font-size:.68rem;color:var(--muted);-webkit-text-fill-color:var(--muted);font-weight:400}
.section-title{font-size:.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:.05em;margin:.3rem 0}
.site-list{display:flex;flex-direction:column;gap:.3rem;max-height:26vh;overflow:auto}
.site-item{padding:.55rem .65rem;border-radius:9px;border:1px solid transparent;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:.45rem}
.site-item:hover{background:#1e293b}
.site-item.active{background:#0c4a6e55;border-color:#0369a1}
.dot{width:8px;height:8px;border-radius:50%;background:var(--muted);flex-shrink:0}
.dot.on{background:var(--green);box-shadow:0 0 8px var(--green)}
.nav{display:flex;flex-direction:column;gap:.15rem;overflow:auto}
.nav button{display:flex;align-items:center;gap:.6rem;background:none;border:0;color:var(--muted);text-align:right;padding:.5rem .7rem;border-radius:9px;cursor:pointer;width:100%;font-size:.88rem}
.nav button:hover{background:#1e293b;color:var(--text)}
.nav button.active{background:#0c4a6e55;color:var(--blue2);font-weight:600}
.side-foot{margin-top:auto;font-size:.72rem;color:var(--muted);border-top:1px solid var(--border);padding-top:.7rem}
.main{flex:1;min-width:0;padding:1.4rem 1.8rem;max-width:1220px}
.top{display:flex;justify-content:space-between;align-items:center;gap:1rem;margin-bottom:1.2rem;flex-wrap:wrap}
h1{margin:0;font-size:1.35rem}h2{margin:0 0 .8rem;font-size:1.05rem}h3{margin:1rem 0 .5rem;font-size:.95rem}
.sub{color:var(--muted);font-size:.83rem}
.btn{background:var(--blue);color:#fff;border:0;border-radius:9px;padding:.5rem .95rem;cursor:pointer;font-weight:600;display:inline-flex;align-items:center;gap:.4rem;white-space:nowrap}
.btn:hover{background:#0369a1}
.btn.sec{background:#1e293b;color:var(--text);border:1px solid #334155}
.btn.sec:hover{background:#334155}
.btn.danger{background:#7f1d1d;color:#fecaca}
.btn.sm{padding:.32rem .65rem;font-size:.79rem}
.btn:disabled{opacity:.5;cursor:not-allowed}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:.85rem;margin-bottom:1.1rem}
.card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:.95rem}
.card .k{color:var(--muted);font-size:.76rem}
.card .v{font-size:1.2rem;font-weight:700;margin-top:.2rem;word-break:break-all}
.panel{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:1.15rem;margin-bottom:1.1rem}
.row{display:flex;gap:.55rem;align-items:center;flex-wrap:wrap;margin-bottom:.7rem}
.row:last-child{margin-bottom:0}
label{display:block;font-size:.8rem;color:var(--muted);margin:.6rem 0 .3rem}
input,select,textarea{width:100%;background:#020617;border:1px solid #334155;border-radius:9px;padding:.55rem .75rem;color:var(--text);outline:none}
input:focus,select:focus,textarea:focus{border-color:var(--blue2)}
input[type=checkbox]{width:auto;accent-color:var(--blue)}
textarea{font-family:ui-monospace,monospace;font-size:.83rem;dir:ltr;text-align:left}
pre{background:#020617;border:1px solid var(--border);border-radius:9px;padding:.85rem;overflow:auto;max-height:400px;direction:ltr;text-align:left;font-family:ui-monospace,monospace;font-size:.8rem;white-space:pre-wrap;word-break:break-word;color:#cbd5e1}
table{width:100%;border-collapse:collapse;font-size:.83rem}
th,td{text-align:right;padding:.48rem .6rem;border-bottom:1px solid var(--border);vertical-align:middle}
th{color:var(--muted);font-weight:600;font-size:.76rem}
tr:hover td{background:#1e293b55}
.badge{display:inline-block;padding:.14rem .55rem;border-radius:999px;font-size:.72rem;background:#1e293b;color:var(--muted)}
.badge.on{background:#14532d;color:#86efac}.badge.off{background:#334155;color:#cbd5e1}
.badge.warn{background:#78350f;color:#fde68a}
.toast{position:fixed;bottom:1.4rem;left:1.4rem;background:#0f172a;border:1px solid #334155;border-radius:10px;padding:.75rem 1.1rem;box-shadow:0 12px 30px #0008;z-index:99;max-width:420px;display:none}
.toast.ok{border-color:#166534}.toast.err{border-color:#7f1d1d}
.drop{border:2px dashed #334155;border-radius:12px;padding:2rem;text-align:center;cursor:pointer;transition:.2s}
.drop:hover,.drop.over{border-color:var(--blue2);background:#0c4a6e33}
.hidden{display:none!important}
code{background:#1e293b;padding:.1rem .35rem;border-radius:5px;font-size:.82em;dir:ltr;display:inline-block}
hr{border:0;border-top:1px solid var(--border);margin:1.3rem 0}
.two{display:grid;grid-template-columns:1fr 1fr;gap:1.1rem}
@media(max-width:900px){.two{grid-template-columns:1fr}.app{flex-direction:column}.side{width:100%;border-left:0;border-bottom:1px solid var(--border)}.main{padding:1rem}}
</style>
</head>
<body>
<div class="app">
  <aside class="side">
    <div class="brand">WooHost ☁️ cPanel<small>هاست ووکامرس روی Cloudflare</small></div>
    <div>
      <div class="section-title">سایت‌ها</div>
      <div id="siteList" class="site-list"></div>
      <button class="btn sm" style="width:100%;margin-top:.55rem" onclick="showCreate()">+ سایت جدید</button>
    </div>
    <nav class="nav" id="nav">
      <button data-tab="overview" class="active">🏠 نمای کلی</button>
      <button data-tab="deploy">📦 آپلود سورس</button>
      <button data-tab="files">📁 مدیریت فایل‌ها</button>
      <button data-tab="database">🗄️ دیتابیس</button>
      <button data-tab="terminal">⌨️WP-CLI و لاگ‌ها</button>
      <button data-tab="backups">💾 بکاپ‌ها</button>
      <button data-tab="domains">🌐 دامنه و ساب‌دامنه</button>
      <button data-tab="email">✉️ ایمیل و SMTP</button>
      <button data-tab="settings">⚙️ تنظیمات</button>
      <button data-tab="platform">📊 پلتفرم و راهنما</button>
    </nav>
    <div class="side-foot"><a href="/panel/logout">خروج</a> · Workers + R2 · حالت رایگان یا Containers</div>
  </aside>

  <main class="main">
    <div class="top">
      <div><h1 id="pageTitle">نمای کلی</h1><div class="sub" id="pageSub"></div></div>
      <div id="topActions" class="row" style="margin:0"></div>
    </div>
    <div id="content"></div>
  </main>
</div>
<div id="toast" class="toast"></div>

<script>
var state = { sites: [], current: null, tab: 'overview', status: null, overview: null };
var $ = function(s){ return document.querySelector(s); };
var esc = function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); };

function toast(msg, err){
  var t = $('#toast'); t.textContent = msg; t.className = 'toast ' + (err?'err':'ok'); t.style.display='block';
  clearTimeout(window.__tt); window.__tt = setTimeout(function(){ t.style.display='none'; }, 5000);
}
// Pick up ?token= bootstrap (embedded preview where cookies are blocked).
var BOOT_TOKEN = '';
try { BOOT_TOKEN = new URLSearchParams(location.search).get('token') || localStorage.getItem('woohost_token') || ''; } catch(e) {}
if (BOOT_TOKEN) {
  try { localStorage.setItem('woohost_token', BOOT_TOKEN); } catch(e) {}
  try { history.replaceState({}, '', location.pathname); } catch(e) {}
}
async function api(path, opts){
  opts = opts || {};
  if (BOOT_TOKEN) opts.headers = Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + BOOT_TOKEN });
  var r = await fetch('/api/' + path, opts);
  var ct = r.headers.get('content-type') || '';
  var data = ct.includes('json') ? await r.json() : await r.text();
  if (!r.ok) { var m = (data && data.error) ? data.error : ('خطا: ' + r.status); toast(m, true); throw new Error(m); }
  return data;
}
function action(body, opts){
  return api('sites/' + encodeURIComponent(state.current) + '/action', Object.assign({
    method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body)
  }, opts || {}));
}
function siteUrl(){ return location.origin + '/s/' + state.current + '/'; }
function adminUrl(){ return location.origin + '/s/' + state.current + '/wp-admin/'; }
function cur(){ return state.sites.find(function(s){ return s.id === state.current; }) || null; }

async function loadSites(select){
  var d = await api('sites'); state.sites = d.sites;
  if (select !== undefined) state.current = select;
  if (!state.current && state.sites.length) state.current = state.sites[0].id;
  renderSidebar(); await render();
}
async function loadOverview(){ state.overview = await api('overview').catch(function(){return {};}); }
function renderSidebar(){
  $('#siteList').innerHTML = state.sites.map(function(s){
    return '<div class="site-item '+(s.id===state.current?'active':'')+'" onclick="selectSite(\''+s.id+'\')">' +
      '<span class="dot '+(s.lastActiveAt?'on':'')+'"></span>' +
      '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(s.name)+'</span>' +
      '<span class="badge">'+esc(s.phpVersion||'php83')+'</span></div>';
  }).join('') || '<div class="sub" style="padding:.5rem">هنوز سایتی نساخته‌اید</div>';
  document.querySelectorAll('#nav button').forEach(function(b){ b.classList.toggle('active', b.dataset.tab===state.tab); });
}
async function selectSite(id){ state.current=id; state.status=null; renderSidebar(); await render(); }
function setTab(t){ state.tab=t; renderSidebar(); render(); }
document.querySelectorAll('#nav button').forEach(function(b){ b.onclick=function(){ setTab(b.dataset.tab); }; });

var TITLES = { overview:'نمای کلی', deploy:'آپلود سورس ووکامرس', files:'مدیریت فایل‌ها',
  database:'دیتابیس SQLite', terminal:'WP-CLI و لاگ‌ها', backups:'بکاپ‌ها و اسنپ‌شات',
  domains:'دامنه و ساب‌دامنه', email:'ایمیل و SMTP', settings:'تنظیمات سایت',
  platform:'پلتفرم و راهنما' };

async function render(){
  $('#pageTitle').textContent = TITLES[state.tab];
  var s = cur();
  $('#pageSub').textContent = s ? (s.name + '  ·  ' + siteUrl()) : 'برای شروع یک سایت بسازید';
  $('#topActions').innerHTML = s ? ('<a class="btn sec sm" href="'+adminUrl()+'" target="_blank">🔑 وردپرس ادمین</a><a class="btn sm" href="'+siteUrl()+'" target="_blank">↗ باز کردن فروشگاه</a>') : '';
  var c = $('#content');
  if (state.tab === 'platform') return renderPlatform(c);
  if (!s) { c.innerHTML = '<div class="panel"><p>هیچ سایتی وجود ندارد. دکمه «+ سایت جدید» را بزنید تا first-time وردپرس + ووکامرس نصب شود.</p></div>'; return; }
  if (state.tab === 'overview') return renderOverview(c);
  if (state.tab === 'deploy') return renderDeploy(c);
  if (state.tab === 'files') return renderFiles(c);
  if (state.tab === 'database') return renderDatabase(c);
  if (state.tab === 'terminal') return renderTerminal(c);
  if (state.tab === 'backups') return renderBackups(c);
  if (state.tab === 'domains') return renderDomains(c);
  if (state.tab === 'email') return renderEmail(c);
  if (state.tab === 'settings') return renderSettings(c);
}

function fmtSize(n){ if(!n) return '0 B'; var u=['B','KB','MB','GB']; var i=0; while(n>=1024&&i<3){n/=1024;i++;} return n.toFixed(1)+' '+u[i]; }
function fmtDate(t){ return t ? new Date(t).toLocaleString('fa-IR') : '—'; }
function b64encode(str){
  var bytes = new TextEncoder().encode(str), bin='';
  for(var i=0;i<bytes.length;i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}
async function fileToBase64(file){
  return new Promise(function(res,rej){ var r=new FileReader(); r.onload=function(){ res(String(r.result).split(',')[1]); }; r.onerror=rej; r.readAsDataURL(file); });
}

// ============================== OVERVIEW ===================================
async function renderOverview(c){
  c.innerHTML = '<div class="card">در حال خواندن وضعیت سایت…</div>';
  var st = await action({action:'status'}).catch(function(){ return {}; });
  state.status = st; var s = cur(); var running = st.running;
  c.innerHTML =
    '<div class="grid">' +
      '<div class="card"><div class="k">وضعیت کانتینر</div><div class="v"><span class="badge '+(running?'on':'off')+'">'+(running?'در حال اجرا':'خوابیده (صرفه‌جویی)')+'</span></div></div>' +
      '<div class="card"><div class="k">WordPress / WooCommerce</div><div class="v" style="font-size:1.05rem">'+esc(st.wp||'—')+' / '+esc(st.wc||'—')+'</div></div>' +
      '<div class="card"><div class="k">PHP / نسخه انتخابی</div><div class="v" style="font-size:1.05rem">'+esc(st.php||'—')+' <span class="badge">'+esc(s.phpVersion)+'</span></div></div>' +
      '<div class="card"><div class="k">دیتابیس / فضای کل</div><div class="v" style="font-size:1.05rem">'+fmtSize(st.dbSize)+' / '+fmtSize(st.disk)+'</div></div>' +
    '</div>' +
    '<div class="panel"><h2>دستورات سریع</h2><div class="row">' +
      '<button class="btn" onclick="simple(\'start\')">▶ بیدار کردن</button>' +
      '<button class="btn sec" onclick="simple(\'stop\')">⏸ خواباندن + اسنپ‌شات</button>' +
      '<button class="btn sec" onclick="simple(\'snapshot\')">💾 اسنپ‌شات</button>' +
      '<button class="btn sec" onclick="simple(\'backup-r2\')">☁️ بکاپ در R2</button>' +
      '<button class="btn sec" onclick="setTab(\'deploy\')">📦 آپلود سورس</button>' +
      '<button class="btn sec" onclick="setTab(\'terminal\')">⌨️ WP-CLI</button>' +
      '<button class="btn sec" onclick="toggleMaintenance()">'+(s.maintenance?'✅ خروج از تعمیرات':'🔧 حالت تعمیرات')+'</button>' +
    '</div></div>' +
    '<div class="two">' +
      '<div class="panel"><h2>دسترسی‌ها</h2>' +
        '<label>آدرس فروشگاه (پیش‌نمایش)</label><input readonly dir="ltr" value="'+siteUrl()+'">' +
        '<label>پنل ادمین وردپرس</label><input readonly dir="ltr" value="'+adminUrl()+'">' +
        '<label>نام کاربری ادمین</label><input readonly dir="ltr" value="'+esc(s.adminUser)+'">' +
        '<label>رمز عبور ادمین وردپرس</label><div class="row"><input id="adminPass" type="password" readonly dir="ltr" value="'+esc(s.adminPass)+'"><button class="btn sec sm" onclick="var e=$(\'#adminPass\');e.type=e.type===\'password\'?\'text\':\'password\'">👁</button></div>' +
      '</div>' +
      '<div class="panel"><h2>مشخصات میزبانی</h2>' +
        '<table><tbody>' +
          '<tr><th>سایز کانتینر</th><td>'+esc(s.instanceType)+'</td></tr>' +
          '<tr><th>نسخه PHP</th><td>'+esc(s.phpVersion)+'</td></tr>' +
          '<tr><th>پایگاه داده</th><td>SQLite (فایل)</td></tr>' +
          '<tr><th>بکاپ خودکار R2</th><td>'+(s.autoBackup?'فعال':'غیرفعال')+'</td></tr>' +
          '<tr><th>آخرین اسنپ‌شات</th><td>'+fmtDate(s.snapshotAt)+'</td></tr>' +
          '<tr><th>دامنه اختصاصی</th><td>'+s.domains.length+' عدد</td></tr>' +
          '<tr><th>ساب‌دامنه</th><td>'+s.subdomains.length+' عدد</td></tr>' +
          '<tr><th>حالت تعمیرات</th><td>'+(s.maintenance?'<span class="badge warn">فعال</span>':'غیرفعال')+'</td></tr>' +
        '</tbody></table></div>' +
    '</div>';
}
async function simple(act){
  toast('در حال اجرای '+act+'…');
  await action({action:act});
  toast(act==='backup-r2' ? 'بکاپ کامل در R2 ذخیره شد ☁️' : 'عملیات با موفقیت انجام شد ✓');
  await loadSites();
}
async function toggleMaintenance(){
  var v = !cur().maintenance;
  await action({action:'maintenance', enabled:v});
  toast(v?'حالت تعمیرات فعال شد':'حالت تعمیرات خاموش شد');
  await loadSites();
}

// ============================== DEPLOY =====================================
function renderDeploy(c){
  c.innerHTML =
    '<div class="panel"><h2>آپلود سورس پروژه ووکامرس</h2>' +
      '<p class="sub">فایل <b>.zip</b> ریشهٔ پروژه وردپرس را انتخاب کنید (پوشه‌های <code>wp-content</code> و <code>wp-includes</code> باید در ریشهٔ زیپ باشند). ' +
      'پیش از استقرار، <b>به‌صورت خودکار یک بکاپ کامل در R2</b> گرفته می‌شود. <code>wp-config.php</code>، دیتابیس و آپلودها محفوظ می‌مانند و WooCommerce فعال می‌شود.</p>' +
      '<div id="drop" class="drop"><div style="font-size:2rem">📦</div><div>فایل ZIP را رها کنید یا کلیک کنید</div><div class="sub">حداکثر ۴۵ مگابایت</div></div>' +
      '<input id="zipInput" type="file" accept=".zip" class="hidden"><div id="deployOut"></div></div>' +
    '<div class="panel"><h2>بازیابی از آرشیو کامل بکاپ</h2>' +
      '<p class="sub">اگر فایل بکاپ کامل (<code>-backup.zip</code>) دارید، می‌توانید تمام سایت شامل دیتابیس و تنظیمات را با آن بازگردانید.</p>' +
      '<input id="restoreZip" type="file" accept=".zip"> ' +
      '<div class="row" style="margin-top:.7rem"><button class="btn sec" onclick="uploadRestoreZip()">♻️ بازیابی کامل از ZIP</button></div>' +
      '<div id="restoreOut"></div></div>';
  var drop=$('#drop'), input=$('#zipInput');
  drop.onclick=function(){ input.click(); };
  drop.ondragover=function(e){e.preventDefault();drop.classList.add('over');};
  drop.ondragleave=function(){drop.classList.remove('over');};
  drop.ondrop=function(e){e.preventDefault();drop.classList.remove('over');if(e.dataTransfer.files[0]) uploadSourceZip(e.dataTransfer.files[0]);};
  input.onchange=function(){ if(input.files[0]) uploadSourceZip(input.files[0]); };
}
async function uploadSourceZip(file){
  if(!file.name.toLowerCase().endsWith('.zip')) return toast('فایل باید .zip باشد',true);
  if(file.size>45*1024*1024) return toast('حجم فایل بیش از ۴۵ مگابایت است',true);
  var out=$('#deployOut'); out.innerHTML='<pre>در حال خواندن فایل…</pre>';
  var b64=await fileToBase64(file);
  out.innerHTML='<pre>در حال استقرار… (بکاپ R2 + کپی فایل‌ها + فعال‌سازی ووکامرس)</pre>';
  try{
    var res=await action({action:'deploy', zipBase64:b64});
    out.innerHTML='<pre>'+esc(res.output||'اوکی')+'</pre>';
    toast('سورس با موفقیت مستقر شد ✓');
    await action({action:'snapshot'}).catch(function(){});
  }catch(e){ out.innerHTML='<pre>خطا: '+esc(e.message)+'</pre>'; }
}
async function uploadRestoreZip(){
  var f=$('#restoreZip').files[0]; if(!f) return toast('فایلی انتخاب کنید',true);
  if(!confirm('تمام فایل‌ها و دیتابیس فعلی با محتوای این بکاپ جایگزین می‌شود. ادامه؟')) return;
  $('#restoreOut').innerHTML='<pre>در حال بازیابی کامل…</pre>';
  var b64=await fileToBase64(f);
  var res=await action({action:'import-archive', zipBase64:b64});
  $('#restoreOut').innerHTML='<pre>'+esc(res.output||'بازیابی انجام شد ✓')+'</pre>';
  toast('بازیابی کامل انجام شد ✓'); await loadSites();
}

// ============================== FILES ======================================
var filesPath='';
async function renderFiles(c){
  c.innerHTML =
    '<div class="panel"><h2>مدیریت فایل‌ها</h2>' +
      '<div class="row"><button class="btn sec sm" onclick="navUp()">↑ بالا</button>' +
      '<input id="pathInput" style="flex:1;direction:ltr;text-align:left" value="'+esc(filesPath)+'" placeholder="مسیر نسبی، مثلاً wp-content/plugins">' +
      '<button class="btn sm" onclick="gotoPath()">برو</button>' +
      '<button class="btn sec sm" onclick="newFolder()">+ پوشه</button>' +
      '<button class="btn sec sm" onclick="newFile()">+ فایل</button>' +
      '<button class="btn sec sm" onclick="$(\'#upFile\').click()">⬆ آپلود</button>' +
      '<input id="upFile" type="file" multiple class="hidden"></div>' +
      '<div id="fileList">در حال بارگذاری…</div>' +
      '<div id="editor" class="hidden" style="margin-top:1rem"><h3 id="edTitle"></h3>' +
      '<textarea id="edText" style="min-height:260px"></textarea>' +
      '<div class="row" style="margin-top:.6rem"><button class="btn" onclick="saveFile()">ذخیره</button>' +
      '<button class="btn sec" onclick="$(\'#editor\').classList.add(\'hidden\')">انصراف</button></div></div>' +
    '</div>';
  $('#pathInput').onkeydown=function(e){ if(e.key==='Enter') gotoPath(); };
  $('#upFile').onchange=function(){ Array.from(this.files).forEach(uploadSingleFile); this.value=''; };
  await loadFiles();
}
function joinPath(name){ return filesPath ? filesPath+'/'+name : name; }
async function loadFiles(){
  var res=await action({action:'files', path:filesPath});
  if(res.error) return toast(res.error,true);
  $('#pathInput').value=filesPath;
  var rows=(res.entries||[]).map(function(e){
    var p=joinPath(e.name);
    return '<tr><td>'+(e.type==='dir'?'📁':'📄')+' <a href="javascript:void(0)" onclick="'+(e.type==='dir'?'openDir':'editFile')+'(\''+esc(p)+'\')">'+esc(e.name)+'</a></td>' +
      '<td>'+(e.type==='dir'?'پوشه':fmtSize(e.size))+'</td><td dir="ltr" style="text-align:right">'+esc(e.perm||'')+'</td>' +
      '<td>'+fmtDate(e.mtime*1000)+'</td>' +
      '<td><div class="row" style="margin:0;gap:.3rem">' +
        (e.type==='file'?'<button class="btn sec sm" onclick="downloadFile(\''+esc(p)+'\')">⬇</button>':'') +
        '<button class="btn sec sm" onclick="renameEntry(\''+esc(p)+'\')">✏️</button>' +
        '<button class="btn sec sm" onclick="chmodEntry(\''+esc(p)+'\')">🔒</button>' +
        '<button class="btn danger sm" onclick="delFile(\''+esc(p)+'\')">🗑</button>' +
      '</div></td></tr>';
  }).join('');
  $('#fileList').innerHTML='<table><thead><tr><th>نام</th><th>حجم</th><th>مجوز</th><th>تغییر</th><th>عملیات</th></tr></thead><tbody>'+rows+'</tbody></table>';
}
function gotoPath(){ filesPath=$('#pathInput').value.trim().replace(/^\/+|\/+$/g,''); loadFiles(); }
function navUp(){ filesPath=filesPath.split('/').slice(0,-1).join('/'); loadFiles(); }
function openDir(p){ filesPath=p; loadFiles(); }
async function newFolder(){
  var n=prompt('نام پوشه جدید:'); if(!n) return;
  await action({action:'mkdir', path:joinPath(n.trim())}); toast('پوشه ساخته شد ✓'); loadFiles();
}
async function newFile(){
  var p=prompt('مسیر فایل جدید (نسبی):', joinPath('note.txt')); if(!p) return;
  $('#edTitle').textContent='فایل جدید: '+p; $('#edText').value=''; $('#editor').dataset.path=p; $('#editor').classList.remove('hidden');
}
async function editFile(p){
  var res=await action({action:'file', path:p});
  if(res.content==='__TOO_LARGE__') return toast('فایل بزرگتر از ۵۰۰ کیلوبایت است； آن را دانلود و ویرایش کنید',true);
  $('#edTitle').textContent='ویرایش: '+p; $('#edText').value=res.content||''; $('#editor').dataset.path=p; $('#editor').classList.remove('hidden');
}
async function saveFile(){
  var p=$('#editor').dataset.path;
  await action({action:'file', path:p, contentBase64:b64encode($('#edText').value)});
  toast('فایل ذخیره شد ✓'); loadFiles();
}
async function uploadSingleFile(file){
  var p=joinPath(file.name); var b64=await fileToBase64(file);
  await action({action:'file', path:p, contentBase64:b64}); toast(file.name+' آپلود شد ✓'); loadFiles();
}
function downloadFile(p){
  var a=document.createElement('a');
  a.href='/api/sites/'+encodeURIComponent(state.current)+'/action?action=file&download=1&path='+encodeURIComponent(p);
  a.click();
}
async function renameEntry(p){
  var to=prompt('مسیر جدید:', p); if(!to||to===p) return;
  await action({action:'rename', from:p, to:to.trim()}); toast('تغییر نام شد ✓'); loadFiles();
}
async function chmodEntry(p){
  var mode=prompt('مجوز عددی (مثلاً 644 برای فایل یا 755 برای پوشه):','644'); if(!mode) return;
  await action({action:'chmod', path:p, mode:mode.trim()}); toast('مجوز تغییر یافت ✓'); loadFiles();
}
async function delFile(p){
  if(!confirm('حذف "'+p+'"؟')) return;
  await action({action:'file', path:p, remove:true}); toast('حذف شد'); loadFiles();
}

// ============================== DATABASE ==================================
async function renderDatabase(c){
  var st = state.status || await action({action:'status'}).catch(function(){return {};}); state.status=st;
  c.innerHTML =
    '<div class="panel"><h2>مرورگر دیتابیس SQLite</h2>' +
      '<p class="sub">فایل دیتابیس: <code>wp-content/database/.ht.sqlite</code> · حجم فعلی: <b>'+fmtSize(st.dbSize)+'</b></p>' +
      '<div class="row"><button class="btn sec sm" onclick="exportSql()">⬇ دانلود فایل SQL</button>' +
      '<button class="btn sec sm" onclick="$(\'#sqlImport\').click()">⬆ ایمپورت SQLite</button>' +
      '<button class="btn sm" onclick="$(\'#mysqlImport\').click()">🔄 ایمپورت دامپ MySQL (تبدیل خودکار)</button>' +
      '<button class="btn sec sm" onclick="loadTables()">🔄 بروزرسانی جداول</button>' +
      '<input id="sqlImport" type="file" accept=".sql" class="hidden">' +
      '<input id="mysqlImport" type="file" accept=".sql,.txt" class="hidden"></div>' +
      '<div id="tableList"><div class="sub">در حال بارگذاری جداول…</div></div>' +
      '<div id="mysqlOut"></div></div>' +
    '<div class="panel"><h2>جستجو و جایگزینی دامنه (Migration)</h2>' +
      '<p class="sub">پس از انتقال سایت از دامنهٔ قدیمی، آدرس‌ها را حتی داخل داده‌های سریالایزهٔ وردپرس و ووکامرس به‌درستی جایگزین می‌کند.</p>' +
      '<div class="two"><div><label>دامنه قدیمی</label><input id="srFrom" dir="ltr" placeholder="https://oldshop.com"></div>' +
      '<div><label>دامنه جدید</label><input id="srTo" dir="ltr" placeholder="https://newshop.ir"></div></div>' +
      '<div class="row" style="margin-top:.6rem"><button class="btn" onclick="runSearchReplace()">🔁 اجرای جایگزینی</button></div>' +
      '<div id="srOut"></div></div>' +
    '<div class="panel"><h2>اجرای کوئری SQL</h2>' +
      '<textarea id="sqlText" rows="4">SELECT option_name, option_value FROM wp_options WHERE option_name IN (\'home\',\'siteurl\',\'woocommerce_currency\');</textarea>' +
      '<div class="row" style="margin-top:.6rem"><button class="btn" onclick="runSql()">▶ اجرا</button>' +
      '<button class="btn sec sm" onclick="$(\'#sqlText\').value=\'SELECT COUNT(*) AS orders FROM wp_posts WHERE post_type=\\\'shop_order\\\';\'">تعداد سفارشات</button></div>' +
      '<div id="sqlOut"></div></div>';
  $('#sqlImport').onchange=function(){ if(this.files[0]) importSql(this.files[0]); this.value=''; };
  $('#mysqlImport').onchange=function(){ if(this.files[0]) importMysqlDump(this.files[0]); this.value=''; };
  await loadTables();
}
async function importMysqlDump(file){
  var url=prompt('دامنهٔ جدید سایت را وارد کنید (برای جایگزینی siteurl/home، یا خالی بگذارید):', location.origin + '/s/' + state.current);
  if(url===null) return;
  if(!confirm('دامپ MySQL «'+file.name+'» به SQLite تبدیل و جایگزین دیتابیس فعلی می‌شود. پیش از آن بکاپ R2 گرفته می‌شود. ادامه؟')) return;
  $('#mysqlOut').innerHTML='<pre>در حال خواندن و تبدیل دامپ MySQL…</pre>';
  var sql=await file.text();
  try{
    var res=await action({action:'db-import-mysql', sql:sql, siteUrl:(url||'').trim()});
    $('#mysqlOut').innerHTML='<pre>'+esc((res.output||'')+(res.ok?'\n✓ تبدیل و ایمپورت کامل شد':''))+'</pre>';
    toast(res.ok?'دامپ MySQL با موفقیت تبدیل و وارد شد ✓':'خطا در تبدیل دامپ',!res.ok);
    loadTables();
  }catch(e){ $('#mysqlOut').innerHTML='<pre>خطا: '+esc(e.message)+'</pre>'; }
}
async function runSearchReplace(){
  var from=$('#srFrom').value.trim(), to=$('#srTo').value.trim();
  if(!from||!to) return toast('هر دو دامنه را وارد کنید',true);
  $('#srOut').innerHTML='<pre>در حال جایگزینی…</pre>';
  var res=await action({action:'search-replace', from:from, to:to});
  $('#srOut').innerHTML='<pre>'+esc(res.output||'')+'</pre>';
  toast(res.ok?'جایگزینی با موفقیت انجام شد ✓':'خطا در جایگزینی',!res.ok);
}
async function loadTables(){
  var res=await action({action:'db-tables'});
  var rows=(res.tables||[]).map(function(t){
    return '<tr><td><a href="javascript:void(0)" onclick="browseTable(\''+esc(t.name)+'\')">'+esc(t.name)+'</a></td><td>'+t.rows+'</td></tr>';
  }).join('');
  $('#tableList').innerHTML='<table><thead><tr><th>جدول</th><th>تعداد ردیف</th></tr></thead><tbody>'+rows+'</tbody></table>';
}
function browseTable(name){ $('#sqlText').value='SELECT * FROM "'+name.replace(/"/g,'""')+'" LIMIT 50;'; runSql(); }
async function runSql(){
  var sql=$('#sqlText').value.trim(); if(!sql) return;
  $('#sqlOut').innerHTML='<pre>در حال اجرا…</pre>';
  var res=await action({action:'db-query', sql:sql});
  if(res.error) return $('#sqlOut').innerHTML='<pre style="color:#f87171">'+esc(res.error)+'</pre>';
  var cols=res.columns||[], rows=res.rows||[];
  if(!rows.length) return $('#sqlOut').innerHTML='<div class="sub">نتیجه‌ای یافت نشد ('+res.count+' ردیف)</div>';
  $('#sqlOut').innerHTML='<div class="sub" style="margin-bottom:.5rem">'+res.count+' ردیف (نمایش حداکثر ۲۰۰)</div>'+
    '<table><thead><tr>'+cols.map(function(col){return '<th dir="ltr" style="text-align:right">'+esc(col)+'</th>';}).join('')+'</tr></thead><tbody>'+
    rows.map(function(r){ return '<tr>'+cols.map(function(col){return '<td style="max-width:260px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="'+esc(r[col])+'">'+esc(r[col])+'</td>';}).join('')+'</tr>'; }).join('')+
    '</tbody></table>';
  loadTables();
}
function exportSql(){
  var a=document.createElement('a'); a.href='/api/sites/'+encodeURIComponent(state.current)+'/action?action=db-export'; a.click();
}
async function importSql(file){
  if(!confirm('کوئری‌های فایل SQL روی دیتابیس فعلی اجرا می‌شود (پیش از آن بکاپ R2 گرفته می‌شود). ادامه؟')) return;
  var sql=await file.text();
  var res=await action({action:'db-import', sql:sql});
  toast(res.ok?'ایمپورت SQL با موفقیت انجام شد ✓':('خطا: '+res.output));
  loadTables();
}

// ============================== TERMINAL ===================================
function renderTerminal(c){
  c.innerHTML =
    '<div class="panel"><h2>ترمینال WP-CLI</h2><p class="sub">دستورات مستقیماً داخل کانتینر اجرا می‌شوند؛ <code>wp</code> به ابتدای دستور اضافه می‌شود.</p>' +
      '<div class="row">' +
        '<button class="btn sec sm" onclick="quickWp(\'plugin list\')">📦 پلاگین‌ها</button>' +
        '<button class="btn sec sm" onclick="quickWp(\'theme list\')">🎨 قالب‌ها</button>' +
        '<button class="btn sec sm" onclick="quickWp(\'core update\')">⬆ آپدیت WP</button>' +
        '<button class="btn sec sm" onclick="quickWp(\'plugin update --all\')">⬆ آپدیت پلاگین‌ها</button>' +
        '<button class="btn sec sm" onclick="quickWp(\'cache flush\')">🧹 فلش کش</button>' +
        '<button class="btn sec sm" onclick="quickWp(\'user list\')">👤 کاربران</button>' +
        '<button class="btn sec sm" onclick="quickWp(\'cron event list\')">⏰ کرون</button>' +
      '</div>' +
      '<div class="row"><input id="wpCmd" style="flex:1;direction:ltr;text-align:left" placeholder="plugin install woocommerce --activate" onkeydown="if(event.key===\'Enter\')runWp()">' +
      '<button class="btn" onclick="runWp()">اجرا</button></div>' +
      '<pre id="wpOut">%</pre></div>' +
    '<div class="panel"><h2>لاگ‌های سرور</h2><div class="row"><button class="btn sec sm" onclick="loadLogs()">🔄 خواندن لاگ‌ها</button></div><pre id="logsOut">برای خواندن لاگ‌ها دکمه را بزنید…</pre></div>';
}
async function runWp(){
  var cmd=$('#wpCmd').value.trim(); if(!cmd) return;
  $('#wpOut').textContent='$ wp '+cmd+'\nدر حال اجرا…';
  var args=cmd.match(/(?:[^\s"]+|"[^"]*")+/g).map(function(a){ return a.replace(/^"|"$/g,''); });
  try{
    var res=await action({action:'command', wp:args});
    $('#wpOut').textContent='$ wp '+cmd+'\n\n'+(res.stdout||'')+(res.stderr?'\n'+res.stderr:'')+'\n[exit: '+res.exitCode+']';
  }catch(e){ $('#wpOut').textContent='خطا: '+e.message; }
}
function quickWp(cmd){ $('#wpCmd').value=cmd; runWp(); }
async function loadLogs(){
  $('#logsOut').textContent='در حال خواندن…';
  var res=await action({action:'logs'}); $('#logsOut').textContent=res.output||'(خالی)';
}

// ============================== BACKUPS ====================================
async function renderBackups(c){
  c.innerHTML =
    '<div class="panel"><h2>☁️ بکاپ‌های بلندمدت R2</h2>' +
      '<p class="sub">آرشیو کامل شامل فایل‌ها، <code>wp-config.php</code> و دیتابیس SQLite. هر شب ساعت ۰۳:۰۰ UTC به‌صورت خودکار ساخته می‌شود و تا ۳۰ نسخه نگهداری می‌شود (برخلاف اسنپ‌شات که ۳۰ روز اعتبار دارد).</p>' +
      '<div class="row"><button class="btn" onclick="createR2Backup()">☁️ بکاپ جدید در R2</button>' +
      '<button class="btn sec" onclick="downloadLiveBackup()">⬇ دانلود بکاپ زنده (ZIP)</button></div>' +
      '<div id="r2List">در حال بارگذاری…</div></div>' +
    '<div class="panel"><h2>💾 اسنپ‌شات‌های کانتینر (بازیابی سریع)</h2>' +
      '<p class="sub">برای بیدار/خواباندن سریع کانتینر استفاده می‌شود و قبل از هر خواب خودکار ساخته می‌شود.</p>' +
      '<div class="row"><button class="btn sec" onclick="simple(\'snapshot\')">💾 اسنپ‌شات دستی</button></div>' +
      '<div id="snapList">در حال بارگذاری…</div></div>';
  var base='sites/'+encodeURIComponent(state.current);
  var d=await api(base+'/backups');
  renderR2(d.backups||[]);
  var s=await api(base+'/snapshots');
  renderSnaps(s.snapshots||[]);
}
function renderR2(list){
  var rows=list.map(function(b){
    return '<tr><td>'+esc(b.name)+' <span class="badge">'+esc(b.kind)+'</span></td><td>'+fmtSize(b.size)+'</td><td>'+fmtDate(b.createdAt)+'</td>' +
      '<td><div class="row" style="margin:0;gap:.3rem">' +
        '<button class="btn sec sm" onclick="restoreR2(\''+esc(b.key)+'\')">♻️ بازیابی</button>' +
        '<a class="btn sec sm" href="/api/sites/'+encodeURIComponent(state.current)+'/action?action=download-r2&key='+encodeURIComponent(b.key)+'">⬇</a>' +
        '<button class="btn danger sm" onclick="delR2(\''+esc(b.id)+'\')">🗑</button>' +
      '</div></td></tr>';
  }).join('');
  $('#r2List').innerHTML=rows?'<table><thead><tr><th>نام / نوع</th><th>حجم</th><th>زمان</th><th>عملیات</th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="sub">هنوز بکاپ R2 وجود ندارد.</div>';
}
function renderSnaps(list){
  var rows=list.map(function(s){
    return '<tr><td>'+esc(s.name)+'</td><td>'+fmtSize(s.size)+'</td><td>'+fmtDate(s.createdAt)+'</td>' +
      '<td><button class="btn sec sm" onclick="restoreSnap(\''+esc(s.snapshotId)+'\')">♻️ بازیابی</button></td></tr>';
  }).join('');
  $('#snapList').innerHTML=rows?'<table><thead><tr><th>نام</th><th>حجم</th><th>زمان</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="sub">هنوز اسنپ‌شاتی ثبت نشده است.</div>';
}
async function createR2Backup(){ toast('در حال ساخت بکاپ کامل در R2…'); await action({action:'backup-r2'}); toast('بکاپ در R2 ذخیره شد ☁️'); renderBackups($('#content')); }
function downloadLiveBackup(){ var a=document.createElement('a'); a.href='/api/sites/'+encodeURIComponent(state.current)+'/action?action=export'; a.click(); }
async function restoreR2(key){
  if(!confirm('تمام فایل‌ها و دیتابیس فعلی با این بکاپ جایگزین می‌شود. ادامه؟')) return;
  toast('در حال بازیابی از R2…');
  await action({action:'restore-r2', key:key});
  toast('بازیابی کامل از R2 انجام شد ✓'); await loadSites();
}
async function delR2(id){ if(!confirm('این بکاپ R2 حذف شود؟')) return; await api('sites/'+encodeURIComponent(state.current)+'/backups/'+id,{method:'DELETE'}); toast('حذف شد'); renderBackups($('#content')); }
async function restoreSnap(id){
  if(!confirm('تغییرات بعد از این اسنپ‌شات از بین می‌رود. بازیابی شود؟')) return;
  toast('در حال بازیابی…'); await action({action:'restore', snapshotId:id}); toast('بازیابی شد ✓'); await loadSites();
}

// ============================== DOMAINS ====================================
function renderDomains(c){
  var s=cur();
  c.innerHTML =
    '<div class="panel"><h2>آدرس‌های دسترسی</h2>' +
      '<label>آدرس پیش‌نمایش (همیشه فعال)</label>' +
      '<div class="row"><input readonly dir="ltr" style="flex:1" value="'+siteUrl()+'"><button class="btn sec sm" onclick="copyText(\''+siteUrl()+'\')">کپی</button></div>' +
      '<p class="sub" style="margin-top:.8rem">برای دسترسی مستقیم با دامنه اختصاصی یا ساب‌دامنه، رکورد DNS را طبق جدول زیر تنظیم کنید. Cloudflare به‌صورت خودکار SSL رایگان صادر می‌کند.</p>' +
      '<table><thead><tr><th> نوع رکورد</th><th>نام / Host</th><th>مقدار / Target</th></tr></thead><tbody>' +
      '<tr><td>A / CNAME</td><td dir="ltr" style="text-align:right">shop.example.com</td><td dir="ltr" style="text-align:right">'+esc(state.overview?.workerHost||location.host)+'</td></tr>' +
      (state.overview?.rootDomain ? '<tr><td>رکورد Wildcard</td><td dir="ltr" style="text-align:right">*.'+esc(state.overview.rootDomain)+'</td><td dir="ltr" style="text-align:right">'+esc(state.overview.workerHost||location.host)+'</td></tr>' : '') +
      '</tbody></table>' +
      '<p class="sub">سپس دامنه را در <b>Workers & Pages → woohost → Settings → Domains & Routes</b> اضافه کنید.</p></div>' +
    '<div class="two">' +
      '<div class="panel"><h2>دامنه‌های اختصاصی</h2>' +
        '<div class="row"><input id="newDomain" style="flex:1;direction:ltr;text-align:left" placeholder="shop.example.com"><button class="btn" onclick="addDomain()">+ افزودن</button></div>' +
        '<div id="domainList"></div></div>' +
      '<div class="panel"><h2>ساب‌دامنه‌ها (cPanel-style)</h2>' +
        '<p class="sub">'+(state.overview?.rootDomain ? 'آدرس نهایی: <code>'+esc(state.overview.rootDomain)+'</code>' : 'برای فعال‌سازی، متغیر <code>ROOT_DOMAIN</code> را در wrangler.jsonc تنظیم کنید')+'</p>' +
        '<div class="row"><input id="newSub" style="flex:1;direction:ltr;text-align:left" placeholder="mystore"><button class="btn" onclick="addSubdomain()">+ افزودن</button></div>' +
        '<div id="subList"></div></div>' +
    '</div>';
  showDomains(s.domains); showSubs(s.subdomains);
}
function showDomains(list){
  var rows=(list||[]).map(function(d){return '<tr><td dir="ltr" style="text-align:right">'+esc(d)+'</td><td><button class="btn danger sm" onclick="removeDomain(\''+esc(d)+'\')">حذف</button></td></tr>';}).join('');
  $('#domainList').innerHTML=rows?'<table><thead><tr><th>دامنه</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="sub">دامنه‌ای اضافه نشده است.</div>';
}
function showSubs(list){
  var rows=(list||[]).map(function(d){
    var url=(state.overview?.rootDomain?'https://'+esc(d)+'.'+esc(state.overview.rootDomain):esc(d)+'.<ROOT_DOMAIN>');
    return '<tr><td dir="ltr" style="text-align:right">'+url+'</td><td><button class="btn danger sm" onclick="removeSub(\''+esc(d)+'\')">حذف</button></td></tr>';
  }).join('');
  $('#subList').innerHTML=rows?'<table><thead><tr><th>ساب‌دامنه</th><th></th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="sub">ساب‌دامنه‌ای اضافه نشده است.</div>';
}
async function addDomain(){
  var d=$('#newDomain').value.trim().toLowerCase(); if(!d) return;
  var s=cur(); s.domains.push(d);
  await api('sites/'+encodeURIComponent(state.current),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({domains:s.domains})});
  toast('دامنه اضافه شد ✓'); showDomains(s.domains);
}
async function removeDomain(d){ var s=cur(); s.domains=s.domains.filter(function(x){return x!==d;}); await saveDomains(s); }
async function addSubdomain(){
  var d=$('#newSub').value.trim().toLowerCase(); if(!d) return;
  var s=cur(); s.subdomains.push(d);
  await api('sites/'+encodeURIComponent(state.current),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({subdomains:s.subdomains})});
  toast('ساب‌دامنه اضافه شد ✓'); showSubs(s.subdomains);
}
async function removeSub(d){ var s=cur(); s.subdomains=s.subdomains.filter(function(x){return x!==d;}); await saveSubs(s); }
async function saveDomains(s){ await api('sites/'+encodeURIComponent(state.current),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({domains:s.domains})}); toast('ذخیره شد'); showDomains(s.domains); }
async function saveSubs(s){ await api('sites/'+encodeURIComponent(state.current),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({subdomains:s.subdomains})}); toast('ذخیره شد'); showSubs(s.subdomains); }
function copyText(t){ navigator.clipboard.writeText(t); toast('کپی شد ✓'); }

// ============================== EMAIL / SMTP ==============================
function renderEmail(c){
  var s=cur(), m=s.smtp||{};
  c.innerHTML =
    '<div class="panel"><h2>ایمیل تراکنشی ووکامرس (SMTP)</h2>' +
      '<p class="sub">برای ارسال ایمیل سفارش، بازیابی رمز و اعلانات ووکامرس، تنظیمات SMTP را وارد کنید. یک Mu-Plugin اختصاصی، <code>wp_mail</code> را به این سرور متصل می‌کند.</p>' +
      '<label><input type="checkbox" id="smtpOn" '+(m.enabled?'checked':'')+'> فعال‌سازی SMTP</label>' +
      '<div class="two">' +
        '<div><label>هست SMTP</label><input id="smtpHost" dir="ltr" value="'+esc(m.host||'')+'" placeholder="smtp.example.com"></div>' +
        '<div><label>پورت</label><input id="smtpPort" type="number" dir="ltr" value="'+esc(m.port||587)+'"></div>' +
      '</div>' +
      '<div class="two">' +
        '<div><label>نام کاربری</label><input id="smtpUser" dir="ltr" value="'+esc(m.user||'')+'"></div>' +
        '<div><label>رمز عبور / App Password</label><input id="smtpPass" type="password" dir="ltr" value="'+esc(m.pass||'')+'"></div>' +
      '</div>' +
      '<div class="two">' +
        '<div><label>رمزنگاری</label><select id="smtpSecure">' +
          ['tls','ssl','none'].map(function(v){return '<option value="'+v+'" '+((m.secure||'tls')===v?'selected':'')+'>'+v.toUpperCase()+'</option>';}).join('')+'</select></div>' +
        '<div><label>فرستنده (From)</label><input id="smtpFrom" dir="ltr" value="'+esc(m.from||'')+'" placeholder="orders@shop.com"></div>' +
      '</div>' +
      '<label>نام فرستنده</label><input id="smtpFromName" value="'+esc(m.fromName||'')+'" placeholder="فروشگاه من">' +
      '<div class="row" style="margin-top:1rem"><button class="btn" onclick="saveSmtp()">💾 ذخیره تنظیمات</button>' +
      '<input id="testMail" style="flex:1;direction:ltr;text-align:left" placeholder="test@example.com"><button class="btn sec" onclick="sendTestMail()">✉️ ارسال ایمیل تستی</button></div></div>' +
    '<div class="panel"><h2>Cloudflare Email Routing (رایگان)</h2>' +
      '<p class="sub">برای دریافت ایمیل‌های <code>@yourdomain.com</code> و هدایت آن‌ها به جیمیل، در داشبورد کلادفلر بخش <b>Email → Email Routing</b> را فعال کنید. ' +
      'برای ارسال ایمیل خروجی حتماً از SMTP بالا (مثلاً Gmail App Password، Resend، Mailgun یا Brevo) استفاده نمایید، چون Cloudflare Email Routing فقط دریافت ایمیل دارد.</p></div>';
}
async function saveSmtp(){
  var cfg={ enabled:$('#smtpOn').checked, host:$('#smtpHost').value.trim(), port:Number($('#smtpPort').value)||587,
    user:$('#smtpUser').value.trim(), pass:$('#smtpPass').value, secure:$('#smtpSecure').value,
    from:$('#smtpFrom').value.trim(), fromName:$('#smtpFromName').value.trim() };
  var s=cur(); s.smtp=cfg;
  await api('sites/'+encodeURIComponent(state.current),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({smtp:cfg})});
  toast('تنظیمات SMTP ذخیره شد ✓'); await loadSites();
}
async function sendTestMail(){
  var to=$('#testMail').value.trim(); if(!to) return toast('ایمیل مقصد را وارد کنید',true);
  if (!cur().smtp?.enabled) await saveSmtp();
  toast('در حال ارسال…'); var res=await action({action:'smtp-test', to:to});
  toast(res.ok?'ایمیل تستی ارسال شد ✓':'ارسال ناموفق — لاگ‌های PHP را بررسی کنید',!res.ok);
}

// ============================== SETTINGS ===================================
function renderSettings(c){
  var s=cur();
  c.innerHTML =
    '<div class="panel"><h2>تنظیمات سایت</h2>' +
      '<label>نام سایت</label><input id="setName" value="'+esc(s.name)+'">' +
      '<label>نسخه PHP</label><select id="setPhp">' +
        ['php82','php83','php84'].map(function(v){return '<option value="'+v+'" '+((s.phpVersion||'php83')===v?'selected':'')+'>'+v.toUpperCase()+'</option>';}).join('')+'</select>' +
      '<p class="sub">تغییر نسخه PHP پیش از اعمال، یک بکاپ کامل در R2 می‌گیرد و کانتینر را با ایمیج جدید بیدار می‌کند.</p>' +
      '<label>سایز کانتینر (RAM / vCPU)</label><select id="setInst">' +
        ['lite','basic','standard-1','standard-2','standard-3','standard-4'].map(function(v){return '<option value="'+v+'" '+(s.instanceType===v?'selected':'')+'>'+v+'</option>';}).join('')+'</select>' +
      '<label><input type="checkbox" id="setAuto" '+(s.autoBackup?'checked':'')+'> بکاپ خودکار شبانه در R2</label>' +
      '<label>رمز عبور ادمین وردپرس (حداقل ۸ کاراکتر)</label><input id="setPass" type="password" placeholder="برای تغییر پر کنید">' +
      '<div class="row" style="margin-top:1rem"><button class="btn" onclick="saveSettings()">💾 ذخیره</button>' +
      '<button class="btn sec" onclick="changePhp()">🔄 اعمال تغییر نسخه PHP</button></div>' +
      '<hr><h2 style="color:#fca5a5">حذف سایت</h2><p class="sub">تمام فایل‌ها، دیتابیس، اسنپ‌شات و بکاپ‌های R2 این سایت پاک می‌شود.</p>' +
      '<button class="btn danger" onclick="deleteSite()">حذف کامل سایت</button></div>';
}
async function saveSettings(){
  var body={ name:$('#setName').value.trim(), instanceType:$('#setInst').value, autoBackup:$('#setAuto').checked };
  var php=$('#setPhp').value; if(php!==cur().phpVersion) body.phpVersion=php;
  if($('#setPass').value) body.adminPass=$('#setPass').value;
  await api('sites/'+encodeURIComponent(state.current),{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  if(body.adminPass) await action({action:'command', wp:['user','update','1','--user_pass='+body.adminPass]}).catch(function(){});
  toast('تنظیمات ذخیره شد ✓'); await loadSites();
}
async function changePhp(){
  var php=$('#setPhp').value;
  if(php===cur().phpVersion) return toast('نسخه PHP تغییری نکرده است');
  if(!confirm('نسخه PHP به '+php+' تغییر می‌کند. بکاپ کامل در R2 ساخته می‌شود و سایت با ایمیج جدید بیدار می‌شود. ادامه؟')) return;
  toast('در حال ساخت بکاپ و تغییر نسخه PHP…');
  await action({action:'switch-php', phpVersion:php});
  toast('نسخه PHP تغییر یافت ✓ (بکاپ پیشین در R2 موجود است)'); await loadSites();
}
async function deleteSite(){
  if(!confirm('واقعاً "'+cur().name+'" و تمام بکاپ‌های آن حذف شود؟')) return;
  await api('sites/'+encodeURIComponent(state.current),{method:'DELETE'});
  state.current=null; toast('سایت حذف شد'); await loadSites();
}

// ============================== PLATFORM ==================================
async function renderPlatform(c){
  await loadOverview();
  var o=state.overview||{};
  var audit=await api('audit').then(function(d){return d.entries||[];}).catch(function(){return [];});
  c.innerHTML =
    '<div class="grid">' +
      '<div class="card"><div class="k">تعداد سایت‌ها</div><div class="v">'+(o.sites||0)+' / '+(o.maxSites||20)+'</div></div>' +
      '<div class="card"><div class="k">بکاپ‌های R2</div><div class="v">'+(o.backups||0)+'</div></div>' +
      '<div class="card"><div class="k">موتور میزبانی</div><div class="v" style="font-size:1rem">Cloudflare Containers</div></div>' +
      '<div class="card"><div class="k">Cron و WP-Cron</div><div class="v" style="font-size:1rem">فعال (۵ دقیقه / شبانه)</div></div>' +
    '</div>' +
    '<div class="panel"><h2>اتصال GitHub → Cloudflare (Workers Builds)</h2>' +
      '<ol style="padding-right:1.3rem;margin:0">' +
        '<li>این پوشه را به یک ریپوی <b>GitHub</b> پوش کنید: <code>git init && git add . && git commit -m "init" && git push</code></li>' +
        '<li>در داشبورد Cloudflare: <b>Workers & Pages → woohost → Settings → Builds → Connect</b> و ریپو را انتخاب کنید.</li>' +
        '<li>تنظیمات بیلد: <b>Build command</b> = <code>npm ci</code> و <b>Deploy command</b> = <code>npx wrangler deploy</code> (برانچ main).</li>' +
        '<li>برای <b>PANEL_TOKEN</b>: <code>npx wrangler secret put PANEL_TOKEN</code> را یک بار اجرا کنید.</li>' +
        '<li>جایگزین مطمئن‌تر برای Containers: <b>GitHub Actions</b> موجود در <code>.github/workflows/deploy.yml</code> با دو Secret:<code>CLOUDFLARE_API_TOKEN</code> و <code>CLOUDFLARE_ACCOUNT_ID</code>.</li>' +
      '</ol></div>' +
    '<div class="panel"><h2>حالت رایگان — بدون خرید اشتراک Cloudflare</h2>' +
      '<p class="sub">در پلن Free کلادفلر، PHP داخل خود Worker اجرا نمی‌شود؛ Worker رایگان فقط پنل، روتینگ، SSL و بکاپ R2 را انجام می‌دهد و اجرای وردپرس/ووکامرس روی یک <b>origin رایگان</b> (کامپیوتر شما، Termux، VM رایگان یا هر هاست PHP) انجام می‌شود که با Cloudflare Tunnel وصل است:</p>' +
      '<ol style="padding-right:1.3rem;margin:0">' +
        '<li>روی سیستم origin: <code>cd origin</code> سپس <code>cp .env.example .env</code> و یک <code>ORIGIN_TOKEN</code> طولانی و تصادفی بگذارید؛ بعد <code>docker compose up -d --build</code>.</li>' +
        '<li>تونل را باز کنید: <code>cloudflared tunnel --url http://localhost:8080</code> و آدرس <code>https://…trycloudflare.com</code> را بردارید (تونل باید همیشه روشن بماند).</li>' +
        '<li>در Cloudflare برای Worker این Secretها را ست کنید: <code>PANEL_TOKEN</code>، <code>ORIGIN_URL</code> (آدرس تونل) و <code>ORIGIN_TOKEN</code> (همان توکن origin).</li>' +
        '<li>دیپلوی رایگان: <code>npx wrangler deploy --config wrangler.free.jsonc</code> — یا در GitHub متغیر <code>WOOHOST_DEPLOY_MODE=free</code> بگذارید تا Actions همین کانفیگ را دیپلوی کند.</li>' +
        '<li>برای امنیت بیشتر می‌توانید روی هاستِ تونل یک Cloudflare Access Service Token بسازید و <code>ORIGIN_ACCESS_CLIENT_ID</code> و <code>ORIGIN_ACCESS_CLIENT_SECRET</code> را هم اضافه کنید.</li>' +
        '<li>هر <code>ORIGIN_URL</code> یعنی یک نصب وردپرس روی آن origin؛ برای چند فروشگاه کاملاً جدا، برای هر فروشگاه یک origin جدا اجرا کنید یا از حالت Containers (پولی) استفاده کنید.</li>' +
      '</ol></div>' +
    '<div class="panel"><h2>گزارش فعالیت‌ها (Audit Log)</h2>' +
      (audit.length ? '<table><thead><tr><th>زمان</th><th>عملیات</th><th>سایت</th><th>IP</th></tr></thead><tbody>' +
        audit.map(function(a){return '<tr><td>'+fmtDate(a.ts)+'</td><td><code>'+esc(a.action)+'</code></td><td>'+esc(a.siteId||'—')+'</td><td dir="ltr" style="text-align:right">'+esc(a.ip)+'</td></tr>';}).join('')+
        '</tbody></table>' : '<div class="sub">هنوز فعالیتی ثبت نشده است.</div>') + '</div>';
}

function showCreate(){
  var id=prompt('شناسه انگلیسی سایت (مثلاً mystore):\nفقط حروف کوچک، اعداد و خط تیره:','mystore'); if(!id) return;
  var name=prompt('نام فروشگاه:','فروشگاه من'); if(!name) return;
  var php=prompt('نسخه PHP (php82 / php83 / php84):','php83')||'php83';
  api('sites',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({id:id.trim().toLowerCase(), name:name.trim(), phpVersion:php.trim()})})
    .then(function(){ toast('سایت ساخته شد ✓ وردپرس + ووکامرس در حال نصب…'); return loadSites(id.trim().toLowerCase()); })
    .catch(function(){});
}

loadOverview();
loadSites().catch(function(e){ toast('خطا در بارگذاری: '+e.message,true); });
</script>
</body></html>`;
