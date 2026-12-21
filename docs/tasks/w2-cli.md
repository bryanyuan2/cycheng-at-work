# W2 cli：上傳指令

> Wave：2　建議模型：強

## 目標

實作 `npm run upload`：掃描、去重、EXIF、縮圖、上傳 S3、寫 JSON 與歷史紀錄。S3 一律使用 mock。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-01-upload.md`
- `docs/spec/fr-02-formats.md`
- `docs/spec/fr-03-dedup-ledger.md`
- `docs/spec/fr-04-exif.md`
- `docs/spec/fr-06-s3-cdn.md`（上傳與路徑部分）
- `docs/spec/fr-14-license.md`（上傳時寫入預設授權）

## 可修改的目錄

- `packages/cli/`
- `tests/fixtures/`

## 不可修改

- `packages/shared/`（契約有問題時停下回報）
- `sync` 指令相關檔案（W4）

## 要交付的內容

- `upload` 指令與全部參數（`--dry-run`、`--retry-failed`、`--force`、`--regen-thumbs --ids`、`--refresh-meta`、`--tags`）
- 格式處理：JPEG、PNG、WebP、TIFF、HEIC、RAW（內嵌預覽）；影片與 GIF 警告並跳過
- 寫入 `uploadedAt`，複製 thumb 到 `.cache/thumbs/<id>.webp`，上傳後以 `buildIndex()` 重算 `index.json`
- 三種尺寸縮圖（原圖較小時不放大）、轉 sRGB、去除中繼資料
- EXIF 擷取、GPS 降精度、`dateSource`
- S3 上傳（originals 私有）與歷史紀錄最後寫入
- 測試圖片 fixture 與 S3 mock

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-1.1 到 AC-1.7
- AC-2.1 到 AC-2.6
- AC-3.1 到 AC-3.4（含中斷後重跑）
- AC-4.1 到 AC-4.3、AC-4.5 到 AC-4.8（AC-4.4 由 w1-shared 負責）
- AC-6.1、6.2、6.6（以 mock 或設定檢查驗證 policy 與標頭設定；真實驗證在 w5-verify）
- AC-6.4、AC-6.8、AC-6.9、AC-6.10
- AC-14.1

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- `sync` 與下載副本（W4）
- 真實 AWS（只在 W5 使用）
