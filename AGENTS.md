# Mars Online Judge — 開發手冊

> 本文件為 Codex 開發代理與專案維護者的共同規格。使用繁體中文（台灣用語），程式碼與識別字使用英文。本文不包含圖片。

## 1. 開發代理工作準則

- 開始工作前先閱讀本文件、README、既有 AGENTS.md 與相關程式碼；不得假設尚未實作的功能已存在。
- 每次只處理一個可驗收的工作項目，先確認依賴，再實作、測試及更新文件。
- 保留既有使用者修改；不得任意重構無關模組、刪除資料、變更技術選型或提交機密。
- 遇到規格衝突、安全疑慮或破壞性資料遷移，先提出問題，不自行擴大範圍。
- 優先使用成熟套件，遵循 SOLID、DRY、KISS、YAGNI 與 Separation of Concerns。
- 完成任務時回報修改檔案、測試指令與結果、未完成事項及風險；未執行的測試不得宣稱通過。
- P0 為 MVP 必要功能，P1 為後續改善，P2 為未來擴充。未經確認不得提前實作 P2。
- 本文件中的新增技術選型、數值與競賽規則為建議基準；正式部署前須驗證相容性及容量。

## 2. 專案目標與範圍

建立支援程式設計練習、自動評測、限時競賽、即時排行榜及後台管理的 Online Judge。採 Modular Monolith 搭配獨立 Judge Worker，不導入 Kubernetes 或完整微服務架構。

## 3. 技術選型

| 類別 | 技術 |
|---|---|
| Frontend | Next.js、TypeScript、HeroUI、Tailwind CSS |
| Editor | Monaco Editor |
| Server state | TanStack Query |
| Forms | React Hook Form、Zod |
| Markdown / Math | react-markdown、remark-math、rehype-katex、rehype-sanitize（須驗證與 KaTeX 的相容性） |
| Charts | Recharts |
| Backend | NestJS、TypeScript、Mongoose |
| Database | MongoDB |
| Queue / Cache | Redis、BullMQ |
| Real-time | Socket.IO |
| Auth | Passport、JWT、Argon2id |
| Object Storage | MinIO 或相容 S3 的私有儲存 |
| Sandbox | Judge0 CE（含其自身 PostgreSQL、Redis 等依賴） |
| Deployment | Docker Compose、Nginx、HTTPS |
| Tooling | pnpm Workspace、ESLint、Prettier、Swagger/OpenAPI |
| Testing / CI | Jest、Playwright、GitHub Actions |

鎖定相容版本與 lockfile；不得使用未固定的 production image tag。Judge0 的實際 API、語言 ID、資源限制與宿主機需求須依選定版本驗證。

## 4. Repository Structure

```text
mars-online-judge/
├── apps/
│   ├── web/
│   ├── api/
│   └── judge-worker/
├── packages/
│   ├── shared-types/
│   ├── validation/
│   ├── eslint-config/
│   └── tsconfig/
├── infrastructure/
│   ├── nginx/
│   ├── judge0/
│   └── docker/
├── scripts/{seed,backup,restore}/
├── tests/{integration,e2e}/
├── docs/
├── compose.yaml
├── compose.dev.yaml
├── compose.prod.yaml
├── pnpm-workspace.yaml
├── package.json
├── .env.example
└── README.md
```

NestJS modules: `auth`, `users`, `problems`, `testcases`, `submissions`, `judge`, `contests`, `standings`, `languages`, `storage`, `audit`, `health`, `common`, `config`。Controller 負責 HTTP，Service 負責業務規則，Repository 負責資料存取。共用套件不得包含伺服器機密或直接引入後端資料庫模型至瀏覽器。

## 5. 身分驗證與權限（P0）

| 功能 | User | Admin |
|---|---|---|
| 登入、登出、瀏覽公開題目、提交、參賽 | 是 | 是 |
| 查看自己的提交及個人資訊 | 是 | 是 |
| 管理題目、測試資料、競賽、帳號 | 否 | 是 |
| 查看所有提交、Rejudge、系統設定及稽核 | 否 | 是 |

