
"use strict";

/* =========================================
   HG QURAN — COMPLETE APPLICATION
   ========================================= */

const API = "https://api.alquran.cloud/v1";
const HADITH_API = "https://hadithub.com/api/v1";

const $ = id => document.getElementById(id);

const STORAGE = {
  bookmarks: "hgquran_bookmarks_v2",
  continue: "hgquran_continue_v2",
  theme: "hgquran_theme_v2",
  hadithBookmarks: "hgquran_hadith_bookmarks_v1",
  duaBookmarks: "hgquran_dua_bookmarks_v1",
  progress: "hgquran_learning_progress_v1",
  savedLessons: "hgquran_saved_lessons_v1",
  examResults: "hgquran_exam_results_v1",
  student: "hgquran_student_v1"
};

let allSurahs = [];
let currentSurah = null;
let currentAyahs = [];
let currentReciter = "ar.alafasy";

let audioQueue = [];
let audioIndex = 0;
let audioGeneration = 0;

let currentHadithBook = null;
let hadithPage = 1;
let hadithLoading = false;
let currentHadiths = [];

let selectedDuaCategory = "all";
let currentLesson = null;
let currentExam = null;
let currentQuestion = 0;
let examAnswers = [];

const reciters = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy" },
  { id: "ar.abdurrahmaansudais", name: "Abdurrahman As-Sudais" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary" },
  { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi" }
];

/* =========================================
   STORAGE
   ========================================= */

function readStorage(key, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.error("Storage error:", error);
  }
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

async function getJSON(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      "Ba a samu bayanai daga intanet ba. Ka duba haɗin internet."
    );
  }

  return response.json();
}

/* =========================================
   PAGE NAVIGATION
   ========================================= */

const pageIds = [
  "homePage",
  "readerPage",
  "audioPage",
  "bookmarksPage",
  "libraryPage",
  "duasPage",

  "readingAcademyPage",
  "tajweedAcademyPage",
  "tafsirAcademyPage",
  "hadithAcademyPage",
  "islamicStudiesPage",
  "islamicBooksPage",

  "academyLessonPage",
  "islamicStudyPage",
  "islamicBookPage",

  "studentDashboardPage",
  "myProgressPage",
  "examsPage",
  "examTakingPage",
  "savedLessonsPage",

  "teacherDashboardPage",
  "teacherLessonPage",
  "certificatePage"
];

