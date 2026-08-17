# دليل استضافة Sim Racing Kuwait Bot

هذا البوت يعمل كعملية Worker وليس كموقع ويب. لتشغيله 24/7 ارفع ملفات المشروع إلى منصة تدعم Node.js Workers، ثم أضف متغيرات البيئة من لوحة المنصة.

## الخيارات

| الخيار | مناسب لـ | الملاحظة |
| --- | --- | --- |
| Railway | البداية السريعة | نشر مباشر من GitHub أو CLI |
| Render | بديل بسيط | اختر Background Worker إن كان متاحاً |
| VPS مع PM2 | تحكم كامل | يحتاج إدارة Linux |
| Docker | بيئة قابلة للنقل | استخدم `docker compose` |

## Railway أو Render

ارفع المشروع إلى مستودع خاص في GitHub، ثم أنشئ خدمة Worker جديدة. استخدم أمر البناء:

```bash
npm install
```

واستخدم أمر التشغيل:

```bash
npm start
```

أضف Environment Variables التالية من لوحة الخدمة:

```env
DISCORD_TOKEN=your_bot_token_here
GUILD_ID=your_discord_server_id_here
NODE_ENV=production
```

لا ترفع `.env` أو أي توكن إلى GitHub. يحتفظ البوت ببيانات SQLite في `srk.db`. إذا كانت منصة الاستضافة مؤقتة ولا توفر Disk دائم، فقد تضيع بيانات التسجيل عند إعادة التشغيل؛ استخدم Volume دائم أو انقل البيانات لاحقاً إلى قاعدة بيانات خارجية.

## VPS مع PM2

بعد الاتصال بسيرفر Ubuntu:

```bash
sudo apt update
sudo apt install -y nodejs npm
sudo npm install -g pm2
```

ارفع المشروع إلى مجلد جديد ثم شغّل:

```bash
cd simracing-kuwait-bot
npm install
cp config.template .env
nano .env
pm2 start bot.js --name simracing-kuwait-bot
pm2 save
pm2 startup
```

لمشاهدة السجلات:

```bash
pm2 logs simracing-kuwait-bot
```

لإعادة التشغيل بعد تحديث الملفات:

```bash
pm2 restart simracing-kuwait-bot
```

## Docker

تأكد من وجود `.env` على السيرفر فقط، ثم شغّل:

```bash
docker compose up -d --build
```

للتحقق من الحالة:

```bash
docker compose ps
docker compose logs -f
```

يستخدم Docker Compose اسم الحاوية `simracing-kuwait-bot` وشبكة `simracing-kuwait-network`، ويحفظ SQLite في `srk.db`.

## إعداد Discord قبل التشغيل

من [Discord Developer Portal](https://discord.com/developers/applications) أنشئ Application ثم Bot. انسخ التوكن إلى `.env` فقط. من OAuth2 URL Generator اختر:

```text
bot
applications.commands
```

امنح البوت أقل صلاحيات مطلوبة: View Channels، Send Messages، Embed Links، وRead Message History. يجب أن يكون `GUILD_ID` هو معرّف السيرفر الذي تريد تسجيل أوامر Slash داخله (لو تركته فاضي، هيسجل الأوامر Globally على كل السيرفرات لكن ممكن ياخد لحد ساعة يظهر).

### ⚠️ خطوة ضرورية: Privileged Gateway Intents

البوت يستخدم `MessageContent` intent (عشان يرد لما حد يعمل منشن له). لازم تفعّلها يدوي وإلا البوت هيرفض يشتغل:

من **Developer Portal → Application → Bot** فعّل:
- **MESSAGE CONTENT INTENT**

لو نسيتها، هتشوف خطأ زي `Used disallowed intents` عند تشغيل البوت.

## اختبار قبل الرفع

داخل مجلد المشروع شغّل:

```bash
node --check bot.js
node --check commands.js
node --check database.js
node --check colors.js
node --check data.js
npm install
npm start
```

إذا ظهر خطأ `Invalid Token`، أعد إنشاء التوكن من Developer Portal ولا ترسله في المحادثة.

## النسخ الاحتياطي

في حالة استخدام VPS أو Volume دائم، انسخ ملف قاعدة البيانات دورياً:

```bash
cp srk.db "backups/srk-$(date +%Y%m%d-%H%M%S).db"
```

لا تحذف `srk.db` إلا إذا كنت تريد بدء قاعدة جديدة؛ حذف الملف يمسح التسجيلات والنتائج المحلية.

## ملاحظة مهمة عن صورة البوت

صورة حساب البوت لا تُضبط من JavaScript. احذف أي صورة قديمة من **Developer Portal → Application → Bot → Avatar**، ثم ارفع صورة Sim Racing Kuwait إن رغبت. هذه الحزمة لا تحتوي على شعار صورة.

## إصلاح الأخطاء مستقبلاً

عند إصلاح أي خطأ، احتفظ بنسخة من `srk.db` أولاً، ثم حدّث الملفات، وشغّل فحص `node --check`، وبعدها أعد تشغيل الخدمة عبر PM2 أو Docker. أرسل رسالة الخطأ واسم الملف فقط، ولا ترسل التوكن.

## خلاصة التشغيل

```bash
cp config.template .env
# عدّل .env وأدخل DISCORD_TOKEN وGUILD_ID
npm install
npm start
```

اسم المشروع: **Sim Racing Kuwait Bot**  
الإصدار: `2.0.0-simracing-kuwait`
