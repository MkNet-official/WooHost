# WooHost ☁️ — Cloudflare را به یک cPanel ووکامرس تبدیل کنید

یک پلتفرم میزبانی شبیه **cPanel** روی Cloudflare: سورس وردپرس/ووکامرس را آپلود می‌کنید و فروشگاه اجرا می‌شود — با پنل کامل فارسی (فایل‌ها، دیتابیس، بکاپ، دامنه، SMTP، WP-CLI و لاگ‌ها).

دو حالت اجرا دارد:

| حالت | هزینه | PHP کجا اجرا می‌شود؟ | مناسب برای |
|---|---|---|---|
| **حالت رایگان (Free)** ⭐ | **$0 — بدون اشتراک Cloudflare** | روی یک سرور رایگانِ خودتان (PC / لپ‌تاپ / VM رایگان) که با Cloudflare Tunnel وصل شده | تست شخصی، پروژهٔ کوچک |
| **حالت Containers** | Workers Paid (ماهانه) | داخل Cloudflare Containers (اسنپ‌شات، خواب خودکار) | چند سایت ایزوله روی خود Cloudflare |

> ⚠️ نکتهٔ مهم و صادقانه: در پلن **Free** کلادفلر اجرای PHP داخل خودِ Worker ممکن نیست (Worker فقط JavaScript اجرا می‌کند و Containers فقط روی پلن پولی است). پس در حالت رایگان، Worker رایگان نقش «درِ ورودی» را دارد (پنل cPanel، روتینگ، SSL، بکاپ R2 و Cron) و اجرای واقعی وردپرس/ووکامرس روی origin رایگانِ شماست که با **Cloudflare Tunnel** به آن وصل می‌شود — بدون پرداخت هیچ اشتراکی.

> **ورود به آدرس Worker = پنل شماست.** فروشگاه‌ها در `/s/<siteId>/`، روی ساب‌دامنه‌ها و دامنه‌های اختصاصی اجرا می‌شوند.

---

## معماری

```mermaid
flowchart LR
  U[بازدیدکننده / شما] --> W[Cloudflare Worker\\nروتر + cPanel + احراز هویت]
  W -->|/ و /api/*| P[پنل فارسی RTL]
  W -->|/s/:id یا دامنه/ساب‌دامنه| S[WooSite DO\\nیک Durable Object به‌ازای هر سایت]
  P --> R[(Registry DO · SQLite\\nسایت‌ها، دامنه‌ها، SMTP، بکاپ‌ها، Audit Log)]
  P --> G[(LoginGuard DO\\nمحدودسازی تلاش ورود)]
  S -->|حالت رایگان: ایجنت توکن‌دار| O[Origin رایگان شما\\nnginx + PHP + WP + WooCommerce + SQLite]
  S -->|حالت پولی| C[Container · nginx + PHP 8.2/8.3/8.4\\nWordPress + WooCommerce + SQLite]
  O -.->|تونل امن| T[Cloudflare Tunnel]
  T -.-> O
  S -.->|بکاپ شبانه / پیش از آپلود| R2[(Cloudflare R2\\nآرشیو کامل بلندمدت)]
  W -.->|Cron هر ۵ دقیقه| S
```

### چرا این معماری؟
| تصمیم | دلیل |
|---|---|
| **Worker + Durable Object** | پنل، احراز هویت، روتینگ دامنه و اجرای Cron روی پلن Free هم کار می‌کند |
| **Origin آزاد در حالت رایگان** | PHP واقعی روی سخت‌افزار رایگان خودتان؛ Worker فقط درخواست را عبور می‌دهد |
| **ایجنت توکن‌دار (`docker/agent.php`)** | Worker با هدر `X-WooHost-Token` روی origin دستور WP-CLI، آپلود/دانلود فایل و اجرای کوئری را انجام می‌دهد |
| **SQLite (`DB_PATH`)** | بدون MySQL جدا، تک‌ایمیج، با پلاگین رسمی `sqlite-database-integration` |
| **R2** | بکاپ کامل ZIP (شامل `wp-config.php` و فایل دیتابیس) بیرون از سرور، با بازیابی کامل |
| **مبدل MySQL → SQLite داخلی** | دامپ‌های mysqldump/phpMyAdmin فروشگاه قبلی را مستقیم از پنل ایمپورت می‌کنید |

