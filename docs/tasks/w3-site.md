# W3 site：公開網站

> Wave：3　建議模型：中

## 目標

實作公開網站：縮圖牆、標籤列、排序、單張照片頁、授權顯示、路由與 GitHub Pages 的 404 轉址。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-08-site.md`
- `docs/spec/fr-08-1-gallery-layout.md`
- `docs/spec/fr-14-license.md`（顯示部分）
- `docs/spec/fr-12-ui.md` 與 `ui` 套件的元件
- `docs/spec/fr-06-s3-cdn.md`（縮圖網址與快取）

## 可修改的目錄

- `packages/site/`
- `locales/`（只在 `nav.`、`gallery.`、`photo.`、`license.`、`site.` 前綴下新增）

## 不可修改

- `packages/shared/`、`packages/ui/`（需要新元件時回報）

## 要交付的內容

- 頁首、標籤列、瀑布流（最短欄位演算法）、排序選單
- 篩選狀態與網址參數同步
- 單張照片頁 `/photo/<id>`（先查 `photoYears` 再載入該年 JSON）、找不到頁面
- 授權顯示、`rel="license"`、JSON-LD
- 404.html 轉址與 base path
- 頁首語言切換元件（偵測機制由 W2 提供）
- 建置前的資料過濾（`dist` 不含隱藏照片資料，AC-8.5），與以 `buildIndex()` 驗證 `index.json`
- 排序選單的「最近新增」與「篩選」面板（年份、相機、鏡頭、授權）
- 單張照片頁預留兩個空的插槽元件：`packages/site/src/features/download/DownloadSlot.tsx` 與 `packages/site/src/features/comments/CommentsSlot.tsx`，供 W4 各自填入

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-8.1、8.2、8.3、8.4、8.5、8.7、8.8、8.9、8.10、8.11、8.34
- AC-8.13 到 AC-8.22
- AC-8.31、8.32
- AC-14.5 到 AC-14.10
- AC-12.1、12.2、12.4（縮圖牆）、12.5（開啟照片與返回）、12.6
- AC-13.9、13.10
- manual：AC-8.6（iOS Safari、Android Chrome 實機，列入 w5-verify）

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 地圖、分享預覽（W4）、留言（W4）、下載按鈕（W4）
