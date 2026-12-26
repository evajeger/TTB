(function (global) {
  'use strict';

  const STORAGE_KEY = 'ttbLanguage';
  const MANUAL_REASON_LEGACY = 'особисте рішення';

  // Legacy / alias browser locale codes
  const LANG_ALIASES = {
    no: 'nb',
    nn: 'nb',
    mo: 'ro'
  };

  // To add a new language, add a locale object below (e.g. `it: { ... }`).
  // It will automatically appear in the language switcher.
  const MESSAGES = {
    uk: {
      meta: { name: 'Українська', dateLocale: 'uk-UA' },
      contextMenu: {
        ignoreTag: 'Ігнорувати тег',
        banTag: 'Заблокувати тег',
        banChannel: 'Забанити канал'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Налаштування',
        heading: 'Заблоковані теги Twitch',
        langLabel: 'Мова',
        tagPlaceholder: 'Новий тег або ключове слово (напр. vtuber)',
        addTitle: 'Додати',
        viewAllBans: 'Переглянути всі бани',
        summary: 'Тегів: {total} · Заблоковано всього: {banned} · Проігноровано: {ignored}',
        modeTitle: 'Дія для цього тегу',
        modeIgnore: 'Ігнор',
        modeBan: 'Бан (локально)',
        notifySection: 'Сповіщення',
        notifyEnabled: 'Показувати сповіщення про автоматичні блоки',
        notifyIgnore: 'Приховані за тегом',
        notifyBan: 'Заблоковані за тегом (бан)',
        notifyBannedChannel: 'Канали з банів',
        notifyTagTitle: 'Сповіщати про цей тег',
        notifyTagOff: 'Не сповіщати про цей тег',
        removeTitle: 'Видалити тег'
      },
      tag: {
        pageTitle: 'Заблоковані канали за тегом',
        back: '← Назад до списку тегів',
        titleTag: 'Тег: {tag}',
        titleAll: 'Усі заблоковані канали та бани',
        exportBtn: 'Експорт JSON',
        importBtn: 'Імпорт JSON',
        clearTagIgnores: 'Очистити ігнори тегу',
        clearAllIgnores: 'Очистити всі ігнори',
        colChannel: 'Користувач / канал',
        colType: 'Тип',
        colReason: 'Тег / причина',
        colDate: 'Дата',
        colActions: 'Дії',
        meta: 'Записів: {total} (банів: {bans}, унікальних ігнорів: {ignores})',
        empty: 'Поки що немає зафіксованих користувачів за цим тегом.',
        badgeBan: 'бан',
        badgeIgnore: 'ігнор',
        optionIgnore: 'Ігнор',
        optionBan: 'Бан',
        unbanBtn: 'Розблокувати',
        searchPlaceholder: 'Пошук користувача / каналу…',
        typeFilterLabel: 'Тип',
        typeAll: 'Усі',
        typeBans: 'Бани',
        typeIgnores: 'Ігнор',
        noSearchResults: 'Нічого не знайдено за запитом «{query}».',
        noTypeResults: 'Немає записів цього типу.',
        metaFiltered: 'Знайдено: {found} з {total}',
        manualReason: 'особисте рішення',
        statusSetBan: 'Канал «{channel}» переведено в режим «Бан» (локально).',
        statusSetIgnore: 'Канал «{channel}» переведено в режим «Ігнор» і знято з локального бану.',
        statusUnblocked: 'Користувача «{channel}» повністю розблоковано.',
        statusClearedIgnores: 'Історію ігнорів очищено; локальні бани збережено.',
        statusExported: 'Бекап JSON експортовано.',
        statusImported: 'Імпортовано банів: {count} (об’єднано з поточним списком).',
        statusImportError: 'Некоректний JSON-файл бекапу.'
      },
      toast: {
        tagNotFound: 'Тег не знайдено — натисніть ПКМ по тегу або виділіть текст.',
        tagSaveFailed: 'Не вдалося зберегти тег у налаштуваннях.',
        tagActionBan: 'заблоковано (локальний бан)',
        tagActionIgnore: 'додано до ігнору',
        tagSaved: 'Тег «{label}» {action}.',
        autoIgnored: '«{channel}» приховано за тегом «{tag}»',
        autoBanned: '«{channel}» заблоковано локально за тегом «{tag}»',
        autoBannedChannel: '«{channel}» заблоковано (бан каналу)',
        autoMore: 'Ще {count} автоматичних блоків',
        channelNotFound: 'Канал не знайдено — натисніть ПКМ по картці стріму або посиланню на канал.',
        channelSaveFailed: 'Не вдалося зберегти бан каналу.',
        channelAlreadyBanned: 'Канал «{channel}» уже в локальному бані.',
        channelBanned: 'Канал «{channel}» забанено локально.'
      }
    },

    en: {
      meta: { name: 'English', dateLocale: 'en-US' },
      contextMenu: {
        ignoreTag: 'Ignore tag',
        banTag: 'Block tag',
        banChannel: 'Ban channel'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Settings',
        heading: 'Blocked Twitch Tags',
        langLabel: 'Language',
        tagPlaceholder: 'New tag or keyword (e.g. vtuber)',
        addTitle: 'Add',
        viewAllBans: 'View all bans',
        summary: 'Tags: {total} · Total banned: {banned} · Ignored: {ignored}',
        modeTitle: 'Action for this tag',
        modeIgnore: 'Ignore',
        modeBan: 'Ban (local)',
        notifySection: 'Notifications',
        notifyEnabled: 'Show notifications about automatic blocks',
        notifyIgnore: 'Hidden by tag',
        notifyBan: 'Banned by tag',
        notifyBannedChannel: 'Banned channels',
        notifyTagTitle: 'Notify about this tag',
        notifyTagOff: 'Do not notify about this tag',
        removeTitle: 'Remove tag'
      },
      tag: {
        pageTitle: 'Blocked channels by tag',
        back: '← Back to tag list',
        titleTag: 'Tag: {tag}',
        titleAll: 'All blocked channels and bans',
        exportBtn: 'Export JSON',
        importBtn: 'Import JSON',
        clearTagIgnores: 'Clear tag ignores',
        clearAllIgnores: 'Clear all ignores',
        colChannel: 'User / channel',
        colType: 'Type',
        colReason: 'Tag / reason',
        colDate: 'Date',
        colActions: 'Actions',
        meta: 'Entries: {total} (bans: {bans}, unique ignores: {ignores})',
        empty: 'No recorded users for this tag yet.',
        badgeBan: 'ban',
        badgeIgnore: 'ignore',
        optionIgnore: 'Ignore',
        optionBan: 'Ban',
        unbanBtn: 'Unblock',
        searchPlaceholder: 'Search user / channel…',
        typeFilterLabel: 'Type',
        typeAll: 'All',
        typeBans: 'Bans',
        typeIgnores: 'Ignored',
        noSearchResults: 'Nothing found for “{query}”.',
        noTypeResults: 'No entries of this type.',
        metaFiltered: 'Found: {found} of {total}',
        manualReason: 'manual decision',
        statusSetBan: 'Channel "{channel}" switched to local Ban mode.',
        statusSetIgnore: 'Channel "{channel}" switched to Ignore mode and removed from local bans.',
        statusUnblocked: 'Channel "{channel}" has been completely unblocked.',
        statusClearedIgnores: 'Ignore history cleared; local bans were kept.',
        statusExported: 'JSON backup exported.',
        statusImported: 'Imported bans: {count} (merged with current list).',
        statusImportError: 'Invalid JSON backup file.'
      },
      toast: {
        tagNotFound: 'Tag not found — right-click a tag or select text first.',
        tagSaveFailed: 'Failed to save tag in settings.',
        tagActionBan: 'blocked (local ban)',
        tagActionIgnore: 'added to ignore list',
        tagSaved: 'Tag "{label}" {action}.',
        autoIgnored: '«{channel}» hidden by tag “{tag}”',
        autoBanned: '«{channel}» banned locally by tag “{tag}”',
        autoBannedChannel: '«{channel}» banned (channel ban)',
        autoMore: '{count} more automatic blocks',
        channelNotFound: 'Channel not found — right-click a stream card or channel link.',
        channelSaveFailed: 'Failed to save channel ban.',
        channelAlreadyBanned: 'Channel "{channel}" is already locally banned.',
        channelBanned: 'Channel "{channel}" has been locally banned.'
      }
    },

    de: {
      meta: { name: 'Deutsch', dateLocale: 'de-DE' },
      contextMenu: {
        ignoreTag: 'Tag ignorieren',
        banTag: 'Tag blockieren',
        banChannel: 'Kanal sperren'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Einstellungen',
        heading: 'Blockierte Twitch-Tags',
        langLabel: 'Sprache',
        tagPlaceholder: 'Neuer Tag oder Begriff (z. B. vtuber)',
        addTitle: 'Hinzufügen',
        viewAllBans: 'Alle Sperren anzeigen',
        summary: 'Tags: {total} · Insgesamt gesperrt: {banned} · Ignoriert: {ignored}',
        modeTitle: 'Aktion für diesen Tag',
        modeIgnore: 'Ignorieren',
        modeBan: 'Sperren (lokal)',
        notifySection: 'Benachrichtigungen',
        notifyEnabled: 'Benachrichtigungen über automatische Blockierungen anzeigen',
        notifyIgnore: 'Durch Tag ausgeblendet',
        notifyBan: 'Durch Tag gesperrt',
        notifyBannedChannel: 'Gesperrte Kanäle',
        notifyTagTitle: 'Über diesen Tag benachrichtigen',
        notifyTagOff: 'Über diesen Tag nicht benachrichtigen',
        removeTitle: 'Tag entfernen'
      },
      tag: {
        pageTitle: 'Blockierte Kanäle nach Tag',
        back: '← Zurück zur Tag-Liste',
        titleTag: 'Tag: {tag}',
        titleAll: 'Alle blockierten Kanäle und Sperren',
        exportBtn: 'JSON exportieren',
        importBtn: 'JSON importieren',
        clearTagIgnores: 'Tag-Ignorierungen löschen',
        clearAllIgnores: 'Alle Ignorierungen löschen',
        colChannel: 'Nutzer / Kanal',
        colType: 'Typ',
        colReason: 'Tag / Grund',
        colDate: 'Datum',
        colActions: 'Aktionen',
        meta: 'Einträge: {total} (Sperren: {bans}, eindeutige Ignorierungen: {ignores})',
        empty: 'Für diesen Tag gibt es noch keine erfassten Nutzer.',
        badgeBan: 'sperre',
        badgeIgnore: 'ignorieren',
        optionIgnore: 'Ignorieren',
        optionBan: 'Sperren',
        unbanBtn: 'Entsperren',
        searchPlaceholder: 'Nutzer / Kanal suchen…',
        typeFilterLabel: 'Typ',
        typeAll: 'Alle',
        typeBans: 'Bans',
        typeIgnores: 'Ignoriert',
        noSearchResults: 'Nichts gefunden für „{query}“.',
        noTypeResults: 'Keine Einträge dieses Typs.',
        metaFiltered: 'Gefunden: {found} von {total}',
        manualReason: 'manuelle Entscheidung',
        statusSetBan: 'Kanal „{channel}“ auf lokalen Sperrmodus umgestellt.',
        statusSetIgnore: 'Kanal „{channel}“ auf Ignorieren umgestellt und entsperrt.',
        statusUnblocked: 'Kanal „{channel}“ wurde vollständig entsperrt.',
        statusClearedIgnores: 'Ignorierverlauf gelöscht; lokale Sperren bleiben erhalten.',
        statusExported: 'JSON-Backup exportiert.',
        statusImported: 'Importierte Sperren: {count} (mit aktueller Liste zusammengeführt).',
        statusImportError: 'Ungültige JSON-Backup-Datei.'
      },
      toast: {
        tagNotFound: 'Tag nicht gefunden — Rechtsklick auf einen Tag oder Text markieren.',
        tagSaveFailed: 'Tag konnte nicht in den Einstellungen gespeichert werden.',
        tagActionBan: 'blockiert (lokale Sperre)',
        tagActionIgnore: 'zur Ignorierliste hinzugefügt',
        tagSaved: 'Tag „{label}“ {action}.',
        autoIgnored: '«{channel}» durch Tag „{tag}“ ausgeblendet',
        autoBanned: '«{channel}» lokal durch Tag „{tag}“ gesperrt',
        autoBannedChannel: '«{channel}» gesperrt (Kanalsperre)',
        autoMore: 'Noch {count} automatische Blockierungen',
        channelNotFound: 'Kanal nicht gefunden — Rechtsklick auf eine Stream-Karte oder einen Kanallink.',
        channelSaveFailed: 'Kanalsperre konnte nicht gespeichert werden.',
        channelAlreadyBanned: 'Kanal „{channel}“ ist bereits lokal gesperrt.',
        channelBanned: 'Kanal „{channel}“ wurde lokal gesperrt.'
      }
    },

    pl: {
      meta: { name: 'Polski', dateLocale: 'pl-PL' },
      contextMenu: {
        ignoreTag: 'Ignoruj tag',
        banTag: 'Zablokuj tag',
        banChannel: 'Zbanuj kanał'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Ustawienia',
        heading: 'Zablokowane tagi Twitch',
        langLabel: 'Język',
        tagPlaceholder: 'Nowy tag lub słowo kluczowe (np. vtuber)',
        addTitle: 'Dodaj',
        viewAllBans: 'Zobacz wszystkie bany',
        summary: 'Tagi: {total} · Łącznie zbanowanych: {banned} · Zignorowanych: {ignored}',
        modeTitle: 'Akcja dla tego tagu',
        modeIgnore: 'Ignoruj',
        modeBan: 'Ban (lokalny)',
        notifySection: 'Powiadomienia',
        notifyEnabled: 'Pokazuj powiadomienia o automatycznych blokadach',
        notifyIgnore: 'Ukryte przez tag',
        notifyBan: 'Zablokowane przez tag',
        notifyBannedChannel: 'Zablokowane kanały',
        notifyTagTitle: 'Powiadamiaj o tym tagu',
        notifyTagOff: 'Nie powiadamiaj o tym tagu',
        removeTitle: 'Usuń tag'
      },
      tag: {
        pageTitle: 'Zablokowane kanały według tagu',
        back: '← Powrót do listy tagów',
        titleTag: 'Tag: {tag}',
        titleAll: 'Wszystkie zablokowane kanały i bany',
        exportBtn: 'Eksportuj JSON',
        importBtn: 'Importuj JSON',
        clearTagIgnores: 'Wyczyść ignorowane tagu',
        clearAllIgnores: 'Wyczyść wszystkie ignorowane',
        colChannel: 'Użytkownik / kanał',
        colType: 'Typ',
        colReason: 'Tag / powód',
        colDate: 'Data',
        colActions: 'Akcje',
        meta: 'Wpisy: {total} (bany: {bans}, unikalne ignorowania: {ignores})',
        empty: 'Brak zapisanych użytkowników dla tego tagu.',
        badgeBan: 'ban',
        badgeIgnore: 'ignoruj',
        optionIgnore: 'Ignoruj',
        optionBan: 'Ban',
        unbanBtn: 'Odblokuj',
        searchPlaceholder: 'Szukaj użytkownika / kanału…',
        typeFilterLabel: 'Typ',
        typeAll: 'Wszystkie',
        typeBans: 'Bany',
        typeIgnores: 'Ignorowane',
        noSearchResults: 'Nic nie znaleziono dla „{query}”.',
        noTypeResults: 'Brak wpisów tego typu.',
        metaFiltered: 'Znaleziono: {found} z {total}',
        manualReason: 'decyzja ręczna',
        statusSetBan: 'Kanał „{channel}” przełączono na lokalny Ban.',
        statusSetIgnore: 'Kanał „{channel}” przełączono na Ignoruj i usunięto z banów.',
        statusUnblocked: 'Kanał „{channel}” został całkowicie odblokowany.',
        statusClearedIgnores: 'Historia ignorowanych wyczyszczona; lokalne bany zachowane.',
        statusExported: 'Kopia zapasowa JSON wyeksportowana.',
        statusImported: 'Zaimportowane bany: {count} (połączono z obecną listą).',
        statusImportError: 'Nieprawidłowy plik kopii zapasowej JSON.'
      },
      toast: {
        tagNotFound: 'Nie znaleziono tagu — kliknij PPM na tag lub zaznacz tekst.',
        tagSaveFailed: 'Nie udało się zapisać tagu w ustawieniach.',
        tagActionBan: 'zablokowano (lokalny ban)',
        tagActionIgnore: 'dodano do ignorowanych',
        tagSaved: 'Tag „{label}” {action}.',
        autoIgnored: '«{channel}» ukryto przez tag „{tag}”',
        autoBanned: '«{channel}» zablokowano lokalnie przez tag „{tag}”',
        autoBannedChannel: '«{channel}» zablokowano (blokada kanału)',
        autoMore: 'Jeszcze {count} automatycznych blokad',
        channelNotFound: 'Nie znaleziono kanału — kliknij PPM na kartę streamu lub link do kanału.',
        channelSaveFailed: 'Nie udało się zapisać bana kanału.',
        channelAlreadyBanned: 'Kanał „{channel}” jest już lokalnie zbanowany.',
        channelBanned: 'Kanał „{channel}” został lokalnie zbanowany.'
      }
    },

    lt: {
      meta: { name: 'Lietuvių', dateLocale: 'lt-LT' },
      contextMenu: {
        ignoreTag: 'Ignoruoti žymę',
        banTag: 'Blokuoti žymę',
        banChannel: 'Užblokuoti kanalą'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Nustatymai',
        heading: 'Užblokuotos Twitch žymės',
        langLabel: 'Kalba',
        tagPlaceholder: 'Nauja žymė arba raktažodis (pvz. vtuber)',
        addTitle: 'Pridėti',
        viewAllBans: 'Peržiūrėti visus blokus',
        summary: 'Žymės: {total} · Iš viso užblokuota: {banned} · Ignoruota: {ignored}',
        modeTitle: 'Veiksmas šiai žymei',
        modeIgnore: 'Ignoruoti',
        modeBan: 'Blokuoti (lokaliai)',
        notifySection: 'Pranešimai',
        notifyEnabled: 'Rodyti pranešimus apie automatinius blokavimus',
        notifyIgnore: 'Paslėpta pagal žymą',
        notifyBan: 'Užblokuota pagal žymą',
        notifyBannedChannel: 'Kanalai iš blokavimų',
        notifyTagTitle: 'Pranešti apie šią žymą',
        notifyTagOff: 'Nepranešti apie šią žymą',
        removeTitle: 'Pašalinti žymę'
      },
      tag: {
        pageTitle: 'Užblokuoti kanalai pagal žymę',
        back: '← Grįžti į žymių sąrašą',
        titleTag: 'Žymė: {tag}',
        titleAll: 'Visi užblokuoti kanalai ir blokai',
        exportBtn: 'Eksportuoti JSON',
        importBtn: 'Importuoti JSON',
        clearTagIgnores: 'Išvalyti žymės ignoravimus',
        clearAllIgnores: 'Išvalyti visus ignoravimus',
        colChannel: 'Naudotojas / kanalas',
        colType: 'Tipas',
        colReason: 'Žymė / priežastis',
        colDate: 'Data',
        colActions: 'Veiksmai',
        meta: 'Įrašai: {total} (blokai: {bans}, unikalūs ignoravimai: {ignores})',
        empty: 'Šiai žymei dar nėra užfiksuotų naudotojų.',
        badgeBan: 'blokas',
        badgeIgnore: 'ignoruoti',
        optionIgnore: 'Ignoruoti',
        optionBan: 'Blokuoti',
        unbanBtn: 'Atblokuoti',
        searchPlaceholder: 'Ieškoti vartotojo / kanalo…',
        typeFilterLabel: 'Tipas',
        typeAll: 'Visi',
        typeBans: 'Blokavimai',
        typeIgnores: 'Ignoruojami',
        noSearchResults: 'Pagal „{query}“ nieko nerasta.',
        noTypeResults: 'Šio tipo įrašų nėra.',
        metaFiltered: 'Rasta: {found} iš {total}',
        manualReason: 'rankinis sprendimas',
        statusSetBan: 'Kanalas „{channel}“ perjungtas į lokalų blokavimą.',
        statusSetIgnore: 'Kanalas „{channel}“ perjungtas į ignoravimą ir pašalintas iš blokų.',
        statusUnblocked: 'Kanalas „{channel}“ visiškai atblokuotas.',
        statusClearedIgnores: 'Ignoravimų istorija išvalyta; lokalūs blokai išsaugoti.',
        statusExported: 'JSON atsarginė kopija eksportuota.',
        statusImported: 'Importuoti blokai: {count} (sujungta su esamu sąrašu).',
        statusImportError: 'Neteisingas JSON atsarginės kopijos failas.'
      },
      toast: {
        tagNotFound: 'Žymė nerasta — dešiniuoju mygtuku spustelėkite žymę arba pažymėkite tekstą.',
        tagSaveFailed: 'Nepavyko išsaugoti žymės nustatymuose.',
        tagActionBan: 'užblokuota (lokalus blokas)',
        tagActionIgnore: 'pridėta prie ignoruojamų',
        tagSaved: 'Žymė „{label}“ {action}.',
        autoIgnored: '«{channel}» paslėptas pagal žymą „{tag}”',
        autoBanned: '«{channel}» vietoje užblokuotas pagal žymą „{tag}”',
        autoBannedChannel: '«{channel}» užblokuotas (kanalo blokavimas)',
        autoMore: 'Dar {count} automatinių blokavimų',
        channelNotFound: 'Kanalas nerastas — spustelėkite dešiniuoju mygtuku srauto kortelę arba kanalo nuorodą.',
        channelSaveFailed: 'Nepavyko išsaugoti kanalo blokavimo.',
        channelAlreadyBanned: 'Kanalas „{channel}“ jau užblokuotas lokaliai.',
        channelBanned: 'Kanalas „{channel}“ užblokuotas lokaliai.'
      }
    },

    lv: {
      meta: { name: 'Latviešu', dateLocale: 'lv-LV' },
      contextMenu: {
        ignoreTag: 'Ignorēt birku',
        banTag: 'Bloķēt birku',
        banChannel: 'Bloķēt kanālu'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Iestatījumi',
        heading: 'Bloķētās Twitch birkas',
        langLabel: 'Valoda',
        tagPlaceholder: 'Jauna birka vai atslēgvārds (piem. vtuber)',
        addTitle: 'Pievienot',
        viewAllBans: 'Skatīt visus blokus',
        summary: 'Birkas: {total} · Kopā bloķēts: {banned} · Ignorēts: {ignored}',
        modeTitle: 'Darbība šai birkai',
        modeIgnore: 'Ignorēt',
        modeBan: 'Bloķēt (lokāli)',
        notifySection: 'Paziņojumi',
        notifyEnabled: 'Rādīt paziņojumus par automātiskajiem bloķējumiem',
        notifyIgnore: 'Paslēpts pēc taga',
        notifyBan: 'Bloķēts pēc taga',
        notifyBannedChannel: 'Kanāli no bloķējumiem',
        notifyTagTitle: 'Paziņot par šo tagu',
        notifyTagOff: 'Nepaziņot par šo tagu',
        removeTitle: 'Noņemt birku'
      },
      tag: {
        pageTitle: 'Bloķētie kanāli pēc birkas',
        back: '← Atpakaļ uz birku sarakstu',
        titleTag: 'Birka: {tag}',
        titleAll: 'Visi bloķētie kanāli un bloki',
        exportBtn: 'Eksportēt JSON',
        importBtn: 'Importēt JSON',
        clearTagIgnores: 'Notīrīt birkas ignorējumus',
        clearAllIgnores: 'Notīrīt visus ignorējumus',
        colChannel: 'Lietotājs / kanāls',
        colType: 'Tips',
        colReason: 'Birka / iemesls',
        colDate: 'Datums',
        colActions: 'Darbības',
        meta: 'Ieraksti: {total} (bloki: {bans}, unikāli ignorējumi: {ignores})',
        empty: 'Šai birkai vēl nav reģistrētu lietotāju.',
        badgeBan: 'bloķēts',
        badgeIgnore: 'ignorēt',
        optionIgnore: 'Ignorēt',
        optionBan: 'Bloķēt',
        unbanBtn: 'Atbloķēt',
        searchPlaceholder: 'Meklēt lietotāju / kanālu…',
        typeFilterLabel: 'Tips',
        typeAll: 'Visi',
        typeBans: 'Bloķējumi',
        typeIgnores: 'Ignorētie',
        noSearchResults: 'Pēc vaicājuma „{query}” nekas nav atrasts.',
        noTypeResults: 'Šā tipa ierakstu nav.',
        metaFiltered: 'Atrasts: {found} no {total}',
        manualReason: 'manuāls lēmums',
        statusSetBan: 'Kanāls „{channel}“ pārslēgts uz lokālu bloķēšanu.',
        statusSetIgnore: 'Kanāls „{channel}“ pārslēgts uz ignorēšanu un noņemts no blokiem.',
        statusUnblocked: 'Kanāls „{channel}“ ir pilnībā atbloķēts.',
        statusClearedIgnores: 'Ignorējumu vēsture notīrīta; lokālie bloki saglabāti.',
        statusExported: 'JSON dublējums eksportēts.',
        statusImported: 'Importēti bloki: {count} (apvienots ar pašreizējo sarakstu).',
        statusImportError: 'Nederīgs JSON dublējuma fails.'
      },
      toast: {
        tagNotFound: 'Birka nav atrasta — ar peles labo pogu noklikšķiniet uz birkas vai iezīmējiet tekstu.',
        tagSaveFailed: 'Neizdevās saglabāt birku iestatījumos.',
        tagActionBan: 'bloķēta (lokāls bloks)',
        tagActionIgnore: 'pievienota ignorējamo sarakstam',
        tagSaved: 'Birka „{label}“ {action}.',
        autoIgnored: '«{channel}» paslēpts pēc tagu „{tag}”',
        autoBanned: '«{channel}» lokāli bloķēts pēc tagu „{tag}”',
        autoBannedChannel: '«{channel}» bloķēts (kanāla bloķējums)',
        autoMore: 'Vēl {count} automātiski bloķējumi',
        channelNotFound: 'Kanāls nav atrasts — ar peles labo pogu noklikšķiniet uz straumes kartītes vai kanāla saites.',
        channelSaveFailed: 'Neizdevās saglabāt kanāla bloķēšanu.',
        channelAlreadyBanned: 'Kanāls „{channel}“ jau ir lokāli bloķēts.',
        channelBanned: 'Kanāls „{channel}“ ir lokāli bloķēts.'
      }
    },

    et: {
      meta: { name: 'Eesti', dateLocale: 'et-EE' },
      contextMenu: {
        ignoreTag: 'Eira silti',
        banTag: 'Blokeeri silt',
        banChannel: 'Blokeeri kanal'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Seaded',
        heading: 'Blokeeritud Twitchi sildid',
        langLabel: 'Keel',
        tagPlaceholder: 'Uus silt või märksõna (nt vtuber)',
        addTitle: 'Lisa',
        viewAllBans: 'Vaata kõiki blokeeringuid',
        summary: 'Silte: {total} · Kokku blokeeritud: {banned} · Eiratud: {ignored}',
        modeTitle: 'Toiming selle sildi jaoks',
        modeIgnore: 'Eira',
        modeBan: 'Blokeeri (kohalik)',
        notifySection: 'Teavitused',
        notifyEnabled: 'Kuva automaatsete blokeeringute teavitused',
        notifyIgnore: 'Peidetud sildi järgi',
        notifyBan: 'Blokeeritud sildi järgi',
        notifyBannedChannel: 'Blokeeritud kanalid',
        notifyTagTitle: 'Teavita selle sildi kohta',
        notifyTagOff: 'Ära teavita selle sildi kohta',
        removeTitle: 'Eemalda silt'
      },
      tag: {
        pageTitle: 'Blokeeritud kanalid sildi järgi',
        back: '← Tagasi siltide loendisse',
        titleTag: 'Silt: {tag}',
        titleAll: 'Kõik blokeeritud kanalid ja blokeeringud',
        exportBtn: 'Ekspordi JSON',
        importBtn: 'Impordi JSON',
        clearTagIgnores: 'Tühjenda sildi eiramised',
        clearAllIgnores: 'Tühjenda kõik eiramised',
        colChannel: 'Kasutaja / kanal',
        colType: 'Tüüp',
        colReason: 'Silt / põhjus',
        colDate: 'Kuupäev',
        colActions: 'Toimingud',
        meta: 'Kirjeid: {total} (blokeeringuid: {bans}, unikaalseid eiramisi: {ignores})',
        empty: 'Selle sildi jaoks pole veel kirjeid.',
        badgeBan: 'blokeering',
        badgeIgnore: 'eira',
        optionIgnore: 'Eira',
        optionBan: 'Blokeeri',
        unbanBtn: 'Tühista blokeering',
        searchPlaceholder: 'Otsi kasutajat / kanalit…',
        typeFilterLabel: 'Tüüp',
        typeAll: 'Kõik',
        typeBans: 'Blokeeringud',
        typeIgnores: 'Ignoreeritud',
        noSearchResults: 'Päringule „{query}” ei leitud midagi.',
        noTypeResults: 'Seda tüüpi kirjeid pole.',
        metaFiltered: 'Leitud: {found} / {total}',
        manualReason: 'käsitsi otsus',
        statusSetBan: 'Kanal „{channel}“ lülitati kohalikule blokeerimisele.',
        statusSetIgnore: 'Kanal „{channel}“ lülitati eiramisele ja eemaldati blokeeringutest.',
        statusUnblocked: 'Kanal „{channel}“ on täielikult blokeeringust vabastatud.',
        statusClearedIgnores: 'Eiramiste ajalugu tühjendatud; kohalikud blokeeringud säilitati.',
        statusExported: 'JSON-varukoopia eksporditud.',
        statusImported: 'Imporditud blokeeringuid: {count} (ühendatud praeguse loendiga).',
        statusImportError: 'Vigane JSON-varukoopia fail.'
      },
      toast: {
        tagNotFound: 'Silti ei leitud — tee sildil paremklõps või vali tekst.',
        tagSaveFailed: 'Sildi salvestamine seadetesse ebaõnnestus.',
        tagActionBan: 'blokeeritud (kohalik blokeering)',
        tagActionIgnore: 'lisatud eiramisloendisse',
        tagSaved: 'Silt „{label}“ {action}.',
        autoIgnored: '«{channel}» peidetud sildi „{tag}” järgi',
        autoBanned: '«{channel}» kohalikult blokeeritud sildi „{tag}” järgi',
        autoBannedChannel: '«{channel}» blokeeritud (kanali blokeering)',
        autoMore: 'Veel {count} automaatset blokeeringut',
        channelNotFound: 'Kanalit ei leitud — tee striimikaardil või kanalilingil paremklõps.',
        channelSaveFailed: 'Kanali blokeeringu salvestamine ebaõnnestus.',
        channelAlreadyBanned: 'Kanal „{channel}“ on juba kohalikult blokeeritud.',
        channelBanned: 'Kanal „{channel}“ on kohalikult blokeeritud.'
      }
    },

    nb: {
      meta: { name: 'Norsk', dateLocale: 'nb-NO' },
      contextMenu: {
        ignoreTag: 'Ignorer tagg',
        banTag: 'Blokker tagg',
        banChannel: 'Utesteng kanal'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Innstillinger',
        heading: 'Blokkerte Twitch-tagger',
        langLabel: 'Språk',
        tagPlaceholder: 'Ny tagg eller nøkkelord (f.eks. vtuber)',
        addTitle: 'Legg til',
        viewAllBans: 'Vis alle blokkeringer',
        summary: 'Tagger: {total} · Totalt blokkert: {banned} · Ignorert: {ignored}',
        modeTitle: 'Handling for denne taggen',
        modeIgnore: 'Ignorer',
        modeBan: 'Blokker (lokalt)',
        notifySection: 'Varsler',
        notifyEnabled: 'Vis varsler om automatiske blokkeringer',
        notifyIgnore: 'Skjult etter tagg',
        notifyBan: 'Blokkert etter tagg',
        notifyBannedChannel: 'Blokkerte kanaler',
        notifyTagTitle: 'Varsle om denne taggen',
        notifyTagOff: 'Ikke varsle om denne taggen',
        removeTitle: 'Fjern tagg'
      },
      tag: {
        pageTitle: 'Blokkerte kanaler etter tagg',
        back: '← Tilbake til tagglisten',
        titleTag: 'Tagg: {tag}',
        titleAll: 'Alle blokkerte kanaler og utestengelser',
        exportBtn: 'Eksporter JSON',
        importBtn: 'Importer JSON',
        clearTagIgnores: 'Tøm tagg-ignoreringer',
        clearAllIgnores: 'Tøm alle ignoreringer',
        colChannel: 'Bruker / kanal',
        colType: 'Type',
        colReason: 'Tagg / årsak',
        colDate: 'Dato',
        colActions: 'Handlinger',
        meta: 'Oppføringer: {total} (utestengelser: {bans}, unike ignoreringer: {ignores})',
        empty: 'Ingen registrerte brukere for denne taggen ennå.',
        badgeBan: 'blokkert',
        badgeIgnore: 'ignorer',
        optionIgnore: 'Ignorer',
        optionBan: 'Blokker',
        unbanBtn: 'Fjern blokkering',
        searchPlaceholder: 'Søk etter bruker / kanal…',
        typeFilterLabel: 'Type',
        typeAll: 'Alle',
        typeBans: 'Bans',
        typeIgnores: 'Ignorert',
        noSearchResults: 'Fant ingenting for «{query}».',
        noTypeResults: 'Ingen oppføringer av denne typen.',
        metaFiltered: 'Fant: {found} av {total}',
        manualReason: 'manuell beslutning',
        statusSetBan: 'Kanalen «{channel}» er satt til lokal blokkering.',
        statusSetIgnore: 'Kanalen «{channel}» er satt til ignorer og fjernet fra blokkeringer.',
        statusUnblocked: 'Kanalen «{channel}» er fullstendig avblokkert.',
        statusClearedIgnores: 'Ignoreringsloggen er tømt; lokale blokkeringer beholdes.',
        statusExported: 'JSON-sikkerhetskopi eksportert.',
        statusImported: 'Importerte blokkeringer: {count} (slått sammen med gjeldende liste).',
        statusImportError: 'Ugyldig JSON-sikkerhetskopifil.'
      },
      toast: {
        tagNotFound: 'Fant ingen tagg — høyreklikk på en tagg eller merk tekst.',
        tagSaveFailed: 'Kunne ikke lagre taggen i innstillingene.',
        tagActionBan: 'blokkert (lokal utestengelse)',
        tagActionIgnore: 'lagt til i ignoreringslisten',
        tagSaved: 'Taggen «{label}» {action}.',
        autoIgnored: '«{channel}» skjult etter taggen «{tag}»',
        autoBanned: '«{channel}» blokkert lokalt etter taggen «{tag}»',
        autoBannedChannel: '«{channel}» blokkert (kanalblokkering)',
        autoMore: '{count} flere automatiske blokkeringer',
        channelNotFound: 'Fant ingen kanal — høyreklikk på et strømmekort eller en kanallenke.',
        channelSaveFailed: 'Kunne ikke lagre kanalblokkeringen.',
        channelAlreadyBanned: 'Kanalen «{channel}» er allerede lokalt blokkert.',
        channelBanned: 'Kanalen «{channel}» er lokalt blokkert.'
      }
    },

    sv: {
      meta: { name: 'Svenska', dateLocale: 'sv-SE' },
      contextMenu: {
        ignoreTag: 'Ignorera tagg',
        banTag: 'Blockera tagg',
        banChannel: 'Bannlys kanal'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Inställningar',
        heading: 'Blockerade Twitch-taggar',
        langLabel: 'Språk',
        tagPlaceholder: 'Ny tagg eller nyckelord (t.ex. vtuber)',
        addTitle: 'Lägg till',
        viewAllBans: 'Visa alla blockeringar',
        summary: 'Taggar: {total} · Totalt blockerade: {banned} · Ignorerade: {ignored}',
        modeTitle: 'Åtgärd för denna tagg',
        modeIgnore: 'Ignorera',
        modeBan: 'Blockera (lokalt)',
        notifySection: 'Aviseringar',
        notifyEnabled: 'Visa aviseringar om automatiska blockeringar',
        notifyIgnore: 'Dolda efter tagg',
        notifyBan: 'Blockerade efter tagg',
        notifyBannedChannel: 'Blockerade kanaler',
        notifyTagTitle: 'Avisera om denna tagg',
        notifyTagOff: 'Avisera inte om denna tagg',
        removeTitle: 'Ta bort tagg'
      },
      tag: {
        pageTitle: 'Blockerade kanaler efter tagg',
        back: '← Tillbaka till tagglistan',
        titleTag: 'Tagg: {tag}',
        titleAll: 'Alla blockerade kanaler och bannlysningar',
        exportBtn: 'Exportera JSON',
        importBtn: 'Importera JSON',
        clearTagIgnores: 'Rensa taggens ignoreringar',
        clearAllIgnores: 'Rensa alla ignoreringar',
        colChannel: 'Användare / kanal',
        colType: 'Typ',
        colReason: 'Tagg / orsak',
        colDate: 'Datum',
        colActions: 'Åtgärder',
        meta: 'Poster: {total} (bannlysningar: {bans}, unika ignoreringar: {ignores})',
        empty: 'Inga registrerade användare för denna tagg ännu.',
        badgeBan: 'bannlyst',
        badgeIgnore: 'ignorera',
        optionIgnore: 'Ignorera',
        optionBan: 'Bannlys',
        unbanBtn: 'Avblockera',
        searchPlaceholder: 'Sök användare / kanal…',
        typeFilterLabel: 'Typ',
        typeAll: 'Alla',
        typeBans: 'Bans',
        typeIgnores: 'Ignorerade',
        noSearchResults: 'Inget hittades för «{query}».',
        noTypeResults: 'Inga poster av den här typen.',
        metaFiltered: 'Hittade: {found} av {total}',
        manualReason: 'manuellt beslut',
        statusSetBan: 'Kanalen ”{channel}” har ändrats till lokal bannlysning.',
        statusSetIgnore: 'Kanalen ”{channel}” har ändrats till ignorera och tagits bort från bannlysningar.',
        statusUnblocked: 'Kanalen ”{channel}” har avblockerats helt.',
        statusClearedIgnores: 'Ignoreringshistoriken rensad; lokala bannlysningar behölls.',
        statusExported: 'JSON-säkerhetskopia exporterad.',
        statusImported: 'Importerade bannlysningar: {count} (sammanslagna med nuvarande lista).',
        statusImportError: 'Ogiltig JSON-säkerhetskopia.'
      },
      toast: {
        tagNotFound: 'Taggen hittades inte — högerklicka på en tagg eller markera text.',
        tagSaveFailed: 'Kunde inte spara taggen i inställningarna.',
        tagActionBan: 'blockerad (lokal bannlysning)',
        tagActionIgnore: 'tillagd i ignoreringslistan',
        tagSaved: 'Taggen ”{label}” {action}.',
        autoIgnored: '«{channel}» dold efter taggen «{tag}»',
        autoBanned: '«{channel}» blockerad lokalt efter taggen «{tag}»',
        autoBannedChannel: '«{channel}» blockerad (kanalblockering)',
        autoMore: '{count} fler automatiska blockeringar',
        channelNotFound: 'Kanalen hittades inte — högerklicka på ett streamkort eller en kanallänk.',
        channelSaveFailed: 'Kunde inte spara kanalbannlysningen.',
        channelAlreadyBanned: 'Kanalen ”{channel}” är redan lokalt bannlyst.',
        channelBanned: 'Kanalen ”{channel}” har bannlysts lokalt.'
      }
    },

    fi: {
      meta: { name: 'Suomi', dateLocale: 'fi-FI' },
      contextMenu: {
        ignoreTag: 'Ohita tunniste',
        banTag: 'Estä tunniste',
        banChannel: 'Estä kanava'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Asetukset',
        heading: 'Estetyt Twitch-tunnisteet',
        langLabel: 'Kieli',
        tagPlaceholder: 'Uusi tunniste tai hakusana (esim. vtuber)',
        addTitle: 'Lisää',
        viewAllBans: 'Näytä kaikki estot',
        summary: 'Tunnisteita: {total} · Estetty yhteensä: {banned} · Ohitettu: {ignored}',
        modeTitle: 'Toiminto tälle tunnisteelle',
        modeIgnore: 'Ohita',
        modeBan: 'Esto (paikallinen)',
        notifySection: 'Ilmoitukset',
        notifyEnabled: 'Näytä ilmoitukset automaattisista estoista',
        notifyIgnore: 'Piilotettu tagin perusteella',
        notifyBan: 'Estetty tagin perusteella',
        notifyBannedChannel: 'Estetyt kanavat',
        notifyTagTitle: 'Ilmoita tästä tagista',
        notifyTagOff: 'Älä ilmoita tästä tagista',
        removeTitle: 'Poista tunniste'
      },
      tag: {
        pageTitle: 'Estetyt kanavat tunnisteen mukaan',
        back: '← Takaisin tunnistelistaan',
        titleTag: 'Tunniste: {tag}',
        titleAll: 'Kaikki estetyt kanavat ja estot',
        exportBtn: 'Vie JSON',
        importBtn: 'Tuo JSON',
        clearTagIgnores: 'Tyhjennä tunnisteen ohitukset',
        clearAllIgnores: 'Tyhjennä kaikki ohitukset',
        colChannel: 'Käyttäjä / kanava',
        colType: 'Tyyppi',
        colReason: 'Tunniste / syy',
        colDate: 'Päivämäärä',
        colActions: 'Toiminnot',
        meta: 'Merkintöjä: {total} (estoja: {bans}, yksilöllisiä ohituksia: {ignores})',
        empty: 'Tälle tunnisteelle ei ole vielä tallennettuja käyttäjiä.',
        badgeBan: 'esto',
        badgeIgnore: 'ohita',
        optionIgnore: 'Ohita',
        optionBan: 'Esto',
        unbanBtn: 'Poista esto',
        searchPlaceholder: 'Hae käyttäjää / kanavaa…',
        typeFilterLabel: 'Tyyppi',
        typeAll: 'Kaikki',
        typeBans: 'Estot',
        typeIgnores: 'Ohitetut',
        noSearchResults: 'Haulla «{query}» ei löytynyt mitään.',
        noTypeResults: 'Tämän tyyppisiä merkintöjä ei ole.',
        metaFiltered: 'Löytyi: {found} / {total}',
        manualReason: 'manuaalinen päätös',
        statusSetBan: 'Kanava ”{channel}” vaihdettiin paikalliseen estoon.',
        statusSetIgnore: 'Kanava ”{channel}” vaihdettiin ohitukseen ja poistettiin estoista.',
        statusUnblocked: 'Kanavan ”{channel}” esto poistettiin kokonaan.',
        statusClearedIgnores: 'Ohitushistoria tyhjennetty; paikalliset estot säilytettiin.',
        statusExported: 'JSON-varmuuskopio viety.',
        statusImported: 'Tuodut estot: {count} (yhdistetty nykyiseen listaan).',
        statusImportError: 'Virheellinen JSON-varmuuskopiotiedosto.'
      },
      toast: {
        tagNotFound: 'Tunnistetta ei löytynyt — napsauta tunnistetta hiiren oikealla tai valitse teksti.',
        tagSaveFailed: 'Tunnisteen tallentaminen asetuksiin epäonnistui.',
        tagActionBan: 'estetty (paikallinen esto)',
        tagActionIgnore: 'lisätty ohituslistalle',
        tagSaved: 'Tunniste ”{label}” {action}.',
        autoIgnored: '«{channel}» piilotettu tagin «{tag}» perusteella',
        autoBanned: '«{channel}» estetty paikallisesti tagin «{tag}» perusteella',
        autoBannedChannel: '«{channel}» estetty (kanavan esto)',
        autoMore: '{count} automaattista estoa lisää',
        channelNotFound: 'Kanavaa ei löytynyt — napsauta lähetyskorttia tai kanavalinkkiä hiiren oikealla.',
        channelSaveFailed: 'Kanavan eston tallentaminen epäonnistui.',
        channelAlreadyBanned: 'Kanava ”{channel}” on jo estetty paikallisesti.',
        channelBanned: 'Kanava ”{channel}” on estetty paikallisesti.'
      }
    },

    nl: {
      meta: { name: 'Nederlands', dateLocale: 'nl-NL' },
      contextMenu: {
        ignoreTag: 'Tag negeren',
        banTag: 'Tag blokkeren',
        banChannel: 'Kanaal verbannen'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Instellingen',
        heading: 'Geblokkeerde Twitch-tags',
        langLabel: 'Taal',
        tagPlaceholder: 'Nieuwe tag of trefwoord (bijv. vtuber)',
        addTitle: 'Toevoegen',
        viewAllBans: 'Alle bans bekijken',
        summary: 'Tags: {total} · Totaal geblokkeerd: {banned} · Genegeerd: {ignored}',
        modeTitle: 'Actie voor deze tag',
        modeIgnore: 'Negeren',
        modeBan: 'Ban (lokaal)',
        notifySection: 'Meldingen',
        notifyEnabled: 'Meldingen tonen over automatische blokkades',
        notifyIgnore: 'Verborgen door tag',
        notifyBan: 'Geblokkeerd door tag',
        notifyBannedChannel: 'Geblokkeerde kanalen',
        notifyTagTitle: 'Melden voor deze tag',
        notifyTagOff: 'Niet melden voor deze tag',
        removeTitle: 'Tag verwijderen'
      },
      tag: {
        pageTitle: 'Geblokkeerde kanalen per tag',
        back: '← Terug naar taglijst',
        titleTag: 'Tag: {tag}',
        titleAll: 'Alle geblokkeerde kanalen en bans',
        exportBtn: 'JSON exporteren',
        importBtn: 'JSON importeren',
        clearTagIgnores: 'Genegeerde van tag wissen',
        clearAllIgnores: 'Alle genegeerde wissen',
        colChannel: 'Gebruiker / kanaal',
        colType: 'Type',
        colReason: 'Tag / reden',
        colDate: 'Datum',
        colActions: 'Acties',
        meta: 'Items: {total} (bans: {bans}, unieke genegeerde: {ignores})',
        empty: 'Nog geen geregistreerde gebruikers voor deze tag.',
        badgeBan: 'ban',
        badgeIgnore: 'negeren',
        optionIgnore: 'Negeren',
        optionBan: 'Ban',
        unbanBtn: 'Deblokkeren',
        searchPlaceholder: 'Zoek gebruiker / kanaal…',
        typeFilterLabel: 'Type',
        typeAll: 'Alle',
        typeBans: 'Bans',
        typeIgnores: 'Genegeerd',
        noSearchResults: 'Niets gevonden voor „{query}”.',
        noTypeResults: 'Geen items van dit type.',
        metaFiltered: 'Gevonden: {found} van {total}',
        manualReason: 'handmatige beslissing',
        statusSetBan: 'Kanaal "{channel}" overgeschakeld naar lokale ban.',
        statusSetIgnore: 'Kanaal "{channel}" overgeschakeld naar negeren en verwijderd uit bans.',
        statusUnblocked: 'Kanaal "{channel}" is volledig gedeblokkeerd.',
        statusClearedIgnores: 'Negeergeschiedenis gewist; lokale bans zijn behouden.',
        statusExported: 'JSON-back-up geëxporteerd.',
        statusImported: 'Geïmporteerde bans: {count} (samengevoegd met huidige lijst).',
        statusImportError: 'Ongeldig JSON-back-upbestand.'
      },
      toast: {
        tagNotFound: 'Tag niet gevonden — klik met rechts op een tag of selecteer tekst.',
        tagSaveFailed: 'Kan tag niet opslaan in instellingen.',
        tagActionBan: 'geblokkeerd (lokale ban)',
        tagActionIgnore: 'toegevoegd aan negeerlijst',
        tagSaved: 'Tag "{label}" {action}.',
        autoIgnored: '«{channel}» verborgen door tag “{tag}”',
        autoBanned: '«{channel}» lokaal geblokkeerd door tag “{tag}”',
        autoBannedChannel: '«{channel}» geblokkeerd (kanaalblokkade)',
        autoMore: 'Nog {count} automatische blokkades',
        channelNotFound: 'Kanaal niet gevonden — klik met rechts op een streamkaart of kanaallink.',
        channelSaveFailed: 'Kan kanaalban niet opslaan.',
        channelAlreadyBanned: 'Kanaal "{channel}" is al lokaal verbannen.',
        channelBanned: 'Kanaal "{channel}" is lokaal verbannen.'
      }
    },

    fr: {
      meta: { name: 'Français', dateLocale: 'fr-FR' },
      contextMenu: {
        ignoreTag: 'Ignorer le tag',
        banTag: 'Bloquer le tag',
        banChannel: 'Bannir la chaîne'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Paramètres',
        heading: 'Tags Twitch bloqués',
        langLabel: 'Langue',
        tagPlaceholder: 'Nouveau tag ou mot-clé (ex. vtuber)',
        addTitle: 'Ajouter',
        viewAllBans: 'Voir tous les bannissements',
        summary: 'Tags : {total} · Total bannis : {banned} · Ignorés : {ignored}',
        modeTitle: 'Action pour ce tag',
        modeIgnore: 'Ignorer',
        modeBan: 'Bannir (local)',
        notifySection: 'Notifications',
        notifyEnabled: 'Afficher les notifications de blocage automatique',
        notifyIgnore: 'Masqués par tag',
        notifyBan: 'Bloqués par tag',
        notifyBannedChannel: 'Chaînes bloquées',
        notifyTagTitle: 'Notifier pour ce tag',
        notifyTagOff: 'Ne pas notifier pour ce tag',
        removeTitle: 'Supprimer le tag'
      },
      tag: {
        pageTitle: 'Chaînes bloquées par tag',
        back: '← Retour à la liste des tags',
        titleTag: 'Tag : {tag}',
        titleAll: 'Toutes les chaînes bloquées et bannissements',
        exportBtn: 'Exporter JSON',
        importBtn: 'Importer JSON',
        clearTagIgnores: 'Effacer les ignorés du tag',
        clearAllIgnores: 'Effacer tous les ignorés',
        colChannel: 'Utilisateur / chaîne',
        colType: 'Type',
        colReason: 'Tag / raison',
        colDate: 'Date',
        colActions: 'Actions',
        meta: 'Entrées : {total} (bannissements : {bans}, ignorés uniques : {ignores})',
        empty: 'Aucun utilisateur enregistré pour ce tag pour le moment.',
        badgeBan: 'banni',
        badgeIgnore: 'ignoré',
        optionIgnore: 'Ignorer',
        optionBan: 'Bannir',
        unbanBtn: 'Débloquer',
        searchPlaceholder: 'Rechercher un utilisateur / une chaîne…',
        typeFilterLabel: 'Type',
        typeAll: 'Tous',
        typeBans: 'Bans',
        typeIgnores: 'Ignorés',
        noSearchResults: 'Aucun résultat pour « {query} ».',
        noTypeResults: 'Aucune entrée de ce type.',
        metaFiltered: 'Trouvé : {found} sur {total}',
        manualReason: 'décision manuelle',
        statusSetBan: 'La chaîne « {channel} » est passée en bannissement local.',
        statusSetIgnore: 'La chaîne « {channel} » est passée en mode Ignorer et retirée des bannissements.',
        statusUnblocked: 'La chaîne « {channel} » a été entièrement débloquée.',
        statusClearedIgnores: 'Historique des ignorés effacé ; bannissements locaux conservés.',
        statusExported: 'Sauvegarde JSON exportée.',
        statusImported: 'Bannissements importés : {count} (fusionnés avec la liste actuelle).',
        statusImportError: 'Fichier de sauvegarde JSON invalide.'
      },
      toast: {
        tagNotFound: 'Tag introuvable — faites un clic droit sur un tag ou sélectionnez du texte.',
        tagSaveFailed: 'Impossible d’enregistrer le tag dans les paramètres.',
        tagActionBan: 'bloqué (bannissement local)',
        tagActionIgnore: 'ajouté à la liste des ignorés',
        tagSaved: 'Tag « {label} » {action}.',
        autoIgnored: '« {channel} » masqué par le tag « {tag} »',
        autoBanned: '« {channel} » bloqué localement par le tag « {tag} »',
        autoBannedChannel: '« {channel} » bloqué (blocage de la chaîne)',
        autoMore: '{count} autres blocages automatiques',
        channelNotFound: 'Chaîne introuvable — faites un clic droit sur une carte de stream ou un lien de chaîne.',
        channelSaveFailed: 'Impossible d’enregistrer le bannissement de la chaîne.',
        channelAlreadyBanned: 'La chaîne « {channel} » est déjà bannie localement.',
        channelBanned: 'La chaîne « {channel} » a été bannie localement.'
      }
    },

    sk: {
      meta: { name: 'Slovenčina', dateLocale: 'sk-SK' },
      contextMenu: {
        ignoreTag: 'Ignorovať značku',
        banTag: 'Zablokovať značku',
        banChannel: 'Zabanovať kanál'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Nastavenia',
        heading: 'Zablokované značky Twitch',
        langLabel: 'Jazyk',
        tagPlaceholder: 'Nová značka alebo kľúčové slovo (napr. vtuber)',
        addTitle: 'Pridať',
        viewAllBans: 'Zobraziť všetky bany',
        summary: 'Značky: {total} · Celkom zablokovaných: {banned} · Ignorovaných: {ignored}',
        modeTitle: 'Akcia pre túto značku',
        modeIgnore: 'Ignorovať',
        modeBan: 'Ban (lokálne)',
        notifySection: 'Upozornenia',
        notifyEnabled: 'Zobrazovať upozornenia na automatické blokovanie',
        notifyIgnore: 'Skryté podľa značky',
        notifyBan: 'Zablokované podľa značky',
        notifyBannedChannel: 'Zablokované kanály',
        notifyTagTitle: 'Upozorniť na túto značku',
        notifyTagOff: 'Neupozorňovať na túto značku',
        removeTitle: 'Odstrániť značku'
      },
      tag: {
        pageTitle: 'Zablokované kanály podľa značky',
        back: '← Späť na zoznam značiek',
        titleTag: 'Značka: {tag}',
        titleAll: 'Všetky zablokované kanály a bany',
        exportBtn: 'Exportovať JSON',
        importBtn: 'Importovať JSON',
        clearTagIgnores: 'Vymazať ignorované značky',
        clearAllIgnores: 'Vymazať všetky ignorované',
        colChannel: 'Používateľ / kanál',
        colType: 'Typ',
        colReason: 'Značka / dôvod',
        colDate: 'Dátum',
        colActions: 'Akcie',
        meta: 'Záznamy: {total} (bany: {bans}, jedinečné ignorovania: {ignores})',
        empty: 'Pre túto značku zatiaľ nie sú žiadni zaznamenaní používatelia.',
        badgeBan: 'ban',
        badgeIgnore: 'ignorovať',
        optionIgnore: 'Ignorovať',
        optionBan: 'Ban',
        unbanBtn: 'Odblokovať',
        searchPlaceholder: 'Hľadať používateľa / kanál…',
        typeFilterLabel: 'Typ',
        typeAll: 'Všetko',
        typeBans: 'Bany',
        typeIgnores: 'Ignorované',
        noSearchResults: 'Nič sa nenašlo pre „{query}“.',
        noTypeResults: 'Žiadne záznamy tohto typu.',
        metaFiltered: 'Nájdené: {found} z {total}',
        manualReason: 'ručné rozhodnutie',
        statusSetBan: 'Kanál „{channel}“ prepnutý do režimu lokálneho banu.',
        statusSetIgnore: 'Kanál „{channel}“ prepnutý do režimu ignorovať a odstránený z banov.',
        statusUnblocked: 'Kanál „{channel}“ bol úplne odblokovaný.',
        statusClearedIgnores: 'História ignorovaných vymazaná; lokálne bany zachované.',
        statusExported: 'Záloha JSON exportovaná.',
        statusImported: 'Importované bany: {count} (zlúčené s aktuálnym zoznamom).',
        statusImportError: 'Neplatný súbor zálohy JSON.'
      },
      toast: {
        tagNotFound: 'Značka sa nenašla — kliknite pravým tlačidlom na značku alebo označte text.',
        tagSaveFailed: 'Nepodarilo sa uložiť značku do nastavení.',
        tagActionBan: 'zablokovaná (lokálny ban)',
        tagActionIgnore: 'pridaná medzi ignorované',
        tagSaved: 'Značka „{label}“ {action}.',
        autoIgnored: '«{channel}» skryté podľa značky „{tag}“',
        autoBanned: '«{channel}» lokálne zablokované podľa značky „{tag}“',
        autoBannedChannel: '«{channel}» zablokované (blokovanie kanála)',
        autoMore: 'Ešte {count} automatických blokovaní',
        channelNotFound: 'Kanál sa nenašiel — kliknite pravým tlačidlom na kartu streamu alebo odkaz na kanál.',
        channelSaveFailed: 'Nepodarilo sa uložiť ban kanála.',
        channelAlreadyBanned: 'Kanál „{channel}“ je už lokálne zabanovaný.',
        channelBanned: 'Kanál „{channel}“ bol lokálne zabanovaný.'
      }
    },

    cs: {
      meta: { name: 'Čeština', dateLocale: 'cs-CZ' },
      contextMenu: {
        ignoreTag: 'Ignorovat štítek',
        banTag: 'Zablokovat štítek',
        banChannel: 'Zabanovat kanál'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Nastavení',
        heading: 'Zablokované štítky Twitch',
        langLabel: 'Jazyk',
        tagPlaceholder: 'Nový štítek nebo klíčové slovo (např. vtuber)',
        addTitle: 'Přidat',
        viewAllBans: 'Zobrazit všechny bany',
        summary: 'Štítky: {total} · Celkem zablokováno: {banned} · Ignorováno: {ignored}',
        modeTitle: 'Akce pro tento štítek',
        modeIgnore: 'Ignorovat',
        modeBan: 'Ban (lokální)',
        notifySection: 'Upozornění',
        notifyEnabled: 'Zobrazovat upozornění na automatická blokování',
        notifyIgnore: 'Skryto podle štítku',
        notifyBan: 'Zablokováno podle štítku',
        notifyBannedChannel: 'Zablokované kanály',
        notifyTagTitle: 'Upozorňovat na tento štítek',
        notifyTagOff: 'Neupozorňovat na tento štítek',
        removeTitle: 'Odebrat štítek'
      },
      tag: {
        pageTitle: 'Zablokované kanály podle štítku',
        back: '← Zpět na seznam štítků',
        titleTag: 'Štítek: {tag}',
        titleAll: 'Všechny zablokované kanály a bany',
        exportBtn: 'Exportovat JSON',
        importBtn: 'Importovat JSON',
        clearTagIgnores: 'Vymazat ignorované štítku',
        clearAllIgnores: 'Vymazat všechna ignorování',
        colChannel: 'Uživatel / kanál',
        colType: 'Typ',
        colReason: 'Štítek / důvod',
        colDate: 'Datum',
        colActions: 'Akce',
        meta: 'Záznamy: {total} (bany: {bans}, jedinečná ignorování: {ignores})',
        empty: 'Pro tento štítek zatím nejsou žádní zaznamenaní uživatelé.',
        badgeBan: 'ban',
        badgeIgnore: 'ignorovat',
        optionIgnore: 'Ignorovat',
        optionBan: 'Ban',
        unbanBtn: 'Odblokovat',
        searchPlaceholder: 'Hledat uživatele / kanál…',
        typeFilterLabel: 'Typ',
        typeAll: 'Vše',
        typeBans: 'Bany',
        typeIgnores: 'Ignorované',
        noSearchResults: 'Pro „{query}“ nic nenalezeno.',
        noTypeResults: 'Žádné záznamy tohoto typu.',
        metaFiltered: 'Nalezeno: {found} z {total}',
        manualReason: 'ruční rozhodnutí',
        statusSetBan: 'Kanál „{channel}“ přepnut do režimu lokálního banu.',
        statusSetIgnore: 'Kanál „{channel}“ přepnut do režimu ignorovat a odstraněn z banů.',
        statusUnblocked: 'Kanál „{channel}“ byl zcela odblokován.',
        statusClearedIgnores: 'Historie ignorování vymazána; lokální bany zachovány.',
        statusExported: 'Záloha JSON exportována.',
        statusImported: 'Importované bany: {count} (sloučeno s aktuálním seznamem).',
        statusImportError: 'Neplatný soubor zálohy JSON.'
      },
      toast: {
        tagNotFound: 'Štítek nenalezen — klikněte pravým tlačítkem na štítek nebo označte text.',
        tagSaveFailed: 'Nepodařilo se uložit štítek do nastavení.',
        tagActionBan: 'zablokován (lokální ban)',
        tagActionIgnore: 'přidán mezi ignorované',
        tagSaved: 'Štítek „{label}“ {action}.',
        autoIgnored: '«{channel}» skryto podle štítku „{tag}“',
        autoBanned: '«{channel}» lokálně zablokováno podle štítku „{tag}“',
        autoBannedChannel: '«{channel}» zablokováno (blokace kanálu)',
        autoMore: 'Ještě {count} automatických blokací',
        channelNotFound: 'Kanál nenalezen — klikněte pravým tlačítkem na kartu streamu nebo odkaz na kanál.',
        channelSaveFailed: 'Nepodařilo se uložit ban kanálu.',
        channelAlreadyBanned: 'Kanál „{channel}“ je už lokálně zabanován.',
        channelBanned: 'Kanál „{channel}“ byl lokálně zabanován.'
      }
    },

    hu: {
      meta: { name: 'Magyar', dateLocale: 'hu-HU' },
      contextMenu: {
        ignoreTag: 'Címke figyelmen kívül hagyása',
        banTag: 'Címke tiltása',
        banChannel: 'Csatorna kitiltása'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Beállítások',
        heading: 'Letiltott Twitch-címkék',
        langLabel: 'Nyelv',
        tagPlaceholder: 'Új címke vagy kulcsszó (pl. vtuber)',
        addTitle: 'Hozzáadás',
        viewAllBans: 'Összes tiltás megtekintése',
        summary: 'Címkék: {total} · Összesen tiltva: {banned} · Figyelmen kívül: {ignored}',
        modeTitle: 'Művelet ehhez a címkéhez',
        modeIgnore: 'Mellőzés',
        modeBan: 'Tiltás (helyi)',
        notifySection: 'Értesítések',
        notifyEnabled: 'Automatikus letiltásokról szóló értesítések megjelenítése',
        notifyIgnore: 'Címke alapján elrejtve',
        notifyBan: 'Címke alapján letiltva',
        notifyBannedChannel: 'Letiltott csatornák',
        notifyTagTitle: 'Értesítés ehhez a címkéhez',
        notifyTagOff: 'Nincs értesítés ehhez a címkéhez',
        removeTitle: 'Címke eltávolítása'
      },
      tag: {
        pageTitle: 'Letiltott csatornák címke szerint',
        back: '← Vissza a címkék listájához',
        titleTag: 'Címke: {tag}',
        titleAll: 'Összes letiltott csatorna és tiltás',
        exportBtn: 'JSON exportálása',
        importBtn: 'JSON importálása',
        clearTagIgnores: 'Címke mellőzéseinek törlése',
        clearAllIgnores: 'Összes mellőzés törlése',
        colChannel: 'Felhasználó / csatorna',
        colType: 'Típus',
        colReason: 'Címke / ok',
        colDate: 'Dátum',
        colActions: 'Műveletek',
        meta: 'Bejegyzések: {total} (tiltások: {bans}, egyedi mellőzések: {ignores})',
        empty: 'Ehhez a címkéhez még nincs rögzített felhasználó.',
        badgeBan: 'tiltva',
        badgeIgnore: 'mellőzve',
        optionIgnore: 'Mellőzés',
        optionBan: 'Tiltás',
        unbanBtn: 'Feloldás',
        searchPlaceholder: 'Felhasználó / csatorna keresése…',
        typeFilterLabel: 'Típus',
        typeAll: 'Mind',
        typeBans: 'Tiltások',
        typeIgnores: 'Figyelmen kívül hagyva',
        noSearchResults: 'Nincs találat erre: „{query}”.',
        noTypeResults: 'Nincs ilyen típusú bejegyzés.',
        metaFiltered: 'Találat: {found} / {total}',
        manualReason: 'kézi döntés',
        statusSetBan: 'A(z) „{channel}” csatorna helyi tiltásra váltva.',
        statusSetIgnore: 'A(z) „{channel}” csatorna mellőzésre váltva és eltávolítva a tiltásokból.',
        statusUnblocked: 'A(z) „{channel}” csatorna teljesen feloldva.',
        statusClearedIgnores: 'Mellőzési előzmények törölve; a helyi tiltások megmaradtak.',
        statusExported: 'JSON biztonsági mentés exportálva.',
        statusImported: 'Importált tiltások: {count} (egyesítve a jelenlegi listával).',
        statusImportError: 'Érvénytelen JSON biztonsági mentési fájl.'
      },
      toast: {
        tagNotFound: 'Címke nem található — kattints jobb gombbal egy címkére vagy jelölj ki szöveget.',
        tagSaveFailed: 'Nem sikerült menteni a címkét a beállításokba.',
        tagActionBan: 'letiltva (helyi tiltás)',
        tagActionIgnore: 'hozzáadva a mellőzöttekhez',
        tagSaved: 'A(z) „{label}” címke {action}.',
        autoIgnored: '«{channel}» elrejtve a(z) „{tag}” címke alapján',
        autoBanned: '«{channel}» helyileg letiltva a(z) „{tag}” címke alapján',
        autoBannedChannel: '«{channel}» letiltva (csatornatiltás)',
        autoMore: 'Még {count} automatikus letiltás',
        channelNotFound: 'Csatorna nem található — kattints jobb gombbal egy stream kártyára vagy csatornalinkre.',
        channelSaveFailed: 'Nem sikerült menteni a csatorna tiltását.',
        channelAlreadyBanned: 'A(z) „{channel}” csatorna már helyileg tiltva van.',
        channelBanned: 'A(z) „{channel}” csatorna helyileg tiltva lett.'
      }
    },

    ro: {
      meta: { name: 'Română', dateLocale: 'ro-RO' },
      contextMenu: {
        ignoreTag: 'Ignoră eticheta',
        banTag: 'Blochează eticheta',
        banChannel: 'Banează canalul'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Setări',
        heading: 'Etichete Twitch blocate',
        langLabel: 'Limbă',
        tagPlaceholder: 'Etichetă sau cuvânt cheie nou (ex. vtuber)',
        addTitle: 'Adaugă',
        viewAllBans: 'Vezi toate banurile',
        summary: 'Etichete: {total} · Total banate: {banned} · Ignorate: {ignored}',
        modeTitle: 'Acțiune pentru această etichetă',
        modeIgnore: 'Ignoră',
        modeBan: 'Ban (local)',
        notifySection: 'Notificări',
        notifyEnabled: 'Afișează notificări despre blocările automate',
        notifyIgnore: 'Ascunse după etichetă',
        notifyBan: 'Blocate după etichetă',
        notifyBannedChannel: 'Canale blocate',
        notifyTagTitle: 'Notifică pentru această etichetă',
        notifyTagOff: 'Nu notifica pentru această etichetă',
        removeTitle: 'Elimină eticheta'
      },
      tag: {
        pageTitle: 'Canale blocate după etichetă',
        back: '← Înapoi la lista de etichete',
        titleTag: 'Etichetă: {tag}',
        titleAll: 'Toate canalele blocate și banurile',
        exportBtn: 'Exportă JSON',
        importBtn: 'Importă JSON',
        clearTagIgnores: 'Șterge ignorările etichetei',
        clearAllIgnores: 'Șterge toate ignorările',
        colChannel: 'Utilizator / canal',
        colType: 'Tip',
        colReason: 'Etichetă / motiv',
        colDate: 'Dată',
        colActions: 'Acțiuni',
        meta: 'Intrări: {total} (banuri: {bans}, ignorări unice: {ignores})',
        empty: 'Încă nu există utilizatori înregistrați pentru această etichetă.',
        badgeBan: 'ban',
        badgeIgnore: 'ignoră',
        optionIgnore: 'Ignoră',
        optionBan: 'Ban',
        unbanBtn: 'Deblochează',
        searchPlaceholder: 'Caută utilizator / canal…',
        typeFilterLabel: 'Tip',
        typeAll: 'Toate',
        typeBans: 'Blocări',
        typeIgnores: 'Ignorate',
        noSearchResults: 'Nimic găsit pentru „{query}”.',
        noTypeResults: 'Nu există intrări de acest tip.',
        metaFiltered: 'Găsite: {found} din {total}',
        manualReason: 'decizie manuală',
        statusSetBan: 'Canalul „{channel}” a fost trecut pe Ban local.',
        statusSetIgnore: 'Canalul „{channel}” a fost trecut pe Ignoră și eliminat din banuri.',
        statusUnblocked: 'Canalul „{channel}” a fost deblocat complet.',
        statusClearedIgnores: 'Istoricul ignorărilor a fost șters; banurile locale au fost păstrate.',
        statusExported: 'Copia de rezervă JSON a fost exportată.',
        statusImported: 'Banuri importate: {count} (îmbinate cu lista curentă).',
        statusImportError: 'Fișier JSON de rezervă invalid.'
      },
      toast: {
        tagNotFound: 'Eticheta nu a fost găsită — clic dreapta pe o etichetă sau selectează text.',
        tagSaveFailed: 'Nu s-a putut salva eticheta în setări.',
        tagActionBan: 'blocată (ban local)',
        tagActionIgnore: 'adăugată la ignorări',
        tagSaved: 'Eticheta „{label}” {action}.',
        autoIgnored: '«{channel}» ascuns după eticheta „{tag}”',
        autoBanned: '«{channel}» blocat local după eticheta „{tag}”',
        autoBannedChannel: '«{channel}» blocat (blocare canal)',
        autoMore: 'Încă {count} blocări automate',
        channelNotFound: 'Canalul nu a fost găsit — clic dreapta pe un card de stream sau link de canal.',
        channelSaveFailed: 'Nu s-a putut salva banul canalului.',
        channelAlreadyBanned: 'Canalul „{channel}” este deja banat local.',
        channelBanned: 'Canalul „{channel}” a fost banat local.'
      }
    },

    bg: {
      meta: { name: 'Български', dateLocale: 'bg-BG' },
      contextMenu: {
        ignoreTag: 'Игнорирай етикет',
        banTag: 'Блокирай етикет',
        banChannel: 'Блокирай канал'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Настройки',
        heading: 'Блокирани етикети в Twitch',
        langLabel: 'Език',
        tagPlaceholder: 'Нов етикет или ключова дума (напр. vtuber)',
        addTitle: 'Добави',
        viewAllBans: 'Виж всички банове',
        summary: 'Етикети: {total} · Общо блокирани: {banned} · Игнорирани: {ignored}',
        modeTitle: 'Действие за този етикет',
        modeIgnore: 'Игнорирай',
        modeBan: 'Бан (локален)',
        notifySection: 'Известия',
        notifyEnabled: 'Показвай известия за автоматичните блокирания',
        notifyIgnore: 'Скрити по етикет',
        notifyBan: 'Блокирани по етикет',
        notifyBannedChannel: 'Блокирани канали',
        notifyTagTitle: 'Известявай за този етикет',
        notifyTagOff: 'Без известия за този етикет',
        removeTitle: 'Премахни етикет'
      },
      tag: {
        pageTitle: 'Блокирани канали по етикет',
        back: '← Обратно към списъка с етикети',
        titleTag: 'Етикет: {tag}',
        titleAll: 'Всички блокирани канали и банове',
        exportBtn: 'Експорт JSON',
        importBtn: 'Импорт JSON',
        clearTagIgnores: 'Изчисти игнорираните за етикета',
        clearAllIgnores: 'Изчисти всички игнорирани',
        colChannel: 'Потребител / канал',
        colType: 'Тип',
        colReason: 'Етикет / причина',
        colDate: 'Дата',
        colActions: 'Действия',
        meta: 'Записи: {total} (банове: {bans}, уникални игнорирани: {ignores})',
        empty: 'Все още няма записани потребители за този етикет.',
        badgeBan: 'бан',
        badgeIgnore: 'игнорирай',
        optionIgnore: 'Игнорирай',
        optionBan: 'Бан',
        unbanBtn: 'Отблокирай',
        searchPlaceholder: 'Търсене на потребител / канал…',
        typeFilterLabel: 'Тип',
        typeAll: 'Всички',
        typeBans: 'Блокировки',
        typeIgnores: 'Игнорирани',
        noSearchResults: 'Нищо не е намерено за „{query}“.',
        noTypeResults: 'Няма записи от този тип.',
        metaFiltered: 'Намерени: {found} от {total}',
        manualReason: 'ръчно решение',
        statusSetBan: 'Каналът „{channel}“ е превключен на локален бан.',
        statusSetIgnore: 'Каналът „{channel}“ е превключен на игнориране и премахнат от бановете.',
        statusUnblocked: 'Каналът „{channel}“ е напълно отблокиран.',
        statusClearedIgnores: 'Историята на игнорираните е изчистена; локалните банове са запазени.',
        statusExported: 'JSON резервното копие е експортирано.',
        statusImported: 'Импортирани банове: {count} (обединени с текущия списък).',
        statusImportError: 'Невалиден JSON файл с резервно копие.'
      },
      toast: {
        tagNotFound: 'Етикетът не е намерен — десен клик върху етикет или маркирайте текст.',
        tagSaveFailed: 'Неуспешно запазване на етикета в настройките.',
        tagActionBan: 'блокиран (локален бан)',
        tagActionIgnore: 'добавен към игнорираните',
        tagSaved: 'Етикетът „{label}“ е {action}.',
        autoIgnored: '«{channel}» скрит по етикет „{tag}“',
        autoBanned: '«{channel}» блокиран локално по етикет „{tag}“',
        autoBannedChannel: '«{channel}» блокиран (блокиране на канал)',
        autoMore: 'Още {count} автоматични блокирания',
        channelNotFound: 'Каналът не е намерен — десен клик върху карта на стрийм или връзка към канал.',
        channelSaveFailed: 'Неуспешно запазване на бана за канала.',
        channelAlreadyBanned: 'Каналът „{channel}“ вече е локално блокиран.',
        channelBanned: 'Каналът „{channel}“ е локално блокиран.'
      }
    },

    sr: {
      meta: { name: 'Српски', dateLocale: 'sr-RS' },
      contextMenu: {
        ignoreTag: 'Игнориши ознаку',
        banTag: 'Блокирај ознаку',
        banChannel: 'Бануј канал'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Подешавања',
        heading: 'Блокиране Twitch ознаке',
        langLabel: 'Језик',
        tagPlaceholder: 'Нова ознака или кључна реч (нпр. vtuber)',
        addTitle: 'Додај',
        viewAllBans: 'Прикажи све банове',
        summary: 'Ознаке: {total} · Укупно бановано: {banned} · Игнорисано: {ignored}',
        modeTitle: 'Радња за ову ознаку',
        modeIgnore: 'Игнориши',
        modeBan: 'Бан (локално)',
        notifySection: 'Obaveštenja',
        notifyEnabled: 'Prikazuj obaveštenja o automatskim blokadama',
        notifyIgnore: 'Sakriveno po oznaci',
        notifyBan: 'Blokirano po oznaci',
        notifyBannedChannel: 'Blokirani kanali',
        notifyTagTitle: 'Obaveštavaj o ovoj oznaci',
        notifyTagOff: 'Ne obaveštavaj o ovoj oznaci',
        removeTitle: 'Уклони ознаку'
      },
      tag: {
        pageTitle: 'Блокирани канали по ознаци',
        back: '← Назад на листу ознака',
        titleTag: 'Ознака: {tag}',
        titleAll: 'Сви блокирани канали и банови',
        exportBtn: 'Извези JSON',
        importBtn: 'Увези JSON',
        clearTagIgnores: 'Обриши игнорисања ознаке',
        clearAllIgnores: 'Обриши сва игнорисања',
        colChannel: 'Корисник / канал',
        colType: 'Тип',
        colReason: 'Ознака / разлог',
        colDate: 'Датум',
        colActions: 'Радње',
        meta: 'Уноси: {total} (банови: {bans}, јединствена игнорисања: {ignores})',
        empty: 'Још нема забележених корисника за ову ознаку.',
        badgeBan: 'бан',
        badgeIgnore: 'игнориши',
        optionIgnore: 'Игнориши',
        optionBan: 'Бан',
        unbanBtn: 'Одблокирај',
        searchPlaceholder: 'Претрага корисника / канала…',
        typeFilterLabel: 'Тип',
        typeAll: 'Све',
        typeBans: 'Блокаде',
        typeIgnores: 'Игнорисани',
        noSearchResults: 'Ништа није пронађено за „{query}“.',
        noTypeResults: 'Нема уноса овог типа.',
        metaFiltered: 'Пронађено: {found} од {total}',
        manualReason: 'ручна одлука',
        statusSetBan: 'Канал „{channel}“ је пребачен на локални бан.',
        statusSetIgnore: 'Канал „{channel}“ је пребачен на игнорисање и уклоњен из банова.',
        statusUnblocked: 'Канал „{channel}“ је потпуно одблокиран.',
        statusClearedIgnores: 'Историја игнорисања је обрисана; локални банови су сачувани.',
        statusExported: 'JSON резервна копија је извезена.',
        statusImported: 'Увезени банови: {count} (спојено са тренутном листом).',
        statusImportError: 'Неисправна JSON датотека резервне копије.'
      },
      toast: {
        tagNotFound: 'Ознака није пронађена — десни клик на ознаку или означите текст.',
        tagSaveFailed: 'Није успело чување ознаке у подешавањима.',
        tagActionBan: 'блокирана (локални бан)',
        tagActionIgnore: 'додата на листу игнорисаних',
        tagSaved: 'Ознака „{label}“ је {action}.',
        autoIgnored: '«{channel}» sakriven po oznaci „{tag}“',
        autoBanned: '«{channel}» lokalno blokiran po oznaci „{tag}“',
        autoBannedChannel: '«{channel}» blokiran (blokada kanala)',
        autoMore: 'Još {count} automatskih blokada',
        channelNotFound: 'Канал није пронађен — десни клик на картицу стрима или линк канала.',
        channelSaveFailed: 'Није успело чување бана канала.',
        channelAlreadyBanned: 'Канал „{channel}“ је већ локално банован.',
        channelBanned: 'Канал „{channel}“ је локално банован.'
      }
    },

    es: {
      meta: { name: 'Español', dateLocale: 'es-ES' },
      contextMenu: {
        ignoreTag: 'Ignorar etiqueta',
        banTag: 'Bloquear etiqueta',
        banChannel: 'Banear canal'
      },
      options: {
        pageTitle: 'Twitch Tag Blocker — Ajustes',
        heading: 'Etiquetas de Twitch bloqueadas',
        langLabel: 'Idioma',
        tagPlaceholder: 'Nueva etiqueta o palabra clave (ej. vtuber)',
        addTitle: 'Añadir',
        viewAllBans: 'Ver todos los bloqueos',
        summary: 'Etiquetas: {total} · Total baneados: {banned} · Ignorados: {ignored}',
        modeTitle: 'Acción para esta etiqueta',
        modeIgnore: 'Ignorar',
        modeBan: 'Ban (local)',
        notifySection: 'Notificaciones',
        notifyEnabled: 'Mostrar notificaciones de bloqueos automáticos',
        notifyIgnore: 'Ocultos por etiqueta',
        notifyBan: 'Bloqueados por etiqueta',
        notifyBannedChannel: 'Canales bloqueados',
        notifyTagTitle: 'Notificar sobre esta etiqueta',
        notifyTagOff: 'No notificar sobre esta etiqueta',
        removeTitle: 'Eliminar etiqueta'
      },
      tag: {
        pageTitle: 'Canales bloqueados por etiqueta',
        back: '← Volver a la lista de etiquetas',
        titleTag: 'Etiqueta: {tag}',
        titleAll: 'Todos los canales bloqueados y bloqueos',
        exportBtn: 'Exportar JSON',
        importBtn: 'Importar JSON',
        clearTagIgnores: 'Borrar ignorados de la etiqueta',
        clearAllIgnores: 'Borrar todos los ignorados',
        colChannel: 'Usuario / canal',
        colType: 'Tipo',
        colReason: 'Etiqueta / motivo',
        colDate: 'Fecha',
        colActions: 'Acciones',
        meta: 'Entradas: {total} (bloqueos: {bans}, ignorados únicos: {ignores})',
        empty: 'Aún no hay usuarios registrados para esta etiqueta.',
        badgeBan: 'ban',
        badgeIgnore: 'ignorar',
        optionIgnore: 'Ignorar',
        optionBan: 'Ban',
        unbanBtn: 'Desbloquear',
        searchPlaceholder: 'Buscar usuario / canal…',
        typeFilterLabel: 'Tipo',
        typeAll: 'Todos',
        typeBans: 'Baneos',
        typeIgnores: 'Ignorados',
        noSearchResults: 'Nada encontrado para «{query}».',
        noTypeResults: 'No hay entradas de este tipo.',
        metaFiltered: 'Encontrados: {found} de {total}',
        manualReason: 'decisión manual',
        statusSetBan: 'Canal «{channel}» cambiado a modo Ban local.',
        statusSetIgnore: 'Canal «{channel}» cambiado a Ignorar y eliminado de los bloqueos.',
        statusUnblocked: 'Canal «{channel}» desbloqueado por completo.',
        statusClearedIgnores: 'Historial de ignorados borrado; los bloqueos locales se conservaron.',
        statusExported: 'Copia de seguridad JSON exportada.',
        statusImported: 'Bloqueos importados: {count} (combinados con la lista actual).',
        statusImportError: 'Archivo de copia de seguridad JSON no válido.'
      },
      toast: {
        tagNotFound: 'Etiqueta no encontrada — haz clic derecho en una etiqueta o selecciona texto.',
        tagSaveFailed: 'No se pudo guardar la etiqueta en los ajustes.',
        tagActionBan: 'bloqueada (ban local)',
        tagActionIgnore: 'añadida a la lista de ignorados',
        tagSaved: 'Etiqueta «{label}» {action}.',
        autoIgnored: '«{channel}» oculto por la etiqueta «{tag}»',
        autoBanned: '«{channel}» bloqueado localmente por la etiqueta «{tag}»',
        autoBannedChannel: '«{channel}» bloqueado (ban del canal)',
        autoMore: '{count} bloqueos automáticos más',
        channelNotFound: 'Canal no encontrado — haz clic derecho en una tarjeta de stream o enlace del canal.',
        channelSaveFailed: 'No se pudo guardar el bloqueo del canal.',
        channelAlreadyBanned: 'El canal «{channel}» ya está bloqueado localmente.',
        channelBanned: 'El canal «{channel}» ha sido bloqueado localmente.'
      }
    }
  };

  const DEFAULT_FALLBACK = 'en';

  function getAvailableLanguages() {
    return Object.keys(MESSAGES).map((code) => ({
      code,
      name: MESSAGES[code]?.meta?.name || code
    }));
  }

  function normalizeLang(code) {
    const clean = String(code || '').trim().toLowerCase();
    if (MESSAGES[clean]) return clean;
    if (LANG_ALIASES[clean]) return LANG_ALIASES[clean];
    const base = clean.split(/[-_]/)[0];
    if (MESSAGES[base]) return base;
    if (LANG_ALIASES[base]) return LANG_ALIASES[base];
    return null;
  }

  function getDateLocale(lang) {
    const active = normalizeLang(lang) || DEFAULT_FALLBACK;
    return MESSAGES[active]?.meta?.dateLocale || 'en-US';
  }

  function detectDefaultLang() {
    const browserLang =
      global.navigator?.language ||
      (Array.isArray(global.navigator?.languages) ? global.navigator.languages[0] : '') ||
      '';
    return normalizeLang(browserLang) || DEFAULT_FALLBACK;
  }

  function getNested(obj, path) {
    return String(path || '')
      .split('.')
      .reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }

  function translate(lang, key, vars) {
    const active = normalizeLang(lang) || DEFAULT_FALLBACK;
    let template = getNested(MESSAGES[active], key);
    if (template === undefined) {
      template = getNested(MESSAGES[DEFAULT_FALLBACK], key);
    }
    if (template === undefined) return key;

    if (!vars || typeof vars !== 'object') return String(template);
    return String(template).replace(/\{(\w+)\}/g, (_, name) =>
      vars[name] !== undefined ? String(vars[name]) : `{${name}}`
    );
  }

  function isManualReason(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (!clean) return false;
    if (clean === MANUAL_REASON_LEGACY || clean === '__manual__') return true;
    return Object.values(MESSAGES).some(
      (dict) => String(dict?.tag?.manualReason || '').trim().toLowerCase() === clean
    );
  }

  async function loadLang(storageArea) {
    if (!storageArea) return detectDefaultLang();
    try {
      const res = await new Promise((resolve) => {
        try {
          const maybePromise = storageArea.get([STORAGE_KEY], (items) => {
            if (global.browser?.runtime?.lastError || global.chrome?.runtime?.lastError) {
              return resolve({});
            }
            resolve(items || {});
          });
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then((items) => resolve(items || {}), () => resolve({}));
          }
        } catch {
          resolve({});
        }
      });
      return normalizeLang(res?.[STORAGE_KEY]) || detectDefaultLang();
    } catch {
      return detectDefaultLang();
    }
  }

  async function saveLang(storageArea, lang) {
    const clean = normalizeLang(lang) || DEFAULT_FALLBACK;
    if (!storageArea) return clean;
    await storageArea.set({ [STORAGE_KEY]: clean });
    return clean;
  }

  function applyDom(lang, root) {
    const scope = root || global.document;
    if (!scope) return;

    if (scope === global.document && global.document.documentElement) {
      global.document.documentElement.lang = normalizeLang(lang) || DEFAULT_FALLBACK;
    }

    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = translate(lang, key);
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', translate(lang, key));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', translate(lang, key));
    });
  }

  global.TTB_I18N = {
    STORAGE_KEY,
    MANUAL_REASON_LEGACY,
    MESSAGES,
    getAvailableLanguages,
    normalizeLang,
    getDateLocale,
    detectDefaultLang,
    t: translate,
    isManualReason,
    loadLang,
    saveLang,
    applyDom
  };
})(globalThis);
