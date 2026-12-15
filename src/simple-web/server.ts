/**
 * The same static site as server-plain.ts, now on Butter.
 * Compare the two files: routing, Content-Type and errors are handled for us.
 */
import path from "node:path";
import Butter from "../butter/butter";

const PORT = 4060;
const PUBLIC_DIR = path.join(__dirname, "public");

const app = new Butter();

app.get("/", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "index.html")));
app.get("/styles.css", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "styles.css")));
app.get("/scripts.js", (req, res) => res.sendFile(path.join(PUBLIC_DIR, "scripts.js")));

// Butter cannot read request bodies yet (that comes with middleware),
// so every login attempt is rejected for now.
app.post("/login", (req, res) => {
  res.status(400).json({ error: "Bad login info." });
});

app.listen(PORT, () => {
  console.log(`[butter] simple-web on http://localhost:${PORT}`);
});
