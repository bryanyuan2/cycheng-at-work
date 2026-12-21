# 交接：在 Claude Code 執行 SDD workflow

## 開始前

1. 在自己的電腦上開啟 repo，用 Claude Code 在 repo 根目錄工作（分支、worktree 與 commit 在本機做；合併到 `main` 一律經 GitHub PR，見「CI 關卡」）。需要已登入的 `gh`。
2. 設定遠端：`git remote add origin <url>`（公開 repo，GitHub Pages 與 Giscus 都需要）。
3. 先讀：`CLAUDE.md`、`docs/plan.md`、`docs/tasks/README.md`。
4. 確認未決事項（`docs/spec/open-questions.md`）中擋住當前 wave 的項目已有結論：
   - W2 的 `w2-ui-locales` 之前：元件庫（#11）。
   - W2 的 `w2-cli` 之前：HEIC 解碼方式（見 `docs/plan.md`）。
   - W5 之前：預設授權、`creatorName`、`creatorUrl`、S3 儲存類別。

## 工具

| 檔案 | 用途 |
|---|---|
| `.claude/agents/task-runner.md` | 執行單一任務檔的子 agent |
| `.claude/agents/wave-reviewer.md` | 每個 wave 結束時唯讀審查的子 agent |
| `docs/tasks/ac-status.md` | 全部 AC 的負責任務、驗證方式與狀態 |
| `scripts/check-ac-coverage.mjs` | 檢查每條 AC 都有任務負責；加 `--wave N` 時，另檢查到第 N 個 wave 為止的 auto AC 都有測試提到其編號 |
| `scripts/gen-ac-status.mjs` | 重新產生 AC 追蹤表（保留狀態欄） |
| `scripts/wave-worktree.sh <task>` | 為一個任務建立獨立 worktree 與分支 |
| `npm run verify -- [--wave N]`（`scripts/verify.mjs`） | 一次跑完 CI 的全部檢查（型別、lint、全部測試、語言檔、AC 歸屬），只輸出精簡表格，失敗時才印出錯誤 |
| `node scripts/wave-check.mjs <task> [--wave N]` | 審查前的機械檢查：範圍（對照「可修改的目錄」）、金鑰與絕對路徑、PR 的 CI 狀態，並在任務 worktree 跑 verify |
| `.claude/settings.json` 與 `.claude/hooks/lint-edited.mjs` | 每次 Edit 或 Write 後只 lint 被改的檔案，有錯才回報 |
| `node scripts/task-context.mjs <task>` | 一次輸出任務需要的全部內容：本任務的 AC（驗證方式、狀態、共同負責任務、原文）、任務檔與它列出的規格檔 |
| `packages/shared/API.md`（`node scripts/gen-shared-api.mjs` 產生） | shared 的全部匯出、簽名與主要資料形狀；其他任務讀這份，不讀 shared 原始碼。過期時測試會失敗 |
| `docs/testing.md` | 測試寫法：暫存目錄、合成資料、S3 與 CloudFront mock、中斷測試、元件測試 |
| `node scripts/set-ac-status.mjs --wave N` | 依測試把該 wave 到期的 auto AC 標為 auto-pass；`--set AC-x.y=<狀態>` 個別調整 |
| `node scripts/locale-key.mjs add <key> --zh … --en …` | 同時在兩個語言檔新增 key（原子寫入）；`merge` 子指令是 `locales/*.json` 的 git merge driver |
| `.claude/settings.json` 的 `permissions.deny` | 禁止讀 `package-lock.json`、`node_modules/`、`dist/`、`coverage/`、`.cache/`、`data/.backup/` |
| `/wave-run N`、`/wave-review N`、`/wave-close N`（`.claude/skills/`） | 把下面「每個 wave 的流程」包成三個指令 |

子 agent 的模型等級不寫死在定義檔裡：依 `docs/tasks/README.md` 的「建議模型」欄（強、中、低），啟動時由你對應實際模型。

## CI 關卡

合併到 `main` 一律經過 PR，CI 全綠才能合併，不在本機直接 `git merge` 進 `main`。

