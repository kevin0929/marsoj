# Phase 1 — Foundation

## 體系與依賴

Next.js 提供頁面和操作介面，NestJS 模組化單體負責 API 契約、授權與業務規則。MongoDB 儲存帳號、題目版本、提交與競賽紀錄。私有 S3 儲存貯體保存測試資料，MongoDB 記錄物件 metadata。Phase 3 的 Judge Worker 透過 BullMQ 和 Redis 取得工作，呼叫獨立的 Judge0 CE，回寫提交結果。這條評測路徑是 Phase 3 的依賴與驗收目標。

REST 使用 `/api/v1`，由 NestJS 產生 OpenAPI。Web 與 API 共用型別可從 `packages/shared-types` 取得。驗證與工具設定分別位於 `packages/validation`、`packages/eslint-config` 和 `packages/tsconfig`。業務模組依路線圖逐步加入。

## 版本相容性

| 範圍       | 版本與驗證                                                                                                                                                                                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 執行環境   | Node.js 22.24.0 LTS、pnpm 10.34.10、TypeScript 5.9.3。 [Node.js 22.24.0](https://nodejs.org/en/blog/release/v22.24.0)                                                                                                                                                                                                                      |
| Web        | Next.js 16.5.1、React/React DOM 19.3.1、HeroUI 3.2.9、Tailwind CSS 4.3.5。Next.js 16 要求 Node.js 20.9 與 TypeScript 5.1 以上，HeroUI 3 要求 React 19 與 Tailwind CSS 4。 [Next.js 16 升級指南](https://nextjs.org/docs/app/guides/upgrading/version-16) · [HeroUI 安裝需求](https://heroui.com/en/docs/react/getting-started/quick-start) |
| API        | NestJS 11.2.12、Swagger 11.4.8、Passport 11.0.5、JWT 11.0.1。Passport/JWT 12.x 在 Node.js 22 + Jest 30 CommonJS 測試載入時發生 ESM 相容問題，改用宣告支援 NestJS 11 的 11.x；Nest 11、Node.js 22 peer dependency 已核對。                                                                                                                  |
| MongoDB    | 開發映像固定 MongoDB 8.0.40。帳號模組已採用 NestJS Mongoose adapter 11.0.4 與 Mongoose 9.13.4，已核對 adapter 的 peer dependency 和 MongoDB 8.x 相容矩陣。 [Mongoose 相容性](https://mongoosejs.com/docs/compatibility.html) · [MongoDB 8.0 版本說明](https://www.mongodb.com/docs/manual/release-notes/8.0/)                              |
| Redis      | 開發映像固定 Redis 8.12.2，使用 AOF 與 `noeviction`。BullMQ 要求 Redis 6.2 以上，評測佇列的中斷恢復及並行行為留待 Phase 3 驗證。 [BullMQ Redis 相容性](https://docs.bullmq.io/guide/redis-tm-compatibility) · [Redis 8.12.2](https://github.com/redis/redis/releases/tag/8.12.2)                                                           |
| 物件儲存   | 本機保留 MinIO `RELEASE.2025-10-15T17-29-55Z`，使用 Go 1.26.12 從固定來源建置。社群版已封存，正式環境的物件儲存由維護者另行確認。 [MinIO 固定原始碼版本](https://github.com/minio/minio/releases/tag/RELEASE.2025-10-15T17-29-55Z) · [MinIO 社群版](https://github.com/minio/minio)                                                        |
| Judge0 CE  | 候選版 1.13.1。等待獨立 Linux VM，才能驗證實際 API、架構、系統需求、語言 ID 與資源限制。 [Judge0 CE 發行說明](https://github.com/judge0/judge0/releases/tag/v1.13.1)                                                                                                                                                                       |
| 工具與測試 | ESLint 10、typescript-eslint 8、Prettier 3、Jest 30、Playwright 1。精確版本在 workspace manifests 與 lockfile。                                                                                                                                                                                                                            |

以下版本已核對 npm 宣告的引擎或 peer dependency，列為各階段整合候選。實作時才納入 lockfile，並執行整合測試。

| 用途               | 候選版本與驗證重點                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 登入與表單         | NestJS Passport 11.0.5、Passport 0.7.0、Passport JWT 4.0.1、NestJS JWT 11.0.1、argon2 0.45.3。NestJS 套件宣告支援 NestJS 11。React Hook Form 7.93.0、resolvers 7.0.16 和 Zod 4.6.7 的宣告範圍相符。已驗證 Argon2id 原生模組可在本機執行，session 輪替及 cookie 行為待登入階段驗收。 [React Hook Form Resolvers](https://github.com/react-hook-form/resolvers)      |
| 題目與物件存取     | react-markdown 10.1.0、remark-math 6.0.0、remark-gfm 4.0.1、rehype-katex 7.0.1、rehype-sanitize 6.0.0。須實測清理管線保留公式與表格及阻擋危險內容。AWS SDK S3 3.1189.0 需求為 Node.js 20 以上，須測試本機 MinIO 的 S3 API 與私有物件授權。 [remark-math](https://github.com/remarkjs/remark-math) · [rehype-sanitize](https://github.com/rehypejs/rehype-sanitize) |
| 編輯器、查詢與圖表 | Monaco 0.58.0、React wrapper 4.7.0、TanStack Query 5.108.7、Recharts 3.11.3，React 相依範圍涵蓋 19。須驗證 Next.js 的用戶端載入、編輯器 worker 和圖表呈現。                                                                                                                                                                                                        |
| 評測與即時更新     | BullMQ 6.7.14、Socket.IO server/client 4.8.4、NestJS WebSocket adapter 11.2.12。BullMQ 的 Redis 需求與開發環境相符，Socket.IO 的 client/server 使用同一主版本。須測試佇列恢復及訂閱授權。 [Socket.IO 4 文件](https://socket.io/docs/v4/)                                                                                                                           |
| 部署與自動化       | Nginx 1.30.9 為當前穩定版候選。正式 HTTPS、WebSocket 代理、固定映像、GitHub Actions 完整部署驗收、備份還原和壓測依路線圖安排。 [Nginx 發行版本](https://nginx.org/en/download.html)                                                                                                                                                                                |

## Phase 1 實作與驗收順序

1. **Workspace 與應用骨架。** 建立 pnpm workspace、共用 TypeScript 與 ESLint 設定、Next.js App Router、HeroUI／Tailwind 主題與 NestJS API。初始化 API prefix、Swagger、liveness 及根目錄品質指令。驗收使用鎖檔安裝、lint、typecheck、Jest、Playwright 與 build。
2. **本機資料服務。** 建立 MongoDB、Redis、MinIO、持久化 volume、容器健康檢查、僅綁定 loopback 的開發連接埠及 `.env.example`。驗收包括服務啟動、驗證連線、秘密注入與 S3 匿名存取限制。Judge0 CE 由獨立 VM 驗收，檢查版本、語言清單、網路隔離與資源限制。
3. **帳號資料與安全 seed。** 建立 users 與 auth_sessions schema、帳號唯一索引、session TTL 索引及 repository。提供由維護者輸入密碼的 seed，使用 Argon2id 雜湊，以重跑、並行或既有帳號情境驗證 seed 行為。
4. **登入、登出與 session 輪替。** 建立 Auth API、Passport JWT 驗證、登入限流、通用登入失敗訊息及前端登入頁。規劃短效 access token、可撤銷的 refresh token、原子輪替、HttpOnly／Secure／SameSite cookie、CSRF 與逾時回登入頁。驗收正常流程、錯誤憑證、輪替衝突、已撤銷 token 及登出。
5. **RBAC 與帳號停用。** 管理 API 驗證角色與帳號狀態，停用帳號與密碼重設撤銷既有工作階段。以一般使用者存取 Admin API、停用後使用舊 access／refresh token、重新啟用後登入等情境完成驗收。
6. **乾淨環境驗收。** 依 README 在新 checkout 驗證安裝、資料服務、seed、登入、cookie、RBAC 及停用行為，補上環境需求、實際測試報告與待處理事項。

## 開發進度

- [x] 閱讀完整開發規格，確認 workspace 初始檔案。
- [x] 建立 Web、API、共用設定、Design Tokens 和根目錄品質指令。
- [x] 建立 MongoDB、Redis 與固定版 MinIO 的開發 Compose 設定。
- [ ] 獨立 Linux VM 上的 Judge0 CE 安裝、沙箱與語言驗收。
- [x] MongoDB 帳號及工作階段資料層、索引與安全 seed。
- [ ] 登入、登出、token 輪替、RBAC 與帳號停用（程式碼已建立，停用舊工作階段的整合驗收仍待資料服務環境）。
- [ ] Phase 1 的完整乾淨環境驗收。

## Phase 2 實作進度

本輪 UI 調整：首頁、登入、題目、提交、管理頁與彈跳視窗的字級、按鈕、卡片及間距統一縮小；題目管理改為可點選的列表與獨立編輯頁，文字欄位採 Markdown 工具列及逐欄預覽。本機 mock API 提供三筆題目、三筆提交與四種語言設定，首頁顯示公開題目；資料不進入正式資料庫。

展示環境的 `:3000` 前端原先連到未重啟的 `:3101` mock API，造成題目列表空白。已重啟該 mock API 並加入可重新整理的展示登入工作階段；實際檢查 `:3000/problems` 可見 A101、A102，登入後 `:3000/submissions` 顯示三筆資料，重新整理仍可見。

- [x] 建立題目與不可變版本的 MongoDB schema、唯一題號與列表索引。
- [x] 提供公開題目列表、題號/標題搜尋、標籤及難度篩選、分頁與公開詳情 API；一般端點只讀取 Published 題目。
- [x] 提供管理員題目建立、編輯、狀態變更、版本查詢與發布 API；修改已發布題目時先存入草稿欄位，發布後才切換公開內容。
- [x] 上傳 ZIP 前驗證根目錄檔名、配對、路徑、symlink、UTF-8、檔案數、壓縮/解壓大小與壓縮比。成功驗證後將測資寫入私有 S3 bucket，發布版本保存 object key manifest。
- [x] 建立題目列表和詳情頁，使用 react-markdown、GFM、remark-math、rehype-sanitize 與 KaTeX；原始 HTML 不啟用，範例輸入輸出以純文字呈現。
- [x] 建立登入頁與題目管理頁，管理員可建立/編輯草稿、上傳測資 ZIP、發布、隱藏及封存。
- [x] 管理頁支援題目 Markdown/LaTeX 即時預覽、範例輸入/輸出預覽與圖片上傳；圖片只接受 PNG/JPEG/GIF/WebP，核對檔案簽章並限制 5 MiB，物件留在私有 bucket，透過 API 讀取。
- [x] 程式工作台預設帶入第一組範例輸入，可直接執行；Run 使用獨立記錄，不計入提交統計。
- [x] MongoDB + MinIO 實際 smoke test：上傳測資 ZIP、發布不可變版本、隱藏題目、圖片往返讀取；測資與圖片物件的匿名 S3 請求皆回 403。

### Phase 2 本輪驗證

| 指令                     | 結果                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------- |
| `pnpm lint`              | 通過。                                                                                                    |
| `pnpm typecheck`         | 通過，API、Worker、Web 與 E2E 型別檢查完成。                                                              |
| `pnpm test`              | 26 項通過、5 項 MongoDB 整合測試因未設定 `TEST_MONGODB_URI` 略過；新增圖片格式簽章及 ZIP 驗證測試。       |
| `pnpm build`             | 通過，API、Worker 編譯及 Next.js production build 完成。                                                  |
| `pnpm test:e2e`          | Chromium 7 項通過，含全站 375px 寬度、展示資料、Markdown/LaTeX 安全呈現、管理頁編輯與 Run/Submit 工作台。 |
| MongoDB/MinIO live smoke | 通過；使用獨立臨時 Compose project 與資料 volume，測試後已移除容器、volume、網路與暫存憑證。              |
| Judge0 真實沙箱          | 未執行；需使用符合 Judge0 CE 1.13.1 部署條件的獨立 Linux VM。                                             |

本機執行環境目前是 Node.js 22.16.0，低於專案鎖定的 22.24.0；上述 lint、型別、單元測試、建置、瀏覽器測試與 MongoDB/MinIO smoke test 均在 22.16.0 執行成功，但仍需依 README 使用 Node.js 22.24.0 做乾淨環境驗收。Judge0 沙箱結果仍待獨立 Linux VM 驗證。

## 本次驗證

| 指令或檢查                                                             | 結果                                                                                                           |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `pnpm install --offline --frozen-lockfile`                             | 通過。在空白暫存工作目錄以本機快取安裝。                                                                       |
| `pnpm lint`、`pnpm typecheck`、`pnpm format:check`                     | 通過。                                                                                                         |
| `pnpm test`                                                            | Jest 21 項通過，涵蓋 HTTP、資料庫索引、Argon2id、seed 重跑、並行及帳號衝突。                                   |
| `pnpm build`                                                           | 通過。API 編譯與 Web 生產建置完成。                                                                            |
| `pnpm test:e2e`                                                        | Chromium 2 項通過，涵蓋首頁主題與行動版寬度。                                                                  |
| `pnpm audit --prod --audit-level high`                                 | npm 未回報已知漏洞。範圍為 npm 執行期依賴。                                                                    |
| `docker compose -f compose.yaml -f compose.dev.yaml up --build --wait` | MongoDB、Redis、MinIO 均通過容器健康檢查。MinIO 開發連接埠的健康檢查成功，匿名 S3 請求回傳 403，簽章請求成功。 |

## 帳號資料與 seed

- `users` 以 MongoDB ObjectId 為識別碼，帳號去除外側空白後，以區分大小寫的唯一索引保存。初始管理員標記另有部分唯一索引，確保並行 seed 只建立一個帳號。一般查詢預設排除密碼雜湊。
- `auth_sessions` 以使用者 ID 和 token hash 建立索引，並對 `expiresAt` 建立 TTL 索引。MongoDB 會背景清理到期文件，登入階段的授權仍須即時檢查過期與撤銷時間。 [MongoDB TTL 索引](https://www.mongodb.com/docs/manual/core/index-ttl/)
- seed 透過互動終端輸入並確認密碼，Argon2id 採 19 MiB 記憶體、2 次迭代及平行度 1。登入階段須在目標環境驗證其延遲與限流設定。 [OWASP 密碼儲存準則](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)

本次另以獨立 MongoDB 容器、具備資料庫限定 `readWrite` 權限的應用帳號，驗證互動式 seed 初次建立與重跑。終端機未顯示測試密碼。未設定 `TEST_MONGODB_URI` 時，5 項 MongoDB 整合測試會略過。

## Phase 3 實作進度

- [x] Monaco 工作台、C/C++/Python/Java 語言設定頁、依使用者/題目/語言隔離的本機草稿、自訂輸入 Run 和正式 Submit 操作。
- [x] 建立 BullMQ 工作佇列、Pending 工作補償掃描器、獨立 Worker、Judge0 非同步 API Adapter 與 Token/Exact checker。
- [x] Submission/Run 綁定不可變題目版本與建立當下的語言版本/Judge0 ID；使用者只能查詢自己的結果，正式評測不回傳隱藏輸入、標準答案或 stdout/stderr。
- [x] 建立提交歷史與詳情頁、題號／結果／語言篩選及分頁、歷史原始碼載入題目編輯器、REST 結果輪詢、經 token 驗證的 Socket.IO 提交更新、題目完成評測統計及 Recharts 圖表。
- [x] Monaco 加入字級調整及未儲存草稿離頁提醒。
- [x] 加入 checker 邊界單元測試與 Run/Submit mock API E2E。
- [ ] 尚未在獨立 Linux VM 驗證 Judge0 CE 1.13.1、語言 ID、容器隔離、cgroup、資源上限及 AC/WA/CE/TLE/RE/MLE/OLE 真實狀態對照。
- [ ] 尚未使用 MongoDB、Redis、MinIO、Judge0 實際服務驗證 Queue/Worker 重啟恢復、跨服務資料流及 Socket.IO 授權；5 項需 `TEST_MONGODB_URI` 的資料庫整合測試本輪略過。
- [ ] 管理員語言設定 UI/API 已建立，但仍需在 VM 取得實際 Judge0 語言清單後填入並驗證。

### Phase 3 驗證

| 指令                | 結果                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm lint`         | 通過。                                                                                    |
| `pnpm typecheck`    | 通過，含 API、Worker、Web 與 E2E TypeScript。                                             |
| `pnpm format:check` | 通過。                                                                                    |
| `pnpm test`         | 8 個 Jest suites 通過；34 項通過、5 項 MongoDB 整合測試因未設定 `TEST_MONGODB_URI` 略過。 |
| `pnpm test:e2e`     | Chromium 7 項通過，含提交紀錄篩選、歷史程式碼載入、題目管理與 Run/Submit mock 流程。      |
| `pnpm build`        | API、Worker、Next.js production build 通過。                                              |
| `pnpm audit --prod` | 無已知漏洞；Monaco 傳遞依賴 DOMPurify 固定 override 至 3.5.0。                            |

以上均在本機 Node.js 22.16.0 執行，而專案鎖定 Node.js 22.24.0。Browser E2E 使用 mock API，因此不能視為真實評測通過。Worker 啟動需要 `MONGODB_URI` 與 `JUDGE0_API_URL`；執行前須於根目錄 `.env` 設定 Worker 可連線的 MongoDB、Redis、私有 S3 與 Judge0 VM。完整操作及映射界線見 [Phase 3 Judge 文件](phase-3-judge.md)。

## Phase 4 實作進度

- [x] 建立 ICPC 計分函式：依伺服器提交時間與穩定 ID 排序、首次 AC 計分、可設定錯誤罰時、未解題不計總罰時、並列排名；限制競賽 ID、參賽者、題目版本與 `startAt <= submittedAt < endAt`。
- [x] 建立競賽、獨立參賽者、可重建排行榜資料模型；Submission 加入可選的 `contestId`，並驗證競賽時間與題目版本列表。
- [x] 建立管理員 `GET/POST /api/v1/admin/contests` 與 `GET /api/v1/admin/contests/:id`；建立時驗證題目版本存在且同題不重複，按輸入順序鎖定版本並建立 Draft。公開 `GET /api/v1/contests` 與 `GET /api/v1/contests/:id` 只回傳公開、非草稿競賽的安全欄位。
- [x] 管理員 `POST /api/v1/admin/contests/:id/publish` 以原子條件將含題目且尚未開始的 Draft 發布為 Upcoming；公開讀取 API 依伺服器時間顯示 Upcoming、Running 或 Ended，不會提前 Finalized。
- [x] 公開 `GET /api/v1/contests/:id/standings` 以競賽參賽者及提交紀錄重算 ICPC 排名，開賽前拒絕查詢。
- [x] `POST /api/v1/submissions` 可帶 `contestCode` 建立競賽提交；後端驗證 `startAt <= submittedAt < endAt`、參賽資格、題目清單與競賽語言，並使用競賽鎖定版本的語言設定與測資。
- [x] 競賽列表、詳情與排行榜頁已建立；參賽者 Socket.IO 訂閱經後端驗證，評測完成後發送排行榜更新訊號，前端重取 REST 排名。
- [x] mock API 加入展示競賽與兩筆排行榜資料；Chromium 競賽列表至排行榜流程測試通過。
- [x] 新增參賽者專用競賽題目 API；開賽前與非參賽者不可讀取，回傳鎖定版本的公開題面欄位，不含隱藏測資。前端加入題目頁與正式提交視窗。
- [x] 後台 `/admin/contests` 可建立、編輯、發布及取消公開競賽。題目改以 `problemCodes` 選取，由後端鎖定目前版本；開賽後題目、開始時間、語言與罰時不可修改。
- [x] 競賽頁顯示規則、參賽狀態與本人的競賽提交；`GET /api/v1/submissions` 支援 `contestCode` 篩選。
- [x] 2027-01-01 以暫時的 MongoDB、Redis 與真實 Judge0 驗證公開賽流程：建立、編輯、發布、加入、開賽前後與結束後的提交限制、罰時、排行榜及練習提交隔離。
- [ ] 競賽題目的自訂執行、私人競賽權限、持久化狀態轉換仍待完成。
- [x] `pnpm test -- icpc-scoring`：4 項通過，涵蓋亂序提交、同分、時間邊界與練習資料隔離；`pnpm test -- contest-schema`：2 項通過。
- [x] `pnpm test -- contests-service`：5 項通過，檢查公開查詢限制、題目版本順序、發布與報名條件及時間狀態邊界。

## Phase 5 實作進度

- [x] 註冊管理員帳號控制器，提供受角色驗證的帳號列表、手動新增、停用及重設密碼 API。
- [x] 後台首頁顯示帳號、題目、競賽數量及 API 健康狀態；mock API 提供展示資料。
- [x] 建立帳號管理頁，可列出、新增及啟用／停用帳號。
- [x] CSV 帳號預覽與匯入 API、管理頁已建立；驗證欄位、引號、最多 100 筆、1 MiB 大小、檔內與資料庫重複帳號，預覽不顯示密碼。帳號列表支援分頁。
- [x] 建立帳號操作稽核紀錄與管理員查詢頁；記錄 actor、動作、目標與時間，不記錄密碼。
- [x] 管理員可篩選全部提交並執行 Rejudge；舊評測結果存入 `evaluation_attempts`，原提交時間及題目版本保留。新任務使用新的 attempt ID，既有 Pending 掃描可於入列失敗時補送。重新評測操作寫入稽核紀錄。
- [x] `pnpm test -- rejudge.test.cjs`：2 項通過，確認舊結果保存、提交時間不變及未完成提交不可重評；Chromium 後台重評流程通過。
- [x] 題目建立／編輯／發布／狀態切換、測資上傳及競賽建立／發布寫入管理員稽核紀錄；測試確認紀錄不含測資內容。
- [x] 後台首頁加入管理員專用系統概況 API，顯示待評測、評測中、Redis 佇列、MongoDB 連線及 Worker 心跳狀態；Redis 故障時不回傳含憑證的錯誤文字，查詢逾時為 1.5 秒。
- [ ] MongoDB 非交易模式下，匯入前會完整驗證，但匯入期間的併發衝突仍可能造成部分成功；錯誤訊息要求管理員檢查列表。Rejudge 的舊結果保存、重置與稽核亦非單一交易；若稽核寫入失敗，需人工確認操作紀錄。後台尚無歷史延遲圖。

## Phase 6 實作進度

- [x] 建立 GitHub Actions CI，執行 format、lint、typecheck、Jest、Playwright 與 build。
- [x] 本機最新驗證：`pnpm lint`、`pnpm typecheck`、`pnpm format:check`、`pnpm build` 通過；`pnpm test` 13 個 suites，47 項通過、5 項 MongoDB 整合測試略過；`pnpm test:e2e` Chromium 10 項通過。新增管理員端點角色驗證 HTTP 測試與跨使用者提交讀取測試。CI 尚未在 GitHub 執行。
- [ ] 正式 HTTPS 部署、資安與壓力測試、監控、備份及還原演練尚未完成；Judge0 真實隔離 VM 驗證仍待執行。

## UI 參考圖調整

- [x] 共用頁面框架加入深藍側欄、目前頁面狀態、breadcrumb 與帳號操作；行動版導覽移至底部。
- [x] 首頁、登入頁與題目列表改用白底、淺灰表頭/分隔、深藍導覽及綠色主要操作，依參考圖整理內容留白與表格層次。
- [x] 保留既有頁面路徑、題目及提交功能；本輪沒有加入截圖中未實作的公告或作業模組。
- [x] `pnpm lint`、`pnpm typecheck`、`pnpm format:check` 與 Chromium 6 項 E2E 通過。
- [x] 提交列表與詳情頁採用灰色表頭、簡潔資料列及具文字標示的狀態標籤；題目詳情與管理頁主要操作套用共用色彩及留白。
- [x] 題目敘述頁改為全寬題目標題、難度/資源限制、分段敘述及輸入/輸出範例，頁首操作可直達統計與程式工作台。
- [x] 題目頁的提交工作台與評測統計改為頁首按鈕開啟的彈跳視窗；可用關閉鈕、Esc 或視窗外點擊關閉，工作台重新開啟時保留編輯狀態。
- [ ] 題目統計圖表、編輯器區塊及管理表單細節仍可依後續參考圖再調整。
- [x] Playwright 使用獨立 `.next-e2e` 輸出目錄，可在開發預覽伺服器運行時執行 E2E。
