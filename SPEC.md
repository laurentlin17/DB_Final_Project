# 國立陽明交通大學高雄校區校屬教學館 教室場地借用管理系統 — 系統開發規格書（SPEC）

> **專案名稱**：NYCU 高雄校區校屬教學館教室場地借用管理系統（Classroom Booking Management System）  
> **課程**：資料庫管理期末專題（對應報告第 6 章「應用系統」）  
> **依據文件**：
> - `參考資料/資料庫管理期末專題報告PPT_v3.pdf`（FR1–FR14、BR1–BR17、ERD、資料字典）
> - `參考資料/2. Functional Map.jpg`（功能模組 A–J）
> - `參考資料/DB_SQL_James/classroom_db.sql` 與 `tests.sql`（MySQL 8.0 實作與 17 項測試）
> - `參考資料/交大品牌識別手冊.pdf`（NYCU Brand Guidelines v1.0, 2023.07）

---

## 1. 系統目標與架構總覽

本系統旨在解決高雄校區教室借用流程紙本化、空檔不透明、缺乏即時衝突檢查及設備資訊分散等問題。資料庫底層已由 DBA 完成 8 張 3NF 資料表、CHECK/FK 約束、Trigger、Stored Procedure、4 個 View 與 3 組資料庫角色權限；本應用系統將完整對接該資料庫，提供師生前台與管理者後台。

### 1.1 技術棧

| 層級 | 技術選型 | 說明 |
| --- | --- | --- |
| **資料庫** | MySQL 8.0（Docker） | 編碼 `utf8mb4`，原封不動載入 `classroom_db.sql`，不以 Django Migrate 修改 Schema |
| **後端** | Python 3.12 + Django 5.1+ / DRF + PyMySQL | `managed = False` ORM 映射 + `connection.cursor()` 呼叫 Stored Procedures + JWT 模擬 SSO |
| **前端** | React 18 + Vite + TypeScript + Tailwind CSS | 依循 NYCU 品牌識別規範設計，響應式儀表板與週行事曆檢視 |
| **部署與環境** | Docker Compose | 一鍵啟動 `db`（MySQL 8.0）、`backend`（Django :8000）、`frontend`（Vite :5173） |

### 1.2 系統架構圖

```mermaid
flowchart LR
  subgraph Client["前端瀏覽器 React (Vite + Tailwind :5173)"]
    UI_User["師生前台\n(A–D 模組)"]
    UI_Admin["管理者後台\n(E–J 模組)"]
  end

  subgraph Backend["後端 API Django + DRF (:8000)"]
    Auth["模擬 SSO / JWT 驗證\n(依 APP_USER.user_type 授權)"]
    ORM["Django ORM (managed=False)\n8 Tables + 4 Views"]
    SP["Stored Procedures 呼叫\nsp_apply / sp_approve / sp_reject"]
    ErrHandler["MySQL Error 1644 攔截器\n(BR6–BR15 轉中文提示)"]
    Notify["通知服務 (BR16)\n讀取 V_NOTIFY_CONTACTS + 記錄寄信紀錄"]
  end

  subgraph DB["MySQL 8.0 容器 (CLASSROOM_DB :3306)"]
    ConnUser["連線 default\napp_applicant (r_applicant)"]
    ConnAdmin["連線 admin_db\napp_admin (r_admin)"]
    CoreDB[("8 張 3NF 資料表\nTrigger / Procedure / 4 Views")]
  end

  subgraph MetaDB["應用輔助紀錄 (SQLite)"]
    NotifLog[("NOTIFICATION_LOG\n模擬 Email 寄送紀錄")]
  end

  UI_User -->|REST API + JWT| Auth
  UI_Admin -->|REST API + JWT| Auth
  Auth --> ORM
  Auth --> SP
  ORM -->|師生操作| ConnUser --> CoreDB
  ORM -->|管理者操作| ConnAdmin --> CoreDB
  SP -->|sp_apply| ConnUser
  SP -->|sp_approve / sp_reject| ConnAdmin
  CoreDB -.->|SQLSTATE 45000 / 1644| ErrHandler
  Auth --> Notify --> NotifLog
```

---

