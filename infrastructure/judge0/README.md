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

## 預先編譯的標頭檔

[`Dockerfile`](Dockerfile) 在官方映像上多放一個 `bits/stdc++.h` 的預先編譯檔（約 75 MB），GCC 9.2.0（語言 ID 54）會自動採用，縮短使用該標頭檔的編譯時間。編譯器或編譯參數不同時 GCC 會忽略它並照常編譯。升級 Judge0 或更換 GCC 時須重新建置。

根目錄的 `compose.judge0.yaml` 會自動建置並讓 `judge0-workers` 使用它。`judge0-server` 不執行編譯，維持官方映像即可。

## 正式主機（Intel、Linux）

部署步驟見 [部署文件](../../docs/deployment.md)。

- Judge0 1.13.1 的沙盒需要 cgroup v1。預設使用 cgroup v2 的發行版須加入開機參數 `systemd.unified_cgroup_hierarchy=0` 並重新開機。
- `judge0.conf` 的 `COUNT` 是同時執行的沙盒數，應依 CPU 核心數設定；`COUNT=1` 時所有提交會排隊。
- 執行時間與 Apple Silicon 上的模擬環境不同，題目時間限制須在正式主機重新驗證。
