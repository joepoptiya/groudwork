import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    "dist/**",
    "outputs/**",
    "work/**",
  ]),
  {
    // Screens may use types from server/, but never its code.
    files: ["src/app/**/*.tsx", "src/components/**/*.{ts,tsx}", "src/features/**/*.{ts,tsx}"],
    ignores: ["src/app/**/page.tsx", "src/app/**/layout.tsx"],
    rules: {
      "@typescript-eslint/no-restricted-imports": ["error", {
        patterns: [{
          group: ["**/server/**"],
          allowTypeImports: true,
          message: "Browser code can import only types from src/server.",
        }],
      }],
    },
  },
  {
    // Server code must not depend on screens.
    files: ["src/server/**/*.ts"],
    rules: {
      "@typescript-eslint/no-restricted-imports": ["error", {
        patterns: [{
          group: ["**/app/**", "**/components/**", "**/features/**"],
          message: "Server code cannot import from app, components, or features.",
        }],
      }],
    },
  },
]);

export default eslintConfig;
