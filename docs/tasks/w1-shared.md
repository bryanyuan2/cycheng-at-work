# W1 shared 套件

> Wave：1　建議模型：強

## 目標

建立所有後續任務依賴的資料契約與基礎工具。完成後契約即凍結，之後要改須由人決定。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-05-data-model.md`
- `docs/spec/fr-03-dedup-ledger.md`（歷史紀錄結構）
- `docs/spec/fr-14-license.md`（license 欄位與 config）
- `docs/spec/fr-04-exif.md`（年份推導與時區規則）
- `docs/spec/fr-15-sync.md`（快照比對規則；快照結構以 `data-model.md` 為準）

## 可修改的目錄

- `packages/shared/`

## 不可修改

- 其他所有套件

## 要交付的內容

- zod schema：照片資料、歷史紀錄（含版本欄位）、`config.json`、`aliases.json`、`index.json`（含 `photoYears`）、`.sync-state.json`
- 原子寫入與備份到 `data/.backup/` 的 JSON 讀寫工具
- 固定鍵順序與陣列順序的序列化
- 標籤正規化與別名轉換
- MD5 工具與年份推導（當地時間年份）
- `buildIndex()`：由照片資料計算 `index.json`（隱藏照片不計入，含 `photoYears`），供 cli、admin、site 建置共用
- 每個 schema 的型別匯出，供其他套件使用

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-5.1（gzip 後不超過 1 MB，用 5000 筆合成資料驗證）
- AC-5.2（未修改的照片重新儲存後 diff 為空）
- AC-5.3（不符 schema 的資料被拒絕）
- AC-5.4（混合有無時區偏移的排序）
- AC-14.2（缺 license 或值不在列舉內時被拒絕）
- AC-4.4（year 取當地時間年份）
- AC-7.7 的原子寫入部分（強制結束不產生損毀 JSON；備份保留份數由 w2-admin-core 負責）

- [x] `npm run lint` 與型別檢查通過
- [x] 沒有超出「可修改的目錄」的變更（另有根目錄 `package-lock.json` 因新增 zod 依賴而更新）

## 不在範圍內

- 任何 S3、EXIF、UI 相關程式

## 測試結果

- `npm run typecheck`、`npm run lint`、`npm run check:locales`、`node scripts/check-ac-coverage.mjs --wave 1` 通過（wave 1 無缺測試的 auto AC）
- `npm test`：8 個測試檔、94 個測試全數通過；shared 為 6 個測試檔、73 個測試
  - AC-5.1：5000 筆合成資料，index.json 加 22 個 photos-*.json gzip 後約 0.51 MB（538,664 bytes）；悲觀資料（每張 12 字中文標題、40% 有 60 字中文描述、每張 5 個標籤取自 300 個）約 1.06 MB（1,110,384 bytes），只記錄不判定，由站主決定
  - AC-5.2、AC-5.4：`test/canonical.test.ts`
  - AC-5.3、AC-14.2、AC-4.4：`test/schemas.test.ts`（AC-5.3 每個案例檢查錯誤路徑與 code）
  - AC-7.7（原子寫入部分）：`test/json-io.test.ts`，子行程寫入中以 SIGKILL 強制結束 20 次，檔案每次皆為完整且通過 schema 的 JSON
  - 入口：`test/entry-points.test.ts` 檢查 `@gallery/shared` 的匯入圖不含 node 內建模組，並固定兩個入口的匯出清單
