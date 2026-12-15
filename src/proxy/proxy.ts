/**
 * A round-robin reverse proxy on plain node:http.
 *
 * The browser talks only to the proxy (port 9000). Every incoming request is
 * forwarded to the next backend in the list, and the backend's answer is
 * streamed back. Request and response bodies are piped, never buffered.
 *
 * If a backend is down, the request is retried once on the next one
 * (only for requests without a body, which are safe to repeat).
 */
import http from "node:http";

const PORT = 9000;
const TIMEOUT_MS = 10_000;

interface Backend {
  host: string;
  port: number;
}

const BACKENDS: Backend[] = [
  { host: "localhost", port: 9001 },
  { host: "localhost", port: 9002 },
];

let nextIndex = 0;

/** Pick backends in turn: 9001, 9002, 9001, ... */
function pickBackend(): Backend {
  const backend = BACKENDS[nextIndex];
  nextIndex = (nextIndex + 1) % BACKENDS.length;
  return backend;
}

/** Headers that describe a single hop and must not be forwarded as-is. */
const HOP_BY_HOP = ["connection", "keep-alive", "proxy-connection", "transfer-encoding", "upgrade"];

function forwardHeaders(req: http.IncomingMessage) {
  const headers: http.OutgoingHttpHeaders = { ...req.headers };
  for (const name of HOP_BY_HOP) delete headers[name];

  const clientIp = req.socket.remoteAddress ?? "";
  const prior = req.headers["x-forwarded-for"];
  headers["x-forwarded-for"] = prior ? `${prior}, ${clientIp}` : clientIp;
  headers["x-forwarded-host"] = req.headers.host ?? "";
  headers["x-forwarded-proto"] = "http";

  return headers;
}

function sendError(res: http.ServerResponse, status: number, message: string) {
  if (res.headersSent) return res.destroy();
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify({ error: message }));
}

function proxy(req: http.IncomingMessage, res: http.ServerResponse, attemptsLeft: number) {
  const backend = pickBackend();
  const target = `${backend.host}:${backend.port}`;
  const hasBody = Boolean(req.headers["content-length"] || req.headers["transfer-encoding"]);

  const upstream = http.request({
    host: backend.host,
    port: backend.port,
    method: req.method,
    path: req.url,
    headers: forwardHeaders(req),
    timeout: TIMEOUT_MS,
  });

  upstream.on("response", (upstreamRes) => {
    console.log(`[proxy] ${req.method} ${req.url} -> ${target} -> ${upstreamRes.statusCode}`);
    res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
    upstreamRes.pipe(res);
  });

  upstream.on("timeout", () => {
    upstream.destroy(new Error("timeout"));
  });

  upstream.on("error", (err) => {
    console.error(`[proxy] ${target} failed: ${err.message}`);

    if (attemptsLeft > 1 && !hasBody && !res.headersSent) {
      return proxy(req, res, attemptsLeft - 1);
    }

    if (err.message === "timeout") sendError(res, 504, "Backend did not answer in time.");
    else sendError(res, 502, "Backend is unavailable.");
  });

  // If the client goes away, stop talking to the backend too.
  res.on("close", () => {
    if (!res.writableFinished) upstream.destroy();
  });

  // A body can be streamed only once, so only body-less requests are retried;
  // for them we simply end the upstream request instead of piping.
  if (hasBody) req.pipe(upstream);
  else upstream.end();
}

const server = http.createServer((req, res) => proxy(req, res, BACKENDS.length));

server.listen(PORT, () => {
  console.log(`[proxy] listening on http://localhost:${PORT}`);
  console.log(`[proxy] backends: ${BACKENDS.map((b) => `${b.host}:${b.port}`).join(", ")}`);
});
