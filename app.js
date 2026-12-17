
import { Capacitor } from "@capacitor/core";

const API = "https://api.alquran.cloud/v1";
const $ = id => document.getElementById(id);

let allSurahs = [];
let currentSurah = null;

let audioQueue = [];
let audioIndex = 0;
let audioGeneration = 0;
let audioSurahNumber = 1;
let isContinuousPlaying = false;
let isChangingTrack = false;
let lastAdvancedTrackKey = "";

const DB_NAME = "HGQuranDB";
const DB_VERSION = 2;

const NATIVE_AUDIO_ID = "hg-quran-recitation";
const isNative = Capacitor.isNativePlatform();

let AudioPlayer = null;
let nativeAudioCreated = false;
let nativeAudioReady = false;
let nativeAudioBusy = false;

const RECITERS = {
  "ar.alafasy": "Mishary Rashid Alafasy",
  "ar.abdurrahmaansudais": "Abdurrahman As-Sudais",
  "ar.husary": "Mahmoud Khalil Al-Husary",
  "ar.minshawi": "Mohamed Siddiq Al-Minshawi"
};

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

    tx.onabort = () => {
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
    throw new Error("Network request failed");
  }

  const json = await response.json();

  if (json.code !== 200) {
    throw new Error("Unable to load data");
  }

  return json.data;
}

/* ==========================================
   BISMILLAH
========================================== */

function normalizeArabic(text) {
  return String(text || "")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/\s+/g, "")
    .trim();
}

function firstAyahHasBismillah(ayahs) {
  const first = normalizeArabic(ayahs?.[0]?.text);

  const bismillah = normalizeArabic(
    "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ"
  );

  return first.startsWith(bismillah);
}

function shouldShowSeparateBismillah(number, ayahs) {
  if (number === 1 || number === 9) return false;
  return !firstAyahHasBismillah(ayahs);
}

/* ==========================================
   NAVIGATION
========================================== */

