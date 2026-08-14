import { TRPCError } from "@trpc/server";

export function fail(code: TRPCError["code"], message: string): never {
  throw new TRPCError({ code, message });
}

export function notFound(message: string): never {
  return fail("NOT_FOUND", message);
}

export function badRequest(message: string): never {
  return fail("BAD_REQUEST", message);
}

export function forbidden(message: string): never {
  return fail("FORBIDDEN", message);
}

export function unauthorized(message: string): never {
  return fail("UNAUTHORIZED", message);
}

export function conflict(message: string): never {
  return fail("CONFLICT", message);
}
