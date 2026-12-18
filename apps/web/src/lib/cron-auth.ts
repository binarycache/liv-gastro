import { createHash, timingSafeEqual } from "crypto";

/**
 * True when the request carries "Authorization: Bearer <CRON_SECRET>", the
 * header Vercel Cron sends. With no secret set nothing is authorized, so a
 * missing setting can never open the route to everyone.
 *
 * Both sides are hashed first: the digests always have the same length, so
 * the comparison never throws for a header of another length, and its time
 * does not depend on where the two strings first differ.
 */
export function isCronRequest(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get("authorization") ?? "";
  const given = createHash("sha256").update(header).digest();
  const wanted = createHash("sha256").update("Bearer " + secret).digest();
  return timingSafeEqual(given, wanted);
}
