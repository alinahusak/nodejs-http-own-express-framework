/**
 * Poster frontend: a tiny single-page app without any libraries.
 * Each path is a "page" function that renders into #app.
 */

const app = document.getElementById("app");
const nav = document.getElementById("nav");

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

const pages = {
  "/": feedPage,
};

// ---------- render ----------

function renderNav() {
  nav.replaceChildren(link("Feed", "/"));
}

async function render() {
  renderNav();

  const page = pages[location.pathname];
  if (!page) {
    app.replaceChildren(el("p", { className: "error" }, "Page not found."));
    return;
  }

  try {
    app.replaceChildren(...(await page()));
  } catch (err) {
    app.replaceChildren(el("p", { className: "error" }, err.message));
  }
}

window.addEventListener("popstate", render);
render();
