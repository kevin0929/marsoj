# Judge0 CE

Phase 1 選定 Judge0 CE 1.13.1 為驗證候選版本。官方文件以 Linux Ubuntu 22.04 與 cgroup v1 為部署基準，釋出版本的 Compose 對 Judge0 server 和 worker 使用特權容器。待獨立 Linux VM 可用後，再核對架構與核心、私有網路、獨立 PostgreSQL／Redis、憑證與設定。 [Judge0 CE 1.13.1](https://github.com/judge0/judge0/releases/tag/v1.13.1) · [固定版本 Compose](https://github.com/judge0/judge0/blob/v1.13.1/docker-compose.yml)

VM 驗收範圍涵蓋版本、健康檢查、語言清單與基本編譯／執行，以及 CPU、wall time、記憶體、行程數、輸出與網路限制。語言 ID 與限制以該 VM 的實測結果為準。VM 只允許受信任的 Mars 元件走私有網路存取 API，與主應用資料服務、機密及掛載隔離。

## 本機 Lima VM

已建立的 `marsoj-judge0` 實例使用 Ubuntu 22.04 x86_64 和 cgroup v1，不掛載 Mac 上的專案目錄。Judge0 CE、PostgreSQL 和 Redis 在 VM 內以 Compose 管理，Judge0 API 轉發至 Mac 的 `127.0.0.1:2358`。

```sh
limactl start marsoj-judge0
limactl shell marsoj-judge0 -- sh -c 'cd "$HOME/marsoj-judge0" && sudo docker compose ps'
```

容器啟動後以根目錄 `.env` 的 `JUDGE0_API_URL` 與 `JUDGE0_API_KEY` 啟動 Mars Worker。Apple Silicon 上第一次下載與解壓映像耗時較長。可先完成 `docker pull judge0/judge0:1.13.1`，再啟動 Compose 的 server 及 workers，讓兩個容器共用同一份映像。
