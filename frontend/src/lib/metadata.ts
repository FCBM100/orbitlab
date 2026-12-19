import type { MassUnit, SolverId } from '../types';

export const SOLVER_META: Record<
  SolverId,
  { name: string; short: string; order: string; color: string; summary: string; limitations: string }
> = {
  euler: {
    name: 'أويلر الصريح (Euler)',
    short: 'Euler',
    order: 'O(Δt)',
    color: '#fb7185',
    summary: 'مكامل فروق أمامية من الرتبة الأولى مفيد كخط أساس لمراقبة الانحراف العددي.',
    limitations: 'غير متناظر؛ يضيف طاقة اصطناعية تدريجياً إلى المدارات المقيدة ما لم تكن خطوة الزمن Δt صغيرة جداً.',
  },
  'symplectic-euler': {
    name: 'أويلر شبه الضمني (Symplectic Euler)',
    short: 'Symp. Euler',
    order: 'O(Δt)',
    color: '#fb923c',
    summary: 'مكامل متناظر من الرتبة الأولى يحدّث السرعة أولاً ثم الموقع بالسرعة الجديدة.',
    limitations: 'دقة محلية من الرتبة الأولى لكنه يحافظ على تذبذب محدود للطاقة في المدارات الطويلة.',
  },
  verlet: {
    name: 'فيرليت للسرعة (Velocity Verlet)',
    short: 'Verlet',
    order: 'O(Δt²)',
    color: '#f5b841',
    summary: 'خوارزمية متناظرة (Symplectic) وعكوسة زمنياً من الرتبة الثانية مصممة للأنظمة الهاملتونية والجاذبية.',
    limitations: 'رتبتها المحلية أقل من RK4، لكنها تحافظ على تذبذب محدود لخطأ الطاقة خلال المدد الطويلة.',
  },
  leapfrog: {
    name: 'القفز (Leapfrog KDK)',
    short: 'Leapfrog',
    order: 'O(Δt²)',
    color: '#c084fc',
    summary: 'صيغة Kick–Drift–Kick المتناظرة من الرتبة الثانية، مكافئة رياضياً لفيرليت للسرعة في الأنظمة المحافظة.',
    limitations: 'مكامل من الرتبة الثانية؛ قد تتراكم أخطاء الطور عند خطوات زمنية كبيرة.',
  },
  rk4: {
    name: 'رونج–كوتا الكلاسيكية (RK4)',
    short: 'RK4',
    order: 'O(Δt⁴)',
    color: '#38bdf8',
    summary: 'مكامل رباعي المراحل ثابت الخطوة يقدم توازناً ممتازاً بين الدقة العالية وسرعة التنفيذ.',
    limitations: 'غير متناظر على آلاف الدورات المدارية حيث قد يتراكم انحراف طفيف مع الزمن.',
  },
  dop853: {
    name: 'دورماند–برينس 5(4) التكيفية (DOP853 mode)',
    short: 'DOPRI5',
    order: 'Adaptive',
    color: '#2dd4bf',
    summary: 'مكامل تكيفي عالي الدقة يضبط خطوة الزمن تلقائياً لتحقيق حدود الخطأ المطلوبة rtol و atol.',
    limitations: 'ملاحظة علمية: يُنفّذ هذا الخيار حالياً بطريقة Dormand–Prince 5(4) التكيفية مع استيفاء رباعي كثيف، وليس صيغة DOP853 ذات الرتبة الثامنة.',
  },
};

export const SOLVER_ORDER_IDS: SolverId[] = [
  'euler',
  'symplectic-euler',
  'verlet',
  'leapfrog',
  'rk4',
  'dop853',
];

export const MASS_UNIT_META: Record<MassUnit, { label: string; short: string; factorToKg: number }> = {
  kg: { label: 'كيلوغرام (kg)', short: 'kg', factorToKg: 1.0 },
  g: { label: 'غرام (g)', short: 'g', factorToKg: 1.0e-3 },
  earth: { label: 'كتلة أرضية (M⊕)', short: 'M⊕', factorToKg: 5.9722e24 },
  solar: { label: 'كتلة شمسية (M☉)', short: 'M☉', factorToKg: 1.98847e30 },
};

