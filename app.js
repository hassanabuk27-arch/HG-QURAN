
const API = "https://api.alquran.cloud/v1";

const surahList = document.getElementById("surahList");
const reader = document.getElementById("reader");
const ayahList = document.getElementById("ayahList");
const search = document.getElementById("search");
const audioPlayer = document.getElementById("audioPlayer");
const reciterSelect = document.getElementById("reciter");
const audioStatus = document.getElementById("audioStatus");

const DB_NAME = "HGQuranDB";

let allSurahs = [];
let currentSurah = null;
let audioQueue = [];
let audioIndex = 0;
let bookmarkMode = false;

const RECITERS = {
  "ar.alafasy": "Mishary Rashid Alafasy",
  "ar.abdurrahmaansudais": "Abdurrahman As-Sudais",
  "ar.husary": "Mahmoud Khalil Al-Husary",
  "ar.minshawi": "Mohamed Siddiq Al-Minshawi"
};

// DATABASE

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains("surahs")) {
        db.createObjectStore("surahs", {
          keyPath: "number"
        });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveSurah(number, data) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction("surahs", "readwrite");

    transaction.objectStore("surahs").put({
      number,
      data
    });

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

async function getSurah(number) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction("surahs")
      .objectStore("surahs")
      .get(number);

    request.onsuccess = () => resolve(request.result?.data);
    request.onerror = () => reject(request.error);
  });
}

async function getCachedSurahs() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const request = db.transaction("surahs")
      .objectStore("surahs")
      .getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });
}

// LOAD SURAH LIST

async function loadSurahs() {
  surahList.innerHTML = "<p>Loading Surahs...</p>";

  try {
    const response = await fetch(`${API}/surah`);

    if (!response.ok) throw new Error("Network error");

    const result = await response.json();

    if (result.code !== 200) throw new Error("API error");

    allSurahs = result.data;
    displaySurahs(allSurahs);

  } catch (error) {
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
      } else {
        surahList.innerHTML =
          "<p>Connect to the internet to load the Surah list.</p>";
      }
    } catch {
      surahList.innerHTML =
        "<p>Unable to load Surahs. Please try again.</p>";
    }
  }
}

function displaySurahs(surahs) {
  bookmarkMode = false;
  surahList.hidden = false;
  surahList.innerHTML = "";

  if (!surahs.length) {
    surahList.innerHTML = "<p>No Surah found.</p>";
    return;
  }

  surahs.forEach(surah => {
    const card = document.createElement("div");
    card.className = "surah-card";

    const title = document.createElement("h3");
    title.textContent =
      `${surah.number}. ${surah.englishName}`;

    const info = document.createElement("p");
    info.textContent =
      `${surah.name} • ${surah.numberOfAyahs} Ayahs`;

    card.append(title, info);
    card.onclick = () => openSurah(surah.number);

    surahList.appendChild(card);
  });
}

// OPEN SURAH

async function openSurah(number, targetAyah = null) {
  stopAudio();

  surahList.hidden = true;
  reader.hidden = false;
  reader.scrollIntoView({ behavior: "smooth" });

  ayahList.innerHTML = "<p>Loading Surah...</p>";

  try {
    let data = await getSurah(number);

    if (!data) {
      const response = await fetch(
        `${API}/surah/${number}/editions/quran-uthmani,en.sahih`
      );

      if (!response.ok) throw new Error("Download failed");

      const result = await response.json();

      if (result.code !== 200) throw new Error("API error");

      data = result.data;
      await saveSurah(number, data);
    }

    const arabic = data[0];
    const english = data[1];

    currentSurah = arabic;

    document.getElementById("surahTitle").textContent =
      `${arabic.englishName} - ${arabic.name}`;

    localStorage.setItem("hgLastSurah", number);
    localStorage.setItem("hgLastAyah", targetAyah || 1);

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
      bookmark.textContent = isBookmarked(
        number,
        ayah.numberInSurah
      ) ? "★ Saved" : "☆ Bookmark";

      bookmark.onclick = () => {
        const saved = saveBookmark(
          number,
          ayah.numberInSurah
        );

        bookmark.textContent = saved
          ? "★ Saved"
          : "☆ Bookmark";
      };

      card.append(heading, arabicText, translation, bookmark);
      ayahList.appendChild(card);
    });

    if (targetAyah) {
      setTimeout(() => {
        document.getElementById(`ayah-${targetAyah}`)
          ?.scrollIntoView({ behavior: "smooth" });
      }, 200);
    }

  } catch (error) {
    ayahList.innerHTML =
      "<p>This Surah is not available offline. Connect to the internet to download it.</p>";
  }
}

// BOOKMARKS

function getBookmarks() {
  return JSON.parse(
    localStorage.getItem("hgBookmarks") || "[]"
  );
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
    localStorage.setItem(
      "hgBookmarks",
      JSON.stringify(bookmarks)
    );
    return false;
  }

  bookmarks.push({ surah, ayah });

  localStorage.setItem(
    "hgBookmarks",
    JSON.stringify(bookmarks)
  );

  return true;
}

