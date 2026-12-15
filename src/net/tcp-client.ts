/**
 * An "HTTP client" built directly on TCP.
 *
 * We open a socket and write the HTTP request text by hand. Any HTTP server
 * can understand it: our raw TCP server (port 8000) or the node:http server
 * from the next step (port 8050).
 *
 * Usage: npm run net:client -- [port]
 */
import net from "node:net";

const HOST = "localhost";
const PORT = Number(process.argv[2]) || 8000;

const CRLF = "\r\n";

const body = JSON.stringify({
  title: "Hello from a raw socket",
  body: "This request was written by hand.",
});

const request = [
  "POST /posts HTTP/1.1",
  `Host: ${HOST}:${PORT}`,
  "Content-Type: application/json",
  `Content-Length: ${Buffer.byteLength(body)}`,
  "X-Author: Joe",
  "Connection: close",
  "",
  body,
].join(CRLF);

const socket = net.createConnection({ host: HOST, port: PORT }, () => {
  console.log(`[client] connected to ${HOST}:${PORT}, sending request:\n`);
  console.log(request, "\n");
  socket.write(request);
});

const chunks: Buffer[] = [];

socket.on("data", (chunk) => chunks.push(chunk));

socket.on("end", () => {
  const response = Buffer.concat(chunks);
  console.log("[client] ---- response (text) ----");
  console.log(response.toString("utf-8"));
  console.log("\n[client] ---- response (hex) ----");
  console.log(response.toString("hex").match(/.{1,32}/g)?.join("\n"));
});

socket.on("error", (err) => {
  console.error(`[client] cannot reach ${HOST}:${PORT} - ${err.message}`);
  process.exitCode = 1;
});
