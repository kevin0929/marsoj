# Judge Worker

Worker 讀取 Redis 的 `judge-jobs` BullMQ queue，從 MongoDB 讀取固定題目版本、由私有 S3 儲存取得測資，再逐筆呼叫 Judge0 CE。`pnpm dev:judge-worker` 會建置並以 watch 模式啟動 Worker；需先設定根目錄 `.env` 並啟動 MongoDB、Redis、MinIO 和獨立 Judge0 VM。完整設定及限制見 [`docs/phase-3-judge.md`](../../docs/phase-3-judge.md)。

Worker 不得部署在公開網路或掛載 Docker socket 的主應用環境。它需要讀取隱藏測資及原始碼的權限；正式環境應使用獨立受限帳號與網路政策，Judge0 執行環境不得連回應用服務或網際網路。
