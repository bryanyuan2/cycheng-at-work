# W4 部署、留言、地圖與分享預覽

> Wave：4　建議模型：中

## 目標

實作 GitHub Pages 自動部署、Giscus、地圖視圖，以及（若驗證可行）分享預覽靜態頁。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/fr-09-build-deploy.md`
- `docs/spec/fr-11-giscus.md`
- `docs/spec/fr-08-site.md`（地圖與分享預覽）

## 可修改的目錄

- `.github/workflows/`
- `packages/site/src/features/comments/`（含 `CommentsSlot.tsx`）、`packages/site/src/features/map/`、`packages/site/src/features/share-preview/`
- 分享預覽所需的 Vite 建置設定（僅此項）
- `locales/`（只在 `comments.`、`map.`、`share.` 前綴下新增）

## 不可修改

- `packages/shared/`

## 要交付的內容

- 部署流程：建置前資料驗證，建置失敗時線上版本不受影響
- Giscus 延遲載入、主題同步、固定繁體中文
- 地圖視圖（Leaflet 加 OpenStreetMap）
- 分享預覽：先驗證建置時間可接受，再決定是否實作

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-11.2 到 AC-11.7、AC-13.8
- AC-8.30
- 設定檢查：workflow 內容、Giscus 設定；真實執行的項目（AC-9.1、9.2、11.1、11.8、8.12）列入 w5-verify 人工核對表

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 全量上傳（W5）
