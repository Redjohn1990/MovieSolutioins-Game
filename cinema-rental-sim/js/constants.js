// ============================================================
// MOVIE SOLUTIONS RENTAL — КОНСТАНТИ, КАТАЛОГ,
// УНІКАЛЬНІ ПЕРКИ 10 ГЕРОЇВ, PRO SERVICE, FILM CREW ТА ПОДІЇ
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  CS.TILE_SIZE = 16;
  CS.PIXEL_SCALE = 3;
  CS.MAP_W = 72;
  CS.MAP_H = 44;
  CS.UAH_PER_EUR = 45; // 1 € = 45 ₴ (цены только в ₴ и €!)

  // Комфортна швидкість гри (день 09:00-18:00, нічна зміна Льоші 18:00-08:00!)
  CS.DAY_START_MIN = 9 * 60;
  CS.DAY_END_MIN = 18 * 60;
  CS.NIGHT_END_MIN = 32 * 60; // 08:00 ранку наступного дня!
  CS.GAME_MINUTES_PER_SEC = 1.45;

  CS.WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  CS.SPEED_OPTIONS = [0.5, 1, 1.5, 2, 3, 5];

  // Категории по 3 складам камерного рентала (без света/SkyPanel)
  CS.CATEGORIES = {
    CAMERA:   { id: 'CAMERA',   warehouse: 1, name: 'Камеры',             rackLabel: 'КАМЕРЫ',      color: '#e05a47', icon: '🎥' },
    LENS:     { id: 'LENS',     warehouse: 1, name: 'Оптика',             rackLabel: 'ОПТИКА',      color: '#4ea8de', icon: '🔭' },
    FOCUS:    { id: 'FOCUS',    warehouse: 1, name: 'Радиофокусы',        rackLabel: 'РАДИОФОКУС',  color: '#ec4899', icon: '🎛️' },
    RONIN:    { id: 'RONIN',    warehouse: 1, name: 'Ronin 2',            rackLabel: 'RONIN 2',     color: '#f97316', icon: '🦾' },
    MEDIA:    { id: 'MEDIA',    warehouse: 1, name: 'Носители Codex/CFx', rackLabel: 'CODEX / CFx', color: '#06b6d4', icon: '💾' },
    MONITOR:  { id: 'MONITOR',  warehouse: 2, name: 'Teradek / Мониторы', rackLabel: 'TERADEK/МОН', color: '#a855f7', icon: '📺' },
    HANDHELD: { id: 'HANDHELD', warehouse: 2, name: 'Хендхелды',          rackLabel: 'ХЕНДХЕЛД',    color: '#14b8a6', icon: '🎬' },
    EASYRIG:  { id: 'EASYRIG',  warehouse: 2, name: 'Изириги',            rackLabel: 'ИЗИРИГ',      color: '#eab308', icon: '🦺' },
    MATTEBOX: { id: 'MATTEBOX', warehouse: 2, name: 'Мэтбоксы и фильтры', rackLabel: 'МЭТБ/ФИЛЬТР', color: '#f59e0b', icon: '⬛' },
    BATTERY:  { id: 'BATTERY',  warehouse: 2, name: 'Аккумуляторы',       rackLabel: 'БАТАРЕИ',     color: '#52c41a', icon: '🔋' },
    GRIP:     { id: 'GRIP',     warehouse: 3, name: 'Головы и штативы',   rackLabel: 'ГОЛОВЫ/ШТ',   color: '#fbbf24', icon: '📐' },
    DOLLY:    { id: 'DOLLY',    warehouse: 3, name: 'Долли и рельсы',     rackLabel: 'ДОЛЛИ/РЕЛЬС', color: '#fb923c', icon: '🛤️', heavy: true },
  };

  CS.STATUS = {
    SHELF:        'SHELF',
    CARRIED:      'CARRIED',
    CART:         'CART',
    PREP:         'PREP',
    CHARGING:     'CHARGING',
    RENTED:       'RENTED',
    TESTING:      'TESTING',      // На тесті в Тест-кімнаті (перед відвантаженням!)
    UNLOADING:    'UNLOADING',    // Приїхало з повернення — можна вивантажити за ₴
    RETURNED:     'RETURNED',     // Вивантажено на палету прийомки
    STOLEN:       'STOLEN',       // На столі Красножона («на продаж»)
    FOR_SALE:     'FOR_SALE',     // На стелажі продажів біля Красножона
    OPTICS_READY: 'OPTICS_READY', // Олександр приніс чисту оптику на Склад 1 під рознос
    BROKEN:       'BROKEN',
  };

  CS.STATUS_LABELS = {
    SHELF:        'На полке',
    CARRIED:      'В руках',
    CART:         'На тележке',
    PREP:         'На проверке',
    CHARGING:     'На зарядке',
    RENTED:       'На смене',
    TESTING:      'В тест-руме',
    UNLOADING:    'На разгрузке!',
    RETURNED:     'На приёмке',
    STOLEN:       'У Красножона!',
    FOR_SALE:     'На продажу',
    OPTICS_READY: 'После оптика',
    BROKEN:       'PRO Service',
  };

  // ==================== ДЕФЕКТИ PRO SERVICE ТА НЕДОВОЗИ ====================
  CS.DEFECTS = {
    sdi_burn: {
      id: 'sdi_burn', name: 'Выгоревший SDI-порт (горячее подключение)', short: 'SDI сгорел',
      station: 'ELECTRONICS', proService: 'ELECTRONICS', repairTime: 3.2, partsCost: 6000,
      fineIfMissed: 14000, clientCompensation: 11500, color: '#ff4d4f', icon: '⚡',
    },
    lemo_break: {
      id: 'lemo_break', name: 'Вырван разъём LEMO / Fischer', short: 'Разъём LEMO',
      station: 'ELECTRONICS', proService: 'ELECTRONICS', repairTime: 2.8, partsCost: 3400,
      fineIfMissed: 8500, clientCompensation: 6500, color: '#fb7185', icon: '🔌',
    },
    mech_jam: {
      id: 'mech_jam', name: 'Заклинила механика / сломан зажим (PRO Service)', short: 'Механика!',
      station: 'MECHANICS', proService: 'MECHANICS', repairTime: 2.8, partsCost: 2600,
      fineIfMissed: 6800, clientCompensation: 5200, color: '#f97316', icon: '🔩',
    },
    mount_play: {
      id: 'mount_play', name: 'Люфт байонета / головы / резьбы (PRO Service)', short: 'Люфт мех.',
      station: 'MECHANICS', proService: 'MECHANICS', repairTime: 3.0, partsCost: 3200,
      fineIfMissed: 7500, clientCompensation: 5800, color: '#fb923c', icon: '🛠️',
    },
    dirty_lens: {
      id: 'dirty_lens', name: 'Пыль/отпечатки на линзе', short: 'Грязная линза',
      station: 'OPTICS', repairTime: 2.1, partsCost: 600,
      fineIfMissed: 2500, clientCompensation: 1800, color: '#faad14', icon: '💧',
    },
    ffd_shift: {
      id: 'ffd_shift', name: 'Сбит рабочий отрезок (FFD)', short: 'Сбит FFD',
      station: 'OPTICS', repairTime: 3.0, partsCost: 1800,
      fineIfMissed: 6000, clientCompensation: 4400, color: '#ff7a45', icon: '🔧',
    },
    stiff_ring: {
      id: 'stiff_ring', name: 'Тугой ход кольца фокуса (песок/мороз)', short: 'Тугой фокус',
      station: 'OPTICS', repairTime: 2.8, partsCost: 2200,
      fineIfMissed: 5500, clientCompensation: 4000, color: '#c084fc', icon: '⚙️',
    },
    wet: {
      id: 'wet', name: 'Мокрый кейс (ночная смена под дождём)', short: 'Мокрый!',
      station: 'WASH', repairTime: 2.4, partsCost: 300,
      fineIfMissed: 5000, clientCompensation: 2200, color: '#38bdf8', icon: '🌧️',
    },
    dusty: {
      id: 'dusty', name: 'Пыльный/грязный кейс после натуры', short: 'Пыльный',
      station: 'WASH', repairTime: 1.8, partsCost: 200,
      fineIfMissed: 1500, clientCompensation: 900, color: '#c29b61', icon: '💨',
    },
    ronin_calib: {
      id: 'ronin_calib', name: 'Сбита калибровка моторов / FIZ', short: 'Калибровка',
      station: 'PREP', repairTime: 2.2, partsCost: 400,
      fineIfMissed: 4000, clientCompensation: 2100, color: '#f97316', icon: '🎛️',
    },
    unformatted: {
      id: 'unformatted', name: 'Неотформатирована карта / Black Shading', short: 'Формат/BS',
      station: 'PREP', repairTime: 1.6, partsCost: 0,
      fineIfMissed: 4500, clientCompensation: 1200, color: '#22d3ee', icon: '💾',
    },
    missing_acc: {
      id: 'missing_acc', name: 'Недовоз мелочёвки (кабель SDI / крышка PL / антенна)', short: 'Недовоз!',
      station: 'OFFICE', repairTime: 1.5, partsCost: 0,
      fineIfMissed: 3200, clientCompensation: 2600, color: '#facc15', icon: '📋',
    },
  };

  CS.MISSING_ACC_NAMES = [
    'крышку байонета PL',
    'кабель SDI 50см',
    'антенну Teradek',
    'площадку VCT-14',
    'болт 3/8" и шестигранник',
    'кабель питания D-Tap → LEMO',
  ];

  // ==================== 10 ГЕРОЇВ З УНІКАЛЬНИМИ НАВИЧКАМИ ====================
  CS.CREW_ROSTER = [
    {
      id: 'vitya', name: 'Витя', roleTitle: 'Завсклада / CCTV', role: 'MANAGER', icon: '👔',
      bodyType: 'plump', shirt: '#eab308', vest: '#334155', pants: '#1e293b',
      hair: '#5c3c24', beard: true, skin: '#f3c09a', hat: null, glasses: false, bald: false,
      gait: 'waddle', accessory: 'coffee_radio',
      habitText: 'Ходит вразвалочку, попивает кофе, следит по рации и любит посидеть в туалете с телефоном',
      idleLines: ['*робить ковток кави* Так, де накладна?', '*дивиться на годинник* Швидше, хлопці!', 'Хто бачив Антона? Треба Starwagen грузити!'],
      speed: 96, spawnTx: 44, spawnTy: 6,
      perkShort: 'Камеры CCTV • [Q] Орать (+40% сборки!) • -10% закупка',
      desc: 'Завсклада MOVIE SOLUTIONS! Смотрит по камерам CCTV что технику выдали целой (выбивает компенсации!) и орёт на команду [Q], ускоряя сборку на +40%!',
    },
    {
      id: 'anton', name: 'Антон', roleTitle: 'Выдающий', role: 'DISPATCHER', icon: '📦',
      bodyType: 'normal', shirt: '#2563eb', vest: '#facc15', pants: '#1e293b',
      hair: '#3b2417', skin: '#f4c5a0', hat: '#1e3a8a', glasses: false, bald: false,
      gait: 'brisk', accessory: 'gaffer_scanner',
      habitText: 'Быстрый пружинистый шаг, гаффер-тейп на поясе и сканер в руке',
      idleLines: ['*крутить ключі від Starwagen* Хто наступний на виїзд?', '*перевіряє акт* Усе по списку!', 'Тейп є, візок готовий!'],
      speed: 112, spawnTx: 31, spawnTy: 17,
      perkShort: 'Magliner без замедления • +15% бонус за идеальную выдачу',
      desc: 'Главный выдающий. Катит Magliner на полной скорости и получает +15% чаевых за идеальную выдачу заказа.',
    },
    {
      id: 'kolobok', name: 'Колобок', roleTitle: 'Проверяющий', role: 'TECH_CHECK', icon: '🔧',
      bodyType: 'short', shirt: '#10b981', pants: '#27303f',
      hair: '#4a3525', skin: '#f5c6a3', hat: null, glasses: false, bald: true,
      gait: 'bouncy', accessory: 'screwdriver',
      habitText: 'Бодрая подпрыгивающая походка, крутит отвёртку и блестит лысиной',
      idleLines: ['*крутить викрутку* Ех, любима ALEXA 35!', '*почухав лисину* Знову SDI хтось спалив...', 'Щас перевіримо за секунду!'],
      speed: 100, spawnTx: 29, spawnTy: 12,
      perkShort: 'Проверка камер 2× быстрее • -35% цена ремонта в PRO Service',
      desc: 'Опытный проверяющий камер. Молниеносно проверяет ALEXA/RED/Phantom и оперативно передаёт поломки Андрею и Мише в PRO Service.',
    },
    {
      id: 'misha', name: 'Миша (Самокат)', roleTitle: 'Диагност 🛴', role: 'TECH_CHECK', icon: '🛴',
      bodyType: 'normal', shirt: '#0ea5e9', pants: '#1f2937',
      hair: '#4f3524', skin: '#f3c4a2', hat: null, glasses: true, bald: false,
      hasScooter: true,
      gait: 'focused', accessory: 'glasses_tester',
      habitText: 'Гоняет по складу на электросамокате 🛴⚡, быстро развозит технику и поправляет очки',
      idleLines: ['*дзвонить дзвоником самоката* Дорогу! Везу ALEXA! 🛴', '*поправляє окуляри* На самокаті за 2 секунди довезу!', 'Хмм, цікавий баг на прошивці...'],
      speed: 142, spawnTx: 35, spawnTy: 12,
      perkShort: '🛴 Самокат (×1.65 скорость!) • Диагностика 2× • +20% компенсация',
      desc: 'Проверяющий в очках на электросамокате! Молниеносно развозит технику по складу (×1.65 скорость), диагностирует возвраты и выбивает +20% компенсации.',
    },
    {
      id: 'lesha', name: 'Лёша', roleTitle: 'Сервис/Калибр.', role: 'TECH_CHECK', icon: '🎧',
      bodyType: 'normal', shirt: '#6366f1', pants: '#1e293b',
      hair: '#14171f', hairStyle: 'dark_thick', skin: '#f1be99', hat: null, glasses: false, bald: false,
      gait: 'swagger', accessory: 'headphones',
      habitText: 'Плавный шаг в ритме музыки, наушники и напевает мелодии ♪',
      idleLines: ['*наспівує під біт* ♪ Ту-ду-дум...', '*поправляє навушники* Ronin 2 відкалібрований чітко!', 'Мокрий кейс? Зараз висушимо феном!'],
      speed: 102, spawnTx: 41, spawnTy: 15,
      perkShort: 'Мойка/сушка и калибровка Ronin/Hi-5 в 2× быстрее',
      desc: 'Мастер сушки после ночных смен и быстрой калибровки Ronin 2 / радиофокусов Hi-5. После 18:00 остаётся на ускоренной ночной смене!',
    },
    {
      id: 'alexander', name: 'Александр', roleTitle: 'Оптик PRO', role: 'OPTICIAN', icon: '🔬',
      bodyType: 'tall', shirt: '#a855f7', vest: '#f1f5f9', pants: '#242936',
      hair: '#5e432c', skin: '#f4c7a6', hat: null, glasses: false, bald: false,
      gait: 'long_stride', accessory: 'loupe',
      habitText: 'Длинный плавный шаг, лупа оптика на шее, осматривает линзы на свет',
      idleLines: ['*дивиться крізь лупу* Ох, Cooke S4/i — це мистецтво!', '*дме грушею* Жодної пилинки на склі!', 'Робочий відрізок FFD — рівно до мікрона!'],
      speed: 102, spawnTx: 5, spawnTy: 11,
      perkShort: 'Оптика/FFD 2.2× быстрее • -40% цена оптических деталей',
      desc: 'Шеф-оптик PRO Service. Чистит Cooke/Master Primes, правит FFD и тугие кольца фокуса в оптической лаборатории прямо рядом со стеллажами линз.',
    },
    {
      id: 'max', name: 'Макс', roleTitle: 'Долли/Склад 3', role: 'DOLLY_KEEPER', icon: '🛤️',
      bodyType: 'normal', shirt: '#ea580c', vest: '#292524', pants: '#1c1917',
      hair: '#3a2618', skin: '#efc09b', hat: '#9a3412', glasses: false, bald: false,
      gait: 'heavy', accessory: 'grip_gloves',
      habitText: 'Мощный тяжёлый шаг, кожаные перчатки грипа, разминает плечи',
      idleLines: ['*розминає плечі* Доллі Panther — як пушинка!', '*одягає рукавички грипа* Рейки змащені!', 'Кому OConnor 2575D на виїзд?'],
      speed: 102, spawnTx: 9, spawnTy: 16,
      perkShort: 'Носит Долли и Головы без замедления • быстрый запуск генератора',
      desc: 'Хозяин Склада №3 (Долли, Рельсы, OConnor). Таскает тяжести без штрафа скорости, собирает заказы дольщику Форису и следит за генератором.',
    },
    {
      id: 'dima', name: 'Дима', roleTitle: 'Кладовщик #1', role: 'STOCK_KEEPER', icon: '📥',
      bodyType: 'normal', shirt: '#16a34a', vest: '#374151', pants: '#1e293b',
      hair: '#6b4c32', skin: '#f2c19c', hat: '#15803d', glasses: false, bald: false,
      gait: 'jog', accessory: 'cap_sprint',
      habitText: 'Шустрый полубег, поправляет кепку и всегда на низком старте',
      idleLines: ['*поправляє кепку* Куди нести? Я вже біжу!', '*робить розминку* Кейс на полицю за 3 секунди!', 'Ще одна партія оптики від Олександра!'],
      speed: 114, spawnTx: 55, spawnTy: 14,
      perkShort: '+20% скорость бега с любыми кейсами',
      desc: 'Самый быстрый кладовщик-разносчик на базе. Молниеносно разносит возвраты с приёмки и чистую оптику от Александра.',
    },
    {
      id: 'zhenya', name: 'Женя', roleTitle: 'Кладовщик #2', role: 'STOCK_KEEPER', icon: '🔋',
      bodyType: 'normal', shirt: '#0d9488', vest: '#374151', pants: '#1e293b',
      hair: '#2b1d14', skin: '#f0bd97', hat: '#0f766e', glasses: false, bald: false,
      gait: 'zippy', accessory: 'battery_tester',
      habitText: 'Энергичный дробный шаг, щёлкает тестером батарей V-Mount ⚡',
      idleLines: ['*клацає тестером* Усі V-Mount на 100%!', 'B-Mount заряджаються, політ нормальний! ⚡', 'Ніколи не видавай сівшу батарею!'],
      speed: 108, spawnTx: 30, spawnTy: 3,
      perkShort: '+15% моментального заряда при постановке на Battery Wall',
      desc: 'Кладовщик-разносчик #2 и повелитель Battery Wall. Ускоряет зарядку V-Mount и B-Mount.',
    },
    {
      id: 'krasnozhon', name: 'Красножон', roleTitle: 'Продажи', role: 'SALES', icon: '📱',
      bodyType: 'normal', shirt: '#dc2626', vest: '#7f1d1d', pants: '#18181b',
      hair: '#3f2a1d', beard: true, skin: '#f4c09e', hat: null, glasses: false, bald: false,
      gait: 'frantic', accessory: 'smartphone',
      habitText: 'Бородатый, две грыжи — хромает, пьёт кофе из автомата, курит и любит посидеть в туалете',
      idleLines: ['*держится за спину* Ой, дві грижі в ногу віддають... 😖', 'Піду кави з автомата візьму і покурю! ☕🚬', '3D-принтери гудуть, клієнт горить, ВСЕ ПРОПАЛО!'],
      speed: 108, spawnTx: 33, spawnTy: 8,
      perkShort: '+20% к марже по распоряжениям Кузьменко на продажу',
      desc: 'Менеджер продаж! Получает распоряжения по SMS от главного над всеми Кузьменко и продаёт технику с максимальной маржой (+20%). В авто-режиме паникует и тащит с выдачи.',
    },
  ];

  // ==================== АПГРЕЙДЫ ПЕРСОНАЛА (УР. 1→5: ВНЕШНИЙ ВИД + ИНТЕРАКТИВНЫЕ СРЕДСТВА + ТРЕНИНГ + СПЕЦИАЛИЗАЦИИ) ====================
  CS.CREW_UPGRADE_TIERS = [
    { level: 1, title: 'Базовый',                 name: 'Базовый',                 badge: '',     cost: 0,      speedMult: 1.00, workMult: 1.00, cooldownMult: 1.00, powerMult: 1.00, accent: '#94a3b8', visualDesc: 'Штатная форма MOVIE SOLUTIONS' },
    { level: 2, title: 'ПРОФИ',                   name: 'ПРОФИ',                   badge: '★',    cost: 18000,  speedMult: 1.18, workMult: 1.30, cooldownMult: 1.00, powerMult: 1.00, accent: '#38bdf8', visualDesc: 'Тактический пояс + нашивка ★ + Специализация' },
    { level: 3, title: 'МАСТЕР',                  name: 'МАСТЕР',                  badge: '★★',   cost: 36000,  speedMult: 1.35, workMult: 1.65, cooldownMult: 0.72, powerMult: 1.35, accent: '#a855f7', visualDesc: 'LED-визор + PRO-жилет ★★' },
    { level: 4, title: 'ЛЕГЕНДА MOVIE SOLUTIONS', name: 'ЛЕГЕНДА MOVIE SOLUTIONS', badge: '★★★',  cost: 68000,  speedMult: 1.55, workMult: 2.10, cooldownMult: 0.48, powerMult: 1.75, accent: '#facc15', visualDesc: 'Золотая форма MOVIE SOLUTIONS + аура ★★★' },
    { level: 5, title: 'ШЕФ-МАСТЕР',              name: 'ШЕФ-МАСТЕР',              badge: '✦',    cost: 115000, speedMult: 1.75, workMult: 2.55, cooldownMult: 0.35, powerMult: 2.15, accent: '#22d3ee', visualDesc: 'Элитная форма Шеф-Мастера + платиновая аура ✦' },
  ];

  // Командные программы обучения и экипировки (действуют на ОСНОВНУЮ команду, НАНЯТЫХ кладовщиков, PRO Service и Film Crew!)
  CS.STAFF_TRAINING_UPGRADES = [
    {
      id: 'staff_boots',
      icon: '👟',
      name: 'Кроссовки и логистика',
      shortName: 'Скорость штата',
      costs: [14000, 28000, 48000],
      values: [0.12, 0.24, 0.38],
      unit: '%',
      desc: 'Ускоряет перемещение всей команды, нанятых кладовщиков и инженеров PRO Service по всему комплексу.',
    },
    {
      id: 'staff_tools',
      icon: '🔧',
      name: 'Проф-инструмент и чек-листы',
      shortName: 'Преп и ремонт',
      costs: [16000, 32000, 56000],
      values: [0.20, 0.42, 0.70],
      unit: '%',
      desc: 'Ускоряет преп, чистку оптики, сушку и ремонт в PRO Service для всего персонала.',
    },
    {
      id: 'staff_comms',
      icon: '📻',
      name: 'Цифровые рации и координация',
      shortName: 'Откат гаджетов',
      costs: [15000, 30000, 52000],
      values: [0.15, 0.30, 0.45],
      unit: '%',
      desc: 'Снижает перезарядку всех 10 гаджетов команды и ускоряет реакцию персонала.',
    },
    {
      id: 'staff_film_academy',
      icon: '🎓',
      name: 'Академия Film Crew',
      shortName: 'Бонус Film Crew',
      costs: [20000, 42000, 72000],
      values: [0.15, 0.30, 0.50],
      unit: '%',
      desc: 'Повышает оплату заказов с выездными механиками Film Crew и снижает риск возврата техники с дефектами.',
    },
    {
      id: 'staff_morale',
      icon: '☕',
      name: 'Кофе-пакет и мотивация',
      shortName: 'ЗП и чаевые',
      costs: [12000, 26000, 46000],
      values: [0.12, 0.24, 0.36],
      unit: '%',
      desc: 'Снижает ежедневные расходы на зарплату нанятого персонала и увеличивает личные бонусы команды.',
    },
    {
      id: 'staff_battery_cert',
      icon: '🔋',
      name: 'Курс электробезопасности',
      shortName: 'Скорость зарядки',
      costs: [14000, 28000, 50000],
      values: [0.25, 0.55, 0.90],
      unit: '%',
      desc: 'Ускоряет зарядку всех батарей V-Mount / B-Mount на складе при обслуживании персоналом.',
    },
  ];

  // Выбираемые специализации героев (открываются с Ур. 2 ПРОФИ — можно бесплатно переключать!)
  CS.CREW_SPECIALIZATIONS = {
    vitya: [
      { id: 'dispatcher', label: '📋 Диспетчер', desc: '+10% к оплате всех выполненных заказов' },
      { id: 'security',   label: '📹 Охрана CCTV', desc: '+30% к скорости всей команды под мегафоном' },
    ],
    anton: [
      { id: 'express',    label: '🛒 Экспресс-выдача', desc: '+15% к скорости ходьбы и погрузки' },
      { id: 'vip_tips',   label: '💸 VIP-чаевые', desc: '+12% дополнительной выручки за идеальную выдачу' },
    ],
    kolobok: [
      { id: 'turbo_prep', label: '⚡ Турбо-Преп', desc: '+25% к скорости проверки и калибровки техники' },
      { id: 'fpv_master', label: '🛸 FPV-Мастер', desc: '+20% к скорости бега между препами и Павильоном' },
    ],
    misha: [
      { id: 'nitro',      label: '🛴 Нитро-самокат', desc: '+22% к скорости перемещения по складу' },
      { id: 'quick_hand', label: '📦 Быстрые руки', desc: '+25% к скорости работы и сборки' },
    ],
    lesha: [
      { id: 'dry_master', label: '💨 Профи-сушка', desc: '+30% к скорости мойки, сушки и препа' },
      { id: 'night_zen',  label: '🎧 Ночной дзен', desc: '+18% к скорости бега и +20% личных бонусов' },
    ],
    alexander: [
      { id: 'collimator', label: '🔬 Юстировщик', desc: '+30% к скорости чистки и юстировки оптики' },
      { id: 'perfection', label: '💎 Эталон оптики', desc: '+10% к оплате заказов с оптикой' },
    ],
    max: [
      { id: 'titan',      label: '🦾 Титан Долли', desc: '+20% к скорости переноски тяжёлой техники' },
      { id: 'grip_pro',   label: '🛤️ Грип-инженер', desc: '+25% к скорости подготовки Долли и света' },
    ],
    dima: [
      { id: 'sprint',     label: '🏃 Спринт-приёмка', desc: '+20% к скорости разгрузки возвратов' },
      { id: 'inspector',  label: '🔎 Ревизор', desc: '+25% к скорости проверки возвратов' },
    ],
    zhenya: [
      { id: 'fast_cell',  label: '🔋 Супер-ячейка', desc: '+25% к скорости зарядки батарей' },
      { id: 'volt_run',   label: '⚡ Вольт-курьер', desc: '+20% к скорости перемещения по залу' },
    ],
    krasnozhon: [
      { id: 'vip_broker', label: '💼 VIP-Брокер', desc: '+12% к цене всех продаж на витрине' },
      { id: 'zen_sales',  label: '🧘 Спокойствие', desc: '+20% к скорости ходьбы и меньше паники' },
    ],
  };

  // Физические интерактивные устройства/средства, которые появляются на складе с Ур. 2!
  CS.CREW_GADGETS = {
    vitya: {
      stationId: 'gadget_vitya', crewId: 'vitya', icon: '📢',
      name: 'Пульт CCTV + Мегафон PRO',
      shortName: 'Мегафон PRO',
      actionLabel: 'закрыть споры CCTV + турбо команде (+35% скорости)',
      visualNote: 'Ур.2: тактический жилет + рация; Ур.3: неоновая гарнитура; Ур.4: золотая форма шефа + мегафон',
      effectDesc: 'Мгновенно закрывает спор CCTV с компенсацией и включает турбо-ускорение всей команде (+35% скорости на 30с)!',
      cooldown: 34, color: '#facc15', spriteKey: 'gadget_vitya',
    },
    anton: {
      stationId: 'gadget_anton', crewId: 'anton', icon: '🛒',
      name: 'Зарядка E-Magliner PRO',
      shortName: 'E-Magliner',
      actionLabel: 'включить E-Magliner (+50% скорости, 20 мест) и подогнать тележку',
      visualNote: 'Ур.2: сигнальные полосы + сканер; Ур.3: карбоновая каска; Ур.4: золотой экзо-жилет выдачи',
      effectDesc: 'Переводит все тележки в режим E-Magliner (+50% скорости, 20 кейсов) и подгоняет свободную тележку к пульту!',
      cooldown: 26, color: '#38bdf8', spriteKey: 'gadget_anton',
    },
    kolobok: {
      stationId: 'gadget_kolobok', crewId: 'kolobok', icon: '⚡',
      name: 'Авто-Преп Стенд PRO',
      shortName: 'Авто-Преп',
      actionLabel: 'мгновенно проверить и откалибровать кейсы на препе',
      visualNote: 'Ур.2: пояс с инструментом; Ур.3: LED-визор диагностики; Ур.4: золотой комбинезон инженера',
      effectDesc: 'В 1 клик мгновенно проверяет и калибрует кейс в руках или на всех преп-столах (снимает мелкие дефекты)!',
      cooldown: 22, color: '#10b981', spriteKey: 'gadget_kolobok',
    },
    misha: {
      stationId: 'gadget_misha', crewId: 'misha', icon: '🛴',
      name: 'Док Турбо-Самокатов',
      shortName: 'Турбо-Самокат',
      actionLabel: 'взять/поставить Турбо-Самокат (+65% скорости бега)',
      visualNote: 'Ур.2: неон-самокат + шлем; Ур.3: двойной турбо-след; Ур.4: золотой кибер-самокат MOVIE SOLUTIONS',
      effectDesc: 'Любой активный герой может взять/поставить Турбо-Самокат (+55%..+75% скорости бега по всему складу)!',
      cooldown: 4, color: '#0ea5e9', spriteKey: 'gadget_misha',
    },
    lesha: {
      stationId: 'gadget_lesha', crewId: 'lesha', icon: '💨',
      name: 'Турбо-Сушка и Калибратор',
      shortName: 'Турбо-Сушка',
      actionLabel: 'высушить все мойки и ускорить проверки (+40% на 40с)',
      visualNote: 'Ур.2: студийные LED-наушники; Ур.3: термо-жилет сервиса; Ур.4: золотые наушники и аура ритма',
      effectDesc: 'Мгновенно сушит/чистит все мокрые и пыльные кейсы на мойках и даёт герою +40% к скорости проверок на 40с!',
      cooldown: 24, color: '#818cf8', spriteKey: 'gadget_lesha',
    },
    alexander: {
      stationId: 'gadget_alexander', crewId: 'alexander', icon: '🔬',
      name: 'Лазерный Коллиматор FFD',
      shortName: 'Лазер FFD',
      actionLabel: 'лазерная чистка и юстировка FFD оптики',
      visualNote: 'Ур.2: белый халат PRO + лупа; Ур.3: лазерный окуляр; Ур.4: золотой кант лаборатории оптики',
      effectDesc: 'Мгновенно чистит, юстирует FFD и подготавливает линзу в руках или всю оптику на столах лаборатории!',
      cooldown: 22, color: '#c084fc', spriteKey: 'gadget_alexander',
    },
    max: {
      stationId: 'gadget_max', crewId: 'max', icon: '🦾',
      name: 'Электро-Тягач / Экзо-Грип',
      shortName: 'Экзо-Тягач',
      actionLabel: 'взять силовой Экзо-бафф (Долли без замедления +30%)',
      visualNote: 'Ур.2: силовые перчатки + ремень; Ур.3: экзо-наплечники; Ур.4: золотой экзоскелет Склада №3',
      effectDesc: 'Выдаёт силовой экзо-бафф на 60с (любой герой носит Долли/Свет без замедления +30% скорости) и проверяет Долли на стенде!',
      cooldown: 24, color: '#f97316', spriteKey: 'gadget_max',
    },
    dima: {
      stationId: 'gadget_dima', crewId: 'dima', icon: '📡',
      name: 'RFID Спид-Сканер Приёмки',
      shortName: 'RFID Сканер',
      actionLabel: 'мгновенно отсканировать и разгрузить паллеты (+600 ₴/кейс)',
      visualNote: 'Ур.2: неоновая кепка-спринт; Ур.3: карбоновый жилет курьера; Ур.4: золотая спринт-форма',
      effectDesc: 'Мгновенно выгружает и сканирует ВСЕ кейсы на паллетах возврата в 1 клик (с личным бонусом +600 ₴ за каждый)!',
      cooldown: 20, color: '#4ade80', spriteKey: 'gadget_dima',
    },
    zhenya: {
      stationId: 'gadget_zhenya', crewId: 'zhenya', icon: '🔋',
      name: 'Суперзарядка Fast-Swap 12A',
      shortName: 'Fast-Swap 12A',
      actionLabel: 'быстро зарядить и восстановить ВСЕ батареи (+60%)',
      visualNote: 'Ур.2: энерго-жилет V-Mount; Ур.3: вольт-визор; Ур.4: золотая силовая броня Battery Wall',
      effectDesc: 'Моментально вливает +45%..+75% заряда во ВСЕ батареи на зарядках и восстанавливает ёмкость (recell) до 100%!',
      cooldown: 22, color: '#2dd4bf', spriteKey: 'gadget_zhenya',
    },
    krasnozhon: {
      stationId: 'gadget_krasnozhon', crewId: 'krasnozhon', icon: '📸',
      name: 'Фото-Бокс и Витрина PRO',
      shortName: 'Фото-Бокс PRO',
      actionLabel: 'отполировать витрину и усилить цену продаж (+35%)',
      visualNote: 'Ур.2: ортопедический корсет (меньше хромает!); Ур.3: пиджак топ-сейлза; Ур.4: золотой костюм брокера',
      effectDesc: 'Мгновенно полирует все кейсы на полке продаж, ускоряет приход покупателя и даёт +30%..+50% к цене продажи!',
      cooldown: 28, color: '#f87171', spriteKey: 'gadget_krasnozhon',
    },
  };

  // Українські актори та музиканти у Великому Павільйоні (x=2..25, y=26..32)
  CS.CELEBRITIES = [
    { id: 'cel_vakarchuk', name: 'С. Вакарчук', role: 'Музикант', shirt: '#1e293b', pants: '#0f172a', hair: '#2c1e16', prop: 'mic',
      lines: ['Все буде добре!', 'Камера ALEXA 35 готова? Пишемо кліп!', 'Давайте ще дубль на Panther Dolly!'], tx: 6, ty: 28 },
    { id: 'cel_dorofeeva', name: 'DOROFEEVA', role: 'Співачка', shirt: '#ec4899', pants: '#18181b', hair: '#523421', prop: 'mic',
      lines: ['Щоб не було — знімаємо красиво!', 'А де мій SmallHD монітор?', 'Хлопці з MOVIE SOLUTIONS — топ!'], tx: 10, ty: 29 },
    { id: 'cel_pyvovarov', name: 'А. Пивоваров', role: 'Музикант', shirt: '#f59e0b', pants: '#1e293b', hair: '#1c1917', prop: 'guitar',
      lines: ['Дежавю! Проліт на Ronin 2!', 'Знімаємо 1000 кадрів на Phantom!', 'Стихія в кадрі!'], tx: 14, ty: 28 },
    { id: 'cel_jamala', name: 'Jamala', role: 'Співачка', shirt: '#7c3aed', pants: '#1e1b4b', hair: '#14171f', prop: 'mic',
      lines: ['Який теплий Cooke Look!', 'Чекаємо ALEXA 35 на майданчик!', 'Готові до мотор!'], tx: 8, ty: 31 },
    { id: 'cel_monatik', name: 'MONATIK', role: 'Музикант', shirt: '#06b6d4', pants: '#0f172a', hair: '#1e293b', hat: '#111827', prop: 'mic',
      lines: ['Кружит! Танцюємо під ALEXA 35!', 'Дайте хендхелд і Ізіріг!', 'Ритм є, камера мотор!'], tx: 16, ty: 30 },
    { id: 'cel_vitovska', name: 'І. Вітовська', role: 'Акторка', shirt: '#10b981', pants: '#1e293b', hair: '#6b3e26', prop: 'script',
      lines: ['Колеги, тиша на майданчику!', 'Операторе, Master Prime в фокусі?', 'Прекрасний сценарій!'], tx: 22, ty: 28 },
    { id: 'cel_boklan', name: 'С. Боклан', role: 'Актор', shirt: '#475569', vest: '#1e293b', pants: '#0f172a', hair: '#cbd5e1', prop: 'script',
      lines: ['Хлопці, несіть вже камеру!', 'Starwagen вже під воротами?', 'Мотор, почали!'], tx: 4, ty: 30 },
    { id: 'cel_rudynskyi', name: 'О. Рудинський', role: 'Актор', shirt: '#3b82f6', pants: '#1e293b', hair: '#3b2417', prop: 'clap',
      lines: ['Кадр 12, дубль 3!', 'А хто сьогодні механік з MOVIE SOLUTIONS?', 'Погнали знімати кіно!'], tx: 13, ty: 31 },
    { id: 'cel_khlyvniuk', name: 'А. Хливнюк', role: 'Музикант', shirt: '#3f6212', pants: '#1c1917', hair: '#3a2618', hat: '#365314', prop: 'mic',
      lines: ['Ой у лузі червона калина...', 'ППО працює — і ми працюємо!', 'Тримаємо стрій!'], tx: 23, ty: 31 },
    { id: 'cel_kola', name: 'KOLA', role: 'Співачка', shirt: '#f43f5e', pants: '#1e293b', hair: '#4a2c1d', prop: 'mic',
      lines: ['Чи разом? Знімаємо лайв!', 'Яка крута оптика Cooke S4/i!', 'Дякую MOVIE SOLUTIONS за камерну техніку!'], tx: 22, ty: 26 },
  ];

  // ==================== ПОВНИЙ КАТАЛОГ MOVIE SOLUTIONS RENTAL ====================
  CS.CATALOG = [
    // --- СКЛАД 1: КАМЕРИ, ОПТИКА, РАДІОФОКУСИ, RONIN 2, CODEX ---
    { id: 'sony_fx6', name: 'Sony FX6 Cinema Line', shortName: 'FX6', category: 'CAMERA', tier: 1,
      mount: 'E', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit', requiresCrew: false,
      buyPrice: 18000, rentPrice: 3500, hasBattery: false, caseColor: '#3a3f4b', accentColor: '#e05a47',
      desc: 'Полнокадровая камера E-Mount для репортажей и рекламы (Склад №1).' },
    { id: 'arri_alexa_mini', name: 'ARRI ALEXA Mini', shortName: 'ALEXA Mini', category: 'CAMERA', tier: 2,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit', requiresCrew: true,
      buyPrice: 44000, rentPrice: 8800, hasBattery: false, caseColor: '#252932', accentColor: '#f97316',
      desc: 'Легендарная рабочая лошадка рекламы MOVIE SOLUTIONS (PL, V-Mount, Film Crew).' },
    { id: 'red_komodo_x', name: 'RED Komodo-X 6K', shortName: 'Komodo-X', category: 'CAMERA', tier: 2,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit', requiresCrew: false,
      buyPrice: 34000, rentPrice: 6500, hasBattery: false, caseColor: '#2d2f36', accentColor: '#d93829',
      desc: '6K Global Shutter в компактном кубе для Ronin и экшна (Склад №1).' },
    { id: 'red_vraptor', name: 'RED V-Raptor 8K VV', shortName: 'V-Raptor', category: 'CAMERA', tier: 2,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit', requiresCrew: true,
      buyPrice: 48000, rentPrice: 9500, hasBattery: false, caseColor: '#26282e', accentColor: '#ff3b30',
      desc: 'Флагманский 8K VV сенсор (PL/RF, V-Mount, Film Crew).' },
    { id: 'arri_mini_lf', name: 'ARRI ALEXA Mini LF', shortName: 'Mini LF', category: 'CAMERA', tier: 3,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'codex_2tb', requiresCrew: true,
      buyPrice: 68000, rentPrice: 14500, hasBattery: false, caseColor: '#1f232b', accentColor: '#38bdf8',
      desc: 'Стандарт большого кино и Netflix (Codex, V-Mount, Film Crew).' },
    { id: 'sony_venice_2', name: 'Sony VENICE 2 8K', shortName: 'Venice 2', category: 'CAMERA', tier: 3,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'codex_2tb', requiresCrew: true,
      buyPrice: 82000, rentPrice: 18000, hasBattery: false, caseColor: '#232730', accentColor: '#fbbf24',
      desc: '8.6K полный кадр, 8-ступенчатый встроенный ND (Film Crew).' },
    { id: 'arri_alexa_35', name: 'ARRI ALEXA 35 (4.6K)', shortName: 'ALEXA 35', category: 'CAMERA', tier: 4,
      mount: 'PL', batteryType: 'bmount_kit', mediaType: 'codex_2tb', requiresCrew: true,
      buyPrice: 96000, rentPrice: 21000, hasBattery: false, caseColor: '#1a1d24', accentColor: '#facc15',
      desc: 'Флагман MOVIE SOLUTIONS: 17 стопов ДД, питание B-Mount 24V, Codex, Film Crew.' },
    { id: 'phantom_flex4k', name: 'Phantom Flex4K (1000fps)', shortName: 'Phantom 4K', category: 'CAMERA', tier: 4,
      mount: 'PL', batteryType: 'bmount_kit', mediaType: 'codex_2tb', requiresCrew: true,
      buyPrice: 115000, rentPrice: 26000, hasBattery: false, caseColor: '#18181b', accentColor: '#ef4444',
      desc: 'Высокоскоростная 1000 fps камера для топовой рекламы (только с Film Crew!).' },

    // ОПТИКА (MOVIE SOLUTIONS RENTAL)
    { id: 'sony_gm_zoom', name: 'Sony GM II Zoom Set', shortName: 'GM Zoom', category: 'LENS', tier: 1, mount: 'E',
      buyPrice: 12000, rentPrice: 2500, hasBattery: false, caseColor: '#343b46', accentColor: '#f97316',
      desc: '24-70 и 70-200 GM II для Sony E-Mount (Склад №1).' },
    { id: 'zeiss_cp2', name: 'Zeiss CP.2 Prime Set', shortName: 'Zeiss CP.2', category: 'LENS', tier: 1, mount: 'PL',
      buyPrice: 14000, rentPrice: 2600, hasBattery: false, caseColor: '#2e3846', accentColor: '#38bdf8',
      desc: 'Базовый кино-сет фиксов PL (Склад №1).' },
    { id: 'angenieux_ez', name: 'Angenieux Optimo / EZ Zoom', shortName: 'Angenieux', category: 'LENS', tier: 2, mount: 'PL',
      buyPrice: 34000, rentPrice: 7200, hasBattery: false, caseColor: '#2d323e', accentColor: '#f59e0b',
      desc: 'Французский кинозум FF/S35 из парка MOVIE SOLUTIONS (PL).' },
    { id: 'zeiss_super_speed', name: 'Zeiss Super Speed MKIII', shortName: 'SuperSpeed', category: 'LENS', tier: 2, mount: 'PL',
      buyPrice: 38000, rentPrice: 8000, hasBattery: false, caseColor: '#253244', accentColor: '#60a5fa',
      desc: 'Светосильный T1.3 винтаж для ночных смен (PL).' },
    { id: 'leica_summilux_r', name: 'Leica Summilux-R (Zero Optik)', shortName: 'Leica-R', category: 'LENS', tier: 3, mount: 'PL',
      buyPrice: 52000, rentPrice: 11000, hasBattery: false, caseColor: '#242429', accentColor: '#ef4444',
      desc: 'Рехаузинг Zero Optik: легендарный характер Leica (PL).' },
    { id: 'cooke_s4i', name: 'Cooke S4/i Prime Set', shortName: 'Cooke S4/i', category: 'LENS', tier: 3, mount: 'PL',
      buyPrice: 58000, rentPrice: 12500, hasBattery: false, caseColor: '#3d3326', accentColor: '#facc15',
      desc: 'Знаменитый тёплый «Cooke Look» — хит MOVIE SOLUTIONS (PL).' },
    { id: 'arri_master_prime', name: 'ARRI/Zeiss Master Primes', shortName: 'MasterPrime', category: 'LENS', tier: 4, mount: 'PL',
      buyPrice: 84000, rentPrice: 17500, hasBattery: false, caseColor: '#1f2937', accentColor: '#38bdf8',
      desc: 'Эталонная светосила T1.3 без «дыхания» фокуса (PL).' },
    { id: 'cooke_anamorphic', name: 'Cooke Anamorphic/i 2x', shortName: 'Cooke Ana', category: 'LENS', tier: 4, mount: 'PL',
      buyPrice: 88000, rentPrice: 18500, hasBattery: false, caseColor: '#352538', accentColor: '#c084fc',
      desc: 'Анаморфотный 2x шедевр для кино и топ-клипов (PL).' },

    // ФОКУСИ, RONIN 2, НОСІЇ CODEX / CFEXPRESS
    { id: 'tilta_nucleus', name: 'Tilta Nucleus-M', shortName: 'Nucleus-M', category: 'FOCUS', tier: 1,
      buyPrice: 9500, rentPrice: 1800, hasBattery: false, caseColor: '#30343d', accentColor: '#ec4899',
      desc: 'Радиофокус с двумя моторами (Склад №1).' },
    { id: 'arri_hi5', name: 'ARRI Hi-5 / WCU-4 FIZ', shortName: 'ARRI Hi-5', category: 'FOCUS', tier: 3,
      buyPrice: 26000, rentPrice: 4600, hasBattery: false, caseColor: '#232838', accentColor: '#22d3ee',
      desc: 'Топовый радиофокус ARRI FIZ с LBUS-моторами (Склад №1).' },
    { id: 'dji_ronin_2', name: 'DJI Ronin 2 Pro', shortName: 'Ronin 2', category: 'RONIN', tier: 1,
      buyPrice: 24000, rentPrice: 4500, hasBattery: false, caseColor: '#2b2824', accentColor: '#f97316',
      desc: '3-осевой тяжёлый электронный стабилизатор (Склад №1).' },
    { id: 'cfexpress_kit', name: 'CFexpress Type B + Reader', shortName: 'CFexpress', category: 'MEDIA', tier: 1,
      buyPrice: 6500, rentPrice: 1200, hasBattery: false, caseColor: '#1f2d38', accentColor: '#38bdf8',
      desc: 'Скоростные карты памяти для Sony/RED/ALEXA Mini (проверять формат!).' },
    { id: 'codex_2tb', name: 'Codex Compact Drive 2TB', shortName: 'Codex 2TB', category: 'MEDIA', tier: 3,
      buyPrice: 14500, rentPrice: 2800, hasBattery: false, caseColor: '#182430', accentColor: '#06b6d4',
      desc: 'Фирменные накопители ARRI Codex + док-станция (Склад №1).' },

    // --- СКЛАД 2: TERADEK, МОНІТОРИ, ХЕНДХЕЛД, ІЗІРІГ, МЕТБОКСИ/ФІЛЬТРИ, БАТАРЕЇ ---
    { id: 'smallhd_teradek', name: 'SmallHD Cine 7 + Teradek', shortName: 'Teradek+Mon', category: 'MONITOR', tier: 1,
      buyPrice: 11000, rentPrice: 2200, hasBattery: false, caseColor: '#312e42', accentColor: '#a855f7',
      desc: 'Режиссёрский монитор + видеосендер Bolt (Склад №2).' },
    { id: 'teradek_bolt_4k', name: 'Teradek Bolt 4K LT 1500', shortName: 'Bolt 4K', category: 'MONITOR', tier: 2,
      buyPrice: 19000, rentPrice: 3600, hasBattery: false, caseColor: '#252138', accentColor: '#c084fc',
      desc: 'Беспроводной 4K видеосендер без задержки (Склад №2).' },
    { id: 'handheld_kit', name: 'ARRI Handheld Shoulder Kit', shortName: 'Хендхелд', category: 'HANDHELD', tier: 1,
      buyPrice: 8000, rentPrice: 1500, hasBattery: false, caseColor: '#223836', accentColor: '#14b8a6',
      desc: 'Плечевой риг, ручки и розетки для съёмки с рук (Склад №2).' },
    { id: 'easyrig_vario', name: 'Easyrig Vario 5 + Serene', shortName: 'Изириг 5', category: 'EASYRIG', tier: 1,
      buyPrice: 15000, rentPrice: 2800, hasBattery: false, caseColor: '#3d3720', accentColor: '#eab308',
      desc: 'Разгрузочный жилет оператора с рукой Serene (Склад №2).' },
    { id: 'lmb_4x5', name: 'ARRI LMB 4x5 Matte Box', shortName: 'Мэтбокс 4x5', category: 'MATTEBOX', tier: 1,
      buyPrice: 9000, rentPrice: 1600, hasBattery: false, caseColor: '#3a3226', accentColor: '#f59e0b',
      desc: 'Компендиум ARRI 4×5.65 с флагами (Склад №2).' },
    { id: 'filter_nd_bpm', name: 'Фильтры 4×5.65 (ND + Pro-Mist)', shortName: 'Фильтры ND', category: 'MATTEBOX', tier: 1,
      buyPrice: 8500, rentPrice: 1700, hasBattery: false, caseColor: '#2c2530', accentColor: '#f472b6',
      desc: 'Набор стеклянных ND и Black Pro-Mist 1/4 (хрупкие, проверять!).' },
    { id: 'vmount_kit', name: 'Комплект V-Mount (4×150Wh)', shortName: 'V-Mount', category: 'BATTERY', tier: 1,
      buyPrice: 5000, rentPrice: 850, hasBattery: true, caseColor: '#243828', accentColor: '#4ade80',
      desc: '4 аккумулятора V-Mount 14.4V (Battery Wall, Склад №2).' },
    { id: 'bmount_kit', name: 'Комплект B-Mount 24V (ARRI)', shortName: 'B-Mount', category: 'BATTERY', tier: 3,
      buyPrice: 9500, rentPrice: 1500, hasBattery: true, caseColor: '#1f3631', accentColor: '#2dd4bf',
      desc: 'Питание 24V для ARRI ALEXA 35 и Phantom (Склад №2).' },

    // --- СКЛАД 3 (МАКС): ГОЛОВЫ, ШТАТИВЫ, ДОЛЛИ, РЕЛЬСЫ ---
    { id: 'sachtler_tripod', name: 'Sachtler Flowtech 75', shortName: 'Sachtler', category: 'GRIP', tier: 1,
      buyPrice: 7500, rentPrice: 1200, hasBattery: false, caseColor: '#3f3830', accentColor: '#fbbf24',
      desc: 'Карбоновый штатив с головой (Склад №3, Макс).' },
    { id: 'oconnor_2575d', name: 'OConnor 2575D Heavy Head', shortName: 'OConnor', category: 'GRIP', tier: 3,
      buyPrice: 22000, rentPrice: 3600, hasBattery: false, caseColor: '#332e2a', accentColor: '#facc15',
      desc: 'Тяжёлая кино-голова + ноги Ronford-Baker (Склад №3).' },
    { id: 'dolly_peewee', name: 'Chapman PeeWee Dolly', shortName: 'PeeWee Dolly', category: 'DOLLY', tier: 1,
      buyPrice: 28000, rentPrice: 5500, hasBattery: false, caseColor: '#7c2d12', accentColor: '#fb923c',
      desc: 'Гидравлическая операторская Долли (Склад №3, Макс).' },
    { id: 'dolly_rails', name: 'Рельсы Dolly (Комплект 12м)', shortName: 'Рельсы 12м', category: 'DOLLY', tier: 1,
      buyPrice: 11000, rentPrice: 2000, hasBattery: false, caseColor: '#44403c', accentColor: '#cbd5e1',
      desc: 'Прецизионные хромированные рельсы с клиньями (Склад №3).' },
    { id: 'dolly_panther', name: 'Panther Classic Dolly', shortName: 'Panther Dolly', category: 'DOLLY', tier: 3,
      requiresCrew: true,
      buyPrice: 52000, rentPrice: 9800, hasBattery: false, caseColor: '#431407', accentColor: '#facc15',
      desc: 'Электромеханическая Долли высшего класса (Film Crew, Склад №3).' },

    // ==================== ДОПОЛНИТЕЛЬНЫЕ РАЗНОВИДНОСТИ ТЕХНИКИ ====================
    // Камеры (Склад №1)
    { id: 'sony_fx9', name: 'Sony PXW-FX9 Full-Frame', shortName: 'Sony FX9', category: 'CAMERA', tier: 1,
      mount: 'E', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit',
      buyPrice: 17500, rentPrice: 4400, hasBattery: false, caseColor: '#2c303a', accentColor: '#38bdf8',
      desc: 'Полнокадровая 6K документальная и сериальная камера (E-Mount, Склад №1).' },
    { id: 'sony_burano', name: 'Sony BURANO 8K CineAlta', shortName: 'Sony BURANO', category: 'CAMERA', tier: 3,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit', requiresCrew: true,
      buyPrice: 68000, rentPrice: 15500, hasBattery: false, caseColor: '#1e2430', accentColor: '#38bdf8',
      desc: 'Компактная 8.6K CineAlta со встроенным IBIS и e-ND (PL-Mount, Склад №1).' },
    { id: 'canon_c500_ii', name: 'Canon EOS C500 Mark II', shortName: 'Canon C500 II', category: 'CAMERA', tier: 2,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit',
      buyPrice: 28000, rentPrice: 6200, hasBattery: false, caseColor: '#262626', accentColor: '#ef4444',
      desc: '5.9K Full-Frame Cinema EOS с модульным расширением (Склад №1).' },
    { id: 'blackmagic_ursa12k', name: 'Blackmagic URSA Mini Pro 12K', shortName: 'URSA 12K', category: 'CAMERA', tier: 2,
      mount: 'PL', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit',
      buyPrice: 24000, rentPrice: 5400, hasBattery: false, caseColor: '#1c1917', accentColor: '#a855f7',
      desc: '12K Super35 RAW-камера для клипов и VFX-съёмок (Склад №1 / №4).' },
    { id: 'blackmagic_pocket6k', name: 'Blackmagic Pocket Cinema 6K Pro', shortName: 'BM Pocket 6K', category: 'CAMERA', tier: 1,
      mount: 'E', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit',
      buyPrice: 12500, rentPrice: 2900, hasBattery: false, caseColor: '#18181b', accentColor: '#c084fc',
      desc: 'Компактная 6K RAW-камера Blackmagic Pocket со встроенными ND-фильтрами (Склад №1 / №4).' },
    { id: 'sony_fx3', name: 'Sony FX3 Full-Frame Cinema', shortName: 'Sony FX3', category: 'CAMERA', tier: 1,
      mount: 'E', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit',
      buyPrice: 13500, rentPrice: 3100, hasBattery: false, caseColor: '#27272a', accentColor: '#38bdf8',
      desc: 'Сверхкомпактная полнокадровая кинокамера Sony FX3 для стедикамов, Ronin и репортажа (Склад №1 / №4).' },
    { id: 'sony_fx5', name: 'Sony FX5 Cinema Line 4K/6K', shortName: 'Sony FX5', category: 'CAMERA', tier: 1,
      mount: 'E', batteryType: 'vmount_kit', mediaType: 'cfexpress_kit',
      buyPrice: 15500, rentPrice: 3400, hasBattery: false, caseColor: '#1e293b', accentColor: '#0ea5e9',
      desc: 'Универсальная среднебюджетная камера Sony FX5 для рекламы, клипов и интервью (Склад №1 / №4).' },

    // Оптика (Склад №1)
    { id: 'zeiss_supreme_prime', name: 'ZEISS Supreme Prime (Сет 6 шт.)', shortName: 'Supreme Prime', category: 'LENS', tier: 3,
      mount: 'PL', buyPrice: 74000, rentPrice: 14800, hasBattery: false, caseColor: '#1e293b', accentColor: '#38bdf8',
      desc: 'Полнокадровые кинообъективы T1.5 для ALEXA Mini LF / Venice 2 (Склад №1).' },
    { id: 'atlas_orion_ana', name: 'Atlas Orion 2x Anamorphic', shortName: 'Atlas Orion', category: 'LENS', tier: 2,
      mount: 'PL', buyPrice: 44000, rentPrice: 9200, hasBattery: false, caseColor: '#1f2937', accentColor: '#06b6d4',
      desc: 'Анаморфотный сет T2 с синими киношными полосками-бликами (Склад №1).' },
    { id: 'angenieux_optimo', name: 'Angenieux Optimo 24-290mm', shortName: 'Optimo 24-290', category: 'LENS', tier: 3,
      mount: 'PL', buyPrice: 66000, rentPrice: 13200, hasBattery: false, caseColor: '#27272a', accentColor: '#f59e0b',
      desc: 'Легендарный голливудский кинозум 12× (Склад №1).' },
    { id: 'arri_signature_prime', name: 'ARRI Signature Prime (Сет 6 шт.)', shortName: 'Signature Prime', category: 'LENS', tier: 3,
      mount: 'PL', buyPrice: 88000, rentPrice: 17500, hasBattery: false, caseColor: '#0f172a', accentColor: '#38bdf8',
      desc: 'Топовая полнокадровая оптика ARRI с мягким скиптоном и кремовым боке.' },
    { id: 'canon_k35_vintage', name: 'Canon K35 Vintage T1.3 (Сет)', shortName: 'Canon K35', category: 'LENS', tier: 3,
      mount: 'PL', buyPrice: 72000, rentPrice: 14500, hasBattery: false, caseColor: '#3f1515', accentColor: '#f97316',
      desc: 'Культовый винтажный сет 70-х с тёплыми бликами для рекламы и клипов.' },
    { id: 'cooke_panchro_classic', name: 'Cooke Panchro/i Classic (Сет)', shortName: 'Cooke Panchro', category: 'LENS', tier: 2,
      mount: 'PL', buyPrice: 54000, rentPrice: 10800, hasBattery: false, caseColor: '#3b0764', accentColor: '#fde047',
      desc: 'Классический мягкий кинорисунок Cooke Speed Panchro в современном корпусе.' },
    { id: 'zeiss_compact_zoom', name: 'ZEISS CZ.2 28-80mm + 70-200mm', shortName: 'ZEISS CZ.2', category: 'LENS', tier: 2,
      mount: 'PL', buyPrice: 46000, rentPrice: 8800, hasBattery: false, caseColor: '#1e293b', accentColor: '#60a5fa',
      desc: 'Полнокадровые компактные кинозумы ZEISS без дыхания фокуса.' },
    { id: 'panavision_ultra_speed', name: 'Ultra Speed MKII Vintage T1.3', shortName: 'Ultra Speed', category: 'LENS', tier: 3,
      mount: 'PL', buyPrice: 68000, rentPrice: 13600, hasBattery: false, caseColor: '#1c1917', accentColor: '#c084fc',
      desc: 'Сверхсветосильный винтажный комплект для ночных смен и полного метра.' },

    // Радиофокусы (Склад №1)
    { id: 'arri_wcu4', name: 'ARRI WCU-4 (3-осевой FIZ)', shortName: 'ARRI WCU-4', category: 'FOCUS', tier: 2,
      buyPrice: 26000, rentPrice: 4800, hasBattery: false, caseColor: '#1e293b', accentColor: '#ec4899',
      desc: 'Классический 3-канальный пульт фокус-пуллера с cforce-моторами.' },
    { id: 'preston_fiz3', name: 'Preston HU3 + MDR-4 FIZ', shortName: 'Preston FIZ3', category: 'FOCUS', tier: 3,
      buyPrice: 38000, rentPrice: 6900, hasBattery: false, caseColor: '#18181b', accentColor: '#38bdf8',
      desc: 'Голливудский стандарт радиофокуса с нулевой задержкой.' },
    { id: 'cmotion_cpro', name: 'cmotion cPRO PLUS Kit', shortName: 'cmotion cPRO', category: 'FOCUS', tier: 2,
      buyPrice: 29000, rentPrice: 5200, hasBattery: false, caseColor: '#27272a', accentColor: '#4ade80',
      desc: 'Эргономичный радиофокус с тач-экраном и LBUS-интеграцией.' },

    // Стабилизаторы / Remote Heads (Склад №1)
    { id: 'movi_pro', name: 'Freefly MōVI Pro Carbon', shortName: 'MoVI Pro', category: 'RONIN', tier: 2,
      buyPrice: 24000, rentPrice: 4900, hasBattery: false, caseColor: '#1f2937', accentColor: '#22c55e',
      desc: 'Сверхлёгкий 3-осевой карбоновый стедикам-подвес (Склад №1).' },
    { id: 'arri_srh3', name: 'ARRI SRH-3 Stabilized Head', shortName: 'ARRI SRH-3', category: 'RONIN', tier: 3,
      requiresCrew: true, buyPrice: 64000, rentPrice: 12800, hasBattery: false, caseColor: '#0f172a', accentColor: '#facc15',
      desc: 'Стабилизированная дистанционная голова на кран/долли (Film Crew).' },

    // Носители (Склад №1)
    { id: 'red_mag_2tb', name: 'RED PRO CFexpress 2TB × 3', shortName: 'RED CFx 2TB', category: 'MEDIA', tier: 2,
      buyPrice: 16000, rentPrice: 2600, hasBattery: false, caseColor: '#3f1515', accentColor: '#ef4444',
      desc: 'Скоростные карты для RED V-Raptor 8K RAW (Склад №1).' },
    { id: 'sony_axsm_2tb', name: 'Sony AXS-A1TS66 (Venice RAW)', shortName: 'Sony AXS 2TB', category: 'MEDIA', tier: 3,
      buyPrice: 24000, rentPrice: 3800, hasBattery: false, caseColor: '#172554', accentColor: '#38bdf8',
      desc: 'Высокоскоростные модули X-OCN RAW для Sony Venice 2.' },

    // Мониторы / Видеосендеры (Склад №2)
    { id: 'smallhd_cine18', name: 'SmallHD Cine 18" 4K Режиссёрский', shortName: 'Cine 18" 4K', category: 'MONITOR', tier: 2,
      buyPrice: 28000, rentPrice: 5400, hasBattery: false, caseColor: '#1e1b4b', accentColor: '#38bdf8',
      desc: 'Яркий 18-дюймовый 4K HDR плейбек-монитор для режиссёра и DoP.' },
    { id: 'teradek_bolt_6', name: 'Teradek Bolt 6 LT 1500 6GHz', shortName: 'Bolt 6 1500', category: 'MONITOR', tier: 3,
      buyPrice: 34000, rentPrice: 6400, hasBattery: false, caseColor: '#312e81', accentColor: '#f97316',
      desc: 'Беспроводной 4K60 видеосендер 6 ГГц без помех на 450 метров.' },
    { id: 'sony_bvm_oled', name: 'Sony PVM-X2400 24" TRIMASTER', shortName: 'Sony 24" OLED', category: 'MONITOR', tier: 3,
      buyPrice: 48000, rentPrice: 8200, hasBattery: false, caseColor: '#0f172a', accentColor: '#4ade80',
      desc: 'Эталонный цветокорректорский монитор для DIT-тележки и павильона.' },

    // Хендхелды / Изириги / Мэтбоксы и Фильтры (Склад №2)
    { id: 'shoulder_arri_pca', name: 'ARRI PCA Studio Shoulder Rig', shortName: 'ARRI Shoulder', category: 'HANDHELD', tier: 2,
      buyPrice: 12000, rentPrice: 2100, hasBattery: false, caseColor: '#1e293b', accentColor: '#14b8a6',
      desc: 'Фирменный плечевой упор ARRI с розетками и карбоновыми ручками.' },
    { id: 'ready_rig_gs', name: 'Ready Rig GS + ProArms', shortName: 'Ready Rig GS', category: 'EASYRIG', tier: 2,
      buyPrice: 18500, rentPrice: 3400, hasBattery: false, caseColor: '#292524', accentColor: '#facc15',
      desc: 'Двухрычажный разгрузочный жилет для Ronin 2 и MoVI Pro.' },
    { id: 'arri_mb14_studio', name: 'ARRI MB-14 6.6×6.6 Studio Mattebox', shortName: 'ARRI MB-14', category: 'MATTEBOX', tier: 3,
      buyPrice: 22000, rentPrice: 3600, hasBattery: false, caseColor: '#18181b', accentColor: '#f59e0b',
      desc: 'Большой студийный компендиум на 4 фильтра под зум Optimo 24-290.' },
    { id: 'filter_diopters_set', name: 'Кейс Split Diopters + Rota-Pola', shortName: 'Diopters/Pola', category: 'MATTEBOX', tier: 2,
      buyPrice: 14000, rentPrice: 2400, hasBattery: false, caseColor: '#312e81', accentColor: '#c084fc',
      desc: 'Набор сплит-диоптрий (+1/2, +1, +2) и поворотный полярик 4×5.65.' },

    // Батареи (Склад №2/3)
    { id: 'block_battery_48v', name: 'Блок-батарея 24/48V + Кабель', shortName: 'Block 48V', category: 'BATTERY', tier: 3,
      buyPrice: 21000, rentPrice: 3200, hasBattery: true, caseColor: '#14532d', accentColor: '#facc15',
      desc: 'Напольный силовой блок питания для ALEXA 35, Phantom и Panther Dolly.' },

    // Головы и штативы (Склад №3, Макс — для обычных механиков и Фориса!)
    { id: 'oconnor_1040', name: 'OConnor Ultimate 1040 + Карбон', shortName: 'OConnor 1040', category: 'GRIP', tier: 2,
      buyPrice: 22000, rentPrice: 3100, hasBattery: false, caseColor: '#27272a', accentColor: '#fbbf24',
      desc: 'Компактная плавная кино-голова на 20 кг для FX9/Komodo/ALEXA Mini.' },
    { id: 'sachtler_video25', name: 'Sachtler Video 25 Plus + Ноги', shortName: 'Sachtler V25', category: 'GRIP', tier: 2,
      buyPrice: 19000, rentPrice: 2800, hasBattery: false, caseColor: '#1f2937', accentColor: '#ef4444',
      desc: 'Мощная репортажно-сериальная жидкостная голова на 150мм чаше.' },
    { id: 'cartoni_master', name: 'Cartoni Master MK2 + Mitchell', shortName: 'Cartoni Master', category: 'GRIP', tier: 3,
      buyPrice: 32000, rentPrice: 4600, hasBattery: false, caseColor: '#18181b', accentColor: '#38bdf8',
      desc: 'Итальянская тяжёлая кино-голова для длинных зумов и анаморфотов.' },
    { id: 'ronford_baker_legs', name: 'Ноги Ronford-Baker Heavy + Hi-Hat', shortName: 'Ronford Legs', category: 'GRIP', tier: 2,
      buyPrice: 15500, rentPrice: 2200, hasBattery: false, caseColor: '#334155', accentColor: '#f59e0b',
      desc: 'Неубиваемые стальные штативные ноги + низкая площадка Hi-Hat.' },

    // Долли, рельсы и краны (Склад №3, Макс — заказы дольщика Фориса!)
    { id: 'dolly_fisher10', name: 'J.L. Fisher Model 10 Dolly', shortName: 'Fisher 10', category: 'DOLLY', tier: 3,
      requiresCrew: true, buyPrice: 58000, rentPrice: 10800, hasBattery: false, caseColor: '#1e293b', accentColor: '#38bdf8',
      desc: 'Голливудская гидравлическая Долли (заказывает дольщик Форис, Склад №3).' },
    { id: 'dolly_magnum', name: 'MovieTech Magnum Dolly Kit', shortName: 'Magnum Dolly', category: 'DOLLY', tier: 2,
      buyPrice: 42000, rentPrice: 7800, hasBattery: false, caseColor: '#292524', accentColor: '#f97316',
      desc: 'Модульная электромеханическая Долли для рекламы и сериалов (Склад №3).' },
    { id: 'dolly_curved_rails', name: 'Радиусные рельсы (Круг 360°)', shortName: 'Кривые рельсы', category: 'DOLLY', tier: 2,
      buyPrice: 18000, rentPrice: 3600, hasBattery: false, caseColor: '#3f3f46', accentColor: '#38bdf8',
      desc: 'Алюминиевые гнутые рельсы для круговых проездов вокруг актёров.' },
    { id: 'jib_arm_12ft', name: 'Кран-стрела Jimmy Jib / Minijib', shortName: 'Кран-стрела', category: 'DOLLY', tier: 3,
      buyPrice: 46000, rentPrice: 8900, hasBattery: false, caseColor: '#1c1917', accentColor: '#facc15',
      desc: 'Складная операторская кран-стрела 4м на базу Долли (Склад №3).' },
  ];

  CS.CATALOG_MAP = {};
  CS.CATALOG.forEach(function (item) {
    CS.CATALOG_MAP[item.id] = item;
  });

  CS.UPGRADES = [
    { id: 'magliner_2', name: 'Вторая тележка Magliner (15 поз.)', price: 12000, icon: '🛒', desc: 'Физически добавляет 2-ю большую тележку на склад (до 15 кейсов за рейс!).' },
    { id: 'fast_chargers', name: 'Ускоренные зарядки 6A', price: 15000, icon: '⚡', desc: 'Силовой шкаф 6A TURBO у Battery Wall: зарядка батарей в 2 раза быстрее.' },
    { id: 'warehouse_expansion', name: 'VIP-стеллаж расширения', price: 22000, icon: '📦', desc: 'Открывает дополнительный VIP-стеллаж (+150 мест на базе).' },
    { id: 'printer_3d', name: 'Турбо-режим 3D-принтеров', price: 18000, icon: '🖨️', desc: 'Стойка PRO-филамента: 3D-принтеры в 2× быстрее, запчасти дешевле на 50%.' },
    { id: 'crew_coffee', name: 'Кофемашина на Склад №2', price: 14000, icon: '☕', desc: 'Появляется у стола Вити — вся автономная команда работает на 35% быстрее!' },
    { id: 'auto_gen', name: 'АВР для киногенератора', price: 19000, icon: '🔋', desc: 'Щит АВР во дворе: генератор сам запускается при блэкауте и тратит вдвое меньше дизеля!' },

    // ==================== 21 НОВЫЙ АПГРЕЙД БАЗЫ MOVIE SOLUTIONS (ВКЛЮЧАЯ РОБОТА!) ====================
    { id: 'patriot_robot', name: '🤖 Робот-курьер «MS-X1»', price: 240000, icon: '🤖', isSuper: true,
      desc: 'Быстрый автономный ровер-развозчик: возит готовые заказы к рампе, разносит чистые кейсы по полкам и ставит батареи на зарядку 24/7 (ремонт и проверка остаются на живых мастерах!).' },
    { id: 'magliner_3', name: 'Третья тележка Magliner Pro', price: 16000, icon: '🛒',
      desc: 'Физически добавляет 3-ю тележку Magliner (15 поз.) в Терминал Приёмки.' },
    { id: 'magliner_4', name: 'Четвёртая тележка INOVATIV Voyager', price: 24000, icon: '🛒',
      desc: 'Физически добавляет элитную 4-ю тележку на Склад №1 для быстрых выездов.' },
    { id: 'solar_roof', name: 'Солнечные панели на крыше базы', price: 42000, icon: '☀️',
      desc: 'Инвертор во дворе: -60% расходов на электричество и 100% скорость зарядок даже при блэкауте!' },
    { id: 'laser_scanner', name: 'Лазерные штрихкод-сканеры на рампе', price: 28000, icon: '📡',
      desc: 'Безошибочный учёт выдачи: +15% к доходу с каждого отгруженного заказа!' },
    { id: 'collimator_pro', name: 'Цифровой коллиматор Optikos 4K', price: 35000, icon: '🔬',
      desc: 'Ускоряет чистку и юстировку оптики у Александра, Козлова и оптиков в 2×!' },
    { id: 'ultrasonic_wash', name: 'Ультразвуковая мойка и турбо-сушка', price: 26000, icon: '🫧',
      desc: 'Обе станции Мойка/Сушка (#1 и #2) отмывают и сушат кейсы в 2.5× быстрее!' },
    { id: 'smart_cctv_ai', name: 'AI-камеры CCTV у стола Вити', price: 38000, icon: '📹',
      desc: 'Умная видеоаналитика: +30% к компенсациям с клиентов за скрытые дефекты и недовозы!' },
    { id: 'vip_lounge', name: 'VIP-лаунж и бар для звёзд в Павильоне', price: 48000, icon: '🛋️',
      desc: 'Появляется в Большом Павильоне: +35% к бонусам от общения со звёздами и +20% к аренде в Павильоне!' },
    { id: 'pro_diagnostics', name: 'Стенд диагностики ARRI / RED PRO', price: 52000, icon: '🖥️',
      desc: 'Все мастера PRO Service (#1 и #2) ремонтируют электронику и механику в 2× быстрее!' },
    { id: 'dolly_winch', name: 'Электролебёдка и кран-балка Склада №3', price: 32000, icon: '🏗️',
      desc: 'Ускоряет проверку Долли в 2× и даёт +20% к чеку всех заказов дольщика Фориса!' },
    { id: 'climate_vault', name: 'Климат-контроль и осушитель складов', price: 36000, icon: '❄️',
      desc: 'Поддерживает идеальную влажность: на 40% меньше поломок и коррозии контактов!' },
    { id: 'rfid_gates', name: 'RFID-ворота (Анти-Красножон)', price: 29000, icon: '🚪',
      desc: 'Красножон реже ворует с выдачи, а перекуп Толик платит на +25% больше за технику с полки продаж!' },
    { id: 'express_couriers', name: 'Служба MOVIE SOLUTIONS Express (Львов / Досыл)', price: 44000, icon: '🚚',
      desc: 'Выделенный бус-курьер: +25% к оплате срочных досылов и перебросок филиалов!' },
    { id: 'battery_recell_lab', name: 'Лаборатория балансировки батарей V/B-Mount', price: 31000, icon: '🔌',
      desc: 'Аккумуляторы почти не деградируют после смен (макс. ёмкость не падает ниже 95%) + зарядка +50%!' },
    { id: 'crm_patriot_ai', name: 'CRM MOVIE SOLUTIONS Cloud 2.0', price: 55000, icon: '☁️',
      desc: 'Авто-планирование базы: +18% к выручке всех заказов и +4 дополнительных заказа в день!' },
    { id: 'test_room_4k', name: 'OLED 4K референс-мониторы в Тест-румах', price: 39000, icon: '📺',
      desc: '1AC тестируют комплекты в 2× быстрее и выдают на +40% больше денежных бонусов при общении!' },
    { id: 'sound_acoustics', name: 'Шумоизоляция и акустика Павильона', price: 64000, icon: '🎙️',
      desc: 'Павильон сертифицирован под запись звука и клипов: пассивный доход +3 500 ₴ каждый игровой час!' },
    { id: 'diesel_tank_xl', name: 'Подземный резервуар дизеля (500 л)', price: 27000, icon: '⛽',
      desc: 'Киногенератор MOVIE SOLUTIONS расходует топливо в 3× медленнее даже при длительных блэкаутах!' },
    { id: 'training_academy', name: 'Академия механиков и персонала MOVIE SOLUTIONS', price: 58000, icon: '🎓',
      desc: 'Повышение квалификации: вся команда (и нанятые сотрудники) работает и ходит на +35% быстрее!' },
    { id: 'patriot_brand_sign', name: 'Неоновая вывеска «MOVIE SOLUTIONS RENTAL»', price: 75000, icon: '✨',
      desc: 'Зажигается над рампой: мгновенно +0.5 ★ к репутации и +12% ко всем арендным выплатам!' },
  ];

  // ==================== ДОКУПАЕМЫЕ СКЛАДЫ (ФИЗИЧЕСКОЕ РАСШИРЕНИЕ ПЛОЩАДИ БАЗЫ!) ====================
  CS.EXTRA_WAREHOUSES = [
    {
      id: 'wh4',
      name: 'Склад №4 — Южный Ангар (за Павильоном)',
      shortName: 'Склад №4',
      price: 95000,
      areaTiles: 270,
      bonusCapacity: 300,
      repBonus: 0.25,
      icon: '🏢',
      rect: { x1: 1, y1: 35, x2: 23, y2: 42 },
      labelPos: { tx: 12.0, ty: 35.8 },
      starterRacks: [
        { id: 'rack_wh4_1', name: 'Стеллаж Склада №4 #1', category: 'ANY', tx: 3,  ty: 37, tw: 5, capacity: 65 },
        { id: 'rack_wh4_2', name: 'Стеллаж Склада №4 #2', category: 'ANY', tx: 11, ty: 37, tw: 5, capacity: 65 },
      ],
      desc: 'Открывает южное крыло за Павильоном (+180 тайлов площади, +300 мест парка, 2 стеллажа в комплекте + свободная площадь для перестановки!).',
    },
    {
      id: 'wh5',
      name: 'Склад №5 — Ангар «Южный»',
      shortName: 'Склад №5',
      price: 165000,
      areaTiles: 185,
      bonusCapacity: 350,
      repBonus: 0.30,
      icon: '🏗️',
      rect: { x1: 25, y1: 35, x2: 47, y2: 42 },
      labelPos: { tx: 36.0, ty: 35.8 },
      starterRacks: [
        { id: 'rack_wh5_1', name: 'Стеллаж Склада №5 #1', category: 'CAMERA', tx: 27, ty: 37, tw: 5, capacity: 70 },
        { id: 'rack_wh5_2', name: 'Стеллаж Склада №5 #2', category: 'LENS',   tx: 35, ty: 37, tw: 5, capacity: 70 },
      ],
      desc: 'Большой логистический ангар с переходом от рампы (+185 тайлов площади, +350 мест парка, 2 стеллажа и проезд к Складу №4!).',
    },
    {
      id: 'wh6',
      name: 'Склад №6 — Мега-Терминал «MOVIE SOLUTIONS HUB»',
      shortName: 'Склад №6',
      price: 260000,
      areaTiles: 180,
      bonusCapacity: 450,
      repBonus: 0.40,
      icon: '🏭',
      rect: { x1: 49, y1: 35, x2: 70, y2: 42 },
      labelPos: { tx: 59.5, ty: 35.8 },
      starterRacks: [
        { id: 'rack_wh6_1', name: 'Стеллаж Склада №6 #1', category: 'ANY', tx: 51, ty: 37, tw: 5, capacity: 75 },
        { id: 'rack_wh6_2', name: 'Стеллаж Склада №6 #2', category: 'ANY', tx: 59, ty: 37, tw: 5, capacity: 75 },
      ],
      desc: 'Восточный мега-терминал для крупных парков техники (+180 тайлов, +450 мест парка, 2 больших стеллажа и простор под расширение!).',
    },
  ];

  CS.RACK_UPGRADE_BASE_COST = 12000;
  CS.RACK_MAX_LEVEL = 4;
  CS.RACK_MAX_WIDTH = 8;
  CS.NEW_RACK_COST = 14000;

  // Постоянный дольщик Форис — заказывает Долли, рельсы, краны и тяжёлые головы со Склада №3 (Макс)!
  CS.FORIS_CLIENT = {
    name: 'Форис (Дольщик)',
    role: 'Дольщик',
    project: 'Заказ Долли / Рельсы / Кран',
    shirt: '#ea580c',
    hat: '#111827',
  };

  // Операторы-покупатели, которые приходят к стеллажу продаж Красножона
  CS.SALES_BUYERS = [
    { name: 'Саша (DoP)', shirt: '#0ea5e9', pants: '#1e293b', hair: '#3b2417', hat: '#0f172a' },
    { name: 'Максим (Оператор)', shirt: '#10b981', pants: '#18181b', hair: '#4a3525', hat: '#064e3b' },
    { name: 'Игорь (1AC)', shirt: '#8b5cf6', pants: '#1e293b', hair: '#1c1917', hat: null },
    { name: 'Влад (DoP)', shirt: '#f59e0b', pants: '#0f172a', hair: '#5c3c24', hat: '#78350f' },
    { name: 'Сергей (Камерамен)', shirt: '#ec4899', pants: '#1e293b', hair: '#2b1d14', hat: '#334155' },
  ];

  CS.CLIENTS = [
    { name: 'Иван (1AC)', role: '1AC', project: 'Реклама кофе', shirt: '#e05a47', hat: '#22262e' },
    { name: 'Ольга (DoP)', role: 'DoP', project: 'Музыкальный клип', shirt: '#7c3aed', hat: '#d97706' },
    { name: 'Тарас (Механик)', role: 'Механик', project: 'Сериал (блок #4)', shirt: '#0ea5e9', hat: '#334155' },
    { name: 'Денис (1AC)', role: '1AC', project: 'Документальный фильм', shirt: '#10b981', hat: '#1e293b' },
    { name: 'Артём (DoP)', role: 'DoP', project: 'Полный метр', shirt: '#f59e0b', hat: '#111827' },
    { name: 'Катя (Продюсер)', role: 'Продюсер', project: 'Фэшн-кампейн', shirt: '#ec4899', hat: '#475569' },
    { name: 'Никита (Universal Studio)', role: 'Филиал', project: 'Переброска на Бандеры, 8', shirt: '#0284c7', hat: '#0f172a' },
    { name: 'Богдан (Львів MOVIE SOLUTIONS)', role: 'Филиал', project: 'Отправка во Львов (НП)', shirt: '#f97316', hat: '#1e293b' },
  ];

  CS.EVENTS = {
    RAIN_SHIFT:    { id: 'RAIN_SHIFT',    title: 'Ночная смена под дождём', desc: 'Вернулся промокший комплект! Срочно на мойку/сушку!', icon: '🌧️', color: '#38bdf8' },
    VIP_DOP:       { id: 'VIP_DOP',       title: 'VIP-оператор на связи!', desc: 'Срочный рекламный пакет за двойную оплату (×2)!', icon: '⭐', color: '#facc15' },
    BLACKOUT:      { id: 'BLACKOUT',      title: 'Відключення світла!', desc: 'Запустіть кіногенератор MOVIE SOLUTIONS у дворі праворуч — інакше темно і зарядка у 2× повільніша!', icon: '🔌', color: '#f97316' },
    URGENT_DOSYL:  { id: 'URGENT_DOSYL',  title: 'Срочный досыл на площадку!', desc: 'На съёмке форс-мажор — срочно выдайте замену водителю (+бонус)!', icon: '🚨', color: '#ef4444' },
    BRANCH_LVIV:   { id: 'BRANCH_LVIV',   title: 'Запрос филиала (Львов / Universal)', desc: 'Коллегам срочно нужна техника на переброску — оплата по спецтарифу!', icon: '🚚', color: '#38bdf8' },
    CODEX_RESCUE:  { id: 'CODEX_RESCUE',  title: 'СТОП! НЕ ФОРМАТИРУЙ CODEX!', desc: 'Продюсер забыл слить дубли с карты на возврате! Отнесите карту на Стол Вити (НЕ на преп-стол!) за +7 000 ₴!', icon: '💾', color: '#f43f5e' },
  };

  CS.FILM_CREW_HIRE_COST = 12000;
  CS.MAX_FILM_CREW = 24;          // До 24 выездных механиков Film Crew
  CS.MAX_TOTAL_HIRED_STAFF = 40;  // Оптимальный штат на базе без толкучки и лагов A*
  CS.MAX_PRO_SERVICE_STAFF = 12;  // До 12 мастеров/механиков в PRO Service
  CS.MAX_RETURNS_PER_DAY = 14;    // До 14 возвратов техники за смену
  CS.GEN_REFUEL_COST = 800;
  CS.BATTERY_RECELL_COST = 1600;
  CS.COFFEE_VENDING_PRICE = 75; // Стаканчик кофе из автомата (75 ₴ / ~2 €)

  // Категории нанимаемого персонала (выходят на склад/в PRO Service и получают ежедневную зарплату!)
  CS.HIREABLE_ROLES = [
    {
      id: 'PICKER',
      name: 'Кладовщик',
      plural: 'Кладовщики',
      icon: '📦',
      department: 'WAREHOUSE',
      hirePrice: 9000,
      dailySalary: 1200,
      shirt: '#0284c7',
      vest: '#38bdf8',
      pants: '#1e293b',
      desc: 'Разносит принятую и чистую технику со стеллажей приёмки/возврата на основные полки, ставит батареи на зарядку.',
    },
    {
      id: 'TECH_CHECK',
      name: 'Проверяющий техник',
      plural: 'Проверяющие',
      icon: '🛠️',
      department: 'WAREHOUSE',
      hirePrice: 12600,
      dailySalary: 1600,
      shirt: '#059669',
      vest: '#34d399',
      pants: '#1e293b',
      desc: 'Проверяет технику на Преп-столах, вскрывает скрытые дефекты возвратов и сушит промокшие кейсы.',
    },
    {
      id: 'DISPATCHER',
      name: 'Сборщик / Выдающий',
      plural: 'Сборщики',
      icon: '🛒',
      department: 'WAREHOUSE',
      hirePrice: 11250,
      dailySalary: 1500,
      shirt: '#d97706',
      vest: '#facc15',
      pants: '#0f172a',
      desc: 'Собирает заказы (в т.ч. на тележках Magliner до 15 поз.) и выдаёт клиентам на рампе, в тест-румах и Павильоне.',
    },
    {
      id: 'OPTICIAN',
      name: 'Оптик',
      plural: 'Оптики',
      icon: '🔭',
      department: 'WAREHOUSE',
      hirePrice: 14400,
      dailySalary: 1900,
      shirt: '#6d28d9',
      vest: '#e2e8f0',
      pants: '#1e293b',
      desc: 'Работает в Кабинете Оптики #1/#2 вместе с Александром и Козловым — чистит, проверяет и юстирует линзы.',
    },
    {
      id: 'PRO_ELECTRONICS',
      name: 'PRO Service: Электронщик',
      plural: 'PRO Электроника',
      icon: '⚡',
      department: 'PRO_SERVICE',
      specialty: 'ELECTRONICS',
      hirePrice: 15750,
      dailySalary: 2100,
      shirt: '#1d4ed8',
      vest: '#f97316',
      pants: '#18181b',
      desc: 'Инженер PRO Service (квота до 50 чел.): забирает технику с выгоревшими SDI/LEMO, ремонтирует и возвращает на склад.',
    },
    {
      id: 'PRO_MECHANICS',
      name: 'PRO Service: Механик',
      plural: 'PRO Механика',
      icon: '🔧',
      department: 'PRO_SERVICE',
      specialty: 'MECHANICS',
      hirePrice: 15750,
      dailySalary: 2100,
      shirt: '#b45309',
      vest: '#fb923c',
      pants: '#18181b',
      desc: 'Мастер PRO Service (квота до 50 чел.): устраняет люфты байонетов PL/E, клин голов и поломки механики.',
    },
  ];

  // ==================== РЕЖИМ «С НУЛЯ (ПУСТОЙ СКЛАД)»: ОТДЕЛЫ, ЗОНЫ И НАЙМ ГЕРОЕВ ====================
  CS.SCRATCH_RACK_COST = 8000;
  CS.SCRATCH_START_MONEY = 280000;

  CS.SCRATCH_DEPARTMENTS = [
    {
      id: 'dept_prep',
      icon: '🔧',
      name: 'Преп-зона и Зарядки (V/B-Mount)',
      shortName: 'Преп и Зарядки',
      price: 18000,
      stationTypes: ['PREP', 'CHARGER'],
      desc: 'Открывает 4 преп-стола для проверки и калибровки техники + 5 зарядных постов для аккумуляторов V/B-Mount.',
      labelPos: { tx: 35, ty: 10 },
    },
    {
      id: 'dept_wash',
      icon: '🚿',
      name: 'Мойка и сушка кейсов (#1–#2)',
      shortName: 'Мойка кейсов',
      price: 24000,
      stationTypes: ['WASH'],
      desc: 'Два поста мойки и сушки промокших и пыльных кейсов после съёмок в дождь и на локациях.',
      labelPos: { tx: 39, ty: 13 },
    },
    {
      id: 'dept_optics',
      icon: '🔬',
      name: 'Кабинет Оптики (#1–#2 + Приёмка)',
      shortName: 'Кабинет Оптики',
      price: 45000,
      stationTypes: ['OPTICS', 'OPTICS_DROP'],
      desc: 'Открывает оптический цех для чистки линз и юстировки FFD + начинает приходить мастер Козлов!',
      labelPos: { tx: 6, ty: 9 },
    },
    {
      id: 'dept_pro_service',
      icon: '⚡',
      name: 'PRO Service (Электроника и Механика)',
      shortName: 'PRO Service',
      price: 65000,
      stationTypes: ['ELECTRONICS', 'MECHANICS'],
      desc: 'Собственный сервис-центр: выходят Андрей PRO (SDI/LEMO), Миша PRO (байонеты) и руководитель Чабанный.',
      labelPos: { tx: 55, ty: 4 },
    },
    {
      id: 'dept_dolly',
      icon: '🛤️',
      name: 'Стенды Долли и Кранов (Склад №3)',
      shortName: 'Зона Долли',
      price: 55000,
      stationTypes: ['DOLLY_BAY'],
      desc: 'Тяжёлые стенды для тележек Panther/Fisher/Magnum, рельсов и кранов — открывает заказы дольщика Фориса.',
      labelPos: { tx: 8, ty: 14 },
    },
    {
      id: 'dept_sales',
      icon: '💼',
      name: 'Отдел продаж б/у техники',
      shortName: 'Отдел продаж',
      price: 38000,
      stationTypes: ['SALES_DESK', 'SALES_RACK'],
      desc: 'Стол продаж и витрина на 30 кейсов: начинают приходить покупатели-перекупы и VIP-SMS от Кузьменко.',
      labelPos: { tx: 34, ty: 6 },
    },
    {
      id: 'dept_wc_coffee',
      icon: '☕',
      name: 'Зона отдыха (Туалет, Курилка, Кофейный автомат)',
      shortName: 'Зона отдыха',
      price: 16000,
      stationTypes: ['TOILET', 'URINAL', 'SMOKE_ZONE', 'COFFEE_VENDING'],
      desc: 'Обустроенный санузел, курилка и кофейный автомат MOVIE SOLUTIONS — дают команде баффы бодрости и скорости.',
      labelPos: { tx: 67, ty: 4 },
    },
    {
      id: 'dept_test_rooms',
      icon: '🎥',
      name: 'Тестовые комнаты №1–№3 (для 1AC)',
      shortName: 'Тест-комнаты',
      price: 65000,
      stationTypes: ['TEST_ROOM'],
      desc: 'Три отдельные тестовые комнаты для ассистентов 1AC: открывают дорогие заказы «Тест + Выезд» и бонусы общения.',
      labelPos: { tx: 12, ty: 20 },
    },
    {
      id: 'dept_pavilion',
      icon: '🎬',
      name: 'Большой Кинопавильон + режим 1AC (Клип)',
      shortName: 'Кинопавильон',
      price: 120000,
      stationTypes: ['PAVILION_SET'],
      desc: 'Кинопавильон с циклорамой: пассивный доход, визиты звёзд кино, заказы в Павильон и доп. режим «🎬 1AC (Клип)»!',
      labelPos: { tx: 14, ty: 28 },
    },
    {
      id: 'dept_generator',
      icon: '⛽',
      name: 'Киногенератор MOVIE SOLUTIONS во дворе',
      shortName: 'Киногенератор',
      price: 35000,
      stationTypes: ['GENERATOR'],
      desc: 'Мощный дизельный киногенератор во дворе — спасает склад, зарядки и преп-зону при блэкаутах.',
      labelPos: { tx: 64, ty: 20 },
    },
  ];

  CS.CREW_HIRE_COSTS = {
    anton: 14000,
    kolobok: 15000,
    misha: 16000,
    lesha: 16000,
    alexander: 24000,
    max: 18000,
    dima: 15000,
    zhenya: 15000,
    krasnozhon: 22000,
  };

  // ==================== КЕЙТЕРИНГ ВОЗЛЕ ПАВИЛЬОНА ====================
  CS.CATERING_MENU = [
    {
      id: 'espresso_croissant',
      icon: '🥐',
      name: 'Еспресо + Круасан',
      price: 120,
      buffSec: 45,
      teamWide: false,
      repGain: 0,
      desc: '+30% скорости герою на 45с',
    },
    {
      id: 'set_shawarma',
      icon: '🌯',
      name: 'Знімальна Шаурма',
      price: 220,
      buffSec: 70,
      teamWide: false,
      repGain: 0,
      desc: '+35% скорости и работы герою на 70с',
    },
    {
      id: 'borsch_pampushky',
      icon: '🍲',
      name: 'Борщ з пампушками',
      price: 380,
      buffSec: 55,
      teamWide: true,
      repGain: 0.05,
      desc: 'Вся команда +30% бодрости на 55с!',
    },
    {
      id: 'warehouse_pizza',
      icon: '🍕',
      name: 'Піца на весь склад',
      price: 650,
      buffSec: 80,
      teamWide: true,
      repGain: 0.15,
      desc: 'Вся команда +35% бодрости + 0.15★ репутации!',
    },
  ];

  CS.CATERING_CHAT_REWARDS = [
    {
      min: 450, max: 750,
      hero: 'Олю, підказав знімальній групі про твій борщик!',
      vendor: 'Дякую, зайчику! Ось тобі чайові з каси за клієнтів! 💸',
    },
    {
      min: 550, max: 900,
      hero: 'Давай допоможу занести ящик з круасанами в павільйон!',
      vendor: 'Ой, золоті руки! Тримай подяку від кейтерингу! 🥐💵',
    },
    {
      min: 600, max: 1100,
      hero: 'Кажуть, завтра в павільйоні знімають великий кліп — готуй подвійну порцію!',
      vendor: 'Оце інсайд!! Тримай премію за наводку, MOVIE SOLUTIONS топ! 🎬💰',
    },
    {
      min: 500, max: 850,
      hero: 'Олю, в тебе найкраща кава у всьому кінокомплексі!',
      vendor: 'Ах ти компліментщик! Ось решта з VIP-кейтерингу — бери на каву хлопцям! ☕💸',
    },
    {
      min: 700, max: 1200,
      hero: 'Режисер просив передати — талони на кейтеринг можна обміняти?',
      vendor: 'Звісно! Тримай готівкою прямо зараз — заходь ще потеревенити! 😊💵',
    },
  ];

  CS.DAILY_RENT = 2400;
  CS.DAILY_ELECTRICITY = 600;
})(window.CinemaSim);
