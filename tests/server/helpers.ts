import request from "supertest";
import { createApp } from "../../server/app.js";

export const app = createApp();

export function agent() {
  return request.agent(app);
}

let n = 0;
export async function signUp(a = agent(), overrides: Partial<{ name: string; email: string; password: string; role: "PLAYER" | "OWNER" }> = {}) {
  n += 1;
  const body = { name: "Test Player", email: `player${n}-${Date.now()}@example.com`, password: "password123", role: "PLAYER" as const, ...overrides };
  const res = await a.post("/api/auth/register").send(body).expect(201);
  return { agent: a, user: res.body.user as { id: string; email: string; role: string }, password: body.password };
}
