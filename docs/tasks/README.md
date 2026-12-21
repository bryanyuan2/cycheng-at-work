# 任務清單與執行規則

## 順序

| Wave | 任務 | 可平行 | 建議模型 | 審查模型 | 對應里程碑 |
|---|---|---|---|---|---|
| 0 | `w0-bootstrap` | 否 | 中 | 中 | M1 前置 |
| 1 | `w1-shared` | 否 | 強 | 強 | M1 |
| 2 | `w2-cli`、`w2-ui-locales`、`w2-admin-core` | 是，最多 3 個 | cli 與 admin-core 用強；ui-locales 用中或低 | 強 | M1、M2 |
| 3 | `w3-site`、`w3-admin-ui` | 是，最多 2 個 | 中 | 中 | M2、M3 |
| 4 | `w4-sync`、`w4-deploy-giscus-map` | 是，最多 2 個 | sync 用強；其餘用中 | 強 | M4 |
| 5 | `w5-verify` | 否 | 強加你親自驗證 | 你親自審查 | M5 |

「建議模型」（task-runner）與「審查模型」（wave-reviewer）是強、中、低三級的相對選擇，依當時可用的模型自行對應。審查前先跑 `scripts/wave-check.mjs`，審查 agent 只做判斷性的工作。

## 規則

1. 同一時間最多 3 個任務並行，每個任務使用獨立的 git worktree 與分支，目錄範圍互不重疊。
2. 任務只讀自己列出的 FR 檔、`docs/spec/data-model.md`、`CLAUDE.md` 與 `docs/plan.md`。
3. 完成條件是「列出的 auto AC 全部有對應測試且通過」，且任務分支的 PR 上 CI 全綠（CI 會跑所有 workspace 的全部單元與元件測試，不只本任務的測試）。manual 與 real-aws 的 AC 由 `w5-verify` 的人工核對表負責，任務中只寫能自動化的部分（設定檢查），不寫假測試。
4. 需要改 `shared` 的契約時，停下並回報，由人決定；不要在別的任務裡偷偷改。
5. 每個 wave 結束時做一次審查：對照 AC 清單確認、檢查有沒有超出範圍的變更，再合併。合併到 `main` 一律經 GitHub PR，CI 全綠且分支已包含最新 `main` 才能合併，不在本機直接合併進 `main`（流程見 `HANDOFF.md` 的「CI 關卡」）。
6. 真實 AWS 只在 `w5-verify` 使用；W1 到 W4 一律用 mock，其 AC 以 mock 與設定檢查通過為準。
7. 需要你親自驗證的事不交給 agent：iOS 與 Android 實機瀏覽、色彩肉眼比對、全量上傳實際執行、AWS Budgets 通知測試、真實 GitHub Actions 與 GitHub 登入的流程。完整清單見 `w5-verify.md`。
8. 每條 AC 在每一種驗證方式下只指定一個負責任務。拆成「資料層」與「介面」兩半的 AC（AC-7.4、7.10），兩個任務各自只負責自己標明的那一半。
9. 語言檔：每個任務只能在任務檔指定的 key 前綴下新增字串，zh-TW 與 en 要同時新增。同一 wave 的兩個任務不使用相同前綴。新增 key 用 `node scripts/locale-key.mjs add`；合併時 `locales/*.json` 由 `locale-json` merge driver 合併新增的 key，只有兩邊改了同一個 key 才由人處理。

## 驗證方式

| 標記 | 意義 | 誰負責 |
|---|---|---|
| auto | 自動化測試可驗證（含 mock S3 與設定檢查） | 任務 agent |
| manual | 需要實機、真實 GitHub 或人眼 | 站主，列在 `w5-verify.md` |
| real-aws | 需要真實 AWS（CloudFront、S3、Budgets） | 站主，列在 `w5-verify.md` |

## 任務檔格式

每個任務檔包含：目標、需讀的檔案、可修改的目錄、不可修改的目錄、要交付的內容、完成條件（AC 清單）、不在範圍內。
