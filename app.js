
/* ==========================================
   HG QURAN - COMPLETE APP.JS
   Continuous Quran Audio Playback
========================================== */

const API = "https://api.alquran.cloud/v1";
const $ = id => document.getElementById(id);

let allSurahs = [];
let currentSurah = null;

let audioQueue = [];
let audioIndex = 0;
let audioGeneration = 0;
let audioSurahNumber = 1;
let isContinuousPlaying = false;

const DB_NAME = "HGQuranDB";
const DB_VERSION = 2;

/* ==========================================
   DATABASE
========================================== */

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("surahs")) {
        db.createObjectStore("surahs", { keyPath: "number" });
      }

      if (!db.objectStoreNames.contains("audio")) {
        db.createObjectStore("audio", { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function dbAction(store, mode, action) {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let request;

    try {
      request = action(tx.objectStore(store));
    } catch (error) {
      db.close();
      reject(error);
      return;
    }

    tx.oncomplete = () => {
      db.close();
      resolve(request?.result);
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

const saveSurah = data =>
  dbAction("surahs", "readwrite", s => s.put(data));

const getSurah = number =>
  dbAction("surahs", "readonly", s => s.get(number));

const getAllSurahs = () =>
  dbAction("surahs", "readonly", s => s.getAll());

const saveAudio = (id, blob) =>
  dbAction("audio", "readwrite", s => s.put({ id, blob }));

const getAudio = id =>
  dbAction("audio", "readonly", s => s.get(id));

const getAllAudio = () =>
  dbAction("audio", "readonly", s => s.getAll());

/* ==========================================
   API
========================================== */

async function apiGet(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Network request failed.");
  }

  const json = await response.json();

  if (json.code !== 200) {
    throw new Error("Unable to load Quran data.");
  }

  return json.data;
}

/* ==========================================
   BISMILLAH DISPLAY
========================================== */

function normalizeArabic(text) {
  return String(text || "")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/\s+/g, "")
    .trim();
}

function firstAyahHasBismillah(ayahs) {
  const firstText = normalizeArabic(ayahs?.[0]?.text);

  const bismillah = normalizeArabic(
    "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"
  );

  return firstText.startsWith(bismillah);
}

function shouldShowSeparateBismillah(number, ayahs) {
  if (number === 1 || number === 9) {
    return false;
  }

  return !firstAyahHasBismillah(ayahs);
}

/* ==========================================
   PAGE NAVIGATION
========================================== */

function showPage(page) {
  ["homePage", "readerPage", "audioPage", "bookmarksPage"]
    .forEach(id => {
      if ($(id)) {
        $(id).hidden = id !== page;
      }
    });
}

function goHome() {
  showPage("homePage");
}

document.querySelectorAll(".backHome").forEach(button => {
  button.addEventListener("click", goHome);
});

$("openReader")?.addEventListener("click", () => {
  showPage("readerPage");
  loadSurahs();
});

$("continueReading")?.addEventListener("click", continueReading);

$("openAudio")?.addEventListener("click", () => {
  showPage("audioPage");
  loadAudioSurahs();
});

$("showBookmarks")?.addEventListener("click", () => {
  showPage("bookmarksPage");
  renderBookmarks();
});

$("back")?.addEventListener("click", () => {
  $("reader").hidden = true;
  $("surahList").hidden = false;
});

/* ==========================================
   SURAH LIST
========================================== */

async function loadSurahs() {
  const list = $("surahList");

  if (!list) return;

  list.textContent = "Loading Surahs...";

  try {
    allSurahs = await apiGet(`${API}/surah`);
    renderSurahList(allSurahs);
  } catch {
    allSurahs = await getAllSurahs().catch(() => []);

    if (allSurahs.length) {
      renderSurahList(allSurahs);
    } else {
      list.textContent =
        "Internet connection is required for the first download.";
    }
  }
}

function renderSurahList(surahs) {
  const list = $("surahList");

  if (!list) return;

  list.innerHTML = "";

  surahs.forEach(surah => {
    const button = document.createElement("button");

    button.className = "surah-item";
    button.textContent =
      `${surah.number}. ${surah.englishName} (${surah.name})`;

    button.addEventListener("click", () => {
      openSurah(surah.number);
    });

    list.appendChild(button);
  });
}

$("search")?.addEventListener("input", event => {
  const query = event.target.value.trim().toLowerCase();

  renderSurahList(
    allSurahs.filter(s =>
      String(s.number).includes(query) ||
      s.name.toLowerCase().includes(query) ||
      s.englishName.toLowerCase().includes(query)
    )
  );
});

/* ==========================================
   QURAN READER
========================================== */

async function openSurah(number) {
  $("surahList").hidden = true;
  $("reader").hidden = false;
  $("surahTitle").textContent = "Loading...";

  let data;

  try {
    const editions = await apiGet(
      `${API}/surah/${number}/editions/quran-uthmani,en.sahih`
    );

    data = {
      number,
      arabic: editions[0],
      english: editions[1]
    };

    await saveSurah(data);
  } catch {
    data = await getSurah(number);

    if (!data) {
      $("surahTitle").textContent =
        "Unable to load Surah. Connect to the internet first.";
      return;
    }
  }

  currentSurah = number;

  const arabicAyahs = data.arabic.ayahs;
  const englishAyahs = data.english.ayahs;

  $("surahTitle").textContent =
    `${data.arabic.englishName} - ${data.arabic.name}`;

  const container = $("ayahList");
  container.innerHTML = "";

  if (shouldShowSeparateBismillah(number, arabicAyahs)) {
    const bismillah = document.createElement("p");

    bismillah.className = "bismillah";
    bismillah.dir = "rtl";
    bismillah.textContent =
      "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ";

    container.appendChild(bismillah);
  }

  arabicAyahs.forEach((ayah, index) => {
    const block = document.createElement("article");
    block.className = "ayah";

    const arabic = document.createElement("p");
    arabic.className = "arabic";
    arabic.dir = "rtl";
    arabic.textContent =
      `${ayah.text} ۝ ${ayah.numberInSurah}`;

    const translation = document.createElement("p");
    translation.className = "translation";
    translation.textContent =
      englishAyahs[index]?.text || "";

    const bookmark = document.createElement("button");
    bookmark.textContent = "🔖 Bookmark";

    bookmark.addEventListener("click", () => {
      addBookmark(number, ayah.numberInSurah);
      bookmark.textContent = "✓ Saved";
    });

    block.append(arabic, translation, bookmark);
    container.appendChild(block);
  });

  localStorage.setItem("hgLastReading", String(number));
}

async function continueReading() {
  const number = Number(localStorage.getItem("hgLastReading"));

  showPage("readerPage");
  await loadSurahs();

  if (number) {
    await openSurah(number);
  }
}

/* ==========================================
   BOOKMARKS
========================================== */

function getBookmarks() {
  try {
    return JSON.parse(
      localStorage.getItem("hgBookmarks") || "[]"
    );
  } catch {
    return [];
  }
}

function addBookmark(surah, ayah) {
  const bookmarks = getBookmarks();

  if (!bookmarks.some(x =>
    x.surah === surah && x.ayah === ayah
  )) {
    bookmarks.push({ surah, ayah });

    localStorage.setItem(
      "hgBookmarks",
      JSON.stringify(bookmarks)
    );
  }
}

function renderBookmarks() {
  const container = $("bookmarkList");

  if (!container) return;

  container.innerHTML = "";

  const bookmarks = getBookmarks();

  if (!bookmarks.length) {
    container.textContent =
      "You have not saved any bookmarks yet.";
    return;
  }

  bookmarks.forEach(item => {
    const row = document.createElement("div");
    const button = document.createElement("button");

    const name = allSurahs.find(
      s => s.number === item.surah
    );

    button.textContent =
      `${name?.englishName || "Surah " + item.surah} - Ayah ${item.ayah}`;

    button.addEventListener("click", async () => {
      showPage("readerPage");
      await loadSurahs();
      await openSurah(item.surah);
    });

    const remove = document.createElement("button");
    remove.textContent = "Remove";

    remove.addEventListener("click", () => {
      const updated = getBookmarks().filter(b =>
        !(b.surah === item.surah && b.ayah === item.ayah)
      );

      localStorage.setItem(
        "hgBookmarks",
        JSON.stringify(updated)
      );

      renderBookmarks();
    });

    row.append(button, remove);
    container.appendChild(row);
  });
}

/* ==========================================
   AUDIO - RECITERS
========================================== */

const RECITERS = {
  "ar.alafasy": "Mishary Rashid Alafasy",
  "ar.abdurrahmaansudais": "Abdurrahman As-Sudais",
  "ar.husary": "Mahmoud Khalil Al-Husary",
  "ar.minshawi": "Mohamed Siddiq Al-Minshawi"
};

function setAudioStatus(message) {
  if ($("audioStatus")) {
    $("audioStatus").textContent = message;
  }
}

async function loadAudioSurahs() {
  const select = $("audioSurah");

  if (!select) return;

  try {
    if (!allSurahs.length) {
      allSurahs = await apiGet(`${API}/surah`);
    }

    select.innerHTML = "";

    allSurahs.forEach(surah => {
      const option = document.createElement("option");

      option.value = surah.number;
      option.textContent =
        `${surah.number}. ${surah.englishName}`;

      select.appendChild(option);
    });
  } catch {
    select.innerHTML =
      '<option value="">Connect to internet first</option>';

    setAudioStatus("Unable to load Surah list.");
  }
}

/* ==========================================
   AUDIO STOP
========================================== */

function stopAudio(invalidate = true) {
  if (invalidate) {
    audioGeneration++;
  }

  isContinuousPlaying = false;

  const player = $("audioPlayer");

  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();

    if (player.dataset.objectUrl) {
      URL.revokeObjectURL(player.dataset.objectUrl);
      delete player.dataset.objectUrl;
    }
  }

  audioQueue = [];
  audioIndex = 0;
}

/* ==========================================
   PREPARE AUDIO
========================================== */

async function prepareAudio(surahOverride) {
  const surah = Number(
    surahOverride || $("audioSurah")?.value
  );

  const reciter = $("audioReciter")?.value;

  if (!surah || !reciter) {
    setAudioStatus("Select a Surah and reciter.");
    return false;
  }

  const generation = ++audioGeneration;

  stopAudio(false);

  audioSurahNumber = surah;

  setAudioStatus("Preparing audio...");

  try {
    const data = await apiGet(
      `${API}/surah/${surah}/${reciter}`
    );

    if (generation !== audioGeneration) return false;

    const cached = await getAllAudio();

    if (generation !== audioGeneration) return false;

    const prefix = `${reciter}-${surah}-`;

    const saved = cached.filter(item =>
      item.id.startsWith(prefix)
    );

    if (saved.length === data.ayahs.length) {
      saved.sort((a, b) =>
        Number(a.id.slice(prefix.length)) -
        Number(b.id.slice(prefix.length))
      );

      audioQueue = saved.map(item => ({
        id: item.id,
        blob: item.blob
      }));

      setAudioStatus("Downloaded audio ready.");
    } else {
      audioQueue = data.ayahs.map(ayah => ({
        id: `${reciter}-${surah}-${ayah.numberInSurah}`,
        url: ayah.audio
      }));

      setAudioStatus("Audio ready.");
    }

    audioIndex = 0;
    return true;

  } catch {
    setAudioStatus(
      "Unable to load audio. Check your internet connection."
    );

    return false;
  }
}

/* ==========================================
   PLAY CURRENT AYAH
========================================== */

async function playCurrentAudio() {
  const item = audioQueue[audioIndex];

  if (!item) return;

  const player = $("audioPlayer");

  try {
    if (player.dataset.objectUrl) {
      URL.revokeObjectURL(player.dataset.objectUrl);
      delete player.dataset.objectUrl;
    }

    let url = item.url;

    if (item.blob) {
      url = URL.createObjectURL(item.blob);
      player.dataset.objectUrl = url;
    }

    player.src = url;
    player.load();

    await player.play();

    const surahName =
      $("audioSurah")?.selectedOptions[0]?.textContent ||
      `Surah ${audioSurahNumber}`;

    if ($("audioTitle")) {
      $("audioTitle").textContent =
        `${surahName} - Ayah ${audioIndex + 1}`;
    }

    setAudioStatus("Now playing continuously.");

  } catch {
    setAudioStatus(
      "Playback could not start. Press Play to try again."
    );
  }
}

/* ==========================================
   AUTOMATIC NEXT AYAH / SURAH
========================================== */

async function playNextAutomatically() {
  if (!isContinuousPlaying) return;

  if (audioIndex < audioQueue.length - 1) {
    audioIndex++;
    await playCurrentAudio();
    return;
  }

  if (audioSurahNumber >= 114) {
    isContinuousPlaying = false;

    setAudioStatus(
      "Alhamdulillah! Complete Quran playback finished."
    );

    if ($("audioTitle")) {
      $("audioTitle").textContent = "Quran Completed";
    }

    return;
  }

  const nextSurah = audioSurahNumber + 1;

  $("audioSurah").value = String(nextSurah);

  setAudioStatus("Moving to the next Surah...");

  const ready = await prepareAudio(nextSurah);

  if (ready && isContinuousPlaying) {
    await playCurrentAudio();
  }
}

/* ==========================================
   PLAY BUTTON
========================================== */

$("playAudio")?.addEventListener("click", async () => {
  const selectedSurah = Number($("audioSurah")?.value);

  if (
    !audioQueue.length ||
    selectedSurah !== audioSurahNumber
  ) {
    const ready = await prepareAudio(selectedSurah);

    if (!ready) return;
  }

  isContinuousPlaying = true;
  await playCurrentAudio();
});

/* ==========================================
   PREVIOUS AYAH
========================================== */

$("previousAudio")?.addEventListener("click", async () => {
  if (!audioQueue.length) {
    const ready = await prepareAudio();

    if (!ready) return;
  }

  if (audioIndex > 0) {
    audioIndex--;
    isContinuousPlaying = true;
    await playCurrentAudio();
  }
});

/* ==========================================
   NEXT AYAH
========================================== */

$("nextAudio")?.addEventListener("click", async () => {
  if (!audioQueue.length) {
    const ready = await prepareAudio();

    if (!ready) return;
  }

  isContinuousPlaying = true;
  await playNextAutomatically();
});

/* ==========================================
   AUTOMATIC PLAY WHEN AUDIO ENDS
========================================== */

$("audioPlayer")?.addEventListener("ended", async () => {
  await playNextAutomatically();
});

/* ==========================================
   AUDIO ERROR
========================================== */

$("audioPlayer")?.addEventListener("error", () => {
  if (isContinuousPlaying) {
    setAudioStatus(
      "Audio connection interrupted. Check internet and press Play."
    );
  }
});

/* ==========================================
   CHANGE SURAH
========================================== */

$("audioSurah")?.addEventListener("change", () => {
  stopAudio();

  audioSurahNumber = Number($("audioSurah").value);

  if ($("audioTitle")) {
    $("audioTitle").textContent = "Choose Play to begin";
  }

  setAudioStatus("Surah selected. Press Play.");
});

/* ==========================================
   CHANGE RECITER
========================================== */

$("audioReciter")?.addEventListener("change", () => {
  stopAudio();

  if ($("audioTitle")) {
    $("audioTitle").textContent = "Choose Play to begin";
  }

  setAudioStatus("Reciter changed. Press Play.");
});

/* ==========================================
   DOWNLOAD AUDIO
========================================== */

$("downloadAudio")?.addEventListener(
  "click",
  downloadSelectedAudio
);

async function downloadSelectedAudio() {
  const surah = Number($("audioSurah")?.value);
  const reciter = $("audioReciter")?.value;

  if (!surah || !reciter) return;

  $("downloadStatus").textContent =
    "Preparing download...";

  try {
    const data = await apiGet(
      `${API}/surah/${surah}/${reciter}`
    );

    let completed = 0;

    for (const ayah of data.ayahs) {
      const id =
        `${reciter}-${surah}-${ayah.numberInSurah}`;

      const existing = await getAudio(id);

      if (!existing?.blob) {
        const response = await fetch(ayah.audio);

        if (!response.ok) {
          throw new Error("Audio download failed.");
        }

        await saveAudio(id, await response.blob());
      }

      completed++;

      $("downloadStatus").textContent =
        `Downloading... ${completed}/${data.ayahs.length}`;
    }

    $("downloadStatus").textContent =
      "Download completed. Audio is saved on this device.";

  } catch {
    $("downloadStatus").textContent =
      "Download failed. Check internet and device storage.";
  }
}

/* ==========================================
   DARK MODE
========================================== */

$("themeToggle")?.addEventListener("click", () => {
  document.body.classList.toggle("dark");

  const enabled =
    document.body.classList.contains("dark");

  localStorage.setItem(
    "hgDarkMode",
    enabled ? "1" : "0"
  );

  $("themeToggle").textContent =
    enabled ? "☀️ Light Mode" : "🌙 Dark Mode";
});

if (localStorage.getItem("hgDarkMode") === "1") {
  document.body.classList.add("dark");

  if ($("themeToggle")) {
    $("themeToggle").textContent = "☀️ Light Mode";
  }
}

/* ==========================================
   SERVICE WORKER
========================================== */

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("./sw.js")
      .catch(console.error);
  });
}

/* ==========================================
   START APP
========================================== */

showPage("homePage");
