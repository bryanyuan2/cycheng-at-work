# CLAUDE.md

自架相簿系統（取代 Flickr）。約 5000 張相片，每月新增 30～50 張。原檔與多尺寸圖放 AWS S3（前面接 CloudFront），靜態網站用 React 部署到 GitHub Pages，沒有資料庫，資料全部是 repo 內的 JSON。

## 規格與計畫在哪裡

- 規格：`docs/spec/README.md`（每個 FR 一個檔，含需求與驗收標準 AC）
- 開發計畫：`docs/plan.md`
- 任務清單與執行規則：`docs/tasks/README.md`

開始任何工作前，只讀你的任務檔指定的 FR 檔、`docs/spec/data-model.md` 與本檔，不要通讀整份規格。

## 開發守則（constitution）

1. TypeScript strict。三個應用（cli、admin、site）共用 `shared` 的型別與 zod schema，資料格式以 schema 為準，不各自定義。
2. 驗證方式分三類（見 `docs/tasks/README.md`）：auto 的 AC 至少對應一個自動化測試，測試通過才算完成；manual（實機、真實 GitHub 等）與 real-aws 的 AC 不寫假測試，只寫能自動化的部分（例如設定檢查），其餘列入 w5-verify 的人工核對表。
3. 所有使用者可見字串放在 `locales/zh-TW.json` 與 `locales/en.json`，元件內不得寫死文字；新增字串時兩個檔在同一個變更內都要加；key 去除複數後綴（`_one`、`_other`）後必須一致。每個任務只能在任務檔指定的 key 前綴下新增。
4. 憑證、AWS 金鑰、本機絕對路徑不得進入 repo。`.cache/`、`data/.backup/`、`.env` 一律在 `.gitignore`。
5. 所有 JSON 寫入使用原子寫入（先寫暫存檔再改名），輸出時鍵順序與陣列順序固定，讓 git diff 乾淨。
6. 原檔一律原樣上傳、不修改；`originals/` 永遠私有。公開的只有 `thumb/`、`medium/`、`large/` 與 `downloads/`。
7. 編輯工具（admin）的本機 API 只綁 127.0.0.1，並檢查 Host、Origin 與啟動 token。
8. 開發與測試不使用真實 AWS：S3 與 CloudFront 一律用 mock；M1 到 M4 的驗收以 mock 與設定檢查為準；真實 bucket 只在 M5（w5-verify）的測試批、真實環境驗證與全量上傳使用。
9. 一個任務只改它任務檔列出的目錄。需要改到共用契約（`shared`）時，先停下來回報，不要自行擴張範圍。
10. 新增或修改 UI 時，同時確認英文版面不破版。
11. 測試命名：每條 auto AC 至少有一個測試，測試名稱以 AC 編號開頭，例如 `it("AC-3.2: skips files whose MD5 is already done", …)`。測試檔命名為 `*.test.ts(x)`（單元與元件）或 `*.spec.ts`（Playwright，放 `e2e/`）。審查時以 `node scripts/check-ac-coverage.mjs --wave N` 檢查。
12. CI 是合併關卡：合併到 `main` 一律經 PR，CI（型別檢查、lint、所有 workspace 的全部單元與元件測試、語言檔 key 一致性、AC 歸屬檢查）全綠才能合併；不在本機直接合併進 `main`，也不直接推送到 `main`。

## 慣例

- 規格與說明文件一律使用繁體中文；程式碼識別字、程式碼註解、commit 訊息、PR 標題與 PR 描述一律使用英文。
- 套件管理使用 npm workspaces。
- 完成一個任務時，在任務檔最後勾選完成條件並列出測試結果，不另寫長篇總結。

## 指令

合併到 `main` 須經 PR 且 CI（job 名稱 `ci`）全綠。

- `npm ci`：安裝相依套件
- `npm test`：Vitest 一次跑完 `packages/*` 與 `locales` 的全部單元與元件測試
- `npm run lint`：ESLint（含 `no-literal-string`）
- `npm run typecheck`：`tsc --noEmit`
- `npm run check:locales`：zh-TW 與 en 語言檔 key 一致性檢查
- `npm run check:ac`：AC 歸屬檢查（審查單一 wave 時用 `node scripts/check-ac-coverage.mjs --wave N`）
- `npm run verify -- [--wave N]`：一次跑完上面全部檢查，只輸出精簡表格（完成任務前用這個）
- `node scripts/wave-check.mjs <task> [--wave N]`：審查前的機械檢查（範圍、金鑰與路徑、CI、verify）
- `node scripts/task-context.mjs <task>`：開工時一次取得任務需要的 AC、任務檔與規格；shared 介面看 `packages/shared/API.md`，測試寫法看 `docs/testing.md`
- `node scripts/locale-key.mjs add <key> --zh … --en …`：同時在兩個語言檔新增 key
- `npm run upload`、`npm run sync`、`npm run sync-downloads`：cli 入口（W2 起實作）
- `npm run admin`：編輯工具（W2 起實作）
- `npm run dev`、`npm run build`：site（W3 起實作）
