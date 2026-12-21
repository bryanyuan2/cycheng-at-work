# AC 追蹤表

由 wave-reviewer 在每個 wave 結束後更新「狀態」欄；任務檔或規格變動時執行 `node scripts/gen-ac-status.mjs` 重新產生（狀態會保留）。

驗證方式：auto 為自動化測試；manual 為實機或真實 GitHub，由站主驗證；real-aws 為真實 AWS，由站主驗證。負責任務有多個時，代表 mock 與真實驗證分層，或資料層與介面各負責一半（見 `docs/tasks/README.md` 規則 8）。

狀態值：todo、auto-pass、manual-pass、waived。

| AC | 摘要 | 驗證方式 | 負責任務 | 狀態 |
|---|---|---|---|---|
| AC-1.1 | 對 50 張測試照片執行後，S3 具有原檔與各尺寸檔，相簿 JSON 有 50 筆，歷史 | auto | w2-cli | todo |
| AC-1.2 | 同一資料夾再執行一次，新增 0 張、重複略過 50 張，不呼叫 S3 上傳、不重新縮圖。 | auto | w2-cli | todo |
| AC-1.3 | --dry-run 不產生任何 S3 寫入，也不修改任何本機資料檔，並列出預計新增與略過 | auto | w2-cli | todo |
| AC-1.4 | 上傳過程中強制結束程式後重新執行，能完成剩餘照片，最終結果與一次跑完相同，S3 無重複物 | auto | w2-cli | todo |
| AC-1.5 | 單張處理失敗不中止整批，失敗項目記為 failed，可用 --retry-failed  | auto | w2-cli | todo |
| AC-1.6 | 不支援的格式（含影片與 GIF）被列入「不支援格式略過」並顯示警告，不計入失敗。 | auto | w2-cli | todo |
| AC-1.7 | 以 --force、--regen-thumbs --ids、--refresh-met | auto | w2-cli | todo |
| AC-2.1 | 每種支援格式至少一個測試檔，皆能產生三種尺寸，方向正確；原圖小於目標尺寸時三個檔案仍都產 | auto | w2-cli | todo |
| AC-2.2 | iPhone（Display P3）拍攝的 HEIC，縮圖與以標準 sRGB 轉換產生的 | auto | w2-cli | todo |
| AC-2.3 | RAW 若無可用預覽圖，該張標記為 failed，不產生空圖或損壞圖。 | auto | w2-cli | todo |
| AC-2.4 | RAW 加 JPEG 成對檔案在相簿中只出現一次，且兩個原檔皆已上傳。 | auto | w2-cli | todo |
| AC-2.5 | 以 exiftool 檢查三種尺寸縮圖，皆不含 GPS 及其他 EXIF 欄位。 | auto | w2-cli | todo |
| AC-2.6 | S3 上原檔的 Content-Type 正確，重新下載後 MD5 與本機原檔相同。 | auto | w2-cli | todo |
| AC-3.1 | 內容相同但檔名不同的檔案，被判定為已處理並略過。 | auto | w2-cli | todo |
| AC-3.2 | 在編輯工具中刪除（狀態 ignored）的照片，再次放入上傳資料夾時不會被重新上傳。 | auto | w2-cli | todo |
| AC-3.3 | 歷史紀錄中不含任何本機絕對路徑。 | auto | w2-cli | todo |
| AC-3.4 | 模擬在 S3 上傳完成、尚未寫入歷史紀錄時中斷，重跑後能正確補完，且 S3 不出現重複物 | auto | w2-cli | todo |
| AC-4.1 | 輸出的 EXIF 物件只包含上述欄位，缺漏的欄位直接省略，不寫入 null。 | auto | w2-cli | todo |
| AC-4.2 | 拍攝時間讀取順序為 DateTimeOriginal、CreateDate、檔案修改時間 | auto | w2-cli | todo |
| AC-4.3 | 具有時區偏移的照片保留完整偏移；沒有偏移者儲存當地時間，不自行加上時區。 | auto | w2-cli | todo |
| AC-4.4 | year 取當地時間年份。測試案例：2024-12-31T23:30:00-05:00  | auto | w1-shared、w2-cli | todo |
| AC-4.5 | width 與 height 取自縮圖處理流程中旋轉後的實際尺寸。 | auto | w2-cli | todo |
| AC-4.6 | GPS 座標四捨五入至小數第 3 位。 | auto | w2-cli | todo |
| AC-4.7 | EXIF 損毀或缺漏時，該張照片仍可完成處理，不會因此失敗。 | auto | w2-cli | todo |
| AC-4.8 | 有 GPS 的照片只記錄降精度後的座標（lat、lng），不呼叫任何外部地理編碼服務，也 | auto | w2-cli | todo |
| AC-5.1 | 5000 筆資料下，data/index.json 與 data/photos-\*.j | auto | w1-shared | todo |
| AC-5.2 | 未被修改的照片，在重新儲存後 git diff 為空。 | auto | w1-shared | todo |
| AC-5.3 | 任何不符合 schema 的資料會被拒絕寫入，並顯示明確的錯誤訊息。 | auto | w1-shared | todo |
| AC-5.4 | 排序在混合有無時區偏移的資料時，排序結果仍與「當地時間字串由小到大」的順序一致。 | auto | w1-shared | todo |
| AC-6.1 | 未帶簽名的匿名請求存取原檔 URL（originals/ 路徑），回應 403；即使啟用 | real-aws | w2-cli、w5-verify | todo |
| AC-6.2 | 縮圖 URL 可匿名存取，回應標頭包含 immutable 快取設定。 | real-aws | w2-cli、w5-verify | todo |
| AC-6.3 | 已建立 AWS Budgets 警示，並完成一次通知測試。 | real-aws | w5-verify | todo |
| AC-6.4 | repo 與歷史提交中搜尋不到任何 AWS 金鑰。 | auto | w2-cli | todo |
| AC-6.5 | downloads/ 路徑下只有 downloadable 為 true 的照片；其餘照 | real-aws | w5-verify | todo |
| AC-6.6 | 直接以 S3 網址（不經 CloudFront）存取縮圖、下載副本或原檔，皆回應 403 | real-aws | w2-cli、w5-verify | todo |
| AC-6.7 | 在部署後的網站瀏覽縮圖牆與單張照片頁，瀏覽器主控台沒有跨網域（CORS）錯誤；點擊下載原 | real-aws | w5-verify | todo |
| AC-6.8 | .gitignore 已列入 .cache/、data/.backup/、.env 與憑 | auto | w2-cli | todo |
| AC-6.9 | 以 --force 重新處理一張照片，並把其拍攝時間改到不同月份後，S3 上該 MD5  | auto | w2-cli | todo |
| AC-6.10 | 模擬 S3 上傳成功、但照片資料與歷史紀錄尚未寫入就中斷，重跑後 S3 上該 MD5 只 | auto | w2-cli | todo |
| AC-7.1 | 服務僅綁定 127.0.0.1，同網段其他機器無法連線。 | auto | w2-admin-core | todo |
| AC-7.2 | 載入 5000 張照片時，DOM 中的縮圖節點不超過 200 個，且在桌面 Chrome | manual | w3-admin-ui、w5-verify | todo |
| AC-7.3 | 選取 30 張並批次加入標籤後儲存，這 30 筆含該標籤，且 git diff 只包含這 | auto | w2-admin-core | todo |
| AC-7.4 | 批次面板的標籤數量顯示正確，點擊可對整批加入或移除該標籤。 | auto | w2-admin-core、w3-admin-ui | todo |
| AC-7.5 | 任何批次操作皆可 Undo，並可 Redo，還原後資料與操作前完全一致。 | auto | w2-admin-core | todo |
| AC-7.6 | 標籤重新命名或合併後，所有照片同步更新，不遺留舊標籤。 | auto | w2-admin-core | todo |
| AC-7.7 | 儲存採原子寫入（先寫暫存檔再改名），儲存前自動備份到 data/.backup/，保留最 | auto | w1-shared、w2-admin-core | todo |
| AC-7.8 | 中斷網路狀態下可啟動工具並完成編輯與儲存。 | auto | w2-admin-core | todo |
| AC-7.9 | 在工具中刪除照片後，該 MD5 的歷史紀錄狀態為 ignored，且不會出現在相簿 JS | auto | w2-admin-core | todo |
| AC-7.10 | 儲存前的差異預覽列出所有被修改的欄位，與實際寫入的 git diff 一致；Ctrl+S | auto | w2-admin-core、w3-admin-ui | todo |
| AC-7.11 | 輸入別名標籤（例如別名清單中的 trip）並儲存，寫入的是標準標籤；標籤管理的重新命名、 | auto | w2-admin-core | todo |
| AC-7.12 | 從瀏覽器中的其他網頁（非工具自己的頁面）對本機 API 發出請求，因缺少 token 或 | auto | w2-admin-core | todo |
| AC-8.1 | 首次載入只需取得 index.json（已含建置時併入的常用標籤設定）與依排序方向的第一 | auto | w3-site | todo |
| AC-8.2 | 5000 張資料下，在桌面 Chrome 連續 20 次篩選，畫面更新時間的 p95 低 | auto | w3-site | todo |
| AC-8.3 | 含篩選條件的網址可分享，重新整理後狀態可完全還原。 | auto | w3-site | todo |
| AC-8.4 | 單張照片頁的 EXIF 摘要格式正確，缺欄位時不顯示空白或 undefined。 | auto | w3-site | todo |
| AC-8.5 | 建置產出（dist）中不包含任何隱藏照片的資料，也不包含歷史紀錄、備份與編輯工具。 | auto | w3-site | todo |
| AC-8.6 | 在 iOS Safari、Android Chrome 與桌面主流瀏覽器都能完成：開啟縮 | manual | w3-site、w5-verify | todo |
| AC-8.7 | 從縮圖牆點開照片，網址變為 /photo/<id>；上一張、下一張與瀏覽器返回鍵行為正確 | auto | w3-site | todo |
| AC-8.8 | 把單張照片連結貼到新分頁或另一台裝置開啟，直接顯示該照片與 EXIF 摘要，且只載入 i | auto | w3-site | todo |
| AC-8.9 | 在單張照片頁按重新整理，頁面正常顯示，不出現 GitHub Pages 的 404。 | auto | w3-site | todo |
| AC-8.10 | 不存在的 id 或隱藏照片的連結，顯示友善的找不到頁面，並提供回到首頁的連結。 | auto | w3-site | todo |
| AC-8.11 | 複製連結按鈕複製的是完整可用的網址（含網站的 base path）。 | auto | w3-site | todo |
| AC-8.12 | 把照片連結貼到常見通訊軟體，會顯示該照片的縮圖與標題預覽。 | manual | w5-verify | todo |
| AC-8.13 | 頁首、標籤列、相片區由上到下依序排列，相片區上方沒有其他標題或說明區塊。 | auto | w3-site | todo |
| AC-8.14 | 排序選單位於標籤列同一列的最右側；手機寬度下仍在同一列右側，不被標籤擠出畫面。 | auto | w3-site | todo |
| AC-8.15 | 選取一個標籤，相片區只顯示具有該標籤的照片，（全部年份載入完成後）結果數量與標籤旁顯示的 | auto | w3-site | todo |
| AC-8.16 | 點擊「全部」會清除所有標籤篩選。 | auto | w3-site | todo |
| AC-8.17 | 切換排序後，前 8 張照片依選定順序由左至右、由上到下排列，與資料中的順序一致。 | auto | w3-site | todo |
| AC-8.18 | 瀑布流中的照片保持原始寬高比，無裁切、無變形。 | auto | w3-site | todo |
| AC-8.19 | 手機（約 375px 寬）、平板與桌面寬度分別顯示 2、3、4 欄，且頁面無橫向捲軸。 | auto | w3-site | todo |
| AC-8.20 | 標籤與排序狀態寫入網址；開啟該網址或重新整理後，畫面狀態一致。 | auto | w3-site | todo |
| AC-8.21 | 沒有符合條件時顯示空狀態與清除篩選按鈕，點擊後恢復完整相片。 | auto | w3-site | todo |
| AC-8.22 | 標籤列與排序選單可用鍵盤操作，選取狀態有清楚的視覺區別，不只靠顏色。 | auto | w3-site | todo |
| AC-8.23 | 開啟任何頁面，瀏覽器網路面板只出現 thumb、medium、large 路徑，不會請求 | auto | w4-sync | todo |
| AC-8.24 | 開放下載的照片顯示按鈕與檔案大小；未開放的照片不顯示按鈕。 | auto | w4-sync | todo |
| AC-8.25 | 下載得到的檔案 MD5 與原檔一致、檔名為原始檔名，瀏覽器直接下載而非開啟預覽。 | real-aws | w4-sync、w5-verify | todo |
| AC-8.26 | 未開放下載的照片，其 downloads/ 路徑回應 403 或 404；origina | real-aws | w4-sync、w5-verify | todo |
| AC-8.27 | 在編輯工具把 30 張設為可下載並儲存，執行同步指令後，downloads/ 出現這 3 | real-aws | w4-sync、w5-verify | todo |
| AC-8.28 | 隱藏的照片不顯示下載按鈕，downloads/ 也沒有其副本。 | auto | w4-sync | todo |
| AC-8.29 | 設定含 GPS 的照片為可下載時，編輯工具顯示隱私提醒。 | auto | w3-admin-ui | todo |
| AC-8.30 | 地圖視圖只顯示有 GPS 的照片；點擊標記可開啟該張照片，沒有 GPS 的照片不出現在地 | auto | w4-deploy-giscus-map | todo |
| AC-8.31 | 選擇「最近新增」排序後，照片依 uploadedAt 由新到舊排列；沒有 uploade | auto | w3-site | todo |
| AC-8.32 | 「篩選」面板可依年份、相機、鏡頭篩選，並與標籤篩選組合；條件寫入網址，重新整理後還原。 | auto | w3-site | todo |
| AC-8.33 | 批次設為可下載時，若選取中有含 GPS 的照片，編輯工具顯示「其中 N 張含 GPS」的 | auto | w3-admin-ui | todo |
| AC-8.34 | 修改一張照片的拍攝時間導致年份改變後，原本的單張照片連結仍可開啟同一張照片。 | auto | w3-site | todo |
| AC-9.1 | 推送後網站自動更新，於 10 分鐘內完成。 | manual | w4-deploy-giscus-map、w5-verify | todo |
| AC-9.2 | 建置或資料驗證失敗時，不覆蓋線上版本。 | manual | w4-deploy-giscus-map、w5-verify | todo |
| AC-9.3 | CI 在 pull_request 與推送到 main 時執行，步驟包含型別檢查、lin | auto | w0-bootstrap | auto-pass |
| AC-10.1 | 上傳完成後，相簿中的照片筆數等於本機資料夾中支援格式的檔案數；不支援的檔案與失敗項目皆列 | real-aws | w5-verify | todo |
| AC-10.2 | 上傳可分批執行，中斷後重跑可接續完成，重複執行不產生重複資料。 | real-aws | w5-verify | todo |
| AC-10.3 | 上傳完成後，在離線編輯工具以「無標籤」篩選，可看到所有待整理的照片。 | real-aws | w5-verify | todo |
| AC-11.1 | 開啟一張照片，留言區載入 Giscus；以 GitHub 帳號登入後可留言並按讚。 | manual | w5-verify | todo |
| AC-11.2 | 同一張照片從縮圖牆點開與從直接連結開啟，顯示相同的討論；不同照片的討論互不混在一起。 | auto | w4-deploy-giscus-map | todo |
| AC-11.3 | 尚未有人互動的照片不會預先在 GitHub 建立討論；第一次留言或按讚後才出現對應的討論 | auto | w4-deploy-giscus-map | todo |
| AC-11.4 | 未登入的訪客可閱讀既有留言，嘗試留言或按讚時會被引導登入。 | auto | w4-deploy-giscus-map | todo |
| AC-11.5 | 隱藏照片與找不到頁面不載入 Giscus 指令碼。 | auto | w4-deploy-giscus-map | todo |
| AC-11.6 | 切換亮暗主題時留言區主題同步變更，介面語言為繁體中文。 | auto | w4-deploy-giscus-map | todo |
| AC-11.7 | 進入單張照片檢視之前不載入 Giscus 指令碼，縮圖牆的載入時間不受影響。 | auto | w4-deploy-giscus-map | todo |
| AC-11.8 | 在 GitHub 刪除留言或鎖定討論後，重新載入照片頁後，被刪除的留言不再顯示，被鎖定的 | manual | w5-verify | todo |
| AC-12.1 | admin 與 site 的按鈕、輸入框、標籤晶片等基礎元件來自同一個 ui 套件，樣式 | auto | w3-site | todo |
| AC-12.2 | 修改一個設計 token（例如主色），兩個應用同步改變。 | auto | w3-site | todo |
| AC-12.3 | 亮色與暗色主題皆可正常閱讀，文字對比度符合 WCAG AA。 | auto | w2-ui-locales | todo |
| AC-12.4 | 在手機（約 375px 寬）、平板與桌面寬度下，縮圖牆與編輯面板版面不破版，也不出現橫向 | auto | w3-admin-ui、w3-site | todo |
| AC-12.5 | 只用鍵盤即可完成：開啟照片、切換上一張與下一張、返回縮圖牆、為選取的照片加入標籤。 | auto | w3-admin-ui、w3-site | todo |
| AC-12.6 | site 正式建置的 CSS 體積 gzip 後不超過 50 KB。 | auto | w3-site | todo |
| AC-13.1 | 原始碼中的元件不含寫死的使用者可見字串；以 lint 規則（例如 eslint-plug | auto | w0-bootstrap | auto-pass |
| AC-13.2 | 首次造訪時，瀏覽器語言為英文則顯示英文，其餘顯示繁體中文；使用者切換後重新開啟網站，沿用 | auto | w2-ui-locales | todo |
| AC-13.3 | 切換語言後，所有介面文字立即更新，無須重新整理；<html lang>、網頁標題與 ar | auto | w2-ui-locales | todo |
| AC-13.4 | 去除複數後綴（_one、_other）後，兩種語言檔的 key 集合完全一致；zh-TW | auto | w0-bootstrap | auto-pass |
| AC-13.5 | 刻意移除某個英文翻譯時，畫面顯示繁體中文原文，不出現 key 名稱。 | auto | w2-ui-locales | todo |
| AC-13.6 | 日期與數字依語言顯示（例如繁體中文 2025/11/12，英文 Nov 12, 2025 | auto | w2-ui-locales | todo |
| AC-13.7 | 含數量的字串在英文下正確處理單複數（1 photo、2 photos、0 photos） | auto | w2-ui-locales | todo |
| AC-13.8 | 切換網站語言後，Giscus 留言區的介面語言維持繁體中文。 | auto | w4-deploy-giscus-map | todo |
| AC-13.9 | 英文版在手機寬度（約 375px）下，標籤列、排序選單與按鈕不破版、不被截斷。 | auto | w3-site | todo |
| AC-13.10 | 站主輸入的標題、描述、標籤，在兩種語言下都原樣顯示。 | auto | w3-site | todo |
| AC-13.11 | admin 的主要流程（篩選、批次加標籤、儲存、錯誤訊息）在兩種語言下都可完整操作。 | auto | w3-admin-ui | todo |
| AC-13.12 | 只修改 locales 內的 JSON 檔、不動任何元件程式碼，即可變更畫面上的文字。 | auto | w2-ui-locales | todo |
| AC-13.13 | 任何新增或修改 UI 的變更，若加入使用者可見字串，變更中必須同時包含 zh-TW.js | auto | w0-bootstrap | auto-pass |
| AC-14.1 | 新上傳的照片 license 為 defaultLicense（預設 by-nc-sa） | auto | w2-cli | todo |
| AC-14.2 | 首次全量上傳後，所有照片都有 license 欄位；缺欄位或值不在列舉範圍時，JSON  | auto | w1-shared | todo |
| AC-14.3 | 在編輯工具把單張照片改為 by 並儲存，該張顯示 CC BY 4.0，其他照片不變。 | auto | w2-admin-core | todo |
| AC-14.4 | 批次選取 30 張設為 cc0 並儲存，git diff 只包含這 30 筆，且可 Un | auto | w2-admin-core | todo |
| AC-14.5 | 單張照片頁顯示授權簡稱、完整名稱與作者；連結導向正確的創用 CC 條款頁，且語言隨網站語 | auto | w3-site | todo |
| AC-14.6 | 授權連結帶 rel="license"；JSON-LD 的 license 與 crea | auto | w3-site | todo |
| AC-14.7 | arr 的照片只顯示「保留所有權利」，沒有連結。 | auto | w3-site | todo |
| AC-14.8 | 授權的名稱字串在中文與英文下都正確顯示，簡稱不被翻譯。 | auto | w3-site | todo |
| AC-14.9 | 未設定 creatorName 時，授權區略過作者行，不顯示空白或 undefined； | auto | w3-site | todo |
| AC-14.10 | 依授權篩選照片時，只顯示符合所選授權的照片，結果數量正確。 | auto | w3-site | todo |
| AC-15.1 | 在編輯工具批次修改 30 張的標籤並儲存後執行同步，輸出「無需同步」，且沒有任何 S3  | auto | w4-sync | todo |
| AC-15.2 | 把 30 張設為可下載並儲存後執行同步，只複製這 30 張；執行紀錄的處理數量為 30， | auto | w4-sync | todo |
| AC-15.3 | 其中 5 張改回不開放後同步，只移除這 5 張的下載副本，刪除前需站主確認。 | auto | w4-sync | todo |
| AC-15.4 | 同步中途強制結束後重跑，可完成剩餘部分，結果與一次跑完相同，無重複或遺漏。 | auto | w4-sync | todo |
| AC-15.5 | --dry-run 列出的清單與實際執行結果一致，且不變更任何檔案。 | auto | w4-sync | todo |
| AC-15.6 | 快照不存在時退回完整比對，只列清單並補齊缺少的項目，不重新上傳已存在的檔案。 | auto | w4-sync | todo |
| AC-15.7 | 同步成功後 data/.sync-state.json 為本次同步後的狀態快照；失敗時維 | auto | w4-sync | todo |
| AC-15.8 | JSON 重新排序或儲存格式變更（內容不變）後執行同步，輸出「無需同步」。 | auto | w4-sync | todo |
| AC-15.9 | 改為可下載並同步，再改回不可下載並同步（中間沒有 commit）後，downloads/ | auto | w4-sync | todo |
| AC-15.10 | 把已隱藏且可下載的照片取消隱藏並同步後，下載副本被重建；隱藏照片時，其原檔與縮圖不被刪除 | auto | w4-sync | todo |
| AC-15.11 | 把 3 張照片刪除（ignored）並儲存後執行同步，列出將刪除的原檔、縮圖與下載副本， | auto | w4-sync | todo |
| AC-15.12 | 刪除途中中斷後重跑，可完成剩餘刪除，不重複刪除；刪除完成後歷史紀錄仍為 ignored， | auto | w4-sync | todo |
