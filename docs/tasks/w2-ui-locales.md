# W2 ui 套件與語言檔

> Wave：2　建議模型：中或低

## 目標

建立共用的 Tailwind 設計 token 與 React 元件，並讓語言檔機制可用。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/fr-12-ui.md`
- `docs/spec/fr-13-l10n.md`
- `docs/spec/fr-08-1-gallery-layout.md`（標籤晶片與排序選單的外觀）
- `locales/zh-TW.json`、`locales/en.json`

## 可修改的目錄

- `packages/ui/`
- `locales/`（只改機制與 `common.`、`ui.` 前綴；既有 key 不刪）

## 不可修改

- `packages/site/`、`packages/admin/`

## 要交付的內容

- 設計 token（色彩、字體、間距、圓角）與亮暗主題
- 元件：按鈕、輸入框、標籤晶片、下拉選單、對話框、核取方塊、提示訊息、縮圖卡片、側邊面板、照片頁外框
- i18next 設定、語言偵測（`?lang=`）、缺翻譯時退回繁體中文
- 展示頁（先確認版型再套用）
- 語言偵測與切換的機制（hook 與設定）；切換元件放進頁首由 w3-site 負責

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-12.3（在展示頁驗證亮暗主題與對比度）
- AC-13.2、13.3、13.5、13.6、13.7
- AC-13.12（只改語言檔即可變更文字）

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- AC-12.1、12.2、12.4、12.5、12.6 需要 site 與 admin 頁面才能驗證，由 W3 負責
- site 與 admin 的功能頁面
- 元件庫選型：未決 #11，需在任務開始前由人決定
