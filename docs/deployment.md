# 部署到 Linux 主機

所有服務都以容器執行，包含網站、API、評測 Worker、MongoDB、Redis、MinIO、Judge0 和對外的反向代理（Caddy）。網站和 API 共用同一個網址，對外只開放 80 和 443。

## 主機需求

- x86-64 CPU。Judge0 的映像沒有 ARM 版本。
- Ubuntu 22.04，並改用 cgroup v1（見下方步驟）。較新的發行版可能已移除 cgroup v1。
- Docker Engine 與 Compose 2.24 以上。
- 磁碟至少 40 GB 可用空間，Judge0 映像約 14 GB。

Judge0 的容器以特權模式執行使用者提交的程式。主機應專供此系統使用，不要與其他重要服務共用。若要完全隔離，可把 Judge0 放在另一台機器，見「Judge0 放在另一台機器」。

## 1. 啟用 cgroup v1

每台主機只需做一次，會重新開機：

```sh
echo 'GRUB_CMDLINE_LINUX_DEFAULT="$GRUB_CMDLINE_LINUX_DEFAULT systemd.unified_cgroup_hierarchy=0"' | sudo tee /etc/default/grub.d/99-judge0-cgroup.cfg
sudo update-grub
sudo reboot
```

重新開機後，`stat -fc %T /sys/fs/cgroup` 應顯示 `tmpfs`。

## 2. 產生設定

在專案根目錄執行，網址換成實際使用的網址，結尾不加斜線：

```sh
infrastructure/init-env.sh https://oj.example.com
```

這會建立 `.env` 和 `infrastructure/judge0/judge0.conf`，密碼與金鑰皆隨機產生。已有設定檔時不會覆寫。

- 使用網域與 `https://` 時，Caddy 會自動申請並更新憑證。網域須先指向該主機，且 80、443 可由外部連線。
- 只在內部網路使用時可填 `http://<主機 IP>`，此時登入資料以未加密方式傳輸。
- 使用者必須以這個網址開啟網站，其他網址不會有回應。
- `judge0.conf` 的 `COUNT` 是同時執行的沙盒數，依 CPU 核心數調整。`.env` 的 `JUDGE_WORKER_CONCURRENCY` 設為相同數值。

## 3. 啟動

```sh
docker compose up -d --build --wait
docker compose ps
```

主機重新開機後，容器會自動啟動。

## 4. 建立管理員或搬移資料

全新網站：

```sh
docker compose exec api node dist/seed/main.js
```

登入後到 `/admin/languages` 設定語言並啟用。C++（GCC 9.2.0）的 Judge0 ID 為 54，Python 3.8.1 為 71。

從舊主機搬移資料時，不需要建立管理員。先在**舊主機**的專案根目錄匯出：

```sh
docker compose exec -T mongo sh -c 'mongodump --quiet --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --db marsoj --archive --gzip' > marsoj-db.gz
docker compose stop minio
docker run --rm --user root --entrypoint tar -v marsoj_minio-data:/data:ro marsoj/minio:RELEASE.2025-10-15T17-29-55Z -czf - -C /data . > marsoj-files.tgz
docker compose start minio
```

這兩個檔案含有帳號資料、程式碼和隱藏測資，傳送後請刪除。複製到**新主機**的專案根目錄後匯入，這會取代新主機上的資料：

```sh
docker compose stop api judge-worker minio
docker run --rm -i --user root --entrypoint tar -v marsoj_minio-data:/data marsoj/minio:RELEASE.2025-10-15T17-29-55Z -xzf - -C /data < marsoj-files.tgz
docker compose exec -T mongo sh -c 'mongorestore --quiet --drop --username "$MONGO_INITDB_ROOT_USERNAME" --password "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --archive --gzip' < marsoj-db.gz
docker compose up -d --wait
```

同樣的匯出指令也可用於定期備份。

## 更新版本

```sh
git pull
docker compose up -d --build --wait
```

## Judge0 放在另一台機器

在 `.env` 把 `COMPOSE_FILE` 改為 `compose.yaml`，並將 `JUDGE0_API_URL` 設為該機器的私有網路位址、`JUDGE0_API_KEY` 設為其 `AUTHN_TOKEN`。Judge0 API 不可公開於網際網路。

## 驗證狀況

- 2027-01-02 在 Apple Silicon Mac 上，以全新的資料庫和密碼啟動 `compose.yaml`，匯入既有資料後，登入、題目圖片、提交、真實 Judge0 評測與即時更新皆正常。
- `compose.judge0.yaml`、HTTPS 憑證及 x86-64 映像尚未在 Linux 主機上實際執行，只檢查過設定內容。