export const ORBIT_CLASS_AR: Record<string, string> = {
  circular: 'مدار دائري',
  elliptical: 'مدار إهليلجي',
  parabolic: 'مسار مكافئ',
  hyperbolic: 'مسار زائدي',
};

export const PRESET_AR: Record<string, { name: string; description: string }> = {
  circular: {
    name: 'مدار دائري (Circular Orbit)',
    description: 'كوكب بكتلة الأرض في مدار دائري على بُعد 1 AU حول نجم شمسي حيث تساوي السرعة النسبية السرعة الدائرية.',
  },
  elliptical: {
    name: 'مدار إهليلجي (Elliptical Orbit)',
    description: 'النظام نفسه عند 82% من السرعة الدائرية، مما ينتج مداراً مقيداً إهليلجياً واضح اللامركزية.',
  },
  parabolic: {
    name: 'مسار مكافئ (Parabolic Trajectory)',
    description: 'السرعة النسبية تساوي سرعة الإفلات تماماً، فتكون الطاقة المدارية النوعية صفراً.',
  },
  hyperbolic: {
    name: 'مسار زائدي (Hyperbolic Trajectory)',
    description: 'السرعة تتجاوز سرعة الإفلات، فتكون الطاقة النوعية موجبة ويحدث عبور زائدي حر.',
  },
  'equal-mass': {
    name: 'نظام متساوي الكتلتين (Equal Mass)',
    description: 'نجمان متساويان يفصلهما 2 AU يدوران حول مركز الكتلة بالسرعة نفسها؛ وتبلغ μ ربع الكتلة الكلية.',
  },
  'unequal-mass': {
    name: 'نظام غير متساوي الكتلتين (Unequal Mass)',
    description: 'نجم رئيسي بكتلة 4×10³⁰ kg ومرافق أصغر عند 3 AU لإظهار إزاحة مركز الكتلة.',
  },
  'extreme-ratio': {
    name: 'نسبة كتل متطرفة (Extreme Mass Ratio)',
    description: 'نجم شمسي مع مرافق صغير جداً؛ تقترب μ من كتلة الجسم الأخف بدقة فائقة.',
  },
  'earth-moon': {
    name: 'نظام الأرض والقمر (Earth–Moon)',
    description: 'الحالة المرجعية الأساسية للبحث عند متوسط المسافة 384,400 كم وبكتلة قمر 7.342×10²² kg.',
  },
};

export const PHYSICS_COLORS = {
  body1: '#f5a524',
  body2: '#38bdf8',
  com: '#2dd4bf',
  reduced: '#a78bfa',
  force: '#fb7185',
  energy: '#f5b841',
  momentum: '#2dd4bf',
};

export interface ExperimentParamField {
  key: string;
  label: string;
  defaultValue: number;
  min?: number;
  max?: number;
  step?: string;
}

export const EXPERIMENT_PARAM_FIELDS: Record<string, ExperimentParamField[]> = {
  'reduced-mass-ratio': [
    { key: 'ratioMin', label: 'أدنى نسبة (m₂/m₁)', defaultValue: 1e-3, step: 'any' },
    { key: 'ratioMax', label: 'أعلى نسبة (m₂/m₁)', defaultValue: 1e3, step: 'any' },
    { key: 'points', label: 'عدد النقاط', defaultValue: 33, min: 5, max: 200, step: '1' },
  ],
  'force-separation': [
    { key: 'rMin', label: 'أدنى مسافة (m)', defaultValue: 1e6, step: 'any' },
    { key: 'rMax', label: 'أعلى مسافة (m)', defaultValue: 1e9, step: 'any' },
    { key: 'points', label: 'عدد النقاط', defaultValue: 41, min: 5, max: 200, step: '1' },
  ],
  'velocity-orbit': [
    { key: 'speedMin', label: 'أدنى نسبة v / v_circ', defaultValue: 0.3, min: 0.05, step: '0.05' },
    { key: 'speedMax', label: 'أعلى نسبة v / v_circ', defaultValue: 1.6, min: 0.2, step: '0.05' },
    { key: 'points', label: 'عدد النقاط', defaultValue: 27, min: 5, max: 120, step: '1' },
  ],
  'energy-conservation': [
    { key: 'stepsPerPeriod', label: 'الخطوات لكل دورة (N)', defaultValue: 500, min: 60, max: 4000, step: '50' },
  ],
  'angular-momentum': [
    { key: 'stepsPerPeriod', label: 'الخطوات لكل دورة (N)', defaultValue: 500, min: 60, max: 4000, step: '50' },
  ],
  'integrator-comparison': [
    { key: 'stepsPerPeriod', label: 'الخطوات لكل دورة (N)', defaultValue: 500, min: 60, max: 3000, step: '50' },
  ],
  'timestep-sensitivity': [
    { key: 'stepsPerPeriod', label: 'خطوات الأساس لكل دورة', defaultValue: 500, min: 160, max: 2000, step: '40' },
  ],
  'extreme-ratio': [
    { key: 'ratioMin', label: 'أدنى نسبة (m₂/m₁)', defaultValue: 1e-6, step: 'any' },
    { key: 'ratioMax', label: 'أعلى نسبة (m₂/m₁ ≤ 1)', defaultValue: 1.0, max: 1, step: 'any' },
    { key: 'points', label: 'عدد النقاط', defaultValue: 31, min: 5, max: 150, step: '1' },
  ],
};

