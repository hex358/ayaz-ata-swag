// Every visible string lives here: kk / ru / en.
// Rules: short, warm, plain words; verb + object on buttons; no filler.

const S = {
  title: { ru: 'Аяз Ата', kk: 'Аяз Ата', en: 'Ayaz Ata' },
  subtitle: { ru: 'Новогодний спуск с Шымбулака', kk: 'Шымбұлақтан жаңажылдық түсу', en: 'A New Year’s run down Shymbulak' },
  play: { ru: 'Играть', kk: 'Ойнау', en: 'Play' },
  mode_story: { ru: 'Новогодняя ночь', kk: 'Жаңа жыл түні', en: 'New Year’s Night' },
  mode_story_d: { ru: 'Разнеси 5 подарков и успей к Медеу до полуночи', kk: '5 сыйлықты таратып, түн ортасына дейін Медеуге жет', en: 'Deliver 5 gifts and reach Medeu by midnight' },
  mode_three: { ru: '3 минуты', kk: 'Үш минут', en: 'Three minutes' },
  mode_three_d: { ru: 'Сколько очков успеешь за 3:00', kk: '3:00 ішінде қанша ұпай жинайсың', en: 'How many points can you get in 3:00' },
  mode_free: { ru: 'Свободное катание', kk: 'Еркін сырғанау', en: 'Free ride' },
  mode_free_d: { ru: 'Без часов: снег, трамплины и музыка', kk: 'Сағатсыз: қар, трамплин және музыка', en: 'No clock: snow, kickers and music' },
  music: { ru: 'Музыка', kk: 'Музыка', en: 'Music' },
  lang: { ru: 'Язык', kk: 'Тіл', en: 'Language' },
  records: { ru: 'Рекорды', kk: 'Рекордтар', en: 'Records' },
  no_records: { ru: 'Пока пусто. Первый спуск — твой.', kk: 'Әзірге бос. Алғашқы түсу — сенікі.', en: 'Empty so far. The first run is yours.' },
  pixels: { ru: 'Графика', kk: 'Графика', en: 'Graphics' },
  px_pixel: { ru: '8-бит', kk: '8-бит', en: '8-bit' },
  px_fine: { ru: 'Реализм', kk: 'Шынайы', en: 'Realistic' },
  sound: { ru: 'Звук', kk: 'Дыбыс', en: 'Sound' },
  vol_music: { ru: 'Музыка', kk: 'Музыка', en: 'Music' },
  vol_sfx: { ru: 'Звуки', kk: 'Дыбыстар', en: 'Effects' },
  tod: { ru: 'Время', kk: 'Уақыт', en: 'Time' },
  tod_day: { ru: 'день', kk: 'күндіз', en: 'day' },
  tod_evening: { ru: 'вечер', kk: 'кеш', en: 'evening' },
  tod_night: { ru: 'ночь', kk: 'түн', en: 'night' },
  on: { ru: 'вкл', kk: 'қосулы', en: 'on' },
  off: { ru: 'выкл', kk: 'өшірулі', en: 'off' },
  pause: { ru: 'Пауза', kk: 'Үзіліс', en: 'Paused' },
  resume: { ru: 'Продолжить', kk: 'Жалғастыру', en: 'Resume' },
  restart: { ru: 'Начать заново', kk: 'Қайта бастау', en: 'Restart' },
  menu: { ru: 'Главное меню', kk: 'Басты мәзір', en: 'Main menu' },
  finish_run: { ru: 'Закончить спуск', kk: 'Түсуді аяқтау', en: 'End the run' },
  back: { ru: 'Назад', kk: 'Артқа', en: 'Back' },
  controls_kb: { ru: '← → поворот · ПРОБЕЛ прыжок · в воздухе ← → ↑ ↓ трюки · SHIFT захват', kk: '← → бұрылу · ПРОБЕЛ секіру · ауада ← → ↑ ↓ трюктер · SHIFT ұстау', en: '← → steer · SPACE jump · in the air ← → ↑ ↓ tricks · SHIFT grab' },
  controls_touch: { ru: 'Держи слева или справа — поворот · свайп вверх — прыжок', kk: 'Сол не оң жақты бас — бұрылу · жоғары сырғыт — секіру', en: 'Hold left or right to steer · swipe up to jump' },

  // result
  result_win: { ru: 'Успел до полуночи!', kk: 'Түн ортасына дейін үлгердің!', en: 'Made it before midnight!' },
  result_late: { ru: 'Опоздал…', kk: 'Кешігіп қалдың…', en: 'Too late…' },
  result_late_d: { ru: 'Полночь пришла раньше. Ещё попытка?', kk: 'Түн ортасы ертерек келді. Тағы бір рет?', en: 'Midnight came first. One more go?' },
  result_three: { ru: 'Время вышло', kk: 'Уақыт бітті', en: 'Time’s up' },
  result_free: { ru: 'Хорошо покатались', kk: 'Жақсы сырғанадық', en: 'Nice ride' },
  stat_gifts: { ru: 'Подарки', kk: 'Сыйлықтар', en: 'Gifts' },
  stat_tangerines: { ru: 'Мандарины', kk: 'Мандариндер', en: 'Tangerines' },
  stat_score: { ru: 'Очки', kk: 'Ұпай', en: 'Score' },
  stat_best: { ru: 'Лучший трюк', kk: 'Үздік трюк', en: 'Best trick' },
  stat_time: { ru: 'Время', kk: 'Уақыт', en: 'Time' },
  stat_puppy: { ru: 'Бублик дома', kk: 'Бублик үйінде', en: 'Bublik is home' },
  again: { ru: 'Ещё раз', kk: 'Тағы бір рет', en: 'Ride again' },
  new_record: { ru: 'Новый рекорд!', kk: 'Жаңа рекорд!', en: 'New record!' },
  of: { ru: 'из', kk: '/', en: 'of' },

  // on-screen tutorial tips
  hint_steer: { ru: '← → или A D — поворот · ↑ — разгон', kk: '← → немесе A D — бұрылу · ↑ — үдеу', en: '← → or A D — steer · ↑ — tuck for speed' },
  hint_steer_touch: { ru: 'Держи палец слева или справа — поворот', kk: 'Сол не оң жақты басып тұр — бұрылу', en: 'Hold left or right to steer' },
  hint_jump: { ru: 'Пробел — прыжок. Держи — прыгнешь выше, отпусти у края трамплина', kk: 'ПРОБЕЛ — секіру. Ұстап тұр — биігірек, трамплин шетінде жібер', en: 'SPACE — jump. Hold to load, let go at the lip of a kicker' },
  hint_jump_touch: { ru: 'Свайп вверх — прыжок', kk: 'Жоғары сырғыт — секіру', en: 'Swipe up to jump' },
  hint_tricks: { ru: 'В воздухе: ← → вращение · ↑ ↓ сальто · Shift — захват. Отпусти перед приземлением', kk: 'Ауада: ← → айналу · ↑ ↓ сальто · Shift — ұстау. Қонар алдында жібер', en: 'In the air: ← → spin · ↑ ↓ flip · Shift grab. Let go before landing' },
  hint_tricks_touch: { ru: 'В воздухе: держи сторону — вращение, свайп — сальто, два пальца — захват', kk: 'Ауада: жақты бас — айналу, сырғыт — сальто, екі саусақ — ұстау', en: 'In the air: hold a side to spin, swipe to flip, two fingers to grab' },
  hint_house: { ru: 'Видишь тёплый луч? Сверни к дому и въезжай в дверь — там ждут подарок', kk: 'Жылы сәулені көрдің бе? Үйге бұрылып, есікке кір — сыйлық күтіп тұр', en: 'See the warm beam? Turn off to the house and ride into the door — a gift is due' },

  // world signs (\n = new line on the board)
  gate_start: { ru: 'СТАРТ · Талгарский перевал 3200 м', kk: 'СТАРТ · Талғар асуы 3200 м', en: 'START · Talgar Pass 3200 m' },
  gate_finish: { ru: 'МЕДЕУ', kk: 'МЕДЕУ', en: 'MEDEU' },
  gate_finish_shymbulak: { ru: 'МЕДЕУ', kk: 'МЕДЕУ', en: 'MEDEU' },
  gate_finish_burabay: { ru: 'ОЗЕРО БОРОВОЕ', kk: 'БУРАБАЙ КӨЛІ', en: 'LAKE BURABAY' },
  gate_finish_karaganda: { ru: 'ЦЕНТРАЛЬНЫЙ ПАРК', kk: 'ОРТАЛЫҚ САЯБАҚ', en: 'CENTRAL PARK' },
  gate_bur1: { ru: '«Сосновый бор»', kk: '«Қарағайлы орман»', en: '«Pine Wood»' },
  gate_bur2: { ru: '«Кокшетау»', kk: '«Көкшетау»', en: '«Kokshetau»' },
  gate_bur3: { ru: '«Окжетпес»', kk: '«Оқжетпес»', en: '«Okzhetpes»' },
  gate_kar1: { ru: '«Террикон»', kk: '«Террикон»', en: '«Terrikon»' },
  gate_kar2: { ru: '«Копёр»', kk: '«Копёр»', en: '«Headframe»' },
  gate_kar3: { ru: '«Шахтёрская слава»', kk: '«Кеншілер даңқы»', en: '«Miners’ Glory»' },
  map_shymbulak: { ru: 'Шымбулак', kk: 'Шымбұлақ', en: 'Shymbulak' },
  map_shymbulak_d: { ru: 'Талгарский перевал → Медеу, 6 км', kk: 'Талғар асуы → Медеу, 6 км', en: 'Talgar Pass → Medeu, 6 km' },
  map_burabay: { ru: 'Бурабай', kk: 'Бурабай', en: 'Burabay' },
  map_burabay_d: { ru: 'Сосны, скалы и замёрзшее озеро, 4 км', kk: 'Қарағай, жартас және мұзды көл, 4 км', en: 'Pines, granite and a frozen lake, 4 km' },
  map_karaganda: { ru: 'Караганда', kk: 'Қарағанды', en: 'Karaganda' },
  map_karaganda_d: { ru: 'Терриконы и копры, 3,6 км', kk: 'Террикондар мен копёрлар, 3,6 км', en: 'Spoil heaps and headframes, 3.6 km' },
  map: { ru: 'Трасса', kk: 'Трасса', en: 'Map' },
  place_shymbulak: { ru: 'на Шымбулаке', kk: 'Шымбұлақтағы', en: 'on Shymbulak' },
  place_burabay: { ru: 'в Бурабае', kk: 'Бурабайдағы', en: 'in Burabay' },
  place_karaganda: { ru: 'в Караганде', kk: 'Қарағандыдағы', en: 'in Karaganda' },
  lift_shymbulak: { ru: 'с гондолы', kk: 'Аспалы жолдан', en: 'from the gondola' },
  lift_burabay: { ru: 'с Окжетпеса', kk: 'Оқжетпестен', en: 'from Okzhetpes' },
  lift_karaganda: { ru: 'с копра', kk: 'Копёрден', en: 'from the headframe' },
  finish_shymbulak: { ru: 'До Медеу', kk: 'Медеу', en: 'Medeu' },
  finish_burabay: { ru: 'До озера', kk: 'Көл', en: 'The lake' },
  finish_karaganda: { ru: 'До парка', kk: 'Саябақ', en: 'The park' },
  gate_talgar: { ru: 'Трасса «Талгар»', kk: '«Талғар» трассасы', en: '«Talgar» run' },
  gate_aziada: { ru: 'Трасса «Азиада»', kk: '«Азиада» трассасы', en: '«Aziada» run' },
  // Shymbulak: real runs, stations and the gondola line (docs/MAPS.md §A)
  gate_professor: { ru: 'Трасса «Профессор»', kk: '«Профессор» трассасы', en: '«Professor» run' },
  gate_base: { ru: 'База Шымбулак · 2260 м', kk: 'Шымбұлақ базасы · 2260 м', en: 'Shymbulak base · 2260 m' },
  gate_gondola: { ru: 'Под канаткой → Медеу', kk: 'Аспалы жол астымен → Медеу', en: 'Under the gondola → Medeu' },
  sign_fork_pole: { ru: 'Поле чудес', kk: 'Ғажайыптар өрісі', en: 'Field of Miracles' },
  sign_fork_aziada: { ru: 'Азиада', kk: 'Азиада', en: 'Aziada' },
  sign_fork_truba: { ru: 'Труба', kk: 'Құбыр', en: 'The Pipe' },
  sign_midstation: { ru: 'Средняя станция\n2850 м', kk: 'Орта станция\n2850 м', en: 'Mid-station\n2850 m' },
  sign_hotel: { ru: 'Отель Шымбулак\n2260 м', kk: 'Шымбұлақ қонақүйі\n2260 м', en: 'Shymbulak Hotel\n2260 m' },
  sign_gondola_medeu: { ru: 'Гондола\nМедеу 4,5 км', kk: 'Гондола\nМедеу 4,5 км', en: 'Gondola\nMedeu 4.5 km' },
  sign_gully: { ru: 'Впереди овраг —\nлети!', kk: 'Алда сай —\nұш!', en: 'Gully ahead —\nfly!' },
  sign_bench: { ru: 'Пологий участок:\n↑ — разгон', kk: 'Тегіс жер:\n↑ — үдеу', en: 'Flat stretch:\n↑ — tuck' },
  sign_bench_touch: { ru: 'Пологий участок:\nедь прямо', kk: 'Тегіс жер:\nтүзу сырған', en: 'Flat stretch:\nride straight' },
  sign_karaganda: { ru: 'Қарағанды 0 км\nГде-где? В Караганде!', kk: 'Қарағанды 0 км\nГде-где? В Караганде!', en: 'Karaganda 0 km\nWhere? Karaganda!' },
  sign_shakhter: { ru: 'Шахтёр — Селтик\n2:0 · 2012', kk: 'Шахтёр — Селтик\n2:0 · 2012', en: 'Shakhter — Celtic\n2:0 · 2012' },
  sign_coal: { ru: 'Уголь Караганды\nс 1833 года', kk: 'Қарағанды көмірі\n1833 жылдан', en: 'Karaganda coal\nsince 1833' },
  sign_burabay: { ru: 'Бурабай —\nказахская Швейцария', kk: 'Бурабай —\nқазақтың Швейцариясы', en: 'Burabay —\nthe Kazakh Switzerland' },
  sign_okzhetpes: { ru: 'Окжетпес:\nстрела не долетит', kk: 'Оқжетпес:\nоқ жетпес биіктік', en: 'Okzhetpes:\nno arrow can reach it' },
  tv_greeting: { ru: 'С Новым\nгодом!', kk: 'Жаңа жыл\nқұтты болсын!', en: 'Happy\nNew Year!' },
  sign_medeu_works: { ru: 'Медеу: ремонт\nдо 2027', kk: 'Медеу: жөндеу\n2027 жылға дейін', en: 'Medeu: repairs\nuntil 2027' },
  tut_steer: { ru: '← →\nповорот', kk: '← →\nбұрылу', en: '← →\nsteer' },
  tut_steer_touch: { ru: 'Держи слева\nили справа', kk: 'Сол не оң\nжақты бас', en: 'Hold left\nor right' },
  tut_tangerine: { ru: 'Мандарины —\nочки', kk: 'Мандарин —\nұпай', en: 'Tangerines\n= points' },
  tut_jump: { ru: 'ПРОБЕЛ —\nпрыжок', kk: 'ПРОБЕЛ —\nсекіру', en: 'SPACE —\njump' },
  tut_jump_touch: { ru: 'Свайп вверх —\nпрыжок', kk: 'Жоғары сырғыт —\nсекіру', en: 'Swipe up —\njump' },
  tut_tricks: { ru: 'В воздухе:\n← → вращение\n↑ ↓ сальто', kk: 'Ауада:\n← → айналу\n↑ ↓ сальто', en: 'In the air:\n← → spin\n↑ ↓ flip' },
  tut_tricks_touch: { ru: 'В воздухе:\nдержи — вращение\nсвайп — сальто', kk: 'Ауада:\nбас — айналу\nсырғыт — сальто', en: 'In the air:\nhold — spin\nswipe — flip' },
  tut_house: { ru: 'Свет в окне —\nтам ждут подарок\nвъезжай в дверь', kk: 'Терезеде жарық —\nсыйлық күтіп тұр\nесікке кір', en: 'A lit window —\na gift is due\nride to the door' },
  house_apa: { ru: 'Дом Апы', kk: 'Апаның үйі', en: 'Apa’s house' },
  house_erzhan: { ru: 'Юрта Ержана', kk: 'Ержанның киіз үйі', en: 'Erzhan’s yurt' },
  house_miner: { ru: 'Шахтёр\nиз Караганды', kk: 'Қарағандылық\nкенші', en: 'Miner from\nKaraganda' },
  house_aigerim: { ru: 'Дом Айгерим', kk: 'Әйгерімнің үйі', en: 'Aigerim’s house' },
  house_nurlan: { ru: 'Юрта\nтренера Нурлана', kk: 'Жаттықтырушы\nНұрланның үйі', en: 'Coach Nurlan’s\nyurt' },

  // radio (Akshakar)
  akshakar: { ru: 'Акшакар', kk: 'Ақшақар', en: 'Akshakar' },
  radio_start: { ru: 'Аяз Ата, подарки в мешке, а до полуночи всего несколько минут! Едем вниз!', kk: 'Аяз Ата, сыйлықтар қапта, түн ортасына бірнеше минут қалды! Төмен қарай!', en: 'Ayaz Ata, the gifts are in the sack and midnight is only minutes away! Down we go!' },
  radio_puppy: { ru: 'Где-то на склоне бегает щенок Ержана. Видишь голубой свет — подбери!', kk: 'Беткейде Ержанның күшігі жүр. Көгілдір жарықты көрсең — алып ал!', en: 'Erzhan’s puppy is somewhere on the slope. See a blue light? Pick him up!' },
  radio_carrot: { ru: 'Снеговик у дома Айгерим потерял морковку. Она прямо впереди!', kk: 'Әйгерімнің үйі жанындағы аққала сәбізін жоғалтты. Ол дәл алда!', en: 'The snowman at Aigerim’s lost his carrot. It’s just ahead!' },
  radio_medeu: { ru: 'Медеу на ремонте, но в эту ночь каток наш! Зажжём его!', kk: 'Медеу жөндеуде, бірақ бүгін түнде мұз айдыны біздікі! Жарығын жағамыз!', en: 'Medeu is under repair, but tonight the rink is ours! Let’s light it up!' },
  radio_missed: { ru: 'Проехал дом! Ничего, следующий не пропусти.', kk: 'Үйден өтіп кеттің! Оқасы жоқ, келесісін жіберме.', en: 'You rode past a house! Don’t miss the next one.' },
  radio_finish_shymbulak: { ru: 'Медеу на ремонте, но в эту ночь каток наш! Зажжём его!', kk: 'Медеу жөндеуде, бірақ бүгін түнде мұз айдыны біздікі! Жарығын жағамыз!', en: 'Medeu is under repair, but tonight the rink is ours! Let’s light it up!' },
  radio_finish_burabay: { ru: 'Впереди озеро! Окжетпес уже видно — все ждут на льду.', kk: 'Алда көл! Оқжетпес көрініп тұр — бәрі мұз үстінде күтіп тұр.', en: 'The lake is ahead! Okzhetpes is in sight — everyone’s waiting on the ice.' },
  radio_finish_karaganda: { ru: 'Видишь красную звезду на копре? Парк сразу за ним!', kk: 'Копёрдегі қызыл жұлдызды көрдің бе? Саябақ соның артында!', en: 'See the red star on the headframe? The park is right behind it!' },
  radio_minute: { ru: 'Осталась минута!', kk: 'Бір минут қалды!', en: 'One minute left!' },

  // tricks & bonuses
  trick_spin180: { ru: 'Буран 180', kk: 'Боран 180', en: 'Buran 180' },
  trick_spin360: { ru: 'Буран 360', kk: 'Боран 360', en: 'Buran 360' },
  trick_spin540: { ru: 'Буран 540', kk: 'Боран 540', en: 'Buran 540' },
  trick_spin720: { ru: 'Тулпар 720', kk: 'Тұлпар 720', en: 'Tulpar 720' },
  trick_spin900: { ru: 'Тулпар 900', kk: 'Тұлпар 900', en: 'Tulpar 900' },
  trick_spin1080: { ru: 'Бешбармак 1080', kk: 'Бешбармақ 1080', en: 'Beshbarmak 1080' },
  trick_spinN: { ru: 'Буран {n}', kk: 'Боран {n}', en: 'Buran {n}' },
  trick_front: { ru: 'Баурсак-флип', kk: 'Бауырсақ-флип', en: 'Baursak Flip' },
  trick_back: { ru: 'Бэкфлип', kk: 'Бэкфлип', en: 'Backflip' },
  trick_double: { ru: '{x} ×{n}', kk: '{x} ×{n}', en: '{x} ×{n}' },
  trick_grab: { ru: 'Шапан-грэб', kk: 'Шапан-грэб', en: 'Shapan Grab' },
  trick_air: { ru: 'Полёт', kk: 'Ұшу', en: 'Big Air' },
  bonus_near: { ru: 'Впритирку!', kk: 'Сәл қалды!', en: 'Near miss!' },
  bonus_ring: { ru: 'Ускорение!', kk: 'Үдеу!', en: 'Boost!' },
  bonus_slalom: { ru: 'Слалом', kk: 'Слалом', en: 'Slalom' },
  bonus_poof: { ru: 'Пуф!', kk: 'Пуф!', en: 'Poof!' },
  clean: { ru: 'Чисто!', kk: 'Таза!', en: 'Clean!' },
  crash: { ru: 'Бух!', kk: 'Гүрс!', en: 'Oof!' },
  combo_lost: { ru: 'Комбо сгорело', kk: 'Комбо күйді', en: 'Combo lost' },
  quest_puppy_got: { ru: 'Бублик в мешке!', kk: 'Бублик қапта!', en: 'Bublik’s in the sack!' },
  quest_carrot_got: { ru: 'Морковка есть!', kk: 'Сәбіз табылды!', en: 'Got the carrot!' },
  deliver: { ru: 'Подарок доставлен', kk: 'Сыйлық жеткізілді', en: 'Gift delivered' },
  skip: { ru: 'ПРОБЕЛ — дальше', kk: 'ПРОБЕЛ — әрі қарай', en: 'SPACE — next' },
  skip_touch: { ru: 'Тап — дальше', kk: 'Түрт — әрі қарай', en: 'Tap — next' },
  midnight: { ru: 'С Новым годом!', kk: 'Жаңа жыл құтты болсын!', en: 'Happy New Year!' },
  go: { ru: 'Поехали!', kk: 'Кеттік!', en: 'Go!' },

  // NPC names
  npc_apa: { ru: 'Апа', kk: 'Апа', en: 'Apa' },
  npc_erzhan: { ru: 'Ержан', kk: 'Ержан', en: 'Erzhan' },
  npc_miner: { ru: 'Серик-ага, шахтёр', kk: 'Серік аға, кенші', en: 'Serik, a miner' },
  npc_aigerim: { ru: 'Айгерим', kk: 'Әйгерім', en: 'Aigerim' },
  npc_nurlan: { ru: 'Тренер Нурлан', kk: 'Жаттықтырушы Нұрлан', en: 'Coach Nurlan' },

  // arches (қақпа): 60 levels over the run, the «60 арок» mode
  mode_arches: { ru: '60 арок', kk: '60 қақпа', en: '60 Arches' },
  mode_arches_d: { ru: 'Каждая арка — уровень. Промахнулся — мягко вернёшься к прошлой', kk: 'Әр қақпа — бір деңгей. Өтпей қалсаң, алдыңғысына жайлап ораласың', en: 'Every arch is a level. Miss one and you glide back to the last' },
  arch_level: { ru: 'Уровень {n} / {N}', kk: 'Деңгей {n} / {N}', en: 'Level {n} / {N}' },
  arch_missed: { ru: 'Мимо арки', kk: 'Өтіп кеттің', en: 'Missed the arch' },
  arch_retry: { ru: 'Мимо! Ещё разок', kk: 'Өтіп кеттің! Тағы бір рет', en: 'Missed! One more go' },
  arch_quick: { ru: 'быстро!', kk: 'жылдам!', en: 'quick!' },
  arch_saved: { ru: 'Сохранено — в следующий раз можно отсюда', kk: 'Сақталды — келесі жолы осы жерден', en: 'Saved — next time you can start here' },
  arch_start: { ru: 'Старт: уровень {n}', kk: 'Бастау: {n}-деңгей', en: 'Start: level {n}' },
  stat_arches: { ru: 'Арки', kk: 'Қақпа', en: 'Arches' },
  stat_level: { ru: 'Уровень', kk: 'Деңгей', en: 'Level' },
  stat_retries: { ru: 'Повторы', kk: 'Қайталау', en: 'Retries' },
  stat_quick: { ru: 'Быстрые уровни', kk: 'Жылдам деңгейлер', en: 'Quick levels' },
  result_arches: { ru: 'Все 60 арок!', kk: 'Барлық 60 қақпа!', en: 'All 60 arches!' },
  result_arches_d: { ru: 'Медеу встречает тебя огнями', kk: 'Медеу сені шамдарымен қарсы алды', en: 'Medeu greets you with its lights' },
};

