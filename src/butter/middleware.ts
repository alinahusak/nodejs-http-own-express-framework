/**
 * Ready-made middleware for Butter.
 */
import type { Middleware } from "./butter";

/** Log every request with its status code and duration. */
export function logger(): Middleware {
  return async (req, res, next) => {
    const start = process.hrtime.bigint();

    res.on("finish", () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      console.log(`${req.method} ${req.url} -> ${res.statusCode} (${ms.toFixed(1)} ms)`);
    });

    await next();
  };
}

/**
 * Read and parse a JSON request body into req.body.
 * Requests without "Content-Type: application/json" are passed through.
 * Answers 413 for a body over `limit` bytes and 400 for invalid JSON.
 */
export function json({ limit = 1_000_000 } = {}): Middleware {
  return async (req, res, next) => {
    if (!req.headers["content-type"]?.includes("application/json")) {
      return next();
    }

    let raw: string;
    try {
      raw = await readBody(req, limit);
    } catch {
      return res.status(413).json({ error: "Request body is too large" });
    }

    try {
      req.body = raw ? JSON.parse(raw) : {};
    } catch {
      return res.status(400).json({ error: "Request body is not valid JSON" });
    }

    await next();
  };
}

function readBody(stream: NodeJS.ReadableStream, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;

    stream.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > limit) {
        stream.removeAllListeners("data");
        stream.resume(); // drain the rest so the response can still be sent
        return reject(new Error("Body too large"));
      }
      chunks.push(chunk);
    });
    stream.on("end", () => resolve(Buffer.concat(chunks).toString("utf-8")));
    stream.on("error", reject);
  });
}
