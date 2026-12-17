
const API = "https://api.alquran.cloud/v1";

const surahList = document.getElementById("surahList");
const reader = document.getElementById("reader");
const ayahList = document.getElementById("ayahList");
const search = document.getElementById("search");

let allSurahs = [];
let currentSurah = null;

const DB_NAME = "HGQuranDB";

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("surahs")) {
        db.createObjectStore("surahs", { keyPath: "number" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveSurah(number, data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("surahs", "readwrite");
    tx.objectStore("surahs").put({ number, data });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function getSurah(number) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction("surahs")
      .objectStore("surahs").get(number);
    request.onsuccess = () => resolve(request.result?.data);
    request.onerror = () => reject(request.error);
  });
}

async function loadSurahs() {
  try {
    const response = await fetch(`${API}/surah`);
    const data = await response.json();
    if (data.code !== 200) throw new Error();
    allSurahs = data.data;
    displaySurahs(allSurahs);
  } catch {
    surahList.innerHTML = "<p>Connect to the internet once to load the Surah list.</p>";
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
    info.textContent = `${surah.name} • ${surah.numberOfAyahs} Ayahs`;

    card.append(title, info);
    card.onclick = () => openSurah(surah.number);
    surahList.appendChild(card);
  });
}

async function openSurah(number) {
  surahList.hidden = true;
  reader.hidden = false;
  ayahList.innerHTML = "<p>Loading...</p>";

  try {
    let data = await getSurah(number);

    if (!data) {
      const response = await fetch(
        `${API}/surah/${number}/editions/quran-uthmani,en.sahih`
      );
      if (!response.ok) throw new Error();
      const result = await response.json();
      data = result.data;
      await saveSurah(number, data);
    }

    const arabic = data[0];
    const english = data[1];
    currentSurah = arabic;

    document.getElementById("surahTitle").textContent =
      `${arabic.englishName} - ${arabic.name}`;

    localStorage.setItem("hgLastSurah", number);
    ayahList.innerHTML = "";

    arabic.ayahs.forEach((ayah, index) => {
      const card = document.createElement("article");
      card.className = "ayah-card";

      const heading = document.createElement("h4");
      heading.textContent = `Ayah ${ayah.numberInSurah}`;

      const arabicText = document.createElement("p");
      arabicText.className = "arabic";
      arabicText.textContent = ayah.text;

      const translation = document.createElement("p");
      translation.className = "translation";
      translation.textContent = english.ayahs[index].text;

      const bookmark = document.createElement("button");
      bookmark.textContent = "☆ Bookmark";
      bookmark.onclick = () => saveBookmark(number, ayah.numberInSurah);

      card.append(heading, arabicText, translation, bookmark);
      ayahList.appendChild(card);
    });
  } catch {
    ayahList.innerHTML =
      "<p>This Surah is not downloaded. Connect to internet to download it.</p>";
  }
}

function saveBookmark(surah, ayah) {
  const bookmarks = JSON.parse(localStorage.getItem("hgBookmarks") || "[]");
  const exists = bookmarks.some(item => item.surah === surah && item.ayah === ayah);

  if (!exists) {
    bookmarks.push({ surah, ayah });
    localStorage.setItem("hgBookmarks", JSON.stringify(bookmarks));
    alert("Bookmark saved!");
  } else {
    alert("Already bookmarked.");
  }
}

document.getElementById("showBookmarks").onclick = () => {
  const bookmarks = JSON.parse(localStorage.getItem("hgBookmarks") || "[]");

  if (!bookmarks.length) {
    alert("No bookmarks saved yet.");
    return;
  }

  surahList.hidden = false;
  reader.hidden = true;
  displaySurahs(allSurahs.filter(s =>
    bookmarks.some(item => item.surah === s.number)
  ));
};

document.getElementById("continueReading").onclick = () => {
  const number = Number(localStorage.getItem("hgLastSurah"));
  if (number) openSurah(number);
  else alert("Start reading first.");
};

document.getElementById("back").onclick = () => {
  reader.hidden = true;
  surahList.hidden = false;
};

search.oninput = () => {
  const query = search.value.toLowerCase();
  displaySurahs(allSurahs.filter(s =>
    s.englishName.toLowerCase().includes(query) ||
    s.name.includes(query)
  ));
};

document.getElementById("downloadAll").onclick = async () => {
  const button = document.getElementById("downloadAll");
  const status = document.getElementById("downloadStatus");

  button.disabled = true;

  try {
    for (const surah of allSurahs) {
      status.textContent = `Downloading Surah ${surah.number} of 114...`;

      if (await getSurah(surah.number)) continue;

      const response = await fetch(
        `${API}/surah/${surah.number}/editions/quran-uthmani,en.sahih`
      );

      if (!response.ok) throw new Error();

      const result = await response.json();
      await saveSurah(surah.number, result.data);
    }

    status.textContent = "All 114 Surahs downloaded successfully.";
  } catch {
    status.textContent = "Download interrupted. Please try again.";
  }

  button.disabled = false;
};

document.getElementById("themeToggle").onclick = () => {
  document.body.classList.toggle("dark");
  const dark = document.body.classList.contains("dark");
  localStorage.setItem("hgDarkMode", dark ? "yes" : "no");
  document.getElementById("themeToggle").textContent =
    dark ? "☀️ Light Mode" : "🌙 Dark Mode";
};

if (localStorage.getItem("hgDarkMode") === "yes") {
  document.body.classList.add("dark");
  document.getElementById("themeToggle").textContent = "☀️ Light Mode";
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(console.error);
}

loadSurahs();
      