## 2. 資料庫對接設計（保留 100% DBA 實作）

### 2.1 Docker 初始化策略（不動原 SQL 檔）
- `db/init/01_classroom_db.sql`：直接複製/掛載 `參考資料/DB_SQL_James/classroom_db.sql`，確保 8 張表、Trigger、Procedure、4 個 View 與測試資料完整無誤。
- `db/init/02_docker_users.sql`：因為原腳本建立的是 `'app_applicant'@'localhost'` 搭配 `RANDOM PASSWORD`，容器跨網路連線無法使用。此腳本額外建立：
  - `'app_applicant'@'%'`（授予 `r_applicant` 角色，設 `SET DEFAULT ROLE ALL`）
  - `'app_admin'@'%'`（授予 `r_admin` 角色，設 `SET DEFAULT ROLE ALL`）
  - `'analyst'@'%'`（授予 `r_analyst` 角色，設 `SET DEFAULT ROLE ALL`）
  - 密碼透過環境變數 / `.env` 管理（不寫死於應用程式碼）。

### 2.2 Django 雙資料庫連線（配合 `fn_is_admin_session()` 與權限隔離）
`classroom_db.sql` 中的 `fn_is_admin_session()` 判斷 `SUBSTRING_INDEX(USER(), '@', 1) = 'app_admin'`，用來決定是否豁免 **BR10（30 天 / 24 小時限制）** 與 **BR15（修改退回待審）**，同時 MySQL `GRANT` 限制 `app_applicant` 不能執行 `sp_approve`/`sp_reject` 或修改教室/使用者。

因此 Django `settings.py` 設定三個連線：
1. **`default`（MySQL `app_applicant`）**：所有學生與教師 API 使用（查詢教室、週曆、提交 `sp_apply`、修改/取消本人申請）。
2. **`admin_db`（MySQL `app_admin`）**：所有管理者後台 API 使用（審核 `sp_approve`/`sp_reject`、代借、校外借用、匯入課表、教室與設備 CRUD、使用者管理、不受 24 小時限制之異動/取消）。
3. **`meta_db`（SQLite `django_meta.sqlite3`）**：存放 Django 自身內部資料與「系統通知紀錄（`NotificationLog`，對應 Functional Map J.1/J.2 與 BR16）」，確保 `CLASSROOM_DB` 保持純淨的 8 張表＋4 個 View。

### 2.3 Django Models 映射清單（全部 `managed = False`）

| Model 名稱 | 對應資料表 / View | 主鍵 | 備註 |
| --- | --- | --- | --- |
| `Building` | `BUILDING` | `building_id` | 教學館 |
| `Equipment` | `EQUIPMENT` | `equip_id` | 固定設備代碼表（BR14 不可外借） |
| `AppUser` | `APP_USER` | `user_id` | 學生 / 教師 / 管理者（無密碼欄，模擬 SSO） |
| `Period` | `PERIOD` | `period_id` | 第 1–13 節（`08:00`–`21:20`） |
| `Classroom` | `CLASSROOM` | `room_id` | FK → `BUILDING`，含 `status`（可用/停用） |
| `ClassroomEquipment` | `CLASSROOM_EQUIPMENT` | `(room_id, equip_id)` | M:N 橋接表，含 `quantity`；寫入以明確條件更新/刪增避免複合主鍵問題 |
| `Application` | `APPLICATION` | `app_id` | 3 個 FK → `APP_USER`（`applicant_id`, `advisor_id`, `approver_id`） |
| `BookingSlot` | `BOOKING_SLOT` | `slot_id` | FK → `APPLICATION`, `CLASSROOM`, `PERIOD`；`UNIQUE(app_id, room_id, use_date, period_id)` |
| `VPending` | `V_PENDING` | `app_id` | Read-only View（待審清單） |
| `VOccupied` | `V_OCCUPIED` | 虛擬 / `app_id` | Read-only View（週行事曆已佔用時段） |
| `VMyApplications` | `V_MY_APPLICATIONS` | `app_id` | Read-only View（個人/指導教授申請紀錄） |
| `VNotifyContacts` | `V_NOTIFY_CONTACTS` | `app_id` | Read-only View（寄信聯絡人清單） |

