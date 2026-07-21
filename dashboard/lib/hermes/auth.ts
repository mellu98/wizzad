import "server-only";
import { timingSafeEqual } from "node:crypto";

export function isExecutorAuthorized(header: string | null, secret = process.env.HERMES_EXECUTOR_SECRET): boolean {
  if (!secret || !header?.startsWith("Bearer ")) return false;
  const supplied = header.slice(7);
  const expectedBuffer = Buffer.from(secret, "utf8");
  const suppliedBuffer = Buffer.from(supplied, "utf8");
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}