document.getElementById("showBookmarks").onclick = () => {
  const bookmarks = getBookmarks();

  stopAudio();
  reader.hidden = true;
  surahList.hidden = false;
  surahList.innerHTML = "";

  bookmarkMode = true;

  const heading = document.createElement("h2");
  heading.textContent = "My Bookmarks";
  surahList.appendChild(heading);

  if (!bookmarks.length) {
    surahList.innerHTML += "<p>No bookmarks saved yet.</p>";
    return;
  }

  bookmarks.forEach(item => {
    const surah = allSurahs.find(
      s => s.number === item.surah
    );

    const button = document.createElement("button");

    button.textContent =
      `${surah?.englishName || "Surah " + item.surah} - Ayah ${item.ayah}`;

    button.onclick = () =>
      openSurah(item.surah, item.ayah);

    surahList.appendChild(button);
  });
};

// CONTINUE READING

document.getElementById("continueReading").onclick = () => {
  const number = Number(localStorage.getItem("hgLastSurah"));
  const ayah = Number(localStorage.getItem("hgLastAyah")) || 1;

  if (number) {
    openSurah(number, ayah);
  } else {
    alert("Start reading first.");
  }
};

// BACK BUTTON

document.getElementById("back").onclick = () => {
  stopAudio();
  reader.hidden = true;
  surahList.hidden = false;
};

// SEARCH

search.oninput = () => {
  const query = search.value.toLowerCase();

  displaySurahs(
    allSurahs.filter(surah =>
      surah.englishName.toLowerCase().includes(query) ||
      surah.name.includes(query) ||
      String(surah.number).includes(query)
    )
  );
};

// DOWNLOAD ALL SURAHS

document.getElementById("downloadAll").onclick = async () => {
  const button = document.getElementById("downloadAll");
  const status = document.getElementById("downloadStatus");

  if (!allSurahs.length) {
    status.textContent =
      "Connect to the internet before downloading.";
    return;
  }

  button.disabled = true;

  let completed = 0;

  try {
    for (const surah of allSurahs) {
      if (await getSurah(surah.number)) {
        completed++;
        continue;
      }

      status.textContent =
        `Downloading Surah ${surah.number} of 114...`;

      const response = await fetch(
        `${API}/surah/${surah.number}/editions/quran-uthmani,en.sahih`
      );

      if (!response.ok) throw new Error();

      const result = await response.json();

      if (result.code !== 200) throw new Error();

      await saveSurah(surah.number, result.data);

      completed++;
    }

    status.textContent =
      `Download complete: ${completed} Surahs saved.`;

  } catch {
    status.textContent =
      `Download interrupted after ${completed} Surahs. Try again.`;
  }

  button.disabled = false;
};

// AUDIO PLAYER

function stopAudio() {
  audioPlayer.pause();
  audioPlayer.removeAttribute("src");
  audioPlayer.load();

  audioQueue = [];
  audioIndex = 0;

  audioStatus.textContent = "Audio stopped.";
}

async function loadRecitation() {
  if (!currentSurah) {
    audioStatus.textContent = "Open a Surah first.";
    return;
  }

  stopAudio();

  const edition = reciterSelect.value;

  audioStatus.textContent =
    `Loading ${RECITERS[edition]}...`;

  try {
    const response = await fetch(
      `${API}/surah/${currentSurah.number}/${edition}`
    );

    if (!response.ok) throw new Error();

    const result = await response.json();

    if (result.code !== 200) throw new Error();

    audioQueue = result.data.ayahs
      .map(ayah => ayah.audio)
      .filter(Boolean);

    if (!audioQueue.length) {
      throw new Error("No audio available");
    }

    audioIndex = 0;

    playCurrentAyah();

  } catch {
    audioStatus.textContent =
      "Unable to load audio. Check your internet connection or choose another reciter.";
  }
}

function playCurrentAyah() {
  if (audioIndex >= audioQueue.length) {
    audioStatus.textContent = "Surah recitation completed.";
    return;
  }

  audioPlayer.src = audioQueue[audioIndex];

  audioStatus.textContent =
    `Playing Ayah ${audioIndex + 1} of ${audioQueue.length}`;

  audioPlayer.play().catch(() => {
    audioStatus.textContent =
      "Press the Play button to start recitation.";
  });
}

audioPlayer.addEventListener("ended", () => {
  audioIndex++;

  if (audioIndex < audioQueue.length) {
    playCurrentAyah();
  } else {
    audioStatus.textContent =
      "Surah recitation completed.";
  }
});

reciterSelect.addEventListener("change", () => {
  if (currentSurah) loadRecitation();
});

// DARK MODE

document.getElementById("themeToggle").onclick = () => {
  document.body.classList.toggle("dark");

  const dark = document.body.classList.contains("dark");

  localStorage.setItem(
    "hgDarkMode",
    dark ? "yes" : "no"
  );

  document.getElementById("themeToggle").textContent =
    dark ? "☀️ Light Mode" : "🌙 Dark Mode";
};

if (localStorage.getItem("hgDarkMode") === "yes") {
  document.body.classList.add("dark");

  document.getElementById("themeToggle").textContent =
    "☀️ Light Mode";
}

// SERVICE WORKER

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js")
      .catch(error => console.error("Service Worker:", error));
  });
}

// START APP

loadSurahs();
