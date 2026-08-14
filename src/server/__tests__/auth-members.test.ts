import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { callerFor, openTestDb, seedWorld, type TestDb, type World } from "./harness";

let db: TestDb;
let w: World;

beforeAll(() => {
  db = openTestDb();
});

beforeEach(async () => {
  w = await seedWorld(db);
});

describe("auth", () => {
  it("me is null when unsigned", async () => {
    expect(await callerFor(db, null).auth.me()).toBeNull();
  });

  it("me returns the full user including passwordHash", async () => {
    const me = await callerFor(db, w.member).auth.me();
    expect(me?.email).toBe("member@test.local");
    expect(me?.passwordHash).toContain(":");
  });

  it("login succeeds and returns id/name/role only", async () => {
    const result = await callerFor(db, null).auth.login({
      email: "Admin@test.local",
      password: "admin123",
    });
    expect(result).toEqual({
      id: w.admin.id,
      name: "Admin",
      role: "admin",
    });
  });

  it("login rejects emails with surrounding spaces at zod, before trim", async () => {
    await expect(
      callerFor(db, null).auth.login({
        email: "  admin@test.local ",
        password: "admin123",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("login rejects bad password with the same message as unknown email", async () => {
    await expect(
      callerFor(db, null).auth.login({ email: "admin@test.local", password: "nope" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", message: "Email or password is incorrect." });
    await expect(
      callerFor(db, null).auth.login({ email: "ghost@test.local", password: "admin123" }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED", message: "Email or password is incorrect." });
  });

  it("login rejects deactivated accounts", async () => {
    await expect(
      callerFor(db, null).auth.login({ email: "inactive@test.local", password: "member123" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "This account has been deactivated." });
  });

  it("register creates a member and does not log them in", async () => {
    const created = await callerFor(db, null).auth.register({
      email: "New@test.local",
      password: "abcdef",
      name: "New Person",
    });
    expect(created.name).toBe("New Person");
    await expect(
      callerFor(db, null).auth.register({
        email: "new@test.local",
        password: "abcdef",
        name: "Dup",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      message: "An account with that email already exists.",
    });
  });

  it("register rejects short passwords via zod", async () => {
    await expect(
      callerFor(db, null).auth.register({
        email: "short@test.local",
        password: "abc",
        name: "X",
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("logout requires a session", async () => {
    await expect(callerFor(db, null).auth.logout()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      message: "Sign in required.",
    });
    expect(await callerFor(db, w.member).auth.logout()).toEqual({ ok: true });
  });
});

describe("members", () => {
  it("profile uses latest endDate membership even if another row is expired", async () => {
    const profile = await callerFor(db, w.member).members.profile();
    expect(profile.membership?.creditsRemaining).toBe(5);
    expect(profile.classesAttended).toBe(0);
    expect(profile.email).toBe("member@test.local");
  });

  it("updateProfile returns passwordHash", async () => {
    const updated = await callerFor(db, w.member).members.updateProfile({ name: "Renamed" });
    expect(updated.name).toBe("Renamed");
    expect(updated.passwordHash).toContain(":");
  });

  it("search empty query returns staff as well as members", async () => {
    const rows = await callerFor(db, w.admin).members.search({ q: "", limit: 50 });
    expect(rows.some((r) => r.role === "admin")).toBe(true);
    expect(rows.some((r) => r.role === "trainer")).toBe(true);
  });

  it("byId strips passwordHash and 404s missing ids", async () => {
    const found = await callerFor(db, w.trainer).members.byId({ id: w.member.id });
    expect(found).not.toHaveProperty("passwordHash");
    expect(found.memberships.length).toBeGreaterThan(0);
    await expect(callerFor(db, w.admin).members.byId({ id: 999999 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "Member not found.",
    });
  });

  it("lookupByEmailOrPhone uses LIKE and rejects non-members", async () => {
    const found = await callerFor(db, w.admin).members.lookupByEmailOrPhone({ query: "member@test" });
    expect(found.email).toBe("member@test.local");
    await expect(
      callerFor(db, w.admin).members.lookupByEmailOrPhone({ query: "stafflook" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Member not found." });
  });

  it("setActive and setRole return passwordHash and members cannot call them", async () => {
    await expect(
      callerFor(db, w.member).members.setActive({ id: w.member.id, active: false }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "Admins only." });
    const deactivated = await callerFor(db, w.admin).members.setActive({
      id: w.member.id,
      active: false,
    });
    expect(deactivated.active).toBe(false);
    expect(deactivated.passwordHash).toContain(":");
    const promoted = await callerFor(db, w.admin).members.setRole({
      id: w.memberB.id,
      role: "trainer",
    });
    expect(promoted.role).toBe("trainer");
    expect(promoted.passwordHash).toContain(":");
  });

  it("search is staff-only", async () => {
    await expect(callerFor(db, w.member).members.search({ q: "x" })).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "Staff only.",
    });
  });
});
