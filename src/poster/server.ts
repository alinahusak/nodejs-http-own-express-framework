/**
 * Poster - a small social feed built on Butter.
 *
 * The frontend is a single page (public/index.html) that renders itself with
 * JavaScript and talks to the JSON API under /api.
 */
import path from "node:path";
import Butter from "../butter/butter";
import type { Middleware } from "../butter/butter";
import { json, logger } from "../butter/middleware";
import { listPosts } from "./data";

const PORT = Number(process.env.PORT) || 8080;
const PUBLIC_DIR = path.join(__dirname, "public");

/** Paths the frontend router knows. All of them get the same HTML page. */
const PAGES = new Set(["/"]);

const servePages: Middleware = async (req, res, next) => {
  if (req.method === "GET" && PAGES.has(req.path)) {
    return res.sendFile(path.join(PUBLIC_DIR, "index.html"));
  }
  await next();
};

const app = new Butter();

app.beforeEach(logger());
app.beforeEach(json());
app.beforeEach(servePages);

// ---------- static files ----------
app.get("/styles.css", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "styles.css")));
app.get("/scripts.js", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "scripts.js")));

// ---------- posts API ----------
app.get("/api/posts", (req, res) => {
  res.json(listPosts());
});

app.listen(PORT, () => {
  console.log(`[poster] running on http://localhost:${PORT}`);
});
