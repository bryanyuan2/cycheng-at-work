# W4 sync：增量同步與原圖下載副本

> Wave：4　建議模型：強

## 目標

實作 `npm run sync` 與下載副本的複製、移除。這是最容易出錯的部分，請以測試先行。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-15-sync.md`
- `docs/spec/fr-08-2-original-download.md`
- `docs/spec/fr-06-s3-cdn.md`（downloads 路徑與快取）

## 可修改的目錄

- `packages/cli/sync/`
- `packages/site/src/features/download/`（含 `DownloadSlot.tsx`）
- 根目錄 `package.json` 中 `sync`、`sync-downloads` 兩個 script 的指向
- `locales/`（只在 `download.` 前綴下新增）

## 不可修改

- `packages/shared/`

## 要交付的內容

- `sync` 與 `sync-downloads`，含 `--dry-run`
- 狀態快照比對、期望狀態判斷、刪除前確認
- `downloads/` 的複製與移除，`Content-Disposition` 與 5 分鐘快取
- 單張照片頁的「下載原圖」按鈕、格式與檔案大小顯示

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-15.1 到 AC-15.12
- AC-8.23、8.24、8.28
- AC-8.25、8.26、8.27、6.5、6.7（以 mock 與設定檢查驗證：S3 metadata、Content-Disposition、快取與 CORS 設定；真實驗證在 w5-verify）

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 真實 CloudFront 驗證（W5）
