/**
 * The same static site as server-plain.ts, now on Butter.
 * Compare the two files: routing, Content-Type and errors are handled for us.
 */
import path from "node:path";
import Butter from "../butter/butter";
import { json, logger } from "../butter/middleware";

const PORT = 4060;
const PUBLIC_DIR = path.join(__dirname, "public");

const app = new Butter();

app.beforeEach(logger());
app.beforeEach(json());

app.get("/", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));
app.get("/styles.css", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "styles.css")));
app.get("/scripts.js", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "scripts.js")));

// Thanks to the json() middleware the body is already parsed here.
// There are no real users on this site, so valid input is still rejected.
app.post("/login", (req, res) => {
  const { username, password } = (req.body ?? {}) as { username?: string; password?: string };

  if (!username || !password) {
    return res.status(400).json({ error: "Username and password are required." });
  }

  res.status(401).json({ error: `Bad login info for "${username}".` });
});

app.listen(PORT, () => {
  console.log(`[butter] simple-web on http://localhost:${PORT}`);
});