### 2.4 資料庫商業規則（BR6–BR15）錯誤攔截對應

後端建立統一 Exception Handler，攔截 MySQL `OperationalError` / `DatabaseError`（Error Code `1644`, `SQLSTATE '45000'`），回傳 `HTTP 400` 與結構化 JSON：`{ "code": "BR6", "raw_message": "...", "message": "友善中文提示" }`。

| 規則代碼 | MySQL Trigger / SP 錯誤訊息 | 前端中文提示 |
| --- | --- | --- |
| **BR6** | `BR6: room already booked for that date and period` / `another active booking uses the same slot` | 該教室於此時段已有待審或核准的借用紀錄，請更換時段或教室。 |
| **BR7** | `BR7: attendees exceed classroom capacity` | 預計人數超過該教室可容納人數上限。 |
| **BR8** | `BR8: this status change is not allowed` | 目前申請狀態不允許執行此操作。 |
| **BR9** | `BR9: the reviewer must be an administrator` | 僅限管理者身分可進行審核作業。 |
| **BR10** | `BR10: slot must be within the next 30 days` | 一般借用僅能申請 30 天內的時段。 |
| **BR10** | `BR10: cannot cancel/change ... within 24 hours of use` | 使用時間前 24 小時內不可修改或取消申請（如需異動請聯繫系辦管理者）。 |
| **BR11** | `BR11: classroom is closed` | 該教室目前為「停用」狀態，暫不開放借用。 |
| **BR12** | `BR12: student applications need an advisor teacher` / `advisor must be a teacher` | 學生申請必須指定一位負責教授（須為教師身分）。 |
| **BR13** | `BR13: only administrators create class or outside bookings` | 僅管理者可建立「上課佔用」或「校外借用」。 |
| **BR15** | `BR15: only pending or approved applications can be changed` | 僅「待審」或「核准」狀態的申請單可修改時段（修改後將退回待審）。 |

---

## 3. 品牌視覺與 UI 設計規範（依《國立陽明交通大學品牌識別手冊》v1.0）

前端設計嚴格遵循 `參考資料/交大品牌識別手冊.pdf`：

### 3.1 品牌色彩系統（P.12–P.14）
- **主色（Main Color）**：NYCU 群青 Ultramarine（Pantone 286 C）`#0033A0`
  - Hover 深群青：`#00267A`；淺群青底色（選中/標籤）：`#EBF0FA`
- **輔助色（Subordinate Colors）**：
  - 純白 `#FFFFFF`（主要卡片與內容畫布，優先採用白底彩色模式）
  - 銀灰（Pantone 877 C）`#8A8D8F`（次要文字、表頭輔助、分隔資訊）
  - 黑色 `#000000` / 深灰 `#1A1D21`（主要內文與標題）
  - 頁面底色：`#F4F7FC`（呼應報告 PPT 的清爽冷白底色）
- **週行事曆佔用類型語意分色（FR3，與群青主色協調）**：
  - **上課佔用**：群青藍 `#0033A0`（底色 `#E8EFFB`，邊框 `#0033A0`）
  - **校外借用**：深石板紫藍 `#4F46E5`（底色 `#EEF2FF`，邊框 `#4F46E5`）
  - **一般借用（已核准）**：穩重青綠 `#0D9488`（底色 `#CCFBF1`，邊框 `#0D9488`）
  - **一般借用（待審中）**：琥珀黃 `#D97706`（底色 `#FEF3C7`，邊框 `#D97706`，虛線框）
  - **教室停用**：銀灰斜紋 `#8A8D8F`（底色 `#F1F5F9`）

### 3.2 標誌與字型規範（P.06、P.14–P.17）
- **標誌使用**：採用 **NYCU 標誌（Logo）＋黑體中文標準字「國立陽明交通大學」**（白底配 `#0033A0` 標誌與黑色標準字；群青深色側邊欄/頂欄配反白模式全白標誌）。嚴格遵守手冊禁用規範：**不與校徽（Seal）混用、不變形、不加陰影或描邊、維持 `1/2N` 淨空範圍**。
- **字型（Fonts）**：
  - 中文：`Noto Sans TC`（透過 Google Fonts 載入 Regular 400 / Medium 500 / Bold 700）
  - 英文與數字：`Avenir Next`, `Avenir`, `Roboto`, `sans-serif`（表格數字採 `tabular-nums` 對齊節次與時間）
