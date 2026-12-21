# 開發計畫

本文件說明「怎麼做」，規格說明「做什麼」。規格見 `docs/spec/README.md`。

## 1. Repo 結構

```
/
├── CLAUDE.md
├── docs/            spec、plan、tasks
├── data/            相簿資料（JSON，隨 git 公開）
│   ├── index.json   建置時產生的彙總檔
│   ├── photos-YYYY.json
│   ├── ledger.jsonl
│   ├── config.json
│   ├── aliases.json
│   └── .sync-state.json
├── tests/fixtures/  測試用小圖（不含真實個人照片）
├── e2e/             Playwright 端對端測試
├── locales/         zh-TW.json、en.json（工作區套件）
├── packages/
│   ├── shared/      型別、zod schema、JSON 讀寫、標籤正規化、md5
│   ├── cli/         upload、sync 指令
│   ├── ui/          Tailwind token 與 React 元件
│   ├── admin/       本機編輯工具（Fastify API 加 React 介面）
│   └── site/        公開網站
└── .github/workflows/
```

## 2. 依賴與並行順序

```
shared ──┬─> cli ───────────────┐
         ├─> admin(core) ─> admin(ui)
         └─> site <── ui <── locales
                          └─> sync(cli) 需要 cli、admin 的資料契約
```

- `shared` 先完成並凍結契約，其餘才可平行。
- `cli`、`ui + locales`、`admin core` 三者目錄互不重疊，可同時進行（wave 2）。
- `site` 與 `admin ui` 依賴 `ui`，同時進行（wave 3）。
- `sync` 依賴 `cli` 與資料契約，最容易出錯，用強模型並以測試先行（wave 4）；照片頁在 wave 3 先預留插槽元件，`sync` 與部署留言地圖兩個任務各填各的目錄，因此可並行。

## 3. 測試策略

| 層級 | 工具 | 用在哪裡 |
|---|---|---|
| 單元測試 | Vitest | shared（schema、原子寫入、排序、標籤）、cli（EXIF 解析、去重、年份邊界）、admin（Undo、Redo、批次） |
| S3 mock | `aws-sdk-client-mock` | cli 與 sync 的上傳、複製、刪除、列舉 |
| 元件與頁面 | Vitest 加 Testing Library | ui 元件、site 篩選與排序邏輯 |
| 端對端 | Playwright | site 的路由、404 轉址、語言切換；admin 的批次編輯與儲存 |
| 靜態檢查 | tsc、ESLint | 型別、`no-literal-string`、語言檔 key 一致性（自訂腳本） |

測試資料：`tests/fixtures/` 放約 10 張小型測試圖，涵蓋 JPEG、PNG、WebP、TIFF、HEIC、RAW、無 EXIF、損毀 EXIF、帶時區偏移、帶 GPS、原圖小於 2048px。fixture 圖片不放真實個人照片，避免進入公開 repo。

## 4. 主要技術決定

| 項目 | 決定 | 備註 |
|---|---|---|
| 建置 | Vite | site 與 admin 各自一個 Vite 專案 |
| 狀態管理 | Zustand | admin 的選取、批次操作與 Undo、Redo 堆疊 |
| 路由 | React Router | `/`、`/photo/<id>`、`/map`、404；GitHub Pages 以 404.html 轉址 |
| 瀑布流 | 自行實作最短欄位演算法 | 不使用 CSS columns，才能維持由左至右的排序 |
| 虛擬捲動 | admin 使用 | 5000 張縮圖 |
| i18n | i18next 加 react-i18next | 語言檔放 `locales/`，CI 檢查 key 一致 |
| 縮圖 | sharp，HEIC 另用解碼工具，RAW 用 exiftool 取內嵌預覽 | HEIC 解碼工具待 W2 時選定 |
| 同步 | 狀態快照比對 | 見 `fr-15-sync.md` |

## 5. 待在實作時決定的技術細節

- HEIC 解碼：`heic-convert` 或系統工具，依本機實測的色彩與速度選擇。
- 分享預覽（P1）：建置時為每張公開照片預先產生靜態頁，需先驗證建置時間可接受。
- 元件庫（未決 #11）：需在 W2 的 `ui` 任務開始前決定。

## 6. 成本控制

- 開發階段不碰真實 AWS，費用為零。
- 任務檔只帶單一 FR 與資料契約，避免每個 agent 重讀整份規格。
- 強模型只用在：`shared`、`cli`、`admin core`、`sync` 與最後審查；其餘用較便宜的模型。細節見 `docs/tasks/README.md`。
- 每個 wave 結束才做一次審查，不讓 agent 互相審查來回。
