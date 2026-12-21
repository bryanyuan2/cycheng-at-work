# FR-6 S3 與 CDN（P0）

> 優先級：P0　里程碑：M1（AC-6.5、AC-6.7 於 M4）　依賴：FR-5　主要目錄：cli

**需求**

- 原檔存放於私有路徑，不對外公開；儲存類別可選 Standard-IA 或 Glacier Instant Retrieval。
- 縮圖公開讀取，對外一律透過 CloudFront 提供（站主已確認）；bucket 本身維持私有並開啟 Block Public Access，CloudFront 以 Origin Access Control 存取 bucket，bucket policy 只授權 thumb/、medium/、large/ 與 downloads/ 前綴，不授權 originals/。
- 跨網域（CORS）：網站在 GitHub Pages、圖片在 CloudFront 網域，用 `<img>` 載入圖片不需要 CORS，下載原圖也以連結加 `Content-Disposition: attachment` 實作，因此 v1 不設定 CORS。若日後需要用 `fetch`、canvas 讀取像素或 Service Worker 快取 CloudFront 上的內容，再在 CloudFront 的回應標頭政策加入 CORS，只允許站主的網站網域（開發時加上 localhost）；改用自訂網域時需同步更新。CORS 不能防止圖片被盤連。
- 縮圖設定 `Cache-Control: public, max-age=31536000, immutable`。
- downloads/ 路徑使用較短的快取：Cache-Control: public, max-age=300，讓撤銷下載後最多 5 分鐘內失效；縮圖仍使用長期快取。
- 檔名由 MD5 決定；S3 路徑（含 YYYY/MM）於首次上傳時寫入照片資料的 original.key（歷史紀錄的 key 為其副本），之後固定不變；中斷後重跑時，優先沿用已存在的 original.key 或歷史紀錄的 key，兩者都沒有才由拍攝時間的當地年月計算，重傳、--force 或修改拍攝時間都不會產生新的路徑。
- 啟用 AWS Budgets 費用警示。
- IAM 憑證採最小權限，僅限該 bucket，且不得進入 repo。

**驗收標準**

- AC-6.1：未帶簽名的匿名請求存取原檔 URL（`originals/` 路徑），回應 403；即使啟用原圖下載功能，此行為不變。
- AC-6.2：縮圖 URL 可匿名存取，回應標頭包含 immutable 快取設定。
- AC-6.3：已建立 AWS Budgets 警示，並完成一次通知測試。
- AC-6.4：repo 與歷史提交中搜尋不到任何 AWS 金鑰。
- AC-6.8：.gitignore 已列入 .cache/、data/.backup/、.env 與憑證檔；git ls-files 的結果不含這些路徑。
- AC-6.9：以 --force 重新處理一張照片，並把其拍攝時間改到不同月份後，S3 上該 MD5 只有一個物件，路徑與照片資料的 original.key 不變。
- AC-6.5：`downloads/` 路徑下只有 `downloadable` 為 true 的照片；其餘照片的 `downloads/` 路徑回應 403 或 404；撤銷開放下載並同步後，最多 5 分鐘內該路徑回應 403 或 404。
- AC-6.6：直接以 S3 網址（不經 CloudFront）存取縮圖、下載副本或原檔，皆回應 403；bucket 和帳號層級的 Block Public Access 維持開啟。
- AC-6.7：在部署後的網站瀏覽縮圖牆與單張照片頁，瀏覽器主控台沒有跨網域（CORS）錯誤；點擊下載原圖直接觸發下載，而非開啟預覽。
- AC-6.10：模擬 S3 上傳成功、但照片資料與歷史紀錄尚未寫入就中斷，重跑後 S3 上該 MD5 只有一個物件；若兩次解析出的拍攝月份不同，仍沿用已存在物件的路徑。
