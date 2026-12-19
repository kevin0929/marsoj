# Phase 3 — Judge

## 執行路徑

1. 已登入使用者透過 `POST /api/v1/submissions` 建立正式評測。API 驗證已發布題目、允許語言及原始碼大小，並將使用者、題目版本、Judge0 語言 ID、語言版本和 attempt ID 固定在工作資料。
2. API 先寫入 Pending 資料，再以穩定 job ID 加入 Redis/BullMQ。背景掃描器會重新排入仍 Pending 的工作，以補償資料庫與 Queue 寫入之間的程序中斷。
3. 獨立 Worker 以固定題目版本載入測資，逐組呼叫 Judge0；Mars 使用 Token Match 或 Exact Match checker 比對輸出，遇第一組非 AC 即停止。
4. Worker 依 attempt ID 與目前狀態條件更新資料，保存摘要及測資狀態，不保存隱藏 stdin、expected output 或正式評測 stdout/stderr。完成結果以 REST 查詢；Socket.IO 僅發送資源 ID 和狀態，前端仍以 REST snapshot 為準。

工作台提供正式提交。已移除自訂輸入控制項及 `POST /api/v1/runs`，舊的自訂執行資料仍可由本人透過原有查詢 API 讀取。正式評測只提供測資編號、結果、時間和記憶體摘要。

提交紀錄頁使用 `GET /api/v1/submissions`，支援 `page`、`pageSize`、`problemCode`、`status`、`language` 查詢；後端以登入者 ID 限制結果並驗證篩選值。詳細頁可將本人提交的原始碼載入對應題目與語言的本機草稿，並開啟程式碼視窗。Monaco 工作台提供 12–20 px 字級調整；草稿有 500 ms 自動儲存，未儲存時離頁會提醒。

## 本機設定

主應用資料服務依根目錄 README 啟動。Judge0 CE 必須在隔離的 Linux VM 部署，設定其 API 可由 Worker 私有網路連線；不要把 Judge0 公開於一般使用者網路。將以下變數填入根目錄 `.env`：

| 變數                                                                        | 用途                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------ |
| `MONGODB_URI`                                                               | Worker 對 Mars 資料庫的連線                            |
| `REDIS_HOST`、`REDIS_PORT`、`REDIS_PASSWORD`                                | Worker 與 API 共用的 BullMQ Redis                      |
| `S3_ENDPOINT`、`S3_BUCKET`、`S3_ACCESS_KEY`、`S3_SECRET_KEY`                | Worker 讀取私有測資；Endpoint 必須可由 Worker 網路存取 |
| `JUDGE0_API_URL`、`JUDGE0_API_KEY`                                          | Judge0 CE API 根網址與選用的 API key                   |
| `JUDGE_WORKER_CONCURRENCY`                                                  | Worker 並行數，範圍 1–32，預設 2                       |
| `JUDGE0_POLL_INTERVAL_MS`、`JUDGE0_POLL_TIMEOUT_MS`                         | 非同步結果輪詢頻率及逾時                               |
| `JUDGE0_MAX_CPU_TIME_SECONDS`、`JUDGE0_MAX_WALL_TIME_SECONDS`               | Worker 可要求的 CPU 與 wall time 上限                  |
| `JUDGE0_MAX_MEMORY_KIB`、`JUDGE0_MAX_PROCESSES`、`JUDGE0_MAX_FILE_SIZE_KIB` | Worker 可要求的記憶體、程序數及輸出檔上限              |

在 Judge0 VM 上確認 API、可用語言 ID、沙箱限制、網路隔離及 cgroup 需求後，管理員到 `/admin/languages` 設定每種語言的實際 Judge0 ID 和版本。預設語言停用且沒有 ID；系統不假定跨版本固定的語言 ID。題目允許語言另由題目管理者設定。

```sh
pnpm dev:judge-worker
```

Worker 直接執行 `node --env-file-if-exists=../../.env` 載入專案設定。若 Worker 位於與 API 不同的主機，需提供等效的秘密注入方式，且 MongoDB、Redis 和 S3 endpoint 都必須指向 Worker 可連線的內部位址。不要將 `.env` 或 Judge0/API 憑證提交到版本庫。

## Judge0 與結果映射

Adapter 使用 Judge0 非同步提交與 token 輪詢；原始碼和 stdin 以 Base64 傳送，不傳 Judge0 `expected_output`，由 Mars checker 比對測資。CPU、wall time、memory、stack、process 數、檔案大小及 `enable_network=false` 均明確送出。Mars 先檢查題目限制未超出 Worker 設定的服務上限。

Judge0 status 3 映射 AC、5 映射 TLE、6 映射 CE；status 8 僅在診斷為 `SIGXFSZ` 時映射 OLE。明確的 Memory Limit Exceeded 診斷映射 MLE。無法可靠辨識的狀態映射 IE，保留內部診斷供排查，不將原始診斷回傳一般使用者。Judge0 CE 特定版本的狀態描述與隔離行為仍待目標 VM 實測。

暫時性網路錯誤、HTTP 429/5xx 和輪詢逾時交由 BullMQ 最多三次退避重試；永久 API 設定錯誤不重試。耗盡重試後工作標為 IE。Worker 重啟恢復由 BullMQ stalled job 機制處理；API 定期掃描 Pending 工作。自動修復需以重啟整合測試驗證。

## 已知驗收界線

- 2026-12-19 在本機 Lima VM 的 Judge0 CE 1.13.1 完成真實瀏覽器驗收。`SUM-01` 使用 Judge0 回報的 Python 3.8.1（ID 71），兩組私有測資皆為 Accepted。以其他輸出提交時也確認回傳 Wrong Answer 且停止後續測資。
- Checker 單元測試及 API/Worker 型別檢查涵蓋本機程式碼；Judge0 真實編譯與 AC、WA、CE、TLE、RE、MLE、OLE 判定必須在獨立 VM 進行。
- API/Worker 需要正在運作且版本相容的 MongoDB、Redis、MinIO；沒有服務時不代表即時整合通過。
- Judge0 的 CPU/wall/memory 單位及 MLE/OLE 診斷依 CE 實際版本確認；不能只依 mock 推定。
- Socket.IO 更新需要有效 access token，且使用者只能加入自己的提交房間；一般使用者無法訂閱其他人的提交。
- Browser E2E 若使用 mock API，只驗證介面流程，不取代真實服務、沙箱隔離和資料保密驗收。