- CI（W0 建立，`.github/workflows/ci.yml`，job 名稱 `ci`）在每個 PR 與每次推送到 `main` 時執行：型別檢查、lint、**所有 workspace 的全部單元與元件測試**、語言檔 key 一致性、`node scripts/check-ac-coverage.mjs`。任一失敗，job 即失敗（AC-9.3）。
- W0 合併後，由你在 GitHub 的 repo 設定 `main` 的分支保護（Settings → Branches 或 Rules）：
  - 必要的狀態檢查：`ci`，並勾選「合併前分支必須是最新」（require branches to be up to date）。
  - 禁止直接推送到 `main`、禁止強制推送。
- 「合併前分支必須是最新」讓每個 PR 在合併前都以最新的 `main` 重跑一次全部測試，因此同一 wave 多個分支依序合併時，合併後的結果也一定被測過。
- W0 自己的 PR 在分支保護設定前合併，仍須等它的 CI 全綠才能合併。

## 節省 token 的做法

- **每個 wave 開一個新的 Claude Code session。** 前一個 wave 的對話不帶進來；需要的狀態都在 repo（任務檔、`ac-status.md`、`docs/reviews/`）。
- 機械檢查交給腳本（`verify`、`wave-check`、`set-ac-status`），審查 agent 只做判斷。
- runner 開工只跑一次 `task-context`，shared 看 `API.md`，測試寫法看 `docs/testing.md`，語言檔用 `locale-key` 新增，不自己翻檔案。
- 子 agent 的完整結果寫進檔案（任務檔末尾、`docs/reviews/wN.md`），回傳給主 session 的摘要不超過 300 字。
- 審查模型依 `docs/tasks/README.md` 的「審查模型」欄，簡單的 wave 用中級模型。

## 每個 wave 的流程

以下步驟對應三個指令：步驟 1 到 3 是 `/wave-run N`，步驟 4 到 5 是 `/wave-review N`，步驟 6 到 7 是 `/wave-close N`。

1. 對 wave 內每個任務執行 `scripts/wave-worktree.sh <task>`，在該 worktree 內啟動 `task-runner`，提示範本：

   > 執行 `docs/tasks/<task>.md`。只改該檔列出的目錄。完成後回報 AC 與測試的對照。

2. 同一 wave 最多 3 個任務並行（規則 1）。
3. 每個任務完成後，推送分支並開 PR：`git push -u origin task/<task>`，`gh pr create --base main --head task/<task>`。等 CI 全綠；CI 失敗時回到該 worktree 修正，不開新分支。
4. 全部 PR 的 CI 都綠燈後，在主 repo 啟動 `wave-reviewer`，提示範本：

   > 審查 wave N：分支 task/<a>、task/<b>。先對每個任務跑 `node scripts/wave-check.mjs <task> --wave N`，只做判斷性的審查。完整報告寫到 `docs/reviews/wN.md`，回傳不超過 300 字。

5. 你閱讀報告，處理「必須修正」（修正推到同一個 PR，CI 會重跑）。通過後在 GitHub 逐一合併 PR（使用 merge commit）。後一個 PR 落後 `main` 時，先把 `main` 併進該任務分支、`locales/*.json` 由 `locale-json` merge driver 自動合併新增的 key（只有兩邊改了同一個 key 才需要人處理），推送，等 CI 重跑全綠再合併。
6. 全部合併後，本機 `git switch main && git pull`，移除該 wave 的 worktree。
7. 依審查報告更新 `docs/tasks/ac-status.md` 的狀態欄，連同 `docs/reviews/wN.md` 以一個小 PR（分支 `docs/wN-status`）合併，再開新 session 跑下一個 wave。

## 建議的起跑順序

1. 先只跑 W0 與 W1，確認流程順暢、CI 關卡與分支保護已生效、`shared` 契約你審查過、凍結。
2. 再放開 W2 的三個並行任務。
3. W3、W4 依序進行；W4 的 `w4-sync` 建議你親自看測試。
4. W5 全部由你執行。

## 發現規格問題時

- 修改 `docs/spec/` 的對應檔，並重新執行兩個 AC 腳本。
- 規格的唯一來源是 repo 的 `docs/spec/`，Claude Doc 不再同步。