function showPage(pageId) {
  pageIds.forEach(id => {
    const page = $(id);
    if (page) page.hidden = id !== pageId;
  });

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

function goHome() {
  showPage("homePage");
}

/* =========================================
   THEME
   ========================================= */

function applyTheme() {
  const theme = localStorage.getItem(STORAGE.theme);
  document.body.classList.toggle("dark", theme === "dark");
}

function toggleTheme() {
  const dark = document.body.classList.toggle("dark");

  localStorage.setItem(
    STORAGE.theme,
    dark ? "dark" : "light"
  );
}

applyTheme();

/* =========================================
   NAVIGATION BUTTONS
   ========================================= */

function setupNavigation() {
  const actions = {
    openReader: () => {
      showPage("readerPage");
      loadSurahs();
    },

    continueReading,
    openAudio: () => {
      showPage("audioPage");
      setupReciters();
      loadSurahs();
    },

    showBookmarks,
    openLibrary,
    openDuas,

    openReadingAcademy: () => openAcademy("reading"),
    openTajweedAcademy: () => openAcademy("tajweed"),
    openTafsirAcademy: () => openAcademy("tafsir"),
    openHadithAcademy: () => openAcademy("hadith"),
    openIslamicStudies: () => openAcademy("studies"),
    openIslamicBooks: () => openAcademy("books"),

    openStudentDashboard,
    openMyProgress,
    openExams,
    openSavedLessons
  };

  Object.entries(actions).forEach(([id, action]) => {
    const element = $(id);

    if (element) {
      element.addEventListener("click", action);
    }
  });

  document.querySelectorAll(".backHome").forEach(button => {
    button.addEventListener("click", goHome);
  });

  const themeButton = $("themeToggle");

  if (themeButton) {
    themeButton.addEventListener("click", toggleTheme);
  }
}

/* =========================================
   QURAN — SURAH LIST
   ========================================= */

async function loadSurahs() {
  const list = $("surahList");
  if (!list) return;

  if (allSurahs.length) {
    renderSurahs(allSurahs);
    fillAudioSurahs();
    return;
  }

  list.innerHTML =
    '<p class="empty-message">Ana ɗauko surori...</p>';

  try {
    const result = await getJSON(`${API}/surah`);

    allSurahs = result.data || [];

    renderSurahs(allSurahs);
    fillAudioSurahs();

  } catch (error) {
    list.innerHTML =
      `<p class="empty-message">${escapeHTML(error.message)}</p>`;
  }
}

function renderSurahs(surahs) {
  const list = $("surahList");
  if (!list) return;

  if (!surahs.length) {
    list.innerHTML =
      '<p class="empty-message">Ba a sami sura ba.</p>';
    return;
  }

  list.innerHTML = surahs.map(surah => `
    <button class="surah-item" data-surah="${surah.number}">
      <strong>
        ${surah.number}. ${escapeHTML(surah.englishName)}
      </strong>

      <span style="float:right;direction:rtl;font-size:21px">
        ${escapeHTML(surah.name)}
      </span>

      <small style="display:block;margin-top:7px;color:var(--muted)">
        ${surah.numberOfAyahs} Ayahs ·
        ${escapeHTML(surah.revelationType)}
      </small>
    </button>
  `).join("");

  list.querySelectorAll("[data-surah]").forEach(button => {
    button.addEventListener("click", () => {
      openSurah(Number(button.dataset.surah));
    });
  });
}
/* =========================================
   HG QURAN — SASHE NA 2
   QUR'AN READER, BOOKMARKS & AUDIO
   ========================================= */

const hgReaderState = {
  surah: null,
  ayahs: [],
  currentAyah: 0,
  audio: null,
  reciter: "ar.alafasy",
  audioQueue: [],
  audioIndex: 0
};

const hgAudioPlayer = () => {
  if (!hgReaderState.audio) {
    hgReaderState.audio = new Audio();
    hgReaderState.audio.preload = "none";

    hgReaderState.audio.addEventListener("ended", () => {
      playNextAyah();
    });
  }

  return hgReaderState.audio;
};

function getSavedBookmarks() {
  return getJSON(STORAGE.bookmarks, []);
}

function saveBookmarks(items) {
  localStorage.setItem(
    STORAGE.bookmarks,
    JSON.stringify(items)
  );
}

function isAyahBookmarked(surahNumber, ayahNumber) {
  return getSavedBookmarks().some(item =>
    Number(item.surahNumber) === Number(surahNumber) &&
    Number(item.ayahNumber) === Number(ayahNumber)
  );
}

function toggleAyahBookmark(surahNumber, ayahNumber, text, translation) {
  const bookmarks = getSavedBookmarks();

  const exists = bookmarks.some(item =>
    Number(item.surahNumber) === Number(surahNumber) &&
    Number(item.ayahNumber) === Number(ayahNumber)
  );

  let updated;

  if (exists) {
    updated = bookmarks.filter(item =>
      !(
        Number(item.surahNumber) === Number(surahNumber) &&
        Number(item.ayahNumber) === Number(ayahNumber)
      )
    );
  } else {
    updated = [
      ...bookmarks,
      {
        surahNumber,
        ayahNumber,
        text,
        translation,
        savedAt: new Date().toISOString()
      }
    ];
  }

  saveBookmarks(updated);
  renderBookmarks();

  return !exists;
}

async function openSurah(surahNumber) {
  const content = $("readerContent");
  const title = $("readerTitle");

  if (content) {
    content.innerHTML = "<p> ana ɗauko ayoyin Surah...</p>";
  }

  showPage("readerPage");

  try {
    const response = await fetch(
      `${API}/surah/${surahNumber}/editions/quran-uthmani,en.sahih`
    );

    if (!response.ok) {
      throw new Error("Ba a samu bayanan Surah ba.");
    }

    const result = await response.json();

    if (!result.data || result.data.length < 2) {
      throw new Error("Bayanan ayoyi ba su cika ba.");
    }

    const arabicData = result.data[0];
    const translationData = result.data[1];

    hgReaderState.surah = arabicData;
    hgReaderState.ayahs = arabicData.ayahs.map((ayah, index) => ({
      number: ayah.number,
      numberInSurah: ayah.numberInSurah,
      text: ayah.text,
      audio: ayah.audio,
      translation: translationData.ayahs[index]?.text || ""
    }));

    if (title) {
      title.textContent =
        `${arabicData.englishName} — ${arabicData.name}`;
    }

    renderSurahAyahs();

    localStorage.setItem(
      STORAGE.continue,
      JSON.stringify({
        surahNumber,
        ayahNumber: 1,
        surahName: arabicData.englishName
      })
    );

  } catch (error) {
    if (content) {
      content.innerHTML =
        `<p class="error-message">${escapeHTML(error.message)}</p>`;
    }
  }
}

function renderSurahAyahs() {
  const content = $("readerContent");
  if (!content) return;

  const surah = hgReaderState.surah;

  content.innerHTML = `
    <div class="surah-reading-heading">
      <h2>${escapeHTML(surah.name)}</h2>
      <p>${escapeHTML(surah.englishName)}</p>
      <p>${escapeHTML(surah.englishNameTranslation || "")}</p>
    </div>

    ${hgReaderState.ayahs.map((ayah, index) => `
      <article class="ayah-card" id="ayah-${ayah.numberInSurah}">
        <div class="ayah-top">
          <span class="ayah-number">${ayah.numberInSurah}</span>

          <div class="ayah-actions">
            <button
              type="button"
              onclick="toggleAyahBookmark(
                ${surah.number},
                ${ayah.numberInSurah},
                ${JSON.stringify(ayah.text).replace(/</g, "\\u003c")},
                ${JSON.stringify(ayah.translation).replace(/</g, "\\u003c")}
              )"
              aria-label="Ajiye aya"
            >
              ${isAyahBookmarked(surah.number, ayah.numberInSurah) ? "★" : "☆"}
            </button>

            <button
              type="button"
              onclick="playAyah(${index})"
              aria-label="Saurari aya"
            >
              ▶
            </button>
          </div>
        </div>

        <p class="ayah-arabic" dir="rtl">
          ${escapeHTML(ayah.text)}
        </p>

        <p class="ayah-translation">
          ${escapeHTML(ayah.translation)}
        </p>
      </article>
    `).join("")}
  `;

  const saved = getJSON(STORAGE.continue, null);

  if (
    saved &&
    Number(saved.surahNumber) === Number(surah.number)
  ) {
    const target = document.getElementById(
      `ayah-${saved.ayahNumber}`
    );

    if (target) {
      target.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  }
}

function renderBookmarks() {
  const container = $("bookmarksList");
  if (!container) return;

  const bookmarks = getSavedBookmarks();

  if (!bookmarks.length) {
    container.innerHTML =
      "<p>Ba ka ajiye wata aya ba tukuna.</p>";
    return;
  }

  container.innerHTML = bookmarks.map(item => `
    <article class="ayah-card">
      <p>
        <strong>Surah ${item.surahNumber}, Aya ${item.ayahNumber}</strong>
      </p>

      <p class="ayah-arabic" dir="rtl">
        ${escapeHTML(item.text || "")}
      </p>

      <p>${escapeHTML(item.translation || "")}</p>

      <button
        type="button"
        onclick="openSurah(${Number(item.surahNumber)})"
      >
        Buɗe Surah
      </button>

      <button
        type="button"
        onclick="toggleAyahBookmark(
          ${Number(item.surahNumber)},
          ${Number(item.ayahNumber)},
          ${JSON.stringify(item.text || "").replace(/</g, "\\u003c")},
          ${JSON.stringify(item.translation || "").replace(/</g, "\\u003c")}
        )"
      >
        Cire daga ajiyewa
      </button>
    </article>
  `).join("");
}

function playAyah(index) {
  const ayah = hgReaderState.ayahs[index];
  if (!ayah) return;

  hgReaderState.currentAyah = index;

  const player = hgAudioPlayer();

  if (ayah.audio) {
    player.src = ayah.audio;
  } else {
    const surahNumber = String(hgReaderState.surah.number)
      .padStart(3, "0");

    const ayahNumber = String(ayah.numberInSurah)
      .padStart(3, "0");

    player.src =
      `https://cdn.islamic.network/quran/audio/128/${hgReaderState.reciter}/${ayah.number}.mp3`;
  }

  player.play().catch(() => {
    alert("Ba a iya kunna sautin ba. Ka duba haɗin internet ɗinka.");
  });

  localStorage.setItem(
    STORAGE.continue,
    JSON.stringify({
      surahNumber: hgReaderState.surah.number,
      ayahNumber: ayah.numberInSurah,
      surahName: hgReaderState.surah.englishName
    })
  );
}

function playNextAyah() {
  const nextIndex = hgReaderState.currentAyah + 1;

  if (nextIndex < hgReaderState.ayahs.length) {
    playAyah(nextIndex);
  }
}

function playPreviousAyah() {
  const previousIndex = hgReaderState.currentAyah - 1;

  if (previousIndex >= 0) {
    playAyah(previousIndex);
  }
}

function pauseQuranAudio() {
  if (hgReaderState.audio) {
    hgReaderState.audio.pause();
  }
}

function resumeQuranAudio() {
  if (hgReaderState.audio) {
    hgReaderState.audio.play().catch(() => {});
  }
}

function stopQuranAudio() {
  if (hgReaderState.audio) {
    hgReaderState.audio.pause();
    hgReaderState.audio.currentTime = 0;
  }
}

function changeReciter(reciterIdentifier) {
  hgReaderState.reciter = reciterIdentifier;

  if (hgReaderState.audio) {
    hgReaderState.audio.pause();
  }
}

function resumeLastReading() {
  const saved = getJSON(STORAGE.continue, null);

  if (!saved || !saved.surahNumber) {
    alert("Ba ka fara karatu ba tukuna.");
    return;
  }

  openSurah(Number(saved.surahNumber));
}

function setupQuranAudioControls() {
  const reciterSelect = $("reciterSelect");

  if (reciterSelect) {
    reciterSelect.addEventListener("change", event => {
      changeReciter(event.target.value);
    });
  }

  const playButton = $("playAudio");
  const pauseButton = $("pauseAudio");
  const previousButton = $("previousAyah");
  const nextButton = $("nextAyah");
  const stopButton = $("stopAudio");

  playButton?.addEventListener("click", () => {
    playAyah(hgReaderState.currentAyah);
  });

  pauseButton?.addEventListener("click", pauseQuranAudio);
  previousButton?.addEventListener("click", playPreviousAyah);
  nextButton?.addEventListener("click", playNextAyah);
  stopButton?.addEventListener("click", stopQuranAudio);
}

function setupBookmarkPage() {
  renderBookmarks();
}
/* =========================================
   HG QURAN — SASHE NA 3
   HADITH LIBRARY & DUAS / AZKAR
   ========================================= */

const HG_HADITH_BOOKS = [
  {
    id: "bukhari",
    name: "Sahih al-Bukhari",
    author: "Imam Muhammad ibn Ismail al-Bukhari",
    description: "Daya daga cikin manyan litattafan hadisai sahihai."
  },
  {
    id: "muslim",
    name: "Sahih Muslim",
    author: "Imam Muslim ibn al-Hajjaj",
    description: "Littafin hadisai sahihai."
  },
  {
    id: "abudawud",
    name: "Sunan Abi Dawud",
    author: "Imam Abu Dawud",
    description: "Littafin hadisai da suka shafi ibada da hukunce-hukunce."
  },
  {
    id: "tirmidhi",
    name: "Jami at-Tirmidhi",
    author: "Imam at-Tirmidhi",
    description: "Littafin hadisi mai tattara ruwayoyi da bayanan darajojinsu."
  },
  {
    id: "nasai",
    name: "Sunan an-Nasa'i",
    author: "Imam an-Nasa'i",
    description: "Daya daga cikin shahararrun littattafan hadisi."
  },
  {
    id: "ibnmajah",
    name: "Sunan Ibn Majah",
    author: "Imam Ibn Majah",
    description: "Littafin hadisi daga cikin Kutub al-Sittah."
  }
];

const HG_HADITH_STATE = {
  book: "bukhari",
  hadiths: [],
  search: "",
  page: 1
};

const HG_DUAS = [
  {
    category: "morning",
    title: "Addu'ar neman alheri da kariya",
    arabic: "اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ",
    transliteration: "Allahumma inni as'alukal-afwa wal-afiyah.",
    hausa: "Ya Allah, ina roƙonKa gafara da lafiya da kariya.",
    english: "O Allah, I ask You for pardon and well-being.",
    source: "An ruwaito ta a cikin littattafan Sunan. A tabbatar da cikakken lafazi da ruwayarsa kafin amfani da ita a matsayin cikakkiyar zikiri."
  },
  {
    category: "sleep",
    title: "Addu'ar kwanciya barci",
    arabic: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
    transliteration: "Bismika Allahumma amutu wa ahya.",
    hausa: "Da sunanKa Ya Allah nake mutuwa kuma nake rayuwa.",
    english: "In Your name, O Allah, I die and I live.",
    source: "Sahih al-Bukhari."
  },
  {
    category: "wake",
    title: "Addu'ar tashi daga barci",
    arabic: "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ",
    transliteration: "Alhamdu lillahil-ladhi ahyana ba'da ma amatana wa ilayhin-nushur.",
    hausa: "Godiya ta tabbata ga Allah wanda Ya raya mu bayan Ya sa mun yi barci, kuma zuwa gare Shi ne tashi.",
    english: "Praise be to Allah who gave us life after causing us to die, and to Him is the resurrection.",
    source: "Sahih al-Bukhari."
  },
  {
    category: "home",
    title: "Addu'ar shiga gida",
    arabic: "بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى اللَّهِ رَبِّنَا تَوَكَّلْنَا",
    transliteration: "Bismillahi walajna, wa bismillahi kharajna, wa ala Allahi Rabbina tawakkalna.",
    hausa: "Da sunan Allah muka shiga, da sunan Allah muka fita, kuma ga Allah Ubangijinmu muka dogara.",
    english: "In the name of Allah we enter, in the name of Allah we leave, and upon Allah our Lord we rely.",
    source: "Sunan Abi Dawud."
  },
  {
    category: "knowledge",
    title: "Addu'ar neman ƙarin ilimi",
    arabic: "رَبِّ زِدْنِي عِلْمًا",
    transliteration: "Rabbi zidni ilma.",
    hausa: "Ya Ubangijina, Ka ƙara mini ilimi.",
    english: "My Lord, increase me in knowledge.",
    source: "Al-Qur'an, Surah Taha 20:114."
  },
  {
    category: "forgiveness",
    title: "Addu'ar neman gafara",
    arabic: "رَبَّنَا ظَلَمْنَا أَنْفُسَنَا وَإِنْ لَمْ تَغْفِرْ لَنَا وَتَرْحَمْنَا لَنَكُونَنَّ مِنَ الْخَاسِرِينَ",
    transliteration: "Rabbana zalamna anfusana wa in lam taghfir lana wa tarhamna lanakunanna minal-khasirin.",
    hausa: "Ya Ubangijinmu, mun zalunci kanmu. Idan ba Ka gafarta mana ba kuma Ka ji ƙanmu ba, za mu kasance cikin masu hasara.",
    english: "Our Lord, we have wronged ourselves. If You do not forgive us and have mercy upon us, we will surely be among the losers.",
    source: "Al-Qur'an, Surah Al-A'raf 7:23."
  }
];

function getSavedHadiths() {
  return getJSON("hgquran_saved_hadiths_v1", []);
}

function saveHadiths(items) {
  localStorage.setItem(
    "hgquran_saved_hadiths_v1",
    JSON.stringify(items)
  );
}

function renderHadithBooks() {
  const container = $("hadithBooks");
  if (!container) return;

  container.innerHTML = HG_HADITH_BOOKS.map(book => `
    <article class="book-card">
      <h3>${escapeHTML(book.name)}</h3>
      <p>${escapeHTML(book.author)}</p>
      <p>${escapeHTML(book.description)}</p>

      <button
        type="button"
        onclick="loadHadithBook('${book.id}')"
      >
        Buɗe littafi
      </button>
    </article>
  `).join("");
}

async function loadHadithBook(bookId) {
  const book = HG_HADITH_BOOKS.find(item => item.id === bookId);
  const container = $("hadithList");

  if (!book || !container) return;

  HG_HADITH_STATE.book = bookId;
  container.innerHTML = "<p>Ana ƙoƙarin ɗauko hadisai...</p>";

  try {
    const response = await fetch(
      `${HADITH_API}/books/${encodeURIComponent(bookId)}/hadiths`
    );

    if (!response.ok) {
      throw new Error("Ba a samu bayanan littafin ba.");
    }

    const result = await response.json();

    const records = Array.isArray(result)
      ? result
      : result.data?.hadiths ||
        result.data?.hadith ||
        result.hadiths ||
        result.data ||
        [];

    if (!Array.isArray(records) || !records.length) {
      throw new Error("Ba a samu jerin hadisai ba.");
    }

    HG_HADITH_STATE.hadiths = records;
    HG_HADITH_STATE.page = 1;

    renderHadithList();

  } catch (error) {
    container.innerHTML = `
      <p>${escapeHTML(error.message)}</p>
      <p>
        API ɗin hadisai bai tabbatar da tsarin bayanansa ba tukuna.
        Kada a ɗauki wannan littafin a matsayin an ɗora hadisansa
        har sai an tabbatar da sahihancin bayanan.
      </p>
    `;
  }
}

function renderHadithList() {
  const container = $("hadithList");
  if (!container) return;

  const search = HG_HADITH_STATE.search.toLowerCase();

  const filtered = HG_HADITH_STATE.hadiths.filter(hadith => {
    const text = JSON.stringify(hadith).toLowerCase();
    return text.includes(search);
  });

  if (!filtered.length) {
    container.innerHTML = "<p>Ba a samu hadisin da kake nema ba.</p>";
    return;
  }

  container.innerHTML = filtered.map((hadith, index) => {
    const arabic =
      hadith.arabic ||
      hadith.textArabic ||
      hadith.hadithArabic ||
      "";

    const translation =
      hadith.translation ||
      hadith.english ||
      hadith.text ||
      "";

    const number =
      hadith.hadithNumber ||
      hadith.number ||
      index + 1;

    const saved = getSavedHadiths().some(item =>
      String(item.number) === String(number) &&
      item.book === HG_HADITH_STATE.book
    );

    return `
      <article class="hadith-card">
        <h3>Hadisi na ${escapeHTML(String(number))}</h3>

        ${arabic ? `
          <p class="hadith-arabic" dir="rtl">
            ${escapeHTML(arabic)}
          </p>
        ` : ""}

        <p>${escapeHTML(translation)}</p>

        <p class="hadith-source">
          Littafi: ${escapeHTML(HG_HADITH_STATE.book)}
        </p>

        <button
          type="button"
          onclick="toggleSaveHadith(
            '${HG_HADITH_STATE.book}',
            '${String(number).replace(/'/g, "")}',
            ${JSON.stringify(arabic).replace(/</g, "\\u003c")},
            ${JSON.stringify(translation).replace(/</g, "\\u003c")}
          )"
        >
          ${saved ? "An adana ★" : "Ajiye hadisi ☆"}
        </button>
      </article>
    `;
  }).join("");
}

function toggleSaveHadith(book, number, arabic, translation) {
  const saved = getSavedHadiths();

  const exists = saved.some(item =>
    item.book === book &&
    String(item.number) === String(number)
  );

  const updated = exists
    ? saved.filter(item =>
        !(item.book === book &&
          String(item.number) === String(number))
      )
    : [
        ...saved,
        {
          book,
          number,
          arabic,
          translation,
          savedAt: new Date().toISOString()
        }
      ];

  saveHadiths(updated);
  renderHadithList();
  renderSavedHadiths();
}

function renderSavedHadiths() {
  const container = $("savedHadithList");
  if (!container) return;

  const saved = getSavedHadiths();

  if (!saved.length) {
    container.innerHTML = "<p>Ba ka adana hadisi ba tukuna.</p>";
    return;
  }

  container.innerHTML = saved.map(item => `
    <article class="hadith-card">
      <h3>${escapeHTML(item.book)} — ${escapeHTML(String(item.number))}</h3>

      <p class="hadith-arabic" dir="rtl">
        ${escapeHTML(item.arabic || "")}
      </p>

      <p>${escapeHTML(item.translation || "")}</p>

      <button
        type="button"
        onclick="toggleSaveHadith(
          '${item.book}',
          '${String(item.number).replace(/'/g, "")}',
          ${JSON.stringify(item.arabic || "").replace(/</g, "\\u003c")},
          ${JSON.stringify(item.translation || "").replace(/</g, "\\u003c")}
        )"
      >
        Cire daga ajiyewa
      </button>
    </article>
  `).join("");
}

function setupHadithSearch() {
  const searchInput = $("hadithSearch");

  if (!searchInput) return;

  searchInput.addEventListener("input", event => {
    HG_HADITH_STATE.search = event.target.value;
    renderHadithList();
  });
}

/* =========================================
   DUAS & AZKAR
   ========================================= */

function renderDuas(category = "all") {
  const container = $("duasList");
  if (!container) return;

  const filtered = category === "all"
    ? HG_DUAS
    : HG_DUAS.filter(item => item.category === category);

  container.innerHTML = filtered.map((dua, index) => `
    <article class="dua-card">
      <h3>${escapeHTML(dua.title)}</h3>

      <p class="dua-arabic" dir="rtl">
        ${escapeHTML(dua.arabic)}
      </p>

      <p>
        <strong>Yadda ake karantawa:</strong><br>
        ${escapeHTML(dua.transliteration)}
      </p>

      <p>
        <strong>Hausa:</strong><br>
        ${escapeHTML(dua.hausa)}
      </p>

      <p>
        <strong>English:</strong><br>
        ${escapeHTML(dua.english)}
      </p>

      <p class="dua-source">
        <strong>Madogara:</strong>
        ${escapeHTML(dua.source)}
      </p>

      <button
        type="button"
        onclick="copyDua(${index})"
      >
        Kwafi addu'a
      </button>
    </article>
  `).join("");
}

function copyDua(index) {
  const dua = HG_DUAS[index];
  if (!dua) return;

  const text = [
    dua.title,
    dua.arabic,
    dua.transliteration,
    dua.hausa,
    dua.english,
    dua.source
  ].join("\n\n");

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => alert("An kwafi addu'ar."))
      .catch(() => alert("Ba a iya kwafar addu'ar ba."));
  } else {
    alert("Na'urar ba ta goyi bayan wannan hanyar kwafi ba.");
  }
}