export const EXPERIMENT_AR_INFO: Record<
  string,
  {
    title: string;
    objective: string;
    question: string;
    hypothesis: string;
    variable: string;
    procedure: string;
    expected: string;
    interpretation: string;
    caption3d: string;
  }
> = {
  'reduced-mass-ratio': {
    title: 'الكتلة المختزلة ونسبة الكتل',
    objective: 'قياس اعتماد الكتلة المختزلة μ على النسبة بين كتلتي الجسمين عبر ست مراتب عشرية.',
    question: 'كيف تتغير μ عند مسح m₂ عبر ست مراتب عشرية مع تثبيت m₁؟',
    hypothesis: 'تصل μ/M إلى ذروتها (0.25) عند تساوي الكتلتين ثم تنخفض نحو الصفر عند النسب المتطرفة.',
    variable: 'نسبة الكتل m₂/m₁ (مسح لوغاريتمي بدون وحدة)',
    procedure: 'تثبيت m₁ عند كتلة الأرض ومسح m₂ من 10⁻³ إلى 10³ كتلة أرضية وحساب μ و μ/M و μ/m₂.',
    expected: 'المنحنى μ/M متماثل عند تبديل m₁ ↔ m₂ ومحدود من الأعلى بالقيمة 0.25.',
    interpretation: 'تبلغ النسبة ذروتها 0.25 عند تساوي الكتلتين لأن μ = M/4، وعندما يخف المرافق تقترب μ من m₂.',
    caption3d: 'أشرطة ثلاثية الأبعاد لمنحنيي μ/M (ذروة 0.25) و μ/m₂ عبر ست مراتب عشرية.',
  },
  'force-separation': {
    title: 'قوة الجاذبية والمسافة',
    objective: 'التحقق العددي من قانون التربيع العكسي لنيوتن عبر ثلاث مراتب عشرية للمسافة.',
    question: 'هل تتبع القوة المحسوبة التناسب F ∝ r⁻² على مقياس لوغاريتمي مزدوج؟',
    hypothesis: 'يساوي الميل المقاس لوغاريتمياً القيمة −2 ضمن الدقة العددية.',
    variable: 'المسافة الفاصلة r (متر، مسح لوغاريتمي)',
    procedure: 'حساب F = Gm₁m₂/r² وملاءمة log F مقابل log r لاستخراج الأس التجريبي.',
    expected: 'خط مستقيم بميل دقيق يساوي −2 على المحورين اللوغاريتميين.',
    interpretation: 'يثبت الأس المقاس −2 بدقة عالية أن المحرك يطبق قانون الجذب العام النيوتوني دون أي تخفيف.',
    caption3d: 'بئر جهد جاذبي ثلاثي الأبعاد (−1/r) مع أسهم قوة شعاعية تتقلص وفق 1/r².',
  },
  'velocity-orbit': {
    title: 'السرعة الابتدائية وشكل المدار',
    objective: 'ربط السرعة النسبية الابتدائية بهندسة المدار الناتج وعتبة الإفلات.',
    question: 'عند أي نسبة سرعة يتحول المدار من مقيد إلى غير مقيد؟',
    hypothesis: 'يحدث التحول عند v/v_circ = √2 حيث تنعكس إشارة الطاقة النوعية ε.',
    variable: 'نسبة السرعة النسبية v/v_circ',
    procedure: 'تغيير السرعة المماسية من 0.3 إلى 1.6 من السرعة الدائرية وحساب العناصر المدارية.',
    expected: 'تنعدم اللامركزية e عند السرعة الدائرية ويصبح المدار مكافئاً عند √2·v_circ.',
    interpretation: 'يتأكد تطابق عتبة الإفلات ومعيار تصنيف القطوع المخروطية المستخدم داخل المحرك.',
    caption3d: 'عائلة مسارات مخروطية متداخلة ثلاثية الأبعاد: دائري، إهليلجي، مكافئ، وزائدي.',
  },
  'energy-conservation': {
    title: 'حفظ الطاقة الميكانيكية',
    objective: 'قياس مدى حفظ كل طريقة تكامل عددي للطاقة الميكانيكية الكلية.',
    question: 'أي مكامل يحقق أصغر خطأ نسبي في الطاقة خلال دورة مدارية كاملة؟',
    hypothesis: 'تتفوق الطرق المتناظرة وعالية الرتبة بفارق شاسع على طريقة أويلر الصريح.',
    variable: 'طريقة التكامل العددي',
    procedure: 'تكامل المدار المرجعي بالطرق الأربع وتسجيل |E(t)−E₀|/|E₀| في كل خطوة.',
    expected: 'ينمو الخطأ ببطء في RK4 و Verlet وبسرعة واضحة في Euler.',
    interpretation: 'الطاقة كمية محفوظة في النظام المعزول، لذا فإن أي انحراف يمثل أثر التقطيع العددي فقط.',
    caption3d: 'جدران زمنية ثلاثية الأبعاد للوغاريتم خطأ الطاقة |E(t)−E₀|/|E₀| لكل مكامل.',
  },
  'angular-momentum': {
    title: 'حفظ الزخم الزاوي',
    objective: 'قياس حفظ الزخم الزاوي الكلي لكل طريقة تكامل عددي.',
    question: 'هل يُحفظ الزخم الزاوي بدقة أعلى من الطاقة على نفس الشبكة الزمنية؟',
    hypothesis: 'القوى المركزية تحفظ الزخم الزاوي حتى دقة الآلة في الطرق المتناظرة.',
    variable: 'طريقة التكامل العددي',
    procedure: 'تسجيل L(t) = m₁(r₁×v₁) + m₂(r₂×v₂) في كل خطوة ومقارنتها بالقيمة الابتدائية L₀.',
    expected: 'خطأ نسبي متناهٍ في الصغر لدى Verlet و RK4 بفضل التماثل الدوراني.',
    interpretation: 'بما أن الجاذبية قوة مركزية فلا يوجد عزم دوران، وتعكس البقايا جودة الحفاظ على التماثل.',
    caption3d: 'مستوى الزخم الزاوي العمودي ثلاثي الأبعاد مع أشرطة الخطأ لكل طريقة تكامل.',
  },
  'integrator-comparison': {
    title: 'مقارنة طرق التكامل العددي',
    objective: 'مقارنة الطرق ثابتة الخطوة مقابل حل تكيفي مرجعي عالي الدقة.',
    question: 'ما مقدار خطأ المسار لكل طريقة عند نفس التكلفة الزمنية؟',
    hypothesis: 'تبقى RK4 و Verlet قريبة جداً من الحل المرجعي بينما تنحرف Euler بوضوح.',
    variable: 'طريقة التكامل العددي',
    procedure: 'تشغيل كل طريقة واستيفاء الحلول زمنياً على شبكة موحدة مقابل مرجع DOP853.',
    expected: 'ترتيب الأخطاء من Euler (الأعلى) إلى RK4 (الأدنى).',
    interpretation: 'تعزل التجربة خطأ التقطيع العددي عن النمذجة الفيزيائية لأن جميع الطرق تحل المعادلة نفسها.',
    caption3d: 'جدران انحراف المسار ثلاثية الأبعاد لكل مكامل مقارنة بالمرجع التكيفي DOP853.',
  },
  'timestep-sensitivity': {
    title: 'حساسية خطوة الزمن',
    objective: 'تحديد كيف يتناقص خطأ المسار عند تقليص حجم خطوة الزمن Δt.',
    question: 'ما رتبة الدقة العملية التي يحققها كل مكامل عند التطبيق؟',
    hypothesis: 'تقترب الرتب المقاسة من 1 لـ Euler و 2 لـ Verlet و 4 لـ RK4.',
    variable: 'حجم خطوة الزمن Δt',
    procedure: 'تنصيف خطوة الزمن ثلاث مرات متتالية وحساب أقصى خطأ موقع وميل التقارب اللوغاريتمي.',
    expected: 'خطوط مستقيمة على المحورين اللوغاريتميين بميل يطابق الرتبة النظرية.',
    interpretation: 'تقليص خطوة الزمن إلى النصف يقلل خطأ RK4 بنحو ستة عشر ضعفاً تقريباً.',
    caption3d: 'منحنيات تقارب لوغاريتمية ثلاثية الأبعاد تؤكد الرتب 1 و 2 و 4 عملياً.',
  },
  'extreme-ratio': {
    title: 'تحليل نسب الكتل المتطرفة',
    objective: 'تحديد النطاق الذي يمكن فيه تقريب الكتلة المختزلة بكتلة الجسم الأخف μ ≈ m₂.',
    question: 'عند أي نسبة كتل يبلغ خطأ التقريب μ ≈ m₂ واحداً بالمئة؟',
    hypothesis: 'يتناسب الخطأ مع m₂/(m₁ + m₂)، وتتحقق عتبة 1% بدقة عند m₂/m₁ = 0.01/0.99 ≈ 0.0101 (وعند 0.01 يبلغ الخطأ 0.99%).',
    variable: 'نسبة الكتل m₂/m₁ ≤ 1 (مسح لوغاريتمي)',
    procedure: 'مسح النسبة نزولاً من 1 إلى 10⁻⁶ وحساب μ و μ/m₂ وإزاحة مركز الكتلة وخطأ التقريب.',
    expected: 'يتناقص كل من خطأ التقريب وإزاحة مركز الكتلة خطياً مع النسبة عند النسب الصغيرة.',
    interpretation: 'عندما تقل كتلة المرافق عن 1% من الجسم الرئيسي تتطابق μ و m₂ بدقة أفضل من 99% (الخطأ الدقيق 1% يحدث عند 0.0101).',
    caption3d: 'نظام ثنائي ثلاثي الأبعاد متحرك يوضح انزياح مركز الكتلة عند تغير نسبة الكتلتين.',
  },
};

