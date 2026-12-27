import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig(({ mode }) => ({
  plugins: [tsconfigPaths(), react()],
  test: {
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts", "src/app/dasbor/actions.ts"],
      exclude: [
        "src/lib/prisma.ts",
        "src/lib/auth.ts",
        "src/lib/dal.ts",
        "src/lib/crypto/**",
        "src/lib/data.ts",
        "src/lib/**/*.test.ts",
        "src/app/**/*.test.ts",
      ],
      reporter: ["text", "html"],
      thresholds: { lines: 70, branches: 60 },
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: [
            "src/{lib,app,components}/**/*.test.{ts,tsx}",
            "tests/eksternal/**/*.test.ts",
            "tests/api/cuaca.test.ts",
            "tests/api/laporan-idor.test.ts",
            "tests/crypto-tugas3.test.ts",
          ],
        },
      },
      {
        extends: true,
        test: {
          name: "integrasi",
          include: [
            "tests/integrasi/**/*.test.ts",
            "tests/api/laporan.test.ts",
            "tests/api/laporan-id.test.ts",
            "tests/api/tindak-lanjut-verifikasi.test.ts",
            "tests/api/akses-laporan.test.ts",
            "tests/aksi/**/*.test.ts",
          ],
          env: loadEnv(mode, process.cwd(), ""), // mode bawaan: "test" -> memuat .env.test
          setupFiles: ["./tests/setup-integrasi.ts"],
          fileParallelism: false,
        },
      },
    ],
  },
}));