- 不開放自行註冊；帳號、初始密碼及所有使用者資訊（含密碼）僅管理員可修改。
- 管理員可啟用、停用及重設帳號；不能讀取現有密碼。停用或重設密碼後撤銷既有工作階段。
- 使用 Argon2id 儲存密碼雜湊；短效 Access Token、可撤銷且輪替的 Refresh Token；Cookie 採 HttpOnly、Secure、適當 SameSite，並防範 CSRF。
- 所有受保護 API 均在後端驗證角色與資源所有權；前端隱藏按鈕不是權限控制。
- 提供登入限流、通用登入失敗訊息、登入逾時導回登入頁。
- 初始管理員透過安全 seed 流程建立，不使用固定公開預設密碼。

## 6. 題目系統（P0）

### 6.1 資料欄位

Problem ID（唯一）、Title、Description、Input、Output、Constraints、Sample Testcases（任意多組）、Sample Explanation（選填）、Notes、Tags、Difficulty（Easy/Medium/Hard）、Time Limit（ms）、Memory Limit（KiB）、Allowed Languages、Checker Type、Visibility、Created By、Created At、Updated At。

狀態：Draft、Published、Hidden、Archived。僅公開題目或具有競賽存取資格的題目可供一般使用者瀏覽；封存題目保留歷史紀錄。

### 6.2 題目集與詳細頁

- 支援分頁、搜尋（編號、名稱）、標籤、難度及個人完成狀態篩選。
- 詳細頁顯示所有題目內容、限制、範例輸入輸出（可複製）、備註、程式碼提交入口。
- 桌面右欄顯示通過率圓餅圖、總提交、AC 次數、解題人數、難度、標籤及個人狀態；行動版移至下方或收合。
- 通過率 = AC 次數 / 已完成有效評測次數 × 100%；排除 Pending、Judging、Internal Error、自訂測試；零分母顯示無資料。
- 個人狀態：未嘗試、已嘗試、已解出。曾 AC 不因後續 WA 而變回未解出。

### 6.3 編輯與版本

- 管理員可新增、編輯、預覽、公開、隱藏及封存題目。
- 題目文字欄位支援 Markdown、行內及區塊 LaTeX、程式碼區塊、表格、圖片；提供即時預覽。範例 stdin/stdout 為純文字，不渲染 Markdown。
- 禁止未清理的 HTML、script、危險 URL；圖片上傳須驗證類型與大小。
- 正式發布建立不可變 problem version，包含題目內容、限制、checker、測試資料版本及雜湊。Submission 綁定版本；競賽鎖定題目版本，避免修改影響公平性。

## 7. Testcase 管理（P0）

ZIP 根目錄格式：

```text
1.in
1.out
2.in
2.out
3.in
3.out
```

- 檔名為正整數編號加 `.in` 或 `.out`，每組成對；拒絕重複編號、缺檔、空集合、非法路徑、symlink、非允許格式及超出限制的檔案。
- 以串流方式限制壓縮與解壓縮大小、檔案數、單檔大小及壓縮比，防止 Zip Slip、Zip Bomb；上限由設定提供。
- 採 UTF-8 文字測試資料；依 checker 規格處理換行，不任意修改原始資料。
- Sample Testcase 為公開範例，Hidden Testcase 為正式評測，Custom Testcase 僅供本人執行，三者分開管理。
- 隱藏資料存私有 Object Storage，僅授權後端及 Worker 存取，不透過公開 URL 或 API 回傳。
- 上傳先驗證再發布；失敗不得覆蓋既有有效版本。管理員可查看檔案清單及驗證錯誤。

## 8. 程式碼編輯與提交（P0）

Monaco Editor 提供語法高亮、行號、自動縮排、語言切換、範本、字級調整、草稿自動儲存及離頁提醒。編輯器可有明暗主題；全站 Dark Mode 為 P1。

初期語言：C、C++、Python、Java。管理員設定啟用狀態與版本；後端維護 Judge0 language ID 映射，不信任前端提供的 ID。

