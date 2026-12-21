# 非功能需求

| 類別 | 需求 |
| --- | --- |
| 成本 | 目標為年度總成本明顯低於 Flickr 年費。以 25～40 GB 原檔估算，S3 儲存約每月 1 美元上下（價格請以 AWS 官網為準）。需設定費用警示，門檻由站主決定。 |
| 效能 | 5000 筆 JSON 壓縮後不超過 1 MB；縮圖牆延遲載入；篩選低於 200 毫秒（量測方式見 AC-8.2）。 |
| 可靠性 | 檔案寫入皆為原子操作；自動備份；上傳可中斷並續傳；git 保存所有 JSON 與歷史紀錄。 |
| 備份 | 原檔保有兩份：S3，以及站主自行維護、與上傳來源資料夾分開存放的本機備份。留言與按讚資料（GitHub Discussions）另需定期以 GitHub API 匯出備份；不另設第三份雲端原檔備份。 |
| 安全與隱私 | 原檔 bucket 封鎖公開存取；憑證不進 repo；編輯工具僅綁 localhost；縮圖去除 EXIF；JSON 內的 GPS 降精度至小數第 3 位（開放下載的原圖副本例外，見 FR-8.2）。公開 repo 會包含 data/ 下的 JSON 與 ledger.jsonl（含原始檔名與 S3 路徑）；.cache/、data/.backup/、.env 與任何憑證檔必須列入 .gitignore，憑證只透過環境變數或 AWS profile 提供。 |
| 相容性 | Node.js LTS；瀏覽器為 Chrome、Safari、Firefox、Edge 最新兩個主要版本。 |
| 可維護性 | 全面使用 TypeScript；三個應用共用 shared 套件；歷史紀錄含版本欄位；schema 變更時需提供資料遷移腳本。 |
