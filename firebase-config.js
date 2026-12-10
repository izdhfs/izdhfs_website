// =====================================================================
//  FIREBASE SETTINGS
//  Follow FIREBASE_SETUP.md, then paste your project's values below.
//  These values are not secret: every website that uses Firebase shows
//  them to visitors. What keeps your data safe is firestore.rules.
// =====================================================================
export const firebaseConfig = {
  apiKey: "PASTE_API_KEY_HERE",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID",
};

// Your own account's User UID (step 6 of FIREBASE_SETUP.md).
// It lets the site show "delete" buttons on everyone's posts for you.
// Put the same UID in firestore.rules so the database actually allows it.
export const OWNER_UID = "";
