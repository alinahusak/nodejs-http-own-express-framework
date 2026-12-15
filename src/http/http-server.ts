/**
 * The same idea as the TCP server, but on top of node:http.
 *
 * Node now parses the start line and headers for us. The body still arrives
 * as a stream of chunks, so we collect it ourselves and parse the JSON.
 */
import http from "node:http";

const PORT = 8050;

function sendJson(res: http.ServerResponse, status: number, data: unknown) {
  const json = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(json),
  });
  res.end(json);
}

const server = http.createServer((req, res) => {
  console.log(`\n[http] ${req.method} ${req.url} HTTP/${req.httpVersion}`);
  console.log("[http] headers:", req.headers);

  const chunks: Buffer[] = [];

  req.on("data", (chunk: Buffer) => {
    console.log(`[http] body chunk: ${chunk.length} bytes`);
    chunks.push(chunk);
  });

  req.on("end", () => {
    const raw = Buffer.concat(chunks).toString("utf-8");

    let body: unknown = null;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return sendJson(res, 400, { error: "Body must be valid JSON" });
      }
    }

    console.log("[http] parsed body:", body);

    const author = req.headers["x-author"] ?? "anonymous";

    sendJson(res, 200, {
      message: `Post received from ${author}`,
      method: req.method,
      url: req.url,
      body,
    });
  });
});

server.keepAliveTimeout = 5_000;

server.listen(PORT, () => {
  console.log(`[http] listening on http://localhost:${PORT}`);
});
