# Mars Online Judge

Mars Online Judge 是採用模組化單體 API 與獨立 Judge Worker 的程式設計評測平台。開發規格與實作順序見 [AGENTS.md](AGENTS.md)。版本相容性、Foundation 驗收清單與前期進度見 [Foundation](docs/phase-1-foundation.md)，Phase 3 評測流程見 [Judge 開發文件](docs/phase-3-judge.md)。

## 開發需求

- Node.js 22.24.0 與 pnpm 10.34.10，版本分別記錄於 `.node-version` 和 `package.json`。
- Docker Engine 或 Docker Desktop 搭配 Compose v2，用來啟動資料服務。
- Playwright Chromium，用來執行瀏覽器測試。

## 啟動 Web 與 API

```sh
npm install --global pnpm@10.34.10
pnpm install --frozen-lockfile
pnpm dev
```

- Web 位於 <http://127.0.0.1:3000>。
- API 健康檢查位於 <http://127.0.0.1:3001/api/v1/health>，預期回應為 `{"status":"ok"}`。
- 開發用 Swagger UI 位於 <http://127.0.0.1:3001/api/v1/docs>，OpenAPI JSON 位於 <http://127.0.0.1:3001/api/v1/docs-json>。

API 可透過根目錄的 `.env` 設定 `API_PORT`。目前健康端點檢查 HTTP 程序，資料服務就緒狀態由 Compose 各容器的 healthcheck 提供。

題目管理 API 為 `/api/v1/admin/problems`，需帶管理員 Bearer access token。新增題目後以 ZIP 上傳隱藏測資，再呼叫 `POST /api/v1/admin/problems/:id/publish` 建立不可變版本。ZIP 需包含根目錄配對檔案（例如 `1.in` 和 `1.out`）；預設每個檔案最多 8 MiB，壓縮檔最多 50 MiB，解壓後最多 100 MiB，限制可在 `.env` 以 `TESTCASE_*` 變數調整。MinIO bucket 由 API 啟動時建立，預設為私有。

管理頁可切換 Markdown/LaTeX 預覽，並將 PNG、JPEG、GIF 或 WebP 圖片上傳至私有 Object Storage；單張圖片限制 5 MiB。圖片由 `/api/v1/assets/:id` 經 API 提供，物件儲存不開放匿名讀取。題目工作台接受正式提交，由 Judge0 執行題目的私有測資。評測完成後可在提交視窗及提交紀錄查看結果。

登入後題目列表會呼叫 `GET /api/v1/submissions/solved-problems?problemIds=<題目 ID 清單>` 查詢本人在當頁題目的 Accepted 紀錄，並在已解出題號前顯示綠色勾勾。此 API 需要 Bearer access token，單次最多查詢 100 個題目 ID。

管理員題目列表位於 `/admin/problems`，點選題目後進入獨立編輯頁。Title、題號、限制、語言與標籤使用欄位式表單；Description、Input、Output、Constraints 與 Notes 支援 Markdown 工具列和逐欄預覽。

草稿可先儲存。發布前需填寫 Description、Input、Output 並上傳有效的隱藏測資 ZIP。Constraints 為選填。

「新增題目」可選取 JSON 檔直接建立一題草稿。[下載範例](apps/web/public/problem-example.json)後可修改題號與題面。`samples` 是公開範例，隱藏測資在草稿建立後以 ZIP 上傳。

管理員可在 `/admin/contests` 建立、編輯、發布及取消公開競賽。題目以題號選取，儲存時鎖定當下已發布的版本；未公開的題目可先發布再隱藏，仍能加入競賽。發布時若開始時間已過，會以發布當下為開始時間並立即開賽。開賽前可修改全部設定，開賽後只能修改名稱、說明、規則與結束時間。超出評測上限的題目無法加入。

管理員可在 `/admin/submissions` 篩選全部提交並重新評測。Rejudge 保留原提交時間、程式碼及題目版本，舊評測摘要保存在 `evaluation_attempts`；目前不提供改用新題目版本的選項。`/admin/audit-logs` 可查看帳號、題目、測資、競賽及 Rejudge 操作紀錄。管理員可在 `/admin/users` 預覽並匯入 CSV 帳號，單次上限 100 筆。`/admin` 顯示待評測與評測中筆數、佇列積壓、資料服務及 Worker 心跳狀態。Worker 每 5 秒更新心跳，最後一次更新後 15 秒過期。

### 前端測試用展示資料

可啟動獨立 mock API 查看三筆展示題目、首頁、兩筆公開題目、三筆提交紀錄與四種語言設定，不會寫入 MongoDB。兩個終端機分別執行：

```sh
node tests/e2e/mock-api-server.cjs
```

```sh
NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:3101/api/v1 NEXT_DIST_DIR=.next-admin-preview pnpm --filter @marsoj/web exec next dev --hostname 127.0.0.1 --port 3200
```