Run Code 使用範例或自訂 stdin，顯示 stdout、stderr 與資源使用量，不影響正式統計或排行榜。Submit 使用隱藏資料正式評測。限制原始碼、輸入、輸出大小與提交頻率；草稿依使用者、題目及語言隔離。

Submission History：ID、User、Problem、Problem Version、Contest（選填）、Language/Version、Source Code、Status、Execution Time、Memory Usage、Testcase Results、Submitted At、Judged At。一般使用者僅可查看自己的原始碼與允許公開的結果；支援分頁、篩選及載入歷史程式碼。

## 9. 評測架構（P0）

### 9.1 流程

1. API 驗證身分、題目權限、競賽時間、語言與程式碼限制。
2. 建立 Pending Submission，固定題目版本及伺服器提交時間，回傳 ID（不等待評測）。
3. 將任務加入 BullMQ；使用唯一 job ID，並提供 DB/Queue 不一致時的補償掃描或 outbox，避免提交遺失。
4. Worker 取得任務，標記 Judging，載入私有測試資料並限制並行數。
5. 透過 Judge0 Adapter 執行每組測試；設定 CPU、wall time、memory、process、output 與網路限制。
6. 依 checker 比對輸出，彙整結果並原子更新 Submission；僅當所有測試通過才 AC。
7. 更新題目統計及競賽排行榜，發送授權的 Socket.IO 事件。
8. 前端重連時重新取得 REST snapshot，避免遺漏事件。

Judge0 本身負責沙箱執行，BullMQ 負責 Mars 層級的多測試協調。第一版可逐組提交 Judge0；不得假設其支援跨測試共用編譯產物。需實測編譯開銷。

### 9.2 統一狀態

| Status | Code | 意義 |
|---|---|---|
| Pending | PD | 等待評測 |
| Judging | JD | 評測中 |
| Accepted | AC | 全部通過 |
| Wrong Answer | WA | 答案錯誤 |
| Time Limit Exceeded | TLE | 超時 |
| Memory Limit Exceeded | MLE | 超出記憶體 |
| Runtime Error | RE | 執行錯誤 |
| Compilation Error | CE | 編譯錯誤 |
| Output Limit Exceeded | OLE | 輸出超限 |
| Internal Error | IE | 系統錯誤 |

Adapter 必須依實際 Judge0 版本建立映射；若無法可靠區分 MLE/OLE，不得捏造判定，應保留原始診斷並依可辨識狀態處理。

### 9.3 評測規則

- 時間及記憶體限制以單組測試為單位；整體顯示各組最大值。
- 第一版依編號順序評測，遇第一個非 AC 結果停止，其餘標記未執行；CE 結束整次評測。
- 暫時性基礎設施錯誤有限次重試（建議 3 次，退避）；使用者程式錯誤不重試。
- 使用 submission ID + evaluation attempt ID 防止重複結果及舊任務覆寫新結果。
- Rejudge 保留原提交時間、程式碼與評測歷史，預設使用原版本；若管理員指定新版本須明確記錄並重算統計及排名。
- 正式評測不得回傳隱藏 stdin、expected output 或可能包含隱藏資料的 stdout/stderr；可顯示安全的編譯診斷及結果摘要。

### 9.4 Output Checker

| Checker | 規則 | 優先級 |
|---|---|---|
| Token Match | 依空白切分 token，逐一比較，預設 | P0 |
| Exact Match | 依明確定義的位元組比對，不忽略空白 | P0 |
| Floating Point | 設定絕對及相對誤差 | P1 |
| Special Judge | 隔離執行自訂驗證程式 | P2 |
| Interactive Judge | 互動式評測 | P2 |

Mars Worker 自行執行 checker；不得將 Judge0 預設 expected_output 比對直接視為 Token Match。限制 checker 的輸入大小並撰寫邊界測試。

## 10. 競賽系統（P0）

### 10.1 設定及生命週期

欄位：Contest ID、Title、Description、Start/End Time、Type、Problems（題目版本及 A/B/C 順序）、Participants、Visibility、Penalty、Freeze Time（P1）、Allowed Languages、Rules、Status。