function setupDuaCategories() {
  document.querySelectorAll("[data-dua-category]").forEach(button => {
    button.addEventListener("click", () => {
      renderDuas(button.dataset.duaCategory);
    });
  });
}

/* =========================================
   INITIAL RENDER HELPERS
   ========================================= */

function setupHadithAndDuas() {
  renderHadithBooks();
  renderSavedHadiths();
  renderDuas("all");
  setupHadithSearch();
  setupDuaCategories();
}
/* =========================================
   HG QURAN — SASHE NA 4
   READING ACADEMY, TAJWEED & TAFSIR
   ========================================= */

const HG_ACADEMY_STATE = {
  category: "reading",
  lesson: null,
  completed: getJSON("hgquran_completed_lessons_v1", [])
};

const HG_READING_LESSONS = [
  {
    id: "read-01",
    title: "Gabatarwa ga Haruffan Larabci",
    level: "Mataki na 1",
    description: "Koyon haruffan Larabci guda 28.",
    content: `
      <h3>Haruffan Larabci</h3>
      <p>Al-Qur'ani yana amfani da haruffan Larabci.
      Ga haruffan da za mu fara koya:</p>

      <div class="arabic-alphabet" dir="rtl">
        <span>ا</span><span>ب</span><span>ت</span>
        <span>ث</span><span>ج</span><span>ح</span>
        <span>خ</span><span>د</span><span>ذ</span>
        <span>ر</span><span>ز</span><span>س</span>
        <span>ش</span><span>ص</span><span>ض</span>
        <span>ط</span><span>ظ</span><span>ع</span>
        <span>غ</span><span>ف</span><span>ق</span>
        <span>ك</span><span>ل</span><span>م</span>
        <span>ن</span><span>ه</span><span>و</span>
        <span>ي</span>
      </div>

      <p>Ka koyi sunan kowanne harafi da yadda ake furta shi.
      Ka nemi malamin Al-Qur'ani ya taimaka maka wajen
      gyara furuci.</p>
    `,
    questions: [
      {
        question: "Haruffan Larabci guda nawa ne a tsarin da aka saba koyarwa?",
        options: ["20", "28", "30"],
        answer: 1
      },
      {
        question: "Wane harafi ne yake zuwa bayan ب?",
        options: ["ت", "ج", "م"],
        answer: 0
      }
    ]
  },

  {
    id: "read-02",
    title: "Siffofin Haruffa",
    level: "Mataki na 2",
    description: "Koyon yadda haruffa suke canzawa idan an haɗa su.",
    content: `
      <h3>Haɗa Haruffa</h3>
      <p>Wasu haruffan Larabci suna canza siffa
      gwargwadon matsayinsu a kalma.</p>

      <p dir="rtl" class="academy-arabic">
        ب ـبـ ـب ب
      </p>

      <p>Misali, harafin ب yana iya bayyana a farkon kalma,
      tsakiyar kalma ko ƙarshenta.</p>

      <h3>Haruffa shida masu hana haɗi zuwa harafin da ke bayansu</h3>

      <p dir="rtl" class="academy-arabic">
        ا د ذ ر ز و
      </p>

      <p>Waɗannan haruffa ba sa haɗuwa da harafin da ke zuwa
      bayansu a rubutun Larabci.</p>
    `,
    questions: [
      {
        question: "Haruffa nawa ne a cikin waɗannan masu hana haɗi?",
        options: ["4", "6", "8"],
        answer: 1
      }
    ]
  },

  {
    id: "read-03",
    title: "Fatḥa, Kasra da Ḍamma",
    level: "Mataki na 3",
    description: "Koyon alamomin wasali.",
    content: `
      <h3>Fatḥa</h3>
      <p dir="rtl" class="academy-arabic">بَ</p>
      <p>Fatḥa tana sama da harafi.</p>

      <h3>Kasra</h3>
      <p dir="rtl" class="academy-arabic">بِ</p>
      <p>Kasra tana ƙarƙashin harafi.</p>

      <h3>Ḍamma</h3>
      <p dir="rtl" class="academy-arabic">بُ</p>
      <p>Ḍamma tana sama da harafi.</p>

      <p>Ka saurari malami yana furta kowanne,
      sannan ka maimaita a gabansa.</p>
    `,
    questions: [
      {
        question: "Wace alama ce take ƙarƙashin harafi?",
        options: ["Fatḥa", "Kasra", "Ḍamma"],
        answer: 1
      }
    ]
  },

  {
    id: "read-04",
    title: "Tanwīn",
    level: "Mataki na 4",
    description: "Koyon alamomin Tanwīn.",
    content: `
      <h3>Tanwīn</h3>
      <p>Tanwīn yana da siffofi uku:</p>
      <p dir="rtl" class="academy-arabic">ـً ـٍ ـٌ</p>

      <ul>
        <li>Fatḥatayn: ـً</li>
        <li>Kasratayn: ـٍ</li>
        <li>Ḍammatayn: ـٌ</li>
      </ul>

      <p>Hukumomin Tanwīn suna cikin manyan darussan Tajweed.</p>
    `,
    questions: [
      {
        question: "Tanwīn yana da manyan siffofi nawa?",
        options: ["2", "3", "4"],
        answer: 1
      }
    ]
  },

  {
    id: "read-05",
    title: "Sukūn da Shadda",
    level: "Mataki na 5",
    description: "Koyon alamomin Sukūn da Shadda.",
    content: `
      <h3>Sukūn</h3>
      <p dir="rtl" class="academy-arabic">بْ</p>
      <p>Sukūn yana nuna cewa harafin ba shi da wasalin motsi.</p>

      <h3>Shadda</h3>
      <p dir="rtl" class="academy-arabic">بّ</p>
      <p>Shadda tana nuna harafi mai ninki a karatu.</p>
    `,
    questions: [
      {
        question: "Wace alama ce take nuna harafi mai ninki?",
        options: ["Shadda", "Fatḥa", "Kasra"],
        answer: 0
      }
    ]
  },

  {
    id: "read-06",
    title: "Madd — Tsawaita Karatu",
    level: "Mataki na 6",
    description: "Gabatarwa ga haruffan Madd.",
    content: `
      <h3>Haruffan Madd</h3>
      <p dir="rtl" class="academy-arabic">ا و ي</p>

      <p>Waɗannan haruffa suna taka rawa wajen tsawaita sautin
      a karatun Al-Qur'ani bisa ƙa'idodi.</p>

      <p>Za a yi cikakken bayani kan nau'o'in Madd a
      Tajweed Academy.</p>
    `,
    questions: [
      {
        question: "Wadanne haruffa ne ake dangantawa da Madd?",
        options: ["ا و ي", "ب ت ث", "ج ح خ"],
        answer: 0
      }
    ]
  }
];

