
const API = "https://api.alquran.cloud/v1";

const $ = id => document.getElementById(id);

const homePage = $("homePage");
const readerPage = $("readerPage");
const audioPage = $("audioPage");
const bookmarksPage = $("bookmarksPage");
const reader = $("reader");
const surahList = $("surahList");
const ayahList = $("ayahList");
const audioPlayer = $("audioPlayer");

const DB_NAME = "HGQuranDB";
const DB_VERSION = 2;

const RECITERS = {
  "ar.alafasy": "Mishary Rashid Alafasy",
  "ar.abdurrahmaansudais": "Abdurrahman As-Sudais",
  "ar.husary": "Mahmoud Khalil Al-Husary",
  "ar.minshawi": "Mohamed Siddiq Al-Minshawi"
};

let allSurahs = [];
let currentSurah = null;
let audioQueue = [];
let audioIndex = 0;
let audioSurahNumber = 0;
let audioUrls = [];
let audioObjectUrl = null;
let audioGeneration = 0;

// DATABASE

function openDatabase() {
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
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    tx.onabort = () => reject(tx.error);
  });
}

async function saveSurah(number, data) {
  return dbAction("surahs", "readwrite", store =>
    store.put({ number, data })
  );
}

async function getSurah(number) {
  const result = await dbAction("surahs", "readonly", store =>
    store.get(number)
  );
  return result?.data;
}

async function getCachedSurahs() {
  return dbAction("surahs", "readonly", store => store.getAll());
}

async function saveAudio(id, blob) {
  return dbAction("audio", "readwrite", store =>
    store.put({ id, blob })
  );
}

async function getAudio(id) {
  return dbAction("audio", "readonly", store => store.get(id));
}

// PAGE NAVIGATION

