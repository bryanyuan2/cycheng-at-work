# 測試寫法

給 task-runner 的固定寫法，照著寫就好，不必自己摸索。工具選擇以 `docs/plan.md` 第 3 節為準。

## 命名與位置

- 測試放在 `packages/<pkg>/test/`，檔名 `*.test.ts(x)`；Playwright 放 `e2e/*.spec.ts`。
- 每條 auto AC 至少一個測試，名稱以 AC 編號開頭（CLAUDE.md 規則 11）：

  ```ts
  it("AC-3.1: skips a file whose MD5 is already done, whatever its name", async () => { … });
  ```

- 一個 `it` 只驗一條 AC 的行為；不要寫「檔案存在」之類只驗存在的測試。
- 完成前跑 `npm run verify -- --wave N`，不要只跑自己的測試檔。

## 使用 shared

- 只從 `@gallery/shared`（瀏覽器安全）與 `@gallery/shared/node`（檔案 I/O、ledger、MD5）匯入。可用的函式與資料形狀看 `packages/shared/API.md`，不要讀 shared 的原始碼。
- 寫 JSON 一律用 `writeJsonFile(path, value, doc)`，讀用 `readJsonFile(path, doc)`；`doc` 是 `photosDocumentFor(year)`、`configDocument`、`aliasesDocument`、`indexDocument`、`syncStateDocument` 之一。
- 驗證錯誤是 `SchemaValidationError`，用 `expect(…).rejects.toThrow(SchemaValidationError)`。

## 暫存目錄

每個測試一個暫存目錄，測完刪掉；不要寫進 repo 的 `data/`。

```ts
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach } from "vitest";

let dir: string;
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "cli-upload-")); });
afterEach(() => rmSync(dir, { recursive: true, force: true }));
```

## 測試資料

- 不使用真實照片，也不在程式或測試中寫入本機絕對路徑（例如家目錄下的照片資料夾）。
- 照片紀錄：在自己套件的 `test/fixtures.ts` 寫一個 `makePhoto(overrides)`，回傳完整、能通過 `photoSchema` 的 `Photo`，再用 overrides 改需要的欄位。寫法參考 `packages/shared/test/fixtures.ts`（不要跨套件匯入它）。
- 大量資料：用固定種子的亂數（同檔的 `prng(seed)` 寫法），結果每次一樣。
- 測試圖片：放 `tests/fixtures/`，每張盡量小（數 KB 到數十 KB），涵蓋 `docs/plan.md` 第 3 節列的格式。能在測試中用 sharp 即時產生的（純色 JPEG、PNG、WebP、帶指定方向的圖），就不要放檔案。
- 時間：要測「現在」的函式，讓它接受 `now` 參數，或用 `vi.useFakeTimers()` 與 `vi.setSystemTime(…)`。

## S3 與 CloudFront mock

用 `aws-sdk-client-mock`。不得出現真實的 bucket 名稱、金鑰或 endpoint。

```ts
import { mockClient } from "aws-sdk-client-mock";
import { S3Client, PutObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";

const s3 = mockClient(S3Client);
beforeEach(() => s3.reset());

it("AC-1.2: a second run uploads nothing", async () => {
  s3.on(PutObjectCommand).resolves({});
  await upload({ dir, s3: new S3Client({ region: "us-east-1" }) });
  s3.resetHistory();
  await upload({ dir, s3: new S3Client({ region: "us-east-1" }) });
  expect(s3.commandCalls(PutObjectCommand)).toHaveLength(0);
});
```

- 要驗「S3 不出現重複物件」或「沿用既有路徑」時，用一個記憶體中的假 bucket：`Map<key, bytes>`，讓 `PutObjectCommand`、`HeadObjectCommand`、`ListObjectsV2Command` 讀寫這個 Map（`s3.on(Cmd).callsFake(input => …)`），最後斷言 Map 的內容。
- S3 client 由呼叫端傳入（依賴注入），不要在模組頂層 `new S3Client()`，測試才能換掉。
- CloudFront 同理：`mockClient(CloudFrontClient)`，斷言 `CreateInvalidationCommand` 的呼叫與路徑。

## 中斷與失敗

- 「第 N 次呼叫失敗」：`s3.on(PutObjectCommand).resolvesOnce({}).rejectsOnce(new Error("boom")).resolves({})`。
- 「上傳完成、尚未寫入紀錄時中斷」：把流程拆成可注入的步驟，在寫紀錄的步驟丟出錯誤，再重跑一次，斷言最終狀態與一次跑完相同。
- 真的要測行程被強制結束（例如原子寫入）：用子行程加 `SIGKILL`，寫法見 `packages/shared/test/json-io.test.ts` 的 AC-7.7 與 `test/helpers/write-loop.ts`。

## 元件與頁面

- Vitest 加 Testing Library；DOM 環境由 `w2-ui-locales` 設定，其他套件沿用。
- 用 role 與 label 查元素（`getByRole("button", { name: … })`），不要用 CSS class。
- 文字來自語言檔：同一個測試分別以 `zh-TW` 與 `en` 渲染，確認都有字、沒有露出 key（CLAUDE.md 規則 10）。不要在測試裡寫死 UI 文字以外的翻譯內容。

## 不寫測試的 AC

`manual` 與 `real-aws` 的 AC 不寫假測試，只把能自動化的設定檢查寫成測試（例如 `.gitignore` 內容、bucket policy 範本中有 Deny 規則），其餘留給 `w5-verify`。
