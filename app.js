
// HG QURAN - APP.JS
// Quran reading, English translation, bookmarks and audio.

const API = "https://api.alquran.cloud/v1";

const $ = (id) => document.getElementById(id);

let allSurahs = [];
let currentSurah = null;
let audioQueue = [];
let audioIndex = 0;
let audioGeneration = 0;

const DB_NAME = "HGQuranDB";
const DB_VERSION = 2;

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
    const transaction = db.transaction(store, mode);
    const objectStore = transaction.objectStore(store);
    let result;

    try {
      result = action(objectStore);
    } catch (error) {
      db.close();
      reject(error);
      return;
    }

    transaction.oncomplete = () => {
      db.close();
      resolve(result?.result);
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

const saveSurah = (surah) =>
  dbAction("surahs", "readwrite", store => store.put(surah));

const getSurah = (number) =>
  dbAction("surahs", "readonly", store => store.get(number));

const getAllSurahs = () =>
  dbAction("surahs", "readonly", store => store.getAll());

const saveAudio = (id, blob) =>
  dbAction("audio", "readwrite", store => store.put({ id, blob }));

const getAudio = (id) =>
  dbAction("audio", "readonly", store => store.get(id));

const getAllAudio = () =>
  dbAction("audio", "readonly", store => store.getAll());

async function apiGet(url) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Network request failed.");
  }

  const json = await response.json();

  if (json.code !== 200) {
    throw new Error(json.status || "Unable to load Quran data.");
  }

  return json.data;
}

// PAGE NAVIGATION