function showPage(page) {
  ["homePage", "readerPage", "audioPage", "bookmarksPage"]
    .forEach(id => {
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

  if (number) await openSurah(number);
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
   AUDIO STATUS
========================================== */

function setAudioStatus(message) {
  if ($("audioStatus")) {
    $("audioStatus").textContent = message;
  }
}

function updateAudioTitle() {
  const surahName =
    $("audioSurah")?.selectedOptions[0]?.textContent ||
    `Surah ${audioSurahNumber}`;

  if ($("audioTitle")) {
    $("audioTitle").textContent =
      `${surahName} - Ayah ${audioIndex + 1}`;
  }
}

/* ==========================================
   NATIVE AUDIO SETUP
========================================== */

async function setupNativeAudio(source) {
  if (!isNative) return false;

  if (!source) {
    throw new Error("Audio source is missing.");
  }

  if (nativeAudioBusy) {
    throw new Error("Native audio is busy.");
  }

  nativeAudioBusy = true;

  try {
    if (!AudioPlayer) {
      const nativeAudioModule =
        await import("@mediagrid/capacitor-native-audio");

      AudioPlayer = nativeAudioModule.AudioPlayer;

      if (!AudioPlayer) {
        throw new Error("Native audio plugin is unavailable.");
      }
    }

    if (!nativeAudioCreated) {
      const result = await AudioPlayer.create({
        audioId: NATIVE_AUDIO_ID,
        audioSource: source,
        friendlyTitle: "HG QURAN Recitation",
        albumTitle: "HG QURAN",
        artistName: "Quran Recitation",
        useForNotification: true,
        showSeekBackward: true,
        showSeekForward: true
      });

      if (result?.success === false) {
        throw new Error("Could not create native audio player.");
      }

      nativeAudioCreated = true;

      await AudioPlayer.onAudioEnd(
        { audioId: NATIVE_AUDIO_ID },
        () => {
          if (isContinuousPlaying && !isChangingTrack) {
            playNextAutomatically();
          }
        }
      );

      await AudioPlayer.onPlaybackStatusChange(
        { audioId: NATIVE_AUDIO_ID },
        result => {
          if (result.status === "paused") {
            setAudioStatus("Audio paused.");
          } else if (result.status === "playing") {
            setAudioStatus("Now playing in background.");
          } else if (result.status === "stopped") {
            setAudioStatus("Audio stopped.");
          }
        }
      );

      await AudioPlayer.initialize({
        audioId: NATIVE_AUDIO_ID
      });

      nativeAudioReady = true;
    } else {
      await AudioPlayer.stop({
        audioId: NATIVE_AUDIO_ID
      });

      await AudioPlayer.changeAudioSource({
        audioId: NATIVE_AUDIO_ID,
        source
      });

      await AudioPlayer.changeMetadata({
        audioId: NATIVE_AUDIO_ID,
        friendlyTitle: "HG QURAN Recitation",
        albumTitle: "HG QURAN",
        artistName: "Quran Recitation"
      });

      await AudioPlayer.initialize({
        audioId: NATIVE_AUDIO_ID
      });

      nativeAudioReady = true;
    }

    return true;
  } finally {
    nativeAudioBusy = false;
  }
}

/* ==========================================
   AUDIO SELECTOR
========================================== */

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

    select.value = String(audioSurahNumber);
  } catch {
    select.innerHTML =
      '<option value="">Connect to internet first</option>';

    setAudioStatus("Unable to load Surah list.");
  }
}

/* ==========================================
   STOP AUDIO
========================================== */

function clearPlayerSource() {
  const player = $("audioPlayer");
  if (!player) return;

  player.pause();
  player.removeAttribute("src");
  player.load();

  if (player.dataset.objectUrl) {
    URL.revokeObjectURL(player.dataset.objectUrl);
    delete player.dataset.objectUrl;
  }
}

async function stopAudio(
  invalidate = true,
  preserveContinuous = false,
  preserveTransition = false
) {
  if (invalidate) audioGeneration++;

  if (!preserveContinuous) {
    isContinuousPlaying = false;
  }

  clearPlayerSource();

  if (isNative && nativeAudioCreated && AudioPlayer) {
    try {
      await AudioPlayer.stop({
        audioId: NATIVE_AUDIO_ID
      });
    } catch (error) {
      console.warn("Native audio stop:", error);
    }
  }

  audioQueue = [];
  audioIndex = 0;

  // A kiyaye kariyar sauyawa idan ana zuwa Surah ta gaba.
  if (!preserveTransition) {
    isChangingTrack = false;
    lastAdvancedTrackKey = "";
  }
}

/* ==========================================
   PREPARE AUDIO
========================================== */

async function prepareAudio(surahOverride, keepPlaying = false) {
  const surah = Number(
    surahOverride || $("audioSurah")?.value
  );

  const reciter = $("audioReciter")?.value;

  if (!surah || !reciter) {
    setAudioStatus("Select a Surah and reciter.");
    return false;
  }

  const shouldContinue = keepPlaying && isContinuousPlaying;
  const generation = ++audioGeneration;

  // Kada a saki transition lock yayin sauya Surah.
  await stopAudio(false, shouldContinue, keepPlaying);

  audioSurahNumber = surah;
  setAudioStatus("Preparing audio...");

  try {
    const data = await apiGet(
      `${API}/surah/${surah}/${reciter}`
    );

    if (generation !== audioGeneration) return false;

    if (!Array.isArray(data.ayahs) || !data.ayahs.length) {
      throw new Error("No Ayahs returned.");
    }

    // Kada a bar wata aya a ɓoye idan babu audio link.
    const missingAudio = data.ayahs.find(
      ayah => !ayah.audio
    );

    if (missingAudio) {
      throw new Error(
        `Audio missing for Ayah ${missingAudio.numberInSurah}`
      );
    }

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
      // API ayahs suna zuwa a jere; muna kiyaye wannan jerin.
      audioQueue = data.ayahs.map(ayah => ({
        id: `${reciter}-${surah}-${ayah.numberInSurah}`,
        ayahNumber: Number(ayah.numberInSurah),
        url: ayah.audio
      }));
    }

    // Tabbatar da cewa jerin ayoyin bai rasa wata aya ba.
    for (let i = 0; i < audioQueue.length; i++) {
      const expected = i + 1;
      const actual = audioQueue[i].ayahNumber ??
        Number(audioQueue[i].id.slice(prefix.length));

      if (actual !== expected) {
        throw new Error(
          `Ayah order problem: expected ${expected}, got ${actual}`
        );
      }
    }

    audioIndex = 0;

    // Kada a share kariyar tsohuwar sanarwa yayin auto-transition.
    if (!keepPlaying) {
      lastAdvancedTrackKey = "";
    }

    setAudioStatus(
      `Audio ready. ${audioQueue.length} Ayahs loaded in order.`
    );

    return true;

  } catch (error) {
    console.error("Prepare audio error:", error);

    if (generation === audioGeneration) {
      setAudioStatus(
        "Audio could not load completely. No Ayah was skipped. Check internet and try again."
      );
    }

    return false;
  }
}

/* ==========================================
   PLAY CURRENT AUDIO
========================================== */

