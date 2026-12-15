/**
 * Poster - a small social feed built on Butter.
 *
 * The frontend is a single page (public/index.html) that renders itself with
 * JavaScript and talks to the JSON API under /api.
 * Logging in creates a session; its token is kept in an HttpOnly cookie.
 */
import path from "node:path";
import Butter from "../butter/butter";
import type { Middleware } from "../butter/butter";
import { json, logger } from "../butter/middleware";
import {
  createPost,
  createSession,
  deleteSession,
  findUserById,
  findUserByUsername,
  getSessionUserId,
  listPosts,
  toPublicUser,
  updateUser,
} from "./data";

// Port comes from the command line (`tsx server.ts 9001`), then PORT, then 8080.
// That lets us start several copies of the same app behind the proxy.
const PORT = Number(process.argv[2]) || Number(process.env.PORT) || 8080;
const INSTANCE = `poster:${PORT}`;
const PUBLIC_DIR = path.join(__dirname, "public");
const SESSION_COOKIE = "poster_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // a week, in seconds

/** Paths the frontend router knows. All of them get the same HTML page. */
const PAGES = new Set(["/", "/login", "/profile", "/new-post"]);

/** API routes that need a logged-in user. */
const PROTECTED = new Set(["GET /api/user", "PUT /api/user", "POST /api/posts", "DELETE /api/logout"]);

const servePages: Middleware = async (req, res, next) => {
  if (req.method === "GET" && PAGES.has(req.path)) {
    return res.sendFile(path.join(PUBLIC_DIR, "index.html"));
  }
  await next();
};

const requireAuth: Middleware = async (req, res, next) => {
  if (!PROTECTED.has(`${req.method} ${req.path}`)) return next();

  const userId = getSessionUserId(req.cookies[SESSION_COOKIE]);
  if (userId === undefined || !findUserById(userId)) {
    return res.status(401).json({ error: "Please log in first." });
  }

  req.userId = userId;
  await next();
};

/** Read string fields from req.body, trimming whitespace. */
function readFields(body: unknown, ...names: string[]) {
  const source = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const result: Record<string, string | undefined> = {};
  for (const name of names) {
    const value = source[name];
    result[name] = typeof value === "string" ? value.trim() : undefined;
  }
  return result;
}

const app = new Butter();

// Tell the client which copy of the app answered (handy behind the proxy).
app.beforeEach(async (req, res, next) => {
  res.setHeader("X-Served-By", INSTANCE);
  await next();
});
app.beforeEach(logger());
app.beforeEach(json());
app.beforeEach(servePages);
app.beforeEach(requireAuth);

// ---------- static files ----------
app.get("/styles.css", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "styles.css")));
app.get("/scripts.js", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "scripts.js")));

// ---------- auth ----------
app.post("/api/login", (req, res) => {
  const { username, password } = readFields(req.body, "username", "password");

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  const user = findUserByUsername(username);
  if (!user || user.password !== password) {
    return res.status(401).json({ error: "Invalid username or password." });
  }

  const token = createSession(user.id);
  res
    .cookie(SESSION_COOKIE, token, { maxAge: SESSION_MAX_AGE })
    .json({ message: "Logged in.", user: toPublicUser(user) });
});

app.delete("/api/logout", (req, res) => {
  deleteSession(req.cookies[SESSION_COOKIE]);
  res.clearCookie(SESSION_COOKIE).json({ message: "Logged out." });
});

// ---------- current user ----------
app.get("/api/user", (req, res) => {
  const user = findUserById(req.userId!)!;
  res.json(toPublicUser(user));
});

app.put("/api/user", (req, res) => {
  const user = findUserById(req.userId!)!;
  const { name, username, password } = readFields(req.body, "name", "username", "password");

  if (name === "" || username === "") {
    return res.status(400).json({ error: "Name and username cannot be empty." });
  }
  if (username && !/^[a-z0-9._]{3,20}$/i.test(username)) {
    return res
      .status(400)
      .json({ error: "Username must be 3-20 characters: letters, digits, dots, underscores." });
  }
  if (username && username !== user.username && findUserByUsername(username)) {
    return res.status(409).json({ error: "This username is already taken." });
  }
  if (password !== undefined && password !== "" && password.length < 4) {
    return res.status(400).json({ error: "Password must be at least 4 characters." });
  }

  updateUser(user, { name, username, password });
  res.json({ message: "Profile updated.", user: toPublicUser(user) });
});

// ---------- posts ----------
app.get("/api/posts", (req, res) => {
  res.json(listPosts());
});

app.post("/api/posts", (req, res) => {
  const { title, body } = readFields(req.body, "title", "body");

  if (!title || !body) {
    return res.status(400).json({ error: "Title and body are required." });
  }
  if (title.length > 120) {
    return res.status(400).json({ error: "Title must be at most 120 characters." });
  }

  res.status(201).json(createPost(req.userId!, title, body));
});

app.listen(PORT, () => {
  console.log(`[${INSTANCE}] running on http://localhost:${PORT}`);
});
