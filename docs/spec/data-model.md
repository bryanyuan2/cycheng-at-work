# 資料規格

## 照片資料（photos-YYYY.json 內每筆）

| 欄位 | 型別 | 可編輯 | 說明 |
| --- | --- | --- | --- |
| id | string（32 位十六進位） | 否 | 原檔 MD5 |
| takenAt | string | 是（manual） | ISO 格式，可含時區偏移 |
| year | integer | 否 | 當地時間年份 |
| dateSource | exif、file、manual | 否 | 時間來源 |
| width、height | integer | 否 | 旋轉後尺寸 |
| exif | object（camera、lens） | 否 | 精簡 EXIF |
| geo | object（lat、lng） | 否 | EXIF 取得的座標，已降精度 |
| geoOverride | object（lat、lng） | 是 | 站主修正的地點，顯示時優先於 geo；未修正時省略 |
| original | object（name、ext、mime、bytes、key） | 否 | 原檔資訊；name 為原始檔名 |
| companion | object | 否 | RAW 加 JPEG 成對時的另一個檔案 |
| source | direct、heic-convert、raw-preview | 否 | 縮圖來源 |
| sizes | object | 否 | 各尺寸的寬高 |
| title、description | string | 是 | 標題與描述 |
| tags | string 陣列 | 是 | 標籤 |
| hidden | boolean | 是 | 是否不公開 |
| uploadedAt | string | 否 | 上傳時間（ISO），供「最近新增」排序使用（P1） |
| downloadable | boolean | 是 | 是否開放下載原圖，預設 false（P1） |
| license | by、by-sa、by-nc、by-nc-sa、by-nd、by-nc-nd、cc0、arr | 是 | 創用 CC 授權，上傳時寫入 defaultLicense（預設 by-nc-sa），可單張修正 |

## 歷史紀錄（ledger.jsonl 每行）

| 欄位 | 說明 |
| --- | --- |
| md5 | 原檔 MD5 |
| file | 檔名（不含絕對路徑） |
| bytes | 檔案大小 |
| key | S3 原檔路徑（為照片資料 original.key 的副本；以照片資料的 original.key 為準） |
| status | done、failed、ignored |
| at | ISO 時間 |
| v | 格式版本 |
| error | 失敗原因（選填） |

## S3 路徑

| 內容 | 路徑 | 存取 |
| --- | --- | --- |
| 原檔 | originals/YYYY/MM/MD5.副檔名 | 私有 |
| 小圖 | thumb/MD5.webp | 公開（經 CDN） |
| 中圖 | medium/MD5.webp | 公開（經 CDN） |
| 大圖 | large/MD5.webp | 公開（經 CDN） |
| 可下載的原圖副本 | downloads/YYYY/MM/MD5.副檔名 | 公開（經 CDN），僅含 downloadable 為 true 的照片 |

## 網站設定與別名

網站設定與標籤別名由站主維護，編輯工具與公開網站共用，格式由 shared 套件的 zod schema 驗證。

補充定義：

- data/index.json 為彙總檔：years（年份與數量）、photoYears（照片 id 對年份的對照）、tags、cameras、lenses（名稱與數量）、featuredTags、featuredLimit；隱藏的照片不計入任何數量。
- sizes：thumb、medium、large 的實際輸出像素（寬、高），原圖較小時為原圖尺寸。
- companion：RAW 與 JPEG 成對時的另一個檔案，內含檔名、副檔名、位元組數與 S3 路徑；與主檔共用同一個照片 id。
- title 未填時為空字串；顯示與替代文字（alt）改用拍攝日期，文字走 locales 的 gallery.untitled。
- data/aliases.json 的型別為 object：鍵為標準標籤，值為別名字串陣列。
- 地點修正寫入 geoOverride（lat、lng），顯示時 geoOverride 優先，EXIF 取得的 geo 保持不變。
- original.key 為 S3 原檔路徑的唯一權威來源，於首次上傳時寫入並固定不變；歷史紀錄的 key 只是副本。
- data/index.json 由 shared 的 `buildIndex()` 計算：upload 與編輯工具儲存時重算並寫入；網站建置前再驗證一次。隱藏照片不計入 photoYears 與任何數量；公開建置的輸出不含隱藏照片資料。
- data/.sync-state.json（隨 git 提交）：`{ v, photos: { <id>: { downloadable, hidden, ignored } } }`，記錄上次成功同步後每張照片的狀態；已刪除（ignored）的照片保留其 id，直到 S3 刪除完成。格式由 shared 的 zod schema 驗證。

| 檔案 | 欄位 | 型別 | 說明 |
| --- | --- | --- | --- |
| data/config.json | featuredTags | string 陣列 | 標籤列的常用標籤，依陣列順序顯示。站主稍後自行定義；空陣列時，依使用數量取前 featuredLimit 個 |
| data/config.json | featuredLimit | integer | 標籤列最多顯示的常用標籤數，預設 8 |
| data/aliases.json | 標準標籤 | string 陣列 | 對照表，鍵為標準標籤，值為別名清單。上傳與編輯儲存時，別名會被轉成標準標籤；初始清單由站主提供 |
| data/config.json | defaultLicense | 授權代碼 | 新上傳照片的預設授權，預設 by-nc-sa；變更只影響之後上傳的照片 |
| data/config.json | creatorName、creatorUrl | string | 姓名標示用的作者名稱與選填的連結 |

單張相片連結使用完整 32 碼 MD5 作為 id，不縮短。