---

## امکانات پنل (cPanel)

| تب | امکانات |
|---|---|
| 🏠 **نمای کلی** | وضعیت اجرا، نسخه WP/WC/PHP، حجم دیتابیس و دیسک، بیدار/خواب، اسنپ‌شات، بکاپ R2، حالت تعمیرات، نمایش رمز ادمین وردپرس |
| 📦 **آپلود سورس** | آپلود ZIP سورس ووکامرس (بکاپ خودکار پیش از استقرار، حفظ `wp-config.php` و دیتابیس) + بازیابی از آرشیو بکاپ |
| 📁 **مدیریت فایل‌ها** | فهرست، ویرایشگر، آپلود چندفایله، دانلود، ساخت پوشه/فایل، تغییر نام، chmod، حذف |
| 🗄️ **دیتابیس** | شبیه phpMyAdmin: فهرست جداول، مرور جدول، اجرای کوئری، دانلود `.dump`، ایمپورت `.sql`، **ایمپورت دامپ MySQL با تبدیل خودکار به SQLite** و **جایگزینی آدرس قدیمی/جدید (search-replace امن برای داده‌های serialized)** |
| ⌨️ **WP-CLI و لاگ‌ها** | ترمینال WP-CLI + دکمه‌های سریع + لاگ PHP و nginx |
| 💾 **بکاپ‌ها** | اسنپ‌شات سریع (Containers) یا بکاپ کامل R2 (حالت رایگان)، ساخت/بازیابی/دانلود/حذف |
| 🌐 **دامنه و ساب‌دامنه** | دامنه اختصاصی و ساب‌دامنه `<label>.<ROOT_DOMAIN>` + راهنمای DNS و SSL رایگان |
| ✉️ **ایمیل و SMTP** | SMTP برای ایمیل تراکنشی ووکامرس + تست ارسال |
| ⚙️ **تنظیمات** | نام، نسخه PHP (در حالت Containers)، بکاپ شبانه، رمز ادمین وردپرس، حذف سایت |
| 📊 **پلتفرم و راهنما** | آمار، راهنمای اتصال GitHub→Cloudflare و حالت رایگان، Audit Log |

### مهاجرت از هاست MySQL قبلی (مبدل داخلی)
1. از هاست قبلی با phpMyAdmin/MySQLdump یک فایل `.sql` خروجی بگیرید.
2. در پنل WooHost به تب **«دیتابیس»** بروید و دکمهٔ **«🔄 ایمپورت دامپ MySQL (تبدیل خودکار)»** را بزنید.
3. اگر دامنه عوض شده، در کادر «آدرس جدید فروشگاه» آدرس تازه (مثل `https://newshop.ir`) را بدهید تا `home` و `siteurl` خودکار اصلاح شود.
4. پیش از ایمپورت، یک بکاپ کامل گرفته می‌شود؛ تبدیل (CREATE TABLE/INSERT/کلیدها، escapeهای فارسی و داده‌های serialized) و ایمپورت در همان origin انجام می‌شود و در پایان `wp core update-db` و فلش rewrite اجرا می‌شود.

روی خط فرمان هم می‌توانید استفاده کنید:
```bash
php docker/mysql2sqlite.php dump.sql out.sqlite.sql --site-url=https://newshop.ir
sqlite3 /var/www/html/wp-content/database/.ht.sqlite < out.sqlite.sql
# داخل کانتینر/origin مسیر ابزار: /usr/local/bin/woohost-mysql2sqlite
```

---

## پیش‌نیازها

**حالت رایگان ($0):**
1. حساب **Cloudflare رایگان** (بدون کارت/اشتراک)
2. یک سیستم همیشه‌روشن برای origin: کامپیوتر شخصی، لپ‌تاپ، یا یک VM رایگان (مثل Oracle Cloud Always Free) با **Docker**
3. ابزار رایگان **cloudflared** (Cloudflare Tunnel) روی همان سیستم
4. **Node.js ≥ 22.19** برای wrangler و یک ریپوی **GitHub**