const HG_TAJWEED_LESSONS = [
  {
    id: "taj-01",
    title: "Gabatarwa ga Tajweed",
    content: `
      <h3>Menene Tajweed?</h3>
      <p>Tajweed ilimi ne da yake koyar da yadda ake karanta
      Al-Qur'ani bisa ƙa'idojin furuci da karatu.</p>

      <p>Manufarsa ita ce kiyaye lafazin haruffa,
      makharij da siffofinsu.</p>
    `
  },
  {
    id: "taj-02",
    title: "Makhārij al-Ḥurūf",
    content: `
      <h3>Wuraren fitowar haruffa</h3>
      <p>Malaman Tajweed suna koyar da manyan wuraren
      fitowar haruffa guda biyar:</p>

      <ol>
        <li>Al-Jawf — sararin baki da maƙogwaro.</li>
        <li>Al-Ḥalq — maƙogwaro.</li>
        <li>Al-Lisān — harshe.</li>
        <li>Ash-Shafatan — leɓɓa.</li>
        <li>Al-Khayshūm — kogon hanci.</li>
      </ol>

      <p>Wannan bayani na rubutu ne kawai.
      Ana buƙatar sauraron malami domin koyon ainihin furuci.</p>
    `
  },
  {
    id: "taj-03",
    title: "Hukumomin Nūn Sākinah da Tanwīn",
    content: `
      <h3>Hukumomi guda huɗu</h3>

      <ol>
        <li><strong>Iẓhār:</strong> Bayyana Nūn a sarari.</li>
        <li><strong>Idghām:</strong> Haɗa sautin harafi bisa ƙa'ida.</li>
        <li><strong>Iqlāb:</strong> Sauya sautin Nūn zuwa Mīm
        a wurin da ƙa'idar ta tanada.</li>
        <li><strong>Ikhfā’:</strong> Ɓoye sautin Nūn bisa ƙa'ida.</li>
      </ol>
    `
  },
  {
    id: "taj-04",
    title: "Hukumomin Mīm Sākinah",
    content: `
      <h3>Hukumomi guda uku</h3>

      <ol>
        <li>Ikhfā’ Shafawī.</li>
        <li>Idghām Mithlayn Ṣaghīr.</li>
        <li>Iẓhār Shafawī.</li>
      </ol>
    `
  },
  {
    id: "taj-05",
    title: "Qalqalah",
    content: `
      <h3>Haruffan Qalqalah</h3>
      <p dir="rtl" class="academy-arabic">ق ط ب ج د</p>

      <p>Waɗannan haruffa suna da wata siffar sauti ta musamman
      idan sun zo cikin yanayin Qalqalah.</p>
    `
  },
  {
    id: "taj-06",
    title: "Ghunnah",
    content: `
      <h3>Ghunnah</h3>
      <p>Ghunnah sauti ne da yake fitowa ta hanyar kogon hanci.</p>
      <p>Yana da muhimmanci a hukumomin Nūn da Mīm
      masu Shadda da wasu wuraren Tajweed.</p>
    `
  },
  {
    id: "taj-07",
    title: "Nau'o'in Madd",
    content: `
      <h3>Manyan nau'o'in Madd</h3>
      <ul>
        <li>Madd Ṭabī‘ī.</li>
        <li>Madd Wājib Muttaṣil.</li>
        <li>Madd Jā'iz Munfaṣil.</li>
        <li>Madd Lāzim.</li>
        <li>Madd ‘Āriḍ lis-Sukūn.</li>
      </ul>
      <p>Tsawon motsin Madd yana bambanta bisa nau'insa
      da riwayar karatun da ake bi.</p>
    `
  },
  {
    id: "taj-08",
    title: "Waqf da Ibtidā'",
    content: `
      <h3>Tsayawa da fara karatu</h3>
      <p>Waqf yana nufin tsayawa a karatu.</p>
      <p>Ibtidā' yana nufin fara karatu.</p>
      <p>Mai karatu yana buƙatar fahimtar alamomin tsayawa
      domin kiyaye ma'anar ayoyi.</p>
    `
  }
];

const HG_TAFSIR_LESSONS = [
  {
    id: "tafsir-01",
    title: "Tafsirin Suratul Fātiha",
    surah: "Al-Fātiha",
    content: `
      <h3>Gabatarwa</h3>
      <p>Suratul Fātiha ita ce sura ta farko a cikin Al-Qur'ani.</p>

      <h3>Ma'anar sunanta</h3>
      <p>Al-Fātiha tana nufin Buɗewa.</p>

      <h3>Babban jigon surar</h3>
      <ul>
        <li>Godiya ga Allah.</li>
        <li>Tabbatar da rahamar Allah.</li>
        <li>Imani da ranar sakamako.</li>
        <li>Bautar Allah Shi kaɗai.</li>
        <li>Neman shiriya zuwa hanya madaidaiciya.</li>
      </ul>

      <p>Wannan taƙaitaccen bayani ne na koyarwa.
      Ba ya maye gurbin cikakken tafsirin malamai.</p>
    `
  },
  {
    id: "tafsir-02",
    title: "Tafsirin Suratul Ikhlās",
    surah: "Al-Ikhlās",
    content: `
      <h3>Babban jigo</h3>
      <p>Suratul Ikhlās tana bayyana tauhidi da kadaitakar Allah.</p>

      <ul>
        <li>Allah ɗaya ne.</li>
        <li>Allah ne ake dogaro da Shi.</li>
        <li>Allah bai haifa ba kuma ba a haife Shi ba.</li>
        <li>Babu wani da ya yi kama da Shi.</li>
      </ul>

      <p>Madogara: Suratul Ikhlās, ayoyi 1–4.</p>
    `
  }
];

/* =========================================
   ACADEMY DISPLAY
   ========================================= */

function getAcademyLessons(category) {
  if (category === "reading") return HG_READING_LESSONS;
  if (category === "tajweed") return HG_TAJWEED_LESSONS;
  if (category === "tafsir") return HG_TAFSIR_LESSONS;

  return [];
}

function renderAcademy(category) {
  HG_ACADEMY_STATE.category = category;

  const container = $("academyLessons");
  if (!container) return;

  const lessons = getAcademyLessons(category);

  if (!lessons.length) {
    container.innerHTML = "<p>Ba a samu darussa ba tukuna.</p>";
    return;
  }

  container.innerHTML = lessons.map((lesson, index) => {
    const completed =
      HG_ACADEMY_STATE.completed.includes(lesson.id);

    return `
      <article class="academy-lesson-card">
        <span>${escapeHTML(lesson.level || `Darasi ${index + 1}`)}</span>

        <h3>${escapeHTML(lesson.title)}</h3>

        <p>${escapeHTML(
          lesson.description || "Koyi wannan darasi a hankali."
        )}</p>

        <p>${completed ? "✓ An kammala" : "Ba a kammala ba"}</p>

        <button
          type="button"
          onclick="openAcademyLesson('${lesson.id}')"
        >
          Buɗe darasi
        </button>
      </article>
    `;
  }).join("");
}

function findAcademyLesson(lessonId) {
  return [
    ...HG_READING_LESSONS,
    ...HG_TAJWEED_LESSONS,
    ...HG_TAFSIR_LESSONS
  ].find(lesson => lesson.id === lessonId);
}

function openAcademyLesson(lessonId) {
  const lesson = findAcademyLesson(lessonId);
  const container = $("academyLessonContent");

  if (!lesson || !container) return;

  HG_ACADEMY_STATE.lesson = lessonId;

  container.innerHTML = `
    <article class="academy-lesson-view">
      <h2>${escapeHTML(lesson.title)}</h2>

      <div class="academy-lesson-body">
        ${lesson.content}
      </div>

      <div class="academy-lesson-footer">
        <button
          type="button"
          onclick="completeAcademyLesson('${lesson.id}')"
        >
          Kammala darasi
        </button>
      </div>
    </article>
  `;

  showPage("academyLessonPage");
}

function completeAcademyLesson(lessonId) {
  if (!HG_ACADEMY_STATE.completed.includes(lessonId)) {
    HG_ACADEMY_STATE.completed.push(lessonId);

    localStorage.setItem(
      "hgquran_completed_lessons_v1",
      JSON.stringify(HG_ACADEMY_STATE.completed)
    );
  }

  alert("Madalla! An yi alamar kammala darasin.");

  const category = HG_ACADEMY_STATE.category;

  if (category === "reading") showPage("readingAcademyPage");
  else if (category === "tajweed") showPage("tajweedAcademyPage");
  else showPage("tafsirAcademyPage");

  renderAcademy(category);
}

/* =========================================
   ACADEMY INITIALIZATION
   ========================================= */

function setupAcademies() {
  renderAcademy("reading");

  document.querySelectorAll("[data-academy]").forEach(button => {
    button.addEventListener("click", () => {
      const category = button.dataset.academy;
      renderAcademy(category);
    });
  });
}
/* =========================================
   HG QURAN — SASHE NA 5
   ISLAMIC STUDIES, BOOKS & STUDENT SYSTEM
   ========================================= */

/* =========================================
   ISLAMIC STUDIES CURRICULUM
   ========================================= */

