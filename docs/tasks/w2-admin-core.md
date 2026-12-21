# W2 admin 核心：本機 API 與資料層

> Wave：2　建議模型：強

## 目標

實作編輯工具的本機 API、資料載入與儲存、批次操作、Undo 與 Redo。不含介面。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/data-model.md`
- `docs/spec/fr-07-admin.md`
- `docs/spec/fr-14-license.md`（授權編輯）
- `docs/spec/fr-03-dedup-ledger.md`（刪除只標記 `ignored`，寫入歷史紀錄）
- `docs/spec/fr-08-2-original-download.md`（下載開關與 GPS 判斷）

## 可修改的目錄

- `packages/admin/server/`（API）、`packages/admin/core/`（資料層與 store）

## 不可修改

- `packages/shared/`
- `packages/admin/` 的介面目錄

## 要交付的內容

- Fastify API，僅綁 127.0.0.1，檢查 Host、Origin 與每次啟動產生的 token
- 載入 `data/`、儲存前差異預覽資料、原子寫入與 `data/.backup/`
- 單張與批次編輯：標籤、拍攝時間、隱藏、下載開關、授權、地點修正
- Undo、Redo 堆疊
- 刪除只標記 `ignored`
- 標籤管理：重新命名、合併、刪除、別名

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-7.1、AC-7.3、AC-7.4（資料層）、AC-7.5、AC-7.6、AC-7.7（只負責備份保留份數）、AC-7.8、AC-7.9、AC-7.10（差異預覽資料）、AC-7.11、AC-7.12
- AC-14.3（資料層；顯示在 w3-site）、AC-14.4

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 介面（W3）
- S3 操作（W4 sync）
