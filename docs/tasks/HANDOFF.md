# 交接：在 Claude Code 執行 SDD workflow

## 開始前

1. 在自己的電腦上開啟 repo，用 Claude Code 在 repo 根目錄工作（git 操作都在本機做）。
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
| `docs/tasks/ac-status.md` | 139 條 AC 的負責任務、驗證方式與狀態 |
| `scripts/check-ac-coverage.mjs` | 檢查每條 AC 都有任務負責；加 `--wave N` 時，另檢查到第 N 個 wave 為止的 auto AC 都有測試提到其編號 |
| `scripts/gen-ac-status.mjs` | 重新產生 AC 追蹤表（保留狀態欄） |
| `scripts/wave-worktree.sh <task>` | 為一個任務建立獨立 worktree 與分支 |

子 agent 的模型等級不寫死在定義檔裡：依 `docs/tasks/README.md` 的「建議模型」欄（強、中、低），啟動時由你對應實際模型。

## 每個 wave 的流程

1. 對 wave 內每個任務執行 `scripts/wave-worktree.sh <task>`，在該 worktree 內啟動 `task-runner`，提示範本：

   > 執行 `docs/tasks/<task>.md`。只改該檔列出的目錄。完成後回報 AC 與測試的對照。

2. 同一 wave 最多 3 個任務並行（規則 1）。
3. 全部綠燈後，在主 repo 啟動 `wave-reviewer`，提示範本：

   > 審查 wave N：分支 task/<a>、task/<b>。依 `docs/tasks/<…>.md` 逐項檢查。

4. 你閱讀報告，處理「必須修正」；通過後逐一 `git merge --no-ff task/<task>`，解決 `locales/*.json` 的文字衝突，然後移除 worktree。
5. 更新 `docs/tasks/ac-status.md` 的狀態欄，commit，再開下一個 wave。

## 建議的起跑順序

1. 先只跑 W0 與 W1，確認流程順暢、`shared` 契約你審查過、凍結。
2. 再放開 W2 的三個並行任務。
3. W3、W4 依序進行；W4 的 `w4-sync` 建議你親自看測試。
4. W5 全部由你執行。

## 發現規格問題時

- 修改 `docs/spec/` 的對應檔，並重新執行兩個 AC 腳本。
- 規格的唯一來源是 repo 的 `docs/spec/`，Claude Doc 不再同步。