const HG_ISLAMIC_STUDIES = [
  {
    id: "islam-01",
    category: "Aqeedah",
    title: "Gabatarwa ga Aqeedah",
    level: "Mataki na 1",
    content: `
      <h3>Menene Aqeedah?</h3>
      <p>Aqeedah ita ce imani da tabbacin zuciya
      game da abubuwan da Musulunci ya koyar.</p>

      <h3>Rukunan Imani guda shida</h3>
      <ol>
        <li>Imani da Allah.</li>
        <li>Imani da Mala'iku.</li>
        <li>Imani da Littattafai.</li>
        <li>Imani da Manzanni.</li>
        <li>Imani da Ranar Lahira.</li>
        <li>Imani da Ƙaddara, alherinta da sharrinta.</li>
      </ol>

      <p>Madogara: Sahih Muslim, Hadisin Jibril.</p>
    `
  },
  {
    id: "islam-02",
    category: "Tawheed",
    title: "Gabatarwa ga Tauhidi",
    level: "Mataki na 1",
    content: `
      <h3>Menene Tawheed?</h3>
      <p>Tawheed shi ne kadaita Allah wajen bauta,
      Ubangijantaka da sunayensa da siffofinsa.</p>

      <h3>Manyan fannoni da ake koyarwa</h3>
      <ul>
        <li>Tawheed ar-Rububiyyah.</li>
        <li>Tawheed al-Uluhiyyah.</li>
        <li>Tawheed al-Asma wa as-Sifat.</li>
      </ul>
    `
  },
  {
    id: "islam-03",
    category: "Fiqh",
    title: "Gabatarwa ga Fiqh",
    level: "Mataki na 1",
    content: `
      <h3>Menene Fiqh?</h3>
      <p>Fiqh shi ne fahimtar hukunce-hukuncen shari'a
      da suka shafi ayyukan Musulmi.</p>

      <h3>Abubuwan da ake koya</h3>
      <ul>
        <li>Tsarki.</li>
        <li>Alwala.</li>
        <li>Wanka.</li>
        <li>Sallah.</li>
        <li>Azumi.</li>
        <li>Zakka.</li>
        <li>Hajji.</li>
      </ul>

      <p>Akwai bambance-bambancen fahimta tsakanin
      mazhabobi a wasu mas'aloli. Ya kamata a nuna
      ra'ayoyi da madogara cikin adalci.</p>
    `
  },
  {
    id: "islam-04",
    category: "Seerah",
    title: "Rayuwar Annabi Muhammad ﷺ",
    level: "Mataki na 1",
    content: `
      <h3>Gabatarwa ga Seerah</h3>
      <p>Seerah ita ce nazarin rayuwar Annabi Muhammad ﷺ.</p>

      <h3>Manyan abubuwan da za a koya</h3>
      <ul>
        <li>Haihuwa da yarintarsa.</li>
        <li>Rayuwarsa kafin wahayi.</li>
        <li>Farkon saukar wahayi.</li>
        <li>Da'awar Musulunci a Makkah.</li>
        <li>Hijira zuwa Madinah.</li>
        <li>Rayuwarsa a Madinah.</li>
        <li>Darussa daga rayuwarsa.</li>
      </ul>
    `
  },
  {
    id: "islam-05",
    category: "Sahabah",
    title: "Gabatarwa ga Sahabbai",
    level: "Mataki na 1",
    content: `
      <h3>Su waye Sahabbai?</h3>
      <p>Sahabbai su ne waɗanda suka haɗu da Annabi ﷺ
      suna masu imani da shi, kuma suka rasu a kan Musulunci.</p>

      <h3>Wasu daga cikin Sahabbai</h3>
      <ul>
        <li>Abu Bakr As-Siddiq رضي الله عنه.</li>
        <li>Umar ibn al-Khattab رضي الله عنه.</li>
        <li>Uthman ibn Affan رضي الله عنه.</li>
        <li>Ali ibn Abi Talib رضي الله عنه.</li>
        <li>Khadijah bint Khuwaylid رضي الله عنها.</li>
        <li>Aishah bint Abi Bakr رضي الله عنها.</li>
      </ul>
    `
  },
  {
    id: "islam-06",
    category: "Akhlaq",
    title: "Kyawawan Halaye a Musulunci",
    level: "Mataki na 1",
    content: `
      <h3>Akhlaq</h3>
      <p>Musulunci yana koyar da kyawawan halaye
      a cikin mu'amala da mutane.</p>

      <ul>
        <li>Gaskiya.</li>
        <li>Aminci.</li>
        <li>Haƙuri.</li>
        <li>Adalci.</li>
        <li>Girmama iyaye.</li>
        <li>Taimakon mabukata.</li>
        <li>Guje wa zalunci.</li>
      </ul>

      <p>Manufar wannan darasi ita ce gina kyakkyawar tarbiyya.</p>
    `
  },
  {
    id: "islam-07",
    category: "Ibadah",
    title: "Muhimmancin Ibada",
    level: "Mataki na 1",
    content: `
      <h3>Ibada</h3>
      <p>Ibada tana haɗa dukkan maganganu da ayyukan
      da Allah yake so kuma Ya yarda da su.</p>

      <h3>Misalai</h3>
      <ul>
        <li>Sallah.</li>
        <li>Azumi.</li>
        <li>Zakkah.</li>
        <li>Hajji.</li>
        <li>Addu'a.</li>
        <li>Karanta Al-Qur'ani.</li>
        <li>Taimakon mutane domin Allah.</li>
      </ul>
    `
  }
];

/* =========================================
   ISLAMIC BOOKS LIBRARY
   ========================================= */

const HG_ISLAMIC_BOOKS = [
  {
    id: "book-01",
    title: "Sahih al-Bukhari",
    author: "Imam Muhammad ibn Ismail al-Bukhari",
    category: "Hadith",
    description: "Littafi mai girma wajen tattara hadisai sahihai.",
    language: "Larabci",
    reference: "Sahih al-Bukhari"
  },
  {
    id: "book-02",
    title: "Sahih Muslim",
    author: "Imam Muslim ibn al-Hajjaj",
    category: "Hadith",
    description: "Daya daga cikin manyan littattafan hadisai.",
    language: "Larabci",
    reference: "Sahih Muslim"
  },
  {
    id: "book-03",
    title: "Riyad as-Salihin",
    author: "Imam Yahya ibn Sharaf an-Nawawi",
    category: "Hadith and Akhlaq",
    description: "Littafi kan tarbiyya, ibada da kyawawan halaye.",
    language: "Larabci",
    reference: "Riyad as-Salihin"
  },
  {
    id: "book-04",
    title: "Al-Arba'in an-Nawawiyyah",
    author: "Imam an-Nawawi",
    category: "Hadith",
    description: "Tarin hadisai arba'in da ake koyarwa sosai.",
    language: "Larabci",
    reference: "Al-Arba'in an-Nawawiyyah"
  },
  {
    id: "book-05",
    title: "Al-Adab al-Mufrad",
    author: "Imam Muhammad ibn Ismail al-Bukhari",
    category: "Akhlaq",
    description: "Littafi kan kyawawan halaye da mu'amala.",
    language: "Larabci",
    reference: "Al-Adab al-Mufrad"
  },
  {
    id: "book-06",
    title: "Bulugh al-Maram",
    author: "Al-Hafiz Ibn Hajar al-Asqalani",
    category: "Fiqh and Hadith",
    description: "Tarin hadisai da suka shafi hukunce-hukuncen Fiqh.",
    language: "Larabci",
    reference: "Bulugh al-Maram"
  },
  {
    id: "book-07",
    title: "Tafsir Ibn Kathir",
    author: "Ismail ibn Umar Ibn Kathir",
    category: "Tafsir",
    description: "Shahararren littafin tafsirin Al-Qur'ani.",
    language: "Larabci",
    reference: "Tafsir Ibn Kathir"
  },
  {
    id: "book-08",
    title: "Tafsir as-Sa'di",
    author: "Abdur-Rahman as-Sa'di",
    category: "Tafsir",
    description: "Tafsiri mai sauƙin fahimta.",
    language: "Larabci",
    reference: "Taysir al-Karim ar-Rahman"
  },
  {
    id: "book-09",
    title: "Al-Aqidah al-Wasitiyyah",
    author: "Shaykh al-Islam Ibn Taymiyyah",
    category: "Aqeedah",
    description: "Littafi kan batutuwan Aqeedah.",
    language: "Larabci",
    reference: "Al-Aqidah al-Wasitiyyah"
  },
  {
    id: "book-10",
    title: "Al-Adhkar",
    author: "Imam an-Nawawi",
    category: "Duas and Azkar",
    description: "Tarin addu'o'i da azkar.",
    language: "Larabci",
    reference: "Al-Adhkar"
  }
];

function renderIslamicStudies() {
  const container = $("islamicStudiesList");
  if (!container) return;

  container.innerHTML = HG_ISLAMIC_STUDIES.map(lesson => `
    <article class="study-card">
      <span>${escapeHTML(lesson.category)}</span>
      <h3>${escapeHTML(lesson.title)}</h3>
      <p>${escapeHTML(lesson.level)}</p>

      <button
        type="button"
        onclick="openIslamicStudy('${lesson.id}')"
      >
        Karanta darasi
      </button>
    </article>
  `).join("");
}

function openIslamicStudy(id) {
  const lesson = HG_ISLAMIC_STUDIES.find(item => item.id === id);
  const container = $("islamicStudyContent");

  if (!lesson || !container) return;

  container.innerHTML = `
    <article class="study-content">
      <h2>${escapeHTML(lesson.title)}</h2>
      <p>${escapeHTML(lesson.category)}</p>
      ${lesson.content}
    </article>
  `;

  showPage("islamicStudyPage");
}

function renderIslamicBooks(category = "all") {
  const container = $("islamicBooksList");
  if (!container) return;

  const books = category === "all"
    ? HG_ISLAMIC_BOOKS
    : HG_ISLAMIC_BOOKS.filter(book => book.category === category);

  container.innerHTML = books.map(book => `
    <article class="islamic-book-card">
      <h3>${escapeHTML(book.title)}</h3>
      <p><strong>Marubuci:</strong> ${escapeHTML(book.author)}</p>
      <p><strong>Fanni:</strong> ${escapeHTML(book.category)}</p>
      <p>${escapeHTML(book.description)}</p>

      <button
        type="button"
        onclick="openIslamicBook('${book.id}')"
      >
        Duba bayani
      </button>
    </article>
  `).join("");
}

function openIslamicBook(id) {
  const book = HG_ISLAMIC_BOOKS.find(item => item.id === id);
  const container = $("islamicBookDetails");

  if (!book || !container) return;

  container.innerHTML = `
    <article>
      <h2>${escapeHTML(book.title)}</h2>
      <p>Marubuci: ${escapeHTML(book.author)}</p>
      <p>Fanni: ${escapeHTML(book.category)}</p>
      <p>${escapeHTML(book.description)}</p>
      <p>Madogara: ${escapeHTML(book.reference)}</p>

      <p>
        Za a haɗa cikakken rubutun littafi da fassarar Hausa
        bayan an tabbatar da lasisi da ingancin bugun littafin.
      </p>
    </article>
  `;

  showPage("islamicBookPage");
}

