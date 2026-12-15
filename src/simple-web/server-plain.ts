/**
 * A static website with plain node:http - no framework.
 *
 * Every route is an if-statement and every file is streamed by hand.
 * It works, but the boilerplate shows why a small framework is useful:
 * that is what we build in the next step.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const PORT = 4050;
const PUBLIC_DIR = path.join(__dirname, "public");

/** Stream a file from public/ with the given Content-Type. */
function serveFile(res: http.ServerResponse, fileName: string, contentType: string) {
  const stream = fs.createReadStream(path.join(PUBLIC_DIR, fileName));

  stream.on("open", () => {
    res.writeHead(200, { "Content-Type": contentType });
    stream.pipe(res);
  });

  stream.on("error", (err) => {
    console.error(`[plain] cannot read ${fileName}:`, err.message);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("Internal Server Error");
  });
}

const server = http.createServer((req, res) => {
  console.log(`[plain] ${req.method} ${req.url}`);

  if (req.method === "GET" && req.url === "/") {
    return serveFile(res, "index.html", "text/html; charset=utf-8");
  }

  if (req.method === "GET" && req.url === "/styles.css") {
    return serveFile(res, "styles.css", "text/css; charset=utf-8");
  }

  if (req.method === "GET" && req.url === "/scripts.js") {
    return serveFile(res, "scripts.js", "text/javascript; charset=utf-8");
  }

  // Every request must get an answer, otherwise the browser waits forever.
  res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error: `Cannot ${req.method} ${req.url}` }));
});

server.listen(PORT, () => {
  console.log(`[plain] static site on http://localhost:${PORT}`);
});
