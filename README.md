# Bright Path Library: native app project

How it stores notes
- The app keeps its own copy of notes.json on the phone and saves every change straight away (a rolling backup, notes.backup.json, is kept too).
- On first launch it starts from www/notes.json. After that the copy on the phone is the one used, so notes stay available offline.
- Cloud sync is built in but switched off. Turn it on by pasting your Firebase config into www/firebase-config.js.

BEFORE YOU BUILD
1. Replace www/notes.json with your real notes.json (restore it from GitHub history if needed). Pictures inside notes are fine.
2. (Optional) Fill in www/firebase-config.js. See "Firebase" below.

BUILD WITHOUT A COMPUTER (GitHub does it)
1. Create a new PRIVATE repo on GitHub and upload everything in this folder, including the hidden .github folder
   (on a phone: Add file > Create new file > type .github/workflows/android.yml and paste the file's text).
2. Open the repo's Actions tab > "Build Android APK" > Run workflow.
3. When it finishes (about 5 to 10 minutes), open the run and download "bright-path-library-apk". Unzip it and install app-debug.apk
   (Android will ask you to allow installing from this source).
That is a test build you can share with teachers directly. For Google Play you need a signed release build (a keystore); do that as a later step.

BUILD ON A COMPUTER
  npm install
  npx cap add android
  npx cap sync android
  npx cap open android      (Android Studio opens; press Run, or Build > Generate Signed Bundle / APK)
Back up your signing key and its password. Without them you cannot update the app later.

FIREBASE (optional cloud sync)
1. console.firebase.google.com > create a project > Build > Firestore Database (production mode) > Authentication > turn on Email/Password > Users > Add user (your editor login).
2. Firestore > Rules, paste this and Publish (change the email):

   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /notes/{doc} {
         allow read: if true;
         allow write: if request.auth != null && request.auth.token.email == "YOUR-EMAIL@example.com";
       }
     }
   }

3. Project settings > Your apps > Web app (</>) > copy the config into www/firebase-config.js, then rebuild the app.
How it behaves once on:
- Everyone sees live updates. Only the signed-in editor can add, edit or delete (editing buttons are hidden for everyone else).
- Editing works offline; changes wait on the phone and send when internet returns. If two devices change the same subject, the newest change wins.
- The first editor sign-in uploads the notes the cloud does not have yet.
- One subject's notes must stay under about 900 KB to sync. Notes with many big pictures stay safe on the phone but will not sync; the status line says so.

Back up: the "Back up notes" button in the footer shares a notes.json file (save it to Drive). "Restore notes" adds a saved file back.