async function playCurrentAudio() {
  const item = audioQueue[audioIndex];
  if (!item) return false;

  const generation = audioGeneration;

  updateAudioTitle();

  try {
    if (isNative && item.url) {
      clearPlayerSource();

      await setupNativeAudio(item.url);

      if (generation !== audioGeneration) return false;

      await AudioPlayer.play({
        audioId: NATIVE_AUDIO_ID
      });

      if (generation !== audioGeneration) {
        await AudioPlayer.pause({
          audioId: NATIVE_AUDIO_ID
        });
        return false;
      }

      setAudioStatus(
        `Playing Surah ${audioSurahNumber}, Ayah ${audioIndex + 1}.`
      );

      return true;
    }

    const player = $("audioPlayer");

    if (!player) {
      throw new Error("Audio player element not found.");
    }

    clearPlayerSource();

    let url = item.url;

    if (item.blob) {
      url = URL.createObjectURL(item.blob);
      player.dataset.objectUrl = url;
    }

    if (!url) {
      throw new Error("Audio URL is missing.");
    }

    player.src = url;
    player.load();

    await player.play();

    if (generation !== audioGeneration) {
      player.pause();
      return false;
    }

    setAudioStatus(
      `Playing Surah ${audioSurahNumber}, Ayah ${audioIndex + 1}.`
    );

    return true;

  } catch (error) {
    console.error("Audio playback error:", error);

    if (generation === audioGeneration) {
      setAudioStatus(
        `Ayah ${audioIndex + 1} could not play. Playback stopped so it will not skip this Ayah.`
      );
    }

    return false;
  }
}

/* ==========================================
   NEXT AYAH / NEXT SURAH
========================================== */

async function playNextAutomatically() {
  if (!isContinuousPlaying || isChangingTrack) return;

  const endedTrackKey =
    `${audioGeneration}:${audioSurahNumber}:${audioIndex}`;

  // Hana aya guda ta wuce sau biyu saboda duplicate end event.
  if (lastAdvancedTrackKey === endedTrackKey) return;

  lastAdvancedTrackKey = endedTrackKey;
  isChangingTrack = true;

  try {
    if (audioIndex < audioQueue.length - 1) {
      audioIndex++;

      const started = await playCurrentAudio();

      if (!started) {
        isContinuousPlaying = false;
        setAudioStatus(
          `An tsaya a Ayah ${audioIndex + 1}. Ba a tsallake ta ba. Duba internet sannan ka sake gwadawa.`
        );
      }

      return;
    }

    // An gama Surah; sai a shiga Surah ta gaba.
    if (audioSurahNumber >= 114) {
      isContinuousPlaying = false;

      setAudioStatus(
        "Alhamdulillah! An kammala karatun Al-Qur'ani."
      );

      if ($("audioTitle")) {
        $("audioTitle").textContent = "Quran Completed";
      }

      return;
    }

    const nextSurah = audioSurahNumber + 1;

    if ($("audioSurah")) {
      $("audioSurah").value = String(nextSurah);
    }

    setAudioStatus("Ana shirya Surah ta gaba...");

    const ready = await prepareAudio(nextSurah, true);

    if (!ready) {
      isContinuousPlaying = false;

      setAudioStatus(
        `Ba a samu Surah ${nextSurah} ba. Ba a tsallake zuwa wata Surah ba. Danna Play bayan an gyara internet.`
      );

      return;
    }

    if (isContinuousPlaying) {
      const started = await playCurrentAudio();

      if (!started) {
        isContinuousPlaying = false;
        setAudioStatus(
          `Surah ${nextSurah}, Ayah 1 ba ta kunna ba. Ba a tsallake ta ba.`
        );
      }
    }

  } catch (error) {
    console.error("Next Ayah error:", error);

    isContinuousPlaying = false;
    setAudioStatus(
      "Audio ya tsaya saboda matsala. Ba a tsallake aya ba."
    );

  } finally {
    isChangingTrack = false;
  }
}

/* ==========================================
   PLAY BUTTON
========================================== */

