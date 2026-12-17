
import fs from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
const stringsPath = "android/app/src/main/res/values/strings.xml";

let manifest = fs.readFileSync(manifestPath, "utf8");

const permissions = [
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
  "android.permission.WAKE_LOCK"
];

for (const permission of permissions) {
  if (!manifest.includes(`android:name="${permission}"`)) {
    manifest = manifest.replace(
      /<application\b/,
      `    <uses-permission android:name="${permission}" />\n    <application`
    );
  }
}

const service = `
        <service
            android:name="us.mediagrid.capacitorjs.plugins.nativeaudio.AudioPlayerService"
            android:description="@string/audio_player_service_description"
            android:foregroundServiceType="mediaPlayback"
            android:exported="true">
            <intent-filter>
                <action android:name="androidx.media3.session.MediaSessionService" />
            </intent-filter>
        </service>
`;

if (!manifest.includes("AudioPlayerService")) {
  manifest = manifest.replace("</application>", `${service}\n    </application>`);
}

fs.writeFileSync(manifestPath, manifest);

let strings = fs.readFileSync(stringsPath, "utf8");

if (!strings.includes("audio_player_service_description")) {
  strings = strings.replace(
    "</resources>",
    '    <string name="audio_player_service_description">Allows HG QURAN to play recitation audio in the background.</string>\n</resources>'
  );
}

fs.writeFileSync(stringsPath, strings);

console.log("Background audio configuration completed.");