狀態：Draft → Upcoming → Running → Ended → Finalized；另有 Cancelled。以 UTC 儲存時間，前端轉換時區。伺服器判定 `startAt <= submittedAt < endAt`，競賽結束前已接受的提交仍須完成評測並計分。Ended 後停止提交，待評測完成才 Finalized。

支援公開或指定參賽者競賽；公開競賽的報名方式採登入使用者自行加入，私人競賽由管理員指定（建議預設）。競賽前不得洩漏未公開題目；非參賽者不得競賽提交。練習提交與競賽提交嚴格區隔。

### 10.2 ICPC 計分

- 解題數降冪、總罰時升冪；完全相同採並列排名。
- 每題首次 AC 的提交時間減開始時間，以整分鐘向下取整，加上首次 AC 前每次符合規則的錯誤提交 20 分鐘。
- 建議 WA/TLE/MLE/RE/OLE 計罰，CE/IE 不計罰；未解出題目不計罰。
- 以提交時間而非評測完成時間排序；同時間使用穩定 ID 排序。Rejudge 後重新計算。
- IOI 部分給分、隊伍競賽及 Virtual Contest 為 P2。

### 10.3 排行榜

顯示排名、參賽者、各題狀態、錯誤次數、首次 AC 時間、解題數、總罰時。提供即時更新及競賽倒數；不得僅依賴顏色。Socket.IO 訂閱需驗證競賽資格，重連取得最新快照。排行榜凍結、公告及釋疑為 P1。

## 11. 使用者管理（P0）

欄位：User ID、Username（唯一）、Display Name、Password Hash、Email（選填）、Group、Role、Status、Created At、Last Login At。

管理員支援手動新增、編輯、停用、啟用、重設密碼及 CSV 批次匯入。

```csv
username,displayName,password,group
student001,Student 001,ExamplePwd001,Class A
```

匯入提供預覽、欄位驗證、重複帳號檢查、錯誤列與結果報告；建議先完整驗證再匯入，避免不明確的部分成功。明文密碼不得寫入日誌或長期保留；範例密碼不可用於正式環境。一般使用者 Profile 為唯讀，顯示個人資訊、解題紀錄及提交歷史。

## 12. 資料庫設計

| Collection | 主要內容 / Index |
|---|---|
| users | username unique、role、status、passwordHash |
| problems | problemCode unique、visibility、tags、currentVersionId |
| problem_versions | problemId + version unique、immutable snapshot、testcase manifest |
| tags | name unique |
| submissions | userId、problemId、problemVersionId、contestId、status、submittedAt；依查詢建立複合索引 |
| contest_participants | contestId + userId unique |
| contests | status、startAt、endAt、problem versions |
| contest_standings | contestId + userId unique；衍生資料，可重建 |
| languages | language key、Judge0 ID、version、enabled |
| assets | object key、checksum、size、visibility |
| audit_logs | actorId、action、target、timestamp |
| system_settings | key unique、value |
| auth_sessions | userId、token hash、expiry；TTL index |

使用 UTC 日期、明確 schema validation、分頁與索引。大型檔案存 Object Storage，MongoDB 僅存 metadata。避免無界陣列與超過 BSON 文件大小；必要時將 testcase results / evaluation attempts 拆為獨立 collection。若使用 MongoDB transactions，Compose 須配置 replica set；否則採可恢復的原子更新與補償流程。排行榜與統計不得成為唯一真實來源，應可從 submissions 重建。

## 13. API 規範

REST prefix `/api/v1`，Swagger/OpenAPI 為契約；以下路徑皆相對於 prefix。