// Dialogue inside the houses: arrays of lines
const D = {
  apa: {
    ru: ['Аяз Ата, қош келдің! Внуки уже спят — положу подарок под ёлку.', 'Возьми баурсаки в дорогу, ещё тёплые!'],
    kk: ['Аяз Ата, қош келдің! Немерелер ұйықтап қалды — сыйлықты шыршаның түбіне қоямын.', 'Жолға бауырсақ ал, әлі жылы!'],
    en: ['Ayaz Ata, welcome! The grandkids are asleep — I’ll put the gift under the tree.', 'Take some baursaks for the road, they’re still warm!'],
  },
  erzhan: {
    ru: ['Ура, подарок! Только… мой щенок Бублик убежал вниз по склону!', 'Найдёшь — привези на каток Медеу. Мы будем там в полночь!'],
    kk: ['Уа, сыйлық! Бірақ… күшігім Бублик беткейден төмен қашып кетті!', 'Тапсаң — Медеу мұз айдынына әкел. Біз түн ортасында сонда боламыз!'],
    en: ['Yay, a gift! But… my puppy Bublik ran off down the slope!', 'If you find him, bring him to the Medeu rink. We’ll be there at midnight!'],
  },
  miner: {
    ru: ['О, Аяз Ата! Откуда я? Где-где — в Караганде! У нас терриконы, у вас горы.', 'Под землёй к темноте привык, но с гирляндой веселее. Рахмет!'],
    kk: ['О, Аяз Ата! Қайданмын дейсің бе? Где-где — в Караганде! Бізде террикон, сізде тау.', 'Жер астында қараңғыға үйрендім, бірақ гирляндамен көңілдірек. Рақмет!'],
    en: ['Oh, Ayaz Ata! Where am I from? Karaganda, where else! We have spoil heaps, you have mountains.', 'Underground I got used to the dark, but a garland is more fun. Rakhmet!'],
  },
  aigerim: {
    ru: ['Подарок! А наш снеговик грустит — у него нет носа.'],
    kk: ['Сыйлық! Ал біздің аққала мұңайып тұр — мұрны жоқ.'],
    en: ['A gift! But our snowman is sad — he has no nose.'],
  },
  aigerim_carrot: {
    ru: ['Морковка! Теперь он самый красивый снеговик {place}!'],
    kk: ['Сәбіз! Енді ол {place} ең әдемі аққала!'],
    en: ['A carrot! Now he’s the handsomest snowman {place}!'],
  },
  aigerim_nocarrot: {
    ru: ['Ничего, завтра найдём ему морковку.'],
    kk: ['Оқасы жоқ, ертең сәбіз табамыз.'],
    en: ['Never mind, we’ll find him a carrot tomorrow.'],
  },
  nurlan: {
    ru: ['Видел твои прыжки {lift}! Лучший трюк за вечер.', '{finish} рукой подать — жми, Аяз Ата!'],
    kk: ['{lift} секірістеріңді көрдім! Кештің ең үздік трюгі.', '{finish} жақын қалды — қарқын бер, Аяз Ата!'],
    en: ['Saw your jumps {lift}! Best trick of the night.', '{finish}’s close — go for it, Ayaz Ata!'],
  },
  finish_puppy: {
    ru: ['Бублик! Ты нашёл его! Рахмет, Аяз Ата!'],
    kk: ['Бублик! Тауып алдың ба! Рақмет, Аяз Ата!'],
    en: ['Bublik! You found him! Rakhmet, Ayaz Ata!'],
  },
};

const LANGS = ['kk', 'ru', 'en'];
let lang = localStorage.getItem('aa_lang') || (/^kk/i.test(navigator.language) ? 'kk' : /^en/i.test(navigator.language) ? 'en' : 'ru');
const listeners = new Set();
let touchMode = false;

export function setTouchMode(v) { touchMode = v; }
export function getLang() { return lang; }
export function langs() { return LANGS; }
export function setLang(l) {
  if (!LANGS.includes(l)) return;
  lang = l; localStorage.setItem('aa_lang', l);
  document.documentElement.lang = l;
  for (const f of listeners) f(l);
}
export function onLang(f) { listeners.add(f); return () => listeners.delete(f); }

export function t(key) {
  if (touchMode && S[key + '_touch']) return S[key + '_touch'][lang];
  const e = S[key];
  if (!e) return key;
  return e[lang] ?? e.ru;
}
export function lines(key) {
  const e = D[key];
  if (!e) return [];
  return e[lang] ?? e.ru;
}
