/**
 * Butter - a tiny Express-like framework on top of node:http.
 *
 * What it gives you:
 *  - routing by HTTP method + exact path (the query string is ignored);
 *  - response helpers: res.status(), res.json(), res.sendFile();
 *  - middleware registered with app.beforeEach(), run in order before routes;
 *  - a JSON 404 for unknown routes and a JSON 500 when a handler throws.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ButterRequest extends http.IncomingMessage {
  /** Path without the query string, e.g. "/posts" for "/posts?page=2". */
  path: string;
  /** Parsed query string. */
  query: URLSearchParams;
  /** Parsed request body, filled in by a body-parsing middleware. */
  body?: unknown;
}

export interface ButterResponse extends http.ServerResponse {
  /** Set the status code. Chainable: res.status(201).json(data). */
  status(code: number): ButterResponse;
  /** Send data as JSON. */
  json(data: unknown): void;
  /** Stream a file. Content-Type is guessed from the extension if omitted. */
  sendFile(filePath: string, contentType?: string): void;
}

export type Handler = (req: ButterRequest, res: ButterResponse) => void | Promise<void>;

export type Next = () => Promise<void>;

/**
 * A middleware either answers the request itself or calls next()
 * to pass control to the next middleware (and finally to the route).
 */
export type Middleware = (
  req: ButterRequest,
  res: ButterResponse,
  next: Next,
) => void | Promise<void>;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

export default class Butter {
  private server: http.Server;
  private routes = new Map<string, Handler>();
  private middlewares: Middleware[] = [];

  constructor() {
    this.server = http.createServer((req, res) => this.handle(req, res));
  }

  /** Register a middleware that runs before every route. */
  beforeEach(middleware: Middleware): this {
    this.middlewares.push(middleware);
    return this;
  }

  /** Register a handler for a method + path pair. */
  route(method: Method, routePath: string, handler: Handler): this {
    this.routes.set(Butter.key(method, routePath), handler);
    return this;
  }

  get(routePath: string, handler: Handler) {
    return this.route("GET", routePath, handler);
  }

  post(routePath: string, handler: Handler) {
    return this.route("POST", routePath, handler);
  }

  put(routePath: string, handler: Handler) {
    return this.route("PUT", routePath, handler);
  }

  patch(routePath: string, handler: Handler) {
    return this.route("PATCH", routePath, handler);
  }

  delete(routePath: string, handler: Handler) {
    return this.route("DELETE", routePath, handler);
  }

  listen(port: number, callback?: () => void): http.Server {
    return this.server.listen(port, callback);
  }

  close(callback?: (err?: Error) => void) {
    this.server.close(callback);
  }

  private static key(method: string, routePath: string) {
    return `${method.toUpperCase()} ${routePath}`;
  }

  /** Add Butter fields to the raw request and response objects. */
  private enhance(rawReq: http.IncomingMessage, rawRes: http.ServerResponse) {
    const url = new URL(rawReq.url ?? "/", "http://localhost");

    const req = rawReq as ButterRequest;
    req.path = url.pathname;
    req.query = url.searchParams;

    const res = rawRes as ButterResponse;

    res.status = (code) => {
      res.statusCode = code;
      return res;
    };

    res.json = (data) => {
      const body = JSON.stringify(data);
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Content-Length", Buffer.byteLength(body));
      res.end(body);
    };

    res.sendFile = (filePath, contentType) => {
      const type =
        contentType ?? MIME_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";

      const stream = fs.createReadStream(filePath);

      stream.on("open", () => {
        res.setHeader("Content-Type", type);
        stream.pipe(res);
      });

      stream.on("error", (err: NodeJS.ErrnoException) => {
        if (res.headersSent) return res.destroy(err);
        if (err.code === "ENOENT") {
          res.status(404).json({ error: "File not found" });
        } else {
          console.error("[butter] sendFile failed:", err);
          res.status(500).json({ error: "Internal Server Error" });
        }
      });
    };

    return { req, res };
  }

  private async handle(rawReq: http.IncomingMessage, rawRes: http.ServerResponse) {
    const { req, res } = this.enhance(rawReq, rawRes);

    // The route is looked up only after all middleware called next(),
    // so a middleware can answer paths that have no route at all.
    const runRoute = async () => {
      const handler = this.routes.get(Butter.key(req.method ?? "GET", req.path));
      if (!handler) {
        return res.status(404).json({ error: `Cannot ${req.method} ${req.path}` });
      }
      await handler(req, res);
    };

    const runMiddleware = async (index: number): Promise<void> => {
      const middleware = this.middlewares[index];
      if (!middleware) return runRoute();

      let called = false;
      await middleware(req, res, () => {
        if (called) throw new Error("next() was called more than once");
        called = true;
        return runMiddleware(index + 1);
      });
    };

    try {
      await runMiddleware(0);
    } catch (err) {
      console.error(`[butter] ${req.method} ${req.path} failed:`, err);
      if (!res.headersSent) {
        res.status(500).json({ error: "Internal Server Error" });
      } else {
        res.end();
      }
    }
  }
}