**حالت Containers (اختیاری/پولی):**
- Workers Paid + Docker در حال اجرا هنگام deploy (یا GitHub Actions).

---

## راه‌اندازی — حالت رایگان ($0) گام‌به‌گام

### ۱) کد را روی GitHub بگذارید
```bash
cd woohost
git init
git add .
git commit -m "WooHost cPanel"
git branch -M main
git remote add origin https://github.com/<USER>/woohost.git
git push -u origin main
```

### ۲) Origin رایگان را بالا بیاورید (روی PC یا VM خودتان)
```bash
cd origin
cp .env.example .env
# داخل .env: یک ORIGIN_TOKEN طولانی و تصادفی + ADMIN_PASS قوی بگذارید
docker compose up -d --build
curl http://localhost:8080/__woohost-agent/health
```
این ایمیج همان nginx + PHP + WordPress + WooCommerce + SQLite است و دیتای `wp-content` در Volume می‌ماند.

### ۳) تونل Cloudflare را باز کنید
برای تست سریع (آدرس موقت که با هر ری‌استارت تونل عوض می‌شود):
```bash
cloudflared tunnel --url http://localhost:8080
# آدرس https://…trycloudflare.com را کپی کنید
```
برای آدرس ثابت، یک Named Tunnel بسازید و هاستین مثل `origin.example.com` را به آن وصل کنید (`cloudflared tunnel create woohost-origin` + `route dns` + فایل config تونل با ingress به `http://localhost:8080`). تونل باید همیشه روشن بماند.

> 🔐 امنیت: چون آدرس تونل روی اینترنت شناخته‌شده است، حتماً `ORIGIN_TOKEN` قوی بگذارید (در `.env` origin و در Secretِ Worker دقیقاً یکی باشد). برای لایهٔ دوم می‌توانید در داشبورد Zero Trust روی هاست تونل یک **Access Service Token** بسازید و `ORIGIN_ACCESS_CLIENT_ID` و `ORIGIN_ACCESS_CLIENT_SECRET` را هم در Worker ست کنید.

### ۴) Worker رایگان را دیپلوی کنید
```bash
npm install
npx wrangler login
npx wrangler secret put PANEL_TOKEN        # رمز ورود به cPanel شما
npx wrangler secret put ORIGIN_URL         # https://…trycloudflare.com یا https://origin.example.com
npx wrangler secret put ORIGIN_TOKEN       # همان توکن origin/.env
npx wrangler r2 bucket create woohost-backups || true
npx wrangler deploy --config wrangler.free.jsonc
```

### ۵) اتصال GitHub → Cloudflare برای دیپلوی خودکار
- **GitHub Actions (پیشنهادی):** در ریپو `Settings → Secrets and variables → Actions` دو Secret بسازید: `CLOUDFLARE_API_TOKEN` (دسترسی Workers Scripts:Edit و R2:Edit؛ برای حالت Containers هم Workers Containers:Edit و Account Settings:Read) و `CLOUDFLARE_ACCOUNT_ID`. فایل `.github/workflows/deploy.yml` به‌صورت پیش‌فرض حالت **رایگان** (`wrangler.free.jsonc`) را دیپلوی می‌کند؛ برای حالت Containers یک **Variable** به نام `WOOHOST_DEPLOY_MODE` با مقدار `containers` بسازید.
- **Workers Builds (اختیاری):** در داشبورد `Workers & Pages → woohost-free → Settings → Builds → Connect` ریپو را وصل کنید؛ Build command: `npm ci` و Deploy command: `npx wrangler deploy --config wrangler.free.jsonc`.

### ۶) پنل شما آماده است
```
https://woohost-free.<YOUR_SUBDOMAIN>.workers.dev/
```
با رمز `PANEL_TOKEN` وارد شوید → «+ سایت جدید» (مثلاً شناسه `mystore`) → فروشگاه روی origin بالا می‌آید. اگر قبلاً فروشگاه MySQL داشته‌اید، از تب دیتابیس دامپ را ایمپورت کنید؛ در غیر این صورت سورس ZIP را از تب «آپلود سورس» بفرستید.

