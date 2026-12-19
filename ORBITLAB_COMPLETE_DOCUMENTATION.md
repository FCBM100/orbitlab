# التوثيق الهندسي والعلمي الشامل لمشروع **ORBITLAB** (سطراً بسطر)

> **مختبر ORBITLAB العلمي التفاعلي لمحاكاة وتحليل أنظمة الجسمين والكتلة المختزلة**  
> توثيق تفصيلي كامل يغطي المعمارية، الخادم الخلفي (Backend)، المحرك الفيزيائي والعددي، واجهات برمجة التطبيقات (REST API)، الواجهة الأمامية (Frontend)، محرك الرسوم ثلاثية الأبعاد (WebGL / Three.js)، منظومة الاختبار والتدقيق العلمي (80 اختباراً)، والملفات المرجعية.

---

## الفهرس

1. [النظرة العامة وهيكلة المشروع الكاملة](#1-النظرة-العامة-وهيكلة-المشروع-الكاملة)
2. [التكوين الجذري وإدارة الحزم (`/package.json` و `/scripts/`)](#2-التكوين-الجذري-وإدارة-الحزم)
3. [نقطة دخول الخادم وطبقة REST API (`/server.ts`)](#3-نقطة-دخول-الخادم-وطبقة-rest-api-serverts)
4. [محرك الفيزياء والرياضيات والتحليل العددي (`/server/*.ts`)](#4-محرك-الفيزياء-والرياضيات-والتحليل-العددي-serverts)
   - [4.1 الثوابت الفيزيائية والوحدات (`/server/constants.ts`)](#41-الثوابت-الفيزيائية-والوحدات-serverconstantsts)
   - [4.2 ميكانيكا الجسمين والكميات المحفوظة (`/server/twobody.ts`)](#42-ميكانيكا-الجسمين-والكميات-المحفوظة-servertwobodyts)
   - [4.3 العناصر المدارية والتصنيف المخروطي (`/server/orbital.ts`)](#43-العناصر-المدارية-والتصنيف-المخروطي-serverorbitalts)
   - [4.4 السيناريوهات المسبقة (`/server/presets.ts`)](#44-السيناريوهات-المسبقة-serverpresetsts)
   - [4.5 المكاملات العددية وخوارزمية Dormand–Prince (`/server/integrators.ts`)](#45-المكاملات-العددية-وخوارزمية-dormandprince-serverintegratorsts)
   - [4.6 محرك المحاكاة، كشف التصادم، والمقارنة (`/server/simulation.ts`)](#46-محرك-المحاكاة-كشف-التصادم-والمقارنة-serversimulationts)
   - [4.7 المختبر البحثي والتجارب الثماني (`/server/experiments.ts`)](#47-المختبر-البحثي-والتجارب-الثماني-serverexperimentsts)
   - [4.8 حزمة التدقيق العلمي الشامل (`/server/audit.ts`)](#48-حزمة-التدقيق-العلمي-الشامل-serverauditts)
5. [معمارية الواجهة الأمامية والتهيئة والأدوات (`/frontend/`)](#5-معمارية-الواجهة-الأمامية-والتهيئة-والأدوات-frontend)
   - [5.1 تهيئة Vite و HTML و CSS ونقطة الدخول](#51-تهيئة-vite-و-html-و-css-ونقطة-الدخول)
   - [5.2 الأنواع والمكتبات المساعدة (`types/` و `lib/`)](#52-الأنواع-والمكتبات-المساعدة-types-و-lib)
6. [المكونات المشتركة ومحرك الرسوم ثلاثية الأبعاد (`components/` و `three/`)](#6-المكونات-المشتركة-ومحرك-الرسوم-ثلاثية-الأبعاد-components-و-three)
7. [صفحات التطبيق التسع تفصيلياً (`frontend/src/pages/`)](#7-صفحات-التطبيق-التسع-تفصيلياً-frontendsrcpages)
8. [المجلد المرجعي القديم (`/backend/` و `/docs/`) وأوامر التشغيل](#8-المجلد-المرجعي-القديم-backend-و-docs-وأوامر-التشغيل)

---

## 1. النظرة العامة وهيكلة المشروع الكاملة

يعمل مشروع **ORBITLAB** (الإصدار `1.0.0`) كمنصة علمية موحدة (**Full-Stack TypeScript**):
- **الخادم الحي (Runtime Backend)**: خادم **Express 5** على **Node.js + `tsx`** في الملف الجذري `/server.ts`، يدير طلبات `/api/*`، الحسابات الفيزيائية والعددية الدقيقة بالـ SI في `/server/*.ts`، ضغط الاستجابات (`Brotli` / `Gzip`)، ذاكرة التخزين المؤقت (`LRU`)، وتقديم واجهة **React 19** المبنية عبر **Vite 8** على المنفذ `3000`.
- **الواجهة الأمامية (Frontend)**: تطبيق **SPA** باللغة العربية (`dir="rtl"`) مبني بـ **React 19 + TypeScript + Tailwind CSS v4**، مع معادلات رياضية عبر **KaTeX**، رسوم بيانية علمية عبر **Plotly.js**، ومحرك محاكاة ثلاثي الأبعاد تفاعلي عبر **Three.js / WebGL2**.
- **النسخة المرجعية القديمة (`/backend/` و `/docs/`)**: يضم المستودع أيضاً التنفيذ المرجعي الأصلي بـ **Python (FastAPI + NumPy + SciPy + 94 اختبار pytest)** وتوثيق الإصدار الأول في `/docs/`، بينما يعتمد التطبيق الفعلي عند التشغيل والبناء على مسار `server.ts` + `server/*` + `frontend/*`.

### شجرة الملفات الكاملة
```text
/
├── package.json                         # اعتماديات المشروع وسكربتات dev / build / lint / start / final:audit
├── server.ts                            # خادم Express 5 + الضغط + الكاش + REST API + حقن Vite وإصلاح /@vite/client
├── server/
│   ├── constants.ts                     # ثوابت IAU/CODATA الفيزيائية وجداول تحويل الوحدات
│   ├── twobody.ts                       # دوال ميكانيكا الجسمين 2D/3D (F, a, μ, Rcm, P, K, U, E, L)
│   ├── orbital.ts                       # العناصر المدارية، السرعة المدارية/الإفلات، تصنيف المخروطيات
│   ├── presets.ts                       # 8 سيناريوهات فلكية وميكانيكية جاهزة
│   ├── integrators.ts                   # 6 مكاملات عددية (Euler, Symplectic Euler, RK4, Leapfrog, Verlet, DOPRI5 FSAL)
│   ├── simulation.ts                    # محاكاة الجسمين والكتلة المختزلة، كشف التصادم المنحني، ومقارنة النماذج
│   ├── experiments.ts                   # 8 تجارب علمية محكومة مع حساب الانحدار اللوغاريتمي والخطأ
│   └── audit.ts                         # 80 اختباراً علمياً وعددياً في 9 فئات + مسح التقارب N=100..9600
├── scripts/
│   ├── run_audit.ts                     # مشغل CLI للتدقيق الشامل (npm run final:audit)
│   ├── dev.sh                           # سكربت تشغيل بيئة التطوير
│   ├── generate_frontend_demo.py        # توليد بيانات عرض مسبقة (اختياري)
│   └── generate_research_data.py        # توليد بيانات التقرير البحثي
├── frontend/
│   ├── vite.config.ts                   # إعداد Vite 8 وتقسيم الحزم (vendor-plotly, vendor-three, vendor-katex, vendor-react)
│   ├── index.html                       # غلاف HTML العربي RTL وتحميل خطوط Alexandria / IBM Plex
│   ├── public/                          # favicon.svg، ملفات demo/، والتقرير PDF في research/
│   └── src/
│       ├── index.css                    # ثوابت الألوان الليلية الفلكية @theme + أنماط المكونات والطباعة
│       ├── main.tsx                     # نقطة التثبيت createRoot
│       ├── App.tsx                      # الموجه BrowserRouter والتحميل الكسول React.lazy لـ 9 صفحات
│       ├── types/index.ts               # جميع واجهات TypeScript للطلب والاستجابة والنتائج
│       ├── lib/
│       │   ├── api.ts                   # عميل HTTP مع LRU Cache، AbortSignal، ومؤقتات المهلة
│       │   ├── metadata.ts              # البيانات الوصفية بالعربية للمكاملات والسيناريوهات والتجارب والألوان
│       │   ├── utils.ts                 # تنسيق الأرقام العلمية، تطبيع الأرقام العربية/الفارسية، Parse الصارم
│       │   └── export.ts                # تنزيل الملفات وتصدير JSON و CSV المتوافق مع RFC-4180
│       ├── components/
│       │   ├── Shell.tsx                # الشريط العلوي المتجاوب، مؤشر حالة الخادم، والتذييل
│       │   ├── MathTex.tsx              # عارض معادلات KaTeX المرقمة والمضمنة
│       │   ├── UiPrimitives.tsx         # SectionHeading, MetricItem, AlertBox, SuccessBanner, LoadingState
│       │   └── PlotlyChart.tsx          # مكون Plotly مع Dynamic Import و ResizeObserver وتصدير PNG
│       ├── three/
│       │   ├── runtime.ts               # إنشاء WebGLRenderer، كشف Software GL، الإضاءة PMREM، النجوم، وتنظيف الذاكرة
│       │   ├── models.ts                # نماذج النجم، الكوكب، مركز الكتلة، الجسيم المختزل، وأسهم المتجهات
│       │   ├── OrbitScene.tsx           # مشهد المحاكاة والمقارنة ثلاثي الأبعاد مع سياق WebGL مستمر
│       │   └── ExperimentScene3D.tsx    # 8 مشاهد ثلاثية الأبعاد مخصصة للتجارب الثماني
│       └── pages/                       # Home, Theory, Calculator, SimulationLab, ModelComparison, Experiments, Analysis, Verification, Documentation
└── backend/ & docs/                     # التنفيذ المرجعي القديم بـ FastAPI/Python ووثائق API/Architecture الأولى
```

---

## 2. التكوين الجذري وإدارة الحزم

### `/package.json` (الأسطر 1–50)
- **الهوية والنمط**: الاسم `orbitlab`، الإصدار `1.0.0`، `"type": "module"` لتشغيل ESM مباشرة عبر Node و `tsx`.
- **السكربتات (Scripts)**:
  - `dev`: `"tsx server.ts"` — يشغل خادم Express مع وسيط Vite للتطوير الفوري.
  - `build`: `"vite build --config frontend/vite.config.ts"` — يبني الواجهة إلى `frontend/dist`.
  - `lint`: `"oxlint frontend/src"` — فحص ساكن فائق السرعة لشيفرة الواجهة.
  - `start`: `"node --import tsx server.ts"` — تشغيل الإنتاج على `NODE_ENV=production`.
  - `final:audit`: `"tsx scripts/run_audit.ts"` — تشغيل الاختبارات الـ 80 من سطر الأوامر.
- **الاعتماديات الرئيسية**: `express ^5.1.0`، `react ^19.3.1`، `react-router-dom ^7.18.8`، `three ^0.187.0`، `@react-three/fiber`، `@react-three/drei`، `plotly.js-dist-min ^4.3.1`، `katex ^0.19.1`، `lucide-react ^1.94.0`، `tailwindcss ^4.3.5`، `@radix-ui/*`، `clsx`، `tailwind-merge`، `tsx`.
- **اعتماديات التطوير**: `vite ^8.4.3`، `typescript ~5.8.2`، `oxlint ^1.97.0`، `@vitejs/plugin-react`، `@tailwindcss/vite`.

### `/scripts/run_audit.ts` (الأسطر 1–23)
- يستورد `runFullAudit` من `../server/audit.js`.
- يطبع ملخصاً بالصيغة: `ORBITLAB Audit: {passed}/{total} passed | failed={failed} | unsupported={unsupported} | {durationMs}ms`.
- يطبع أبرز المؤشرات من `report.highlights` ثم قائمة بكل اختبار (`[PASS|FAIL|UNSUPPORTED] id (category) | err=... | tol=... | calc=...`).
- يخرج بالرمز `process.exitCode = 1` إذا كان `report.summary.failed > 0` لضمان عدم تمرير أي خطأ في CI.

---

## 3. نقطة دخول الخادم وطبقة REST API (`/server.ts`)

يحتوي `/server.ts` (570 سطراً) على الخادم الإنتاجي والتطويري مع تحسينات أداء واستقرار متعددة:

### البنية السطرية لملف `/server.ts`
1. **الأسطر 1–30 (الإعدادات الأولية)**:
   - تحديد المسارات `__dirname`، `FRONTEND_DIR = path.join(__dirname, 'frontend')`، `DIST_DIR = path.join(FRONTEND_DIR, 'dist')`.
   - قراءة `APP_VERSION = '1.0.0'`، `PORT = Number(process.env.PORT) || 3000`، `HOST = '0.0.0.0'`، `IS_PROD = process.env.NODE_ENV === 'production'`.
2. **الأسطر 32–85 (التسلسل الآمن والضغط الكسول `Brotli / Gzip`)**:
   - `nonFiniteReplacer`: يحوّل أي رقم غير منتهٍ (`NaN`, `Infinity`, `-Infinity`) أثناء `JSON.stringify` إلى `null` لمنع كسر JSON.
   - واجهة `EncodedPayload`: تخزن `raw: Buffer` ونسخاً مضغوطة كسولياً (`br?: Buffer`, `gz?: Buffer`) يتم إنشاؤها مرة واحدة فقط عند أول طلب يدعمها إذا كان حجم الحمولة `>= 1024` بايت (باستخدام `brotliCompressSync` بمستوى جودة `4` أو `gzipSync` بمستوى `6`).
   - `sendEncodedJson` و `sendJson`: يضبطان الترويسات `Content-Type: application/json; charset=utf-8`، `Vary: Accept-Encoding`، و `Cache-Control` حسب الطلب.
3. **الأسطر 87–118 (الكاش والتسلسل المسبق عند الإقلاع)**:
   - ذاكرة **LRU** بحجم أقصى `RESPONSE_CACHE_LIMIT = 64` عنصراً عبر `cacheGetPayload` و `cacheSetPayload`.
   - عند إقلاع الخادم يتم تسلسل الحمولات الثابتة مسبقاً في الذاكرة: `STATIC_CONSTANTS_PAYLOAD`، `STATIC_PRESETS_PAYLOAD`، `STATIC_EXPERIMENTS_PAYLOAD`، بينما يبقى `cachedAuditPayload` فارغاً حتى أول طلب تدقيق.
4. **الأسطر 120–162 (التحقق وتطبيع الأرقام متعددة اللغات)**:
   - `isPlainObject(v)`: يتأكد أن الدخل كائن غير مصفوفة.
   - `normalizeNumString(raw)`: يوحّد الأرقام العربية-الهندية (`٠–٩`) والفارسية (`۰–۹`) إلى أرقام إنجليزية (`0-9`)، ويستبدل الفاصلة العشرية العربية `٫` بنقطة `.`، ويوحّد شرطات السالب (`−–—`)، ويزيل الفواصل الآلافية `،` والمسافات.
   - `parseNum(value, field, opts)`: يحول النص أو الرقم ويفحص عدم الصلاحية (`NaN` أو غير منتهٍ) وشروط `positive` / `nonNegative` / `integer`.
   - `parseVec2(value, field)`: يقبل `[x, y]` أو `{ x, y }` ويرد مصفوفة `[number, number]`.
5. **الأسطر 164–224 (بناء الإعدادات ومعالجة الأخطاء)**:
   - `configFromBody(body)`: القيم الافتراضية `solver='rk4'`، `G=G_SI`، `rtol=1e-10`، `atol=1e-12`، `collisionRadius=0`، `body1Radius=0`، `body2Radius=0`، `sampleLimit=900`.
   - `configFromPresetBody(body)`: يتحقق من `presetId`، يطبق معاملات التحجيم `timeScale` ضمن `(0, 50]` و `stepScale` ضمن `(0, 100]` مع سقف `steps` بين `[20, 400_000]`.
   - `handleApiError`: يرد برمز `422` لأخطاء `SimulationError` و `SolverError` و `ExperimentError`، و `404` إذا لم يوجد السيناريو، و `400` لأخطاء المدخلات الأخرى.
6. **الأسطر 226–245 (أمان Express وحجم الطلب)**:
   - تعطيل ترويسة `x-powered-by`، وإضافة `X-Content-Type-Options: nosniff`، `Referrer-Policy: strict-origin-when-cross-origin`، `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
   - حد `express.json({ limit: '256kb' })` مع التقاط أخطاء `entity.too.large` (`413`) و `entity.parse.failed` (`400`).

### جدول مسارات REST API الـ 11 (الأسطر 247–512)

| المسار (Endpoint) | الأسطر | الوظيفة والمنطق البرمجي | التخزين المؤقت (Cache) |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | 247–258 | يُرجع حالة الخادم، `version`، المحرك، قائمة المكاملات الستة، والوقت `timestamp` | `no-store` |
| `GET /api/constants` | 260–262 | يُرجع الثوابت الفيزيائية (`G`, `AU`, `DAY`, `YEAR`, `M_SUN`, `M_EARTH`, `M_MOON`) ووحدات التحويل | `STATIC_CONSTANTS_PAYLOAD` + `max-age=3600` |
| `GET /api/presets` | 264–266 | يُرجع المصفوفة الكاملة للسيناريوهات الـ 8 المعرفة مسبقاً | `STATIC_PRESETS_PAYLOAD` + `max-age=3600` |
| `POST /api/calculator/reduced-mass` | 269–354 | يحسب `m1`, `m2`, `M`, `μ`, `ratio`, `m1Fraction`, `m2Fraction` مع تحويل الوحدات (`kg`, `M_sun`, `M_earth`, `M_moon`, `g`) والتحقق من الفيضان الحسابي وإنتاج 5 خطوات حسابية مفصلة | — |
| `POST /api/simulation/two-body` | 357–388 | يشغّل محاكاة الجسمين `simulateTwoBody`، واختيارياً عند `includeReduced: true` يضيف طبقة الكتلة المختزلة المتطابقة | — |
| `POST /api/simulation/reduced-mass` | 390–399 | يشغّل محاكاة الجسيم الفعال الواحد `simulateReducedMass` في إطار مركز الكتلة | — |
| `POST /api/simulation/preset` | 401–435 | يحاكي سيناريو مسبقاً مع دعم `solver`, `timeScale`, `stepScale`, `sampleLimit`, `includeReduced` ويرجع `runtimeMs` | مفتاح LRU `preset:...` + `max-age=60` |
| `POST /api/simulation/compare` | 437–457 | ينفذ `compareModels` بين نموذج الجسمين ونموذج الكتلة المختزلة لسيناريو مسبق أو إدخال مخصص | مفتاح LRU `compare:...` عند استخدام `presetId` |
| `GET /api/experiments` | 460–462 | يُرجع الفهرس التوصيفي للتجارب العلمية الثماني مع معاملاتها الافتراضية | `STATIC_EXPERIMENTS_PAYLOAD` + `max-age=3600` |
| `POST /api/experiments/:experimentId/run` | 464–492 | يشغّل التجربة المطلوبة مع تمرير `params` المخصصة، ويرد بالبيانات والجداول والإحصاءات | مفتاح LRU `exp:...` |
| `GET /api/audit/run` | 495–507 | ينفذ `runFullAudit()` (الاختبارات الـ 80). يدعم `?refresh=1` لتجاوز الكاش وإعادة التشغيل | `cachedAuditPayload` |
| `ALL /api/{*splat}` | 510–512 | يُرجع `{ detail: 'Not found' }` برمز `404` لأي مسار `/api/` غير معرف قبل الوصول إلى SPA fallback | — |

### تكامل Vite وإصلاح WebSocket في التطوير (الأسطر 514–563)
- في وضع **التطوير (`!IS_PROD`)**: يُنشئ خادم Vite في وضع `middlewareMode` مع `server: { hmr: false, ws: false }`.
- **الأسطر 524–536 (حل خطأ WebSocket)**: يعترض الطلب `GET /@vite/client`، يمرره عبر `vite.transformRequest('/@vite/client')`، ويستبدل استدعاء `transport.connect(createHMRHandler(handleMessage));` بتعليق آمن لأن البيئة تعطل اتصالات WebSocket الخاصة بـ HMR، وبذلك تختفي أخطاء `Unhandled Rejection: WebSocket closed without opened` تماماً من المتصفح.
- في وضع **الإنتاج (`IS_PROD`)**: يخدم ملفات `frontend/dist/assets` بترويسة `max-age=1y, immutable` ويقدم `index.html` بترويسة `no-cache` لجميع مسارات الواجهة.

---

## 4. محرك الفيزياء والرياضيات والتحليل العددي (`/server/*.ts`)

### 4.1 الثوابت الفيزيائية والوحدات (`/server/constants.ts` — 29 سطراً)
- **الثوابت المرجعية (الأسطر 1–9)**:
  - `G_SI = 6.67430e-11` ($\text{m}^3\cdot\text{kg}^{-1}\cdot\text{s}^{-2}$ — ثابت الجذب العام CODATA 2018).
  - `AU = 1.495978707e11` متر (الوحدة الفلكية IAU 2012).
  - `DAY = 86400` ثانية، و `YEAR = 365.25 * DAY = 31557600` ثانية (السنة اليوليانية).
  - `M_SUN = 1.98847e30` كغ، `M_EARTH = 5.9722e24` كغ، `M_MOON = 7.342e22` كغ.
- **جداول تحويل الوحدات (الأسطر 11–28)**:
  - `MASS_UNITS`: `kg` ($1$), `g` ($10^{-3}$), `M_earth` (`M_EARTH`), `M_moon` (`M_MOON`), `M_sun` (`M_SUN`).
  - `LENGTH_UNITS`: `m` ($1$), `km` ($10^3$), `AU` (`AU`).
  - `TIME_UNITS`: `s` ($1$), `day` (`DAY`), `year` (`YEAR`).

### 4.2 ميكانيكا الجسمين والكميات المحفوظة (`/server/twobody.ts` — 255 سطراً)
1. **الأنواع والطول الآمن (الأسطر 1–31)**:
   - `Vec2 = [number, number]` و `Vec3 = [number, number, number]`.
   - دالة `hypot2(dx, dy)`: تستخدم مساراً سريعاً `Math.sqrt(dx*dx + dy*dy)` إذا كانت القيم بين `1e-150` و `1e150`، وإلا تنتقل إلى `Math.hypot` لمنع الفيضان أو النقصان العائم (Underflow/Overflow). ومثلها `norm2` و `norm3`.
   - الضرب النقطي والاتجاهي: `dot2`, `dot3`, `cross3`.
2. **الكتلة المختزلة ومركز الكتلة (الأسطر 33–77)**:
   - `reducedMass(m1, m2)`: تستخدم الصيغة المقاومة للفيضان:
     $$\mu = \frac{m_{\text{small}}}{1 + m_{\text{small}} / m_{\text{large}}}$$
     بحيث تعمل بدقة تامة حتى عند كتل ضخمة مثل $10^{200}\,\text{kg}$ أو نسب ضئيلة مثل $10^{-15}$.
   - `totalMass(m1, m2)`: $M = m_1 + m_2$.
   - `reducedMassRatio(m1, m2)`: تحسب النسبة اللابعدية $\mu/M = \frac{q}{(1+q)^2}$ حيث $q = m_{\text{small}}/m_{\text{large}}$.
   - `centerOfMass(m1, m2, r1, r2)` (الأسطر 59–77): تحسب $\mathbf{R}_{\text{cm}} = \frac{m_1\mathbf{r}_1 + m_2\mathbf{r}_2}{m_1+m_2}$ مع مسار احتياطي بأوزان مقيّسة عند فيضان `m1 + m2`.
3. **الزخم، الموضع النسبي، وقانون الجذب (الأسطر 79–162)**:
   - `linearMomentum`: $\mathbf{P} = m_1\mathbf{v}_1 + m_2\mathbf{v}_2$.
   - `relativePosition`: $\mathbf{r} = \mathbf{r}_1 - \mathbf{r}_2$، و `relativeVelocity`: $\mathbf{v} = \mathbf{v}_1 - \mathbf{v}_2$.
   - `gravitationalForceMagnitude`: $F = \frac{G m_1 m_2}{r^2}$، مع دالة `accelMagOverDistSq(G, m, r)` التي تعيد حساب `G * (m / r) * (1 / r)` لتفادي فيضان `r * r` في المسافات الفلكية الهائلة.
   - `gravitationalAccelerations` (2D) و `gravitationalAccelerations3D` (3D): تحققان **قانون نيوتن الثالث** بدقة:
     $$\mathbf{a}_1 = +\frac{G m_2}{|\mathbf{r}_2 - \mathbf{r}_1|^3}(\mathbf{r}_2 - \mathbf{r}_1), \qquad \mathbf{a}_2 = -\frac{G m_1}{|\mathbf{r}_2 - \mathbf{r}_1|^3}(\mathbf{r}_2 - \mathbf{r}_1)$$
   - `relativeAcceleration`: $\ddot{\mathbf{r}} = -\frac{G(m_1+m_2)}{|\mathbf{r}|^3}\mathbf{r}$.
4. **الطاقة والزخم الزاوي (الأسطر 164–255)**:
   - `kineticEnergy`: $K = \frac{1}{2}m_1 v_1^2 + \frac{1}{2}m_2 v_2^2$.
   - `potentialEnergy`: $U = -\frac{G m_1 m_2}{r}$.
   - `mechanicalEnergy` و `mechanicalEnergy3D`: تعيدان `{ kinetic, potential, total }` حيث $E = K + U$.
   - `specificEnergy`: $\varepsilon = \frac{1}{2}v^2 - \frac{G(m_1+m_2)}{r}$.
   - `angularMomentum` (الزخم الزاوي المستوي $L_z = x p_y - y p_x$)، `angularMomentum3D` ($\mathbf{L} = \sum \mathbf{r}_i \times m_i\mathbf{v}_i$)، `linearMomentum3D`، `relativeAngularMomentum` ($\mu(\mathbf{r}\times\mathbf{v})$)، و `specificAngularMomentum` ($h = |\mathbf{r}\times\mathbf{v}|$).

### 4.3 العناصر المدارية والتصنيف المخروطي (`/server/orbital.ts` — 83 سطراً)
- واجهة `OrbitalElements` (الأسطر 3–18): تضم `G, totalMass, mu, separation, relativeSpeed, specificEnergy, specificAngularMomentum, eccentricity, semiMajorAxis, orbitalPeriod, periapsis, apoapsis, impactParameter, circularVelocity, escapeVelocity, orbitType`.
- `circularVelocity(G, m1, m2, r)` = $\sqrt{\frac{G(m_1+m_2)}{r}}$، و `escapeVelocity(G, m1, m2, r)` = $\sqrt{\frac{2G(m_1+m_2)}{r}}$.
- `classifyOrbit(energy, ecc, r, muG)` (الأسطر 28–35):
  - يحسب المقياس اللابعدي للطاقة `scale = muG / r`؛ إذا كان `|energy| <= 1e-10 * scale` يُصنّف المدار `parabolic`.
  - وإلا إذا كان `ecc < 1e-6` يُصنّف `circular`، وإن كان `energy < 0` فـ `elliptical`، وإن كان `energy > 0` فـ `hyperbolic`.
- `orbitalElements(m1, m2, r1, r2, v1, v2, G)` (الأسطر 37–82):
  - يحسب متجه التسارع النيوتني غير الصفري فقط إذا كان $|h| \ge 10^{-14}\max(1, rv)$؛ وإلا في حالة التصادم المباشر (سقوط حر بزخم زاوي صفري) يعيّن $e = 1$ و $h = 0$ دون أي قسمة خاطئة.
  - معادلة اللاتمركزية:
    $$e = \sqrt{\max\left(0, 1 + \frac{2\varepsilon h^2}{\mu_G^2}\right)}, \qquad \mu_G = G(m_1+m_2)$$
  - للقطع الناقص/الدائري: $a = -\frac{\mu_G}{2\varepsilon}$، الزمن الدوري $T = 2\pi\sqrt{\frac{a^3}{\mu_G}}$، الحضيض $r_p = a(1-e)$، والأوج $r_a = a(1+e)$.
  - للقطع المكافئ: $r_p = \frac{h^2}{2\mu_G}$ و $a = T = r_a = \text{null}$.
  - للقطع الزائد: $a = -\frac{\mu_G}{2\varepsilon} < 0$، $r_p = a(1-e) > 0$، ومعامل التصادم $b = \frac{|h|}{\sqrt{2\varepsilon}}$.

### 4.4 السيناريوهات المسبقة (`/server/presets.ts` — 216 سطراً)
يعرف الملف 8 سيناريوهات موزونة تماماً في إطار مركز الكتلة ($\mathbf{P}_{\text{tot}} = 0$):
1. `circular`: نظام شمس–أرض دائري ($r=1\,\text{AU}$, $v=v_c$, $e \approx 0$).
2. `elliptical`: مدار إهليلجي واضح ($v_0 = 0.82\,v_c$, دورة $1.1$ سنة).
3. `parabolic`: مدار مكافئ حرج عند سرعة الإفلات تماماً ($v_0 = \sqrt{2}\,v_c$, $E \approx 0$).
4. `hyperbolic`: مدار هروب زائدي ($v_0 = 1.5\,v_c$, $E > 0$).
5. `equal-mass`: جسمان متساويان ($m_1 = m_2 = M_\odot$) يدوران حول مركز الكتلة في المنتصف.
6. `unequal-mass`: نسبة كتلة متباينة ($m_1 = M_\odot, m_2 = 0.25 M_\odot$).
7. `extreme-ratio`: نسبة كتلية متطرفة ($m_2 / m_1 = 10^{-8}$) لإظهار انطباق المسار الفعلي على الكتلة المختزلة.
8. `earth-moon`: نظام الأرض والقمر الحقيقي ($r = 3.844\times 10^8\,\text{m}$, $T \approx 27.3\,\text{days}$، 3 دورات).

### 4.5 المكاملات العددية وخوارزمية Dormand–Prince (`/server/integrators.ts` — 461 سطراً)
يدعم النظام **6 مكاملات عددية** في `SUPPORTED_SOLVERS`:
- `euler`: أويلر الصريح ($O(\Delta t)$).
- `symplectic-euler`: أويلر التناظري/شبه الضمني ($O(\Delta t)$، يحفظ البنية الهاملتونية تقريبياً).
- `rk4`: رونج–كوتا الكلاسيكي من الرتبة الرابعة ($O(\Delta t^4)$، 4 تقييمات للخطوة).
- `leapfrog`: قفز الضفدع KDK التناظري ($O(\Delta t^2)$، متناظر زمنياً).
- `verlet`: فيرليت للسرعة Velocity Verlet ($O(\Delta t^2)$، مكافئ لـ KDK مع إخراج فوري للسرعة).
- `dop853`: تسمية الواجهة لخوارزمية **Dormand–Prince 5(4) التكيفية ذات خاصية FSAL** واستيفاء هارير–نورست–وانر الرباعي الكثيف.

تفاصيل التنفيذ في `/server/integrators.ts`:
- **الأسطر 37–176 (`integrateFixedStep`)**:
  - يخصص مسبقاً مصفوفات `Float64Array` واحدة لكل حلقة (`yTmp`, `k1`, `k2`, `k3`, `k4`, `a0Buf`, `a1Buf`, `vHalfBuf`) بدلاً من إنشاء مصفوفات جديدة في كل خطوة زمنية لتصفير ضغط جامع القمامة (GC).
  - لخوارزميتي `leapfrog` و `verlet`، يستخدم `accelInto(t, pos, out)` لحساب التسارع مباشرة دون تقييم المشتقة على متجه الحالة الكامل.
  - عند حدوث `NaN` أو `Infinity` يرمي `SolverError` مباشرة، وعند تحقق شرط `event` يعيد قيمة حدث موجبة يمكن استغلالها مع `stop=true` لإيقاف المحاكاة عند التصادم.
- **الأسطر 183–416 (`integrateAdaptive` — DOPRI5 FSAL)**:
  - معاملات مصفوفة بوتشر الكاملة (`A21..A76`, `B1..B7`, `E1..E7` لحساب فرق الخطأ بين الرتبتين الخامسة والرابعة).
  - الاستفادة من **FSAL** (First Same As Last): إعادة استخدام `k7` كـ `k1` في الخطوة المقبولة التالية.
  - حساب مقياس الخطأ المعياري `errNorm` مقارنةً بـ `atol + rtol * max(|y_i|, |yNext_i|)`.
  - تحكم تكيفي في طول الخطوة بعامل أمان `0.9` ومعامل تقليص/تكبير محصور بين `[0.2, 5.0]`، مع حد أقصى للخطوة `(tEnd - tStart)/25` وحد أقصى للتكرارات `500_000`.
  - **Dense Output (الأسطر 310–353)**: عند كل خطوة مقبولة، تُقيّم قيم كثيرة الحدود المكعبة/الرباعية من الرتبة الرابعة (`d1, d3, d4, d5, d6, d7`) في شبكة الزمن المحددة `tEval` بدقة عالية دون تغيير خطوات التكامل الفعلية.
- **الأسطر 440–460 (`convergenceOrder`)**: تحسب رتبة التقارب التجريبية بميل خطأ $L_2$ اللوغاريتمي بين شبكتين متتاليتين.

### 4.6 محرك المحاكاة، كشف التصادم، والمقارنة (`/server/simulation.ts` — 1131 سطراً)
1. **التحقق الصارم من الإعدادات (`validateConfig`, الأسطر 64–155)**:
   - يحسب نصف قطر التصادم الفعال `collisionRadius = Math.max(rawCollisionRadius, body1Radius + body2Radius)`.
   - يقيد `sampleLimit` بين `[2, 10_000]`.
   - يتحقق من موجبة `m1, m2, totalTime, G, rtol, atol` وعدد الخطوات `steps` في `[20, 400_000]`.
   - يتحقق من عدم وجود فيضان حسابي في `m1 + m2`, `G * M`, الطاقة الأولية `e0`, والزخم الزاوي الأولي `l0`.
   - يرفض المسافة الأولية الصفرية أو تداخل الأجسام الابتدائية (`r0Sep <= collisionRadius`) برمي `SimulationError`.
2. **خوارزمية كشف التصادم المنحني الدقيق (`makeCollisionEvent`, الأسطر 299–465)**:
   - لا يكتفي بفحص نهاية الخطوة الزمنية: إذا كانت المسافة في البداية والنهاية أكبر من $R_{\text{col}}$، يستخدم تقدير القرب الخطي `segmentMinDistanceToOrigin`، وعند الاشتباه بالاقتراب ينفّذ **8 خطوات RK4 دقيقة** (`rk4MicroStep`) عبر الفترة $[t_{\text{prev}}, t_{\text{curr}}]$.
   - إذا انخفضت المسافة تحت عتبة التحقق، يجري **بحث المقطع الذهبي (Golden-Section Search — 24 تكراراً)** لتحديد أصغر مسافة منحنية حقيقية $r_{\min}$ ضمن الخطوة.
   - إذا قطع المسار سطح التصادم ($r \le R_{\text{col}}$)، يجري **44 تكرار تنصيف (Bisection)** على مسار RK4 حتى دقة زمنية تقارب `1e-11 * radius` لاستخراج `time`, `separation`, `relativeSpeed`, `r1`, `r2` بدقة فائقة.
3. **حاجز العبور الصفري (Anti-Tunneling Zero-Crossing) للأنصاف القطر الصفرية**:
   - في كل من `simulateTwoBody` (الأسطر 467–678) و `simulateReducedMass` (الأسطر 680–844): عندما يكون `collisionRadius <= 0` وتنعكس إشارة متجه المسافة النسبية خطياً (`dot <= 0 && cross <= 1e-10 * prevR * currR`)، يوقف المحاكاة كحدث `zero-crossing` لمنع الانفجار الرقمي لقوة $1/r^2$ عند التصادم النقطي.
4. **مقارنة النماذج (`compareModels`, الأسطر 988–1130)**:
   - يشغل `simulateTwoBody` و `simulateReducedMass` بنفس الشبكة الزمنية ويمرر البيانات عبر مسار أحادي المرور (`single-pass`) يحسب الإحصاءات الدقيقة (`maxPositionDiff`, `meanPositionDiff`, `finalPositionDiff`, `maxVelocityDiff`, `meanVelocityDiff`, `finalVelocityDiff`, ومقارنة الطاقة والزخم الزاوي) على كل النقاط الكاملة مع أخذ عينات مخففة (`sampleLimit`) للرسم دون استهلاك ذاكرة الواجهة.

### 4.7 المختبر البحثي والتجارب الثماني (`/server/experiments.ts` — 590 سطراً)
يضم الملف `EXPERIMENTS` مع 8 تجارب علمية محكومة (مع سقف `MAX_TABLE_ROWS = 40` للجدول المرجَع للواجهة):
1. `reduced-mass-ratio` (الأسطر 85–138): يمسح نسبة الكتلة $m_2/m_1 \in [10^{-6}, 1]$ على محور لوغاريتمي ويقيس $\mu/M$ وحدّه النظري عند التماثل ($0.25$) والتناهي الصغري ($\mu \to m_2$).
2. `force-separation` (الأسطر 140–179): يثبت ميل قانون التربيع العكسي $F \propto r^{-2}$ بانحدار لوغاريتمي $\text{slope} \approx -2.0$.
3. `velocity-orbit` (الأسطر 181–242): يمسح نسبة السرعة $v/v_c \in [0.55, 1.55]$ ليرصد التحول من الإهليلجي إلى الدائري ($\approx 1.0$) فالمكافئ ($\sqrt{2}$) فالزائدي، مع حفظ المحاكاة الحية لـ 4 مسارات ممثلة.
4. `energy-conservation` (الأسطر 251–310): يقارن ثبات الطاقة الميكانيكية $\Delta E / |E_0|$ عبر 5 دورات لـ 4 مكاملات (`euler`, `rk4`, `verlet`, `leapfrog`).
5. `angular-momentum` (الأسطر 312–367): يقارن ثبات الزخم الزاوي الكلي $\Delta L_z / |L_0|$ لنفس المكاملات الأربعة.
6. `integrator-comparison` (الأسطر 369–431): مقارنة شاملة لـ 5 مكاملات عبر 4 دورات تشمل الانحراف الطاقي، انحراف الزخم، زمن التنفيذ، وتقارب $E$ و $L$.
7. `timestep-sensitivity` (الأسطر 433–490): يمسح $\Delta t$ على شبكة لوغاريتمية لـ `euler`, `verlet`, `rk4` ويستخرج الرتب التجريبية الفعلية `observedOrders` ($O(\Delta t)$, $O(\Delta t^2)$, $O(\Delta t^4)$).
8. `extreme-ratio` (الأسطر 492–549): يقيس انحراف حركة الجسم الثقيل $r_1$ وتلاشي المسافة إلى مركز الكتلة عندما تتدرج $m_2/m_1$ من $1$ حتى $10^{-10}$.

### 4.8 حزمة التدقيق العلمي الشامل (`/server/audit.ts` — 2043 سطراً)
تنفذ الدالة `runFullAudit()` **80 اختباراً علمياً وبرمجياً** موزعة على 9 فئات رسمية (النتيجة المعتمدة: **79 PASS, 0 FAIL, 1 UNSUPPORTED**):
1. **`phys-*` (الفيزياء والرياضيات الأساسية، الأسطر 278–592)**: قانون التربيع العكسي، اتجاه متجه القوة، قانونا نيوتن الثاني والثالث، تناظر $\mu$ وأمان الفيضان حتى $10^{200}\,\text{kg}$، حفظ الطاقة والزخم ومركز الكتلة في إطار متحرك، محاكاة مدارية ثلاثية الأبعاد مائلة بزاوية $35^\circ$، وتكافؤ الجسمين مع الكتلة المختزلة ومعامل التصادم الزائدي $b$.
2. **`int-*` (سلوك المكاملات، الأسطر 597–680)**: رتبة تقارب `rk4` على $y'=-2y$ ($O(h^4)$)، تكافؤ `leapfrog` و `verlet`، استقرار `symplectic-euler` مقابل `euler` عبر 3 دورات، ودقة `dop853`.
3. **`orb-*` (الأنظمة المدارية، الأسطر 685–970)**: المدارات الدائرية، الإهليلجية ($e=0.5$ و $e=0.9$)، المكافئ، الزائدي، التصادم السقوطي الحر، رفض التداخل الابتدائي، تناظر تساوي الكتلتين، تناظر تبديل الجسمين، المدار التراجعي ($L_z < 0$)، نسب الكتل الضئيلة $10^{-12}$ والأبعاد $10^{15}\,\text{m}$ و $10^3\,\text{m}$، ووسم حالة الأجسام الثلاثة (`orb-three-body`) بـ `UNSUPPORTED` بشفافية علمية.
4. **`solar-*` (نظام الشمس والأرض، الأسطر 975–1076)**: مطابقة الزمن الدوري مع قانون كبلر الثالث $T = 1\,\text{yr}$ وثبات الطاقة.
5. **`conv-*` (مسح شبكة التقارب، الأسطر 1081–1182)**: يختبر جميع المكاملات الخمسة ثابتة الخطوة على $N \in \{100, 300, 600, 1200, 2400, 4800, 9600\}$ عند الزمن $t = 0.75\,T$ ويسجل جدول التقارب الكامل `convergenceTable`.
6. **`edge-*` (الحالات الحدية ووحدات SI، الأسطر 1187–1247)**: رفض الكتل السالبة/الصفرية والخطوات المتطرفة وفحص ثوابت SI.
7. **`req-*` (سيناريوهات التحقق السبعة، الأسطر 1252–1613)**: قانونا كبلر الثاني ($\frac{dA}{dt} = \frac{h}{2}$) والثالث، الهروب مع تحقق $v_\infty = \sqrt{2\varepsilon}$، التصادم المباشر والمائل، تساوي الكتلتين، الكتلة الضئيلة ($10^{-12}, 10^{-15}$)، اختبار الزمن الطويل لـ **1000 دورة مدارية** بمقارنة Verlet مقابل RK4، والاستقلال الغاليلي عن الإحداثيات (إزاحة الموضع والسرعة).
8. **`ref-*` (الحلول التحليلية المستقلة، الأسطر 1618–1863)**: مقارنة المحاكاة العددية ضد حلول نيوتن–رافسون المستقلة لمعادلة كبلر الإهليلجية $M = E - e\sin E$، معادلة كبلر الزائدية $M_h = e\sinh H - H$، معادلة باركر للمدار المكافئ، حساب يدوي لوحدات $G=1$، الدوران المكاني بزاوية $37^\circ$، وتصنيف الطاقة الصفرية الحرجة.
9. **`col-*` (حدود التصادم و IEEE-754، الأسطر 1868–2016)**: دقة سطح التصادم حتى مع خطوات زمنية خشنة (`N=40`)، النفق الكمي الكاذب عند العبور، العبور المماسي الآمن دون تصادم زائف، وجمع نصفي القطرين `body1Radius + body2Radius`.

---

## 5. معمارية الواجهة الأمامية والتهيئة والأدوات (`/frontend/`)

### 5.1 تهيئة Vite و HTML و CSS ونقطة الدخول
- **`/frontend/vite.config.ts` (52 سطراً)**: يضبط `root: __dirname`، يعطل `hmr: false` و `ws: false`، يخرج البناء إلى `frontend/dist` بهدف `es2020`، ويقسم الحزم عبر `manualChunks` إلى 4 حزم مستقلة: `vendor-plotly`، `vendor-three`، `vendor-katex`، و `vendor-react`.
- **`/frontend/index.html` (30 سطراً)**: يضبط `<html lang="ar" dir="rtl" class="dark">`، العنوان والوصف الدلاليين، ويحمّل خطوط Google Fonts: `Alexandria` للعناوين، `IBM Plex Sans Arabic` للنصوص، و `IBM Plex Mono` للأرقام والرموز العلمية.
- **`/frontend/src/index.css` (232 سطراً)**:
  - يستورد `@import "tailwindcss";` و `@import "katex/dist/katex.min.css";`.
  - يضبط متغيرات `@theme` للهوية الليلية الفلكية (`--color-canvas: #05080f`, `--color-surface: #0b1120`, `--color-sky: #38bdf8`, `--color-amber: #f5b841`, `--color-gold: #f5a524`, `--color-teal: #2dd4bf`, `--color-violet: #a78bfa`).
  - يحتوي على فئات التصميم الموحدة: `.obs-card`, `.obs-panel`, `.obs-input`, `.obs-btn-primary`, `.obs-btn-gold`, `.obs-btn-secondary`, `.obs-grid-bg`, `.lab-slider`, وتنسيقات `@media print` و `prefers-reduced-motion`.
- **`/frontend/src/main.tsx` (14 سطراً)** و **`/frontend/src/App.tsx` (53 سطراً)**:
  - يغلّف التطبيق في `BrowserRouter` ومكون `Shell`، مع مكون `ScrollToTop` لإرجاع التمرير للأعلى عند التنقل.
  - يحمّل `Home` فوراً، بينما تُحمّل الصفحات الثماني الأخرى كسولياً عبر `React.lazy` و `<Suspense>` لتحسين سرعة التحميل الأولي، مع توجيه `*` إلى `/`.

### 5.2 الأنواع والمكتبات المساعدة (`types/` و `lib/`)
- **`/frontend/src/types/index.ts` (266 سطراً)**: يطابق بدقة عقود الخادم (`Vec2`, `SolverId`, `MassUnit`, `Health`, `Constants`, `Preset`, `SimulationRequestPayload`, `CollisionInfo`, `OrbitElements`, `SimulationSeries`, `SimulationResult`, `CompareResult`, `CalculatorResult`, `ExperimentResult`, `AuditReport`, `ConvergenceRow`).
- **`/frontend/src/lib/api.ts` (262 سطراً)**:
  - كاش محلي من نوع **LRU** بحد `CLIENT_CACHE_LIMIT = 40` لـ `POST /simulation/preset` و `POST /simulation/compare` و `POST /experiments/:id/run`.
  - فئة `ApiError(status, message)` ودالة `isAbortError`.
  - دالة `request<T>` تربط بين إشارة الإلغاء الخارجية (`AbortSignal`) ومؤقت مهلة تلقائي (`timeoutMs`: 30 ثانية افتراضياً، 5 ثوانٍ لفحص الحالة، 60 ثانية للتدقيق الشامل) لمنع تعليق الطلبات أو تداخل سباقات البيانات.
- **`/frontend/src/lib/metadata.ts` (299 سطراً)**: يوفّر القواميس الموحدة للواجهة: `SOLVER_META` و `SOLVER_ORDER_IDS` (الرتب والمميزات والعيوب بالعربية)، `MASS_UNIT_META`، `ORBIT_CLASS_AR`، `PRESET_AR`، `PHYSICS_COLORS`، `EXPERIMENT_PARAM_FIELDS`، `EXPERIMENT_AR_INFO`، و `METRIC_LABEL_AR`.
- **`/frontend/src/lib/utils.ts` (60 سطراً)**: دوال `cn`, `formatSci` (توحيد الترميز العلمي للواجهة), `formatFixed`, `formatDuration`, `normalizeDigits` (تطبيع الأرقام العربية/الفارسية في المتصفح قبل الإرسال), `parseStrictNumber` (يرفض النصوص الفارغة وغير المنتهية), و `isVec2`.
- **`/frontend/src/lib/export.ts` (31 سطراً)**: `downloadBlob`, `exportJson`, و `exportCsv` مع هروب اقتباسات RFC-4180 لضمان فتح ملفات CSV في Excel و Python بلا أخطاء.

---

## 6. المكونات المشتركة ومحرك الرسوم ثلاثية الأبعاد (`components/` و `three/`)

### المكونات المشتركة (`/frontend/src/components/`)
- **`Shell.tsx` (214 سطراً)**:
  - شريط تنقل علوي ثابت (`sticky`) بشعار `OrbitMark` SVG، وروابط المسارات التسعة (`NAV_LINKS`)، ومؤشر حالة حي يفحص `/api/health` ويعرض حالة الخادم والوحدات (`SI`)، وقائمة منسدلة متجاوبة للهواتف، وتذييل يختفي في مسار `/simulation` وعند الطباعة ويربط بالتقرير البحثي `/research/ORBITLAB_Research_Report.pdf`.
- **`MathTex.tsx` (50 سطراً)**:
  - مكون `React.memo` يلف `katex.render` لعرض المعادلات السطرية أو الكتلية مع أرقام المعادلات (`equationNumber`) واتجاه `dir="ltr"` للمعادلات الرياضية داخل الصفحة العربية.
- **`UiPrimitives.tsx` (153 سطراً)**:
  - المكونات القابلة لإعادة الاستخدام: `SectionHeading`, `MetricItem`, `AlertBox`, `SuccessBanner`, و `LoadingState`.
- **`PlotlyChart.tsx` (256 سطراً)**:
  - مكون `React.memo` يستورد `plotly.js-dist-min` ديناميكياً عند الحاجة فقط، يحدّث الرسوم عبر `Plotly.react`، يتكيف تلقائياً مع تغيير حجم الحاوية باستخدام `ResizeObserver` مربوط بـ `requestAnimationFrame`، يوفر زر تصدير PNG بدقة `1280×680`، وينظف الذاكرة عبر `Plotly.purge()` عند الإزالة.

### محرك الرسوم ثلاثية الأبعاد (`/frontend/src/three/`)
- **`runtime.ts` (390 سطراً)**:
  - `isSoftwareGl` و `hasWebGLSupport`: يكشفان وجود WebGL والرسوم البرمجية (SwiftShader/llvmpipe) لضبط `pixelRatio` بين `1` و `2` تلقائياً.
  - `createStudioRenderer`: يفعّل `ACESFilmicToneMapping` وتنعيم الحواف.
  - `setupStudioScene`: يبني بيئة إضاءة HDR عبر `PMREMGenerator` + `RoomEnvironment` مع إضاءة رئيسية ونصف كروية وحافية.
  - `afterDraw`: يطبّق `fenceSync` على WebGL2 في بيئات Software GL لمنع تراكم إطارات التصيير.
  - `createStarfield`: يرسم آلاف النجوم بـ `InstancedMesh` واحدة وبذرة LCG حتمية (`42197`).
  - مولدات أنسجة Canvas المخزنة مؤقتاً (`getPolarGridCanvas`, `createSolarTexture`, `createPlanetTexture`) ودالة `disposeSceneResources` لتحرير كل هندسة ونسيج ومادة دون تسريب ذاكرة GPU.
- **`models.ts` (261 سطراً)**:
  - `createPrimaryBody`: مجموعة من 5 أجزاء (لبّ النجم بنسيج شمس، هالة داخلية، توهج خارجي، حلقة استوائية، دبابيس قطبية + `PointLight`).
  - `createSecondaryBody`: مجموعة من 4 أجزاء (كوكب بنسيج، غلاف جوي، حلقة، وطوق محوري).
  - `createBarycenterGimbal`: محاور جيروسكوبية ثلاثية من 5 أجزاء لتمييز مركز الكتلة $\mathbf{R}_{\text{cm}}$.
  - `createReducedParticle`: جسيم الكتلة المختزلة من 3 أجزاء شبه شفافة.
  - `createVectorArrow`: أسهم متجهات السرعة والقوة مع متجهات مساعدة قابلة لإعادة الاستخدام (`_dir`, `_quat`).
- **`OrbitScene.tsx` (717 سطراً)**:
  - ينشئ **سياق WebGL مستمراً** يُثبت مرة واحدة عند فتح المكون ولا يُعاد إنشاؤه عند تغيير القيم أو السيناريوهات (لحل مشكلة توقف العرض نهائياً).
  - يخصص متجهات `THREE.Vector3` (`_p1.._targetLook`) خارج حلقة الإطارات لمنع استهلاك الذاكرة في `requestAnimationFrame`.
  - يدعم وضع المحاكاة الثنائية (الجسمان، مركز الكتلة، شبح الكتلة المختزلة اختيارياً، خط المسافة المتقطع، متجهات السرعة وقوتي نيوتن الثالث) ووضع `compareMode` (رسم الفارق `deltaLine` بين النموذجين).
  - يوفر 3 زوايا كاميرا فورية (`perspective`, `top`, `side`)، حركة تلقائية `autoAdvanceSpeed` للعرض الترحيبي أو متابعة خارجية `progress`، ومعالجة حوادث `webglcontextlost`.
- **`ExperimentScene3D.tsx` (517 سطراً)**:
  - يرسم مشهداً ثلاثي الأبعاد تفاعلياً مخصصاً لكل واحدة من التجارب الثماني (أشرطة ثلاثية الأبعاد لنسبة الكتلة، قمع الجهد الجذبي $-1/r$ مع أسهم التربيع العكسي، أنابيب مخروطية متداخلة لتغيّر السرعة، جدران خطأ لوغاريتمية ثلاثية الأبعاد لمقارنة المكاملات، أنابيب ميل $O(\Delta t^p)$، ومدار ثنائي حي يوضح انزلاق مركز الكتلة في النسب المتطرفة).

---

## 7. صفحات التطبيق التسع تفصيلياً (`frontend/src/pages/`)

1. **`Home.tsx` (395 سطراً — الصفحة الرئيسية `/`)**:
   - مشهد `OrbitScene` بطولي في الأعلى يتبدل فيه المستخدم بين 4 سيناريوهات (`circular`, `elliptical`, `equal-mass`, `hyperbolic`) بسرعة `autoAdvanceSpeed=0.075`، شريط مؤشرات حي يقرأ `/api/constants` و `/api/presets`، بطاقات المعادلات المرجعية بـ KaTeX، وروابط منظمة للأقسام الستة الرئيسية.
2. **`Theory.tsx` (368 سطراً — الأساس النظري `/theory`)**:
   - فهرس جانبي ثابت يقود 9 فصول علمية تشمل معادلات نيوتن، الاختزال إلى مركز الكتلة، إثبات $\mu$، تصنيف المدارات، جدول المقاطع المخروطية، مثال نظام الأرض والقمر المحلول رقمياً، رسم SVG هندسي للإحداثيات ($\mathbf{r}=\mathbf{r}_1-\mathbf{r}_2$)، وجدول الرموز الفيزيائية الـ 15.
3. **`Calculator.tsx` (502 سطراً — الحاسبة الفيزيائية `/calculator`)**:
   - يضم `UnitConverterCard` لتحويل 5 كميات فيزيائية عبر 13 وحدة مختلفة، ونموذج حساب الكتلة المختزلة مع 4 قوالب فلكية جاهزة (`الشمس–الأرض`, `الأرض–القمر`, `الشمس–المشتري`, `نجم مزدوج متماثل`).
   - يستخدم `parseStrictNumber` و `AbortController` + `reqIdRef` لمنع تضارب النتائج عند الكتابة السريعة، مع رسم SVG متوازن لموقع مركز الكتلة (`MassComparisonVisual`)، وشرح تفصيلي للخطوات الخمس، وتصدير Copy / CSV / JSON.
4. **`SimulationLab.tsx` (1510 سطراً — مختبر المحاكاة التفاعلي `/simulation`)**:
   - مقسم إلى **4 مناطق متكاملة**:
     - **المنطقة A (لوحة التحكم والمدخلات)**: اختيار من 8 سيناريوهات أو وضع الإدخال المخصص (`m1, m2, r1, r2, v1, v2, solver, totalTime, dt, rtol, atol, G, collisionRadius`)، واستيراد ملفات JSON مع فحص بنيتها بالكامل.
     - **المنطقة B (منصة العرض)**: تبديل فوري بين المشهد ثلاثي الأبعاد `OrbitScene` والتمثيل ثنائي الأبعاد `PlotlyChart` المتكافئ النسب (`scaleanchor: 'x'`).
     - **المنطقة C (أدوات التشغيل)**: تشغيل، إيقاف مؤقت، استئناف، إعادة ضبط السيناريو، إعادة البدء من الصفر، مسح/تنظيف، شريط سحب زمني تفاعلي، 6 مفاتيح لطبقات العرض، 3 وضعيات كاميرا، وسرعات تشغيل `0.25×` إلى `4×`.
     - **المنطقة D (المراقبة والتحليلات)**: شريط تنبيه مخصص عند رصد تصادم فعلي، 9 بطاقات قياس فورية بوحدات SI، 7 رسوم بيانية تشخيصية (المسار الكلي، الفصل $r(t)$، الطاقة $K/U/E$، الانحراف النسبي للطاقة، الزخم الزاوي $L_z(t)$، الزخم الخطي، والسرعة النسبية)، تصدير CSV/JSON، زر إرسال الإعدادات مباشرة لصفحة المقارنة عبر `location.state`، ومترجم أخطاء عربي واضح (`translateSimError`).
5. **`ModelComparison.tsx` (476 سطراً — مقارنة النموذجين `/compare`)**:
   - يقارن مسار الحركة النسبية لنظام الجسمين الكامل بمسار الكتلة المختزلة الوحيد لسيناريو مسبق أو لمدخلات محولة من المختبر (`location.state.customPayload`)، مع عرض متراكب 3D/2D، شريط زمني، 8 بطاقات إحصائية للفوارق `Δr` و `Δv` والطاقة والزخم، ومخططات `Δr(t)` و `Δv(t)`، وتصدير CSV/JSON.
6. **`Experiments.tsx` (529 سطراً — المختبر البحثي `/experiments`)**:
   - شريط جانبي لاختيار التجربة من التجارب الثماني، حقول تعديل معاملات التجربة (`paramDraft`)، مشهد `ExperimentScene3D` مخصص لكل تجربة، شبكة مقاييس مسطحة (بما فيها الرتب المرصودة `observedOrders`)، 3 تبويبات منهجية (`overview`, `procedure`, `interpretation`)، رسوم Plotly مجمعة، جدول نتائج مقسم لصفحات، وتصدير CSV / JSON / طباعة التقرير.
7. **`Analysis.tsx` (388 سطراً — التحليل العددي `/analysis`)**:
   - يشغّل المكاملات الستة على التوازي عبر `Promise.all` لنفس المسألة الفيزيائية، يعرض 8 بطاقات للعناصر المدارية الابتدائية، مخططات أعمدة لوغاريتمية لانجراف الطاقة والزخم الزاوي، منحنيات `RK4` الزمنية، منحنى `reduced-mass-ratio` المدمج، جدول مقارنة المكاملات الستة مع الزمن التنفيذي، وتصدير CSV.
8. **`Verification.tsx` (372 سطراً — التحقق والاختبارات `/verification`)**:
   - يستدعي `GET /api/audit/run` (مع زر إعادة فحص مباشر `?refresh=1`)، يعرض 4 مؤشرات رئيسية، فلاتر تفاعلية للفئات التسع، الجدول الكامل للـ 80 اختباراً (`PASS` / `FAIL` / `UNSUPPORTED` مع القيمة المتوقعة والمحسوبة والخطأ والتسامح والتفاصيل)، منحنى التقارب اللوغاريتمي $N=100..9600$ مع جدوله الكامل، وتصدير ملفات CSV للاختبارات والتقارب وملف JSON الشامل.
9. **`Documentation.tsx` (181 سطراً — التوثيق المدمج `/documentation`)**:
   - دليل المستخدم المكون من 9 بطاقات، حدود ومزايا كل مكامل عددي، الافتراضات الفيزيائية المحددة لنطاق النموذج النيوتني ثنائي الأجسام، دليل استكشاف الأخطاء، جدول تفاعلي لجميع مسارات `REST API` الـ 11، ورابط تحميل التقرير البحثي PDF.

---

## 8. المجلد المرجعي القديم (`/backend/` و `/docs/`) وأوامر التشغيل

### المجلد المرجعي القديم
- **`/backend/`**: يضم التنفيذ المرجعي الأولي بلغة **Python** (`FastAPI` + `NumPy` + `SciPy` في `app/`, `api/`, `physics/`, `solvers/`, `experiments/`, بالإضافة إلى 94 اختباراً في `tests/`). وظيفتُه مرجعية وتاريخية فقط بينما يشتغل التطبيق الحي بكامله عبر خادم TypeScript (`/server.ts` و `/server/*.ts`).
- **`/docs/API.md` و `/docs/ARCHITECTURE.md`**: وثيقتا التصميم الأولى باللغة الإنجليزية المرتبطتان بنسخة Python/FastAPI الأولى.

### أوامر التشغيل والتحقق المعتمدة
```bash
# تشغيل بيئة التطوير (Express 5 + Vite Middleware + محرك الفيزياء على المنفذ 3000)
npm run dev

# فحص الشيفرة الساكن للواجهة الأمامية
npm run lint

# تشغيل حزمة التدقيق العلمي الشامل (80 اختباراً) عبر سطر الأوامر
npm run final:audit

# بناء حزمة الإنتاج إلى frontend/dist
npm run build

# تشغيل نسخة الإنتاج
NODE_ENV=production npm start
```
