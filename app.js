
"use strict";

/* =========================================
   HG QURAN — MAIN APPLICATION
   ========================================= */

const API = "https://api.alquran.cloud/v1";
const HADITH_API = "https://hadithub.com/api/v1";

const $ = (id) => document.getElementById(id);

const STORAGE = {
  bookmarks: "hgquran_bookmarks_v2",
  continue: "hgquran_continue_v2",
  theme: "hgquran_theme_v2",
  hadithBookmarks: "hgquran_hadith_bookmarks_v1",
  duaBookmarks: "hgquran_dua_bookmarks_v1"
};

let allSurahs = [];
let currentSurah = null;
let currentAyahs = [];
let currentAyahIndex = 0;
let currentReciter = "ar.alafasy";
let audioQueue = [];
let audioIndex = 0;
let audioGeneration = 0;
let currentHadithBook = null;
let hadithPage = 1;
let hadithLoading = false;
let currentHadiths = [];
let selectedDuaCategory = "all";

const reciters = [
  { id: "ar.alafasy", name: "Mishary Rashid Alafasy" },
  { id: "ar.abdurrahmaansudais", name: "Abdurrahman As-Sudais" },
  { id: "ar.husary", name: "Mahmoud Khalil Al-Husary" },
  { id: "ar.minshawi", name: "Mohamed Siddiq Al-Minshawi" }
];

const hadithBooks = [
  { id: "bukhari", name: "Sahih al-Bukhari", description: "Collection of Imam al-Bukhari" },
  { id: "muslim", name: "Sahih Muslim", description: "Collection of Imam Muslim" },
  { id: "abudawud", name: "Sunan Abi Dawud", description: "Collection of Imam Abu Dawud" },
  { id: "tirmidhi", name: "Jami' at-Tirmidhi", description: "Collection of Imam at-Tirmidhi" },
  { id: "nasai", name: "Sunan an-Nasa'i", description: "Collection of Imam an-Nasa'i" },
  { id: "ibnmajah", name: "Sunan Ibn Majah", description: "Collection of Imam Ibn Majah" },
  { id: "riyadussalihin", name: "Riyad as-Salihin", description: "Gardens of the Righteous" },
  { id: "bulugh", name: "Bulugh al-Maram", description: "Collection of legal hadiths" },
  { id: "nawawi40", name: "Al-Arba'in an-Nawawiyyah", description: "The Forty Hadith" },
  { id: "hisn", name: "Hisn al-Muslim", description: "Fortress of the Muslim" }
];

/* =========================================
   STORAGE HELPERS
   ========================================= */

function readStorage(key, fallback = []) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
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
    throw new Error("Ba a samu bayanai daga intanet ba. Ka duba haɗin internet.");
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
  "duasPage"
];