- **版面配置**：左側固定導覽列（依身分動態顯示前台／管理者後台項目）＋上方系統列（顯示當前使用者姓名、身分徽章、快速切換 Demo 身分按鈕、登出）＋清爽留白主內容區。

---

## 4. 功能模組規格（對應 Functional Map A–J 與 FR1–FR14）

### 前台功能（學生 / 教師 / 管理者皆可使用）

| 模組 | 對應 FR | 功能細項與實作方式 |
| --- | --- | --- |
| **A. 帳號與身分認證** | FR1, FR2 | **A.1 登入/登出**：模擬學校 SSO 登入頁，輸入 `user_id`（學號/員編）登入並核發 JWT；提供 **Demo 快速登入卡片**（一鍵切換學生王小明 `313510001`、教師陳建志 `T001`、管理者張雅婷 `A001`）。<br>**A.2 重設密碼**：顯示「本系統串接陽明交大單一入口（NYCU Portal SSO），請至校務單一入口變更密碼」說明頁。 |
| **B. 教室資訊與可用性查詢** | FR3, FR4, FR5 | **B.1–B.3 教室列表/搜尋/篩選**：依教學館、教室類型（一般/電腦/實驗/會議）、狀態、**日期＋起訖節次**、**最低容納人數**、**固定設備複選（AND 條件）** 即時篩選可借教室。<br>**B.4 教室詳情**：顯示類型、容納人數、所屬教學館、固定設備與數量清單、教室代表示意圖。<br>**B.5–B.6 週行事曆時段檢視**：選擇教室與週次，查詢 `V_OCCUPIED` 繪製「週一～週日 × 第 1–13 節」網格，依佔用類型分色，點擊空白格可直接跳轉建立申請。 |
| **C. 教室借用申請管理** | FR6, FR7, FR9 | **C.1 建立借用申請**：選擇教室、日期、起訖節次、活動名稱、預計人數、備註；學生身分必填「負責教授」（下拉選單僅列 `user_type='教師'`）。<br>**C.2 送出前預覽與即時驗證**：前端預先顯示容量/30 天提示，送出時由後端呼叫 `sp_apply` 經 MySQL Trigger 做最終把關（BR6–BR12），成功建立待審單。<br>**C.3 修改申請**：編輯活動資訊或變更教室/日期/節次（觸發 BR10 24 小時檢查與 **BR15 修改已核准單自動退回待審**）。<br>**C.4 撤回/取消申請**：更新狀態為 `取消`（受 BR10 24 小時限制，並觸發 BR16 通知紀錄）。 |
| **D. 借用紀錄與進度查詢** | FR8, BR17 | **D.1 個人申請紀錄**：查詢 `V_MY_APPLICATIONS`（以登入者 `applicant_id` 過濾），依狀態分頁篩選（全部/待審/核准/駁回/取消）。<br>**D.2 申請詳細資訊與審核進度**：顯示借用時段列表、審核人、審核時間、駁回原因或意見。<br>**D.3 教師名下申請清單**：教師登入時多出「我負責的申請」分頁（以 `advisor_id = 登入者` 過濾，唯讀檢視學生申請進度）。 |

### 管理者後台功能（僅 `user_type = '管理者'` 可見，使用 `admin_db` 連線）

