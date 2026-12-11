import { createHmac } from "node:crypto";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { isDeployed, redisRestCredentials } from "./auth.js";
import type { IncomingMessage } from "node:http";
const local = new Map<string, { count: number; reset: number }>();
let distributed: Ratelimit | undefined;
export async function allowPinAttempt(req: IncomingMessage) {
  const address = isDeployed()
    ? String(
        req.headers["x-vercel-forwarded-for"] ??
          req.headers["x-real-ip"] ??
          "unknown",
      ).split(",")[0]
    : (req.socket.remoteAddress ?? "local");
  const key = createHmac("sha256", process.env.ARLIX_SESSION_SECRET!)
    .update(address)
    .digest("hex");
  const credentials = redisRestCredentials();
  if (credentials) {
    distributed ??= new Ratelimit({
      redis: new Redis(credentials),
      limiter: Ratelimit.slidingWindow(8, "15 m"),
      prefix: "arlix:profile-pin",
      analytics: false,
    });
    return (await distributed.limit(key)).success;
  }
  if (isDeployed()) return false;
  const now = Date.now();
  for (const [id, bucket] of local) if (bucket.reset < now) local.delete(id);
  const bucket = local.get(key) ?? { count: 0, reset: now + 900_000 };
  bucket.count++;
  local.set(key, bucket);
  return bucket.count <= 8;
}