function showPage(pageId) {
  pageIds.forEach(id => {
    const page = $(id);
    if (page) page.hidden = id !== pageId;
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function goHome() {
  showPage("homePage");
}

function setupNavigation() {
  const actions = {
    openReader: () => {
      showPage("readerPage");
      loadSurahs();
    },
    continueReading: continueReading,
    openAudio: () => {
      showPage("audioPage");
      setupReciters();
      loadSurahs();
    },
    showBookmarks: showBookmarks,
    openLibrary: openLibrary,
    openDuas: openDuas
  };

  Object.entries(actions).forEach(([id, action]) => {
    const element = $(id);
    if (element) element.addEventListener("click", action);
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
   DARK MODE
   ========================================= */

function applyTheme() {
  const theme = localStorage.getItem(STORAGE.theme);
  document.body.classList.toggle("dark", theme === "dark");
}

function toggleTheme() {
  const dark = document.body.classList.toggle("dark");
  localStorage.setItem(STORAGE.theme, dark ? "dark" : "light");
}

applyTheme();

/* =========================================
   QURAN — SURAH LIST
   ========================================= */

async function loadSurahs() {
  const list = $("surahList");
  if (!list) return;

  if (allSurahs.length) {
    renderSurahs(allSurahs);
    return;
  }

  list.innerHTML = '<p class="empty-message">Ana ɗauko surori...</p>';

  try {
    const result = await getJSON(`${API}/surah`);
    allSurahs = result.data || [];
    renderSurahs(allSurahs);
  } catch (error) {
    list.innerHTML = `<p class="empty-message">${escapeHTML(error.message)}</p>`;
  }
}

function renderSurahs(surahs) {
  const list = $("surahList");
  if (!list) return;

  if (!surahs.length) {
    list.innerHTML = '<p class="empty-message">Ba a sami sura ba.</p>';
    return;
  }

  list.innerHTML = surahs.map(surah => `
    <button class="surah-item" data-surah="${surah.number}">
      <strong>${surah.number}. ${escapeHTML(surah.englishName)}</strong>
      <span style="float:right;direction:rtl;font-size:21px">
        ${escapeHTML(surah.name)}
      </span>
      <small style="display:block;margin-top:7px;color:var(--muted)">
        ${surah.numberOfAyahs} Ayahs · ${escapeHTML(surah.revelationType)}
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
   QURAN — READ SURAH
   ========================================= */

async function openSurah(number, targetAyah = 1) {
  const reader = $("reader");
  if (!reader) return;

  currentSurah = number;
  reader.innerHTML = '<p class="empty-message">Ana ɗauko ayoyin sura...</p>';

  showPage("readerPage");

  try {
    const result = await getJSON(
      `${API}/surah/${number}/editions/quran-uthmani,en.sahih`
    );

    const editions = result.data || [];
    const arabicData = editions.find(item => item.edition?.language === "ar") || editions[0];
    const englishData = editions.find(item => item.edition?.language === "en") || editions[1];

    if (!arabicData || !arabicData.ayahs) {
      throw new Error("Ba a sami ayoyin surar ba.");
    }

    const englishAyahs = englishData?.ayahs || [];

    currentAyahs = arabicData.ayahs.map((ayah, index) => ({
      number: ayah.number,
      numberInSurah: ayah.numberInSurah,
      arabic: ayah.text,
      translation: englishAyahs[index]?.text || "",
      audio: null
    }));

    const surahInfo = allSurahs.find(item => item.number === number);

    reader.innerHTML = `
      <h2 id="surahTitle">
        ${escapeHTML(surahInfo?.englishName || "Surah")}
        <br>
        <span style="direction:rtl">${escapeHTML(surahInfo?.name || "")}</span>
      </h2>
      <p style="text-align:center;color:var(--muted)">
        ${currentAyahs.length} Ayahs
      </p>
      <div id="ayahList"></div>
    `;

    const ayahList = $("ayahList");

    currentAyahs.forEach((ayah, index) => {
      const card = document.createElement("article");
      card.className = "ayah";
      card.id = `ayah-${ayah.numberInSurah}`;

      card.innerHTML = `
        <div class="hadith-number">
          Ayah ${ayah.numberInSurah}
        </div>
        <p class="arabic">${escapeHTML(ayah.arabic)}</p>
        <p class="translation">${escapeHTML(ayah.translation)}</p>
        <button data-play="${index}">▶ Play Ayah</button>
        <button data-bookmark="${index}">☆ Bookmark</button>
      `;

      ayahList.appendChild(card);
    });

    ayahList.querySelectorAll("[data-play]").forEach(button => {
      button.addEventListener("click", () => {
        playSingleAyah(Number(button.dataset.play));
      });
    });

    ayahList.querySelectorAll("[data-bookmark]").forEach(button => {
      button.addEventListener("click", () => {
        bookmarkAyah(Number(button.dataset.bookmark));
      });
    });

    const requested = Math.max(1, Math.min(targetAyah, currentAyahs.length));
    saveContinueReading(number, requested);

    setTimeout(() => {
      const target = $(`ayah-${requested}`);
      if (target && requested > 1) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 200);

  } catch (error) {
    reader.innerHTML = `<p class="empty-message">${escapeHTML(error.message)}</p>`;
  }
}

/* =========================================
   CONTINUE READING
   ========================================= */

function saveContinueReading(surah, ayah) {
  saveStorage(STORAGE.continue, { surah, ayah });
}

function continueReading() {
  const progress = readStorage(STORAGE.continue, null);

  if (!progress || !progress.surah) {
    showPage("readerPage");
    loadSurahs();
    return;
  }

  openSurah(progress.surah, progress.ayah || 1);
}

/* =========================================
   QURAN BOOKMARKS
   ========================================= */

function bookmarkAyah(index) {
  const ayah = currentAyahs[index];
  if (!ayah || !currentSurah) return;

  const bookmarks = readStorage(STORAGE.bookmarks);

  const exists = bookmarks.some(item =>
    item.surah === currentSurah &&
    item.ayah === ayah.numberInSurah
  );

  if (exists) {
    alert("An riga an adana wannan aya.");
    return;
  }

  bookmarks.push({
    surah: currentSurah,
    ayah: ayah.numberInSurah,
    arabic: ayah.arabic,
    translation: ayah.translation
  });

  saveStorage(STORAGE.bookmarks, bookmarks);
  alert("An adana ayar.");
}

function showBookmarks() {
  showPage("bookmarksPage");

  const list = $("bookmarkList");
  if (!list) return;

  const bookmarks = readStorage(STORAGE.bookmarks);

  if (!bookmarks.length) {
    list.innerHTML = '<p class="empty-message">Ba ka adana wata aya ba.</p>';
    return;
  }

  list.innerHTML = bookmarks.map((item, index) => {
    const surah = allSurahs.find(s => s.number === item.surah);

    return `
      <article class="ayah">
        <strong>${escapeHTML(surah?.englishName || `Surah ${item.surah}`)}
          — Ayah ${item.ayah}</strong>
        <p class="arabic">${escapeHTML(item.arabic)}</p>
        <p class="translation">${escapeHTML(item.translation)}</p>
        <button data-open-bookmark="${index}">Open Ayah</button>
        <button data-delete-bookmark="${index}">Remove</button>
      </article>
    `;
  }).join("");

  list.querySelectorAll("[data-open-bookmark]").forEach(button => {
    button.addEventListener("click", () => {
      const item = bookmarks[Number(button.dataset.openBookmark)];
      openSurah(item.surah, item.ayah);
    });
  });

  list.querySelectorAll("[data-delete-bookmark]").forEach(button => {
    button.addEventListener("click", () => {
      const index = Number(button.dataset.deleteBookmark);
      bookmarks.splice(index, 1);
      saveStorage(STORAGE.bookmarks, bookmarks);
      showBookmarks();
    });
  });
}

/* =========================================
   QURAN AUDIO
   ========================================= */

function setupReciters() {
  const select = $("reciterSelect");
  if (!select || select.dataset.ready) return;

  select.innerHTML = reciters.map(reciter => `
    <option value="${reciter.id}">${escapeHTML(reciter.name)}</option>
  `).join("");

  select.value = currentReciter;
  select.dataset.ready = "true";

  select.addEventListener("change", () => {
    currentReciter = select.value;
  });

  const surahSelect = $("audioSurahSelect");
  if (surahSelect && allSurahs.length) {
    fillAudioSurahs();
  }
}

function fillAudioSurahs() {
  const select = $("audioSurahSelect");
  if (!select) return;

  select.innerHTML = allSurahs.map(surah => `
    <option value="${surah.number}">
      ${surah.number}. ${escapeHTML(surah.englishName)}
    </option>
  `).join("");
}

async function prepareAudioQueue(surahNumber) {
  const status = $("audioStatus");
  const player = $("audioPlayer");

  if (!player) return;

  const generation = ++audioGeneration;
  player.pause();

  if (status) status.textContent = "Ana shirya jerin karatu...";

  try {
    const result = await getJSON(
      `${API}/surah/${surahNumber}/${currentReciter}`
    );

    if (generation !== audioGeneration) return;

    const ayahs = result.data?.ayahs || [];

    audioQueue = ayahs.map(ayah => ({
      url: ayah.audio,
      number: ayah.numberInSurah
    })).filter(item => item.url);

    audioIndex = 0;

    if (!audioQueue.length) {
      throw new Error("Ba a sami sautin surar ba.");
    }

    if (status) {
      status.textContent = `An shirya ayoyi ${audioQueue.length}.`;
    }

    playQueueIndex(0, generation);

  } catch (error) {
    if (status) status.textContent = error.message;
  }
}

function playQueueIndex(index, generation = audioGeneration) {
  const player = $("audioPlayer");
  const status = $("audioStatus");

  if (!player || generation !== audioGeneration) return;

  if (index >= audioQueue.length) {
    if (status) status.textContent = "An kammala karatun wannan sura.";
    return;
  }

  audioIndex = index;
  const item = audioQueue[index];

  player.src = item.url;
  player.play().then(() => {
    if (status) {
      status.textContent =
        `Ana karanta aya ${item.number} daga cikin ayoyi ${audioQueue.length}.`;
    }
  }).catch(() => {
    if (status) {
      status.textContent = "Danna Play domin fara sauti.";
    }
  });
}

function playSingleAyah(index) {
  const player = $("audioPlayer");
  if (!player || !currentSurah) return;

  const ayah = currentAyahs[index];
  if (!ayah) return;

  audioGeneration++;
  audioQueue = [];
  audioIndex = 0;

  player.src =
    `https://cdn.islamic.network/quran/audio/128/${currentReciter}/${ayah.number}.mp3`;

  player.play().catch(() => {
    const status = $("audioStatus");
    if (status) status.textContent = "Danna Play domin fara sauti.";
  });
}

function setupAudioControls() {
  const playButton = $("playAudio");
  const pauseButton = $("pauseAudio");
  const stopButton = $("stopAudio");
  const nextButton = $("nextAudio");
  const previousButton = $("previousAudio");
  const player = $("audioPlayer");
  const surahSelect = $("audioSurahSelect");

  if (playButton) {
    playButton.addEventListener("click", () => {
      if (audioQueue.length && player?.src) {
        player.play().catch(() => {});
      } else if (surahSelect?.value) {
        prepareAudioQueue(Number(surahSelect.value));
      }
    });
  }

  if (pauseButton) {
    pauseButton.addEventListener("click", () => player?.pause());
  }

  if (stopButton) {
    stopButton.addEventListener("click", () => {
      audioGeneration++;
      player?.pause();
      if (player) player.currentTime = 0;
    });
  }

  if (nextButton) {
    nextButton.addEventListener("click", () => {
      if (audioQueue.length) {
        playQueueIndex(audioIndex + 1);
      }
    });
  }

  if (previousButton) {
    previousButton.addEventListener("click", () => {
      if (audioQueue.length) {
        playQueueIndex(Math.max(0, audioIndex - 1));
      }
    });
  }

  if (player) {
    player.addEventListener("ended", () => {
      if (audioQueue.length) {
        playQueueIndex(audioIndex + 1);
      }
    });
  }

  if (surahSelect) {
    surahSelect.addEventListener("change", () => {
      audioGeneration++;
      audioQueue = [];
      player?.pause();
    });
  }
}

/* =========================================
   AUDIO DOWNLOAD
   ========================================= */

async function downloadCurrentSurah() {
  const status = $("downloadStatus");
  const select = $("audioSurahSelect");
  const number = Number(select?.value);

  if (!number) {
    if (status) status.textContent = "Da farko zaɓi sura.";
    return;
  }

  if (!("indexedDB" in window)) {
    if (status) status.textContent = "Wannan na'ura ba ta goyon bayan ajiyar audio.";
    return;
  }

  if (status) status.textContent = "Ana shirya sautin sura...";

  try {
    const result = await getJSON(`${API}/surah/${number}/${currentReciter}`);
    const ayahs = result.data?.ayahs || [];

    if (!ayahs.length) throw new Error("Ba a sami sautin ba.");

    const db = await openAudioDatabase();

    for (let i = 0; i < ayahs.length; i++) {
      const response = await fetch(ayahs[i].audio);
      if (!response.ok) continue;

      const blob = await response.blob();

      await idbSet(db, `surah-${number}-${currentReciter}-${i + 1}`, {
        blob,
        surah: number,
        ayah: i + 1,
        reciter: currentReciter
      });

      if (status) {
        status.textContent =
          `Ana adanawa: ${i + 1} / ${ayahs.length}`;
      }
    }

    if (status) status.textContent = "An kammala ajiyar sautin surar.";

  } catch (error) {
    if (status) status.textContent = error.message;
  }
}

function openAudioDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("HGQuranAudio", 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("audio")) {
        db.createObjectStore("audio");
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbSet(db, key, value) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("audio", "readwrite");
    transaction.objectStore("audio").put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

/* =========================================
   ISLAMIC LIBRARY — BOOK LIST
   ========================================= */

function openLibrary() {
  showPage("libraryPage");

  const booksContainer = $("hadithBooks");
  if (!booksContainer) return;

  $("hadithReader")?.setAttribute("hidden", "");
  booksContainer.hidden = false;

  booksContainer.innerHTML = hadithBooks.map(book => `
    <button class="hadith-book" data-hadith-book="${book.id}">
      <strong>${escapeHTML(book.name)}</strong>
      <small>${escapeHTML(book.description)}</small>
    </button>
  `).join("");

  booksContainer.querySelectorAll("[data-hadith-book]").forEach(button => {
    button.addEventListener("click", () => {
      openHadithBook(button.dataset.hadithBook);
    });
  });
}

/* =========================================
   ISLAMIC LIBRARY — HADITH FETCH
   ========================================= */

async function openHadithBook(bookId) {
  currentHadithBook = hadithBooks.find(book => book.id === bookId);
  if (!currentHadithBook) return;

  hadithPage = 1;
  currentHadiths = [];

  const booksContainer = $("hadithBooks");
  const reader = $("hadithReader");

  if (booksContainer) booksContainer.hidden = true;
  if (reader) reader.hidden = false;

  if ($("hadithBookTitle")) {
    $("hadithBookTitle").textContent = currentHadithBook.name;
  }

  if ($("hadithBookInfo")) {
    $("hadithBookInfo").textContent =
      "Ana neman hadisai daga tushen bayanai...";
  }

  if ($("hadithList")) $("hadithList").innerHTML = "";

  const back = $("backToHadithBooks");
  if (back) {
    back.onclick = openLibrary;
  }

  await loadMoreHadith();
}

async function loadMoreHadith() {
  if (!currentHadithBook || hadithLoading) return;

  hadithLoading = true;

  const status = $("hadithStatus");
  const list = $("hadithList");
  const moreButton = $("loadMoreHadith");

  if (status) status.textContent = "Ana ɗauko hadisai...";
  if (moreButton) moreButton.disabled = true;

  try {
    const url = new URL(`${HADITH_API}/hadiths`);
    url.searchParams.set("book", currentHadithBook.id);
    url.searchParams.set("lang", "en");
    url.searchParams.set("include", "translations");
    url.searchParams.set("page", String(hadithPage));
    url.searchParams.set("limit", "20");

    const result = await getJSON(url.toString());

    const items = Array.isArray(result.data)
      ? result.data
      : Array.isArray(result.hadiths)
        ? result.hadiths
        : Array.isArray(result.results)
          ? result.results
          : [];

    if (!items.length && hadithPage === 1) {
      throw new Error(
        "Ba a sami wannan littafi a wannan tushen bayanai ba. Za mu iya ƙara shi idan an samu ingantaccen tushensa."
      );
    }

    currentHadiths.push(...items);
    renderHadiths(items, list);

    if ($("hadithBookInfo")) {
      $("hadithBookInfo").textContent =
        `Ana nuna bayanan da aka samu daga ${currentHadithBook.name}.`;
    }

    const meta = result.meta || result.pagination || {};
    const hasMore =
      meta.has_more ??
      meta.hasMore ??
      (meta.current_page && meta.last_page
        ? meta.current_page < meta.last_page
        : items.length >= 20);

    hadithPage++;

    if (moreButton) moreButton.hidden = !hasMore;
    if (status) {
      status.textContent = items.length
        ? "An ɗora ƙarin hadisai."
        : "Babu ƙarin hadisai a wannan shafin.";
    }

  } catch (error) {
    if (status) status.textContent = error.message;
  } finally {
    hadithLoading = false;
    if (moreButton) moreButton.disabled = false;
  }
}

function extractHadithText(item, language) {
  const translations = item.translations || item.translation || [];

  if (Array.isArray(translations)) {
    const match = translations.find(entry =>
      (entry.language || entry.lang || "").startsWith(language)
    );
    if (match) return match.text || match.body || match.content || "";
  }

  if (typeof translations === "string" && language === "en") {
    return translations;
  }

  if (language === "ar") {
    return item.arabic || item.text_ar || item.textArabic || "";
  }

  return item.text || item.english || item.text_en ||
    item.translation_text || "";
}

function renderHadiths(items, list) {
  if (!list) return;

  items.forEach((item, index) => {
    const arabic = extractHadithText(item, "ar");
    const english = extractHadithText(item, "en");
    const number = item.number || item.hadith_number ||
      item.id || (currentHadiths.length - items.length + index + 1);

    const source = item.source?.name ||
      item.source ||
      currentHadithBook?.name ||
      "Hadith collection";

    const grade = item.grade?.name ||
      item.grade ||
      item.grading ||
      "Not specified";

    const card = document.createElement("article");
    card.className = "hadith-card";

    card.innerHTML = `
      <div class="hadith-number">
        Hadith ${escapeHTML(number)}
      </div>
      ${arabic ? `<p class="hadith-arabic">${escapeHTML(arabic)}</p>` : ""}
      <p class="hadith-translation">
        ${escapeHTML(english || "English translation is not available from this source.")}
      </p>
      <div class="hadith-source">
        Source: ${escapeHTML(source)}<br>
        Grade: ${escapeHTML(grade)}
      </div>
      <div class="hadith-actions">
        <button data-save-hadith="${escapeHTML(item.id || number)}">☆ Bookmark</button>
      </div>
    `;

    const saveButton = card.querySelector("[data-save-hadith]");
    saveButton.addEventListener("click", () => {
      bookmarkHadith({
        id: String(item.id || number),
        book: currentHadithBook.id,
        bookName: currentHadithBook.name,
        arabic,
        english,
        grade,
        source
      });
    });

    list.appendChild(card);
  });
}

function bookmarkHadith(hadith) {
  const saved = readStorage(STORAGE.hadithBookmarks);

  const exists = saved.some(item =>
    item.id === hadith.id && item.book === hadith.book
  );

  if (exists) {
    alert("An riga an adana wannan hadisi.");
    return;
  }

  saved.push(hadith);
  saveStorage(STORAGE.hadithBookmarks, saved);
  alert("An adana hadisin.");
}

/* =========================================
   HADITH SEARCH
   ========================================= */

function setupHadithSearch() {
  const input = $("hadithSearch");
  if (!input) return;

  input.addEventListener("input", () => {
    const query = input.value.trim().toLowerCase();
    const list = $("hadithList");
    if (!list) return;

    if (!query) {
      list.innerHTML = "";
      currentHadiths = [];
      return;
    }

    const matches = currentHadiths.filter(item => {
      const text = JSON.stringify(item).toLowerCase();
      return text.includes(query);
    });

    list.innerHTML = "";

    if (!matches.length) {
      list.innerHTML = '<p class="empty-message">Ba a sami sakamako ba.</p>';
    } else {
      renderHadiths(matches, list);
    }
  });
}

/* =========================================
   DUAS & AZKAR
   ========================================= */

const duas = [
  {
    category: "morning",
    title: "Morning remembrance",
    arabic: "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ",
    english: "We have entered the morning and the dominion belongs to Allah.",
    reference: "Sahih Muslim 2723"
  },
  {
    category: "evening",
    title: "Evening remembrance",
    arabic: "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ",
    english: "We have entered the evening and the dominion belongs to Allah.",
    reference: "Sahih Muslim 2723"
  },
  {
    category: "sleep",
    title: "Before sleeping",
    arabic: "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا",
    english: "In Your name, O Allah, I die and I live.",
    reference: "Sahih al-Bukhari 6324"
  },
  {
    category: "wakeup",
    title: "When waking up",
    arabic: "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ",
    english: "All praise is for Allah who gave us life after causing us to die, and to Him is the resurrection.",
    reference: "Sahih al-Bukhari 6312"
  },
  {
    category: "prayer",
    title: "A supplication for goodness",
    arabic: "رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ",
    english: "Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.",
    reference: "Qur'an 2:201"
  },
  {
    category: "forgiveness",
    title: "Seeking forgiveness",
    arabic: "رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ",
    english: "My Lord, forgive me and accept my repentance. You are the Accepter of repentance, the Most Merciful.",
    reference: "Sunan Abi Dawud 1516"
  },
  {
    category: "protection",
    title: "Seeking protection",
    arabic: "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
    english: "I seek refuge in the perfect words of Allah from the evil of what He has created.",
    reference: "Sahih Muslim 2708"
  },
  {
    category: "travel",
    title: "When travelling",
    arabic: "سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ",
    english: "Glory be to Him who has subjected this to us, and we could not have done so ourselves. And surely to our Lord we will return.",
    reference: "Qur'an 43:13–14"
  },
  {
    category: "home",
    title: "Entering the home",
    arabic: "بِسْمِ اللَّهِ وَلَجْنَا وَبِسْمِ اللَّهِ خَرَجْنَا وَعَلَى اللَّهِ رَبِّنَا تَوَكَّلْنَا",
    english: "In the name of Allah we enter, in the name of Allah we leave, and upon Allah our Lord we rely.",
    reference: "Sunan Abi Dawud 5096"
  },
  {
    category: "food",
    title: "Before eating",
    arabic: "بِسْمِ اللَّهِ",
    english: "In the name of Allah.",
    reference: "Sahih al-Bukhari 5376; Sahih Muslim 2022"
  },
  {
    category: "food",
    title: "After eating",
    arabic: "الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنِي هَذَا وَرَزَقَنِيهِ مِنْ غَيْرِ حَوْلٍ مِنِّي وَلَا قُوَّةٍ",
    english: "All praise is for Allah who fed me this and provided it for me without any power or strength from me.",
    reference: "Sunan Abi Dawud 4023; Jami' at-Tirmidhi 3458"
  },
  {
    category: "general",
    title: "Asking for beneficial knowledge",
    arabic: "رَبِّ زِدْنِي عِلْمًا",
    english: "My Lord, increase me in knowledge.",
    reference: "Qur'an 20:114"
  },
  {
    category: "general",
    title: "Reliance upon Allah",
    arabic: "حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ",
    english: "Allah is sufficient for us, and He is the best Disposer of affairs.",
    reference: "Qur'an 3:173"
  }
];

function openDuas() {
  showPage("duasPage");
  selectedDuaCategory = "all";
  renderDuas();
  setupDuaCategories();
}

function setupDuaCategories() {
  const container = $("duaCategories");
  if (!container || container.dataset.ready) return;

  container.classList.add("dua-category-grid");

  container.querySelectorAll("[data-category]").forEach(button => {
    button.addEventListener("click", () => {
      selectedDuaCategory = button.dataset.category;
      renderDuas();
    });
  });

  container.dataset.ready = "true";
}

function renderDuas() {
  const list = $("duaList");
  if (!list) return;

  const search = $("duaSearch")?.value.trim().toLowerCase() || "";

  const filtered = duas.filter(dua => {
    const categoryMatches =
      selectedDuaCategory === "all" ||
      dua.category === selectedDuaCategory;

    const searchMatches =
      !search ||
      `${dua.title} ${dua.arabic} ${dua.english} ${dua.reference}`
        .toLowerCase().includes(search);

    return categoryMatches && searchMatches;
  });

  if (!filtered.length) {
    list.innerHTML = '<p class="empty-message">Ba a sami addu'a ba.</p>';
    return;
  }

  list.innerHTML = filtered.map((dua, index) => `
    <article class="dua-card">
      <div class="dua-title">${escapeHTML(dua.title)}</div>
      <p class="dua-arabic">${escapeHTML(dua.arabic)}</p>
      <p class="dua-translation">${escapeHTML(dua.english)}</p>
      <div class="dua-reference">Reference: ${escapeHTML(dua.reference)}</div>
      <div class="dua-actions">
        <button data-save-dua="${index}">☆ Bookmark</button>
      </div>
    </article>
  `).join("");

  list.querySelectorAll("[data-save-dua]").forEach(button => {
    button.addEventListener("click", () => {
      const dua = filtered[Number(button.dataset.saveDua)];
      bookmarkDua(dua);
    });
  });
}

function bookmarkDua(dua) {
  const saved = readStorage(STORAGE.duaBookmarks);

  if (saved.some(item => item.title === dua.title)) {
    alert("An riga an adana wannan addu'a.");
    return;
  }

  saved.push(dua);
  saveStorage(STORAGE.duaBookmarks, saved);
  alert("An adana addu'ar.");
}

/* =========================================
   SEARCH LISTENERS
   ========================================= */

function setupSearches() {
  const duaSearch = $("duaSearch");
  if (duaSearch) {
    duaSearch.addEventListener("input", renderDuas);
  }

  const hadithSearch = $("hadithSearch");
  if (hadithSearch) {
    hadithSearch.addEventListener("input", () => {
      const query = hadithSearch.value.trim().toLowerCase();
      if (!query) return;

      const list = $("hadithList");
      if (!list) return;

      const matches = currentHadiths.filter(item =>
        JSON.stringify(item).toLowerCase().includes(query)
      );

      list.innerHTML = "";
      renderHadiths(matches, list);

      if (!matches.length) {
        list.innerHTML = '<p class="empty-message">Ba a sami sakamako ba.</p>';
      }
    });
  }
}

/* =========================================
   INITIALIZE APP
   ========================================= */

function initializeApp() {
  setupNavigation();
  setupAudioControls();
  setupSearches();

  const moreButton = $("loadMoreHadith");
  if (moreButton) {
    moreButton.addEventListener("click", loadMoreHadith);
  }

  const downloadButton = $("downloadAudio");
  if (downloadButton) {
    downloadButton.addEventListener("click", downloadCurrentSurah);
  }

  loadSurahs().then(() => {
    if ($("audioSurahSelect")) fillAudioSurahs();
  });

  setupReciters();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initializeApp);
} else {
  initializeApp();
}