export const METRIC_LABEL_AR: Record<string, string> = {
  equalMassRatio: 'نسبة μ/M عند تساوي الكتل',
  extremeRatioMuOverM: 'μ/M عند النسبة المتطرفة',
  asymptoteMuOverM2: 'قيمة μ/m₂ عند أصغر نسبة (→ 1)',
  maxMu: 'أقصى كتلة مختزلة (kg)',
  fittedExponent: 'الأس المقاس (log-log)',
  forceAtRMin: 'القوة عند أدنى مسافة (N)',
  forceAtRMax: 'القوة عند أعلى مسافة (N)',
  circularSpeed_m_s: 'السرعة الدائرية (m/s)',
  escapeSpeed_m_s: 'سرعة الإفلات (m/s)',
  escapeRatio: 'نسبة v_esc / v_circ',
  bestSolver: 'أفضل مكامل',
  bestMaxRelativeError: 'أقل خطأ نسبي',
  worstSolver: 'أعلى انحراف',
  worstMaxRelativeError: 'أقصى خطأ نسبي',
  ratioWorstToBest: 'نسبة الأسوأ للأفضل',
  bestMaxError_m: 'أقل خطأ موقع (m)',
  worstMaxError_m: 'أعلى خطأ موقع (m)',
  accuracyRatio: 'نسبة الدقة',
  observedOrders: 'رتبة التقارب المقاسة',
  referenceSteps: 'خطوات الحل المرجعي',
  onePercentRatio: 'عتبة خطأ 1%',
  muOverM2AtOnePercent: 'μ/m₂ عند عتبة 1%',
  moonMassRatio: 'نسبة كتلة القمر/الأرض',
  moonMuOverM2: 'μ/m₂ للأرض والقمر',
};
