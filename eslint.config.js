import tseslint from "typescript-eslint";
import i18next from "eslint-plugin-i18next";
import reactHooks from "eslint-plugin-react-hooks";

// Files covered by tsconfig.json; only these get type-aware rules.
const typed = [
  "packages/*/src/**/*.{ts,tsx}",
  "packages/*/test/**/*.{ts,tsx}",
  "packages/admin/{core,server,ui}/**/*.{ts,tsx}",
  "locales/*.ts", "*.ts"];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "coverage/**", ".claude/**"] },
  ...tseslint.configs.recommended,
  ...tseslint.configs.strictTypeChecked.map((c) => ({ ...c, files: typed })),
  {
    files: typed,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // Template literals with numbers are common and safe in this codebase.
      "@typescript-eslint/restrict-template-expressions": ["error", { allowNumber: true }],
      // `() => expect(...)` and `() => fn()` callbacks are idiomatic in tests.
      "@typescript-eslint/no-confusing-void-expression": ["error", { ignoreArrowShorthand: true }],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ...reactHooks.configs.flat["recommended-latest"],
  },
  {
    files: ["packages/*/src/**/*.{ts,tsx}", "packages/admin/{core,server,ui}/**/*.{ts,tsx}"],
    ignores: ["**/*.test.{ts,tsx}"],
    plugins: { i18next },
    rules: { "i18next/no-literal-string": ["error", { mode: "jsx-only", "jsx-components": { exclude: [] } }] },
  },
);
