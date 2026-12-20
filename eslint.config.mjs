import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Copias de node_modules (scripts/copiar-vendor.mjs) y archivos del CLI de Supabase.
    "public/vendor/**",
    "supabase/.temp/**",
    // Prototipos de diseño locales (sin versionar, con su propio build).
    ".maqueta/**",
  ]),
]);

export default eslintConfig;
