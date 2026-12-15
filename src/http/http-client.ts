/**
 * An HTTP client on top of node:http.
 *
 * We describe the request with an options object and stream the body.
 * A keep-alive Agent reuses one TCP connection for several requests:
 * watch the server log to see it.
 */
import http from "node:http";

const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });

function createPost(title: string, body: string): Promise<void> {
  const payload = JSON.stringify({ title, body });

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        agent,
        hostname: "localhost",
        port: 8050,
        method: "POST",
        path: "/posts",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": Buffer.byteLength(payload),
          "X-Author": "Joe",
        },
      },
      (res) => {
        console.log(`\n[client] ${res.statusCode} ${res.statusMessage}`);
        console.log("[client] headers:", res.headers);

        let data = "";
        res.setEncoding("utf-8");
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => {
          console.log("[client] body:", JSON.parse(data));
          resolve();
        });
      },
    );

    req.on("error", reject);
    req.end(payload);
  });
}

async function main() {
  await createPost("First post", "Sent over a fresh connection.");
  await createPost("Second post", "Sent over the same kept-alive connection.");
  agent.destroy();
}

main().catch((err) => {
  console.error("[client] request failed:", err.message);
  process.exitCode = 1;
});
