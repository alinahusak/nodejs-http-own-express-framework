/**
 * Poster frontend: a tiny single-page app without any libraries.
 * Each path is a "page" function that renders into #app.
 */

const app = document.getElementById("app");
const nav = document.getElementById("nav");

/** The logged-in user, or null for a guest. */
let currentUser = null;

// ---------- helpers ----------

/** Create an element: el("p", { className: "x" }, "text", childEl) */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? `Request failed with ${res.status}`);
  return data;
}

/** Go to another page without reloading the browser. */
function navigate(path) {
  history.pushState(null, "", path);
  render();
}

function link(text, path) {
  return el("a", {
    href: path,
    textContent: text,
    onclick: (e) => {
      e.preventDefault();
      navigate(path);
    },
  });
}

// ---------- pages ----------

async function feedPage() {
  const posts = await api("GET", "/api/posts");

  if (posts.length === 0) {
    return [el("p", { className: "empty" }, "No posts yet.")];
  }

  return posts.map((post) =>
    el(
      "article",
      { className: "post" },
      el("h2", {}, post.title),
      el("p", {}, post.body),
      el(
        "div",
        { className: "meta" },
        `${post.author ? `${post.author.name} (@${post.author.username})` : "unknown"} · `,
        new Date(post.createdAt).toLocaleString(),
      ),
    ),
  );
}

/**
 * Build a form page. `onSubmit` gets the form values and returns a success
 * message (or navigates away); thrown errors are shown under the form.
 */
function formPage(title, fields, submitText, onSubmit) {
  const message = el("p", { className: "message" });
  const form = el(
    "form",
    { className: "form" },
    el("h1", {}, title),
    ...fields,
    el("button", { type: "submit" }, submitText),
    message,
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    message.className = "message";
    message.textContent = "";
    try {
      const text = await onSubmit(Object.fromEntries(new FormData(form)));
      if (text) message.textContent = text;
    } catch (err) {
      message.className = "message error";
      message.textContent = err.message;
    }
  });

  return [form];
}

function loginPage() {
  if (currentUser) return navigate("/"), [];

  return formPage(
    "Log in",
    [
      el("input", { name: "username", placeholder: "Username", autocomplete: "username", required: true }),
      el("input", {
        name: "password",
        type: "password",
        placeholder: "Password",
        autocomplete: "current-password",
        required: true,
      }),
      el("p", { className: "meta" }, "Demo accounts: olena, taras, iryna - password: butter"),
    ],
    "Log in",
    async (values) => {
      const { user } = await api("POST", "/api/login", values);
      currentUser = user;
      navigate("/");
    },
  );
}

function newPostPage() {
  if (!currentUser) return navigate("/login"), [];

  return formPage(
    "New post",
    [
      el("input", { name: "title", placeholder: "Title", maxLength: 120, required: true }),
      el("textarea", { name: "body", placeholder: "What's on your mind?", required: true }),
    ],
    "Publish",
    async (values) => {
      await api("POST", "/api/posts", values);
      navigate("/");
    },
  );
}

function profilePage() {
  if (!currentUser) return navigate("/login"), [];

  return formPage(
    "Profile",
    [
      el("input", { name: "name", value: currentUser.name, placeholder: "Name", required: true }),
      el("input", { name: "username", value: currentUser.username, placeholder: "Username", required: true }),
      el("input", {
        name: "password",
        type: "password",
        placeholder: "New password (leave empty to keep)",
        autocomplete: "new-password",
      }),
    ],
    "Save",
    async (values) => {
      const { user, message } = await api("PUT", "/api/user", values);
      currentUser = user;
      renderNav();
      return message;
    },
  );
}

async function logout() {
  await api("DELETE", "/api/logout").catch(() => {});
  currentUser = null;
  navigate("/");
}

const pages = {
  "/": feedPage,
  "/login": loginPage,
  "/new-post": newPostPage,
  "/profile": profilePage,
};

// ---------- render ----------

function renderNav() {
  if (currentUser) {
    nav.replaceChildren(
      link("Feed", "/"),
      link("New post", "/new-post"),
      link(`@${currentUser.username}`, "/profile"),
      el("button", { textContent: "Log out", onclick: logout }),
    );
  } else {
    nav.replaceChildren(link("Feed", "/"), link("Log in", "/login"));
  }
}

/** Ask the server who we are. The session cookie is HttpOnly, so JS cannot read it. */
async function loadCurrentUser() {
  try {
    currentUser = await api("GET", "/api/user");
  } catch {
    currentUser = null;
  }
}

let renderId = 0;

async function render() {
  // A page may redirect (start a new render) while this one is in progress.
  // Only the latest render is allowed to touch the DOM.
  const id = ++renderId;
  renderNav();

  const page = pages[location.pathname];
  if (!page) {
    app.replaceChildren(el("p", { className: "error" }, "Page not found."));
    return;
  }

  try {
    const content = await page();
    if (id === renderId) app.replaceChildren(...content);
  } catch (err) {
    if (id === renderId) app.replaceChildren(el("p", { className: "error" }, err.message));
  }
}

window.addEventListener("popstate", render);
loadCurrentUser().then(render);
