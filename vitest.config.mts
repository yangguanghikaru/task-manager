import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      // tsconfig.json の paths（"@/*" → "./src/*"）と同じ対応を、Vitest にも設定する。
      // fileURLToPath を使うと、Windows でも正しいパス（C:\...）になる
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
  },
});
