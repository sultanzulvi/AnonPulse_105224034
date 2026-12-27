import { auth } from "@/lib/auth";
import { toNextJsHandler } from "better-auth/next-js";
import {
  ambilIpDariHeaders,
  anonimkanAkun,
  catatKejadian,
} from "@/lib/log-keamanan";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

export async function POST(request: Request) {
  const url = new URL(request.url);
  let akunDariBody = "";

  if (url.pathname.endsWith("/sign-in/email")) {
    try {
      const klon = request.clone();
      const body = (await klon.json()) as { email?: unknown };
      if (typeof body?.email === "string") {
        akunDariBody = body.email;
      }
    } catch {
      // Abaikan body non-JSON; Better Auth menangani respons galatnya
    }
  }

  const res = await handler.POST(request);

  // Better Auth rateLimit (429) menghentikan permintaan sebelum hooks.after berjalan
  if (url.pathname.endsWith("/sign-in/email") && res.status === 429) {
    catatKejadian("auth.login_failed", {
      account: anonimkanAkun(akunDariBody),
      ip: ambilIpDariHeaders(request.headers),
      route: "/api/auth/sign-in/email",
      result: "failure",
      reason: "rate_limited",
    });
  }

  return res;
}
