// =====================================================================
//  LOGIN / SIGN UP + DISCUSSION BOARD (Firebase)
//  Settings live in firebase-config.js. Database security lives in firestore.rules.
//  Everything people type is shown with textContent, never as HTML,
//  so nobody can inject code into the page through a post or comment.
// =====================================================================
import { firebaseConfig, OWNER_UID } from "./firebase-config.js";

const SDK = "https://www.gstatic.com/firebasejs/10.12.2/";
const configured = !!firebaseConfig?.apiKey && !firebaseConfig.apiKey.startsWith("PASTE");

// ---------- small helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function timeAgo(ts) {
  const d = ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null;
  if (!d) return "just now";
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  if (s < 86400 * 7) return Math.floor(s / 86400) + "d ago";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
const AUTH_ERRORS = {
  "auth/email-already-in-use": "That email already has an account. Try logging in.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/weak-password": "Use at least 6 characters for the password.",
  "auth/invalid-credential": "Wrong email or password.",
  "auth/wrong-password": "Wrong email or password.",
  "auth/user-not-found": "Wrong email or password.",
  "auth/missing-password": "Enter your password.",
  "auth/too-many-requests": "Too many tries. Wait a minute and try again.",
  "auth/network-request-failed": "No internet connection.",
};
const friendly = err => AUTH_ERRORS[err?.code] || "Something went wrong" + (err?.code ? ` (${err.code})` : "") + ".";

// ---------- page elements ----------
const accountBtn = $("#account-btn");
const accountMenu = $("#account-menu");
const authModal = $("#auth-modal");
const authForm = $("#auth-form");
const authMsg = $("#auth-msg");
const authSubmit = $(".auth-submit", authModal);
const notice = $("#db-notice");
const listView = $("#db-list-view");
const postView = $("#db-post-view");
const postsEl = $("#db-posts");
const newBtn = $("#db-new-btn");
const newForm = $("#db-new-form");
const newError = $("#db-new-error");

// ---------- login / sign up window ----------
let authMode = "login";
function setAuthMode(mode) {
  authMode = mode;
  authModal.dataset.mode = mode;
  authModal.querySelectorAll(".auth-tabs button").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
  authSubmit.textContent = mode === "login" ? "log in" : "create account";
  $("#auth-password").autocomplete = mode === "login" ? "current-password" : "new-password";
  authMsg.textContent = ""; authMsg.className = "auth-msg";
}
function openAuth(mode = "login", message = "") {
  setAuthMode(mode);
  authModal.classList.add("open");
  if (message) { authMsg.textContent = message; }
  setTimeout(() => (mode === "signup" ? $("#auth-name") : $("#auth-email")).focus(), 50);
}
const closeAuth = () => authModal.classList.remove("open");
authModal.querySelectorAll(".auth-tabs button").forEach(b => b.addEventListener("click", () => setAuthMode(b.dataset.mode)));
$(".v-close", authModal).addEventListener("click", closeAuth);
authModal.addEventListener("click", e => { if (e.target === authModal) closeAuth(); });
addEventListener("keydown", e => { if (e.key === "Escape") { closeAuth(); accountMenu.hidden = true; } });

const showAuthError = text => { authMsg.textContent = text; authMsg.className = "auth-msg error"; };
const showAuthInfo = text => { authMsg.textContent = text; authMsg.className = "auth-msg info"; };

// ---------- not set up yet: show the interface, explain what's missing ----------
if (!configured) {
  notice.hidden = false;
  notice.textContent = "The board isn't connected yet. Follow FIREBASE_SETUP.md and paste your Firebase settings into firebase-config.js.";
  postsEl.replaceChildren(el("p", "db-empty", "Posts will appear here once Firebase is connected."));
  accountBtn.addEventListener("click", () => openAuth("login"));
  newBtn.addEventListener("click", () => openAuth("login"));
  authForm.addEventListener("submit", e => { e.preventDefault(); showAuthError("Login isn't connected yet: Firebase settings are missing (see FIREBASE_SETUP.md)."); });
  $("#auth-forgot").addEventListener("click", () => showAuthError("Login isn't connected yet."));
} else {
  start().catch(err => {
    console.error(err);
    notice.hidden = false;
    notice.textContent = "Couldn't connect to the board. Check your internet connection and the settings in firebase-config.js.";
  });
}

