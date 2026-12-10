# Connecting the login and discussion board to Firebase

The login window and the BOARD page are already built. They need a free Firebase
project to store accounts and posts. This takes about 10 minutes.

## 1. Create a Firebase project
1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project** (or **Add project**), give it a name (for example `izdhfs-website`).
3. Google Analytics is not needed. You can turn it off.

## 2. Turn on email and password login
1. In the left menu: **Build → Authentication → Get started**.
2. Open the **Sign-in method** tab, choose **Email/Password**, switch on the first toggle, and **Save**.

## 3. Create the database
1. In the left menu: **Build → Firestore Database → Create database**.
2. Pick a location close to you (for example `asia-northeast3 (Seoul)`). It can't be changed later.
3. Choose **Start in production mode** and finish.

## 4. Copy your settings into the website
1. Click the gear icon next to **Project Overview → Project settings**.
2. Under **Your apps**, click the web icon **</>**, give it a nickname (for example `website`) and **Register app**.
   You don't need Firebase Hosting for this.
3. Firebase shows a block of code with `const firebaseConfig = { ... }`.
4. Copy the six values (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`)
   into **firebase-config.js**, replacing the `PASTE_...` placeholders.

These values are not passwords. Every Firebase website shows them to visitors.
Your data is protected by the security rules in the next step.

## 5. Publish the security rules
1. Go to **Firestore Database → Rules**.
2. Delete everything there and paste the whole contents of **firestore.rules**.
3. Click **Publish**.

Without this step, nobody can read or post (production mode blocks everything by default).

## 6. Make yourself the owner (lets you delete any post or comment)
1. Open the website, click **log in → sign up**, and create your own account.
2. In the Firebase console go to **Authentication → Users** and copy the **User UID** of your account.
3. Paste it in two places:
   - **firebase-config.js**: `export const OWNER_UID = "your-uid";`
   - **firestore.rules**: replace `PASTE_YOUR_UID_HERE`, then paste the rules into the console again and **Publish**.

## 7. When you put the website online
Go to **Authentication → Settings → Authorized domains** and add your website's address
(for example `yourname.github.io`). `localhost` is already allowed for testing.

## Good to know
- Sign-up asks for a nickname, email and password (at least 6 characters). Passwords are handled by
  Firebase; the website never sees or stores them.
- Anyone can read the board. Only logged-in people can post, comment and like.
- People can delete their own posts and comments. A post's author can also delete comments on it.
  You (the owner) can delete anything.
- Each person can like a post once; the rules block fake likes and posting under someone else's name.
- The free Firebase plan (Spark) is plenty for a personal site.
- If spam ever becomes a problem, Firebase **App Check** and email verification can be added later.