/* =========================================
   STUDENT PROFILE
   ========================================= */

function getStudentProfile() {
  return getJSON("hgquran_student_profile_v1", {
    name: "",
    email: "",
    level: "Beginner",
    joinedAt: new Date().toISOString()
  });
}

function saveStudentProfile(profile) {
  localStorage.setItem(
    "hgquran_student_profile_v1",
    JSON.stringify(profile)
  );
}

function updateStudentProfile(name, email) {
  const profile = getStudentProfile();

  profile.name = name;
  profile.email = email;

  saveStudentProfile(profile);
  renderStudentDashboard();
}

function renderStudentDashboard() {
  const container = $("studentDashboard");
  if (!container) return;

  const student = getStudentProfile();

  const completed =
    getJSON("hgquran_completed_lessons_v1", []);

  const bookmarks =
    getJSON(STORAGE.bookmarks, []);

  const savedHadiths = getSavedHadiths();

  container.innerHTML = `
    <section class="student-profile-card">
      <h2>Maraba da HG QURAN</h2>

      <h3>${escapeHTML(student.name || "Ɗalibi")}</h3>

      <p>${escapeHTML(student.email || "Ba a saka email ba")}</p>

      <p>Matsayi: ${escapeHTML(student.level)}</p>
    </section>

    <section class="student-statistics">
      <article>
        <h3>${completed.length}</h3>
        <p>Darussan da aka kammala</p>
      </article>

      <article>
        <h3>${bookmarks.length}</h3>
        <p>Ayoyin da aka adana</p>
      </article>

      <article>
        <h3>${savedHadiths.length}</h3>
        <p>Hadisai da aka adana</p>
      </article>
    </section>

    <section>
      <h3>Ci gaban karatu</h3>
      <p>Darussan da ka kammala: ${completed.length}</p>
    </section>
  `;
}

/* =========================================
   SAVED LESSONS
   ========================================= */

function getSavedLessons() {
  return getJSON(STORAGE.savedLessons, []);
}

function saveLesson(id) {
  const saved = getSavedLessons();

  if (!saved.includes(id)) {
    saved.push(id);

    localStorage.setItem(
      STORAGE.savedLessons,
      JSON.stringify(saved)
    );
  }

  renderSavedLessons();
}

function removeSavedLesson(id) {
  const saved = getSavedLessons().filter(item => item !== id);

  localStorage.setItem(
    STORAGE.savedLessons,
    JSON.stringify(saved)
  );

  renderSavedLessons();
}

function renderSavedLessons() {
  const container = $("savedLessonsList");
  if (!container) return;

  const saved = getSavedLessons();

  const allLessons = [
    ...HG_READING_LESSONS,
    ...HG_TAJWEED_LESSONS,
    ...HG_TAFSIR_LESSONS,
    ...HG_ISLAMIC_STUDIES
  ];

  const lessons = saved
    .map(id => allLessons.find(item => item.id === id))
    .filter(Boolean);

  if (!lessons.length) {
    container.innerHTML = "<p>Ba ka adana darasi ba tukuna.</p>";
    return;
  }

  container.innerHTML = lessons.map(lesson => `
    <article class="saved-lesson-card">
      <h3>${escapeHTML(lesson.title)}</h3>

      <button
        type="button"
        onclick="removeSavedLesson('${lesson.id}')"
      >
        Cire daga ajiyewa
      </button>
    </article>
  `).join("");
}

/* =========================================
   STUDENT PROGRESS
   ========================================= */

function calculateStudentProgress() {
  const total =
    HG_READING_LESSONS.length +
    HG_TAJWEED_LESSONS.length +
    HG_TAFSIR_LESSONS.length;

  const completed =
    HG_ACADEMY_STATE.completed.length;

  const percentage = total
    ? Math.min(100, Math.round((completed / total) * 100))
    : 0;

  return {
    total,
    completed,
    percentage
  };
}

function renderMyProgress() {
  const container = $("myProgressContent");
  if (!container) return;

  const progress = calculateStudentProgress();

  container.innerHTML = `
    <section class="progress-card">
      <h2>Ci gaban karatunka</h2>

      <h3>${progress.percentage}%</h3>

      <div class="progress-track">
        <div
          class="progress-fill"
          style="width:${progress.percentage}%"
        ></div>
      </div>

      <p>
        Ka kammala darussa ${progress.completed}
        daga cikin ${progress.total}.
      </p>
    </section>
  `;
}

/* =========================================
   STUDENT EXAM HISTORY
   ========================================= */

function getExamHistory() {
  return getJSON(STORAGE.examResults, []);
}

function saveExamResult(result) {
  const history = getExamHistory();

  history.push({
    ...result,
    date: new Date().toISOString()
  });

  localStorage.setItem(
    STORAGE.examResults,
    JSON.stringify(history)
  );

  renderExamHistory();
}

function renderExamHistory() {
  const container = $("examHistory");
  if (!container) return;

  const history = getExamHistory();

  if (!history.length) {
    container.innerHTML = "<p>Ba ka yi gwaji ba tukuna.</p>";
    return;
  }

  container.innerHTML = history
    .slice()
    .reverse()
    .map(result => `
      <article class="exam-history-card">
        <h3>${escapeHTML(result.title || "Gwaji")}</h3>

        <p>Maki: ${Number(result.score) || 0}%</p>

        <p>${new Date(result.date).toLocaleDateString()}</p>
      </article>
    `).join("");
}

/* =========================================
   STUDENT SYSTEM INITIALIZATION
   ========================================= */

function setupStudentSystem() {
  renderIslamicStudies();
  renderIslamicBooks();
  renderStudentDashboard();
  renderSavedLessons();
  renderMyProgress();
  renderExamHistory();
}
/* =========================================
   HG QURAN — SASHE NA 6
   EXAMINATION & ASSESSMENT SYSTEM
   ========================================= */

const HG_EXAM_STATE = {
  currentExam: null,
  currentQuestion: 0,
  answers: {},
  submitted: false
};

/* =========================================
   EXAMINATION QUESTIONS
   ========================================= */

const HG_EXAMS = [
  {
    id: "exam-reading",
    title: "Qur'an Reading Examination",
    category: "Qur'an Reading",
    level: "Beginner",
    duration: 15,

    questions: [
      {
        question: "Haruffan Larabci guda nawa ne a tsarin da aka saba koyarwa?",
        options: ["26", "28", "30", "32"],
        answer: 1,
        explanation: "A tsarin koyarwa da aka fi amfani da shi, haruffan Larabci guda 28 ne."
      },
      {
        question: "Wace alama ce take ƙarƙashin harafi?",
        options: ["Fatḥa", "Kasra", "Ḍamma", "Sukūn"],
        answer: 1,
        explanation: "Kasra tana ƙarƙashin harafi."
      },
      {
        question: "Wace alama ce take nuna harafi mai ninki?",
        options: ["Shadda", "Fatḥa", "Sukūn", "Tanwīn"],
        answer: 0,
        explanation: "Shadda tana nuna ninkin harafi."
      },
      {
        question: "Waɗanne haruffa ne suke hana haɗi zuwa harafin da ke bayansu?",
        options: ["ب ت ث", "ا د ذ ر ز و", "ج ح خ", "س ش ص"],
        answer: 1,
        explanation: "Haruffan su ne ا د ذ ر ز و."
      }
    ]
  },

  {
    id: "exam-tajweed",
    title: "Tajweed Examination",
    category: "Tajweed",
    level: "Beginner",
    duration: 15,

    questions: [
      {
        question: "Menene Tajweed?",
        options: [
          "Ilimin tarihi",
          "Ilimin ƙa'idojin karatun Al-Qur'ani",
          "Ilimin lissafi",
          "Ilimin kasuwanci"
        ],
        answer: 1,
        explanation: "Tajweed yana koyar da ƙa'idojin karatun Al-Qur'ani."
      },
      {
        question: "Hukumomin Nūn Sākinah da Tanwīn guda nawa ne?",
        options: ["2", "3", "4", "5"],
        answer: 2,
        explanation: "Su ne Iẓhār, Idghām, Iqlāb da Ikhfā’."
      },
      {
        question: "Haruffan Qalqalah guda nawa ne?",
        options: ["3", "4", "5", "6"],
        answer: 2,
        explanation: "Haruffan Qalqalah su ne ق ط ب ج د."
      },
      {
        question: "Menene Waqf?",
        options: [
          "Fara karatu",
          "Tsayawa a karatu",
          "Rubuta aya",
          "Fassara aya"
        ],
        answer: 1,
        explanation: "Waqf yana nufin tsayawa a karatu."
      }
    ]
  },

  {
    id: "exam-tafsir",
    title: "Tafsir Examination",
    category: "Tafsir",
    level: "Beginner",
    duration: 15,

    questions: [
      {
        question: "Wace sura ce take farkon Al-Qur'ani?",
        options: [
          "Al-Baqarah",
          "Al-Fatiha",
          "Al-Ikhlas",
          "An-Nas"
        ],
        answer: 1,
        explanation: "Suratul Fatiha ita ce sura ta farko."
      },
      {
        question: "Menene ma'anar Al-Fatiha?",
        options: [
          "Buɗewa",
          "Taimako",
          "Haske",
          "Gafara"
        ],
        answer: 0,
        explanation: "Al-Fatiha tana nufin Buɗewa."
      },
      {
        question: "Wace sura ce take bayyana kadaitakar Allah?",
        options: [
          "Al-Fil",
          "Al-Ikhlas",
          "Al-Ma'un",
          "Al-Kawthar"
        ],
        answer: 1,
        explanation: "Suratul Ikhlas tana bayyana Tauhidi."
      }
    ]
  },

  {
    id: "exam-islamic",
    title: "Islamic Studies Examination",
    category: "Islamic Studies",
    level: "Beginner",
    duration: 15,

    questions: [
      {
        question: "Rukunan Imani guda nawa ne?",
        options: ["4", "5", "6", "7"],
        answer: 2,
        explanation: "Rukunan Imani guda shida ne."
      },
      {
        question: "Menene Tawheed?",
        options: [
          "Kadaita Allah",
          "Tarihi",
          "Kasuwanci",
          "Rubutu"
        ],
        answer: 0,
        explanation: "Tawheed yana nufin kadaita Allah."
      },
      {
        question: "Menene Seerah?",
        options: [
          "Tarihin rayuwar Annabi ﷺ",
          "Ilimin nahawu",
          "Ilimin lissafi",
          "Ilimin kasuwanci"
        ],
        answer: 0,
        explanation: "Seerah tana nazarin rayuwar Annabi ﷺ."
      },
      {
        question: "Wane littafi ne aka saukar wa Annabi Muhammad ﷺ?",
        options: [
          "Taurat",
          "Injil",
          "Zabur",
          "Al-Qur'ani"
        ],
        answer: 3,
        explanation: "An saukar da Al-Qur'ani ga Annabi Muhammad ﷺ."
      }
    ]
  }
];

