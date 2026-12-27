import "server-only";
import { existsSync, readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../generated/prisma/client";

const globalUntukPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function buatConnectionString(): string {
  const host = process.env.DB_HOST?.trim();
  const pwdFile = process.env.DB_PASSWORD_FILE?.trim();
  if (host && pwdFile && existsSync(pwdFile)) {
    const user = encodeURIComponent(process.env.DB_USER?.trim() || "app_runtime");
    const pass = encodeURIComponent(readFileSync(pwdFile, "utf8").trim());
    const port = process.env.DB_PORT?.trim() || "5432";
    const db = encodeURIComponent(process.env.DB_NAME?.trim() || "anonpulse");
    return `postgresql://${user}:${pass}@${host}:${port}/${db}`;
  }
  return process.env.DATABASE_URL!;
}

function buatClient() {
  const adapter = new PrismaPg({
    connectionString: buatConnectionString(),
  });
  return new PrismaClient({ adapter });
}

export const prisma = globalUntukPrisma.prisma ?? buatClient();

if (process.env.NODE_ENV !== "production") {
  globalUntukPrisma.prisma = prisma;
}
