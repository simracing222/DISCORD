# Sim Racing Kuwait Discord Bot

بوت Discord لإدارة مجتمع سباقات المحاكاة في الكويت. تم تحديث الهوية بالكامل إلى **Sim Racing Kuwait** واختصار **SRK**، مع إزالة أي هوية أو روابط خارجية قديمة من الرسائل والكود.

## الأوامر

| الأمر | الوظيفة |
| --- | --- |
| `/calendar` | عرض السباقات القادمة، مع خيار `limit` من 1 إلى 10 |
| `/nextrace` | كل تفاصيل الجولة القادمة (حرارة، رطوبة، عدد لفات، أوقات التمرين/التأهيل/السباق، نوع العربية، Fixed Setup، القوانين) |
| `/standings` | ترتيب البطولة (من نتائج السباق فقط، مش التأهيل) |
| `/results race:<اسم> session:<Race/Qualifying>` | ترتيب جولة معيّنة — تأهيل أو سباق |
| `/register name:<اسم>` | تسجيل سائق جديد |
| `/drivers` | عرض السائقين المسجلين |
| `/help` | عرض جميع الأوامر |

### أوامر الإدارة (تحتاج صلاحية Manage Server)

| الأمر | الوظيفة |
| --- | --- |
| `/addrace` | إضافة سباق جديد للتقويم (اسم، تاريخ، وقت، مسار، سلسلة) |
| `/raceinfo` | إضافة/تعديل تفاصيل الجولة: عدد اللفات، أوقات التمرين/التأهيل/السباق، الحرارة، الرطوبة، نوع العربية، Fixed Setup، القوانين |
| `/addresult` | تسجيل نتيجة سائق واحد (تأهيل أو سباق) يدويًا |
| `/uploadresults` | رفع ملف CSV بنتائج جولة كاملة دفعة واحدة (تأهيل أو سباق) |

## التشغيل المحلي

انسخ `config.template` إلى ملف اسمه `.env`، ثم أدخل التوكن ومعرّف السيرفر، وبعدها شغّل:

```bash
npm install
npm start
```

محتوى `.env`:

```env
DISCORD_TOKEN=your_bot_token_here
GUILD_ID=your_discord_server_id_here
NODE_ENV=production
```

لا تضع التوكن داخل الكود أو GitHub أو المحادثة. ملف `.env` غير موجود داخل الحزمة عمداً.

## إضافة البوت إلى Discord

من [Discord Developer Portal](https://discord.com/developers/applications) أنشئ Application جديداً، ثم افتح **Bot** وانسخ Token إلى `.env`. من **OAuth2 → URL Generator** اختر scopes التالية:

```text
bot
applications.commands
```

امنح الصلاحيات الضرورية فقط: `View Channels`, `Send Messages`, `Embed Links`, و`Read Message History`. بعد تشغيل البوت مع `GUILD_ID` الصحيح ستظهر أوامر Slash داخل السيرفر.

## البيانات والألوان

عدّل `data.js` لتغيير السباقات والمسارات والتواريخ. عدّل `colors.js` لتغيير ألوان Embed cards. قاعدة SQLite تُنشأ تلقائياً عند أول تشغيل، وتترقّى تلقائيًا (migration) لو كانت قاعدة بيانات قديمة من نسخة سابقة للبوت — بياناتك القديمة متحفوظة.

## سير العمل الكامل لجولة جديدة

```
1) /addrace name:SRK Sprint Round 11 date:Oct 5, 2025 time:20:00 GMT+1 track:Silverstone series:Sprint
2) /raceinfo race:SRK Sprint Round 11 laps:20 temperature:26°C humidity:55% car:GT3 fixed_setup:Yes rules:No blocking, respect track limits
3) /nextrace   → يشوفها أي عضو بكل التفاصيل
   ... بعد السباق ...
4) /uploadresults race:SRK Sprint Round 11 session:Qualifying file:quali.csv
5) /uploadresults race:SRK Sprint Round 11 session:Race file:race.csv
6) /results race:SRK Sprint Round 11 session:Race   → عرض الترتيب
7) /standings   → بيتحدث تلقائي (بيحسب نقط السباق بس، مش التأهيل)
```

لازم اسم السباق في `/raceinfo` و`/addresult` و`/uploadresults` و`/results` يطابق بالظبط اسمه في `/calendar` (مش حساس لحالة الأحرف، بس لازم يكون نفس النص).

### رفع نتائج بملف CSV (`/uploadresults`)

الأمر مصمم لقبول صيغتين:

**1) الصيغة الموصى بها (تقدر تعملها بإيدك في Excel/Google Sheets أو أي محرر نصوص):**

مثال جاهز مرفق مع الحزمة: `sample-results.csv`

