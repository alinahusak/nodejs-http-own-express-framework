# nodejs-http-own-express-framework

A step-by-step look under the hood of HTTP in Node.js.

The project starts with a bare TCP socket, where HTTP is just text we type by
hand, and ends with **Butter**, a tiny Express-like framework. Butter powers
a small social app with cookie sessions, and a reverse proxy balances that app
across two processes.

No runtime dependencies: only `node:net`, `node:http`, `node:fs` and `node:crypto`.
TypeScript is run directly with [tsx](https://github.com/privatenumber/tsx).

## The path

| # | Layer | What you learn | Code |
|---|-------|----------------|------|
| 1 | TCP | An HTTP request and response are plain text over a socket | [`src/net`](src/net) |
| 2 | `node:http` | What Node parses for you, and what it leaves to you (the body) | [`src/http`](src/http) |
| 3 | Static site, no framework | Routing with `if`, streaming files, setting Content-Type | [`src/simple-web/server-plain.ts`](src/simple-web/server-plain.ts) |
| 4 | Butter | Turning that boilerplate into a framework | [`src/butter`](src/butter) |
| 5 | Poster | A real app: JSON API, middleware, cookie sessions | [`src/poster`](src/poster) |
| 6 | Reverse proxy | Load balancing, and why in-memory sessions break | [`src/proxy`](src/proxy) |

## Getting started

Requires **Node.js 18+**.

```bash
npm install
npm run typecheck   # optional: type-check everything with tsc
```

Each script starts one program. Start servers before the clients that talk to them.

| Script | What it starts | Port |
|--------|----------------|------|
| `npm run net:server` | Raw TCP server that answers with hand-written HTTP | 8000 |
| `npm run net:client [-- port]` | Raw TCP client that sends a hand-written request | → 8000 |
| `npm run http:server` | `node:http` server that echoes a JSON body | 8050 |
| `npm run http:client` | `node:http` client with a keep-alive agent | → 8050 |
| `npm run web:plain` | Static site on plain `node:http` | 4050 |
| `npm run web` | Same site on Butter | 4060 |
| `npm run poster` | Poster app | 8080 |
| `npm run poster:1` / `poster:2` | Two Poster instances for the proxy | 9001 / 9002 |
| `npm run proxy` | Round-robin reverse proxy | 9000 |

The TCP client speaks plain HTTP, so it also works against the `node:http` server:
`npm run net:client -- 8050`.

## Butter

```ts
import Butter from "./butter/butter";
import { json, logger } from "./butter/middleware";

const app = new Butter();

app.beforeEach(logger());   // log method, path, status, time
app.beforeEach(json());     // parse JSON bodies into req.body

app.beforeEach(async (req, res, next) => {
  if (req.path.startsWith("/admin")) {
    return res.status(403).json({ error: "Forbidden" });
  }
  await next();
});

app.get("/", (req, res) => res.sendFile("public/index.html"));

app.post("/api/items", (req, res) => {
  res.status(201).json({ received: req.body });
});

app.listen(3000, () => console.log("http://localhost:3000"));
```

**Request**

| Field | Description |
|-------|-------------|
| `req.path` | URL path without the query string |
| `req.query` | `URLSearchParams` built from the query string |
| `req.cookies` | All cookies from the `Cookie` header, as an object |
| `req.body` | Parsed body (set by the `json()` middleware) |
| `req.userId` | Free slot for auth middleware |

**Response**

| Method | Description |
|--------|-------------|
| `res.status(code)` | Set the status code, chainable |
| `res.json(data)` | Send JSON with the right headers |
| `res.sendFile(path, type?)` | Stream a file; Content-Type comes from the extension; 404 if the file is missing |
| `res.cookie(name, value, opts?)` | Add a `Set-Cookie` header (`HttpOnly`, `SameSite=Lax` by default) |
| `res.clearCookie(name)` | Expire a cookie |

**How a request flows**

1. The middleware registered with `beforeEach()` runs in order. Each one either
   answers the request or calls `await next()`.
2. After the last middleware, the route is looked up by `METHOD + path`
   (exact match, no `:params`).
3. No route found → `404 {"error": "Cannot GET /x"}`.
   An exception anywhere in the chain → `500 {"error": "Internal Server Error"}`.

## Poster

Poster is a small feed where people log in and publish posts. The frontend is a
single HTML page with a plain-JS router ([`public/scripts.js`](src/poster/public/scripts.js)).
The server sends that same page for `/`, `/login`, `/profile` and `/new-post`.

Demo accounts: `olena`, `taras` and `iryna`, all with the password `butter`.

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| `GET` | `/api/posts` | – | Feed, newest first, with author info |
| `POST` | `/api/posts` | ✔ | Create a post `{ title, body }`; returns `201` |
| `POST` | `/api/login` | – | `{ username, password }`; sets the `poster_session` cookie |
| `DELETE` | `/api/logout` | ✔ | Ends the session and clears the cookie |
| `GET` | `/api/user` | ✔ | The current user |
| `PUT` | `/api/user` | ✔ | Update `{ name, username, password? }`; returns `409` if the username is taken |

When you log in, the server makes a random token with `crypto.randomBytes`, keeps
it in a `Map` together with the user id, and sends it to the browser in an
`HttpOnly` cookie. The `requireAuth` middleware reads the token back on protected
routes. When the token is missing or unknown, it answers `401`.

## Reverse proxy

```
            ┌──────────────► poster:9001
browser ──► proxy:9000
            └──────────────► poster:9002
```

The proxy sends each request to the next backend in turn and streams both
bodies through without buffering them. It also adds `X-Forwarded-*` headers. If
a backend is down, the proxy tries the next one for requests that have no body.
If every backend fails, it answers `502`, or `504` on a timeout. The
`X-Served-By` response header shows which instance answered.

**Try it, and watch it break.** Log in through `http://localhost:9000`: you are
soon logged out again. The session exists only in the memory of the instance
that created it, and the next request goes to the other instance. Real fixes:

- keep sessions in a shared store (Redis, a database);
- use stateless tokens that any instance can check (for example, signed JWTs);
- use *sticky sessions*: the proxy sends each client to the same backend every time.

## Project structure

```
src/
├── net/            # raw TCP server and client
├── http/           # node:http server and client
├── simple-web/     # static site: plain http vs Butter
│   └── public/
├── butter/
│   ├── butter.ts       # the framework
│   └── middleware.ts   # json(), logger()
├── poster/
│   ├── data.ts         # in-memory users, posts, sessions
│   ├── server.ts       # routes and auth middleware
│   └── public/         # single-page frontend
└── proxy/
    └── proxy.ts        # round-robin reverse proxy
```

## Known limitations

This project is for learning, not for production:

- Routes match only on the exact path: no `/posts/:id`, no wildcards.
- All data and sessions live in memory and disappear on restart.
- Passwords are stored and compared in plain text.
- There is no CSRF protection beyond `SameSite=Lax` cookies.
- The raw TCP server handles only one data chunk per connection, which is enough for small demo requests.