開啟 <http://127.0.0.1:3200/login>，用 `admin` / `example-password` 進入展示後台。展示資料只存在 mock API 程序記憶體；重新啟動即恢復初始資料。待 Phase 3 真實評測流程完成驗收後，再移除展示用提交結果。正式 API 仍使用管理員帳號與後端權限檢查。

登入後可開啟 `/problems` 查看公開題目 A101、A102，或開啟 `/submissions` 查看三筆展示提交。管理後台 `/admin/submissions` 亦顯示這些展示提交。mock 登入工作階段在重新整理頁面後仍有效；登出會清除它。

瀏覽器登入頁為 <http://127.0.0.1:3000/login>，題目管理頁為 <http://127.0.0.1:3000/admin/problems>。本機預設從 `http://127.0.0.1:3001/api/v1` 呼叫 API；跨網域部署時，Web build 設定 `NEXT_PUBLIC_API_BASE_URL`，API 以逗號分隔的 `WEB_ORIGIN` 明確列出允許的網站來源。若使用 `3200` 預覽網站，也要將 `http://127.0.0.1:3200` 加入 `WEB_ORIGIN` 並重啟 API。Access token 僅保存在頁面執行期間，重新載入時使用 HttpOnly refresh cookie 更新。

## 啟動本機資料服務

```sh
cp -n .env.example .env
chmod 600 .env
```

在 `.env` 填好 `MONGO_INITDB_ROOT_PASSWORD`、`MONGO_APP_PASSWORD`、`REDIS_PASSWORD` 和 `MINIO_ROOT_PASSWORD`。可個別執行 `openssl rand -hex 24` 產生不同的本機密碼。

```sh
docker compose up --build -d --wait
docker compose ps
```

本機透過 `127.0.0.1` 存取 MongoDB（27017）、Redis（6379）和 S3 API（9000）。三者皆使用具名 volume。首次建置 MinIO 會下載固定版原始碼與相依套件。

`.env` 的 `COMPOSE_FILE` 決定使用哪些 Compose 檔，本機為 `compose.yaml:compose.dev.yaml`。使用 `docker compose down` 停止本機資料服務。MongoDB 初始化環境變數會在資料目錄首次建立時套用。既有資料庫的帳密應透過資料庫管理命令輪替。

Judge0 在獨立 Linux VM 驗證，主應用的開發 Compose 可單獨啟動。VM 驗收條件見 [Judge0](infrastructure/judge0/README.md)。

Judge0 VM 完成部署與網路設定後，在 `.env` 設定 `JUDGE0_API_URL`、可選的 `JUDGE0_API_KEY`，並為 Worker 設定可連線的 MongoDB、Redis、S3 私有儲存端點及憑證。啟動 Worker：

```sh
pnpm dev:judge-worker
```

管理員登入後開啟 `/admin/languages`，依該 Judge0 VM 回報的語言 ID 與版本設定語言，再啟用題目允許的語言。未設定 Judge0 語言 ID 的預設語言保持停用，API 不會猜測或提供預設 ID。詳細設定與目前驗收範圍見 [Judge 開發文件](docs/phase-3-judge.md)。

## 建立初始管理員

MongoDB 首次啟動時會以 `MONGO_APP_PASSWORD` 建立只具 `marsoj` 資料庫讀寫權限的 `mars-app` 帳號。

在根目錄 `.env` 設定 `MONGODB_URI`，例如 `mongodb://mars-app:<MONGO_APP_PASSWORD>@127.0.0.1:27017/marsoj`。帳密若含 URI 保留字元，請先進行百分比編碼。

```sh
pnpm seed:admin
```

依提示輸入帳號、顯示名稱和至少 16 個字元的管理員密碼。密碼由終端機隱藏輸入並以 Argon2id 雜湊儲存。已有管理員時，seed 會回報初始化已完成。若帳號已由一般使用者占用，選擇另一個帳號執行 seed。

## 以容器執行整個網站

本機也可以讓網站、API 和評測 Worker 在容器中執行，網址仍是 <http://127.0.0.1:3000>：

```sh
docker compose --profile app up -d --build
```

在 `.env` 加入 `COMPOSE_PROFILES=app` 後，`docker compose up -d` 會一併啟動它們。改用 `pnpm dev` 開發前，先停止這些容器，以免佔用連接埠或重複處理評測：

```sh
docker compose stop proxy web api judge-worker
```

部署到 Linux 主機的步驟見 [部署文件](docs/deployment.md)。

## 品質檢查

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
pnpm exec playwright install chromium
pnpm test:e2e
```

Jest 驗證 API 的 HTTP 路由、OpenAPI 路徑、連接埠設定、seed 輸入及輸出 checker。要一併執行 MongoDB 整合測試，在測試終端設定 `TEST_MONGODB_URI` 再執行 `pnpm test`。測試連線須指向獨立的測試 MongoDB，並提供能建立及刪除隨機命名測試資料庫的帳號。Playwright 使用 mock API，驗證首頁主題、行動版、題目與 Markdown 安全呈現、管理員發布題目，以及正式提交工作台流程；它不會啟動真實 Judge0。