$("playAudio")?.addEventListener("click", async () => {
  const selectedSurah = Number($("audioSurah")?.value);

  if (!selectedSurah) {
    setAudioStatus("Please select a Surah.");
    return;
  }

  const player = $("audioPlayer");

  if (
    !audioQueue.length ||
    selectedSurah !== audioSurahNumber
  ) {
    isContinuousPlaying = false;

    const ready = await prepareAudio(selectedSurah);

    if (!ready) return;
  } else {
    if (
      isNative &&
      nativeAudioCreated &&
      nativeAudioReady &&
      AudioPlayer
    ) {
      try {
        const status = await AudioPlayer.isPlaying({
          audioId: NATIVE_AUDIO_ID
        });

        if (!status.isPlaying) {
          isContinuousPlaying = true;

          await AudioPlayer.play({
            audioId: NATIVE_AUDIO_ID
          });

          setAudioStatus("Now playing.");
          return;
        }
      } catch (error) {
        console.warn(error);
      }
    }

    if (player?.src && player.paused) {
      isContinuousPlaying = true;

      try {
        await player.play();
        setAudioStatus("Now playing.");
      } catch {
        setAudioStatus("Press Play again to start audio.");
      }

      return;
    }
  }

  isContinuousPlaying = true;

  const started = await playCurrentAudio();

  if (!started) {
    isContinuousPlaying = false;
  }
});

/* ==========================================
   PAUSE BUTTON
========================================== */

$("pauseAudio")?.addEventListener("click", async () => {
  isContinuousPlaying = false;

  if (isNative && nativeAudioCreated && AudioPlayer) {
    try {
      await AudioPlayer.pause({
        audioId: NATIVE_AUDIO_ID
      });
    } catch (error) {
      console.warn(error);
    }
  }

  $("audioPlayer")?.pause();
  setAudioStatus("Audio paused.");
});

/* ==========================================
   PREVIOUS
========================================== */

$("previousAudio")?.addEventListener("click", async () => {
  if (!audioQueue.length) {
    const ready = await prepareAudio();
    if (!ready) return;
  }

  if (audioIndex > 0) {
    audioIndex--;
    lastAdvancedTrackKey = "";
    isContinuousPlaying = true;

    const started = await playCurrentAudio();

    if (!started) isContinuousPlaying = false;
  } else {
    setAudioStatus("This is the first Ayah.");
  }
});

/* ==========================================
   NEXT
========================================== */

$("nextAudio")?.addEventListener("click", async () => {
  if (!audioQueue.length) {
    const ready = await prepareAudio();
    if (!ready) return;
  }

  isContinuousPlaying = true;

  if (audioIndex < audioQueue.length - 1) {
    audioIndex++;
    lastAdvancedTrackKey = "";

    const started = await playCurrentAudio();

    if (!started) isContinuousPlaying = false;
  } else {
    await playNextAutomatically();
  }
});

/* ==========================================
   HTML AUDIO ENDED
========================================== */

$("audioPlayer")?.addEventListener("ended", () => {
  if (isContinuousPlaying) {
    playNextAutomatically();
  }
});

$("audioPlayer")?.addEventListener("error", () => {
  if (isContinuousPlaying) {
    isContinuousPlaying = false;

    setAudioStatus(
      "Audio connection interrupted. Playback stopped; the next Ayah will not be skipped."
    );
  }
});

/* ==========================================
   CHANGE SURAH
========================================== */

$("audioSurah")?.addEventListener("change", async () => {
  await stopAudio();

  audioSurahNumber = Number($("audioSurah").value);

  if ($("audioTitle")) {
    $("audioTitle").textContent = "Choose Play to begin";
  }

  setAudioStatus("Surah selected. Press Play.");
});

/* ==========================================
   CHANGE RECITER
========================================== */

$("audioReciter")?.addEventListener("change", async () => {
  await stopAudio();

  if ($("audioTitle")) {
    $("audioTitle").textContent = "Choose Play to begin";
  }

  setAudioStatus("Reciter changed. Press Play.");
});

/* ==========================================
   DOWNLOAD SELECTED SURAH
========================================== */

$("downloadAudio")?.addEventListener(
  "click",
  downloadSelectedAudio
);

async function downloadSelectedAudio() {
  const surah = Number($("audioSurah")?.value);
  const reciter = $("audioReciter")?.value;

  if (!surah || !reciter) return;

  if ($("downloadStatus")) {
    $("downloadStatus").textContent =
      "Preparing download...";
  }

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
          throw new Error("Audio download failed");
        }

        await saveAudio(id, await response.blob());
      }

      completed++;

      if ($("downloadStatus")) {
        $("downloadStatus").textContent =
          `Downloading... ${completed}/${data.ayahs.length}`;
      }
    }

    if ($("downloadStatus")) {
      $("downloadStatus").textContent =
        "Download completed. Audio is saved on this device.";
    }

  } catch (error) {
    console.error(error);

    if ($("downloadStatus")) {
      $("downloadStatus").textContent =
        "Download failed. Check internet and device storage.";
    }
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
   APP START
========================================== */

showPage("homePage");