```csv
position,driver,points,fastest_lap,incidents
1,Zakaria Bouder,25,1:42.311,0
2,Amine Chafaai,18,1:42.890,1
3,Sofiane Rakhad,15,1:43.102,0
```
- `points` اختياري في التأهيل (مالوش داعي).
- `fastest_lap` و`incidents` اختياريين في السباق.

**2) أعمدة iRacing الشائعة (البوت بيتعرف عليها تلقائي):**
`FinPos`/`Finish`/`Pos` → المركز، `DriverName`/`Name` → السائق، `Pts`/`ClubPts` → النقط، `FastestTime`/`FastestLapTime` → أفضل لفة، `Inc` → الإنسيدنتس.

⚠️ **ملاحظة مهمة عن iRacing تحديدًا:** iRacing نفسه معندوش زرار "Export CSV" مباشر من الكلاينت للاعب العادي — النتائج الرسمية بتتسحب من الـ Member Site عبر API يحتاج تسجيل دخول (`GetEventResultsAsCSV`). البوت مش متكامل مع الـ API ده حاليًا (يحتاج بيانات دخول iRacing وربط إضافي). الطريقة العملية دلوقتي: تنسخ نتائج الجولة من صفحة iRacing أو من موقع زي [simresults.net](https://simresults.net) وتحطها في ملف بالصيغة الموصى بها فوق، أو تحاول ترفع تصدير iRacing زي ما هو والبوت هيحاول يتعرف على أعمدته المعروفة.

- أقصى حجم ملف: **512 كيلوبايت**.
- الملف لازم يكون `.csv` أو `.txt`.
- رفع ملف تاني لنفس الجولة/الجلسة بيستبدل القديم بالكامل (مش بيتراكم فوقه).

## أوامر الإدارة والصلاحيات

كل أوامر الإدارة (`/addrace`, `/raceinfo`, `/addresult`, `/uploadresults`) مقيّدة تلقائيًا بصلاحية **Manage Server** من Discord نفسه (بدون أي كود إضافي) — الأعضاء العاديون لن يروها في قائمة `/` أصلاً. لو عايز تغيّر مين يقدر يستخدمهم: **Server Settings → Integrations → Sim Racing Kuwait → عدّل صلاحيات كل أمر على حدة**.

## الاستضافة 24/7

يمكن تشغيل المشروع على Railway أو Render أو VPS أو Docker. أضف `DISCORD_TOKEN` و`GUILD_ID` كـ Environment Variables، واضبط أمر التشغيل على:

```bash
npm start
```

لـ Docker:

```bash
docker compose up -d --build
```

## الملفات المهمة

```text
bot.js              # الملف الرئيسي والتسجيل والتنبيهات
commands.js         # أوامر Slash
database.js         # قاعدة SQLite
data.js             # بيانات السباقات التجريبية
colors.js           # الألوان وقوالب الرسائل
config.template     # نموذج إعداد بدون أسرار
Dockerfile          # إعداد Docker
docker-compose.yml   # تشغيل Docker
Procfile             # منصات worker
railway.json         # إعداد Railway
HOSTING_GUIDE.md     # دليل الاستضافة
```

## تغيير صورة البوت

صورة حساب البوت لا تُدار من JavaScript. لإزالة أي صورة قديمة، افتح Discord Developer Portal ثم **Application → Bot → Avatar** واحذفها أو ارفع صورة Sim Racing Kuwait جديدة.

## فحص سريع

```bash
node --check bot.js
node --check commands.js
node --check database.js
node --check colors.js
node --check data.js
```

## الأمان

لا ترسل Discord Token لأي شخص. إذا انكشف التوكن استخدم **Reset Token** فوراً من Discord Developer Portal. لا تستخدم صلاحية Administrator إلا عند الضرورة.

## ملاحظة النقل

هذه الحزمة مستقلة، ولا تحتوي على ملفات أسرار أو شعارات خارجية.

**Sim Racing Kuwait — Race nights. Championship grids. One community.**

Version: `2.0.0-simracing-kuwait`

## Checklist

- [ ] ضع القيم الحقيقية في `.env` محلياً فقط.
- [ ] غيّر صورة البوت من Developer Portal.
- [ ] شغّل `npm install` ثم `npm start`.
- [ ] لا ترفع `.env` إلى GitHub.

## Future improvements

- [x] أوامر إدارة السباقات (`/addrace`, `/raceinfo`)
- [x] تسجيل النتائج يدويًا أو دفعة واحدة (`/addresult`, `/uploadresults`)
- [x] نتائج تأهيل منفصلة عن السباق (`/results`)
- [ ] تكامل مباشر مع iRacing Data API (يحتاج بيانات دخول iRacing)
- [ ] تخصيص قناة التنبيهات
- [ ] دعم أكثر من بطولة

## End

- [ ] ZIP pending
- [ ] Delivery pending