/* =========================================
   EXAMINATION LIST
   ========================================= */

function renderExamList() {
  const container = $("examsList");
  if (!container) return;

  container.innerHTML = HG_EXAMS.map(exam => `
    <article class="exam-card">
      <h3>${escapeHTML(exam.title)}</h3>

      <p>Fanni: ${escapeHTML(exam.category)}</p>
      <p>Matsayi: ${escapeHTML(exam.level)}</p>
      <p>Lokaci: ${exam.duration} minti</p>
      <p>Tambayoyi: ${exam.questions.length}</p>

      <button
        type="button"
        onclick="startExam('${exam.id}')"
      >
        Fara jarabawa
      </button>
    </article>
  `).join("");
}

/* =========================================
   START EXAM
   ========================================= */

function startExam(examId) {
  const exam = HG_EXAMS.find(item => item.id === examId);

  if (!exam) {
    alert("Ba a samu wannan jarabawar ba.");
    return;
  }

  HG_EXAM_STATE.currentExam = exam;
  HG_EXAM_STATE.currentQuestion = 0;
  HG_EXAM_STATE.answers = {};
  HG_EXAM_STATE.submitted = false;

  renderExamQuestion();
  showPage("examTakingPage");
}

/* =========================================
   RENDER QUESTION
   ========================================= */

function renderExamQuestion() {
  const container = $("examQuestionContent");
  if (!container) return;

  const exam = HG_EXAM_STATE.currentExam;
  if (!exam) return;

  const index = HG_EXAM_STATE.currentQuestion;
  const question = exam.questions[index];

  const selected = HG_EXAM_STATE.answers[index];

  container.innerHTML = `
    <section class="exam-question-card">

      <div class="exam-progress">
        <p>
          Tambaya ${index + 1} daga ${exam.questions.length}
        </p>

        <div class="progress-track">
          <div
            class="progress-fill"
            style="width:${((index + 1) / exam.questions.length) * 100}%"
          ></div>
        </div>
      </div>

      <h2>${escapeHTML(question.question)}</h2>

      <div class="exam-options">
        ${question.options.map((option, optionIndex) => `
          <button
            type="button"
            class="exam-option ${selected === optionIndex ? "selected" : ""}"
            onclick="selectExamAnswer(${index}, ${optionIndex})"
          >
            ${String.fromCharCode(65 + optionIndex)}.
            ${escapeHTML(option)}
          </button>
        `).join("")}
      </div>

      <div class="exam-navigation">

        <button
          type="button"
          onclick="previousExamQuestion()"
          ${index === 0 ? "disabled" : ""}
        >
          Baya
        </button>

        ${
          index < exam.questions.length - 1
            ? `
              <button
                type="button"
                onclick="nextExamQuestion()"
              >
                Gaba
              </button>
            `
            : `
              <button
                type="button"
                onclick="submitExam()"
              >
                Kammala jarabawa
              </button>
            `
        }

      </div>

    </section>
  `;
}

/* =========================================
   SELECT ANSWER
   ========================================= */

function selectExamAnswer(questionIndex, answerIndex) {
  if (HG_EXAM_STATE.submitted) return;

  HG_EXAM_STATE.answers[questionIndex] = answerIndex;

  renderExamQuestion();
}

/* =========================================
   QUESTION NAVIGATION
   ========================================= */

function nextExamQuestion() {
  const exam = HG_EXAM_STATE.currentExam;

  if (!exam) return;

  if (
    HG_EXAM_STATE.currentQuestion <
    exam.questions.length - 1
  ) {
    HG_EXAM_STATE.currentQuestion++;
    renderExamQuestion();
  }
}

function previousExamQuestion() {
  if (HG_EXAM_STATE.currentQuestion > 0) {
    HG_EXAM_STATE.currentQuestion--;
    renderExamQuestion();
  }
}

/* =========================================
   SUBMIT EXAM
   ========================================= */

function submitExam() {
  const exam = HG_EXAM_STATE.currentExam;
  if (!exam || HG_EXAM_STATE.submitted) return;

  const unanswered = exam.questions.filter(
    (_, index) => HG_EXAM_STATE.answers[index] === undefined
  );

  if (unanswered.length) {
    const proceed = confirm(
      `Har yanzu akwai tambayoyi ${unanswered.length} da ba ka amsa ba. Kana son kammalawa?`
    );

    if (!proceed) return;
  }

  let correct = 0;

  exam.questions.forEach((question, index) => {
    if (
      HG_EXAM_STATE.answers[index] === question.answer
    ) {
      correct++;
    }
  });

  const total = exam.questions.length;

  const score = Math.round((correct / total) * 100);

  const result = {
    title: exam.title,
    category: exam.category,
    score,
    correct,
    total,
    passed: score >= 70
  };

  HG_EXAM_STATE.submitted = true;

  saveExamResult(result);

  renderExamResult(result);
}

/* =========================================
   EXAM RESULT
   ========================================= */

function renderExamResult(result) {
  const container = $("examQuestionContent");
  if (!container) return;

  const exam = HG_EXAM_STATE.currentExam;

  container.innerHTML = `
    <section class="exam-result-card">

      <h2>Jarabawa ta ƙare</h2>

      <h1>${result.score}%</h1>

      <p>
        Ka samu amsoshi ${result.correct}
        daga cikin ${result.total}.
      </p>

      <h3>
        ${result.passed
          ? "Madalla! Ka kai maki 70% ko fiye."
          : "Ka ci gaba da karatu sannan ka sake gwadawa."
        }
      </h3>

      <div class="exam-answer-review">

        <h3>Duba amsoshinka</h3>

        ${exam.questions.map((question, index) => {
          const userAnswer = HG_EXAM_STATE.answers[index];
          const correct = userAnswer === question.answer;

          return `
            <article class="exam-review-item">

              <h4>${index + 1}. ${escapeHTML(question.question)}</h4>

              <p>
                Amsarka:
                ${userAnswer === undefined
                  ? "Ba ka amsa ba"
                  : escapeHTML(question.options[userAnswer])
                }
              </p>

              <p>
                Amsa madaidaiciya:
                ${escapeHTML(question.options[question.answer])}
              </p>

              <p>${escapeHTML(question.explanation)}</p>

              <strong>
                ${correct ? "Daidai ✓" : "Ba daidai ba"}
              </strong>

            </article>
          `;
        }).join("")}

      </div>

      <button
        type="button"
        onclick="showPage('examsPage'); renderExamList();"
      >
        Komawa jerin jarabawa
      </button>

    </section>
  `;
}

/* =========================================
   EXAMINATION INITIALIZATION
   ========================================= */

function setupExaminationSystem() {
  renderExamList();
  renderExamHistory();
}

/* =========================================
   HG QURAN — SASHE NA 7
   TEACHER DASHBOARD & CERTIFICATES
   ========================================= */

const HG_TEACHER_STORAGE = {
  lessons: "hgquran_teacher_lessons_v1",
  courses: "hgquran_teacher_courses_v1",
  certificates: "hgquran_certificates_v1"
};

const HG_TEACHER_STATE = {
  selectedCourse: null,
  selectedLesson: null
};

function getTeacherCourses() {
  try {
    return JSON.parse(
      localStorage.getItem(HG_TEACHER_STORAGE.courses) || "[]"
    );
  } catch {
    return [];
  }
}

function saveTeacherCourses(courses) {
  localStorage.setItem(
    HG_TEACHER_STORAGE.courses,
    JSON.stringify(courses)
  );
}

function getTeacherLessons() {
  try {
    return JSON.parse(
      localStorage.getItem(HG_TEACHER_STORAGE.lessons) || "[]"
    );
  } catch {
    return [];
  }
}

function saveTeacherLessons(lessons) {
  localStorage.setItem(
    HG_TEACHER_STORAGE.lessons,
    JSON.stringify(lessons)
  );
}

function createTeacherCourse(title, description, language = "Hausa") {
  const cleanTitle = String(title || "").trim();
  const cleanDescription = String(description || "").trim();

  if (!cleanTitle || !cleanDescription) {
    alert("Da fatan za a cika sunan course da bayaninsa.");
    return false;
  }

  const courses = getTeacherCourses();

  courses.push({
    id: "course_" + Date.now(),
    title: cleanTitle,
    description: cleanDescription,
    language,
    createdAt: new Date().toISOString()
  });

  saveTeacherCourses(courses);
  renderTeacherDashboard();

  alert("An ƙirƙiri sabon course.");
  return true;
}

function createTeacherLesson(courseId, title, content, level = "Beginner") {
  const cleanTitle = String(title || "").trim();
  const cleanContent = String(content || "").trim();

  if (!courseId || !cleanTitle || !cleanContent) {
    alert("Cika dukkan bayanan darasin.");
    return false;
  }

  const courses = getTeacherCourses();

  if (!courses.some(course => course.id === courseId)) {
    alert("Ba a sami wannan course ba.");
    return false;
  }

  const lessons = getTeacherLessons();

  lessons.push({
    id: "lesson_" + Date.now(),
    courseId,
    title: cleanTitle,
    content: cleanContent,
    level,
    createdAt: new Date().toISOString()
  });

  saveTeacherLessons(lessons);
  renderTeacherDashboard();

  alert("An ƙara sabon darasi.");
  return true;
}

function deleteTeacherLesson(lessonId) {
  const lessons = getTeacherLessons();
  const updated = lessons.filter(item => item.id !== lessonId);

  saveTeacherLessons(updated);
  renderTeacherDashboard();
}

function deleteTeacherCourse(courseId) {
  const courses = getTeacherCourses();
  const lessons = getTeacherLessons();

  saveTeacherCourses(
    courses.filter(course => course.id !== courseId)
  );

  saveTeacherLessons(
    lessons.filter(lesson => lesson.courseId !== courseId)
  );

  renderTeacherDashboard();
}