> در حالت رایگان، هر `ORIGIN_URL` یک نصب وردپرس را سرو می‌دهد؛ بنابراین برای تست شخصی یک فروشگاه روی آن کافی است. برای چند فروشگاه کاملاً جدا، یا برای هر فروشگاه یک origin جدا (پورت/داکر/VM جدا + Worker جدا) اجرا کنید، یا از حالت Containers استفاده کنید.

---

## راه‌اندازی — حالت Containers (پولی، اختیاری)
```bash
npm install
npx wrangler login
npx wrangler secret put PANEL_TOKEN
npx wrangler deploy            # wrangler.jsonc: ایمیج‌های PHP و اسنپ‌شات کانتینر
```
در این حالت هر سایت یک کانتینر ایزوله روی خود Cloudflare است، بین درخواست‌ها می‌خوابد و با اسنپ‌شات برمی‌گردد؛ تغییر نسخه PHP از پنل هم ممکن است.

### عیب‌یابی: خطای `A request to the Cloudflare API (/accounts/.../containers/me) failed`
اگر ساخت ایمیج‌های Docker کاملاً موفق بود و دیپلوی دقیقاً در انتها روی این اندپوینت شکست خورد، مشکل از کد یا Dockerfile **نیست**، بلکه از «بررسی مجوز Containers» حساب/توکن کلادفلر است (wrangler کد وضعیت HTTP را در این پیام چاپ نمی‌کند):

| علت | راه‌حل |
|---|---|
| حساب روی پلن **Free** است و Containers فقط روی **Workers Paid** در دسترس است | یا به Workers Paid ارتقا دهید و Containers را در حساب فعال کنید، یا از **حالت رایگان** (`wrangler.free.jsonc`) استفاده کنید |
| Workers Builds از توکن داخلی CI خود استفاده می‌کند که مجوز Containers ندارد | Deploy command را در تنظیمات Workers Builds به `npx wrangler deploy --config wrangler.free.jsonc` تغییر دهید، یا دیپلوی Containers را با توکن خودتان از GitHub Actions یا به‌صورت محلی انجام دهید |
| توکن API scopes لازم را ندارد | علاوه بر `Workers Scripts:Edit` و `R2:Edit`، مجوزهای `Workers Containers:Edit`، `Durable Objects:Edit` و `Account Settings:Read` را به توکن بدهید |

برای دیپلوی رایگان در **Workers Builds**:
`Workers & Pages → woohost → Settings → Builds → Edit configuration`، سپس:
- Build command: `npm ci`
- Deploy command: `npx wrangler deploy --config wrangler.free.jsonc`

و Secretهای `PANEL_TOKEN`، `ORIGIN_URL` و `ORIGIN_TOKEN` را در همان Worker ست کنید (طبق بخش حالت رایگان بالا). برای دیدن جزئیات دقیق خطا در حالت Containers می‌توانید `WRANGLER_LOG=debug` را به محیط دیپلوی اضافه کنید.

---

## دامنه اختصاصی / ساب‌دامنه (هر دو حالت)
1. در کانفیگ wrangler مقدار `ROOT_DOMAIN` را دامنه‌تان بگذارید و دوباره deploy کنید.
2. در DNS کلادفلر رکورد Wildcard بسازید: `CNAME * → woohost….workers.dev` (Proxy روشن) و دامنه را در `Settings → Domains & Routes` به Worker اضافه کنید.
3. در تب «دامنه و ساب‌دامنه» نگاشت را ثبت کنید؛ SSL رایگان خودکار صادر می‌شود.

---

## توسعهٔ محلی
```bash
cp dev.vars.example .dev.vars   # PANEL_TOKEN را تغییر بده
npm run dev                     # حالت Containers (نیاز به Docker)
# پنل: http://localhost:8787/   ·   سایت: http://localhost:8787/s/<siteId>/
```

---