| Method | Endpoint | 功能 |
|---|---|---|
| POST | /auth/login | 登入 |
| POST | /auth/logout | 登出 |
| POST | /auth/refresh | 更新 token |
| GET | /auth/me | 個人資訊 |
| GET | /problems | 題目列表 |
| GET | /problems/:id | 題目內容 |
| POST | /submissions | 正式提交（202） |
| GET | /submissions | 提交列表 |
| GET | /submissions/:id | 提交詳細 |
| POST | /runs | 自訂執行（202） |
| GET | /runs/:id | 自訂執行結果 |
| GET | /contests | 競賽列表 |
| GET | /contests/:id | 競賽資訊 |
| POST | /contests/:id/join | 加入公開競賽 |
| GET | /contests/:id/problems | 競賽題目 |
| GET | /contests/:id/standings | 排行榜 |
| GET/POST | /admin/problems | 管理題目 |
| PATCH | /admin/problems/:id | 編輯題目 |
| POST | /admin/problems/:id/testcases | 上傳 ZIP |
| POST | /admin/assets | 上傳圖片 |
| GET/POST | /admin/users | 管理使用者 |
| PATCH | /admin/users/:id | 編輯使用者 |
| POST | /admin/users/:id/reset-password | 重設密碼 |
| POST | /admin/users/import | 批次匯入 |
| GET/POST | /admin/contests | 管理競賽 |
| PATCH | /admin/contests/:id | 編輯競賽 |
| POST | /admin/submissions/:id/rejudge | 重新評測 |
| GET | /admin/submissions | 所有提交 |
| GET/PATCH | /admin/languages | 語言管理（PATCH 指定 ID） |
| GET | /admin/audit-logs | 稽核紀錄 |
| GET | /health | 健康檢查（不暴露機密） |

列表採 `page`, `pageSize`, `sort` 及白名單篩選；限制最大 pageSize。DTO 驗證、統一 exception filter、適當 HTTP status（401/403/404/409/429 等）。錯誤格式：

```json
{"statusCode":400,"code":"INVALID_TESTCASE_FORMAT","message":"Testcase 3.out is missing.","timestamp":"2026-12-13T12:00:00Z"}
```

Socket.IO 事件建議 `submission.updated`、`contest.standings.updated`；包含資源 ID、版本或更新序號，不包含機密。API 為權威資料來源。

## 14. UI/UX Design System

### 14.1 Color Tokens

| Token | Hex | 用途 |
|---|---|---|
| background | #F9F8F6 | 60% 主背景 |
| surface | #EFE9E3 | 30% 卡片及側欄 |
| border | #D9CFC7 | 輔助邊框及分隔線 |
| primary | #A65338 | 10% 品牌強調色 |
| text-primary | #302820 | 主要文字 |
| text-secondary | #685C50 | 次要文字 |
| success | #2E7D32 | AC |
| danger | #C62828 | WA / RE |
| warning | #A16207 | TLE / MLE |
| info | #2563EB | Judging |

60–30–10 為視覺比例指引，不強制每頁精確比例；語意色不受此限制。淺色按鈕使用深色文字，邊框及焦點狀態須驗證對比。統一 HeroUI theme 與 CSS variables，禁止散落硬編碼色值。

### 14.2 Typography

標題：Montserrat、Noto Sans TC；內文：Inter、Noto Sans TC；程式碼：JetBrains Mono。提供 fallback，優先自託管或建置時載入字型。

| Element | Desktop | Tablet | Mobile |
|---|---:|---:|---:|
| Display | 48 | 40 | 32 |
| H1 | 36 | 32 | 28 |
| H2 | 28 | 26 | 24 |
| H3 | 24 | 22 | 20 |
| H4 | 20 | 18 | 18 |
| Body Large | 18 | 18 | 16 |
| Body | 16 | 16 | 16 |
| Body Small | 14 | 14 | 14 |
| Caption | 12 | 12 | 12 |
| Code | 14 | 14 | 14 |

單位為 px 設計基準，實作採 rem / clamp()。內文 line-height 1.5–1.75，標題 1.2–1.4。

### 14.3 Layout / Components