function showPage(page) {
  ["homePage", "readerPage", "audioPage", "bookmarksPage"].forEach(id => {
    if ($(id)) $(id).hidden = id !== page;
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


// QURAN SURAH LIST

async function loadSurahs() {
  const list = $("surahList");
  if (!list) return;

  list.textContent = "Loading Surahs...";

  try {
    allSurahs = await apiGet(`${API}/surah`);
    renderSurahList(allSurahs);
  } catch (error) {
    allSurahs = await getAllSurahs().catch(() => []);

    if (allSurahs.length) {
      renderSurahList(allSurahs);
    } else {
      list.textContent = "Internet connection is required for the first download.";
    }
  }
}

function renderSurahList(surahs) {
  const list = $("surahList");
  if (!list) return;

  list.innerHTML = "";

  if (!surahs.length) {
    list.textContent = "No Surahs found.";
    return;
  }

  surahs.forEach(surah => {
    const button = document.createElement("button");
    button.className = "surah-item";
    button.textContent =
      `${surah.number}. ${surah.englishName} (${surah.name})`;

    button.addEventListener("click", () => openSurah(surah.number));
    list.appendChild(button);
  });
}

$("search")?.addEventListener("input", event => {
  const query = event.target.value.trim().toLowerCase();

  const filtered = allSurahs.filter(surah =>
    String(surah.number).includes(query) ||
    surah.name.toLowerCase().includes(query) ||
    surah.englishName.toLowerCase().includes(query)
  );

  renderSurahList(filtered);
});


// OPEN SURAH

async function openSurah(number) {
  $("surahList").hidden = true;
  $("reader").hidden = false;
  $("surahTitle").textContent = "Loading...";

  let data;

  try {
    data = await apiGet(`${API}/surah/${number}/editions/quran-uthmani,en.sahih`);
    data = {
      number,
      arabic: data[0],
      english: data[1]
    };

    await saveSurah(data);
  } catch (error) {
    data = await getSurah(number);

    if (!data) {
      $("surahTitle").textContent = "Unable to load Surah. Connect to the internet first.";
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

  arabicAyahs.forEach((ayah, index) => {
    const block = document.createElement("article");
    block.className = "ayah";

    const arabic = document.createElement("p");
    arabic.className = "arabic";
    arabic.dir = "rtl";
    arabic.textContent = `${ayah.text} ۝ ${ayah.numberInSurah}`;

    const translation = document.createElement("p");
    translation.className = "translation";
    translation.textContent = englishAyahs[index]?.text || "";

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
    openSurah(number);
  }
}


// BOOKMARKS

function getBookmarks() {
  try {
    return JSON.parse(localStorage.getItem("hgBookmarks") || "[]");
  } catch {
    return [];
  }
}

function addBookmark(surah, ayah) {
  const bookmarks = getBookmarks();

  if (!bookmarks.some(item =>
    item.surah === surah && item.ayah === ayah
  )) {
    bookmarks.push({ surah, ayah });
    localStorage.setItem("hgBookmarks", JSON.stringify(bookmarks));
  }
}

function renderBookmarks() {
  const container = $("bookmarkList");
  if (!container) return;

  container.innerHTML = "";

  const bookmarks = getBookmarks();

  if (!bookmarks.length) {
    container.textContent = "You have not saved any bookmarks yet.";
    return;
  }

  bookmarks.forEach(item => {
    const button = document.createElement("button");

    const name = allSurahs.find(s => s.number === item.surah);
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

      localStorage.setItem("hgBookmarks", JSON.stringify(updated));
      renderBookmarks();
    });

    container.append(button, remove);
  });
}


// AUDIO

const RECITERS = {
  "ar.alafasy": "Mishary Rashid Alafasy",
  "ar.abdurrahmaansudais": "Abdurrahman As-Sudais",
  "ar.husary": "Mahmoud Khalil Al-Husary",
  "ar.minshawi": "Mohamed Siddiq Al-Minshawi"
};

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

  } catch (error) {
    select.innerHTML = '<option value="">Connect to internet first</option>';
    setAudioStatus("Unable to load Surah list.");
  }
}

function setAudioStatus(message) {
  if ($("audioStatus")) $("audioStatus").textContent = message;
}

async function prepareAudio() {
  const surah = Number($("audioSurah")?.value);
  const reciter = $("audioReciter")?.value;

  if (!surah || !reciter) {
    setAudioStatus("Select a Surah and reciter.");
    return false;
  }

  const generation = ++audioGeneration;
  stopAudio(false);

  setAudioStatus("Preparing audio...");

  try {
    const cached = await getAllAudio();

    const prefix = `${reciter}-${surah}-`;
    const saved = cached.filter(item => item.id.startsWith(prefix));

    if (saved.length) {
      saved.sort((a, b) =>
        Number(a.id.slice(prefix.length)) -
        Number(b.id.slice(prefix.length))
      );

      audioQueue = saved.map(item => ({
        id: item.id,
        blob: item.blob
      }));

      audioIndex = 0;
      setAudioStatus("Playing downloaded audio.");
      return true;
    }

    const data = await apiGet(
      `${API}/surah/${surah}/${reciter}`
    );

    if (generation !== audioGeneration) return false;

    audioQueue = data.ayahs.map(ayah => ({
      id: `${reciter}-${surah}-${ayah.numberInSurah}`,
      url: ayah.audio
    }));

    audioIndex = 0;
    setAudioStatus("Audio ready.");
    return true;

  } catch (error) {
    setAudioStatus("Unable to load audio. Check your internet connection.");
    return false;
  }
}

function stopAudio(invalidate = true) {
  if (invalidate) audioGeneration++;

  const player = $("audioPlayer");

  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
  }

  audioQueue = [];
  audioIndex = 0;
}

async function playCurrentAudio() {
  if (!audioQueue.length) {
    const ready = await prepareAudio();
    if (!ready) return;
  }

  const item = audioQueue[audioIndex];
  if (!item) return;

  const player = $("audioPlayer");

  try {
    let url;

    if (item.blob) {
      url = URL.createObjectURL(item.blob);
    } else {
      url = item.url;
    }

    if (player.dataset.objectUrl) {
      URL.revokeObjectURL(player.dataset.objectUrl);
      delete player.dataset.objectUrl;
    }

    if (item.blob) {
      player.dataset.objectUrl = url;
    }

    player.src = url;
    player.load();

    await player.play();

    $("audioTitle").textContent =
      `Surah ${$("audioSurah").selectedOptions[0]?.textContent || ""} - Ayah ${audioIndex + 1}`;

    setAudioStatus("Now playing.");
  } catch (error) {
    setAudioStatus("Playback could not start. Try again.");
  }
}

$("playAudio")?.addEventListener("click", playCurrentAudio);

$("previousAudio")?.addEventListener("click", async () => {
  if (!audioQueue.length) {
    if (!await prepareAudio()) return;
  }

  audioIndex = Math.max(0, audioIndex - 1);
  playCurrentAudio();
});

$("nextAudio")?.addEventListener("click", async () => {
  if (!audioQueue.length) {
    if (!await prepareAudio()) return;
  }

  audioIndex++;

  if (audioIndex >= audioQueue.length) {
    setAudioStatus("Surah completed.");
    audioIndex = audioQueue.length - 1;
    return;
  }

  playCurrentAudio();
});

$("audioPlayer")?.addEventListener("ended", () => {
  if (audioIndex < audioQueue.length - 1) {
    audioIndex++;
    playCurrentAudio();
  } else {
    setAudioStatus("Surah completed.");
  }
});

$("downloadAudio")?.addEventListener("click", downloadSelectedAudio);

async function downloadSelectedAudio() {
  const surah = Number($("audioSurah")?.value);
  const reciter = $("audioReciter")?.value;

  if (!surah || !reciter) return;

  $("downloadStatus").textContent = "Preparing download...";

  try {
    const data = await apiGet(
      `${API}/surah/${surah}/${reciter}`
    );

    let completed = 0;

    for (const ayah of data.ayahs) {
      const id = `${reciter}-${surah}-${ayah.numberInSurah}`;

      const existing = await getAudio(id);
      if (existing?.blob) {
        completed++;
        continue;
      }

      const response = await fetch(ayah.audio);

      if (!response.ok) {
        throw new Error("Audio download failed.");
      }

      const blob = await response.blob();

      await saveAudio(id, blob);

      completed++;

      $("downloadStatus").textContent =
        `Downloading... ${completed}/${data.ayahs.length}`;
    }

    $("downloadStatus").textContent =
      "Download completed. Audio is saved on this device.";

  } catch (error) {
    $("downloadStatus").textContent =
      "Download failed. Check internet and device storage.";
  }
}


// DARK MODE

$("themeToggle")?.addEventListener("click", () => {
  document.body.classList.toggle("dark");

  const enabled = document.body.classList.contains("dark");

  localStorage.setItem("hgDarkMode", enabled ? "1" : "0");

  $("themeToggle").textContent =
    enabled ? "☀️ Light Mode" : "🌙 Dark Mode";
});

if (localStorage.getItem("hgDarkMode") === "1") {
  document.body.classList.add("dark");

  if ($("themeToggle")) {
    $("themeToggle").textContent = "☀️ Light Mode";
  }
}


// SERVICE WORKER

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(error => {
      console.error("Service worker registration failed:", error);
    });
  });
}


// START APP

showPage("homePage");