function showPage(page) {
  stopAudio();

  homePage.hidden = page !== "home";
  readerPage.hidden = page !== "reader";
  audioPage.hidden = page !== "audio";
  bookmarksPage.hidden = page !== "bookmarks";

  if (page === "reader") {
    reader.hidden = true;
    surahList.hidden = false;
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

$("openReader").onclick = () => showPage("reader");
$("openAudio").onclick = () => {
  showPage("audio");
  loadAudioSurahOptions();
};
$("showBookmarks").onclick = () => {
  showPage("bookmarks");
  displayBookmarks();
};

document.querySelectorAll(".backHome").forEach(button => {
  button.onclick = () => showPage("home");
});

// LOAD SURAH LIST

async function loadSurahs() {
  surahList.innerHTML = "<p>Loading Surahs...</p>";

  try {
    const response = await fetch(`${API}/surah`);
    if (!response.ok) throw new Error();

    const result = await response.json();
    if (result.code !== 200) throw new Error();

    allSurahs = result.data;
    displaySurahs(allSurahs);
    loadAudioSurahOptions();

  } catch {
    try {
      const cached = await getCachedSurahs();

      allSurahs = cached.map(item => ({
        number: item.number,
        englishName: item.data[0].englishName,
        name: item.data[0].name,
        numberOfAyahs: item.data[0].numberOfAyahs
      }));

      if (allSurahs.length) {
        displaySurahs(allSurahs);
        loadAudioSurahOptions();
      } else {
        surahList.textContent =
          "Connect to the internet to load Surahs.";
      }
    } catch {
      surahList.textContent = "Unable to load Surahs.";
    }
  }
}

function displaySurahs(surahs) {
  surahList.innerHTML = "";

  surahs.forEach(surah => {
    const card = document.createElement("div");
    card.className = "surah-card";

    const title = document.createElement("h3");
    title.textContent = `${surah.number}. ${surah.englishName}`;

    const info = document.createElement("p");
    info.textContent =
      `${surah.name} • ${surah.numberOfAyahs} Ayahs`;

    card.append(title, info);
    card.onclick = () => openSurah(surah.number);

    surahList.appendChild(card);
  });
}

// READ QURAN

async function openSurah(number, targetAyah = 1) {
  stopAudio();

  showPage("reader");
  reader.hidden = false;
  surahList.hidden = true;

  $("surahTitle").textContent = "Loading Surah...";
  ayahList.innerHTML = "<p>Loading...</p>";

  try {
    let data = await getSurah(number);

    if (!data) {
      const response = await fetch(
        `${API}/surah/${number}/editions/quran-uthmani,en.sahih`
      );

      if (!response.ok) throw new Error();

      const result = await response.json();
      if (result.code !== 200) throw new Error();

      data = result.data;
      await saveSurah(number, data);
    }

    const arabic = data[0];
    const english = data[1];

    currentSurah = arabic;

    $("surahTitle").textContent =
      `${arabic.englishName} - ${arabic.name}`;

    localStorage.setItem("hgLastSurah", number);
    localStorage.setItem("hgLastAyah", targetAyah);

    ayahList.innerHTML = "";

    arabic.ayahs.forEach((ayah, index) => {
      const card = document.createElement("article");
      card.className = "ayah-card";
      card.id = `ayah-${ayah.numberInSurah}`;

      const heading = document.createElement("h4");
      heading.textContent = `Ayah ${ayah.numberInSurah}`;

      const arabicText = document.createElement("p");
      arabicText.className = "arabic";
      arabicText.textContent = ayah.text;

      const translation = document.createElement("p");
      translation.className = "translation";
      translation.textContent = english.ayahs[index].text;

      const bookmark = document.createElement("button");
      bookmark.textContent = isBookmarked(number, ayah.numberInSurah)
        ? "★ Saved"
        : "☆ Bookmark";

      bookmark.onclick = () => {
        const saved = saveBookmark(number, ayah.numberInSurah);
        bookmark.textContent = saved ? "★ Saved" : "☆ Bookmark";
      };

      card.append(heading, arabicText, translation, bookmark);
      ayahList.appendChild(card);
    });

    setTimeout(() => {
      $(`ayah-${targetAyah}`)?.scrollIntoView({
        behavior: "smooth"
      });
    }, 200);

  } catch {
    ayahList.textContent =
      "This Surah is unavailable. Connect to the internet to download it.";
  }
}

$("back").onclick = () => {
  stopAudio();
  reader.hidden = true;
  surahList.hidden = false;
};

// SEARCH

$("search").oninput = () => {
  const query = $("search").value.toLowerCase();

  displaySurahs(allSurahs.filter(surah =>
    surah.englishName.toLowerCase().includes(query) ||
    surah.name.includes(query) ||
    String(surah.number).includes(query)
  ));
};

// BOOKMARKS

function getBookmarks() {
  try {
    return JSON.parse(localStorage.getItem("hgBookmarks") || "[]");
  } catch {
    return [];
  }
}

function isBookmarked(surah, ayah) {
  return getBookmarks().some(item =>
    item.surah === surah && item.ayah === ayah
  );
}

function saveBookmark(surah, ayah) {
  const bookmarks = getBookmarks();

  const index = bookmarks.findIndex(item =>
    item.surah === surah && item.ayah === ayah
  );

  if (index >= 0) {
    bookmarks.splice(index, 1);
  } else {
    bookmarks.push({ surah, ayah });
  }

  localStorage.setItem("hgBookmarks", JSON.stringify(bookmarks));
  return index < 0;
}

function displayBookmarks() {
  const list = $("bookmarkList");
  list.innerHTML = "";

  const bookmarks = getBookmarks();

  if (!bookmarks.length) {
    list.textContent = "No bookmarks saved yet.";
    return;
  }

  bookmarks.forEach(item => {
    const surah = allSurahs.find(s => s.number === item.surah);
    const button = document.createElement("button");

    button.textContent =
      `${surah?.englishName || "Surah " + item.surah} - Ayah ${item.ayah}`;

    button.onclick = () => openSurah(item.surah, item.ayah);
    list.appendChild(button);
  });
}

// CONTINUE READING

$("continueReading").onclick = () => {
  const number = Number(localStorage.getItem("hgLastSurah"));
  const ayah = Number(localStorage.getItem("hgLastAyah")) || 1;

  if (number) {
    openSurah(number, ayah);
  } else {
    showPage("reader");
  }
};

// AUDIO SURAH LIST

function loadAudioSurahOptions() {
  const select = $("audioSurah");
  select.innerHTML = "";

  allSurahs.forEach(surah => {
    const option = document.createElement("option");
    option.value = surah.number;
    option.textContent =
      `${surah.number}. ${surah.englishName} - ${surah.name}`;
    select.appendChild(option);
  });

  if (allSurahs.length) {
    select.value = String(audioSurahNumber || 1);
  }
}

// AUDIO PLAYER

function stopAudio() {
  audioGeneration++;

  audioPlayer.pause();
  audioPlayer.removeAttribute("src");
  audioPlayer.load();

  if (audioObjectUrl) {
    URL.revokeObjectURL(audioObjectUrl);
    audioObjectUrl = null;
  }

  audioQueue = [];
  audioIndex = 0;
}

async function prepareAudio() {
  const generation = ++audioGeneration;

  audioPlayer.pause();

  if (audioObjectUrl) {
    URL.revokeObjectURL(audioObjectUrl);
    audioObjectUrl = null;
  }

  audioSurahNumber = Number($("audioSurah").value);
  const edition = $("audioReciter").value;

  if (!audioSurahNumber) return;

  $("audioTitle").textContent =
    allSurahs.find(s => s.number === audioSurahNumber)?.englishName || "Quran Audio";

  $("audioStatus").textContent =
    `Loading ${RECITERS[edition]}...`;

  try {
    const response = await fetch(
      `${API}/surah/${audioSurahNumber}/${edition}`
    );

    if (!response.ok) throw new Error();

    const result = await response.json();
    if (result.code !== 200) throw new Error();

    if (generation !== audioGeneration) return;

    audioUrls = result.data.ayahs.map(ayah => ayah.audio);
    audioQueue = result.data.ayahs.map((ayah, index) => ({
      url: ayah.audio,
      id: `${edition}-${audioSurahNumber}-${index + 1}`
    }));

    audioIndex = 0;

    $("audioStatus").textContent =
      `${audioQueue.length} Ayahs ready. Press Play.`;

  } catch {
    $("audioStatus").textContent =
      "Unable to load audio. Check your internet or try another reciter.";
  }
}

async function playCurrentAudio() {
  if (!audioQueue.length) {
    await prepareAudio();
  }

  if (!audioQueue.length) return;

  const item = audioQueue[audioIndex];
  if (!item) return;

  try {
    const saved = await getAudio(item.id);

    if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);

    if (saved?.blob) {
      audioObjectUrl = URL.createObjectURL(saved.blob);
      audioPlayer.src = audioObjectUrl;
      $("audioStatus").textContent =
        `Playing downloaded Ayah ${audioIndex + 1}`;
    } else {
      audioPlayer.src = item.url;
      $("audioStatus").textContent =
        `Playing Ayah ${audioIndex + 1} of ${audioQueue.length}`;
    }

    await audioPlayer.play();

  } catch {
    $("audioStatus").textContent =
      "Press Play again or check your internet connection.";
  }
}

$("playAudio").onclick = async () => {
  if (audioPlayer.paused && audioPlayer.src) {
    audioPlayer.play().catch(() => {});
  } else {
    await playCurrentAudio();
  }
};

$("nextAudio").onclick = async () => {
  if (!audioQueue.length) await prepareAudio();

  if (audioIndex < audioQueue.length - 1) {
    audioIndex++;
    await playCurrentAudio();
  }
};

$("previousAudio").onclick = async () => {
  if (audioIndex > 0) {
    audioIndex--;
    await playCurrentAudio();
  }
};

audioPlayer.addEventListener("ended", async () => {
  if (audioIndex < audioQueue.length - 1) {
    audioIndex++;
    await playCurrentAudio();
  } else {
    $("audioStatus").textContent = "Surah recitation completed.";
  }
});

$("audioSurah").onchange = prepareAudio;
$("audioReciter").onchange = prepareAudio;

// DOWNLOAD SELECTED SURAH AUDIO

$("downloadAudio").onclick = async () => {
  const button = $("downloadAudio");
  const status = $("downloadStatus");

  if (!audioQueue.length) {
    await prepareAudio();
  }

  if (!audioQueue.length) {
    status.textContent = "Load a Surah first.";
    return;
  }

  button.disabled = true;

  const queue = [...audioQueue];
  let completed = 0;

  try {
    for (const item of queue) {
      const existing = await getAudio(item.id);

      if (existing?.blob) {
        completed++;
        continue;
      }

      status.textContent =
        `Downloading audio ${completed + 1} of ${queue.length}...`;

      const response = await fetch(item.url);
      if (!response.ok) throw new Error();

      const blob = await response.blob();
      if (!blob.size) throw new Error();

      await saveAudio(item.id, blob);
      completed++;
    }

    status.textContent =
      `Download complete! ${completed} Ayahs saved for offline listening.`;

  } catch {
    status.textContent =
      `Download stopped after ${completed} Ayahs. Check your internet and try again.`;
  }

  button.disabled = false;
};

// DARK MODE

$("themeToggle").onclick = () => {
  document.body.classList.toggle("dark");

  const dark = document.body.classList.contains("dark");

  localStorage.setItem("hgDarkMode", dark ? "yes" : "no");

  $("themeToggle").textContent =
    dark ? "☀️ Light Mode" : "🌙 Dark Mode";
};

if (localStorage.getItem("hgDarkMode") === "yes") {
  document.body.classList.add("dark");
  $("themeToggle").textContent = "☀️ Light Mode";
}

// SERVICE WORKER

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => console.error(error));
  });
}

// START

loadSurahs();
    
