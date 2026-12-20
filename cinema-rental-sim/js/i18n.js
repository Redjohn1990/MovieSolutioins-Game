// ============================================================
// I18N ENGINE — MOVIE SOLUTIONS RENTAL (UKRAINIAN 'uk' & ENGLISH 'en')
// Live DOM + MutationObserver + Canvas 2D text localization with O(1) cache
// ============================================================
window.CinemaSim = window.CinemaSim || {};

(function (CS) {
  'use strict';

  var SETTINGS_KEY = 'patriot_rental_settings_v1';
  var SUPPORTED = ['uk', 'en'];
  var currentLang = 'uk';

  // Read initial language from persisted settings synchronously before first render
  try {
    var raw = typeof localStorage !== 'undefined' && localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && (parsed.language === 'en' || parsed.language === 'uk')) {
        currentLang = parsed.language;
      }
    }
  } catch (e) {}

  var cache = { uk: Object.create(null), en: Object.create(null) };
  var cacheSize = { uk: 0, en: 0 };
  var MAX_CACHE = 6000;

  // ==================== TIER 1: EXACT PHRASE DICTIONARY ====================
  // Keys are source strings (Russian or mixed RU/UA). Values are [Ukrainian, English].
  var EXACT = {
    // Document & Brand
    'MOVIE SOLUTIONS RENTAL — Симулятор складу кінотехніки': [
      'MOVIE SOLUTIONS RENTAL — Симулятор складу кінотехніки',
      'MOVIE SOLUTIONS RENTAL — Cinema Gear Rental Warehouse Simulator',
    ],
    'Симулятор склада кинотехники': [
      'Симулятор складу кінотехніки',
      'Cinema Equipment Warehouse Simulator',
    ],
    'Київ · Cinema Rental Sim': [
      'Київ · Симулятор кіноренталу',
      'Kyiv · Cinema Rental Sim',
    ],
    'Київ · Cinema Hub': [
      'Київ · Кінохаб',
      'Kyiv · Cinema Hub',
    ],
    'Cinema Hub': ['Кінохаб', 'Cinema Hub'],
    'Cinema Rental Hub': ['Кінорентал-хаб', 'Cinema Rental Hub'],

    // Main Menu & Pause Menu
    'Игра на паузе': ['Гра на паузі', 'Game Paused'],
    'Продолжить игру': ['Продовжити гру', 'Resume Game'],
    'Продолжить': ['Продовжити', 'Continue'],
    'Новая игра': ['Нова гра', 'New Game'],
    'Сохранить игру': ['Зберегти гру', 'Save Game'],
    'Загрузить игру': ['Завантажити гру', 'Load Game'],
    'Настройки': ['Налаштування', 'Settings'],
    'Кооператив': ['Кооператив', 'Co-op'],
    'Выйти в главное меню': ['Вийти в головне меню', 'Exit to Main Menu'],
    'Нет сохранений · Импорт JSON': ['Немає збережень · Імпорт JSON', 'No saves · Import JSON'],
    '↑↓ Выбор · Enter Открыть · Esc Назад': [
      '↑↓ Вибір · Enter Відкрити · Esc Назад',
      '↑↓ Select · Enter Open · Esc Back',
    ],
    'Добро пожаловать в MOVIE SOLUTIONS RENTAL': [
      'Ласкаво просимо до MOVIE SOLUTIONS RENTAL',
      'Welcome to MOVIE SOLUTIONS RENTAL',
    ],
    'Полный склад MOVIE SOLUTIONS RENTAL': [
      'Повний склад MOVIE SOLUTIONS RENTAL',
      'Full MOVIE SOLUTIONS RENTAL Warehouse',
    ],
    'Полный склад MOVIE SOLUTIONS': [
      'Повний склад MOVIE SOLUTIONS',
      'Full MOVIE SOLUTIONS Warehouse',
    ],
    'Режим «С нуля · Стартап»': [
      'Режим «З нуля · Стартап»',
      'Scratch Mode · Startup',
    ],
    'С нуля (Стартап)': ['З нуля (Стартап)', 'From Scratch (Startup)'],
    'Быстрое сохранение': ['Швидке збереження', 'Quick Save'],
    'Сменить слот': ['Змінити слот', 'Change Slot'],
    'Стандартный режим · MOVIE SOLUTIONS RENTAL': [
      'Стандартний режим · MOVIE SOLUTIONS RENTAL',
      'Standard Mode · MOVIE SOLUTIONS RENTAL',
    ],
    'Полный склад': ['Повний склад', 'Full Warehouse'],
    '220+ ед. техники · 10 героев · Все цеха': [
      '220+ од. техніки · 10 героїв · Усі цехи',
      '220+ gear items · 10 heroes · All depts',
    ],
    'Режим развития · Стартап': ['Режим розвитку · Стартап', 'Career Growth · Startup'],
    'С нуля': ['З нуля', 'From Scratch'],
    'Старт с 1 камерой · Покупка цехов и найм команды': [
      'Старт із 1 камерою · Купівля цехів і найм команди',
      'Start with 1 camera · Buy depts & hire crew',
    ],
    'Начать игру': ['Почати гру', 'Start Game'],
    '← Назад': ['← Назад', '← Back'],
    'Выбрать слот сохранения': ['Вибрати слот збереження', 'Select Save Slot'],
    'Загрузить': ['Завантажити', 'Load'],
    'Сохранить': ['Зберегти', 'Save'],
    'Перезаписать': ['Перезаписати', 'Overwrite'],
    'Удалить': ['Видалити', 'Delete'],
    'Пустой слот': ['Порожній слот', 'Empty Slot'],
    'Автосохранение': ['Автозбереження', 'Autosave'],
    'Экспорт JSON': ['Експорт JSON', 'Export JSON'],
    'Импорт JSON': ['Імпорт JSON', 'Import JSON'],
    'Экспорт сохранения': ['Експорт збереження', 'Export Save'],
    'Импорт сохранения': ['Імпорт збереження', 'Import Save'],
    'Импортировать': ['Імпортувати', 'Import'],
    'Отмена': ['Скасувати', 'Cancel'],
    'Готово': ['Готово', 'Done'],
    'Выйти в главное меню?': ['Вийти в головне меню?', 'Exit to Main Menu?'],
    'Текущий прогресс будет автоматически сохранён перед выходом на титульный экран.': [
      'Поточний прогрес буде автоматично збережено перед виходом на титульний екран.',
      'Your current progress will be automatically saved before returning to the title screen.',
    ],
    'Сохранить и выйти': ['Зберегти й вийти', 'Save & Exit'],

    // Settings & Audio Mixer
    'Изменения применяются сразу и сохраняются между запусками': [
      'Зміни застосовуються одразу та зберігаються між запусками',
      'Changes apply immediately and are saved automatically',
    ],
    'Язык интерфейса / Language': ['Мова інтерфейсу / Language', 'Language / Мова'],
    'Мова інтерфейсу': ['Мова інтерфейсу', 'Interface Language'],
    'Українська або English — переклад усіх меню, чату та складу': [
      'Українська або English — переклад усіх меню, чату та складу',
      'Ukrainian or English — translates all menus, HUD, chat, and warehouse',
    ],
    'Звук и эффекты': ['Звук та ефекти', 'Sound & Effects'],
    'Главный переключатель всего звукового движка': [
      'Головний перемикач усього звукового рушія',
      'Master toggle for the entire audio engine',
    ],
    'Вкл': ['Увімк', 'On'],
    'Выкл': ['Вимк', 'Off'],
    '🔊 Общая громкость': ['🔊 Загальна гучність', '🔊 Master Volume'],
    'Мастер-уровень всех каналов': ['Майстер-рівень усіх каналів', 'Master level for all channels'],
    '🔧 Действия персонажей': ['🔧 Дії персонажів', '🔧 Character Actions'],
    'Кейсы, ремонт, мойка, зарядка, гаджеты, самокат': [
      'Кейси, ремонт, мийка, зарядка, гаджети, самокат',
      'Cases, repair, wash, charging, gadgets, scooter',
    ],
    '💵 Интерфейс и касса': ['💵 Інтерфейс і каса', '💵 UI & Cash Register'],
    'Кнопки, заказы, SMS, переключение героев': [
      'Кнопки, замовлення, SMS, перемикання героїв',
      'Buttons, orders, SMS, hero switching',
    ],
    '🚨 Тревоги, ПВО и баллистика': ['🚨 Тривоги, ППО та балістика', '🚨 Alerts, Air Defense & Ballistics'],
    'Сирена, Шахеды, взрывы баллистики, генератор': [
      'Сирена, Шахеди, вибухи балістики, генератор',
      'Air raid siren, Shaheds, ballistic blasts, generator',
    ],
    '🔧 Тест действий': ['🔧 Тест дій', '🔧 Test Actions'],
    '💬 Тест голоса': ['💬 Тест голосу', '💬 Test Voices'],
    '💵 Тест UI': ['💵 Тест UI', '💵 Test UI'],
    '🚨 Тест тревоги': ['🚨 Тест тривоги', '🚨 Test Alert'],
    'Шаги и ролики тележки': ['Кроки та ролики візка', 'Footsteps & Cart Wheels'],
    'Звук шагов по бетону/дереву/асфальту и самоката Миши': [
      'Звук кроків по бетону/дереву/асфальту та самоката Міші',
      'Footsteps on concrete/wood/asphalt and Misha’s scooter',
    ],
    'Голоса и реплики команды': ['Голоси та репліки команди', 'Crew Voices & Banter'],
    'Озвучка диалогов, фраз Кузьменко и крика Вити в мегафон': [
      'Озвучка діалогів, фраз Кузьменка та крику Віті в мегафон',
      'Dialogue blips, Kuzmenko lines, and Vitya’s megaphone',
    ],
    'Основная валюта': ['Основна валюта', 'Primary Currency'],
    'Отображение баланса и цен в интерфейсе (курс 1 € = 45 ₴)': [
      'Відображення балансу й цін в інтерфейсі (курс 1 € = 45 ₴)',
      'Balance and price display currency (rate 1 € = 45 ₴)',
    ],
    '₴ Гривна': ['₴ Гривня', '₴ UAH'],
    '€ Евро': ['€ Євро', '€ EUR'],
    'Ночные смены Лёши': ['Нічні зміни Льоші', 'Lesha’s Night Shifts'],
    'Ночной разбор возвратов и подзарядка с 18:00 до 08:00': [
      'Нічний відпочинок у роздягальні та автозарядка батарей з 18:00 до 08:00',
      'Automatic locker room movie night & battery recharge from 18:00 to 08:00',
    ],
    'Итоги дня': ['Підсумки дня', 'Day Summary'],
    'Отчёт смены после окончания дня — выберите «Без итогов» для непрерывной игры': [
      'Звіт зміни після завершення дня — оберіть «Без підсумків» для безперервної гри',
      'End-of-day shift report — pick "Skip Summary" for nonstop play',
    ],
    'Показывать': ['Показувати', 'Show'],
    'Без итогов': ['Без підсумків', 'Skip Summary'],
    'Сенсорное управление': ['Сенсорне керування', 'Touch Controls'],
    'Экранная крестовина и кнопки действий для телефона или планшета': [
      'Екранна хрестовина та кнопки дій для телефона або планшета',
      'On-screen D-pad and action buttons for phone or tablet',
    ],
    'Масштаб камеры': ['Масштаб камери', 'Camera Zoom'],
    'Приближение обзора склада во время игры': [
      'Наближення огляду складу під час гри',
      'Warehouse camera zoom level during gameplay',
    ],
    'Управление на клавиатуре': ['Керування з клавіатури', 'Keyboard Controls'],
    'Движение': ['Рух', 'Movement'],
    'WASD / Стрелки': ['WASD / Стрілки', 'WASD / Arrows'],
    'Взаимодействие / Гаджет': ['Взаємодія / Гаджет', 'Interact / Gadget'],
    'E / Пробел': ['E / Пробіл', 'E / Space'],
    'Ноутбук (Заказы, Персонал)': ['Ноутбук (Замовлення, Персонал)', 'Laptop (Orders, Staff)'],
    'Меню паузы / Назад': ['Меню паузи / Назад', 'Pause Menu / Back'],
    'Снять кейс с тележки': ['Зняти кейс із візка', 'Take Case from Cart'],
    'Смена героя (10 чел.)': ['Зміна героя (10 осіб)', 'Switch Hero (10 crew)'],
    'Авто-режим героя': ['Авто-режим героя', 'Hero Auto-AI Mode'],
    'Интерактивная карта': ['Інтерактивна карта', 'Interactive Map'],

    // HUD & Toolbar
    '▾ Заказы': ['▾ Замовлення', '▾ Orders'],
    '▸ Заказы': ['▸ Замовлення', '▸ Orders'],
    '▾ Панель / Герои': ['▾ Панель / Герої', '▾ Bar / Crew'],
    '▸ Панель / Герои': ['▸ Панель / Герої', '▸ Bar / Crew'],
    '💻 Заказы': ['💻 Замовлення', '💻 Orders'],
    '🤖 Авто': ['🤖 Авто', '🤖 Auto'],
    '🏗️ Склад': ['🏗️ Склад', '🏗️ Layout'],
    '📢 Крик': ['📢 Крик', '📢 Yell'],
    '🏆 СЕО': ['🏆 СЕО', '🏆 CEO'],
    '🧪 Кооп': ['🧪 Кооп', '🧪 Co-op'],
    '🌙 Ночи': ['🌙 Ночі', '🌙 Nights'],
    '📊 Итоги': ['📊 Підсумки', '📊 Summary'],
    '🏦 В казну': ['🏦 У казну', '🏦 To Treasury'],
    '⏭ До утра (Лёша смотрит кино 🍺)': [
      '⏭ До ранку (Льоша дивиться кіно 🍺)',
      '⏭ Skip to Morning (Lesha watches movies 🍺)',
    ],
    'Уведомления': ['Сповіщення', 'Notifications'],
    'Руки свободны': ['Руки вільні', 'Hands Free'],
    'WASD — идти • E — действие • R — Авто • 1–0 — герои': [
      'WASD — йти • E — дія • R — Авто • 1–0 — герої',
      'WASD — move • E — act • R — Auto • 1–0 — crew',
    ],
    'Тапайте по объектам или используйте WASD': [
      'Тапайте по об’єктах або використовуйте WASD',
      'Tap objects to interact or move with WASD',
    ],
    '🌙 Ночь — Лёша в раздевалке смотрит кино под пиво 🍺 (жми ⏭ До утра или смотри)': [
      '🌙 Ніч — Льоша в роздягальні дивиться кіно під пиво 🍺 (тисни ⏭ До ранку або дивись)',
      '🌙 Night — Lesha is in the locker room watching movies with beer 🍺 (skip or watch)',
    ],
    'Закрыть': ['Закрити', 'Close'],
    '✕ Закрыть': ['✕ Закрити', '✕ Close'],

    // Tablet OS (MOVIE SOLUTIONS OS)
    'Заказы': ['Замовлення', 'Orders'],
    'Магазин': ['Магазин', 'Shop'],
    'Склад': ['Склад', 'Warehouse'],
    'Персонал': ['Персонал', 'Staff'],
    'Автопарк': ['Автопарк', 'Fleet'],
    'Финансы': ['Фінанси', 'Finance'],
    'Справка': ['Довідка', 'Guide'],
    'Справка MOVIE SOLUTIONS RENTAL': ['Довідка MOVIE SOLUTIONS RENTAL', 'MOVIE SOLUTIONS RENTAL Guide'],
    'Инвентарь MOVIE SOLUTIONS RENTAL': ['Інвентар MOVIE SOLUTIONS RENTAL', 'MOVIE SOLUTIONS RENTAL Inventory'],
    'Камервагены MOVIE SOLUTIONS Starwagen (Парковка за складом)': [
      'Камервагени MOVIE SOLUTIONS Starwagen (Парковка за складом)',
      'MOVIE SOLUTIONS Starwagen Fleet (Rear Parking Lot)',
    ],
    '🗺️ Карта комплекса MOVIE SOLUTIONS RENTAL (тапните — пойти туда!)': [
      '🗺️ Карта комплексу MOVIE SOLUTIONS RENTAL (тапніть — піти туди!)',
      '🗺️ MOVIE SOLUTIONS RENTAL Facility Map (tap to walk there!)',
    ],
    '🌐 Кооператив MOVIE SOLUTIONS — Wi-Fi / Bluetooth / Интернет': [
      '🌐 Кооператив MOVIE SOLUTIONS — Wi-Fi / Bluetooth / Інтернет',
      '🌐 MOVIE SOLUTIONS Co-op — Wi-Fi / Bluetooth / Internet',
    ],
    '🏆 ОФИС СЕО — Собственный киносклад (от 40 000 €)': [
      '🏆 ОФІС СЕО — Власний кіносклад (від 40 000 €)',
      '🏆 CEO OFFICE — Own Cinema Warehouse (from 40,000 €)',
    ],
    'Вы': ['Ви', 'You'],
    'Команда': ['Команда', 'Crew'],
    'Склады/Стеллажи': ['Склади/Стелажі', 'Racks & Storage'],
    'PRO Service / Заказы': ['PRO Service / Замовлення', 'PRO Service / Orders'],
    'Тревога / Дефект / Блэкаут': ['Тривога / Дефект / Блекаут', 'Alert / Defect / Blackout'],

    // Catering & New Features
    '🍽️ Кейтеринг у Павильона — Продавщица Оля': [
      '🍽️ Кейтеринг біля Павільйону — Продавчиня Оля',
      '🍽️ Pavilion Catering — Vendor Olya',
    ],
    '💬 Пообщаться с продавщицей Олей (+450…1 200 ₴!)': [
      '💬 Поспілкуватися з продавчинею Олею (+450…1 200 ₴!)',
      '💬 Chat with Vendor Olya (+450…1,200 ₴!)',
    ],
    'Эспрессо + Круассан': ['Еспресо + Круасан', 'Espresso + Croissant'],
    'Шаурма со съёмочной': ['Шаурма зі знімального майданчика', 'Film Set Shawarma'],
    'Борщ со сметаной': ['Борщ зі сметаною', 'Borsch with Sour Cream'],
    'Пицца на всю смену': ['Піца на всю зміну', 'Crew Shift Pizza'],
    'Бодрость +30% скорости на 60с': ['Бадьорість +30% швидкості на 60с', '+30% speed boost for 60s'],
    'Сытный перекус: +35% скорости на 90с': ['Ситний перекус: +35% швидкості на 90с', 'Hearty meal: +35% speed for 90s'],
    'Домашний обед: +40% скорости на 120с и +0.05★': [
      'Домашній обід: +40% швидкості на 120с та +0.05★',
      'Hot lunch: +40% speed for 120s & +0.05★',
    ],
    'Вся команда получает +35% скорости на 120с и +0.12★!': [
      'Уся команда отримує +35% швидкості на 120с та +0.12★!',
      'Entire crew gets +35% speed for 120s & +0.12★!',
    ],

    // Iconic Character Phrases
    'При Руслані такої хуйні не було': [
      'При Руслані такої хуйні не було',
      'Back under Ruslan, none of this bullshit happened!',
    ],
    'Шо ти Дед? 🛴': ['Шо ти, Дєд? 🛴', 'What’s up, Grandpa? 🛴'],
    'Шо ти Дед?': ['Шо ти, Дєд?', 'What’s up, Grandpa?'],
    'Сергію, я не розумію!': ['Сергію, я не розумію!', 'Serhiy, I don’t understand!'],
    'Ти шо дикий?': ['Ти шо дикий?', 'Are you wild or what?!'],
    'Де відправка?': ['Де відправка?', 'Where is the dispatch?!'],
    'Сергію, я не розумію! Ти шо дикий? Де відправка?': [
      'Сергію, я не розумію! Ти шо дикий? Де відправка?',
      'Serhiy, I don’t understand! Are you wild? Where is the dispatch?!',
    ],
    'ОТКЛЮЧАЙТЕ КОНДИЦИОНЕРЫ! МЫ НА ГЕНЕРАТОРЕ!': [
      'ВИМИКАЙТЕ КОНДИЦІОНЕРИ! МИ НА ГЕНЕРАТОРІ!',
      'TURN OFF THE AC UNITS! WE ARE ON GENERATOR POWER!',
    ],
    'СВЕТ ДАЛИ! Можно включать кондиционеры, переходим на сеть!': [
      'СВІТЛО ДАЛИ! Можна вмикати кондиціонери, переходимо на мережу!',
      'POWER IS BACK! AC units can go back on, switching to grid!',
    ],
    'Фух, розлігся на ліжку! Фільм включив, пивко відкрив — кайф! 🍺🎬': [
      'Фух, розлігся на ліжку! Фільм увімкнув, пивко відкрив — кайф! 🍺🎬',
      'Phew, stretched out on the bed! Movie on, cold beer open — bliss! 🍺🎬',
    ],
    '18:00 — зміна скінчилась! Піду в роздягальню дивитись фільми під пивко 🍺🎬': [
      '18:00 — зміна закінчилась! Піду в роздягальню дивитись фільми під пивко 🍺🎬',
      '18:00 — shift’s over! Heading to the locker room for movies and beer 🍺🎬',
    ],

    // Map Zones & Canvas Labels
    'СКЛАД №1 · КАМЕРЫ': ['СКЛАД №1 · КАМЕРИ', 'WAREHOUSE #1 · CAMERAS'],
    'ОПТИКА PRO': ['ОПТИКА PRO', 'OPTICS LAB PRO'],
    'СКЛАД №2 · ПЕРИФЕРИЯ': ['СКЛАД №2 · ПЕРИФЕРІЯ', 'WAREHOUSE #2 · ACCESSORIES'],
    'СКЛАД №3 · ДОЛЛИ И ГРИП': ['СКЛАД №3 · ДОЛЛІ ТА ГРІП', 'WAREHOUSE #3 · DOLLY & GRIP'],
    'ПРЕП-ЗОНА · КОНВЕЙЕР': ['ПРЕП-ЗОНА · КОНВЕЄР', 'PREP ZONE · CONVEYOR'],
    'ОФИС · CCTV · ЗАРЯДКА': ['ОФІС · CCTV · ЗАРЯДКА', 'OFFICE · CCTV · BATTERY WALL'],
    'РАЗДЕВАЛКА КЛАДОВЩИКОВ': ['РОЗДЯГАЛЬНЯ КОМІРНИКІВ', 'STAFF LOCKER ROOM'],
    'САНУЗЕЛ': ['САНВУЗОЛ', 'RESTROOM'],
    'PRO SERVICE · РЕМОНТ': ['PRO SERVICE · РЕМОНТ', 'PRO SERVICE · REPAIR'],
    'ТЕСТ-КОМНАТЫ №1–3': ['ТЕСТ-КІМНАТИ №1–3', 'TEST ROOMS #1–3'],
    'БОЛЬШОЙ ПАВИЛЬОН': ['ВЕЛИКИЙ ПАВІЛЬЙОН', 'MAIN SOUNDSTAGE'],
    'КЕЙТЕРИНГ · ОЛЯ': ['КЕЙТЕРИНГ · ОЛЯ', 'CATERING · OLYA'],
    'РАМПА ПОГРУЗКИ (B1–B6)': ['РАМПА ЗАВАНТАЖЕННЯ (B1–B6)', 'LOADING DOCK (B1–B6)'],
    'ПАРКОВКА STARWAGEN (P1–P8)': ['ПАРКОВКА STARWAGEN (P1–P8)', 'STARWAGEN PARKING (P1–P8)'],
    '◄  К РАМПЕ ПОГРУЗКИ   •   ВЫЕЗД MOVIE SOLUTIONS RENTAL  ►': [
      '◄  ДО РАМПИ ЗАВАНТАЖЕННЯ   •   ВИЇЗД MOVIE SOLUTIONS RENTAL  ►',
      '◄  TO LOADING DOCK   •   MOVIE SOLUTIONS RENTAL EXIT  ►',
    ],
    'ГЕНЕРАТОР MS': ['ГЕНЕРАТОР MS', 'MS GENERATOR'],
    '⚡ ЗАПУСТИ ГЕНЕРАТОР!': ['⚡ ЗАПУСТИ ГЕНЕРАТОР!', '⚡ START GENERATOR!'],
    'КРОВАТЬ+ТВ': ['ЛІЖКО+ТВ', 'BED + TV'],
    'ШКАФЧИКИ': ['ШАФКИ', 'LOCKERS'],
    'КЕЙТЕРИНГ': ['КЕЙТЕРИНГ', 'CATERING'],
    'ЩИТОК': ['ЩИТОК', 'BREAKER'],
    'КУРИЛКА': ['КУРИЛКА', 'SMOKE AREA'],
    'ТУАЛЕТ': ['ТУАЛЕТ', 'RESTROOM'],
    'МОЙКА': ['МИЙКА', 'WASH BAY'],
    'ЗАРЯДКА': ['ЗАРЯДКА', 'CHARGER'],
    'ВЫДАЧА': ['ВИДАЧА', 'DISPATCH'],
    'ПРИЁМКА': ['ПРИЙМАННЯ', 'INTAKE'],
    'ОФИС ВИТИ': ['ОФІС ВІТІ', 'VITYA OFFICE'],
    'КАМЕРЫ': ['КАМЕРИ', 'CAMERAS'],
    'ОПТИКА': ['ОПТИКА', 'OPTICS'],
    'РАДИОФОКУС': ['РАДІОФОКУС', 'WIRELESS FIZ'],
    'БАТАРЕИ': ['БАТАРЕЇ', 'BATTERIES'],
    'ГОЛОВЫ/ШТ': ['ГОЛОВИ/ШТ', 'HEADS/TRIPODS'],
    'ДОЛЛИ/РЕЛЬС': ['ДОЛЛІ/РЕЙКИ', 'DOLLY/TRACK'],
    'ХЕНДХЕЛД': ['ХЕНДХЕЛД', 'HANDHELD'],
    'ИЗИРИГ': ['ІЗІРІГ', 'EASYRIG'],
    'МЭТБ/ФИЛЬТР': ['МЕТБ/ФІЛЬТР', 'MATTEBOX/FLT'],
    'TERADEK/МОН': ['TERADEK/МОН', 'TERADEK/MON'],

    // Crew Roles & Upgrade Tiers
    'Завсклада / CCTV': ['Завскладу / CCTV', 'Warehouse Lead / CCTV'],
    'Выдающий': ['Видавець', 'Dispatcher'],
    'Проверяющий': ['Перевіряльник', 'Prep Tech'],
    'Диагност 🛴': ['Діагност 🛴', 'Diagnostics 🛴'],
    'Сервис/Калибр.': ['Сервіс/Калібр.', 'Service / Calib.'],
    'Оптик PRO': ['Оптик PRO', 'PRO Optician'],
    'Долли/Склад 3': ['Доллі/Склад 3', 'Dolly / Grip'],
    'Кладовщик #1': ['Комірник #1', 'Stock Keeper #1'],
    'Кладовщик #2': ['Комірник #2', 'Stock Keeper #2'],
    'Продажи': ['Продажі', 'Sales Lead'],
    'Электрик': ['Електрик', 'Electrician'],
    'Кейтеринг': ['Кейтеринг', 'Catering'],
    'Базовый': ['Базовий', 'Standard'],
    'ПРОФИ': ['ПРОФІ', 'PRO'],
    'МАСТЕР': ['МАЙСТЕР', 'MASTER'],
    'ЛЕГЕНДА MOVIE SOLUTIONS': ['ЛЕГЕНДА MOVIE SOLUTIONS', 'MOVIE SOLUTIONS LEGEND'],
    'Штатная форма MOVIE SOLUTIONS': ['Штатна форма MOVIE SOLUTIONS', 'Standard MOVIE SOLUTIONS Uniform'],
    'Тактический пояс + нашивка ★': ['Тактичний пояс + нашивка ★', 'Tactical Belt + Patch ★'],
    'LED-визор + PRO-жилет ★★': ['LED-візор + PRO-жилет ★★', 'LED Visor + PRO Vest ★★'],
    'Золотая форма MOVIE SOLUTIONS + аура ★★★': [
      'Золота форма MOVIE SOLUTIONS + аура ★★★',
      'Gold MOVIE SOLUTIONS Suit + Aura ★★★',
    ],

    // Names (for English mode)
    'Витя': ['Вітя', 'Vitya'],
    'Антон': ['Антон', 'Anton'],
    'Колобок': ['Колобок', 'Kolobok'],
    'Миша (Самокат)': ['Міша (Самокат)', 'Misha (Scooter)'],
    'Миша': ['Міша', 'Misha'],
    'Лёша': ['Льоша', 'Lesha'],
    'Александр': ['Олександр', 'Alexander'],
    'Макс': ['Макс', 'Max'],
    'Дима': ['Діма', 'Dima'],
    'Женя': ['Женя', 'Zhenya'],
    'Красножон': ['Красножон', 'Krasnozhon'],
    'Кузьменко': ['Кузьменко', 'Kuzmenko'],
    'Оля (Кейтеринг)': ['Оля (Кейтеринг)', 'Olya (Catering)'],
    'Толик (Электрик)': ['Толік (Електрик)', 'Tolik (Electrician)'],
    'Миша (Перевозчик)': ['Міша (Перевізник)', 'Misha (Courier)'],
    'Перевозчик для Кузьменко': ['Перевізник для Кузьменка', 'Courier for Kuzmenko'],
    'Миша (Перевозчик) уже забирает для Кузьменко!': ['Міша (Перевізник) вже забирає для Кузьменка!', 'Misha (Courier) is already picking up for Kuzmenko!'],
    'Миша (Перевозчик) заберёт для Кузьменко.': ['Міша (Перевізник) забере для Кузьменка.', 'Misha (Courier) will pick this up for Kuzmenko.'],
    'КРАСНОЖОН': ['КРАСНОЖОН', 'KRASNOZHON'],
    'Апгрейды и Тренинг': ['Апгрейди та Тренінг', 'Upgrades & Training'],
    'ШЕФ-МАСТЕР': ['ШЕФ-МАЙСТЕР', 'CHIEF MASTER'],
    'Кроссовки и логистика': ['Кросівки та логістика', 'Footwear & Logistics'],
    'Проф-инструмент и чек-листы': ['Проф-інструмент і чек-листи', 'Pro Tools & Checklists'],
    'Цифровые рации и координация': ['Цифрові рації та координація', 'Digital Radios & Coordination'],
    'Академия Film Crew': ['Академія Film Crew', 'Film Crew Academy'],
    'Кофе-пакет и мотивация': ['Кава-пакет і мотивація', 'Coffee Perks & Morale'],
    'Курс электробезопасности': ['Курс електробезпеки', 'Power & Battery Safety'],
    'Скорость штата': ['Швидкість штату', 'Staff Speed'],
    'Преп и ремонт': ['Преп і ремонт', 'Prep & Repair'],
    'Зарядка батарей': ['Зарядка батарей', 'Battery Charging'],
    'Экономия ЗП': ['Економія ЗП', 'Payroll Savings'],
    '🎬 Режим 1AC (Клип) доступен только в Павильоне — идём в Павильон!': ['🎬 Режим 1AC (Кліп) доступний лише у Павільйоні — йдемо в Павільйон!', '🎬 1AC (Music Video) mode is only available inside the Pavilion — walking to the Pavilion!'],
    'Генеральный': ['Генеральний', 'CEO / Owner'],
  };

  // ==================== TIER 2: REGEX TEMPLATE RULES ====================
  var WEEKDAYS_UK = { 'Пн': 'Пн', 'Вт': 'Вт', 'Ср': 'Ср', 'Чт': 'Чт', 'Пт': 'Пт', 'Сб': 'Сб', 'Вс': 'Нд', 'Нд': 'Нд' };
  var WEEKDAYS_EN = { 'Пн': 'Mon', 'Вт': 'Tue', 'Ср': 'Wed', 'Чт': 'Thu', 'Пт': 'Fri', 'Сб': 'Sat', 'Вс': 'Sun', 'Нд': 'Sun' };

  var TEMPLATES = [
    // День 1 (Пн)
    {
      re: /^День\s+(\d+)\s*\(([^)]+)\)$/,
      uk: function (m) { return 'День ' + m[1] + ' (' + (WEEKDAYS_UK[m[2]] || m[2]) + ')'; },
      en: function (m) { return 'Day ' + m[1] + ' (' + (WEEKDAYS_EN[m[2]] || m[2]) + ')'; },
    },
    // Слот N
    {
      re: /^Слот\s+(\d+)$/,
      uk: function (m) { return 'Слот ' + m[1]; },
      en: function (m) { return 'Slot ' + m[1]; },
    },
    // ШАГ 1/3
    {
      re: /^ШАГ\s+(\d+\/\d+)$/,
      uk: function (m) { return 'КРОК ' + m[1]; },
      en: function (m) { return 'STEP ' + m[1]; },
    },
    // ГЕНЕРАТОР ON (92%)
    {
      re: /^ГЕНЕРАТОР ON \((\d+%)\)$/,
      uk: function (m) { return 'ГЕНЕРАТОР ON (' + m[1] + ')'; },
      en: function (m) { return 'GENERATOR ON (' + m[1] + ')'; },
    },
    // ⛽ Ген: 100%
    {
      re: /^⛽\s*Ген:\s*(.+)$/,
      uk: function (m) { return '⛽ Ген: ' + m[1]; },
      en: function (m) { return '⛽ Gen: ' + m[1]; },
    },
    // 👛 Личные: 0 ₴
    {
      re: /^👛\s*Личные:\s*(.+)$/,
      uk: function (m) { return '👛 Особисті: ' + m[1]; },
      en: function (m) { return '👛 Personal: ' + m[1]; },
    },
    // Штат MOVIE SOLUTIONS: 10 / 100 чел.
    {
      re: /^Штат MOVIE SOLUTIONS:\s*(\d+)\s*\/\s*(\d+)\s*чел\.$/,
      uk: function (m) { return 'Штат MOVIE SOLUTIONS: ' + m[1] + ' / ' + m[2] + ' осіб'; },
      en: function (m) { return 'MOVIE SOLUTIONS Staff: ' + m[1] + ' / ' + m[2]; },
    },
    // 🌙 Итоги смены MOVIE SOLUTIONS — День N (Пн)
    {
      re: /^🌙\s*Итоги смены MOVIE SOLUTIONS\s*—\s*День\s*(\d+)\s*\(([^)]+)\)$/,
      uk: function (m) { return '🌙 Підсумки зміни MOVIE SOLUTIONS — День ' + m[1] + ' (' + (WEEKDAYS_UK[m[2]] || m[2]) + ')'; },
      en: function (m) { return '🌙 MOVIE SOLUTIONS Shift Summary — Day ' + m[1] + ' (' + (WEEKDAYS_EN[m[2]] || m[2]) + ')'; },
    },
    // Отчёт по смене — День N
    {
      re: /^Отчёт по смене\s*—\s*День\s*(\d+)$/,
      uk: function (m) { return 'Звіт по зміні — День ' + m[1]; },
      en: function (m) { return 'Shift Report — Day ' + m[1]; },
    },
    // 📻 MOVIE SOLUTIONS Чат складу (N)
    {
      re: /^📻\s*MOVIE SOLUTIONS Чат складу\s*\((\d+)\)$/,
      uk: function (m) { return '📻 MOVIE SOLUTIONS Чат складу (' + m[1] + ')'; },
      en: function (m) { return '📻 MOVIE SOLUTIONS Warehouse Radio (' + m[1] + ')'; },
    },
    // 💬 Оля занята заказом (12с до следующего разговора)
    {
      re: /^💬\s*Оля занята заказом\s*\((\d+)с до следующего разговора\)$/,
      uk: function (m) { return '💬 Оля зайнята замовленням (' + m[1] + 'с до наступної розмови)'; },
      en: function (m) { return '💬 Olya is busy with an order (' + m[1] + 's until next chat)'; },
    },
    // На парковке AA 1401 MS
    {
      re: /^На парковке\s+(.+)$/,
      uk: function (m) { return 'На парковці ' + m[1]; },
      en: function (m) { return 'Parked ' + m[1]; },
    },
  ];

  // ==================== TIER 3: PHRASE & WORD SUBSTITUTION TABLES ====================
  // Russian -> Ukrainian clean literary replacements
  var PHRASES_UK = [
    ['Добро пожаловать в', 'Ласкаво просимо до'],
    ['Текущая сессия', 'Поточна сесія'],
    ['Главное меню', 'Головне меню'],
    ['Симулятор склада кинотехники', 'Симулятор складу кінотехніки'],
    ['Киногенератор', 'Кіногенератор'],
    ['киногенератор', 'кіногенератор'],
    ['Электрощиток', 'Електрощиток'],
    ['электрощиток', 'електрощиток'],
    ['Раздевалка кладовщиков', 'Роздягальня комірників'],
    ['раздевалку', 'роздягальню'],
    ['раздевалке', 'роздягальні'],
    ['шкафчики', 'шафки'],
    ['Шкафчики', 'Шафки'],
    ['кровать', 'ліжко'],
    ['Кровать', 'Ліжко'],
    ['Продавщица', 'Продавчиня'],
    ['продавщицей', 'продавчинею'],
    ['продавщица', 'продавчиня'],
    ['Павильоне', 'Павільйоні'],
    ['Павильона', 'Павільйону'],
    ['Павильон', 'Павільйон'],
    ['павильоне', 'павільйоні'],
    ['павильона', 'павільйону'],
    ['павильон', 'павільйон'],
    ['пообщался с', 'поспілкувався з'],
    ['пообщаться', 'поспілкуватися'],
    ['Пообщаться', 'Поспілкуватися'],
    ['получил', 'отримав'],
    ['получает', 'отримує'],
    ['получить', 'отримати'],
    ['Отнесите', 'Віднесіть'],
    ['отнесите', 'віднесіть'],
    ['Возьмите', 'Візьміть'],
    ['возьмите', 'візьміть'],
    ['Заказы', 'Замовлення'],
    ['заказы', 'замовлення'],
    ['Заказ', 'Замовлення'],
    ['заказ', 'замовлення'],
    ['заказов', 'замовлень'],
    ['заказом', 'замовленням'],
    ['Стеллаж', 'Стелаж'],
    ['стеллаж', 'стелаж'],
    ['Тележка', 'Візок'],
    ['тележки', 'візка'],
    ['тележку', 'візок'],
    ['тележка', 'візок'],
    ['Выездные механики', 'Виїзні механіки'],
    ['Касса:', 'Каса:'],
    ['Разговоров сегодня:', 'Розмов сьогодні:'],
    ['Не хватает', 'Не вистачає'],
    ['Доступно', 'Доступно'],
    ['Выдать', 'Видати'],
    ['Принять', 'Прийняти'],
    ['Проверить', 'Перевірити'],
    ['Зарядить', 'Зарядити'],
    ['Починить', 'Полагодити'],
    ['Помыть', 'Помити'],
    ['Купить', 'Купити'],
    ['Продать', 'Продати'],
    ['Нанять', 'Найняти'],
    ['Улучшить', 'Покращити'],
    ['Апгрейд', 'Апгрейд'],
    ['Сменить', 'Змінити'],
    ['Открыть', 'Відкрити'],
    ['Закрыть', 'Закрити'],
    ['Свернуть/развернуть', 'Згорнути/розгорнути'],
    ['Включить/выключить', 'Увімкнути/вимкнути'],
    ['Переключить', 'Перемкнути'],
    ['Отдалить карту', 'Віддалити карту'],
    ['Приблизить карту', 'Наблизити карту'],
    ['Сбросить масштаб карты', 'Скинути масштаб карти'],
    ['Скорость игры', 'Швидкість гри'],
    ['Мобильное управление', 'Мобільне керування'],
    ['Подробные настройки звука и громкости каналов', 'Детальні налаштування звуку та гучності каналів'],
    ['Главное меню и слоты сохранений', 'Головне меню та слоти збережень'],
    ['Интерактивная мини-карта всех складов', 'Інтерактивна міні-карта всіх складів'],
    ['Дополнительные функции', 'Додаткові функції'],
    ['История уведомлений', 'Історія сповіщень'],
    ['Нажмите, чтобы', 'Натисніть, щоб'],
    ['Офис СЕО', 'Офіс СЕО'],
    ['собственный склад', 'власний склад'],
    ['Воздушная тревога', 'Повітряна тривога'],
    ['Отключение света', 'Відключення світла'],
    ['блэкаут', 'блекаут'],
    ['Блэкаут', 'Блекаут'],
    ['генератор', 'генератор'],
    ['дизелем', 'дизелем'],
    ['дизель', 'дизель'],
    ['во дворе', 'у дворі'],
    ['скорости', 'швидкості'],
    ['репутации', 'репутації'],
    ['выплатам', 'виплатам'],
    ['команде', 'команді'],
    ['команду', 'команду'],
    ['команды', 'команди'],
    ['сейчас', 'зараз'],
    ['сегодня', 'сьогодні'],
    ['следующего', 'наступного'],
    ['разговора', 'розмови'],
    ['смена', 'зміна'],
    ['смены', 'зміни'],
    ['смену', 'зміну'],
    ['технику', 'техніку'],
    ['техники', 'техніки'],
    ['техника', 'техніка'],
    ['оборудование', 'обладнання'],
    ['оборудования', 'обладнання'],
    ['ремонт', 'ремонт'],
    ['зарядка', 'зарядка'],
    ['зарядке', 'зарядці'],
    ['проверка', 'перевірка'],
    ['проверке', 'перевірці'],
    ['приёмка', 'приймання'],
    ['приёмке', 'прийманні'],
    ['выдача', 'видача'],
    ['выдаче', 'видачі'],
    ['погрузка', 'завантаження'],
    ['погрузке', 'завантаженні'],
    ['парковке', 'парковці'],
    ['парковка', 'парковка'],
    ['работает', 'працює'],
    ['работают', 'працюють'],
    ['свободен', 'вільний'],
    ['свободна', 'вільна'],
    ['свободны', 'вільні'],
    ['занят', 'зайнятий'],
    ['занята', 'зайнята'],
    ['идёт', 'йде'],
    ['бежит', 'біжить'],
    ['несёт', 'несе'],
    ['чинит', 'лагодить'],
    ['моет', 'миє'],
    ['проверяет', 'перевіряє'],
    ['собирает', 'збирає'],
    ['отдыхает', 'відпочиває'],
    ['смотрит', 'дивиться'],
    ['курит', 'курить'],
    ['Лёша', 'Льоша'],
    ['Лёши', 'Льоші'],
    ['Лёше', 'Льоші'],
    ['Витя', 'Вітя'],
    ['Вити', 'Віті'],
    ['Вите', 'Віті'],
    ['Миша', 'Міша'],
    ['Миши', 'Міші'],
    ['Дима', 'Діма'],
    ['Александр', 'Олександр'],
    ['Толик', 'Толік'],
    ['чел.', 'осіб'],
    ['ед.', 'од.'],
    ['шт.', 'шт.'],
    ['Нет ', 'Немає '],
    ['нет ', 'немає '],
    ['Все ', 'Усі '],
    ['все ', 'усі '],
    ['или ', 'або '],
    ['чтобы ', 'щоб '],
    ['если ', 'якщо '],
    ['Если ', 'Якщо '],
    ['только ', 'тільки '],
    ['после ', 'після '],
    ['перед ', 'перед '],
    ['очень ', 'дуже '],
    ['нужно ', 'потрібно '],
    ['можно ', 'можна '],
    ['Можно ', 'Можна '],
    ['нельзя ', 'не можна '],
    ['здесь', 'тут'],
    ['Здесь', 'Тут'],
    ['теперь', 'тепер'],
    ['Теперь', 'Тепер'],
    ['уже ', 'вже '],
    ['ещё ', 'ще '],
    ['всё ', 'все '],
    ['Всё ', 'Все '],
    ['Итого', 'Разом'],
    ['итого', 'разом'],
    ['Прибыль', 'Прибуток'],
    ['Выручка', 'Виторг'],
    ['Расходы', 'Витрати'],
    ['Штрафы', 'Штрафи'],
    ['Бонус', 'Бонус'],
    ['Премия', 'Премія'],
    ['Зарплаты', 'Зарплати'],
    ['Баланс', 'Баланс'],
    ['Рейтинг', 'Рейтинг'],
    ['Уровень', 'Рівень'],
    ['Ур.', 'Рів.'],
  ];

  // Russian & Ukrainian -> English phrase/word table for dynamic sentences
  var PHRASES_EN = [
    // Multi-word domain phrases first
    ['Симулятор складу кінотехніки', 'Cinema Equipment Warehouse Simulator'],
    ['Симулятор склада кинотехники', 'Cinema Equipment Warehouse Simulator'],
    ['Добро пожаловать в', 'Welcome to'],
    ['Ласкаво просимо до', 'Welcome to'],
    ['Текущая сессия', 'Current Session'],
    ['Полный склад', 'Full Warehouse'],
    ['С нуля (Стартап)', 'From Scratch (Startup)'],
    ['С нуля', 'From Scratch'],
    ['Режим «С нуля · Стартап»', 'Scratch Mode · Startup'],
    ['Новая игра', 'New Game'],
    ['Сохранить игру', 'Save Game'],
    ['Загрузить игру', 'Load Game'],
    ['Продолжить игру', 'Resume Game'],
    ['Выйти в главное меню', 'Exit to Main Menu'],
    ['Главное меню и слоты сохранений', 'Main Menu & Save Slots'],
    ['Главное меню', 'Main Menu'],
    ['Настройки звука', 'Audio Settings'],
    ['Подробные настройки звука и громкости каналов', 'Detailed audio & channel volume settings'],
    ['Звук (вкл/выкл)', 'Sound (On/Off)'],
    ['Мобильное управление', 'Touch Controls'],
    ['Скорость игры', 'Game Speed'],
    ['Отдалить карту', 'Zoom Out'],
    ['Приблизить карту', 'Zoom In'],
    ['Сбросить масштаб карты', 'Reset Zoom'],
    ['Интерактивная мини-карта всех складов', 'Interactive Facility Minimap'],
    ['Свернуть/развернуть панель заказов', 'Toggle Orders Panel'],
    ['Свернуть/развернуть правую панель', 'Toggle Right Panel'],
    ['Свернуть/развернуть нижнюю панель', 'Toggle Bottom Panel'],
    ['Открыть Ноутбук / Планшет заказов', 'Open Laptop / Orders Tablet'],
    ['Включить/выключить АВТО-режим выбранного героя', 'Toggle Auto-AI for selected hero'],
    ['Дополнительные функции', 'More Tools'],
    ['Переставлять, увеличивать стеллажи и докупать склады', 'Move/upgrade racks & buy warehouses'],
    ['Витя: Орать на команду — сборка +40%', 'Vitya: Megaphone Yell — +40% prep speed'],
    ['Офис СЕО — собственный склад', 'CEO Office — Own Warehouse'],
    ['Переключить отображение валюты', 'Toggle Currency (₴ / €)'],
    ['Мультиплеер (Бета)', 'Multiplayer Co-op (Beta)'],
    ['Переключить режим ночных смен Лёши', 'Toggle Lesha Night Shifts'],
    ['Переключить окно итогов дня', 'Toggle Day Summary Window'],
    ['Чат складу (нажмите, чтобы почитать)', 'Warehouse Radio Chat (click to read)'],
    ['Чат складу', 'Warehouse Radio'],
    ['История уведомлений', 'Notification History'],
    ['Нажмите, чтобы открыть историю уведомлений', 'Click to view notification history'],
    ['Скинуть личный заработок команды в общую казну на покупку рентала', 'Transfer personal crew tips into company treasury'],
    ['Пропустить ночь и перейти к 08:00', 'Skip night and jump to 08:00'],
    ['Выездные механики', 'Field Crew Mechanics'],
    ['Киногенератор MOVIE SOLUTIONS во дворе', 'MOVIE SOLUTIONS Cinema Generator in Courtyard'],
    ['Киногенератор MOVIE SOLUTIONS', 'MOVIE SOLUTIONS Generator'],
    ['киногенератор MOVIE SOLUTIONS', 'MOVIE SOLUTIONS generator'],
    ['Киногенератор', 'Cinema Generator'],
    ['киногенератор', 'cinema generator'],
    ['Электрощиток MOVIE SOLUTIONS', 'MOVIE SOLUTIONS Breaker Panel'],
    ['Электрощиток', 'Breaker Panel'],
    ['электрощиток', 'breaker panel'],
    ['Городская сеть 220V (все тумблеры ON)', 'City Grid 220V (all switches ON)'],
    ['все тумблеры', 'all breakers'],
    ['тумблеры', 'breakers'],
    ['Раздевалка кладовщиков', 'Staff Locker Room'],
    ['в раздевалке', 'in the locker room'],
    ['в раздевалку', 'to the locker room'],
    ['у роздягальні', 'in the locker room'],
    ['в роздягальню', 'to the locker room'],
    ['смотрит фильмы под пиво', 'watches movies with beer'],
    ['смотрит кино под пиво', 'watches movies with beer'],
    ['дивиться фільми під пиво', 'watches movies with beer'],
    ['Кейтеринг у Павильона', 'Pavilion Catering'],
    ['Кейтеринг біля Павільйону', 'Pavilion Catering'],
    ['продавщицей Олей', 'Vendor Olya'],
    ['Продавщица Оля', 'Vendor Olya'],
    ['продавщица', 'vendor'],
    ['пообщался с Олей на кейтеринге и получил', 'chatted with Olya at catering and earned'],
    ['Оля сейчас отпускает заказ', 'Olya is serving an order'],
    ['до следующего разговора', 'until next chat'],
    ['Разговоров сегодня:', 'Chats today:'],
    ['Касса:', 'Treasury:'],
    ['Длинная проверка PRO Service', 'PRO Service Long Check'],
    ['Длинную проверку PRO Service', 'PRO Service Long Check'],
    ['Выгоревший SDI-порт (горячее подключение)', 'Burned SDI Port (hot-plug)'],
    ['Вырван разъём LEMO / Fischer', 'Torn LEMO / Fischer Connector'],
    ['Заклинила механика / сломан зажим', 'Jammed Mechanics / Broken Clamp'],
    ['Люфт байонета / головы / резьбы', 'Mount / Head / Thread Play'],
    ['Пыль/отпечатки на линзе', 'Dust / Fingerprints on Lens'],
    ['Сбит рабочий отрезок (FFD)', 'Flange Focal Distance (FFD) Off'],
    ['Тугой ход кольца фокуса', 'Stiff Focus Ring'],
    ['Мокрый кейс', 'Wet Case'],
    ['Пыльный/грязный кейс', 'Dusty / Dirty Case'],
    ['Сбита калибровка моторов', 'Motor Calibration Off'],
    ['Неотформатирована карта', 'Unformatted Media Card'],
    ['Недовоз мелочёвки', 'Missing Small Accessories'],
    ['Воздушная тревога', 'Air Raid Alert'],
    ['Повітряна тривога', 'Air Raid Alert'],
    ['Відключення світла', 'Power Outage'],
    ['Отключение света', 'Power Outage'],
    ['Баллистическая ракета', 'Ballistic Missile'],
    ['Баллистика', 'Ballistic Strike'],
    ['Балістика', 'Ballistic Strike'],
    ['Отбой тревоги', 'Air Raid All-Clear'],
    ['Відбій тривоги', 'Air Raid All-Clear'],
    ['Свет восстановили', 'Power Restored'],
    ['Світло повернули', 'Power Restored'],
    ['Неоновая вывеска', 'Neon Sign'],
    ['Робот-курьер', 'Courier Robot'],
    ['Солнечные панели на крыше базы', 'Rooftop Solar Panels'],
    ['Академия механиков и персонала', 'Mechanics & Staff Academy'],
    ['Служба MOVIE SOLUTIONS Express', 'MOVIE SOLUTIONS Express Courier'],
    ['Расширение парковки', 'Parking Expansion'],
    ['Парковка за складом', 'Rear Parking Lot'],
    ['Отчёт по смене', 'Shift Report'],
    ['Итоги смены', 'Shift Summary'],
    ['Итоги дня', 'Day Summary'],
    ['Штат MOVIE SOLUTIONS', 'MOVIE SOLUTIONS Staff'],
    ['Карта комплекса', 'Facility Map'],
    ['тапните — пойти туда!', 'tap to walk there!'],
    ['Кооператив', 'Co-op'],
    ['Интернет', 'Internet'],
    ['ОФИС СЕО', 'CEO OFFICE'],
    ['Собственный киносклад', 'Own Cinema Warehouse'],
    ['Вернуться на старый склад', 'Return to Main Warehouse'],
    ['Снять кейс с тележки', 'Take case from cart'],
    ['Взять кейс с тележки', 'Take case from cart'],
    ['Руки свободны', 'Hands Free'],
    ['Стол Вити', 'Vitya’s Desk'],
    ['Курилка MOVIE SOLUTIONS', 'MOVIE SOLUTIONS Smoking Area'],
    ['Курилка', 'Smoking Area'],
    ['курилке', 'smoking area'],
    ['курилку', 'smoking area'],
    ['Тест-комната', 'Test Room'],
    ['Тест-комнаты', 'Test Rooms'],
    ['Большой Павильон', 'Main Soundstage'],
    ['Павильон', 'Soundstage'],
    ['Павільйон', 'Soundstage'],
    ['павильоне', 'soundstage'],
    ['павильон', 'soundstage'],
    ['Рампа погрузки', 'Loading Dock'],
    ['Рампа', 'Loading Dock'],
    ['рампа', 'dock'],
    ['рампу', 'dock'],
    ['рампе', 'dock'],
    ['Склад №', 'Warehouse #'],
    ['Склад', 'Warehouse'],
    ['складе', 'warehouse'],
    ['склада', 'warehouse'],
    ['склад', 'warehouse'],
    ['Стеллаж', 'Rack'],
    ['стеллаж', 'rack'],
    ['Зарядка', 'Charging'],
    ['зарядка', 'charging'],
    ['зарядке', 'charging'],
    ['Мойка', 'Wash Bay'],
    ['мойка', 'wash bay'],
    ['Туалет', 'Restroom'],
    ['туалет', 'restroom'],
    ['Санузел', 'Restroom'],
    ['санузле', 'restroom'],
    ['Преп-стол', 'Prep Table'],
    ['Преп-зона', 'Prep Zone'],
    ['Приёмка', 'Intake'],
    ['Выдача', 'Dispatch'],
    ['Отгрузка', 'Load-Out'],
    ['Возврат', 'Return'],
    ['возврат', 'return'],
    ['Проверка', 'Check'],
    ['проверка', 'check'],
    ['проверку', 'check'],
    ['Ремонт', 'Repair'],
    ['ремонт', 'repair'],
    ['Оптика', 'Optics'],
    ['оптика', 'optics'],
    ['Камеры', 'Cameras'],
    ['камеры', 'cameras'],
    ['Камера', 'Camera'],
    ['камера', 'camera'],
    ['Радиофокусы', 'Wireless FIZ'],
    ['Носители', 'Media'],
    ['Мониторы', 'Monitors'],
    ['Хендхелды', 'Handheld Rigs'],
    ['Изириги', 'Easyrigs'],
    ['Мэтбоксы и фильтры', 'Matteboxes & Filters'],
    ['Аккумуляторы', 'Batteries'],
    ['Батареи', 'Batteries'],
    ['батареи', 'batteries'],
    ['Головы и штативы', 'Heads & Tripods'],
    ['Долли и рельсы', 'Dolly & Track'],
    ['Заказы', 'Orders'],
    ['Заказ', 'Order'],
    ['заказов', 'orders'],
    ['заказы', 'orders'],
    ['заказ', 'order'],
    ['Магазин', 'Shop'],
    ['Персонал', 'Staff'],
    ['Автопарк', 'Fleet'],
    ['Финансы', 'Finance'],
    ['Справка', 'Guide'],
    ['Оборудование', 'Equipment'],
    ['Техника', 'Gear'],
    ['технику', 'gear'],
    ['техники', 'gear'],
    ['техніка', 'gear'],
    ['техніку', 'gear'],
    ['техніки', 'gear'],
    ['Команда', 'Crew'],
    ['команда', 'crew'],
    ['команды', 'crew'],
    ['команде', 'crew'],
    ['команду', 'crew'],
    ['Герои', 'Crew'],
    ['герои', 'crew'],
    ['День', 'Day'],
    ['Ночь', 'Night'],
    ['Ночи', 'Nights'],
    ['Смена', 'Shift'],
    ['смены', 'shift'],
    ['смену', 'shift'],
    ['смена', 'shift'],
    ['зміна', 'shift'],
    ['зміни', 'shift'],
    ['Касса', 'Treasury'],
    ['Баланс', 'Balance'],
    ['Прибыль', 'Profit'],
    ['Выручка', 'Revenue'],
    ['Расходы', 'Expenses'],
    ['Штрафы', 'Penalties'],
    ['Премия', 'Bonus'],
    ['Бонус', 'Bonus'],
    ['Зарплаты', 'Salaries'],
    ['Рейтинг', 'Rating'],
    ['Репутация', 'Reputation'],
    ['репутации', 'reputation'],
    ['Уровень', 'Level'],
    ['Ур.', 'Lv.'],
    ['Рів.', 'Lv.'],
    ['Куплено', 'Purchased'],
    ['Нанято', 'Hired'],
    ['Купить', 'Buy'],
    ['Продать', 'Sell'],
    ['Нанять', 'Hire'],
    ['Улучшить', 'Upgrade'],
    ['Апгрейд', 'Upgrade'],
    ['Установлено', 'Installed'],
    ['Готово', 'Ready'],
    ['Выдано', 'Dispatched'],
    ['Собрано', 'Prepped'],
    ['Свободно', 'Available'],
    ['Свободен', 'Idle'],
    ['Занят', 'Busy'],
    ['Закрыть', 'Close'],
    ['Открыть', 'Open'],
    ['Отмена', 'Cancel'],
    ['Применить', 'Apply'],
    ['Пауза', 'Pause'],
    ['Поиск', 'Search'],
    ['Фильтр', 'Filter'],
    ['Сортировка', 'Sort'],
    ['Все', 'All'],
    ['Усі', 'All'],
    ['Нет данных', 'No data'],
    ['Не хватает', 'Not enough'],
    ['Не вистачає', 'Not enough'],
    ['Доступно', 'Available'],
    ['Бесплатно', 'Free'],
    ['Активно', 'Active'],
    ['Выключено', 'Off'],
    ['Включено', 'On'],
    ['Запустить', 'Start'],
    ['Заглушить', 'Stop'],
    ['Дозаправить', 'Refuel'],
    ['Заправлено', 'Refueled'],
    ['дизеля', 'diesel'],
    ['дизель', 'diesel'],
    ['топливо', 'fuel'],
    ['Генератор', 'Generator'],
    ['генератор', 'generator'],
    ['Кейтеринг', 'Catering'],
    ['кейтеринг', 'catering'],
    ['Электрик', 'Electrician'],
    ['Електрик', 'Electrician'],
    ['Толик', 'Tolik'],
    ['Толік', 'Tolik'],
    ['Оля', 'Olya'],
    ['Олю', 'Olya'],
    ['Оли', 'Olya'],
    ['Олі', 'Olya'],
    ['Витя', 'Vitya'],
    ['Вітя', 'Vitya'],
    ['Вити', 'Vitya’s'],
    ['Антон', 'Anton'],
    ['Колобок', 'Kolobok'],
    ['Миша', 'Misha'],
    ['Міша', 'Misha'],
    ['Лёша', 'Lesha'],
    ['Льоша', 'Lesha'],
    ['Александр', 'Alexander'],
    ['Олександр', 'Alexander'],
    ['Макс', 'Max'],
    ['Дима', 'Dima'],
    ['Діма', 'Dima'],
    ['Женя', 'Zhenya'],
    ['Красножон', 'Krasnozhon'],
    ['Кузьменко', 'Kuzmenko'],
    ['Самокат', 'Scooter'],
    ['самокат', 'scooter'],
    ['Кейс', 'Case'],
    ['кейс', 'case'],
    ['кейсов', 'cases'],
    ['Тележка', 'Cart'],
    ['тележка', 'cart'],
    ['тележки', 'cart'],
    ['тележку', 'cart'],
    ['Дрон', 'Drone'],
    ['дрон', 'drone'],
    ['механиком', 'as mechanic'],
    ['Механик', 'Mechanic'],
    ['механик', 'mechanic'],
    ['Клиент', 'Client'],
    ['клиент', 'client'],
    ['клиентов', 'clients'],
    ['Филиал', 'Branch'],
    ['Доставка', 'Delivery'],
    ['Отправка', 'Dispatch'],
    ['Відправка', 'Dispatch'],
    ['Погрузка', 'Loading'],
    ['Выгрузка', 'Unloading'],
    ['Разгрузка', 'Unloading'],
    ['Сборка', 'Prep'],
    ['сборка', 'prep'],
    ['сборку', 'prep'],
    ['скорости', 'speed'],
    ['швидкості', 'speed'],
    ['работает', 'works'],
    ['працює', 'works'],
    ['идёт', 'walking'],
    ['бежит', 'running'],
    ['біжить', 'running'],
    ['несёт', 'carrying'],
    ['чинит', 'repairing'],
    ['проверяет', 'checking'],
    ['собирает', 'building'],
    ['отдыхает', 'chilling'],
    ['смотрит', 'watching'],
    ['курит', 'smoking'],
    ['чел.', 'ppl'],
    ['осіб', 'ppl'],
    ['ед.', 'pcs'],
    ['од.', 'pcs'],
    ['шт.', 'pcs'],
    ['шт', 'pcs'],
    ['мин', 'min'],
    ['сек', 'sec'],
    ['ч.', 'h'],
    ['дн.', 'd'],
    ['с ', 's '],
    ['Пн', 'Mon'],
    ['Вт', 'Tue'],
    ['Ср', 'Wed'],
    ['Чт', 'Thu'],
    ['Пт', 'Fri'],
    ['Сб', 'Sat'],
    ['Вс', 'Sun'],
    ['Нд', 'Sun'],
    ['Київ', 'Kyiv'],
    ['Киев', 'Kyiv'],
    ['Киеве', 'Kyiv'],
    ['Львов', 'Lviv'],
    ['Львів', 'Lviv'],
  ];

  // Fallback Cyrillic -> Latin phonetic/clean transliteration ONLY if any stray Russian/Ukrainian
  // characters remain in English mode inside unmapped dynamic chatter, keeping English UI 100% Latin-readable
  // while preserving Ukrainian/English bilingual flavor neatly.
  function hasCyrillic(str) {
    return /[А-Яа-яЁёІіЇїЄєҐґ]/.test(str);
  }

  function applyTable(str, table) {
    var out = str;
    for (var i = 0; i < table.length; i++) {
      var src = table[i][0];
      if (out.indexOf(src) !== -1) {
        out = out.split(src).join(table[i][1]);
      }
    }
    return out;
  }

  function translateCore(text, lang) {
    if (text == null) return '';
    var s = String(text);
    if (!s || !hasCyrillic(s)) return s;

    var target = (lang === 'en' || lang === 'uk') ? lang : currentLang;
    var bucket = cache[target];
    if (bucket && bucket[s] !== undefined) return bucket[s];

    var trimmed = s.trim();
    var lead = s.slice(0, s.indexOf(trimmed));
    var trail = s.slice(s.indexOf(trimmed) + trimmed.length);
    var res = null;

    // 1. Exact phrase match
    var ex = EXACT[trimmed];
    if (ex) {
      res = target === 'en' ? ex[1] : ex[0];
    }

    // 2. Template regex match
    if (res === null) {
      for (var i = 0; i < TEMPLATES.length; i++) {
        var m = trimmed.match(TEMPLATES[i].re);
        if (m) {
          res = target === 'en' ? TEMPLATES[i].en(m) : TEMPLATES[i].uk(m);
          break;
        }
      }
    }

    // 3. Phrase & word substitution
    if (res === null) {
      if (target === 'uk') {
        res = applyTable(trimmed, PHRASES_UK);
      } else {
        res = applyTable(trimmed, PHRASES_EN);
      }
    }

    var finalStr = lead + res + trail;
    if (cacheSize[target] >= MAX_CACHE) {
      cache[target] = Object.create(null);
      cacheSize[target] = 0;
    }
    cache[target][s] = finalStr;
    cacheSize[target]++;
    return finalStr;
  }

  // ==================== DOM & CANVAS LIVE HOOKS ====================
  var origTextMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var origAttrMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var ATTRS_TO_TRANSLATE = ['title', 'aria-label', 'placeholder'];
  var isApplyingDom = false;
  var observerStarted = false;
  var domObserver = null;

  function translateTextNode(node) {
    if (!node || node.nodeType !== 3) return;
    var parent = node.parentNode;
    if (parent && (parent.nodeName === 'SCRIPT' || parent.nodeName === 'STYLE' || parent.nodeName === 'TEXTAREA')) return;
    var val = node.nodeValue;
    if (!val || !val.trim()) return;
    var orig = origTextMap ? origTextMap.get(node) : null;
    if (orig === undefined || orig === null) {
      if (!hasCyrillic(val)) return;
      orig = val;
      if (origTextMap) origTextMap.set(node, orig);
    } else if (val !== translateCore(orig, 'uk') && val !== translateCore(orig, 'en') && hasCyrillic(val)) {
      // Underlying app code updated textContent with a new Russian/Ukrainian string
      orig = val;
      if (origTextMap) origTextMap.set(node, orig);
    }
    var translated = translateCore(orig, currentLang);
    if (translated !== node.nodeValue) {
      node.nodeValue = translated;
    }
  }

  function translateElementAttrs(el) {
    if (!el || el.nodeType !== 1 || !el.getAttribute) return;
    var map = origAttrMap ? origAttrMap.get(el) : null;
    for (var i = 0; i < ATTRS_TO_TRANSLATE.length; i++) {
      var attr = ATTRS_TO_TRANSLATE[i];
      var val = el.getAttribute(attr);
      if (!val) continue;
      var orig = map && map[attr];
      if (!orig) {
        if (!hasCyrillic(val)) continue;
        if (!map) {
          map = {};
          if (origAttrMap) origAttrMap.set(el, map);
        }
        map[attr] = val;
        orig = val;
      } else if (val !== translateCore(orig, 'uk') && val !== translateCore(orig, 'en') && hasCyrillic(val)) {
        map[attr] = val;
        orig = val;
      }
      var translated = translateCore(orig, currentLang);
      if (translated !== val) {
        el.setAttribute(attr, translated);
      }
    }
  }

  function walkAndTranslate(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      translateTextNode(root);
      return;
    }
    if (root.nodeType === 1) {
      if (root.nodeName === 'SCRIPT' || root.nodeName === 'STYLE') return;
      translateElementAttrs(root);
    }
    var child = root.firstChild;
    while (child) {
      walkAndTranslate(child);
      child = child.nextSibling;
    }
  }

  function applyToDom(root) {
    if (typeof document === 'undefined' || !document.body) return;
    if (isApplyingDom) return;
    isApplyingDom = true;
    try {
      if (document.documentElement) {
        document.documentElement.lang = currentLang === 'en' ? 'en' : 'uk';
      }
      var titleOrig = document.__msOrigTitle || document.title;
      if (!document.__msOrigTitle && titleOrig) document.__msOrigTitle = titleOrig;
      if (titleOrig) {
        var nextTitle = translateCore(titleOrig, currentLang);
        if (document.title !== nextTitle) document.title = nextTitle;
      }
      walkAndTranslate(root || document.body);
    } finally {
      isApplyingDom = false;
    }
  }

  function startDomObserver() {
    if (observerStarted || typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body) return;
    observerStarted = true;
    domObserver = new MutationObserver(function (mutations) {
      if (isApplyingDom) return;
      isApplyingDom = true;
      try {
        for (var i = 0; i < mutations.length; i++) {
          var mut = mutations[i];
          if (mut.type === 'characterData') {
            translateTextNode(mut.target);
          } else if (mut.type === 'attributes') {
            translateElementAttrs(mut.target);
          } else if (mut.type === 'childList' && mut.addedNodes) {
            for (var j = 0; j < mut.addedNodes.length; j++) {
              walkAndTranslate(mut.addedNodes[j]);
            }
          }
        }
      } finally {
        isApplyingDom = false;
      }
    });
    domObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRS_TO_TRANSLATE,
    });
  }

  function installCanvasHook() {
    if (typeof CanvasRenderingContext2D === 'undefined') return;
    var proto = CanvasRenderingContext2D.prototype;
    if (!proto || proto.__msI18nPatched) return;
    proto.__msI18nPatched = true;

    var origFillText = proto.fillText;
    var origStrokeText = proto.strokeText;
    var origMeasureText = proto.measureText;

    proto.fillText = function (text, x, y, maxWidth) {
      var tr = typeof text === 'string' ? translateCore(text, currentLang) : text;
      if (arguments.length >= 4) return origFillText.call(this, tr, x, y, maxWidth);
      return origFillText.call(this, tr, x, y);
    };
    proto.strokeText = function (text, x, y, maxWidth) {
      var tr = typeof text === 'string' ? translateCore(text, currentLang) : text;
      if (arguments.length >= 4) return origStrokeText.call(this, tr, x, y, maxWidth);
      return origStrokeText.call(this, tr, x, y);
    };
    proto.measureText = function (text) {
      var tr = typeof text === 'string' ? translateCore(text, currentLang) : text;
      return origMeasureText.call(this, tr);
    };
  }

  // Install canvas hook immediately and DOM hooks on DOMContentLoaded / ready
  installCanvasHook();
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        applyToDom();
        startDomObserver();
      });
    } else if (document.body) {
      applyToDom();
      startDomObserver();
    }
  }

  CS.I18n = {
    SUPPORTED: SUPPORTED,
    getLang: function () { return currentLang; },
    isEnglish: function () { return currentLang === 'en'; },
    isUkrainian: function () { return currentLang === 'uk'; },
    t: function (text, lang) { return translateCore(text, lang); },
    translate: function (text, lang) { return translateCore(text, lang); },
    setLang: function (lang, opts) {
      var next = lang === 'en' ? 'en' : 'uk';
      currentLang = next;
      if (opts && opts.persist !== false && CS.State && CS.State.saveSettings) {
        CS.State.saveSettings({ language: next });
      }
      if (CS.Menu && CS.Menu.renderAll) CS.Menu.renderAll();
      if (CS.UI && CS.UI.renderHud) CS.UI.renderHud();
      if (CS.UI && CS.UI.refreshOpenModals) CS.UI.refreshOpenModals();
      applyToDom();
      startDomObserver();
      return currentLang;
    },
    applyToDom: applyToDom,
    installHooks: function () {
      installCanvasHook();
      applyToDom();
      startDomObserver();
    },
  };
})(window.CinemaSim);
