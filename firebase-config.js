// =====================================================================
//  FIREBASE SETTINGS
//  Follow FIREBASE_SETUP.md, then paste your project's values below.
//  These values are not secret: every website that uses Firebase shows
//  them to visitors. What keeps your data safe is firestore.rules.
// =====================================================================
export const firebaseConfig = {
  apiKey: "AIzaSyDN4Wb1XL3Ba2-SRJ7znVrvZUdsKNk3EJo",
  authDomain: "izdhfs-website.firebaseapp.com",
  projectId: "izdhfs-website",
  storageBucket: "izdhfs-website.firebasestorage.app",
  messagingSenderId: "633744676597",
  appId: "1:633744676597:web:811d4296fa9b22e4d257bc",
  measurementId: "G-CVFV7XMDHK",
};

// Your own account's User UID (step 6 of FIREBASE_SETUP.md).
// It lets the site show "delete" buttons on everyone's posts for you.
// Put the same UID in firestore.rules so the database actually allows it.
export const OWNER_UID = "6KTVkclyGbf1cirHlfQ2s7NTGCq1";
