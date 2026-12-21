# cycheng-at-work 相簿系統（取代 Flickr）產品需求 Ticket

| 欄位 | 內容 |
| --- | --- |
| Ticket ID | TBD |
| 類型 | Epic |
| 狀態 | Draft |
| 優先級 | P1 |
| 建立日期 | 2026-12-21 |
| 負責人 | TBD |

## 1. 背景與目標

目前使用 Flickr 付費方案保存約 5000 張相片，每月新增約 30～50 張。為節省年費，希望改為自建方案：原檔與多尺寸展示圖存放於 AWS S3，相簿網站以靜態頁面託管於 GitHub Pages，不建立資料庫，所有相簿資料以本機 JSON 管理。

**目標**

- G1：取代 Flickr 付費方案，年度總成本明顯低於 Flickr 年費。
- G2：永久保存所有原始檔，並自動產生多種尺寸的展示圖。
- G3：相簿資料不使用資料庫、無常駐後端，僅使用靜態網站加 JSON。
- G4：提供離線編輯工具，可單張或批次管理標籤等中繼資料。
- G5：可依年份、標籤、地點等條件瀏覽與篩選。
- G6：提供按讚與評論，以 Giscus（GitHub Discussions）實作，不自架資料庫。

## 2. 使用者

| 角色 | 說明 |
| --- | --- |
| 站主 | 唯一管理者，在本機操作上傳指令與離線編輯工具。 |
| 訪客 | 瀏覽公開網站不需登入；按讚與留言需以 GitHub 帳號登入。 |

## 3. 系統概觀

**日常流程**：本機照片資料夾 → `npm run upload`（EXIF、縮圖、上傳 S3、更新 JSON）→ `npm run admin`（離線編輯標籤）→ npm run sync（有影響 S3 的變動時）→ git push → GitHub Actions 建置 → GitHub Pages 上線。

| 套件 | 職責 |
| --- | --- |
| shared | 型別、zod schema、JSON 讀寫、標籤正規化 |
| cli | 上傳指令（掃描、去重、EXIF、縮圖、S3、寫 JSON 與歷史紀錄） |
| admin | React 離線編輯工具，只在本機執行，不部署 |
| site | React 公開相簿網站，部署到 GitHub Pages |
| ui | 共用的 Tailwind CSS 設計 token 與 React 元件，供 admin 與 site 使用 |
| locales | 獨立維護的語言檔（zh-TW、en），與範本及元件分開，供 admin 與 site 共用 |

技術選型：React、Vite、TypeScript、Tailwind CSS、React Router、i18next 與 react-i18next、Zustand、zod、Fastify（本機 API）、sharp、exifr、exiftool-vendored、AWS SDK v3、Leaflet 與 OpenStreetMap、Giscus（留言與按讚）。
