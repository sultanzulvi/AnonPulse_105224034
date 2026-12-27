"use server";

import { z } from "zod";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isAPIError } from "better-auth/api";
import { auth } from "@/lib/auth";
import {
  ambilIpDariHeaders,
  anonimkanAkun,
  catatKejadian,
} from "@/lib/log-keamanan";

export type StatusAuth = { pesan?: string };

const SkemaDaftar = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter"),
  email: z.email("Email tidak valid"),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(128),
});

const SkemaMasuk = SkemaDaftar.pick({ email: true, password: true });

export async function daftar(
  _s: StatusAuth,
  fd: FormData,
): Promise<StatusAuth> {
  const h = SkemaDaftar.safeParse(Object.fromEntries(fd));
  if (!h.success) return { pesan: h.error.issues[0].message };

  try {
    await auth.api.signUpEmail({ body: h.data });
  } catch (e) {
    if (isAPIError(e)) {
      return { pesan: "Pendaftaran gagal. Gunakan email lain." };
    }
    throw e;
  }

  redirect("/dasbor"); // di luar try agar tidak tertangkap catch
}

export async function masuk(
  _s: StatusAuth,
  fd: FormData,
): Promise<StatusAuth> {
  const hdrs = await headers();
  const ip = ambilIpDariHeaders(hdrs);
  const h = SkemaMasuk.safeParse(Object.fromEntries(fd));
  if (!h.success) {
    catatKejadian("auth.login_failed", {
      account: anonimkanAkun(String(fd.get("email") ?? "")),
      ip,
      route: "/masuk",
      result: "failure",
      reason: "invalid_input",
    });
    return { pesan: "Email atau kata sandi salah." };
  }

  try {
    await auth.api.signInEmail({ body: h.data, headers: hdrs });
  } catch (e) {
    if (isAPIError(e)) {
      return { pesan: "Email atau kata sandi salah." };
    }
    throw e;
  }

  redirect("/dasbor"); // di luar try agar tidak tertangkap catch
}

export async function keluar() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/masuk");
}