- 8px 網格：8、16、24、32、40、48、64、80、96；小元件可用 4px。
- Button 32/40/48px；Input 40/48px；Card padding 16/24px；Radius 4/8/12/16px；Navbar 64px；Sidebar 240px；Content max-width 1440px；Modal padding 24px；Icon 16/20/24px；動畫 150–250ms。
- Desktop >=1024px 雙欄；Tablet 768–1023px；Mobile <=767px 單欄。排行榜及程式碼區允許局部水平捲動，避免整頁溢出。
- 所有頁面包含 loading、empty、error、success 狀態；表單錯誤須靠近欄位，危險操作需確認。
- WCAG 2.2 AA 為目標：一般文字對比至少 4.5:1、鍵盤操作、可見 focus、圖片 alt、語意標籤、reduced motion；評測狀態不能只用顏色表示。
- 第一版繁體中文，預留英文 i18n；不在元件內散落不可維護的文案。

## 15. Page Structure

```text
/login
/                         Dashboard
/problems                 題目集
/problems/[id]            題目、統計、編輯器及提交
/submissions              個人提交紀錄
/submissions/[id]         提交詳細
/contests                 競賽列表
/contests/[id]            概述、題目、提交、排行榜
/profile                  唯讀個人資料及解題紀錄
/admin                    後台 Dashboard
/admin/problems           題目管理、編輯、測試資料
/admin/contests           競賽管理
/admin/users              帳號及批次匯入
/admin/submissions        評測管理及 Rejudge
/admin/languages          語言管理
/admin/audit-logs         稽核紀錄
/admin/settings           系統設定
```

後台 Dashboard 顯示評測佇列、服務健康及基本統計。前端 route guard 僅改善 UX，真正授權由 API 負責。

## 16. Security & Deployment

- Nginx 為唯一公開入口，正式環境 HTTPS；MongoDB、Redis、Object Storage 私有管理介面、Judge0 不直接對外公開。
- Judge0 應部署於隔離的執行主機或 VM，禁止受評測程式存取網路、主應用機密、宿主機掛載及 Docker socket。Docker 本身不是完整沙箱；依 Judge0 官方部署需求驗證隔離，不任意給應用容器 privileged 權限。
- 設定 CPU、RAM、process、wall time、output、queue concurrency 及每人提交限流；自訂執行也適用。
- 防範 XSS、CSRF、IDOR、NoSQL injection、惡意檔案上傳、ZIP bomb、測試資料外洩；限制 CORS，敏感資料不得寫入日誌。
- 稽核管理員建立/停用帳號、重設密碼、題目發布、測試資料更新、競賽修改、Rejudge；紀錄 actor、target、action、time，不記錄密碼或 token。
- Compose 區分 dev/prod，提供 healthcheck、restart policy、持久化 volumes、私有網路及資源限制；機密由環境或 secret 注入，僅提交 .env.example。
- 提供每日 MongoDB 與物件儲存備份，定期驗證還原；備份應涵蓋版本對應關係。監控 queue backlog、評測延遲、錯誤率、磁碟容量及服務健康。

## 17. Non-functional Requirements

以下為初期建議驗收目標，非已驗證效能：一般 API P95 <500ms（不含評測及大型上傳）；100 位同時在線；結果寫入後 2 秒內更新介面。壓測須註明硬體、測試資料、提交速率及並行度；不得將在線人數等同於同時評測數。

系統須支援 Worker 水平擴展、失敗重試、重啟後恢復任務、主流現代瀏覽器、結構化日誌及健康檢查。維護文件應包含環境需求、啟動、seed、測試、部署、備份與還原指令。

## 18. Coding Standards

TypeScript strict mode；camelCase 變數與方法、PascalCase 類別及元件；ESLint + Prettier；Conventional Commits、Semantic Versioning、Feature Branch + PR。NestJS DTO + class-validator，前端 Zod；統一例外處理與設定驗證。避免 any、重複邏輯、未處理 Promise、硬編碼機密及不必要抽象。

適用設計模式：Strategy（Checker、ICPC/IOI）、Adapter（Judge0）、Repository（資料存取）、Observer/Pub-Sub（結果通知）、Dependency Injection（NestJS）、Factory（Checker 建立）。僅在有實際需求時使用。

## 19. Development Roadmap & Acceptance Criteria

### Phase 1 — Foundation

