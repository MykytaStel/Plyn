/**
 * Українські тексти інтерфейсу — джерело правди для форми словника.
 * Кожен ключ тут має бути і в en.ts (це перевіряє TypeScript).
 */
export const uk = {
  common: {
    untitled: 'Без назви',
    cancel: 'Скасувати',
    minutesApprox: '~{minutes} хв',
    cards: {
      one: '{count} картка',
      few: '{count} картки',
      many: '{count} карток',
      other: '{count} картки'
    },
    texts: {
      one: '{count} текст',
      few: '{count} тексти',
      many: '{count} текстів',
      other: '{count} тексту'
    },
    thoughts: {
      one: '{count} думку',
      few: '{count} думки',
      many: '{count} думок',
      other: '{count} думки'
    }
  },
  meta: {
    title: 'Plyn — спокійне читання картками',
    description: 'Веб-застосунок для читання тексту короткими картками без втоми очей та перевантаження.'
  },
  sample: {
    title: 'Знайомство з Plyn',
    text: `Коли перед очима відкривається довга «стіна тексту», мозок часто втомлюється ще до першого абзацу. Погляд зісковзує на сусідній рядок, і доводиться перечитувати одне й те саме речення по три рази.

Plyn прибирає це перевантаження. Замість нескінченного полотна ти бачиш лише одну коротку думку за раз — у спокійній рамці та з чіткими межами.

Свайпай вгору на iPhone або натискай Пробіл чи стрілки на MacBook, щоб рухатися далі. Зверху кожної картки є м’який рядок попереднього контексту, щоб ти не втрачав нитку розповіді.

У налаштуваннях спробуй готові пресети в 1 тап («Дислексія», «Втомлені очі», «Книга») та офлайн коричневий шум. А якщо під час читання вирине стороння думка — натисни лампочку (клавіша N), щоб запаркувати її й читати далі.

Подвійний тап по будь-якому складному слову тихо озвучить його вголос. Також можна імпортувати .pdf, .epub, .fb2, .txt, .md або статті за посиланням.`
  },
  library: {
    update: {
      ready: 'Є нова версія Plyn. Вона відкриється наступного разу, коли ти зайдеш.',
      apply: 'Оновити зараз'
    },
    mainLabel: 'Ввід тексту та бібліотека',
    thoughtsLabel: 'Парковка думок',
    thoughtsHint: 'Запарковані думки',
    sessionThoughts: {
      one: '{count} думка з цього читання',
      few: '{count} думки з цього читання',
      many: '{count} думок з цього читання',
      other: '{count} думки з цього читання'
    },
    sessionThoughtsView: 'Переглянути',
    helpLabel: 'Як користуватися Plyn',
    helpHint: 'Швидкий старт',
    heroTitle: 'Читай у своєму ритмі',
    heroText: 'Встав текст, посилання на статтю або файл .pdf / .epub — Plyn розіб’є все на короткі картки.',
    microStartLabel: 'Легкий старт',
    microStartAction: 'Почитати 5 карток',
    collapseEditor: 'Згорнути форму додавання',
    expandEditor: 'Додати текст, .pdf, .epub або URL',
    urlLoad: 'Завантажити',
    urlLabel: 'Посилання на статтю',
    titleLabel: 'Назва тексту (необов’язково)',
    titlePlaceholder: 'Наприклад: Розділ 3',
    textLabel: 'Текст для читання',
    textPlaceholder: 'Встав сюди статтю, конспект або розділ книги...',
    fromClipboard: 'З буфера',
    fromFile: 'З файлу',
    filePickerLabel: 'З файлу: TXT, MD, HTML, DOCX, RTF, EPUB, FB2, PDF',
    fromUrl: 'За URL',
    sample: 'Приклад',
    characters: {
      one: '{count} символ',
      few: '{count} символи',
      many: '{count} символів',
      other: '{count} символу'
    },
    start: 'Почати читання',
    libraryTitle: 'Моя бібліотека',
    sortLabel: 'Сортування бібліотеки',
    sorts: {
      recent: 'Недавні',
      title: 'За назвою',
      progress: 'За прогресом'
    },
    finishedGroup: 'Прочитано',
    filterLabel: 'Фільтр бібліотеки',
    filters: {
      all: 'Усі',
      active: 'В процесі',
      bookmarked: 'Із закладками',
      completed: 'Завершені'
    },
    searchPlaceholder: 'Пошук у бібліотеці...',
    filterEmpty: 'За цим фільтром поки нічого не знайдено.',
    feedback: {
      sharedArticleLoading: 'Завантажую статтю з «Поділитися»...',
      articleLoading: 'Завантажую статтю...',
      articleLoaded: 'Статтю «{title}» завантажено.',
      articleTruncated: 'Стаття «{title}» дуже довга — завантажено першу частину.',
      sharedArticleFailed: 'Не вдалося витягти сторінку — перевір посилання вище.',
      sharedText: 'Текст отримано через «Поділитися».',
      pasteManually: 'Встав текст вручну у поле вище (Cmd+V або довгий тап).',
      clipboardEmpty: 'Буфер обміну порожній.',
      clipboardPasted: 'Текст вставлено з буфера.',
      clipboardDenied: 'Браузер обмежив доступ — встав текст вручну у поле вище.',
      epubLoading: 'Розпаковую книгу EPUB...',
      epubLoaded: 'Книгу «{title}» завантажено. Натисни «Почати читання».',
      pdfLoading: 'Читаю PDF-документ...',
      formatLoading: 'Читаю файл…',
      pdfLoaded: 'PDF «{title}» завантажено. Натисни «Почати читання».',
      fileEmpty: 'Файл порожній.',
      fileImported: 'Імпортовано «{name}». Натисни «Почати читання».',
      fb2Loading: 'Відкриваю книгу FB2...',
      encodingUnsure: 'Імпортовано «{name}». Якщо деякі літери виглядають дивно, збережи файл у UTF-8 і спробуй ще раз.',
      backupSaved: 'Резервну копію бібліотеки збережено.',
      backupFailed: 'Не вдалося створити резервну копію.',
      backupImported: 'Імпортовано з бекапу: {texts}.',
      backupImportedWithThoughts: 'Імпортовано з бекапу: {texts} і {thoughts}.',
      deleted: '«{title}» видалено.',
      undo: 'Повернути',
      restored: '«{title}» повернуто.',
      sampleLoaded: 'Приклад завантажено. Натисни «Почати читання».'
    }
  },
  achievements: {
    first_step: { title: 'Перший крок', description: 'Дочитати перший текст до кінця' },
    rhythm_50: { title: 'У ритмі', description: 'Прочитати 50 карток сумарно' },
    anchor_25: { title: 'Свій якір', description: 'Прочитати 25 карток у режимі «Якір»' },
    zen_reader: { title: 'Тиша навколо', description: 'Спробувати режим «Чистий екран» без зайвих кнопок' },
    audio_listener: { title: 'Слухач', description: 'Прослухати 5 карток через озвучку' },
    thought_hunter: { title: 'Мисливець за думками', description: 'Зберегти 5 закладок у текстах' },
    no_rush: { title: 'Без поспіху', description: 'Завершити сесію з м’яким таймером фокусу' },
    bookworm_3: { title: 'Власна полиця', description: 'Дочитати 3 тексти до кінця' },
    rhythm_250: { title: 'Спокійний темп', description: 'Прочитати 250 карток сумарно' },
    rhythm_1000: { title: 'Глибокий фокус', description: 'Прочитати 1 000 карток сумарно' }
  },
  libraryCard: {
    open: 'Відкрити {title}',
    saveTitle: 'Зберегти назву',
    rename: 'Перейменувати {title}',
    renameHint: 'Перейменувати',
    delete: 'Видалити {title}',
    deleteHint: 'Видалити з бібліотеки',
    progress: 'Картка {current} з {total} · {percent}%',
    bookmarks: 'Закладок: {count}',
    finished: 'Прочитано'
  },
  reader: {
    tools: {
      quote: 'Зберегти цитату',
      title: 'Інструменти',
      close: 'Закрити інструменти',
      more: 'Ще інструменти',
      speak: 'Озвучити картку',
      stopSpeech: 'Зупинити озвучку',
      anchor: 'Якір',
      sentenceFocus: 'Фокус-речення',
      zen: 'Чистий екран',
      bookmarks: 'Закладки',
      contents: 'Зміст і закладки',
      settings: 'Налаштування'
    },
    hintSentenceFocus: 'Тапни або натисни Пробіл для наступного речення · 2× тап по слову — озвучити',
    hintSwipe: 'Свайпни вгору або натисни Пробіл · 2× тап по слову — озвучити',
    mainLabel: 'Режим читання',
    progressHint: 'Натисни для швидкого переходу по картках',
    progressLabel: 'Прогрес читання',
    back: 'Повернутися до бібліотеки',
    library: 'Бібліотека',
    timeLeft: {
      min: '~{n} хв',
      hour: '~{n} год',
      minPlain: '{n} хв',
      hourPlain: '{n} год',
      toChapterEnd: 'Приблизно {time} до кінця розділу',
      toTextEnd: 'Приблизно {time} до кінця тексту'
    },
    counterHint: 'Швидкий перехід по картках',
    done: 'Готово',
    goalHint: 'Мікро-ціль цієї сесії',
    goal: 'Ціль {count}/{target}',
    timerHint: 'М’який таймер фокусу',
    parkThought: 'Запаркувати думку',
    parkThoughtHint: 'Парковка думок (клавіша N)',
    stopSpeech: 'Зупинити озвучку',
    speak: 'Озвучити картку',
    speakHint: 'Озвучити картку (клавіша S)',
    bookmarkRemove: 'Прибрати закладку',
    bookmarkAdd: 'Додати закладку',
    quoteHint: 'Зберегти виділення, речення у фокусі або картку (клавіша H)',
    bookmarkHint: 'Закладка (клавіша B)',
    bookmarksList: 'Список закладок',
    bookmarksListHint: 'Усі закладки',
    contentsList: 'Зміст і закладки',
    anchor: 'Режим Якір',
    anchorHint: 'Режим Якір (клавіша A)',
    anchorButton: { bold: 'Я', rest: 'к' },
    zen: 'Режим Чистий екран',
    zenHint: 'Чистий екран (клавіша Z)',
    settings: 'Налаштування вигляду',
    settingsHint: 'Налаштування',
    scrubberLabel: 'Швидкий перехід по тексту',
    scrubberTitle: 'Швидкий перехід',
    cardOf: 'Картка {current} з {total}',
    cardRole: 'картка',
    /** Before the last sentence read, on the saved card after a long pause (0.35). */
    reentryLabel: 'Перед цим:',
    cardsLabel: 'Картки тексту',
    navLabel: 'Навігація по картках',
    prev: 'Попередня картка',
    prevHint: 'Попередня (↑)',
    next: 'Наступна картка',
    nextHint: 'Наступна (Space або ↓)',
    doneSlide: {
      title: 'Текст прочитано',
      summary: {
        one: 'Пройдено {count} картку у спокійному темпі.',
        few: 'Пройдено {count} картки у спокійному темпі.',
        many: 'Пройдено {count} карток у спокійному темпі.',
        other: 'Пройдено {count} картки у спокійному темпі.'
      },
      thoughts: {
        one: 'Під час читання з’явилася {count} думка',
        few: 'Під час читання з’явилися {count} думки',
        many: 'Під час читання з’явилося {count} думок',
        other: 'Під час читання з’явилося {count} думки'
      },
      viewThoughts: 'Переглянути',
      restart: 'Читати знову',
      backToLibrary: 'До бібліотеки'
    },
    toasts: {
      newReward: 'Нова нагорода: «{title}»',
      goalReached: {
        one: '{count} картку пройдено! Можеш зупинитись або читати далі',
        few: '{count} картки пройдено! Можеш зупинитись або читати далі',
        many: '{count} карток пройдено! Можеш зупинитись або читати далі',
        other: '{count} картки пройдено! Можеш зупинитись або читати далі'
      },
      eyeBreak: 'Пауза для очей (20-20-20): відведи погляд у далечінь на 10 секунд',
      breakSuggestion: 'Ти читаєш уже довго. Коротка пауза теж нормально.',
      timerDone: 'Час фокусу завершено — можеш зробити паузу або читати далі',
      timerOn: 'М’який таймер на {minutes} хв увімкнено',
      noiseOn: 'М’який коричневий шум увімкнено',
      noiseOff: 'Коричневий шум вимкнено',
      zenOn: 'Чистий екран — тапни по картці або натисни Z, щоб повернути панель',
      quoteSaveFailed: 'Не вдалося підтвердити збереження цитати',
      quoteAdded: 'Цитату збережено',
      quoteExists: 'Цю цитату вже збережено',
      quoteInvalid: 'Виділи текст у поточній картці, щоб зберегти його',
      bookmarkAdded: 'Картку додано в закладки',
      bookmarkRemoved: 'Закладку прибрано',
      sleepTimerDone: 'Таймер сну: озвучку зупинено',
      chapterStop: 'Новий розділ: «{title}». Щоб слухати далі, увімкни озвучку ще раз',
      focusOn: 'Фокус-речення увімкнено',
      focusOff: 'Фокус-речення вимкнено',
      presetOn: 'Увімкнено режим «{label}»'
    }
  },
  bookmarks: {
    titleWithQuotes: 'Закладки й цитати',
    titleWithContentsAndQuotes: 'Зміст, закладки й цитати',
    closeWithQuotes: 'Закрити закладки й цитати',
    closeWithContentsAndQuotes: 'Закрити зміст, закладки й цитати',
    exportWithQuotesHint: 'Експортувати закладки, нотатки й цитати у Markdown',
    quotes: 'Цитати',
    removeQuote: 'Видалити цитату {n}',
    title: 'Закладки',
    exportHint: 'Експортувати закладки й нотатки у Markdown',
    close: 'Закрити закладки',
    empty: 'Поки немає закладок. Натисни на іконку прапорця або клавішу B під час читання.',
    notePlaceholder: 'Додати коротку нотатку...',
    contents: 'Зміст',
    titleWithContents: 'Зміст і закладки',
    closeWithContents: 'Закрити зміст і закладки',
    view: 'Що показати',
    current: 'Ти тут'
  },
  thoughts: {
    title: 'Парковка думок',
    subtitle: 'Запиши сторонню думку за 2 секунди й повертайся до читання',
    close: 'Закрити парковку думок',
    placeholder: 'Що спало на думку?',
    save: 'Записати',
    empty: 'Тут порожньо. Коли під час читання вирине стороння думка — натисни іконку лампочки або клавішу N.',
    during: 'Під час:',
    delete: 'Видалити думку',
    thisSession: 'З цього читання',
    export: 'Зберегти у файл',
    exportHint: 'Усі думки одним файлом Markdown',
    exported: 'Думки збережено.'
  },
  settings: {
    sections: {
      appearance: 'Вигляд',
      reading: 'Читання',
      aids: 'Підказки',
      sound: 'Звук і голос',
      languageLibrary: 'Мова і бібліотека',
      about: 'Про Plyn'
    },
    back: 'Усі налаштування',
    timeLeft: 'Показувати, скільки лишилось',
    timeLeftHint: 'Приблизний час до кінця розділу чи тексту, у твоєму темпі',
    syllableHints: 'Склади в довгих словах',
    syllableHintsHint: 'Ледь помітно розрізняє склади в довгих українських словах. З якорем не показується',
    aidsOff: 'Вимкнено',
    backupSave: 'Зберегти резервну копію',
    backupRestore: 'Відновити з копії',
    backupHint: 'Тексти, закладки, цитати, думки й налаштування в одному файлі',
    // One line under each row of the first screen (0.27).
    summary: {
      fonts: { sans: 'Fixel', hyperlegible: 'Atkinson', dyslexic: 'Дислексія', serif: 'Literata' },
      lengths: { short: 'Короткі картки', medium: 'Середні картки', long: 'Довші картки' },
      // In-line forms: the summary raises only its first letter.
      aids: { anchor: 'якір', sentenceFocus: 'фокус-речення', syllables: 'склади' },
      voiceDefault: 'голос браузера',
      voiceChosen: 'свій голос'
    },
    storageUsage: 'Plyn займає близько {size} на цьому пристрої.',
    storageProtected: 'Браузер пообіцяв зберігати твою бібліотеку.',
    storageNotProtected: 'Браузер може очистити бібліотеку, якщо бракуватиме місця. Резервна копія збереже все.',
    storageProtect: 'Попросити браузер зберігати',
    storageDenied: 'Браузер поки не погодився. Резервна копія надійна завжди.',
    title: 'Комфорт читання',
    close: 'Закрити налаштування',
    presets: 'Готові режими в 1 тап',
    anchor: 'Режим «Якір»',
    anchorHint: 'Виділяє початок слів для легкої фіксації погляду',
    sentenceFocus: 'Фокус-речення',
    sentenceFocusHint: 'Підсвічує активне речення м’якою лінійкою (клавіша F)',
    brownNoise: 'Коричневий шум (офлайн)',
    brownNoiseHint: 'М’який фоновий звук, що приглушує сторонні думки при РДУГ',
    noiseVolume: 'Гучність шуму',
    noiseVolumeSoft: 'Тихо',
    noiseVolumeMedium: 'Середньо',
    noiseVolumeFull: 'Повніше',
    eyeBreak: 'Пауза для очей (20-20-20)',
    eyeBreakHint: 'Тихе нагадування відвести погляд кожні 25 карток',
    breakSuggestion: 'М’яка пропозиція перерви',
    breakSuggestionHint: 'Один раз за читання, після довгого часу з текстом. Без таймерів',
    startInZen: 'Починати в чистому екрані',
    startInZenHint: 'Кожен текст відкривається без панелей. Дотик або Esc їх повертає',
    keepScreenOn: 'Не гасити екран',
    keepScreenOnHint: 'Поки ти читаєш або слухаєш. Після 10 хвилин без руху екран знову може згаснути',
    autoAdvance: 'Слухати підряд (авто-перехід)',
    autoAdvanceHint: 'Озвучка сама перегортає на наступну картку після завершення',
    sleepTimer: 'Таймер сну для озвучки',
    sleepTimerHint: 'Для наступного сеансу озвучки. Після обраного часу Plyn дочитає поточну картку й зупиниться. Пауза не скидає час.',
    sleepTimerOff: 'Вимкнено',
    sleepTimerMinutes: '{minutes} хв',
    ttsRate: 'Швидкість озвучки',
    wordHighlight: 'Підсвічувати слово, що звучить',
    wordHighlightHint: 'Працює з більшістю системних голосів',
    speechUnavailable: 'Цей браузер не вміє читати вголос',
    voiceUk: 'Голос: українська',
    voiceEn: 'Голос: англійська',
    voiceDefault: 'Як у браузері',
    voiceNetwork: '{name} · потрібен інтернет',
    // The sample follows the voice's language, not the UI language.
    voiceSamples: { uk: 'Привіт! Так звучатиме твій текст.', en: 'Hi! This is how your text will sound.' },
    font: 'Шрифт',
    fontChoice: 'Вибір шрифту',
    fonts: { sans: 'Звичайний', hyperlegible: 'Для очей', dyslexic: 'Дислексія', serif: 'Книжковий' },
    spacing: 'Інтервал літер і слів',
    spacings: { normal: 'Звичайний', wide: 'Ширший', extra: 'Дислексія' },
    width: 'Ширина колонки',
    widths: { narrow: 'Вузька колонка', standard: 'Стандартна' },
    theme: 'Тема',
    themeChoice: 'Вибір теми',
    themes: { dark: 'Темна', paper: 'Папір', gray: 'Сіра', mint: 'М’ята' },
    cardLength: 'Довжина картки',
    lengths: { short: 'Коротка', medium: 'Середня', long: 'Довша' },
    timer: 'Таймер фокусу',
    timerHint: 'без секунд і тиску',
    timerOff: 'Вимк.',
    minutesShort: '{minutes} хв',
    fontSize: 'Розмір шрифту',
    lineHeight: 'Міжрядковий інтервал',
    // Settings → Про Plyn (0.29).
    about: {
      version: 'Plyn, версія {version}',
      summary: 'Версія {version}, приватність, ліцензії',
      madeBy: 'Plyn робить Микита Стельмашенко.',
      source: 'Код і повний список змін на GitHub',
      whatsNew: 'Що нового',
      // Must match the release (major.minor), a test checks it.
      whatsNewVersion: '0.41',
      whatsNewItems: [
        'Читай Markdown, HTML, DOCX і RTF з файлів на своєму пристрої.',
        'Plyn зберігає абзаци та розділи, але не відтворює оформлення документа.',
        'Імпорт RTF підтримує Unicode й поширені старі кодування, зокрема Windows-1251.'
      ],
      privacy: 'Приватність',
      privacyLines: [
        'Твої тексти, закладки, цитати, думки й статистика зберігаються тільки на цьому пристрої.',
        'Коли ти додаєш статтю за посиланням, Plyn надсилає на свій сервер лише це посилання.',
        'Немає акаунтів, реклами й аналітики, а резервні копії зберігаєш тільки ти.'
      ],
      privacyMore: 'Докладніше про приватність',
      licenses: 'Шрифти й бібліотеки',
      licensesHint: 'Plyn зроблено з вільних шрифтів і бібліотек. Дякуємо їхнім авторам.',
      fonts: 'Шрифти',
      libraries: 'Бібліотеки'
    },
    shortcuts: {
      quote: 'цитата',
      keyboard: 'Клавіатура:',
      next: 'далі',
      anchor: 'якір',
      focus: 'фокус',
      thought: 'думка',
      speech: 'озвучка',
      zen: 'чистий екран',
      noise: 'шум'
    }
  },
  onboarding: {
    stepOf: 'Крок {step} з {total}',
    skipLabel: 'Пропустити знайомство',
    skip: 'Пропустити',
    next: 'Далі',
    ownText: 'До свого тексту',
    trySample: 'Спробувати приклад',
    demoPreview: 'Режим «Якір» підсвічує початок кожного слова, щоб погляд не ковзав по рядках.',
    step1: {
      kicker: 'Знайомство',
      title: 'Читай без «стін тексту»',
      before: 'Plyn розбиває довгі статті, конспекти й книги',
      after: 'на короткі картки. Мозок бачить чіткі межі та реальний прогрес — очі втомлюються значно менше.'
    },
    step2: {
      kicker: 'Налаштуй під себе',
      title: 'Спокійні теми та «Якір»',
      anchorOn: 'Спробувати «Якір»',
      anchorOff: 'Вимкнути «Якір»'
    },
    step3: {
      kicker: 'Готово до старту',
      title: 'Свайпай або тисни Пробіл',
      before: 'На iPhone свайпай картки вгору, на MacBook натискай',
      after: 'чи стрілки. У налаштуваннях також є шрифт для дислексії, «Фокус-речення», озвучка та «Чистий екран».'
    }
  },
  achievementsSheet: {
    title: 'Прогрес і нагороди',
    close: 'Закрити нагороди',
    totalCards: 'Карток усього',
    docsCompleted: 'Текстів завершено',
    rewards: 'Нагород',
    last7Days: 'Останні 7 днів',
    activityLabel: 'Активність за 7 днів'
  },
  presets: {
    dyslexia: { label: 'Дислексія', hint: 'Шрифт для дислексії · ширший інтервал · М’ята · Фокус-речення' },
    tired_eyes: { label: 'Втомлені очі', hint: 'Чіткий шрифт · Темна · Якір · 20-20-20' },
    book: { label: 'Книга', hint: 'Книжковий шрифт · Паперова · спокійний інтервал' }
  },
  errors: {
    epub_invalid: 'Некоректний EPUB-файл (відсутній container.xml)',
    epub_no_manifest: 'Не знайдено OPF-маніфест усередині EPUB',
    epub_no_text: 'Не вдалося витягти текст із цього EPUB',
    fb2_invalid: 'Цей FB2-файл схожий на пошкоджений.',
    fb2_no_text: 'Не вдалося знайти текст у цьому FB2.',
    pdf_no_text: 'Plyn не знайшов тексту, який можна прочитати. Для сканів розпізнавання поки недоступне. Спробуй PDF з текстом або встав текст вручну.',
    pdf_invalid: 'Не вдалося відкрити цей PDF. Можливо, файл пошкоджений. Спробуй іншу копію.',
    pdf_password_required: 'Цей PDF потребує пароля. Plyn поки не відкриває такі файли.',
    format_invalid: 'Не вдалося прочитати цей файл. Можливо, він пошкоджений. Спробуй іншу копію.',
    format_unsupported: 'Деякі частини або кодування цього файлу не підтримуються. Спробуй зберегти його як TXT або DOCX.',
    format_too_large: 'Цей файл завеликий або надто складний для імпорту. Спробуй коротший уривок.',
    format_no_text: 'У файлі не знайдено тексту для читання.',
    backup_invalid: 'Некоректний файл резервної копії',
    backup_unsupported: 'Непідтримуваний формат бекапу Plyn',
    url_invalid: 'Введи повне посилання, що починається з https://',
    offline: 'Немає з’єднання з інтернетом. Імпорт за посиланням чекає на мережу, а читати можна й так.',
    app_updated: 'Plyn оновився. Перезавантаж сторінку, і все відкриється.',
    generic: 'Щось пішло не так. Спробуй ще раз.',
    file_read: 'Не вдалося прочитати файл.',
    backup_read: 'Некоректний файл резервної копії.',
    article_read: 'Не вдалося витягти текст статті.',
    extract: {
      method_not_allowed: 'Метод не підтримується',
      invalid_request: 'Некоректний JSON-запит',
      invalid_url: 'Некоректний формат посилання',
      unsupported_protocol: 'Дозволені лише http/https посилання',
      blocked_host: 'Ця адреса недоступна для імпорту',
      too_many_redirects: 'Посилання зробило забагато перенаправлень. Відкрий його в браузері й скопіюй текст.',
      timeout: 'Сайт відповідав надто довго. Спробуй ще раз або скопіюй текст вручну.',
      response_too_large: 'Сторінка занадто велика для автоімпорту. Спробуй скопіювати текст статті.',
      rate_limited: 'Забагато імпортів за посиланням поспіль. Зачекай хвилинку й спробуй знову.',
      login_required: 'Цей сайт вимагає вхід або підписку. Скопіюй текст вручну, щоб прочитати його в Plyn.',
      js_required: 'Ця сторінка завантажує текст через JavaScript. Скопіюй статтю з браузера вручну.',
      upstream_error: 'Сайт відповів помилкою ({status})',
      no_article: 'Не вдалося знайти текст статті (можливо, сайт вимагає JavaScript або вхід).',
      network_error: 'Не вдалося з’єднатися із сайтом. Спробуй скопіювати текст вручну.'
    }
  },
  errorScreen: {
    title: 'Щось пішло не так',
    body: 'Твої тексти в безпеці на цьому пристрої. Можна зберегти резервну копію або перезавантажити Plyn.',
    saveBackup: 'Зберегти резервну копію',
    reload: 'Перезавантажити',
    backupSaved: 'Резервну копію збережено.',
    backupFailed: 'Не вдалося створити резервну копію. Спробуй перезавантажити.'
  },
  export: {
    bookmarks: 'Закладки',
    card: 'Картка {n}',
    note: 'Нотатка',
    thoughts: 'Парковка думок',
    untitled: 'Інші думки'
  }
} as const;
