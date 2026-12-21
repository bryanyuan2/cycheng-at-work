# 規格索引

本目錄由 Claude Doc 的 spec（2026-12-21 版本）匯出並依章節拆檔。每個 FR 一個檔，agent 只讀自己負責的檔案加上資料規格。

- [00 概觀](00-overview.md)：背景、目標、使用者、系統概觀、技術選型
- [資料規格](data-model.md)
- [非功能需求](nfr.md)
- [里程碑](milestones.md)、[Definition of Done](definition-of-done.md)
- [風險與假設](risks.md)、[未決事項](open-questions.md)

## 功能需求

- [FR-1 上傳指令（P0）](fr-01-upload.md)
- [FR-2 檔案格式處理（P0）](fr-02-formats.md)
- [FR-3 去重與歷史紀錄（P0）](fr-03-dedup-ledger.md)
- [FR-4 EXIF 擷取（P0）](fr-04-exif.md)
- [FR-5 資料模型與 JSON 輸出（P0）](fr-05-data-model.md)
- [FR-6 S3 與 CDN（P0）](fr-06-s3-cdn.md)
- [FR-7 離線編輯工具（P0）](fr-07-admin.md)
- [FR-8 公開相簿網站（P0）](fr-08-site.md)
- [FR-8.1 縮圖牆頁面版型（P0）](fr-08-1-gallery-layout.md)
- [FR-8.2 原圖下載（P1）](fr-08-2-original-download.md)
- [FR-9 建置與部署（P1）](fr-09-build-deploy.md)
- [FR-10 本機相片首次批次上傳（P0）](fr-10-initial-upload.md)
- [FR-11 按讚與評論（P1）](fr-11-giscus.md)
- [FR-12 UI 範本與設計系統（P1）](fr-12-ui.md)
- [FR-13 多語系（L10n）（P0：字串抽離；P1：英文翻譯）](fr-13-l10n.md)
- [FR-14 照片授權（創用 CC）（P0）](fr-14-license.md)
- [FR-15 依 git diff 的增量同步（P0）](fr-15-sync.md)
