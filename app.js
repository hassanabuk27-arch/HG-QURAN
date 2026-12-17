const API = "https://api.alquran.cloud/v1";

const surahList = document.getElementById("surahList");
const reader = document.getElementById("reader");
const ayahList = document.getElementById("ayahList");
const search = document.getElementById("search");

let allSurahs = [];
let currentSurah = null;

async function loadSurahs() {
  try {
    const response = await fetch(`${API}/surah`);
    const data = await response.json();

    if (data.code !== 200) throw new Error("Unable to load");

    allSurahs = data.data;
    displaySurahs(allSurahs);
  } catch (error) {
    surahList.innerHTML = "<p>Internet connection is required to load Surahs.</p>";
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
    card.addEventListener("click", () => openSurah(surah.number));

    surahList.appendChild(card);
  });
}

async function openSurah(number) {
  surahList.hidden = true;
  reader.hidden = false;
  ayahList.innerHTML = "<p>Loading Quran...</p>";

  try {
    const response = await fetch(
      `${API}/surah/${number}/editions/quran-uthmani,en.sahih`
    );

    const result = await response.json();

    if (result.code !== 200) throw new Error("Unable to load");

    const arabic = result.data[0];
    const english = result.data[1];

    currentSurah = arabic;

    document.getElementById("surahTitle").textContent =
      `${arabic.englishName} - ${arabic.name}`;

    ayahList.innerHTML = "";

    arabic.ayahs.forEach((ayah, index) => {
      const card = document.createElement("article");
      card.className = "ayah-card";

      const number = document.createElement("h4");
      number.textContent = `Ayah ${ayah.numberInSurah}`;

      const arabicText = document.createElement("p");
      arabicText.className = "arabic";
      arabicText.textContent = ayah.text;

      const translation = document.createElement("p");
      translation.className = "translation";
      translation.textContent = english.ayahs[index].text;

      card.append(number, arabicText, translation);
      ayahList.appendChild(card);
    });

    localStorage.setItem("hgLastSurah", number);
  } catch (error) {
    ayahList.textContent =
      "Unable to load this Surah. Please check your internet connection.";
  }
}

document.getElementById("back").addEventListener("click", () => {
  reader.hidden = true;
  surahList.hidden = false;
});

search.addEventListener("input", () => {
  const query = search.value.toLowerCase();

  displaySurahs(
    allSurahs.filter(surah =>
      surah.englishName.toLowerCase().includes(query) ||
      surah.name.includes(query)
    )
  );
});

document.getElementById("downloadAll").addEventListener("click", async () => {
  const button = document.getElementById("downloadAll");
  button.disabled = true;
  button.textContent = "Downloading...";

  try {
    for (const surah of allSurahs) {
      const response = await fetch(
        `${API}/surah/${surah.number}/editions/quran-uthmani,en.sahih`
      );

      if (!response.ok) throw new Error("Download failed");

      const data = await response.json();

      localStorage.setItem(
        `hgSurah${surah.number}`,
        JSON.stringify(data.data)
      );
    }

    button.textContent = "All Surahs Downloaded";
  } catch (error) {
    button.textContent = "Download failed - Try again";
  }

  button.disabled = false;
});

loadSurahs();
