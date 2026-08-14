import { randomBytes } from "node:crypto";
import type { User } from "@/db/schema";
import { hashPassword, verifyPassword } from "@/lib/password";
import { conflict, forbidden, notFound, unauthorized } from "../shared/errors";
import type { Context } from "../trpc";
import * as repo from "./repository";

type Db = Context["db"];

const SESSION_DAYS = 30;

export async function login(db: Db, email: string, password: string) {
  const user = await repo.userByEmail(db, email.toLowerCase().trim());
  if (!user || !verifyPassword(password, user.passwordHash)) {
    unauthorized("Email or password is incorrect.");
  }
  if (!user.active) {
    forbidden("This account has been deactivated.");
  }
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DAYS);
  await repo.insertSession(db, {
    userId: user.id,
    token,
    expiresAt: expiresAt.toISOString(),
  });
  return {
    token,
    expiresAt,
    publicUser: { id: user.id, name: user.name, role: user.role },
  };
}

export async function register(
  db: Db,
  input: { email: string; password: string; name: string; phone?: string },
) {
  const email = input.email.toLowerCase().trim();
  const existing = await repo.userByEmail(db, email);
  if (existing) {
    conflict("An account with that email already exists.");
  }
  const created = await repo.insertUser(db, {
    email,
    passwordHash: hashPassword(input.password),
    name: input.name,
    phone: input.phone ?? null,
    role: "member",
  });
  return { id: created.id, name: created.name };
}

export async function logout(db: Db, token: string | null) {
  if (token) {
    await repo.deleteSessionByToken(db, token);
  }
  return { ok: true as const };
}

export async function profile(db: Db, user: User) {
  const membership = await repo.latestMembershipFor(db, user.id);
  const attended = await repo.attendedCount(db, user.id);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    membership: membership ?? null,
    classesAttended: attended,
  };
}

export function updateProfile(
  db: Db,
  userId: number,
  input: { name?: string; phone?: string | null },
) {
  return repo.updateUser(db, userId, input);
}

export function search(db: Db, q: string, limit: number) {
  return repo.searchUsers(db, q, limit);
}

export async function byId(db: Db, id: number) {
  const user = await repo.userById(db, id);
  if (!user) {
    notFound("Member not found.");
  }
  const history = await repo.membershipHistory(db, user.id);
  const { passwordHash: _omit, ...safe } = user;
  return { ...safe, memberships: history };
}

export function setActive(db: Db, id: number, active: boolean) {
  return repo.setActive(db, id, active);
}

export function setRole(db: Db, id: number, role: "member" | "trainer" | "admin") {
  return repo.setRole(db, id, role);
}

export async function lookupByEmailOrPhone(db: Db, query: string) {
  const user = await repo.lookupByEmailOrPhone(db, query);
  if (!user || user.role !== "member") {
    notFound("Member not found.");
  }
  return user;
}
