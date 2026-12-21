# FR-2 檔案格式處理（P0）

> 優先級：P0　里程碑：M1　依賴：FR-5　主要目錄：cli

**原則**：原檔一律原樣上傳，不做任何修改；展示用縮圖一律轉為 WebP。

| 類型 | 縮圖產生方式 |
| --- | --- |
| JPEG、PNG、WebP、TIFF | sharp 直接處理 |
| HEIC、HEIF | 先以 heic-convert 或系統工具解碼，再交給 sharp |
| RAW（CR2、CR3、NEF、ARW、RAF、ORF、RW2、DNG） | 以 exiftool 取出內嵌 JPEG 預覽再縮放 |
| 影片 | 不支援（含 GIF），警告並跳過 |

**需求**

- 預設產生三種尺寸：thumb（320px）、medium（1024px）、large（2048px），長邊為準。原圖長邊小於目標尺寸時，仍照常產生該尺寸的檔案，但不放大，維持原圖的像素尺寸。
- 縮圖套用 EXIF 方向、轉為 sRGB，且不保留任何中繼資料。
- RAW 與 JPEG 同檔名成對時，視為同一張照片，縮圖以 JPEG 為準，另一檔記錄為 companion。

**驗收標準**

- AC-2.1：每種支援格式至少一個測試檔，皆能產生三種尺寸，方向正確；原圖小於目標尺寸時三個檔案仍都產生，且像素尺寸不大於原圖。
- AC-2.2：iPhone（Display P3）拍攝的 HEIC，縮圖與以標準 sRGB 轉換產生的參考圖相比，平均色差 ΔE 不大於 5。
- AC-2.3：RAW 若無可用預覽圖，該張標記為 failed，不產生空圖或損壞圖。
- AC-2.4：RAW 加 JPEG 成對檔案在相簿中只出現一次，且兩個原檔皆已上傳。
- AC-2.5：以 exiftool 檢查三種尺寸縮圖，皆不含 GPS 及其他 EXIF 欄位。
- AC-2.6：S3 上原檔的 Content-Type 正確，重新下載後 MD5 與本機原檔相同。
