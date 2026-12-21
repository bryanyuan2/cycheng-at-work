# FR-5 資料模型與 JSON 輸出（P0）

> 優先級：P0　里程碑：M1　依賴：（無，其他 FR 都依賴它）　主要目錄：shared

**需求**

- `data/index.json`：年份、照片 id 對年份的對照（photoYears）、標籤、相機、鏡頭的清單及數量（由 shared 的 `buildIndex()` 計算，隱藏照片不計入），以及建置時由 data/config.json 併入的常用標籤設定（featuredTags、featuredLimit），讓網站不必另外讀取設定檔。
- `data/photos-YYYY.json`：依年份分檔，檔內依拍攝時間排序。
- 所有讀寫經過 zod 驗證。
- 輸出時鍵順序與陣列順序固定，讓 git diff 乾淨。

**驗收標準**

- AC-5.1：5000 筆資料下，data/index.json 與 data/photos-\*.json 經 gzip 壓縮後總計不超過 1 MB（ledger 與 config 不計）。
- AC-5.2：未被修改的照片，在重新儲存後 git diff 為空。
- AC-5.3：任何不符合 schema 的資料會被拒絕寫入，並顯示明確的錯誤訊息。
- AC-5.4：排序在混合有無時區偏移的資料時，排序結果仍與「當地時間字串由小到大」的順序一致。
