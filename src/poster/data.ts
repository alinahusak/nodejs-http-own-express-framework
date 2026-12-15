/**
 * In-memory "database" for Poster.
 * Everything lives in arrays and is reset when the server restarts.
 */
import { randomBytes } from "node:crypto";

export interface User {
  id: number;
  name: string;
  username: string;
  password: string; // plain text: fine for a demo, never in real life
}

export interface Post {
  id: number;
  userId: number;
  title: string;
  body: string;
  createdAt: string;
}

/** What the API returns: a post with its author, without secrets. */
export interface PublicPost {
  id: number;
  title: string;
  body: string;
  createdAt: string;
  author: { username: string; name: string } | null;
}

export const users: User[] = [
  { id: 1, name: "Olena Bondar", username: "olena", password: "butter" },
  { id: 2, name: "Taras Melnyk", username: "taras", password: "butter" },
  { id: 3, name: "Iryna Koval", username: "iryna", password: "butter" },
];

// Kept newest first: new posts are added to the front.
const posts: Post[] = [
  {
    id: 2,
    userId: 2,
    title: "No Express here",
    body: "Routing, middleware and JSON parsing - all in a couple hundred lines.",
    createdAt: new Date("2026-12-02T15:30:00Z").toISOString(),
  },
  {
    id: 1,
    userId: 1,
    title: "Hello from Poster",
    body: "This feed is served by a framework we wrote ourselves on top of node:http.",
    createdAt: new Date("2026-12-01T10:00:00Z").toISOString(),
  },
];

let nextPostId = posts.length + 1;

export function findUserById(id: number) {
  return users.find((u) => u.id === id);
}

export function findUserByUsername(username: string) {
  return users.find((u) => u.username === username);
}

/** User data that is safe to send to the browser. */
export function toPublicUser(user: User) {
  return { id: user.id, name: user.name, username: user.username };
}

export function updateUser(
  user: User,
  changes: { name?: string; username?: string; password?: string },
) {
  if (changes.name !== undefined) user.name = changes.name;
  if (changes.username !== undefined) user.username = changes.username;
  if (changes.password) user.password = changes.password;
  return user;
}

// ---------- sessions ----------

/** token -> userId. Lives in this process only (see the proxy step for why that matters). */
const sessions = new Map<string, number>();

export function createSession(userId: number): string {
  const token = randomBytes(24).toString("hex");
  sessions.set(token, userId);
  return token;
}

export function getSessionUserId(token: string | undefined) {
  return token ? sessions.get(token) : undefined;
}

export function deleteSession(token: string) {
  sessions.delete(token);
}

function toPublic(post: Post): PublicPost {
  const author = findUserById(post.userId);
  return {
    id: post.id,
    title: post.title,
    body: post.body,
    createdAt: post.createdAt,
    author: author ? { username: author.username, name: author.name } : null,
  };
}

/** Newest posts first. */
export function listPosts(): PublicPost[] {
  return posts.map(toPublic);
}

export function createPost(userId: number, title: string, body: string): PublicPost {
  const post: Post = {
    id: nextPostId++,
    userId,
    title,
    body,
    createdAt: new Date().toISOString(),
  };
  posts.unshift(post);
  return toPublic(post);
}