function renderTeacherDashboard() {
  const container = $("teacherDashboard");
  if (!container) return;

  const courses = getTeacherCourses();
  const lessons = getTeacherLessons();

  container.innerHTML = `
    <div class="teacher-header">
      <h2>Teacher Dashboard</h2>
      <p>Gudanar da courses da darussan makaranta.</p>
    </div>

    <div class="teacher-stats">
      <div class="stat-card">
        <h3>${courses.length}</h3>
        <p>Courses</p>
      </div>

      <div class="stat-card">
        <h3>${lessons.length}</h3>
        <p>Lessons</p>
      </div>
    </div>

    <section class="teacher-section">
      <h3>Create New Course</h3>

      <input id="teacherCourseTitle"
        type="text"
        placeholder="Course title">

      <textarea id="teacherCourseDescription"
        placeholder="Course description"></textarea>

      <select id="teacherCourseLanguage">
        <option value="Hausa">Hausa</option>
        <option value="English">English</option>
        <option value="Arabic">Arabic</option>
      </select>

      <button id="createTeacherCourseBtn">
        Create Course
      </button>
    </section>

    <section class="teacher-section">
      <h3>Add New Lesson</h3>

      <select id="teacherLessonCourse">
        <option value="">Select Course</option>
        ${courses.map(course => `
          <option value="${escapeHTML(course.id)}">
            ${escapeHTML(course.title)}
          </option>
        `).join("")}
      </select>

      <input id="teacherLessonTitle"
        type="text"
        placeholder="Lesson title">

      <textarea id="teacherLessonContent"
        placeholder="Write lesson content"></textarea>

      <select id="teacherLessonLevel">
        <option value="Beginner">Beginner</option>
        <option value="Intermediate">Intermediate</option>
        <option value="Advanced">Advanced</option>
      </select>

      <button id="createTeacherLessonBtn">
        Add Lesson
      </button>
    </section>

    <section class="teacher-section">
      <h3>My Courses</h3>

      ${courses.length ? courses.map(course => `
        <article class="teacher-course">
          <h4>${escapeHTML(course.title)}</h4>
          <p>${escapeHTML(course.description)}</p>
          <small>${escapeHTML(course.language)}</small>
          <button
            data-delete-course="${escapeHTML(course.id)}">
            Delete Course
          </button>
        </article>
      `).join("") : "<p>No courses created yet.</p>"}
    </section>

    <section class="teacher-section">
      <h3>My Lessons</h3>

      ${lessons.length ? lessons.map(lesson => `
        <article class="teacher-lesson">
          <h4>${escapeHTML(lesson.title)}</h4>
          <p>${escapeHTML(lesson.level)}</p>
          <button
            data-delete-lesson="${escapeHTML(lesson.id)}">
            Delete Lesson
          </button>
        </article>
      `).join("") : "<p>No lessons created yet.</p>"}
    </section>
  `;

  $("createTeacherCourseBtn")?.addEventListener("click", () => {
    createTeacherCourse(
      $("teacherCourseTitle").value,
      $("teacherCourseDescription").value,
      $("teacherCourseLanguage").value
    );
  });

  $("createTeacherLessonBtn")?.addEventListener("click", () => {
    createTeacherLesson(
      $("teacherLessonCourse").value,
      $("teacherLessonTitle").value,
      $("teacherLessonContent").value,
      $("teacherLessonLevel").value
    );
  });

  container.querySelectorAll("[data-delete-course]").forEach(button => {
    button.addEventListener("click", () => {
      const id = button.getAttribute("data-delete-course");

      if (confirm("Kana son goge wannan course da darussansa?")) {
        deleteTeacherCourse(id);
      }
    });
  });

  container.querySelectorAll("[data-delete-lesson]").forEach(button => {
    button.addEventListener("click", () => {
      const id = button.getAttribute("data-delete-lesson");

      if (confirm("Kana son goge wannan darasi?")) {
        deleteTeacherLesson(id);
      }
    });
  });
}

/* STUDENT COURSE LIBRARY */

function renderTeacherCoursesForStudents() {
  const container = $("studentCourses");
  if (!container) return;

  const courses = getTeacherCourses();
  const lessons = getTeacherLessons();

  container.innerHTML = courses.length
    ? courses.map(course => {
        const courseLessons = lessons.filter(
          lesson => lesson.courseId === course.id
        );

        return `
          <article class="student-course">
            <h3>${escapeHTML(course.title)}</h3>
            <p>${escapeHTML(course.description)}</p>
            <p>${courseLessons.length} Lessons</p>

            ${courseLessons.map(lesson => `
              <button data-open-student-lesson="${escapeHTML(lesson.id)}">
                ${escapeHTML(lesson.title)}
              </button>
            `).join("")}
          </article>
        `;
      }).join("")
    : "<p>Ba a ƙara courses ba tukuna.</p>";

  container.querySelectorAll("[data-open-student-lesson]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const lesson = lessons.find(
          item => item.id === button.getAttribute(
            "data-open-student-lesson"
          )
        );

        if (!lesson) return;

        alert(
          lesson.title + "\n\n" + lesson.content
        );
      });
    });
}

/* CERTIFICATE SYSTEM */

function getCertificates() {
  try {
    return JSON.parse(
      localStorage.getItem(HG_TEACHER_STORAGE.certificates) || "[]"
    );
  } catch {
    return [];
  }
}

function saveCertificates(certificates) {
  localStorage.setItem(
    HG_TEACHER_STORAGE.certificates,
    JSON.stringify(certificates)
  );
}

function checkCertificateEligibility(courseId, examScore) {
  const courseLessons = getTeacherLessons().filter(
    lesson => lesson.courseId === courseId
  );

  const completed = getSavedLessons();

  const completedCount = courseLessons.filter(lesson =>
    completed.some(saved =>
      saved.id === lesson.id || saved.lessonId === lesson.id
    )
  ).length;

  const allLessonsCompleted =
    courseLessons.length > 0 &&
    completedCount === courseLessons.length;

  return {
    eligible: allLessonsCompleted && Number(examScore) >= 80,
    completedCount,
    totalLessons: courseLessons.length,
    examScore: Number(examScore) || 0
  };
}

function issueCourseCertificate(courseId, examScore) {
  const eligibility = checkCertificateEligibility(
    courseId,
    examScore
  );

  if (!eligibility.eligible) {
    alert(
      "Ba a kai matsayin certificate ba.\n" +
      "Ana buƙatar kammala dukkan darussa da samun maki 80% ko sama."
    );
    return false;
  }

  const course = getTeacherCourses().find(
    item => item.id === courseId
  );

  if (!course) {
    alert("Ba a sami course ba.");
    return false;
  }

  const student = getStudentProfile();
  const certificates = getCertificates();

  const certificate = {
    id: "HGQ-" + Date.now(),
    studentName: student.name || "HG Quran Student",
    courseTitle: course.title,
    score: eligibility.examScore,
    issuedAt: new Date().toISOString(),
    status: "Local completion record"
  };

  certificates.push(certificate);
  saveCertificates(certificates);

  renderCertificates();

  alert("An ƙirƙiri completion record ɗinka.");
  return true;
}

function renderCertificates() {
  const container = $("studentCertificates");
  if (!container) return;

  const certificates = getCertificates();

  container.innerHTML = certificates.length
    ? certificates.map(certificate => `
        <article class="certificate-card">
          <h3>HG QURAN</h3>
          <h4>Certificate of Completion</h4>
          <p>This recognizes</p>
          <h2>${escapeHTML(certificate.studentName)}</h2>
          <p>For completing:</p>
          <strong>${escapeHTML(certificate.courseTitle)}</strong>
          <p>Exam Score: ${certificate.score}%</p>
          <small>
            ${new Date(certificate.issuedAt).toLocaleDateString()}
          </small>
          <p>${escapeHTML(certificate.status)}</p>
          <button data-print-certificate="${escapeHTML(certificate.id)}">
            Print Certificate
          </button>
        </article>
      `).join("")
    : "<p>You have no certificates yet.</p>";

  container.querySelectorAll("[data-print-certificate]")
    .forEach(button => {
      button.addEventListener("click", () => {
        window.print();
      });
    });
}

function setupTeacherAndCertificateSystem() {
  renderTeacherDashboard();
  renderTeacherCoursesForStudents();
  renderCertificates();
}

/* =========================================
   HG QURAN — SASHE NA 8
   MAIN APPLICATION INITIALIZATION
   ========================================= */

function hgSafeRun(functionName) {
  try {
    if (typeof window[functionName] === "function") {
      window[functionName]();
    } else {
      console.warn("HG QURAN: Function not found:", functionName);
    }
  } catch (error) {
    console.error(
      "HG QURAN initialization error:",
      functionName,
      error
    );
  }
}

function initializeHGQuran() {
  console.log("HG QURAN is starting...");

  // Navigation
  hgSafeRun("setupNavigation");

  // Qur'an
  hgSafeRun("loadSurahs");
  hgSafeRun("resumeLastReading");

  // Audio and bookmarks
  hgSafeRun("setupQuranAudioControls");
  hgSafeRun("setupBookmarkPage");

  // Hadith and Duas
  hgSafeRun("setupHadithAndDuas");

  // Learning Academies
  hgSafeRun("setupAcademies");

  // Student Dashboard
  hgSafeRun("setupStudentSystem");

  // Examination System
  hgSafeRun("setupExaminationSystem");

  // Teacher Dashboard and Certificates
  hgSafeRun("setupTeacherAndCertificateSystem");

  // Theme
  hgSafeRun("loadTheme");

  console.log("HG QURAN initialization completed.");
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeHGQuran,
    { once: true }
  );
} else {
  initializeHGQuran();
}
/* =========================================
   HG QURAN — SECTION 8
   FINAL INITIALIZATION
   ========================================= */

function hgSafeSetup(functionName) {
  try {
    if (typeof window[functionName] === "function") {
      window[functionName]();
    }
  } catch (error) {
    console.error(
      "HG QURAN setup error:",
      functionName,
      error
    );
  }
}

function hgInitializeApp() {
  try {
    // Theme
    if (typeof loadTheme === "function") {
      loadTheme();
    }

    // Navigation
    hgSafeSetup("setupNavigation");

    // Qur'an
    hgSafeSetup("loadSurahs");
    hgSafeSetup("resumeLastReading");
    hgSafeSetup("setupQuranAudioControls");
    hgSafeSetup("setupBookmarkPage");

    // Hadith and Duas
    hgSafeSetup("setupHadithAndDuas");

    // Academies
    hgSafeSetup("setupAcademies");

    // Student system
    hgSafeSetup("setupStudentSystem");

    // Examination
    hgSafeSetup("setupExaminationSystem");

    // Teacher system
    hgSafeSetup("setupTeacherSystem");

    // Initial pages
    hgSafeSetup("renderHadithBooks");
    hgSafeSetup("renderDuas");
    hgSafeSetup("renderAcademy");
    hgSafeSetup("renderIslamicStudies");
    hgSafeSetup("renderIslamicBooks");
    hgSafeSetup("renderStudentDashboard");
    hgSafeSetup("renderMyProgress");
    hgSafeSetup("renderExamList");
    hgSafeSetup("renderTeacherDashboard");
    hgSafeSetup("renderCertificatePage");

    console.log("HG QURAN initialized.");
  } catch (error) {
    console.error("HG QURAN initialization failed:", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    hgInitializeApp,
    { once: true }
  );
} else {
  hgInitializeApp();
}
