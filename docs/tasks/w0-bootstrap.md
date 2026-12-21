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
- CI（`.github/workflows/ci.yml`，job 名稱固定為 `ci`，供分支保護設為必要檢查）：
  - 觸發：`pull_request` 與推送到 `main`
  - 步驟：`npm ci`、型別檢查、lint、`npm test`、語言檔 key 一致性檢查（zh-TW 與 en 的 key 不一致即失敗）、`node scripts/check-ac-coverage.mjs`
  - `npm test` 必須一次跑完所有 workspace 的全部單元與元件測試（以 Vitest 的 projects 或 workspace 設定涵蓋 `packages/*` 與 `locales`），任一測試失敗即以非零結束；之後新增的套件放在 `packages/` 下即自動納入，不需再改 CI
  - Playwright 端對端測試不在此 job；由第一個寫 e2e 測試的任務另加
- 在 `CLAUDE.md` 的「指令」段落註明：合併到 `main` 須經 PR 且 CI 全綠
- 根目錄 `package.json` 預留指令：`upload`、`sync`、`sync-downloads`、`admin`、`dev`、`build`，先指向各套件的空入口，之後由對應任務填入實作，不需再改根目錄設定
- Vitest 與 Playwright 設定，測試檔命名規則見 `CLAUDE.md` 第 11 條；`node scripts/check-ac-coverage.mjs --wave N` 在 W1 之後開始檢查，W0 不啟用
- 語言檔 key 一致性腳本須去除複數後綴（`_one`、`_other`）後再比對
- 在 `CLAUDE.md` 的「指令」段落補上實際指令

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-13.1（lint 規則在 CI 執行）
- AC-13.4（key 一致性檢查，刻意製造不一致時會失敗）
- AC-13.13 的 CI 部分
- AC-9.3（CI 觸發條件與步驟的設定檢查；以測試驗證 `npm test` 涵蓋每個 workspace，且任一 workspace 有失敗的測試時以非零結束。設定檢查可用文字比對，不另加 YAML 套件）

- [x] `npm run lint` 與型別檢查通過
- [x] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 自動部署到 GitHub Pages（W4）
- 任何功能邏輯

## 測試結果

- `npm run typecheck`、`npm run lint`、`npm run check:locales`、`node scripts/check-ac-coverage.mjs` 通過
- `npm test`：2 個測試檔、21 個測試全數通過（AC-9.3、AC-13.1、AC-13.4、AC-13.13）；含 wave 0 審查後的修正：lint 改為 `jsx-only` 並涵蓋屬性字串、複數與非複數混用、locales 失敗案例、無測試即失敗