- [ ] 初始化 monorepo、Next.js、NestJS、共用設定及 Design Tokens。
- [ ] 建立 Compose、MongoDB、Redis、Object Storage、Judge0 開發環境。
- [ ] 完成 seed、登入、登出、token 更新、RBAC、帳號停用。
- [ ] 驗收：乾淨環境可依 README 啟動；User 存取 Admin API 被拒絕；停用後無法繼續使用既有工作階段。

### Phase 2 — Problems

- [ ] 題目 CRUD、版本、標籤、搜尋及篩選。
- [ ] Markdown/LaTeX 預覽、圖片上傳、範例測試。
- [ ] ZIP 驗證、私有儲存、題目詳細頁。
- [ ] 驗收：有效 ZIP 可發布；缺檔、非法路徑及超限 ZIP 被拒絕；一般使用者無法下載隱藏測試；公式及圖片正確呈現。

### Phase 3 — Judge

- [ ] Monaco Editor、語言設定、Run Code、Submit。
- [ ] BullMQ、Judge Worker、Judge0 Adapter、Checker、結果彙整。
- [ ] 提交歷史、即時結果、題目統計。
- [ ] 驗收：測試 AC/WA/CE/TLE/RE 及可辨識的 MLE/OLE；自訂測試不影響統計；Worker 重啟可恢復；重複事件不重複計數。

### Phase 4 — Contest

- [ ] 競賽 CRUD、題目版本鎖定、參賽資格、倒數。
- [ ] ICPC 計分及即時排行榜。
- [ ] 驗收：開始前及結束後禁止競賽提交；截止前提交可於截止後計分；測試罰時、並列、亂序評測結果及練習紀錄隔離。

### Phase 5 — Administration

- [ ] CSV 批次帳號管理、Rejudge、稽核、後台 Dashboard。
- [ ] 驗收：重複帳號有清楚提示；Rejudge 保留歷史並正確重算；日誌無密碼及隱藏測試內容。

### Phase 6 — Release

- [ ] Unit、Integration、E2E、資安及壓力測試。
- [ ] HTTPS、正式部署、監控、備份及還原演練。
- [ ] 驗收：CI 通過 lint、typecheck、test、build；完成權限及沙箱隔離測試；記錄實際效能及未解決風險。

## 20. Testing Strategy & Definition of Done

Unit：Checker、計分、狀態映射、ZIP 驗證、權限規則。Integration：MongoDB、Queue、Object Storage、Judge0 Adapter（mock 與真實服務 smoke test）、重試與冪等。E2E：登入 → 題目 → 提交 → 結果；管理員發布題目；競賽 → 排行榜；批次匯入。另測試惡意 Markdown、跨帳號資源存取、截止時間邊界、Rejudge 競態及服務重啟。

每個任務完成須符合：需求及驗收條件滿足、相關測試通過、無新增 lint/typecheck 錯誤、API/設定變更有文件、無機密、無未授權資料洩漏。根目錄提供統一 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build` 指令；實際腳本須由開發階段建立，不假設已存在。


## 21. 待確認事項與預設決策

下列項目為手冊編寫時補充的建議，非使用者已確認的規格：ICPC 20 分鐘罰時及 CE 不計罰、公開競賽自行加入、Token Match 預設、首個失敗即停止評測、C/C++/Python/Java、Montserrat/Inter/JetBrains Mono、Redis/BullMQ/MinIO/Nginx、100 人在線及效能目標。開發初期可依上述基準執行，但若有不同需求須先更新本文件。

正式上線前確認：部署主機與容量、Judge0 版本及安全隔離、各語言版本、檔案/提交/資源上限、競賽資格與罰時、資料保留期限及備份政策。本文為開發規格，尚未建立或執行實際專案，沒有已驗證的建置或測試結果。

## 22. 開發備註
1.  可善用 tabler icon
2.  不要亂加副標題和說明文字，也不加免責聲明和更新時間
3.  按鈕文字寫清楚動作，不要出現「點擊按鈕即可...」
4.  空狀態只寫一句話，再給一個操作按鈕