| 模組 | 對應 FR | 功能細項與實作方式 |
| --- | --- | --- |
| **E. 申請審核管理** | FR10 | **E.1 待審清單**：讀取 `V_PENDING` 列出所有待審申請。<br>**E.2 核准/拒絕**：呼叫 `sp_approve`（含 `FOR UPDATE` 行鎖防併發重複核准）或 `sp_reject`（強制填寫駁回理由 `review_note`），完成後寫入 BR16 通知紀錄。<br>**E.3 審核理由與歷程**：檢視所有已審案件與審核意見。<br>**E.4 異動及取消已核准申請**：管理者以 `app_admin` 連線直接修改時段或取消申請（展示豁免 BR10 24 小時與 BR15 退回待審），並發送異動通知。 |
| **F. 借用紀錄管理** | FR10 | **F.1–F.3 全部借用紀錄查詢與篩選**：依教室、日期區間、佔用類型（一般/上課/校外）、狀態、申請人關鍵字查詢所有申請與時段詳情。 |
| **G. 管理者借用登記** | FR11, FR12 | **G.1 登記校內借用（代借）**：管理者代師生或系辦建立一般借用（不受 30 天限制），並支援 **學期課表匯入（FR12）**——表單或 CSV 批次匯入課程週次、星期、節次，自動寫入 `app_type='上課佔用'`（直接核准）。<br>**G.2 登錄校外借用**：建立 `app_type='校外借用'`，必填校外單位名稱 `org_name`（BR13 自動核准）。 |
| **H. 教室與時段資料管理** | FR13, FR14 | **H.1–H.3 教室與設備維護**：新增/修改教室基本資料（容納人數、類型、教學館）、**一鍵切換「可用 / 停用」（測試 BR11）**、維護教室固定設備與數量（`CLASSROOM_EQUIPMENT`）及節次時間表（`PERIOD`）檢視。 |
| **I. 使用者與權限管理** | FR2 | **I.1–I.2 使用者清單與設定**：檢視所有 `APP_USER`，支援新增使用者、編輯基本資料與變更身分（學生/教師/管理者）。 |
| **J. 系統通知管理** | FR10, BR16 | **J.1–J.2 審核與異動 Email 通知紀錄**：於核准、駁回、取消、異動時讀取 `V_NOTIFY_CONTACTS` 取得申請人與負責教授 Email，寫入模擬寄信紀錄（並同步輸出至 Django Console Email Backend），於後台提供「系統通知紀錄」頁面供 Demo 檢視每封信的收件人、主旨與內容。 |

---

## 5. REST API 端點規劃

所有 API 統一前綴為 `/api/`，除登入與公開查詢端點外皆須攜帶 `Authorization: Bearer <JWT>`。

| 群組 | Method & Path | 說明 | 使用連線 |
| --- | --- | --- | --- |
| **Auth** | `POST /api/auth/login/` | 模擬 SSO 登入（帶 `user_id`），回傳 JWT 與使用者資料 | `default` |
| | `GET /api/auth/demo-users/` | 取得可快速切換的測試帳號清單（依身分分組） | `default` |
| | `GET /api/auth/me/` | 取得目前登入者資訊 | `default` |
| **查詢** | `GET /api/buildings/` | 教學館清單 | `default` |
| | `GET /api/equipment/` | 固定設備清單 | `default` |
| | `GET /api/periods/` | 節次時間清單（1–13 節） | `default` |
| | `GET /api/teachers/` | 教師清單（供學生選擇負責教授） | `default` |
| | `GET /api/classrooms/` | 教室列表（支援 `building`, `room_type`, `status`, `min_capacity`, `equipment[]`, `date`, `start_period`, `end_period` 篩選） | `default` |
| | `GET /api/classrooms/{room_id}/` | 教室詳情與固定設備數量 | `default` |
| | `GET /api/calendar/` | 週行事曆（查詢 `V_OCCUPIED`，參數：`room_id`, `week_start`, `week_end`） | `default` |
| **申請** | `GET /api/applications/my/` | 我的申請（`V_MY_APPLICATIONS`；支援 `role=applicant|advisor`） | `default` |
| | `GET /api/applications/{app_id}/` | 單筆申請詳情與時段列表（BR17 權限檢查） | `default` / `admin_db` |
| | `POST /api/applications/` | 建立一般借用（連續節次呼叫 `sp_apply`） | `default` |
| | `PATCH /api/applications/{app_id}/` | 修改申請資訊或時段（觸發 BR10 / BR15） | `default` |
| | `POST /api/applications/{app_id}/cancel/` | 取消申請（觸發 BR10 + BR16 通知） | `default` |
| **後台審核** | `GET /api/admin/pending/` | 待審清單（`V_PENDING`） | `admin_db` |
| | `POST /api/admin/applications/{app_id}/approve/` | 核准申請（呼叫 `sp_approve` + BR16 通知） | `admin_db` |
| | `POST /api/admin/applications/{app_id}/reject/` | 駁回申請（呼叫 `sp_reject` + 必填理由 + BR16 通知） | `admin_db` |
| | `GET /api/admin/applications/` | 全部借用紀錄（多條件篩選） | `admin_db` |
| | `PATCH /api/admin/applications/{app_id}/` | 管理者異動申請/時段（豁免 BR10/BR15 + BR16 通知） | `admin_db` |
| | `POST /api/admin/applications/{app_id}/cancel/` | 管理者取消申請（豁免 BR10 + BR16 通知） | `admin_db` |
| **後台登記** | `POST /api/admin/bookings/internal/` | 管理者代借（一般借用） | `admin_db` |
| | `POST /api/admin/bookings/outside/` | 登錄校外借用（`app_type='校外借用'`，自動核准） | `admin_db` |
| | `POST /api/admin/bookings/import-schedule/` | 批次匯入學期課表（`app_type='上課佔用'`，自動核准） | `admin_db` |
| **後台維護** | `POST/PATCH /api/admin/classrooms/` | 新增/修改/停用教室與設定固定設備 | `admin_db` |
| | `GET/POST/PATCH /api/admin/users/` | 使用者清單、新增與編輯權限 | `admin_db` |
| | `GET /api/admin/notifications/` | 系統通知（模擬 Email）寄送紀錄清單 | `meta_db` |

