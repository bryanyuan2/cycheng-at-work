# W0 專案骨架與 CI

> Wave：0　建議模型：中

## 目標

建立 npm workspaces 骨架、TypeScript、ESLint、Vitest、基本 CI。此任務不寫任何功能程式。

## 需讀的檔案

- `CLAUDE.md`
- `docs/plan.md`
- `docs/spec/fr-09-build-deploy.md`（CI 檢查部分）
- `docs/spec/fr-13-l10n.md`（AC-13.1、13.4、13.13）

## 可修改的目錄

- 根目錄設定檔（`package.json`、`tsconfig`、ESLint、Vitest 設定）
- `packages/*/package.json` 與空的入口檔
- `.github/workflows/`
- `locales/`（只加 CI 檢查腳本，不改字串）

## 不可修改

- `docs/spec/`

## 要交付的內容

- npm workspaces：`packages/shared`、`cli`、`ui`、`admin`、`site` 與 `locales`
- 共用的 `tsconfig` 與 ESLint 設定（含 `no-literal-string` 規則）
- CI：型別檢查、lint、測試、語言檔 key 一致性檢查腳本（zh-TW 與 en 的 key 不一致即失敗）
- 根目錄 `package.json` 預留指令：`upload`、`sync`、`sync-downloads`、`admin`、`dev`、`build`，先指向各套件的空入口，之後由對應任務填入實作，不需再改根目錄設定
- Vitest 與 Playwright 設定，測試檔命名規則見 `CLAUDE.md` 第 11 條；`node scripts/check-ac-coverage.mjs --wave N` 在 W1 之後開始檢查，W0 不啟用
- 語言檔 key 一致性腳本須去除複數後綴（`_one`、`_other`）後再比對
- 在 `CLAUDE.md` 的「指令」段落補上實際指令

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-13.1（lint 規則在 CI 執行）
- AC-13.4（key 一致性檢查，刻意製造不一致時會失敗）
- AC-13.13 的 CI 部分

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 自動部署到 GitHub Pages（W4）
- 任何功能邏輯
