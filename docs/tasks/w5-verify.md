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

以下清單由你親自執行，agent 只整理紀錄。每項都要附結果（指令輸出或截圖）。

**real-aws（需要真實 AWS）**

- AC-6.1：匿名請求 `originals/` 回應 403
- AC-6.2：縮圖匿名可存取，標頭有 immutable
- AC-6.3：AWS Budgets 警示建立並完成通知測試
- AC-6.5：`downloads/` 只含 downloadable 的照片，撤銷後 5 分鐘內失效
- AC-6.6：不經 CloudFront 直連 S3 回應 403
- AC-6.7：部署後的網站無 CORS 錯誤，下載直接觸發
- AC-8.25、8.26、8.27：下載檔 MD5、檔名、403 或 404、30 張同步與撤銷
- AC-10.1 到 AC-10.3：全量上傳

**manual（實機與真實 GitHub）**

- AC-7.2（捲動 50 fps）、AC-8.6（iOS Safari、Android Chrome）、AC-8.12（通訊軟體預覽）
- AC-9.1（10 分鐘內部署）、AC-9.2（建置失敗不覆蓋線上版本）
- AC-11.1、AC-11.8（真實 GitHub 登入與留言）
- 英文版面肉眼檢查、色彩肉眼比對

**整體**

- 50 張真實測試批的執行紀錄
- 從本機備份還原原檔到 S3 並比對 MD5 的演練紀錄
- Definition of Done C 全部項目
- `main` 的分支保護仍啟用：必要檢查 `ci`、合併前分支須為最新、禁止直接推送與強制推送（截圖）

- [ ] 沒有超出「可修改的目錄」的變更

## 不在範圍內

- 新功能開發
