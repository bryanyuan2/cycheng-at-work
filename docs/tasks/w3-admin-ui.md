# W3 admin 介面

> Wave：3　建議模型：中

## 目標

實作編輯工具的 React 介面，呼叫 W2 完成的本機 API。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/fr-07-admin.md`
- `docs/spec/fr-13-l10n.md`（admin 字串）
- `docs/spec/fr-12-ui.md`
- `docs/spec/fr-08-2-original-download.md`（下載開關與 GPS 提醒）
- `docs/spec/data-model.md`

## 可修改的目錄

- `packages/admin/ui/`
- `packages/admin/` 根層設定：vite 設定、入口頁，以及 `npm run admin` 啟動腳本（同時啟動 API 與介面並開啟瀏覽器）；不含 `server/`、`core/`
- `locales/`（只在 `admin.` 前綴下新增）

## 不可修改

- `packages/admin/server/`、`packages/admin/core/`、`packages/shared/`

## 要交付的內容

- 虛擬捲動縮圖牆、單擊、Ctrl 或 Cmd 加選、Shift 範圍、拖曳框選、選取目前篩選結果全部
- 單張與批次編輯面板（含標籤數量如 12/30）、標籤管理
- 儲存前差異預覽、未儲存提示、快捷鍵
- 含 GPS 的下載確認提醒

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-7.4（介面）、AC-7.10（快捷鍵）
- AC-12.4（編輯面板不破版）、AC-12.5（鍵盤加入標籤）
- manual：AC-7.2（捲動 50 fps，列入 w5-verify，這裡只做虛擬捲動的自動化檢查）
- AC-8.29、AC-8.33（含 GPS 提醒與批次確認）
- AC-13.11

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- API 與資料層變更
