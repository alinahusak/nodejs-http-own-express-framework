/**
 * A "web server" built directly on TCP.
 *
 * node:net gives us nothing but a stream of bytes. Here we read the raw
 * HTTP request text from the socket and write a hand-made HTTP/1.1 response
 * back, byte by byte, to see what the http module normally hides from us.
 */
import net from "node:net";

const HOST = "127.0.0.1";
const PORT = 8000;

const CRLF = "\r\n";

/** Build a complete HTTP response as a plain string. */
function buildResponse(status: number, reason: string, body: object): string {
  const json = JSON.stringify(body);

  return [
    `HTTP/1.1 ${status} ${reason}`,
    "Content-Type: application/json; charset=utf-8",
    `Content-Length: ${Buffer.byteLength(json)}`,
    `Date: ${new Date().toUTCString()}`,
    "Connection: close",
    "", // empty line separates headers from the body
    json,
  ].join(CRLF);
}

/** Pull the start line (method, path, version) out of the raw request. */
function parseStartLine(raw: string) {
  const [startLine = ""] = raw.split(CRLF);
  const [method, path, version] = startLine.split(" ");
  return { method, path, version };
}

const server = net.createServer((socket) => {
  console.log(`[tcp] client connected: ${socket.remoteAddress}:${socket.remotePort}`);

  socket.on("data", (chunk) => {
    const raw = chunk.toString("utf-8");

    console.log("[tcp] ---- raw bytes (hex) ----");
    console.log(chunk.toString("hex").match(/.{1,32}/g)?.join("\n"));
    console.log("[tcp] ---- as text ----");
    console.log(raw);

    const { method, path } = parseStartLine(raw);

    const response = buildResponse(200, "OK", {
      message: `TCP server received ${method} ${path}`,
      receivedBytes: chunk.length,
    });

    socket.end(response);
  });

  socket.on("end", () => console.log("[tcp] client disconnected"));
  socket.on("error", (err) => console.error("[tcp] socket error:", err.message));
});

server.listen(PORT, HOST, () => {
  console.log(`[tcp] listening on http://${HOST}:${PORT}`);
  console.log("[tcp] try it from a browser, curl, or `npm run net:client`");
});