---

## 6. 專案目錄結構

```text
DB_Final_Project/
├── .gitignore
├── .env.example
├── docker-compose.yml            # MySQL 8.0 + Django + React Vite
├── SPEC.md                       # 本規格書
├── 參考資料/                      # 原始參考文件（唯讀保留）
├── db/
│   └── init/
│       ├── 01_classroom_db.sql   # DBA 原始腳本（不修改）
│       └── 02_docker_users.sql   # Docker 跨容器使用者與角色綁定
├── backend/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── manage.py
│   ├── config/                   # settings.py（雙連線）、urls.py、db_router.py
│   └── bookings/                 # models.py (managed=False)、serializers.py、views.py、services.py、exceptions.py
└── frontend/
    ├── Dockerfile
    ├── package.json
    ├── index.html                # 載入 Noto Sans TC & Roboto
    ├── tailwind.config.js        # NYCU 品牌色與字型 Token
    └── src/
        ├── api/                  # Axios Client + JWT 攔截器
        ├── context/              # AuthContext（模擬 SSO 與快速切換身分）
        ├── components/           # Layout、NYCULogo、WeeklyCalendar、StatusBadge、Toast
        └── pages/                # Login、Classrooms、ClassroomDetail、Apply、MyApplications、Admin/*
```

---

## 7. 分階段開發與驗收計畫

- **Phase 1：專案初始化與資料庫串通（基礎骨架）**
  - `git init`、`.gitignore`、`docker-compose.yml`、`db/init/01_classroom_db.sql` + `02_docker_users.sql`
  - 建立 Django + DRF 專案、雙資料庫連線（`default` / `admin_db`）與 `managed = False` Models
  - 撰寫自動化驗證腳本，確認 8 張表筆數、4 個 View、`sp_apply` / `sp_approve` / `sp_reject` 及 BR6–BR15 攔截皆在 Django 內正常運作
- **Phase 2：師生前台（模組 A–D）**
  - 完成前台 API 與 React 介面（依循 NYCU 品牌識別手冊）：模擬 SSO 登入、教室搜尋與設備篩選、週行事曆分色檢視、借用申請與預覽、我的申請／教師負責申請、修改與取消
- **Phase 3：管理者後台（模組 E–J）**
  - 完成後台 API 與 React 介面：待審核准/駁回、全部借用紀錄查詢、管理者代借／校外借用／課表匯入、教室與設備維護（含停用教室）、使用者管理、模擬 Email 通知紀錄
- **Phase 4：端對端驗證與期末報告素材**
  - 以瀏覽器走完所有角色與商業規則（BR6–BR17）端對端測試
  - 產出第 6 章報告所需的系統架構圖與高解析度功能畫面截圖