## نکات، محدودیت‌ها و هزینه
- **حالت رایگان:** اشتراک Cloudflare لازم نیست. محدودیت‌های پلن Free اعمال می‌شود (۱۰۰هزار درخواست در روز، سقف CPU کوتاه در هر درخواست)؛ کار سنگین PHP روی origin شماست. origin باید روشن بماند؛ اگر PC خاموش شود فروشگاه هم down است.
- **حالت Containers:** Workers Paid ماهانه + مصرف کانتینر (مقداری GiB-hours/vCPU-minutes در ماه شامل پلن است)؛ با خواب خودکار بعد از ۵ دقیقه بیکاری هزینهٔ تست شخصی پایین می‌ماند.
- **حداکثر ZIP آپلودی:** ۴۵ مگابایت.
- **SQLite** برای فروشگاه‌های شخصی/متوسط مناسب است؛ دامپ MySQL با مبدل داخلی وارد می‌شود.
- **ایمیل خروجی:** Cloudflare Email Routing فقط دریافت دارد؛ برای ارسال حتماً SMTP را در پنل ست کنید (Gmail App Password، Resend، Brevo و…).
- **امنیت:** رمز پنل هش‌شده در سشن، محدودسازی تلاش ورود (۸ بار/۱۵ دقیقه برای هر IP)، هدرهای امنیتی، Audit Log و توکن اجباری ایجنت origin.

---

## ساختار پروژه
```
Dockerfile                        ایمیج nginx + PHP + WP + WooCommerce + SQLite
docker/agent.php                  ایجنت توکن‌دار origin برای حالت رایگان (exec/upload/download)
docker/mysql2sqlite.php           مبدل دامپ MySQL → SQLite (mysqldump/phpMyAdmin)
docker/entrypoint.sh              بوت امن و نصب اولیهٔ وردپرس
docker/deploy.sh / restore.sh     استقرار سورس ZIP / بازیابی آرشیو کامل
docker/nginx.conf / php.ini       پیکربندی وب‌سرور و PHP
docker/proxy-fix.php              تصحیح HTTPS و مسیر /s/<siteId> و دامنه اختصاصی
docker/mu-plugins/                SMTP و حالت تعمیرات
origin/docker-compose.yml         بالا آوردن origin رایگان روی سیستم خودتان
wrangler.free.jsonc               کانفیگ Worker روی پلن Free (بدون Containers)
wrangler.jsonc                    کانفیگ حالت Containers (پولی)
src/index.ts                      روتر Worker + scheduled() ‏(WP-Cron و بکاپ R2)
src/site.ts                       DO هر سایت: اجرا/بکاپ/فایل/دیتابیس/WP-CLI (هر دو حالت)
src/registry.ts                   DO مرکزی SQLite + Audit Log
src/guard.ts                      DO محدودسازی تلاش ورود
src/panel.ts                      API و احراز هویت پنل
src/ui.ts                         رابط cPanel فارسی RTL
.github/workflows/deploy.yml      دیپلوی خودکار GitHub → Cloudflare (free یا Containers)
.github/workflows/validate.yml    بررسی TypeScript، شل، PHP و JS پنل
```

## عیب‌یابی سریع
| مشکل | راه حل |
|---|---|
| در حالت رایگان فروشگاه بالا نمی‌آید | تونل روشن است؟ `ORIGIN_URL` در Worker همان آدرس تونل است؟ هدر/توکن origin با Secret یکی است؟ `curl <origin>/__woohost-agent/health` را چک کنید |
| خطای ۵۰۳ اولین بار | اولین بوت/نصب وردپرس روی origin یک تا دو دقیقه طول می‌کشد؛ کمی صبر و رفرش کنید |
| ایمپورت دامپ MySQL خطا داد | خروجی phpMyAdmin/mysqldump باشد (CREATE/INSERT)؛ View/Trigger/Routine نادیده گرفته می‌شوند. بعد از ایمپورت، آدرس‌ها را با «جایگزینی دامنه» هم اصلاح کنید |
| ایمیل ووکامرس ارسال نشد | تب «ایمیل و SMTP» را تنظیم و تست کنید |
| R2 bucket پیدا نشد | `npx wrangler r2 bucket create woohost-backups` |
| تغییر نسخه PHP در حالت رایگان خطا می‌دهد | طبیعی است؛ نسخه PHP را با ری‌دیپلوی ایمیج origin عوض کنید |
