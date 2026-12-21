# W5 驗證與全量上傳

> Wave：5　建議模型：強（審查）加你親自執行

## 目標

用真實 AWS 做 50 張測試批、全量上傳與整體上線檢查。這一步由你執行，agent 只負責審查與整理紀錄。

## 需讀的檔案

- `CLAUDE.md`
- `docs/spec/fr-10-initial-upload.md`
- `docs/spec/definition-of-done.md`
- `docs/spec/milestones.md`

## 可修改的目錄

- `docs/`（驗證紀錄）

## 不可修改

- 程式碼

## 要交付的內容

- 50 張測試批的執行紀錄
- 5000 張全量上傳的摘要檢查
- 從本機備份還原原檔到 S3 並比對 MD5 的演練紀錄
- Definition of Done C 的逐項核對表

## 完成條件

以下 AC 全部有對應的自動化測試且通過：

- AC-10.1 到 AC-10.3
- AC-6.3（AWS Budgets 通知測試）
- Definition of Done C 全部項目

- [ ] `npm run lint` 與型別檢查通過
- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 新功能開發
