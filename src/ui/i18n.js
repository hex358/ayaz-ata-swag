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

// Side quests (docs/FEATURES.md §B): names, hooks, payoffs, result lines
const Q = {
  quests: { ru: 'Квесты', kk: 'Тапсырмалар', en: 'Quests' },
  q_golden: { ru: 'Золотые мандарины', kk: 'Алтын мандарин', en: 'Golden tangerines' },
  q_coal: { ru: 'Уголь для шахтёра', kk: 'Көмір', en: 'Coal for the miner' },
  q_stones: { ru: 'Камни легенды', kk: 'Аңыз тастары', en: 'Legend stones' },
  q_lanterns: { ru: 'Тропа света', kk: 'Жарық жолы', en: 'Path of light' },
  q_race: { ru: 'Гонка', kk: 'Жарыс', en: 'The race' },
  q_slalom: { ru: 'Мастер слалома', kk: 'Слалом шебері', en: 'Slalom master' },
  q_photo: { ru: 'Фотограф', kk: 'Фотограф', en: 'Photographer' },
  q_kids: { ru: 'Дети просят', kk: 'Балалар сұрайды', en: 'The kids ask' },
  q_tea: { ru: 'Горячий чай', kk: 'Ыстық шай', en: 'Hot tea' },
  q_puppy: { ru: 'Бублик', kk: 'Бублик', en: 'Bublik' },
  q_carrot: { ru: 'Морковка снеговика', kk: 'Аққаланың сәбізі', en: 'The snowman’s carrot' },
  q_missed: { ru: 'Проехал мимо', kk: 'Өтіп кеттің', en: 'Rode past it' },
  q_m: { ru: 'м', kk: 'м', en: 'm' },
  q_sec: { ru: 'с', kk: 'с', en: 's' },
  q_puppy_line_no: { ru: 'Бублик остался на горе', kk: 'Бублик тауда қалды', en: 'Bublik stayed on the mountain' },
  q_carrot_line_ok: { ru: 'У снеговика снова нос', kk: 'Аққалаға мұрны қайтты', en: 'The snowman has his nose back' },
  q_carrot_line_no: { ru: 'Снеговик без носа', kk: 'Аққала мұрынсыз қалды', en: 'The snowman has no nose' },

  // characters
  who_zhanar: { ru: 'Жылдам Жанар', kk: 'Жылдам Жанар', en: 'Speedy Zhanar' },
  who_kids: { ru: 'Ерке и Мейир', kk: 'Ерке мен Мейір', en: 'Erke and Meyir' },
  who_tea_shymbulak: { ru: 'Болат, оператор гондолы', kk: 'Болат, аспалы жол операторы', en: 'Bolat, the gondola operator' },
  who_tea_burabay: { ru: 'Бекзат, лесник', kk: 'Бекзат, орманшы', en: 'Bekzat, the forest ranger' },
  who_tea_karaganda: { ru: 'Ерлан, сторож копра', kk: 'Ерлан, копёр күзетшісі', en: 'Erlan, the headframe watchman' },
  who_tea_short_shymbulak: { ru: 'Болат', kk: 'Болат', en: 'Bolat' },
  who_tea_short_burabay: { ru: 'Бекзат', kk: 'Бекзат', en: 'Bekzat' },
  who_tea_short_karaganda: { ru: 'Ерлан', kk: 'Ерлан', en: 'Erlan' },
  who_tea_hook_shymbulak: { ru: 'Болат у гондолы', kk: 'Гондоладағы Болат', en: 'Bolat at the gondola' },
  who_tea_hook_burabay: { ru: 'Лесник Бекзат', kk: 'Орманшы Бекзат', en: 'Bekzat the ranger' },
  who_tea_hook_karaganda: { ru: 'Сторож копра Ерлан', kk: 'Копёр күзетшісі Ерлан', en: 'Erlan the watchman' },

  // the hunt
  q_golden_hook: { ru: 'Аяз Ата, на горе спрятаны пять золотых мандаринов: высоко над трамплином, у острова, у самого края. Найдёшь все — перед финишем загорится золотая арка!', kk: 'Аяз Ата, тауда бес алтын мандарин жасырулы: трамплин үстінде, арал жанында, жиекте. Бәрін тапсаң — мәре алдында алтын қақпа жанады!', en: 'Ayaz Ata, five golden tangerines are hidden on the mountain: high over a kicker, by an island, right at the edge. Find them all and a golden arch lights up before the finish!' },
  q_coal_hook: { ru: 'У Серик-аги погасла печка, а угля нет! Сурки выкопали у своих норок три куска — подбери по пути.', kk: 'Серік ағаның пеші сөнді, көмір жоқ! Суырлар інінің жанынан үш кесек көмір қазып шығарды — жолай ала кет.', en: 'Serik’s stove went out and there’s no coal! The marmots dug up three lumps by their burrows — grab them on the way.' },
  q_stones_hook: { ru: 'Говорят, в новогоднюю ночь у Окжетпеса светятся три камня легенды. Коснись всех трёх — и у озера зажжётся арка.', kk: 'Аңыз бойынша, жаңа жыл түні Оқжетпес маңында үш тас жарқырайды. Үшеуіне де тиіп өтсең — көл жағасында қақпа жанады.', en: 'They say on New Year’s night three legend stones glow near Okzhetpes. Touch all three and an arch lights up by the lake.' },
  q_golden_got: { ru: 'Золотой мандарин {n}/{N}', kk: 'Алтын мандарин {n}/{N}', en: 'Golden tangerine {n}/{N}' },
  q_coal_got: { ru: 'Уголь {n}/{N}', kk: 'Көмір {n}/{N}', en: 'Coal {n}/{N}' },
  q_stones_got: { ru: 'Камень легенды {n}/{N}', kk: 'Аңыз тасы {n}/{N}', en: 'Legend stone {n}/{N}' },
  q_golden_done: { ru: 'Все пять! Золотая арка перед финишем уже горит — проезжай под ней!', kk: 'Бесеуі де табылды! Мәре алдындағы алтын қақпа жанып тұр — астынан өт!', en: 'All five! The golden arch before the finish is lit — ride under it!' },
  q_coal_done: { ru: 'Три куска! Печка снова греет. А у финиша я зажёг для тебя арку, Аяз Ата!', kk: 'Үш кесек! Пеш қайта жылытты. Мәре алдында саған қақпа жағып қойдым, Аяз Ата!', en: 'Three lumps! The stove’s warm again. I lit an arch for you before the finish, Ayaz Ata!' },
  q_stones_done: { ru: 'Три камня проснулись! Арка легенды у озера горит.', kk: 'Үш тас оянды! Көл жағасындағы аңыз қақпасы жанып тұр.', en: 'All three stones are awake! The legend arch by the lake is lit.' },
  gate_golden: { ru: 'ЗОЛОТАЯ АРКА', kk: 'АЛТЫН ҚАҚПА', en: 'GOLDEN ARCH' },
  gate_coal: { ru: 'АРКА ШАХТЁРОВ', kk: 'КЕНШІЛЕР ҚАҚПАСЫ', en: 'MINERS’ ARCH' },
  gate_stones: { ru: 'АРКА ЛЕГЕНДЫ', kk: 'АҢЫЗ ҚАҚПАСЫ', en: 'LEGEND ARCH' },
  q_gate_pass: { ru: 'Арка твоя!', kk: 'Қақпа сенікі!', en: 'The arch is yours!' },
  q_gate_dark: { ru: 'Арка не горит: найдено {n} из {N}', kk: 'Қақпа жанбады: {N} ішінен {n} табылды', en: 'The arch is dark: {n} of {N} found' },
  q_hunt_line_done: { ru: 'Все найдены, арка зажглась', kk: 'Бәрі табылды, қақпа жанды', en: 'All found, the arch lit up' },
  q_hunt_line_part: { ru: 'Найдено {n} из {N}', kk: '{N} ішінен {n} табылды', en: 'Found {n} of {N}' },

  // path of light
  q_lanterns_hook: { ru: 'Ветер задул фонари на трассе! Проезжай рядом — они загорятся от твоего волшебства. Не пропусти ни одного!', kk: 'Жел трассадағы шамдарды сөндіріп кетті! Жанынан өтсең — сиқырыңнан жанады. Біреуін де жіберме!', en: 'The wind blew out the lanterns on the run! Ride close and your magic lights them. Don’t skip a single one!' },
  q_lanterns_done: { ru: 'Тропа света горит!', kk: 'Жарық жолы жанды!', en: 'The path is ablaze!' },
  q_lanterns_done_say: { ru: 'Как красиво! Теперь всем видно дорогу вниз.', kk: 'Қандай әдемі! Енді бәріне төменге жол көрінеді.', en: 'How beautiful! Now everyone can see the way down.' },
  q_lanterns_fail: { ru: 'Один фонарь остался тёмным', kk: 'Бір шам қараңғы қалды', en: 'One lantern stayed dark' },
  q_lanterns_line_done: { ru: 'Все восемь фонарей горят', kk: 'Сегіз шам да жанды', en: 'All eight lanterns lit' },
  q_lanterns_line_fail: { ru: 'Один фонарь остался тёмным', kk: 'Бір шам қараңғы қалды', en: 'One lantern stayed dark' },

  // the race
  q_race_hook: { ru: 'Эй, Аяз Ата! На лыжах — в твои-то годы? Спорим, я первой буду у следующей арки? Заезжай в круг — и погнали!', kk: 'Әй, Аяз Ата! Осы жасыңда шаңғымен бе? Келесі қақпаға мен бірінші жетемін! Шеңберге кір — кеттік!', en: 'Hey, Ayaz Ata! Skiing, at your age? Bet I reach the next arch first! Ride into the circle and we go!' },
  q_race_start: { ru: 'Гонка!', kk: 'Жарыс!', en: 'Race!' },
  q_race_cut_say: { ru: 'А я знаю короткую дорожку! Пока-пока!', kk: 'Мен төте жолды білемін! Сау бол!', en: 'I know a shortcut! Bye-bye!' },
  q_race_win_say: { ru: 'Ого! Ты правда быстрый, Аяз Ата! Реванш — в следующем году!', kk: 'Ойпырмай! Шынымен жылдамсың, Аяз Ата! Келесі жылы тағы жарысамыз!', en: 'Whoa! You really are fast, Ayaz Ata! Rematch next year!' },
  q_race_lose_say: { ru: 'Ха! Медленно, ата! Спеши к своим подаркам!', kk: 'Ха! Баяусың, ата! Сыйлықтарыңа асық!', en: 'Ha! Too slow, grandpa! Hurry to your gifts!' },
  q_race_win: { ru: 'Победа!', kk: 'Жеңіс!', en: 'You won!' },
  q_race_lose: { ru: 'Жанар первая', kk: 'Жанар озып кетті', en: 'Zhanar wins' },
  race_finish: { ru: 'ФИНИШ ГОНКИ', kk: 'ЖАРЫС МӘРЕСІ', en: 'RACE FINISH' },
  q_race_line_done: { ru: 'Обогнал Жылдам Жанар', kk: 'Жылдам Жанарды озып кеттің', en: 'Beat Speedy Zhanar' },
  q_race_line_fail: { ru: 'Жанар была быстрее', kk: 'Жанар жылдамырақ болды', en: 'Zhanar was faster' },

  // slalom
  q_slalom_hook: { ru: 'Аяз Ата! Мои ученики говорят, что ты не пройдёшь слалом. Восемь ворот, секундомер готов — въезжай в круг!', kk: 'Аяз Ата! Шәкірттерім сен слаломнан өте алмайсың дейді. Сегіз қақпа, секундомер дайын — шеңберге кір!', en: 'Ayaz Ata! My students say you can’t ski a slalom. Eight gates, stopwatch ready — ride into the circle!' },
  q_slalom_start: { ru: 'Слалом: 8 ворот', kk: 'Слалом: 8 қақпа', en: 'Slalom: 8 gates' },
  q_slalom_miss_say: { ru: 'Ой-бай, ворота мимо! Ничего, в другой раз.', kk: 'Ойбай, қақпаны жіберіп алдың! Оқасы жоқ, келесі жолы.', en: 'Oops, you missed a gate! Next time.' },
  q_slalom_miss: { ru: 'Ворота пропущены', kk: 'Қақпа өтіп кетті', en: 'Missed a gate' },
  q_slalom_done_say: { ru: 'Вот это ход! Ученики, смотрите на Аяз Ата!', kk: 'Міне, нағыз шебер! Шәкірттер, Аяз Атаға қараңдар!', en: 'Now that’s skiing! Students, watch Ayaz Ata!' },
  medal_gold: { ru: 'Золото', kk: 'Алтын', en: 'Gold' },
  medal_silver: { ru: 'Серебро', kk: 'Күміс', en: 'Silver' },
  medal_bronze: { ru: 'Бронза', kk: 'Қола', en: 'Bronze' },
  q_slalom_line_done: { ru: 'Медаль: {medal}, {time} с', kk: 'Медаль: {medal}, {time} с', en: 'Medal: {medal}, {time} s' },
  q_slalom_line_fail: { ru: 'Ворота пропущены', kk: 'Қақпа өтіп кетті', en: 'Missed a gate' },

  // photographer
  q_photo_hook: { ru: 'Балам, мои внуки в городе ни разу не видели гор! Сфотографируй три вида — штативы стоят у края трассы. Заезжай в круг, у штатива жми F.', kk: 'Балам, қаладағы немерелерім тауды бір рет те көрмеген! Үш көріністі суретке түсір — штативтер трасса шетінде. Шеңберге кір, штатив жанында F бас.', en: 'Dear, my grandchildren in the city have never seen the mountains! Take three pictures — the tripods stand at the edge of the run. Ride into the circle, press F at a tripod.' },
  q_photo_hook_touch: { ru: 'Балам, мои внуки в городе ни разу не видели гор! Сфотографируй три вида — штативы стоят у края трассы. Заезжай в круг, у штатива нажми на камеру.', kk: 'Балам, қаладағы немерелерім тауды бір рет те көрмеген! Үш көріністі суретке түсір — штативтер трасса шетінде. Шеңберге кір, штатив жанында камераны бас.', en: 'Dear, my grandchildren in the city have never seen the mountains! Take three pictures — the tripods stand at the edge of the run. Ride into the circle, tap the camera at a tripod.' },
  q_photo_start: { ru: 'Фото: ищи штативы у края', kk: 'Фото: шеттегі штативтерді тап', en: 'Photo: find the tripods at the edge' },
  q_photo_got: { ru: 'Снимок {n}/{N}', kk: 'Сурет {n}/{N}', en: 'Photo {n}/{N}' },
  q_photo_done: { ru: 'Три снимка!', kk: 'Үш сурет!', en: 'Three photos!' },
  q_photo_done_say: { ru: 'Рахмет, балам! Внуки повесят их над кроватью.', kk: 'Рақмет, балам! Немерелерім оларды төсегінің үстіне іледі.', en: 'Rakhmet, dear! The grandchildren will hang them over their beds.' },
  q_photo_fail: { ru: 'Один вид остался без снимка', kk: 'Бір көрініс суретсіз қалды', en: 'One view went unshot' },
  q_photo_line_done: { ru: 'Три снимка для внуков Апы', kk: 'Апаның немерелеріне үш сурет', en: 'Three photos for Apa’s grandchildren' },
  q_photo_line_part: { ru: 'Снимков: {n} из {N}', kk: 'Сурет: {N} ішінен {n}', en: 'Photos: {n} of {N}' },
  view_shymbulak_1: { ru: 'Талгарский перевал', kk: 'Талғар асуы', en: 'Talgar Pass' },
  view_shymbulak_2: { ru: 'Чаша Шымбулака', kk: 'Шымбұлақ шарасы', en: 'Shymbulak bowl' },
  view_shymbulak_3: { ru: 'Заилийский Алатау', kk: 'Іле Алатауы', en: 'Ile Alatau' },
  view_burabay_1: { ru: 'Сосновый бор', kk: 'Қарағайлы орман', en: 'Pine wood' },
  view_burabay_2: { ru: 'Кокшетау', kk: 'Көкшетау', en: 'Kokshetau' },
  view_burabay_3: { ru: 'Небо Бурабая', kk: 'Бурабай аспаны', en: 'Burabay sky' },
  view_karaganda_1: { ru: 'Терриконы', kk: 'Террикондар', en: 'Spoil heaps' },
  view_karaganda_2: { ru: 'Копёр', kk: 'Копёр', en: 'Headframe' },
  view_karaganda_3: { ru: 'Огни Караганды', kk: 'Қарағанды шамдары', en: 'Karaganda lights' },
  view_free_1: { ru: 'Вечерний склон', kk: 'Кешкі беткей', en: 'Evening slope' },
  view_free_2: { ru: 'Ели в снегу', kk: 'Қардағы шыршалар', en: 'Snowy firs' },
  view_free_3: { ru: 'Долина внизу', kk: 'Төмендегі аңғар', en: 'The valley below' },

  // the kids
  q_kids_hook_back: { ru: 'Ерке: Аяз Ата не сделает бэкфлип! — Мейир: Сделает! Спорим? Аяз Ата, заезжай в круг и прыгай с трамплина!', kk: 'Ерке: Аяз Ата бэкфлип жасай алмайды! — Мейір: Жасайды! Бәстесеміз бе? Аяз Ата, шеңберге кіріп, трамплиннен секір!', en: 'Erke: Ayaz Ata can’t do a backflip! — Meyir: He can! Wanna bet? Ayaz Ata, ride into the circle and hit the kicker!' },
  q_kids_hook_spin360: { ru: 'Ерке: Спорим, Аяз Ата не крутанёт Буран 360? — Мейир: Ещё как крутанёт! Аяз Ата, заезжай в круг!', kk: 'Ерке: Аяз Ата Боран 360 жасай алмайды! — Мейір: Жасайды! Аяз Ата, шеңберге кір!', en: 'Erke: Bet Ayaz Ata can’t spin a Buran 360! — Meyir: Sure he can! Ayaz Ata, ride into the circle!' },
  q_kids_hook_spin720: { ru: 'Ерке: Тулпар 720? Аяз Ата? Никогда! — Мейир: Смотри и учись! Аяз Ата, заезжай в круг!', kk: 'Ерке: Тұлпар 720? Аяз Ата ма? Ешқашан! — Мейір: Қарап тұр! Аяз Ата, шеңберге кір!', en: 'Erke: Tulpar 720? Ayaz Ata? Never! — Meyir: Watch and learn! Ayaz Ata, ride into the circle!' },
  q_kids_req_back: { ru: 'Покажи бэкфлип! В воздухе ↓', kk: 'Бэкфлип көрсет! Ауада ↓', en: 'Show a backflip! In the air ↓' },
  q_kids_req_back_touch: { ru: 'Покажи бэкфлип! В воздухе свайп вниз', kk: 'Бэкфлип көрсет! Ауада төмен сырғыт', en: 'Show a backflip! Swipe down in the air' },
  q_kids_req_spin360: { ru: 'Покажи Буран 360! В воздухе ← или →', kk: 'Боран 360 көрсет! Ауада ← не →', en: 'Show a Buran 360! In the air ← or →' },
  q_kids_req_spin360_touch: { ru: 'Покажи Буран 360! В воздухе держи сторону', kk: 'Боран 360 көрсет! Ауада бір жақты бас', en: 'Show a Buran 360! Hold a side in the air' },
  q_kids_req_spin720: { ru: 'Покажи Тулпар 720! В воздухе ← или →', kk: 'Тұлпар 720 көрсет! Ауада ← не →', en: 'Show a Tulpar 720! In the air ← or →' },
  q_kids_req_spin720_touch: { ru: 'Покажи Тулпар 720! В воздухе держи сторону', kk: 'Тұлпар 720 көрсет! Ауада бір жақты бас', en: 'Show a Tulpar 720! Hold a side in the air' },
  q_kids_win_say: { ru: 'Ерке: Ура-а! Мейир, ты выиграл! — Мейир: Я же говорил! Шапки вверх!', kk: 'Ерке: Уа-а! Мейір, сен ұттың! — Мейір: Айттым ғой! Бөріктерді лақтыр!', en: 'Erke: Yaaay! Meyir, you win! — Meyir: Told you! Hats in the air!' },
  q_kids_lose_say: { ru: 'Ерке: Эх… Ладно, Аяз Ата, в следующем году!', kk: 'Ерке: Әттең… Жарайды, Аяз Ата, келесі жылы!', en: 'Erke: Aww… Fine, Ayaz Ata, next year!' },
  q_kids_win: { ru: 'Дети в восторге!', kk: 'Балалар қуанды!', en: 'The kids cheer!' },
  q_kids_lose: { ru: 'Спор проигран', kk: 'Бәс ұтылды', en: 'Bet lost' },
  q_kids_line_done: { ru: 'Дети подбросили шапки', kk: 'Балалар бөріктерін лақтырды', en: 'The kids threw their hats' },
  q_kids_line_fail: { ru: 'Спор проигран', kk: 'Бәс ұтылды', en: 'Bet lost' },

  // hot tea
  q_tea_hook: { ru: '{who} всю ночь мёрзнет на ветру и мечтает о горячем чае. Заезжай в круг за термосом — и вези, пока не остыл!', kk: '{who} түні бойы желде тоңып тұр, ыстық шай армандайды. Шеңберге кіріп термосты ал — суымай тұрғанда жеткіз!', en: '{who} has been freezing in the wind all night and dreams of hot tea. Ride into the circle for the thermos and bring it before it cools!' },
  q_tea_start: { ru: 'Чай горячий — спеши!', kk: 'Шай ыстық — асық!', en: 'The tea’s hot — hurry!' },
  q_tea_done_say: { ru: 'Ух, горячий! Рахмет, Аяз Ата! Я открыл тебе экспресс-линию — жми по синим стрелкам!', kk: 'Уһ, ыстық! Рақмет, Аяз Ата! Саған экспресс-жол аштым — көк жебелермен зымыра!', en: 'Ooh, it’s hot! Rakhmet, Ayaz Ata! I opened the express line for you — ride the blue arrows!' },
  q_tea_done: { ru: 'Чай доставлен!', kk: 'Шай жетті!', en: 'Tea delivered!' },
  q_tea_cold: { ru: 'Чай остыл…', kk: 'Шай суып қалды…', en: 'The tea went cold…' },
  q_tea_cold_say: { ru: 'Эх, остыл чай… В следующий раз быстрее!', kk: 'Әттең, шай суыпты… Келесі жолы жылдамырақ!', en: 'Oh, the tea went cold… Faster next time!' },
  q_express: { ru: 'Экспресс-линия открыта!', kk: 'Экспресс-жол ашылды!', en: 'Express line open!' },
  q_tea_line_done: { ru: '{who} согрелся, экспресс-линия открыта', kk: '{who} жылынды, экспресс-жол ашылды', en: '{who} warmed up, express line opened' },
  q_tea_line_fail: { ru: 'Чай остыл', kk: 'Шай суып қалды', en: 'The tea went cold' },
};
Object.assign(S, Q);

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
