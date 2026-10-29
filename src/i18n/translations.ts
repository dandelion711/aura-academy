import { marketingChinese } from "./marketing-zh.ts";

export const translations = {
  zh: marketingChinese,
  en: {
    nav: {
      home: "Home",
      courses: "Courses",
      howItWorks: "How It Works",
      about: "About",
      apply: "Apply",
      studentLogin: "Student Login",
      brand: { pre: "", mid: "Aura", post: "Academy" },
    },
    language: { label: "Language", english: "English", russian: "Русский" },
    home: {
      heroEyebrow: "Now enrolling — English, Spring cohort",
      heroTitle1: "Study a language,",
      heroTitle2: "anywhere",
      heroTitle3: " in the world.",
      heroBody:
        "A live, camera-on language school built by teachers who are tired of corporate nonsense. Multiple expert instructors per cohort, two to four months of focused work, classmates from across the globe.",
      heroApply: "Apply for English",
      heroBrowse: "Browse courses",
      heroQuote: '"A real classroom — just online."',
      heroAlt: "Student studying a language online by a sunlit window",

      programsEyebrow: "Our approach",
      programsTitle: "One method, done properly.",
      programsBody:
        "There's no shortcut and no secret stack of products. There's just the Aura method — small live cohorts, multiple specialised teachers, and the patience to build a language properly over a few real months.",
      programsAll: "See the English course →",
      programsImageAlt: "A laptop, open notebook and cup of tea on a sunlit wooden desk",
      programsPillars: [
        { label: "Live", desc: "Every class on camera, in real time." },
        { label: "Multi-teacher", desc: "Specialists for grammar, speaking, listening, reading." },
        { label: "Intensive", desc: "Two to four months of focused work." },
      ],

      langsEyebrow: "Languages",
      langsTitle: "Starting with English. More on the way.",
      langsBody:
        "We're opening with one language and one cohort so we get it right. The rest follow as our teaching teams are ready.",
      available: "Available",
      comingSoon: "Coming soon",
      languages: [
        { name: "English", code: "EN", available: true },
        { name: "Russian", code: "RU", available: false },
        { name: "Chinese", code: "中", available: false },
        { name: "Spanish", code: "ES", available: false },
        { name: "German", code: "DE", available: false },
        { name: "Romanian", code: "RO", available: false },
      ],

      whyEyebrow: "Why us",
      whyTitle: "What you'd want from a school, if anyone bothered to build it.",
      why: [
        {
          title: "Multi-teacher method",
          body: "Several specialists per cohort — one for grammar, one for speaking, one for listening and reading. Real range, not one person doing everything.",
        },
        {
          title: "Live, cameras on",
          body: "Every class is live and on-camera. It feels like a real classroom because it is one — just hosted online.",
        },
        {
          title: "Classmates worldwide",
          body: "You'll learn alongside students from different countries. Friendships across borders are the quiet bonus of every cohort.",
        },
      ],

      hiwEyebrow: "How it works",
      hiwTitle: "Three steps from curious to conversational.",
      hiwLink: "Read the full method →",
      hiwSteps: [
        ["Apply", "Tell us your level and what you want from the language. Takes a few minutes."],
        [
          "Get matched",
          "We place you in a cohort with the right level and a balanced mix of native-language grammar tracks.",
        ],
        [
          "Show up live",
          "Camera on, classmates present, multiple teachers across the week. 2–4 months and you'll feel it.",
        ],
      ] as [string, string][],
      stepLabel: "Step",

      faqEyebrow: "Questions",
      faqTitle: "Things parents and students usually ask.",
      faqs: [
        {
          q: "How long is a course and how many hours per week?",
          a: "Each course runs 2–4 months with multiple live sessions per week. Detailed schedules will be published soon.",
        },
        {
          q: "Why multiple teachers instead of one?",
          a: "Different teachers focus on different sides of the language — speaking, grammar, listening, reading. You get specialised instruction instead of one person stretched thin.",
        },
        {
          q: "Why must cameras stay on during lessons?",
          a: "Real classrooms have faces in them. Cameras keep the energy honest, the conversation real, and the accountability mutual. Brief breaks are of course fine.",
        },
        {
          q: "How are students grouped — by level, country, or native language?",
          a: "Primarily by level. Grammar (about 50% of the course) is delivered with native-language tracks where useful, while everything else is mixed and taught in the target language.",
        },
        {
          q: "What happens if I miss a class?",
          a: "Recordings and notes will be shared with your cohort. Specifics are being finalised.",
        },
        {
          q: "What equipment and internet speed do I need?",
          a: "A laptop or desktop with a working camera and microphone, plus a stable internet connection. Exact specs coming soon.",
        },
        {
          q: "Do I get a certificate at the end?",
          a: "Yes — completion certificates will be issued. Details to be confirmed.",
        },
        {
          q: "How much does a course cost and what's the refund policy?",
          a: "Pricing and refund terms are in development and will be announced before the first cohort opens.",
        },
        {
          q: "When will other languages be available?",
          a: "We are launching with English. Russian, Chinese, Spanish, German and Romanian are next as our teacher rosters are finalised.",
        },
        {
          q: "How is this different from Duolingo, Preply, or a traditional school?",
          a: "Apps don't talk back, single tutors get tired, and traditional schools are buried in admin. We sit in the middle: small live cohorts, multiple specialised teachers, no corporate nonsense.",
        },
      ],

      ctaTitle1: "Ready to start? ",
      ctaTitle2: "Spring cohort",
      ctaTitle3: " opens soon.",
      ctaBody:
        "Apply now to reserve a seat in our first English cohort. We'll be in touch with the schedule and next steps.",
      ctaButton: "Apply now",
    },
    courses: {
      eyebrow: "Courses",
      title1: "One course at a time, ",
      title2: "done properly",
      title3: ".",
      intro:
        "Every course is a 2–4 month live intensive. You learn from multiple teachers, each focused on a different side of the language, alongside classmates from around the world.",
      english: {
        statusBadge: "Available — Spring cohort",
        title: "English Intensive",
        body: "Our flagship course. Built for students who want a real classroom experience without the overhead of one.",
        length: "Length",
        lengthVal: "2–4 months",
        format: "Format",
        formatVal: "Live, camera on",
        levels: "Levels",
        levelsVal: "A1 — C1",
        cohort: "Cohort size",
        cohortVal: "Small, mixed nationalities",
        bullets: [
          "Multiple specialised teachers (grammar, speaking, listening, reading)",
          "Grammar tracks adapted to your native language where helpful",
          "All other classes taught in English with international classmates",
          "Live recordings and shared notes for every session",
          "Completion certificate",
        ],
        apply: "Apply now",
        how: "How it works",
      },
      upcomingEyebrow: "On the way",
      upcomingTitle: "Five more languages opening as our teaching teams are ready.",
      notify: "Notify me →",
      comingSoon: "Coming soon",
      mixedNote:
        "A note on mixed cohorts: when we run grammar in your native language, it's a small split-off track inside the same course. The rest of the week — speaking, listening, projects — is all in the target language, with everyone together.",
      upcoming: [
        { code: "RU", name: "Russian" },
        { code: "中", name: "Chinese" },
        { code: "ES", name: "Spanish" },
        { code: "DE", name: "German" },
        { code: "RO", name: "Romanian" },
      ],
    },
    hiw: {
      eyebrow: "How it works",
      title1: "A real classroom,",
      title2: "rebuilt online.",
      intro:
        "Here's exactly how a course runs, why we do it this way, and how we're different from the apps, the tutor marketplaces, and the traditional schools you've probably already tried.",
      sections: [
        {
          label: "01 — Method",
          title: "The multi-teacher method",
          body: "Most language schools assign one teacher to a group and call it a day. We don't. Each cohort is shared between several teachers, each one specialising in a different side of the language: grammar, speaking, listening, reading. They teach the same vocabulary and grammar from different angles, so you get range, depth, and the energy of new voices throughout the week.",
        },
        {
          label: "02 — Structure",
          title: "Two to four months. No filler.",
          body: "Courses are short on purpose. Two to four months of intensive, live work is how real progress happens — long enough to internalise a language, short enough to stay sharp. Roughly half of the course is grammar, taught with your native language in mind where it helps. Everything else runs in the target language, with classmates from many countries.",
        },
        {
          label: "03 — Live & real",
          title: "Cameras on, always.",
          body: "Every class is live, and every camera is on. This isn't surveillance — it's how a classroom works. You see your classmates, your teacher sees you, and the room feels like a room. Step away for the bathroom, grab a coffee — that's life. But when you're in the lesson, you're really there.",
        },
        {
          label: "04 — Community",
          title: "Classmates from everywhere.",
          body: "A quiet bonus: you'll spend months working alongside students from countries you've never been to. Friendships form, accents get familiar, and a language stops feeling like a subject and starts feeling like a place you can visit through the people in it.",
        },
        {
          label: "05 — Philosophy",
          title: "No corporate nonsense.",
          body: "We use common sense to structure our work, so students and teachers are free from the things that drag most schools down: pointless busywork, vague curricula, admin theatre. Teachers teach. Students learn. The schedule respects both.",
        },
      ],
      compareEyebrow: "Compared to",
      compareTitle: "What's actually different.",
      compare: [
        [
          "Apps (Duolingo, etc.)",
          "Great for streaks. Bad for actually speaking. No human across from you.",
        ],
        [
          "Tutor marketplaces",
          "One tutor at a time, no cohort, no real classmates. Quality varies wildly.",
        ],
        ["Traditional schools", "Buried in admin, fixed schedules, generic curriculums."],
        [
          "Aura Academy",
          "Small live cohorts, multiple specialised teachers, international classmates, common-sense structure.",
        ],
      ] as [string, string][],
      ctaTitle: "Sound like your kind of school?",
      ctaButton: "Apply for English",
    },
    about: {
      eyebrow: "About",
      title1: "We're building the school ",
      title2: "we wished existed.",
      p1: "Aura Academy is a language school built by teachers who got tired of corporate degeneracy — the busywork, the bloated admin, the curriculums written by people who don't teach.",
      p2: "We use common sense to structure our work so the people who matter — students and teachers — are free to do the actual thing: learn a language together, in a real classroom, online.",
      facultyEyebrow: "Faculty",
      facultyTitle: "Specialist teachers, not generalists.",
      facultyNote: "Faculty profiles will be added as our English team is finalised.",
      faculty: [
        { name: "Faculty member", role: "Lead — Grammar (English)" },
        { name: "Faculty member", role: "Lead — Speaking (English)" },
        { name: "Faculty member", role: "Lead — Listening & Reading (English)" },
      ],
      apply: {
        eyebrow: "Apply",
        title: "Reserve a seat in our first English cohort.",
        intro:
          "Tell us a little about you and what you want from the language. We'll reply with the schedule and next steps.",
        name: "Full name",
        email: "Email",
        country: "Country",
        native: "Native language",
        target: "Target language",
        level: "Self-assessed level",
        comingSoon: "coming soon",
        levels: {
          a1: "A1 — Beginner",
          a2: "A2 — Elementary",
          b1: "B1 — Intermediate",
          b2: "B2 — Upper-Intermediate",
          c1: "C1 — Advanced",
        },
        message: "What do you want from this course?",
        messagePlaceholder: "A few sentences is enough.",
        submit: "Submit application",
        submitting: "Sending…",
        draftNote: "Draft form — submissions aren't stored yet.",
        toastTitle: "Application received",
        toastDesc: "We'll be in touch soon. (Draft form — not yet wired to a backend.)",
      },
    },
    footer: {
      tagline:
        "A new kind of language school. Real teachers, real classrooms, real classmates — wherever you are in the world.",
      explore: "Explore",
      students: "Students",
      studentLogin: "Student Login",
      copyright: "All rights reserved.",
      builtWith: "Built with care, not corporate nonsense.",
    },
  },
  ru: {
    nav: {
      home: "Главная",
      courses: "Курсы",
      howItWorks: "Как это устроено",
      about: "О нас",
      apply: "Подать заявку",
      studentLogin: "Вход для студентов",
      brand: { pre: "", mid: "Aura", post: "Academy" },
    },
    language: { label: "Язык", english: "English", russian: "Русский" },
    home: {
      heroEyebrow: "Идёт набор — английский, весенний поток",
      heroTitle1: "Учите язык",
      heroTitle2: "где угодно",
      heroTitle3: " в мире.",
      heroBody:
        "Живая языковая школа с включёнными камерами, созданная преподавателями, уставшими от корпоративной чепухи. Несколько опытных преподавателей в каждой группе, два–четыре месяца сосредоточенной работы, одногруппники со всего мира.",
      heroApply: "Записаться на английский",
      heroBrowse: "Смотреть курсы",
      heroQuote: "«Настоящий класс — просто онлайн».",
      heroAlt: "Студентка изучает язык онлайн у солнечного окна",

      programsEyebrow: "Наш подход",
      programsTitle: "Один метод, сделанный как надо.",
      programsBody:
        "Здесь нет коротких путей и набора волшебных продуктов. Есть только метод Aura — небольшие живые группы, несколько преподавателей-специалистов и терпение, чтобы построить язык по-настоящему за несколько реальных месяцев.",
      programsAll: "Посмотреть курс английского →",
      programsImageAlt: "Ноутбук, открытая тетрадь и чашка чая на солнечном деревянном столе",
      programsPillars: [
        { label: "Вживую", desc: "Каждое занятие на камеру, в реальном времени." },
        {
          label: "Несколько преподавателей",
          desc: "Специалисты по грамматике, разговору, аудированию и чтению.",
        },
        { label: "Интенсив", desc: "От двух до четырёх месяцев сосредоточенной работы." },
      ],

      langsEyebrow: "Языки",
      langsTitle: "Начинаем с английского. Остальные — на подходе.",
      langsBody:
        "Мы открываемся с одним языком и одной группой, чтобы сделать всё как надо. Остальные подключим, когда будут готовы наши преподавательские команды.",
      available: "Доступно",
      comingSoon: "Скоро",
      languages: [
        { name: "Английский", code: "EN", available: true },
        { name: "Русский", code: "RU", available: false },
        { name: "Китайский", code: "中", available: false },
        { name: "Испанский", code: "ES", available: false },
        { name: "Немецкий", code: "DE", available: false },
        { name: "Румынский", code: "RO", available: false },
      ],

      whyEyebrow: "Почему мы",
      whyTitle: "То, чего вы бы хотели от школы — если бы её кто-то наконец построил.",
      why: [
        {
          title: "Метод нескольких преподавателей",
          body: "Несколько специалистов на группу — один по грамматике, другой по разговорной практике, третий по аудированию и чтению. Настоящая глубина, а не один человек, тянущий всё.",
        },
        {
          title: "Живые занятия с камерами",
          body: "Каждое занятие — вживую и с включёнными камерами. Это ощущается как настоящий класс, потому что это и есть настоящий класс — просто онлайн.",
        },
        {
          title: "Одногруппники со всего мира",
          body: "Вы будете учиться вместе со студентами из разных стран. Дружба через границы — тихий бонус каждой группы.",
        },
      ],

      hiwEyebrow: "Как это устроено",
      hiwTitle: "Три шага от любопытства до свободного общения.",
      hiwLink: "Подробнее о методе →",
      hiwSteps: [
        [
          "Подать заявку",
          "Расскажите нам о своём уровне и о том, что хотите от языка. Несколько минут.",
        ],
        [
          "Получить группу",
          "Мы поместим вас в группу с подходящим уровнем и сбалансированными родноязычными треками по грамматике.",
        ],
        [
          "Приходить вживую",
          "Камера включена, одногруппники на связи, несколько преподавателей в течение недели. 2–4 месяца — и вы это почувствуете.",
        ],
      ] as [string, string][],
      stepLabel: "Шаг",

      faqEyebrow: "Вопросы",
      faqTitle: "О чём обычно спрашивают родители и студенты.",
      faqs: [
        {
          q: "Сколько длится курс и сколько часов в неделю?",
          a: "Каждый курс длится 2–4 месяца с несколькими живыми занятиями в неделю. Подробное расписание скоро опубликуем.",
        },
        {
          q: "Почему несколько преподавателей, а не один?",
          a: "Разные преподаватели фокусируются на разных сторонах языка — речь, грамматика, аудирование, чтение. Вы получаете специализированное обучение, а не одного человека, тянущего всё.",
        },
        {
          q: "Почему камеры должны быть включены?",
          a: "В настоящих классах есть лица. Камеры сохраняют живую энергию, реальный разговор и взаимную ответственность. Короткие перерывы, конечно, нормальны.",
        },
        {
          q: "По какому принципу формируются группы — по уровню, стране или родному языку?",
          a: "В первую очередь по уровню. Грамматика (около 50% курса) преподаётся с учётом родного языка там, где это полезно, остальное — смешанные группы на изучаемом языке.",
        },
        {
          q: "Что если я пропущу занятие?",
          a: "Записи и заметки будут доступны вашей группе. Детали уточняются.",
        },
        {
          q: "Какое нужно оборудование и интернет?",
          a: "Ноутбук или компьютер с рабочей камерой и микрофоном, а также стабильный интернет. Точные требования скоро опубликуем.",
        },
        {
          q: "Получу ли я сертификат по окончании?",
          a: "Да — выдаём сертификаты об окончании. Детали уточняются.",
        },
        {
          q: "Сколько стоит курс и какие условия возврата?",
          a: "Цены и условия возврата сейчас разрабатываются и будут объявлены до открытия первой группы.",
        },
        {
          q: "Когда появятся другие языки?",
          a: "Мы стартуем с английского. Русский, китайский, испанский, немецкий и румынский — следующие, по мере формирования преподавательских команд.",
        },
        {
          q: "Чем это отличается от Duolingo, Preply или обычной школы?",
          a: "Приложения не отвечают, отдельные репетиторы устают, обычные школы погрязли в бюрократии. Мы посередине: небольшие живые группы, несколько специализированных преподавателей, никакой корпоративной чепухи.",
        },
      ],

      ctaTitle1: "Готовы начать? ",
      ctaTitle2: "Весенний поток",
      ctaTitle3: " открывается скоро.",
      ctaBody:
        "Подайте заявку, чтобы зарезервировать место в нашей первой группе по английскому. Мы свяжемся с расписанием и дальнейшими шагами.",
      ctaButton: "Подать заявку",
    },
    courses: {
      eyebrow: "Курсы",
      title1: "По одному курсу за раз, ",
      title2: "сделанному как надо",
      title3: ".",
      intro:
        "Каждый курс — это живой интенсив на 2–4 месяца. Вы учитесь у нескольких преподавателей, каждый из которых отвечает за свою сторону языка, вместе с одногруппниками со всего мира.",
      english: {
        statusBadge: "Доступно — весенний поток",
        title: "Интенсив по английскому",
        body: "Наш флагманский курс. Создан для тех, кто хочет настоящий класс без лишней суеты.",
        length: "Длительность",
        lengthVal: "2–4 месяца",
        format: "Формат",
        formatVal: "Вживую, камера включена",
        levels: "Уровни",
        levelsVal: "A1 — C1",
        cohort: "Размер группы",
        cohortVal: "Небольшая, разные национальности",
        bullets: [
          "Несколько специализированных преподавателей (грамматика, речь, аудирование, чтение)",
          "Грамматические треки, адаптированные под ваш родной язык, где это помогает",
          "Все остальные занятия — на английском, с международными одногруппниками",
          "Записи и общие заметки к каждому занятию",
          "Сертификат об окончании",
        ],
        apply: "Подать заявку",
        how: "Как это устроено",
      },
      upcomingEyebrow: "В пути",
      upcomingTitle: "Ещё пять языков откроются по мере готовности команд.",
      notify: "Сообщить мне →",
      comingSoon: "Скоро",
      mixedNote:
        "О смешанных группах: когда мы ведём грамматику на вашем родном языке, это небольшой отдельный трек внутри того же курса. Вся остальная неделя — речь, аудирование, проекты — на изучаемом языке, все вместе.",
      upcoming: [
        { code: "RU", name: "Русский" },
        { code: "中", name: "Китайский" },
        { code: "ES", name: "Испанский" },
        { code: "DE", name: "Немецкий" },
        { code: "RO", name: "Румынский" },
      ],
    },
    hiw: {
      eyebrow: "Как это устроено",
      title1: "Настоящий класс,",
      title2: "пересобранный онлайн.",
      intro:
        "Здесь — как именно проходит курс, почему мы делаем это так и чем мы отличаемся от приложений, биржи репетиторов и обычных школ, которые вы, скорее всего, уже пробовали.",
      sections: [
        {
          label: "01 — Метод",
          title: "Метод нескольких преподавателей",
          body: "Большинство школ назначают группе одного преподавателя — и на этом всё. У нас иначе. Каждую группу ведут несколько преподавателей, каждый специализируется на своей стороне языка: грамматика, речь, аудирование, чтение. Они подают одну и ту же лексику и грамматику с разных углов — вы получаете широту, глубину и энергию новых голосов в течение недели.",
        },
        {
          label: "02 — Структура",
          title: "Два–четыре месяца. Без воды.",
          body: "Курсы намеренно короткие. Два–четыре месяца интенсивной живой работы — именно так происходит реальный прогресс: достаточно долго, чтобы освоить язык, и достаточно коротко, чтобы оставаться собранным. Около половины курса — грамматика, с учётом вашего родного языка там, где это помогает. Всё остальное — на изучаемом языке, с одногруппниками из многих стран.",
        },
        {
          label: "03 — Вживую и по-настоящему",
          title: "Камеры всегда включены.",
          body: "Каждое занятие — вживую, и каждая камера включена. Это не слежка — так работает класс. Вы видите одногруппников, преподаватель видит вас, комната ощущается как комната. Отойти в туалет, налить кофе — это жизнь. Но когда вы на занятии — вы там по-настоящему.",
        },
        {
          label: "04 — Сообщество",
          title: "Одногруппники отовсюду.",
          body: "Тихий бонус: вы проведёте месяцы рядом со студентами из стран, в которых никогда не были. Завязывается дружба, акценты становятся знакомыми, и язык перестаёт быть предметом — он становится местом, куда можно попасть через людей.",
        },
        {
          label: "05 — Философия",
          title: "Никакой корпоративной чепухи.",
          body: "Мы используем здравый смысл, чтобы выстраивать работу — и студенты с преподавателями свободны от всего, что тянет школы вниз: бессмысленной рутины, размытых программ, административного театра. Преподаватели преподают. Студенты учатся. Расписание уважает и тех, и других.",
        },
      ],
      compareEyebrow: "В сравнении с",
      compareTitle: "В чём реальная разница.",
      compare: [
        [
          "Приложения (Duolingo и т.п.)",
          "Хороши для стрика. Плохи для реального разговора. Напротив вас никого нет.",
        ],
        [
          "Биржи репетиторов",
          "По одному репетитору за раз, без группы, без настоящих одногруппников. Качество скачет.",
        ],
        ["Обычные школы", "Погрязли в бюрократии, фиксированные расписания, общие программы."],
        [
          "Aura Academy",
          "Небольшие живые группы, несколько специализированных преподавателей, международные одногруппники, здравый смысл в основе.",
        ],
      ] as [string, string][],
      ctaTitle: "Звучит как ваша школа?",
      ctaButton: "Записаться на английский",
    },
    about: {
      eyebrow: "О нас",
      title1: "Мы строим школу, ",
      title2: "которой нам не хватало.",
      p1: "Aura Academy — это языковая школа, созданная преподавателями, уставшими от корпоративной деградации: бессмысленной рутины, раздутой администрации, программ, написанных людьми, которые не преподают.",
      p2: "Мы используем здравый смысл, чтобы выстроить работу — и те, кто действительно важен, студенты и преподаватели, свободны делать главное: учить язык вместе, в настоящем классе, онлайн.",
      facultyEyebrow: "Преподаватели",
      facultyTitle: "Специалисты, а не универсалы.",
      facultyNote: "Профили преподавателей появятся по мере формирования английской команды.",
      faculty: [
        { name: "Преподаватель", role: "Ведущий — грамматика (английский)" },
        { name: "Преподаватель", role: "Ведущий — речь (английский)" },
        { name: "Преподаватель", role: "Ведущий — аудирование и чтение (английский)" },
      ],
      apply: {
        eyebrow: "Подать заявку",
        title: "Зарезервируйте место в нашей первой группе по английскому.",
        intro:
          "Расскажите немного о себе и о том, чего вы хотите от языка. Мы ответим с расписанием и дальнейшими шагами.",
        name: "Полное имя",
        email: "Эл. почта",
        country: "Страна",
        native: "Родной язык",
        target: "Изучаемый язык",
        level: "Самооценка уровня",
        comingSoon: "скоро",
        levels: {
          a1: "A1 — Начальный",
          a2: "A2 — Элементарный",
          b1: "B1 — Средний",
          b2: "B2 — Выше среднего",
          c1: "C1 — Продвинутый",
        },
        message: "Чего вы хотите от этого курса?",
        messagePlaceholder: "Достаточно нескольких предложений.",
        submit: "Отправить заявку",
        submitting: "Отправка…",
        draftNote: "Черновая форма — заявки пока не сохраняются.",
        toastTitle: "Заявка получена",
        toastDesc: "Мы скоро свяжемся. (Черновая форма — пока не подключена к серверу.)",
      },
    },
    footer: {
      tagline:
        "Языковая школа нового типа. Настоящие преподаватели, настоящие классы, настоящие одногруппники — где бы вы ни были.",
      explore: "Разделы",
      students: "Студентам",
      studentLogin: "Вход для студентов",
      copyright: "Все права защищены.",
      builtWith: "Сделано с заботой, без корпоративной чепухи.",
    },
  },
};

export type Translation = (typeof translations)["en"];
