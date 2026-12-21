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
- `packages/site/` 的留言、地圖與預覽相關檔案

## 不可修改

- `packages/shared/`

## 要交付的內容

- 部署流程：建置前資料驗證，建置失敗時線上版本不受影響
- Giscus 延遲載入、主題同步、固定繁體中文
- 地圖視圖（Leaflet 加 OpenStreetMap）
- 分享預覽：先驗證建置時間可接受，再決定是否實作

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-9.1、AC-9.2
- AC-11.1 到 AC-11.8
- AC-8.12、AC-8.30、AC-8.31、AC-8.32

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 全量上傳（W5）
