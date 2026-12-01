import React, { createContext, useContext } from 'react';
import type { AppLanguage } from './types/subsonic';

const RU: Record<string, string> = {
  // App / Navigation
  'SONORA': 'SONORA',
  '· Navidrome': '· Navidrome',
  'Starting Sonora...': 'Запуск Sonora...',
  'Library': 'Медиатека',
  'Home': 'Главная',
  'Search': 'Поиск',
  'Albums': 'Альбомы',
  'Artists': 'Исполнители',
  'Playlists': 'Плейлисты',
  'Favorites': 'Избранное',
  'Genres': 'Жанры',
  'Stats & Wrapped': 'Статистика',
  'Settings': 'Настройки',
  'Server': 'Сервер',
  'Back (Mouse XButton1 / Alt+Left)': 'Назад (Боковая кнопка / Alt+Влево)',
  'Forward (Mouse XButton2 / Alt+Right)': 'Вперёд (Боковая кнопка / Alt+Вправо)',

  // Login Screen
  'Sonora · Navidrome Desktop Player': 'Sonora · Десктопный плеер Navidrome',
  'Connect to Navidrome': 'Подключение к Navidrome',
  'Subsonic & OpenSubsonic salted token authentication': 'Аутентификация Subsonic и OpenSubsonic с солёным токеном',
  'Server URL': 'URL сервера',
  'Username': 'Имя пользователя',
  'Your Navidrome username': 'Ваш логин Navidrome',
  'Password': 'Пароль',
  'Your password': 'Ваш пароль',
  'Connecting...': 'Подключение...',
  'Connect': 'Подключиться',
  'Connect to Server': 'Подключиться к серверу',
  'Close': 'Закрыть',
  'Credentials are stored locally on your machine and authenticated with salted MD5 tokens.':
    'Учётные данные хранятся локально на этом устройстве и передаются с солёными MD5-токенами.',
  'Language': 'Язык',
  'Interface Language': 'Язык интерфейса',
  'Choose your preferred display language across Sonora': 'Выберите язык интерфейса приложения Sonora',
  'Please enter your Navidrome server URL.': 'Введите URL вашего сервера Navidrome.',
  'Please enter your username.': 'Введите имя пользователя.',
  'Server responded but ping check did not return ok.': 'Сервер ответил, но проверка ping завершилась ошибкой.',
  'Wrong username or password (Subsonic error 40).': 'Неверный логин или пароль (ошибка Subsonic 40).',
  'Unable to connect to Navidrome server.': 'Не удалось подключиться к серверу Navidrome.',
  'Your credentials are saved locally on this device. Supports HTTP/HTTPS, custom ports, and reverse proxies.':
    'Учётные данные сохраняются локально на этом устройстве. Поддерживаются HTTP/HTTPS, нестандартные порты и обратные прокси.',

  // Home View
  'Good morning': 'Доброе утро',
  'Good afternoon': 'Добрый день',
  'Good evening': 'Добрый вечер',
  'Good night': 'Доброй ночи',
  'Welcome back': 'С возвращением',
  'Your Navidrome library, ready to stream': 'Ваша медиатека Navidrome готова к воспроизведению',
  'Play Mix': 'Запустить микс',
  'Daily Mix': 'Микс дня',
  'All': 'Все',
  'Music': 'Музыка',
  'Liked Songs': 'Любимые треки',
  'Your Favorites': 'Ваше избранное',
  'Recently Played': 'Недавно прослушанные',
  'Recently Added': 'Недавно добавленные',
  'Most Played': 'Часто прослушиваемые',
  'Random Picks': 'Случайный выбор',
  'Popular Right Now': 'Популярное сейчас',
  'Smart Mixes': 'Умные миксы',
  'On Repeat': 'На повторе',
  'Most played tracks': 'Самые прослушиваемые',
  'Forgotten Gems': 'Забытые находки',
  'Hidden library picks': 'Редко включаемые треки',
  'Mood & Genre Radio': 'Радио по жанру',
  'Explore a fresh vibe': 'Подборка под настроение',
  'Offline Downloads': 'Офлайн-кэш',
  'Saved for offline': 'Доступно без сети',
  'Play All': 'Слушать всё',
  'Shuffle': 'Перемешать',
  'Browse Albums': 'Все альбомы',
  'Open Favorites': 'Избранное',
  'Browse Genres': 'Жанры',
  'Loading your library...': 'Загрузка медиатеки...',
  'Made For You': 'Собрано для вас',
  'See all': 'Все',
  'Jump Back In': 'Продолжить прослушивание',
  'Discover Something New': 'Открыть новое',
  'Your Top Albums': 'Ваши топ-альбомы',
  'Nothing cached offline yet — save tracks via the track menu or multi-select.':
    'В офлайн-кэше пока пусто — сохраняйте треки через меню трека или массовый выбор.',

  // PlayerBar & Audio Tools
  'No track playing': 'Ничего не играет',
  'Select a track to begin playback': 'Выберите трек для начала воспроизведения',
  'Previous': 'Предыдущий',
  'Next': 'Следующий',
  'Play': 'Играть',
  'Pause': 'Пауза',
  'Enable Shuffle': 'Включить перемешивание',
  'Disable Shuffle': 'Выключить перемешивание',
  'Now Playing View': 'Экран «Сейчас играет»',
  'Lyrics': 'Текст',
  'Fullscreen Lyrics (L)': 'Текст на весь экран (L)',
  'Mini Player Mode': 'Мини-плеер',
  'Sleep Timer, Speed & A-B Loop': 'Таймер сна, скорость и повтор A-B',
  'Equalizer (E)': 'Эквалайзер (E)',
  'EQ': 'EQ',
  'Queue': 'Очередь',
  'Mute': 'Без звука',
  'Unmute': 'Включить звук',
  'Sleep Timer': 'Таймер сна',
  'Off': 'Выкл',
  'End Track': 'Конец трека',
  'End of track': 'Конец трека',
  'Playback Speed': 'Скорость воспроизведения',
  'A-B Section Loop': 'Повтор фрагмента A-B',
  'Set A': 'Точка A',
  'Set B': 'Точка B',
  'Clear': 'Сбросить',

  // Mini Player
  'SONORA MINI': 'SONORA МИНИ',
  'Expand': 'Развернуть',
  'Expand Player': 'Развернуть плеер',
  'Nothing playing': 'Ничего не играет',
  'Select a song to play': 'Выберите трек',
  'Favorite': 'В избранное',

  // Right Drawer
  'Playing': 'Играет',
  'Now Playing': 'Сейчас играет',
  'Full Lyrics': 'Весь текст',
  'Close panel': 'Закрыть панель',
  'Play a track to see artwork, live lyrics preview, and artist details here.':
    'Включите трек, чтобы увидеть обложку, живой текст и информацию об исполнителе.',
  'Unknown Artist': 'Неизвестный исполнитель',
  'Remove from Liked Songs': 'Удалить из избранного',
  'Like song': 'Добавить в избранное',
  'Add to playlist': 'Добавить в плейлист',
  'Lyrics preview': 'Текст песни',
  'Show lyrics': 'Открыть текст',
  'Loading lyrics...': 'Загрузка текста...',
  'Instrumental / no lyrics available for this track.': 'Инструментальный трек или текст не найден.',
  'AI Song Summary': 'ИИ-разбор трека',
  'Refresh': 'Обновить',
  'Analyzing lyrics & mood...': 'Анализируем текст и настроение...',
  'Summarize Song': 'Разобрать песню',
  'Notable Line': 'Цитата',
  'Tap to generate an AI vibe summary and takeaway for this song.':
    'Нажмите, чтобы ИИ описал настроение и главный смысл песни.',
  'Up Next': 'Далее в очереди',
  'Queue is empty': 'Очередь пуста',
  'Drag to reorder': 'Перетащите для сортировки',
  'Remove from queue': 'Убрать из очереди',
  'More by': 'Ещё от',
  'About Artist': 'Об исполнителе',
  'Read more': 'Подробнее',
  'Last.fm': 'Last.fm',
  'Loved': 'Любимый',
  'Listeners': 'Слушатели',
  'Scrobbles': 'Скробблы',
  'Click any synced line to seek': 'Нажмите на строку для перемотки',
  'No lyrics available for this track.': 'Текст для этого трека не найден.',
  'Synced': 'Синхр.',
  'Plain': 'Текст',

  // Fullscreen Lyrics
  'Visualizer': 'Визуализатор',
  'Translate': 'Перевод',
  'Romanize': 'Транслит',
  'AI Summary': 'ИИ-разбор',
  'Video': 'Видео',
  'Music Video': 'Клип / Видео',
  'Configure Music Video': 'Настроить видео',
  'Cinema': 'Кино',
  'Backdrop': 'Фон',
  'Attach': 'Добавить',
  'Choose Local Video': 'Выбрать видеофайл',
  'Remove Video': 'Удалить видео',
  'Direct .mp4 / .webm / .m3u8 URL...': 'Прямая ссылка .mp4 / .webm / .m3u8...',
  'Save': 'Сохранить',
  'Cover': 'Обложка',
  'Animated Cover': 'Живая обложка',
  'Attach Animated Album Cover (.mp4, .webm, .m3u8, .gif, .webp)':
    'Прикрепить анимированную обложку (.mp4, .webm, .m3u8, .gif, .webp)',
  'Remove Animated Cover': 'Удалить живую обложку',
  'Whole Album': 'Весь альбом',
  'This Track': 'Этот трек',
  'Attach a local .mp4/.webm/.m3u8 file or direct HLS/MP4 URL synced to playback. You can also drag and drop a file anywhere here.':
    'Прикрепите файл .mp4/.webm/.m3u8 или прямую ссылку HLS/MP4. Файл также можно просто перетащить на этот экран.',
  'Lyrics Backdrop': 'Фон под текстом',
  'Cinema Mode': 'Режим кино',
  'Video Sync Offset': 'Синхронизация видео',
  'Loop video clip': 'Зациклить видео',
  'Show Lyrics': 'Показать текст',
  'Drop a video file here to attach': 'Перетащите видеофайл сюда',
  'Failed to save video file.': 'Не удалось сохранить видеофайл.',
  'Invalid video URL.': 'Некорректная ссылка на видео.',
  'Attach a local .mp4/.webm video or direct URL synced to this song. You can also drag and drop a video file anywhere here.':
    'Прикрепите локальный файл .mp4/.webm или прямую ссылку с синхронизацией по треку. Видео можно просто перетащить на этот экран.',
  'Word-Synced': 'По словам',
  'Synced Lyrics': 'Синхронный текст',
  'Plain Lyrics': 'Обычный текст',
  'Word-Synced Lyrics · Click any line to seek': 'Пословная синхронизация · Нажмите на строку для перемотки',
  'Synced Lyrics · Click any line to seek': 'Синхронизированный текст · Нажмите на строку для перемотки',
  'Start playing a song to display fullscreen lyrics.': 'Включите песню, чтобы показать текст на весь экран.',
  'Loading lyrics from Navidrome...': 'Загружаем текст песни...',
  'Back to Library': 'Назад к медиатеке',
  'Tap to check lyrics': 'Нажмите, чтобы открыть текст',

  // TrackList & Inspector & Playlist Modal
  'Select': 'Выбрать',
  'Done': 'Готово',
  'Play Selected': 'Воспроизвести',
  'Playlist': 'В плейлист',
  'Save Offline': 'Сохранить офлайн',
  'Remove Offline': 'Удалить из кэша',
  'Track Info & Codecs': 'Инфо и кодеки',
  'Play Next': 'Играть следующим',
  'Add to Queue': 'В очередь',
  'Add to Playlist': 'Добавить в плейлист',
  'Remove from Playlist': 'Удалить из плейлиста',
  'Available offline': 'Доступно офлайн',
  'Save for offline playback': 'Сохранить для офлайн-прослушивания',
  'Saving offline...': 'Сохранение...',
  'Saved for offline playback': 'Сохранено для офлайн-прослушивания',
  'Track Inspector': 'Свойства трека',
  'Removed from offline cache.': 'Удалено из офлайн-кэша.',
  'Saved locally for offline playback.': 'Сохранено локально для офлайн-воспроизведения.',
  'Offline operation failed.': 'Ошибка офлайн-операции.',
  'Unknown': 'Неизвестно',
  'Audio File': 'Аудиофайл',
  'Duration': 'Длительность',
  'File Size': 'Размер файла',
  'Codec / MIME': 'Кодек / MIME',
  'Bitrate': 'Битрейт',
  'Sample Rate / Depth': 'Частота / Разрядность',
  'Track / Disc': 'Трек / Диск',
  'Year / Genre': 'Год / Жанр',
  'Play Count': 'Прослушиваний',
  'ReplayGain (Track / Album)': 'ReplayGain (Трек / Альбом)',
  'Not tagged': 'Нет тегов',
  'Track ID': 'ID трека',
  'Server File Path': 'Путь на сервере',
  'Available Offline': 'Доступен офлайн',
  'Offline Cache': 'Офлайн-кэш',
  'Stored locally in browser/app cache': 'Сохранён в локальном кэше приложения',
  'Download audio for offline playback': 'Скачать аудио для воспроизведения без сети',
  'Remove': 'Удалить',
  'Saving...': 'Сохранение...',
  'Download': 'Скачать',
  'New playlist name...': 'Название нового плейлиста...',
  'Create': 'Создать',
  'Loading playlists...': 'Загрузка плейлистов...',
  'No playlists yet. Create one above!': 'Плейлистов пока нет. Создайте новый выше!',
  'Failed to update playlist': 'Не удалось обновить плейлист',
  'Failed to create playlist': 'Не удалось создать плейлист',

  // Albums, Artists, Favorites, Genres, Playlists
  'Recently Played (Sort)': 'Недавно слушали',
  'Most Played (Sort)': 'Популярные',
  'Album Name (A–Z)': 'По названию (А–Я)',
  'Artist (A–Z)': 'По исполнителю (А–Я)',
  'Favorited': 'Избранные',
  'Random': 'Случайные',
  'Loading albums...': 'Загрузка альбомов...',
  'Load More Albums': 'Загрузить ещё альбомы',
  'Loading...': 'Загрузка...',
  'Play Album': 'Слушать альбом',
  'Remove from Favorites': 'Убрать из избранного',
  'Favorite Album': 'Добавить альбом в избранное',
  'Loading artists...': 'Загрузка исполнителей...',
  'Filter artists...': 'Фильтр исполнителей...',
  'Loading favorites...': 'Загрузка избранного...',
  'Songs': 'Треки',
  'songs': 'треки',
  'albums': 'альбомы',
  'artists': 'исполнители',
  'No favorited artists yet.': 'Избранных исполнителей пока нет.',
  'Loading genres...': 'Загрузка жанров...',
  'Explore tracks by genre tag': 'Треки по жанрам медиатеки',
  'All Playlists': 'Все плейлисты',
  'Delete': 'Удалить',
  'Create Playlist': 'Создать плейлист',
  'Loading tracks...': 'Загрузка треков...',
  'No tracks found.': 'Треки не найдены.',

  // Equalizer Modal
  '10-Band Equalizer': '10-полосный эквалайзер',
  'Real-time Web Audio DSP & Spectrum Analyzer': 'Обработка Web Audio DSP и анализатор спектра в реальном времени',
  'Enabled': 'Включён',
  'Bypassed': 'Выключен',
  'Reset to Flat': 'Сбросить в 0',
  'Custom': 'Свой',
  'Preamp': 'Преамп',
  'Presets:': 'Пресеты:',

  // EQ Preset names (displayed cleanly)
  'Flat': 'Ровный',
  'Bass Boost': 'Усиление баса',
  'Vocal': 'Вокал',
  'Rock': 'Рок',
  'Pop': 'Поп',
  'Electronic': 'Электроника',
  'Jazz': 'Джаз',
  'Classical': 'Классика',
  'Acoustic': 'Акустика',
  'Treble Boost': 'Высокие частоты',

  // Zoom Control
  'Dense': 'Компактный',
  'Default': 'Стандартный',
  'Spacious': 'Крупный',

  // Search View
  'Search tracks, albums, artists...': 'Поиск треков, альбомов, исполнителей...',
  'Type to search your Navidrome music library': 'Введите запрос для поиска по медиатеке Navidrome',
  'Searching...': 'Поиск...',
  'Top Songs': 'Треки',
  'Songs Result': 'Треки',
  'No results matched': 'Ничего не найдено по запросу',

  // Last.fm Stats View
  '7 Days': '7 дней',
  '1 Month': '1 месяц',
  '1 Year': '1 год',
  'All Time': 'Всё время',
  'Last.fm Listening Stats': 'Статистика Last.fm',
  'Add your Last.fm API Key and Username in Settings to unlock your personal Top Artists, Top Albums, Top Tracks, and Recent Scrobbles.':
    'Укажите API-ключ и имя пользователя Last.fm в Настройках, чтобы открыть ваши топ-исполнители, альбомы, треки и историю скробблов.',
  'Open Last.fm Settings': 'Открыть настройки Last.fm',
  'Last.fm Wrapped & Stats': 'Итоги и статистика Last.fm',
  'total scrobbles': 'всего скробблов',
  '#1 Artist:': 'Топ-1 исполнитель:',
  'Profile': 'Профиль',
  'Top Artists': 'Топ исполнителей',
  'Top Albums': 'Топ альбомов',
  'Top Tracks': 'Топ треков',
  'Recent Scrobbles': 'Недавние скробблы',
  'Now Playing on Last.fm': 'Играет сейчас',
  'Loading Last.fm charts...': 'Загрузка статистики Last.fm...',
  'No data for this period.': 'Нет данных за выбранный период.',

  // Settings View
  'Server Connection': 'Подключение к серверу',
  'Connected': 'Подключён',
  'Sign Out': 'Выйти',
  'Library Management & Rescan': 'Медиатека и сканирование',
  'Quick Scan': 'Быстрое сканирование',
  'Full Path Rescan': 'Полное пересканирование',
  'Scanning...': 'Сканирование...',
  'Playback & Desktop': 'Воспроизведение и приложение',
  'Audio Quality / Transcoding': 'Качество звука / Транскодирование',
  'Stream original files (FLAC/ALAC/MP3) or ask Navidrome to transcode':
    'Воспроизводить оригиналы (FLAC/ALAC/MP3) или транскодировать на сервере Navidrome',
  'Original (Lossless / Direct)': 'Оригинал (Lossless / Без сжатия)',
  'Gapless Playback': 'Бесшовное воспроизведение (Gapless)',
  'Preload the next track for seamless, zero-gap transitions between songs':
    'Предзагрузка следующего трека для плавных переходов без пауз',
  'Autoplay Recommended Tracks': 'Автоподбор похожих треков',
  'Queue similar tracks from Last.fm or your local library when an album or queue ends':
    'Добавлять похожие треки из Last.fm или медиатеки, когда альбом или очередь заканчиваются',
  'Volume Normalization (ReplayGain)': 'Выравнивание громкости (ReplayGain)',
  'Automatically level loudness across tracks using Navidrome ReplayGain metadata':
    'Автоматически выравнивать громкость треков по метаданным ReplayGain из Navidrome',
  'ReplayGain Mode': 'Режим ReplayGain',
  'Track mode equalizes every song individually; Album mode preserves dynamic album range':
    'По треку — выравнивает каждую песню; По альбому — сохраняет динамику внутри альбома',
  'Track Gain': 'По треку',
  'Album Gain': 'По альбому',
  'Offline Cached Tracks': 'Офлайн-кэш треков',
  'Clear Cache': 'Очистить кэш',
  'Crossfade Songs': 'Кроссфейд между треками',
  'Smoothly blend the end of one song into the start of the next':
    'Плавное наложение конца одного трека на начало следующего',
  'Scrobble Plays to Navidrome': 'Отправка прослушиваний в Navidrome',
  'Updates play counts and Last.fm / ListenBrainz if configured on your server':
    'Обновляет счётчик прослушиваний и Last.fm / ListenBrainz на стороне сервера',
  'Dynamic Album Cover Theme': 'Динамическая тема под обложку',
  'Adapt dark background tint, accents, and glow colors to the playing album cover':
    'Подстраивать тёмный оттенок фона, акценты и свечение под обложку текущего трека',
  'Discord Rich Presence': 'Статус в Discord (Rich Presence)',
  'Show listening activity & progress in Discord (App ID 1576668465039679760)':
    'Показывать текущий трек и прогресс в Discord',
  'Minimize to System Tray on Close': 'Сворачивать в трей при закрытии',
  'Keep music playing in the background when closing the main window':
    'Продолжать воспроизведение в фоне при закрытии главного окна',
  'Desktop Interface Scale': 'Масштаб интерфейса',
  'Fullscreen Lyrics Appearance': 'Оформление полноэкранного текста',
  'AI Features (Gemini)': 'ИИ-функции (Gemini)',
  'Last.fm Scrobbling & Discovery': 'Скробблинг и рекомендации Last.fm',
  'Keyboard & Mouse Shortcuts': 'Горячие клавиши и управление',
  'Reset': 'Сброс',
};

interface I18nContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: (text: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'en',
  setLang: () => {},
  t: (text) => text,
});

export const I18nProvider: React.FC<{
  language?: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  children: React.ReactNode;
}> = ({ language = 'en', onChangeLanguage, children }) => {
  const t = (text: string): string => {
    if (language === 'ru') {
      return RU[text] ?? text;
    }
    return text;
  };

  return (
    <I18nContext.Provider value={{ lang: language, setLang: onChangeLanguage, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function ruPlural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const mod10 = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (mod10 === 1) return one;
  if (mod10 >= 2 && mod10 <= 4) return few;
  return many;
}