async function start() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + "firebase-app.js"),
    import(SDK + "firebase-auth.js"),
    import(SDK + "firebase-firestore.js"),
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);

  let user = null;
  let sort = "new";
  let posts = [];
  let liked = new Set();
  let commentCounts = new Map();
  let openPostId = null;
  let unsubPosts = null, unsubComments = null;

  const canDelete = item => !!user && (item.authorId === user.uid || (OWNER_UID && user.uid === OWNER_UID));
  const requireLogin = msg => { if (user) return true; openAuth("login", msg); return false; };

  // ----- account button -----
  accountBtn.addEventListener("click", e => {
    e.stopPropagation();
    if (!user) return openAuth("login");
    accountMenu.hidden = !accountMenu.hidden;
  });
  document.addEventListener("click", e => { if (!accountMenu.contains(e.target)) accountMenu.hidden = true; });
  $("#account-logout").addEventListener("click", async () => { accountMenu.hidden = true; await A.signOut(auth); });

  // ----- sign up / log in -----
  authForm.addEventListener("submit", async e => {
    e.preventDefault();
    const email = $("#auth-email").value.trim();
    const password = $("#auth-password").value;
    authSubmit.disabled = true;
    try {
      if (authMode === "signup") {
        const name = $("#auth-name").value.trim();
        if (name.length < 2 || name.length > 20) throw { msg: "Pick a nickname between 2 and 20 characters." };
        if (password !== $("#auth-password2").value) throw { msg: "The two passwords don't match." };
        const cred = await A.createUserWithEmailAndPassword(auth, email, password);
        await A.updateProfile(cred.user, { displayName: name });
        await cred.user.getIdToken(true);          // refresh so the database sees the nickname
        user = cred.user;
        updateAccountUI();
      } else {
        await A.signInWithEmailAndPassword(auth, email, password);
      }
      authForm.reset();
      closeAuth();
    } catch (err) {
      showAuthError(err.msg || friendly(err));
    } finally {
      authSubmit.disabled = false;
    }
  });
  $("#auth-forgot").addEventListener("click", async () => {
    const email = $("#auth-email").value.trim();
    if (!email) return showAuthError("Type your email above first, then press this again.");
    try {
      await A.sendPasswordResetEmail(auth, email);
      showAuthInfo("If that email has an account, a reset link is on its way.");
    } catch (err) { showAuthError(friendly(err)); }
  });

  function updateAccountUI() {
    accountBtn.textContent = user ? (user.displayName || "account") + " ▾" : "log in";
    $("#account-email").textContent = user?.email || "";
    document.body.classList.toggle("signed-in", !!user);
  }
  A.onAuthStateChanged(auth, async u => {
    user = u;
    updateAccountUI();
    await refreshLiked();
    if (openPostId) renderPost(); else renderList();
  });

  // ----- list of posts -----
  document.querySelectorAll(".db-sort button").forEach(b => b.addEventListener("click", () => {
    sort = b.dataset.sort;
    document.querySelectorAll(".db-sort button").forEach(x => x.classList.toggle("active", x === b));
    subscribePosts();
  }));

  function subscribePosts() {
    unsubPosts?.();
    const q = F.query(F.collection(db, "posts"), F.orderBy(sort === "new" ? "createdAt" : "likeCount", "desc"), F.limit(50));
    unsubPosts = F.onSnapshot(q, snap => {
      posts = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      if (sort === "top") posts.sort((a, b) => (b.likeCount - a.likeCount) || ((b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
      if (openPostId) renderPost(); else renderList();
      refreshLiked().then(() => (openPostId ? renderPost() : renderList()));
      refreshCommentCounts();
    }, err => {
      console.error(err);
      notice.hidden = false;
      notice.textContent = "Couldn't load posts. If you just set up Firebase, check that Firestore is created and the rules are published.";
    });
  }

  async function refreshLiked() {
    if (!user) { liked = new Set(); return; }
    const uid = user.uid;
    const results = await Promise.all(posts.map(p =>
      F.getDoc(F.doc(db, "posts", p.id, "likes", uid)).then(s => (s.exists() ? p.id : null)).catch(() => null)));
    if (user?.uid === uid) liked = new Set(results.filter(Boolean));
  }

  async function refreshCommentCounts() {
    await Promise.all(posts.map(p =>
      F.getCountFromServer(F.collection(db, "posts", p.id, "comments"))
        .then(c => commentCounts.set(p.id, c.data().count)).catch(() => {})));
    if (!openPostId) renderList();
  }

  function likeButton(p) {
    const on = liked.has(p.id);
    const b = el("button", "like-btn" + (on ? " on" : ""), (on ? "♥ " : "♡ ") + (p.likeCount || 0));
    b.setAttribute("aria-label", on ? "Unlike" : "Like");
    b.addEventListener("click", e => { e.stopPropagation(); toggleLike(p, b); });
    return b;
  }

  function renderList() {
    listView.hidden = false; postView.hidden = true;
    if (!posts.length) {
      postsEl.replaceChildren(el("p", "db-empty", "No posts yet. Be the first to write something!"));
      return;
    }
    postsEl.replaceChildren(...posts.map(p => {
      const row = el("article", "post-row");
      row.tabIndex = 0;
      const main = el("div", "pr-main");
      main.append(el("h3", "", p.title), el("p", "pr-excerpt", p.body),
        el("span", "pr-meta", `${p.authorName || "someone"} · ${timeAgo(p.createdAt)}`));
      const side = el("div", "pr-side");
      const count = commentCounts.get(p.id);
      side.append(likeButton(p), el("span", "pr-comments", `${count ?? "–"} comment${count === 1 ? "" : "s"}`));
      row.append(main, side);
      const open = () => openPost(p.id);
      row.addEventListener("click", open);
      row.addEventListener("keydown", e => { if (e.key === "Enter") open(); });
      return row;
    }));
  }

  // ----- write a new post -----
  newBtn.addEventListener("click", () => {
    if (!requireLogin("Log in to write a post.")) return;
    newForm.hidden = !newForm.hidden;
    if (!newForm.hidden) $("#db-title").focus();
  });
  $("#db-cancel").addEventListener("click", () => { newForm.hidden = true; newForm.reset(); newError.textContent = ""; });
  newForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (!requireLogin("Log in to write a post.")) return;
    const title = $("#db-title").value.trim(), body = $("#db-body").value.trim();
    if (!title || !body) { newError.textContent = "Add a title and some text."; return; }
    const btn = $("button[type=submit]", newForm);
    btn.disabled = true; newError.textContent = "";
    try {
      await F.addDoc(F.collection(db, "posts"), {
        title, body, authorId: user.uid, authorName: user.displayName || "someone",
        createdAt: F.serverTimestamp(), likeCount: 0,
      });
      newForm.reset(); newForm.hidden = true;
    } catch (err) {
      console.error(err);
      newError.textContent = "Couldn't post. Try logging out and in again.";
    } finally { btn.disabled = false; }
  });

  // ----- likes: one per person, stored as posts/{post}/likes/{yourUID} -----
  async function toggleLike(p, btn) {
    if (!requireLogin("Log in to like posts.")) return;
    const on = liked.has(p.id);
    btn.disabled = true;
    const batch = F.writeBatch(db);
    const likeRef = F.doc(db, "posts", p.id, "likes", user.uid);
    const postRef = F.doc(db, "posts", p.id);
    if (on) { batch.delete(likeRef); batch.update(postRef, { likeCount: F.increment(-1) }); }
    else { batch.set(likeRef, { createdAt: F.serverTimestamp() }); batch.update(postRef, { likeCount: F.increment(1) }); }
    try {
      await batch.commit();
      on ? liked.delete(p.id) : liked.add(p.id);
    } catch (err) { console.error(err); }
    btn.disabled = false;
    if (openPostId) renderPost(); else renderList();
  }

  // ----- one post with its comments -----
  function openPost(id) {
    openPostId = id;
    unsubComments?.();
    const q = F.query(F.collection(db, "posts", id, "comments"), F.orderBy("createdAt", "asc"));
    let comments = [];
    unsubComments = F.onSnapshot(q, snap => {
      if (openPostId !== id) return;              // a late update for a post we already left
      comments = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
      renderPost.comments = comments;
      commentCounts.set(id, comments.length);
      renderPost();
    });
    renderPost.comments = [];
    renderPost();
    scrollTo({ top: 0, behavior: "smooth" });
  }
  function closePost() {
    openPostId = null;
    unsubComments?.(); unsubComments = null;
    renderList();
  }
  addEventListener("hashchange", () => { if (location.hash !== "#discussion" && openPostId) closePost(); });

  function renderPost() {
    if (!openPostId) return renderList();
    const p = posts.find(x => x.id === openPostId);
    listView.hidden = true; postView.hidden = false;
    const back = el("button", "db-back", "← all posts");
    back.addEventListener("click", closePost);
    if (!p) { postView.replaceChildren(back, el("p", "db-empty", "This post was deleted.")); return; }

    const head = el("div", "pv-head");
    head.append(el("h2", "", p.title), el("span", "pr-meta", `${p.authorName || "someone"} · ${timeAgo(p.createdAt)}`));
    const body = el("p", "pv-body", p.body);
    const actions = el("div", "pv-actions");
    actions.append(likeButton(p));
    if (canDelete(p)) {
      const del = el("button", "db-ghost danger", "delete post");
      del.addEventListener("click", () => deletePost(p));
      actions.append(del);
    }

    const comments = renderPost.comments || [];
    const cHead = el("h4", "pv-comments-title", `Comments (${comments.length})`);
    const list = el("div", "comment-list");
    if (!comments.length) list.append(el("p", "db-empty small", "No comments yet."));
    comments.forEach(c => {
      const item = el("div", "comment");
      const meta = el("div", "c-meta");
      meta.append(el("b", "", c.authorName || "someone"), el("span", "", " · " + timeAgo(c.createdAt)));
      if (canDelete(c) || canDelete(p)) {
        const del = el("button", "c-del", "delete");
        del.addEventListener("click", async () => {
          if (!confirm("Delete this comment?")) return;
          try { await F.deleteDoc(F.doc(db, "posts", p.id, "comments", c.id)); } catch (err) { console.error(err); alert("Couldn't delete it."); }
        });
        meta.append(del);
      }
      item.append(meta, el("p", "c-text", c.text));
      list.append(item);
    });

    let commentBox;
    if (user) {
      commentBox = el("form", "comment-form");
      const ta = el("textarea"); ta.rows = 3; ta.maxLength = 1000; ta.placeholder = "Write a comment…"; ta.required = true;
      const err = el("span", "db-error");
      const send = el("button", "db-primary", "comment"); send.type = "submit";
      const row = el("div", "db-form-actions"); row.append(err, send);
      commentBox.append(ta, row);
      commentBox.addEventListener("submit", async e => {
        e.preventDefault();
        const text = ta.value.trim();
        if (!text) return;
        send.disabled = true;
        try {
          await F.addDoc(F.collection(db, "posts", p.id, "comments"), {
            text, authorId: user.uid, authorName: user.displayName || "someone", createdAt: F.serverTimestamp(),
          });
          ta.value = "";
        } catch (e2) { console.error(e2); err.textContent = "Couldn't send it. Try again."; }
        send.disabled = false;
      });
    } else {
      commentBox = el("button", "db-ghost", "log in to comment");
      commentBox.addEventListener("click", () => openAuth("login", "Log in to comment."));
    }

    postView.replaceChildren(back, head, body, actions, cHead, list, commentBox);
  }

  async function deletePost(p) {
    if (!confirm("Delete this post and all its comments? This can't be undone.")) return;
    try {
      const snap = await F.getDocs(F.collection(db, "posts", p.id, "comments"));
      const batch = F.writeBatch(db);
      snap.forEach(d => batch.delete(d.ref));
      batch.delete(F.doc(db, "posts", p.id));
      await batch.commit();
      closePost();
    } catch (err) { console.error(err); alert("Couldn't delete the post."); }
  }

  subscribePosts();
}
