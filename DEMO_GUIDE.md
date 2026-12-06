# 國立陽明交通大學高雄校區教室場地借用管理系統 — 期末報告第 6 章素材與 Demo 指南

本文件整合 **第 6 章「應用系統」** 簡報／書面報告素材、每個畫面對應的底層 SQL 與資料庫物件、5 分鐘現場 Demo 劇本，以及模擬教授／助教技術 QA 10 題。

---

## 1. 系統啟動與 Demo 前一鍵還原

### 一般啟動
```bash
docker compose up -d
```
- **前端系統**：http://localhost:5173
- **後端 API 健康檢查（雙連線驗證）**：http://localhost:8000/api/health/
- **MySQL 8.0（本機工具如 Workbench 連線）**：`127.0.0.1:3307`（資料庫 `CLASSROOM_DB`）

### Demo 前重置為乾淨的 DBA 原始測試資料（推薦上台前執行）
```bash
docker compose down -v && docker compose up -d
```
> 此指令會清空 `mysql_data` Volume 並重新載入 `01_classroom_db.sql` 與 `02_docker_users.sh`，還原成 3 筆待審（#22–#24）、KB303 停用、362 筆原始時段。

### 自動化驗證指令
```bash
docker compose exec -T backend python manage.py verify_phase1
```

### 公開展示模式（單一入口 Nginx + Cloudflare Quick Tunnel）
```bash
# 啟動公開展示模式（本機單一入口 http://localhost:8080 + 隨機 HTTPS 公開網址）
docker compose -f docker-compose.yml -f docker-compose.public.yml up -d --build

# 取得本次公開網址（https://xxxx.trycloudflare.com）
docker compose -f docker-compose.yml -f docker-compose.public.yml logs tunnel | grep trycloudflare.com

# 關閉公開外網入口（保留本機開發環境）
docker compose -f docker-compose.yml -f docker-compose.public.yml rm -sf tunnel nginx
```

---

## 2. 第 6 章簡報素材（對應 PPT 6.1 與 6.2）

### 6.1 系統架構圖（可直接複製 Mermaid 匯出 PNG 貼進 PPT 第 31 頁）

```mermaid
flowchart LR
  subgraph FE["Presentation Layer\nReact 18 + Vite + Tailwind CSS (:5173)\n依循 NYCU 品牌識別規範 (#0033A0)"]
    Portal["師生前台 (A–D)\n模擬 SSO / 教室篩選 / 週行事曆 / 借用申請"]
    AdminUI["管理者後台 (E–J)\n待審審核 / 全部紀錄 / 代借與課表匯入 / 維護"]
  end

  subgraph BE["Application Layer\nDjango 5.1 + DRF + PyMySQL (:8000)"]
    JWT["JWT 身分驗證與角色授權 (BR17)"]
    ORM["Django ORM (managed = False)\n完整映射 8 張 3NF 資料表 + 4 個 View"]
    SP["Stored Procedure 呼叫層\nsp_apply / sp_approve / sp_reject"]
    Err["MySQL Error 1644 攔截器\nBR6–BR15 轉譯友善中文提示"]
    Mail["通知服務 (BR16)\n查 V_NOTIFY_CONTACTS + 寫入寄信紀錄"]
  end

  subgraph DB["Data Layer — Docker MySQL 8.0 (CLASSROOM_DB)"]
    U1["連線 default\napp_applicant (r_applicant)"]
    U2["連線 admin_db\napp_admin (r_admin)"]
    MySQL[("8 張 3NF 資料表\nCHECK / FK / Trigger / SP / 4 Views")]
  end

  subgraph Meta["輔助紀錄 (SQLite meta_db)"]
    Log[("NOTIFICATION_LOG\n模擬 Email 通知紀錄")]
  end

  Portal -->|REST + JWT| JWT
  AdminUI -->|REST + JWT| JWT
  JWT --> ORM & SP & Mail
  ORM & SP -->|師生操作| U1 --> MySQL
  ORM & SP -->|管理者操作| U2 --> MySQL
  MySQL -.->|SQLSTATE 45000 / 1644| Err
  Mail --> Log
```

### 6.2 主要功能畫面截圖清單（`docs/screenshots/`，1280×800）

| 檔案名稱 | 對應功能模組 | 建議放入 PPT 頁面 |
| --- | --- | --- |
| `docs/screenshots/01_login_sso.png` | A. 模擬 NYCU SSO 登入與 Demo 身分快速切換 | 6.2 主要功能畫面（1/2）左 |
| `docs/screenshots/02_classrooms_filter.png` | B. 教室列表、人數／日期節次／固定設備多條件篩選 | 6.2 主要功能畫面（1/2）右 |
| `docs/screenshots/03_weekly_calendar.png` | B.6 週行事曆分色檢視（`V_OCCUPIED`） | 6.2 主要功能畫面（2/2）左 |
| `docs/screenshots/04_apply_br11_trigger.png` | C. 借用申請、送出前預覽與 MySQL Trigger Error 1644 攔截 | 6.2 主要功能畫面（2/2）右（亮點！） |
| `docs/screenshots/05_my_applications.png` | D. 我的申請紀錄、審核進度與修改（BR15）／取消（BR10） | 補充畫面／書面報告 |
| `docs/screenshots/06_admin_review.png` | E. 管理者待審清單（`V_PENDING`）與核准／駁回（`sp_approve` / `sp_reject`） | 補充畫面／書面報告 |
| `docs/screenshots/07_admin_classrooms.png` | H. 管理者教室與固定設備維護（含一鍵停用測試 BR11） | 補充畫面／書面報告 |

---

## 3. 畫面操作與底層資料庫（SQL / View / SP / Trigger）對照表

| 前端畫面與操作 | 後端 API | MySQL 連線 | 觸發的資料表 / View / SP / Trigger |
| --- | --- | --- | --- |
| 模擬 SSO 登入 / 切換身分 | `POST /api/auth/login/` | `default` | `SELECT * FROM APP_USER WHERE user_id = %s` |
| 教室列表＋設備 AND 篩選＋空檔查詢 | `GET /api/classrooms/` | `default` | `CLASSROOM JOIN BUILDING`、`CLASSROOM_EQUIPMENT`、`V_OCCUPIED` |
| 週行事曆檢視 | `GET /api/calendar/` | `default` | `SELECT * FROM V_OCCUPIED WHERE room_id = %s AND use_date BETWEEN ...` |
| 師生送出借用申請 | `POST /api/applications/` | `default` | `CALL sp_apply(...)` → 單一 Transaction 寫入 `APPLICATION` + `BOOKING_SLOT`，觸發 `trg_app_before_insert` (BR12/BR13) 與 `trg_slot_before_insert` → `sp_check_slot` (BR6/BR7/BR10/BR11) |
| 我的申請 / 教師負責清單 | `GET /api/applications/my/` | `default` | `SELECT * FROM V_MY_APPLICATIONS WHERE applicant_id = %s`（或 `advisor_id = %s`，BR17） |
| 申請人修改已核准時段 | `PATCH /api/applications/{id}/` | `default` | `UPDATE BOOKING_SLOT` → `trg_slot_before_update` (BR10 24h, BR6/7/11) + `trg_slot_after_update` (**BR15 自動退回待審**) |
| 申請人取消申請 | `POST /api/applications/{id}/cancel/` | `default` | `UPDATE APPLICATION SET status='取消'` → `trg_app_before_update` (BR8, BR10 24h) + 查 `V_NOTIFY_CONTACTS` 寫入通知 |
| 管理者查看待審清單 | `GET /api/admin/pending/` | `admin_db` | `SELECT * FROM V_PENDING` |
| 管理者核准申請 | `POST /api/admin/applications/{id}/approve/` | `admin_db` | `CALL sp_approve(...)`（`START TRANSACTION` + `FOR UPDATE` 行鎖防併發重複核准）+ `V_NOTIFY_CONTACTS` |
| 管理者駁回申請 | `POST /api/admin/applications/{id}/reject/` | `admin_db` | `CALL sp_reject(...)`（`CHECK (status <> '駁回' OR review_note IS NOT NULL)`）+ `V_NOTIFY_CONTACTS` |
| 管理者異動 / 取消已核准申請 | `PATCH / POST /api/admin/applications/{id}/` | `admin_db` | `fn_is_admin_session() = 1` → 豁免 BR10（24h）與 BR15（維持核准不退審） |
| 管理者登錄校外借用 / 課表匯入 | `POST /api/admin/bookings/outside\|import-schedule/` | `admin_db` | `INSERT INTO APPLICATION` → `trg_app_before_insert` (**BR13 驗證管理者並自動設為核准**) |
| 管理者停用教室 / 維護設備 | `PATCH /api/admin/classrooms/{id}/` | `admin_db` | `UPDATE CLASSROOM SET status='停用'`（BR11）+ `CLASSROOM_EQUIPMENT` |

---

## 4. 5 分鐘期末 Live Demo 黃金劇本

1. **開場展示登入與品牌設計（30 秒）**：
   - 在 `/login` 展示 NYCU 品牌色（群青 `#0033A0`）模擬 SSO 登入頁，點擊學生 **王小明（313510001）** 快速登入。
2. **多條件篩選與週行事曆（1 分鐘）**：
   - 在 `/classrooms` 勾選固定設備「視訊會議設備」＋「攝影機」，即時篩出 `KB302 研討室`（展現 M:N 橋接表 `CLASSROOM_EQUIPMENT` 查詢）。
   - 切至 `/calendar` 選擇 `KB201`，展示 `V_OCCUPIED` 週課表分色（上課佔用、一般借用、待審），並直接點擊空白時段跳轉申請頁。
3. **展示資料庫商業規則即時把關（1.5 分鐘，最吸睛！）**：
   - 故意選擇停用教室（`KB303`）送出申請 → 畫面立刻跳出紅色 **`[BR11]`** 提示與 `MySQL Error 1644: BR11: classroom is closed`。
   - 改選可用教室 `KB302`、日期選明天後兩天、節次 3–4、填寫活動名稱與負責教授 `陳建志 (T001)` 送出 → 成功透過 `sp_apply` 建立待審單，跳轉至 `/my-applications`。
4. **切換教師與管理者審核（1.5 分鐘）**：
   - 右上角「切換 Demo 身分」切至教師 **陳建志（T001）** → 點「我負責的申請」，展示教師看得到剛才王小明送出的申請（BR17）。
   - 再切至管理者 **張雅婷（A001）** → 側邊欄自動顯示「管理者後台（`app_admin`）」。
   - 進「申請審核管理」點擊 **核准**（呼叫 `sp_approve` 含 `FOR UPDATE` 行鎖）→ 進「系統通知紀錄」展示自動查詢 `V_NOTIFY_CONTACTS` 寄給學生與指導教授的模擬 Email（BR16）。
5. **收尾亮點（30 秒）**：
   - 簡短展示「代借與課表匯入（FR12）」與「教室與設備維護（一鍵停用 BR11）」，強調前後端完全透過 `app_applicant` / `app_admin` 雙連線達成資料庫層最小權限隔離。

---

## 5. 模擬教授／助教技術 QA 精選 10 題

1. **Q：你們用 Django ORM，那原本 DBA 寫的 SQL、Trigger 和 Stored Procedure 還有用到嗎？**  
   **A**：100% 保留並實際執行！我們所有對應 `CLASSROOM_DB` 的 Django Model 都設為 `managed = False`，完全不讓 Django Migration 改動 DBA 的 8 張表與 4 個 View。所有申請、核准、駁回都透過 `cursor.execute("CALL sp_apply/sp_approve/sp_reject(...)")` 直接呼叫 DBA 的 Stored Procedure，所有商業規則 BR6–BR15 也是由 MySQL Trigger 擋下後回傳 Error `1644`，再由後端轉譯顯示於前端。

2. **Q：系統如何防止 SQL Injection？**  
   **A**：Django ORM 查詢與 `cursor.execute("CALL sp_apply(%s, ...)", [...])` 全部使用 Parameterized Query（參數化查詢），使用者輸入皆透過驅動程式（PyMySQL）綁定參數，不會直接做字串拼接。

3. **Q：如何防止兩位管理者同時審核同一時段的兩張申請單造成重複借用（Race Condition）？**  
   **A**：核准時呼叫 DBA 寫的 `sp_approve`，裡面包在 `START TRANSACTION ... COMMIT` 交易中，先以 `SELECT ... FOR UPDATE` 鎖住該筆 `APPLICATION` 及同時段所有有效 `BOOKING_SLOT`，第二位管理者會等待鎖釋放後重新檢查衝突數 `v_clash`，若衝突即 `SIGNAL SQLSTATE '45000'` 並 `ROLLBACK`。

4. **Q：為什麼要設定 `default` 和 `admin_db` 兩個 MySQL 連線，而不共用一個帳號？**  
   **A**：為了實現**資料庫層的最小權限原則（Least Privilege）**與配合 `fn_is_admin_session()`。一般師生連線使用 `app_applicant`（`r_applicant` 角色），MySQL 本身就禁止其執行 `sp_approve`、修改教室或刪除資料；只有管理者後台 API 才使用 `app_admin`（`r_admin`），此時 `fn_is_admin_session()` 回傳 `1`，才豁免 BR10（30 天／24 小時限制）與 BR15。

5. **Q：如果前端繞過表單驗證，直接打 API 送出人數超過教室容量或學生沒填負責教授的申請會怎樣？**  
   **A**：前端預覽只做 UX 友善提示，真正的資料完整性由資料庫層保證。即使直接用 Postman/curl 打 API，MySQL 的 `trg_app_before_insert`（BR12）與 `sp_check_slot`（BR7）仍會強制 `SIGNAL SQLSTATE '45000'` 回傳 Error `1644`，並透過 `EXIT HANDLER` 整筆交易 `ROLLBACK`，不會留下孤兒資料。

6. **Q：為什麼 `BOOKING_SLOT` 不直接對 `(room_id, use_date, period_id)` 加 `UNIQUE` 來防重複借用？**  
   **A**：因為資料表需保留已「駁回」與「取消」的歷史申請紀錄供日後查詢稽核。如果直接加 `UNIQUE`，同一個時段只要曾被取消過一次就不能再被別人借了。所以改用 Trigger（`sp_check_slot`）只比對 `status IN ('待審', '核准')` 的有效佔用，搭配 `sp_approve` 的 `FOR UPDATE` 行鎖確保並行安全。

7. **Q：學生修改「已核准」申請單的教室或節次時，系統會發生什麼事？**  
   **A**：後端在 `default`（`app_applicant`）連線執行 `UPDATE BOOKING_SLOT`，先觸發 `trg_slot_before_update` 檢查是否在使用前 24 小時內（BR10）及新時段是否衝突／停用／超容（BR6/7/11），通過後由 `trg_slot_after_update` 設 `@br15_slot_changed = 1` 並自動把 `APPLICATION.status` 改回 `待審`（BR15），清空原審核資訊。如果是管理者透過後台（`app_admin`）異動，則 `fn_is_admin_session()` 為真，不退回待審。

8. **Q：為什麼 `NOTIFICATION_LOG`（Email 通知紀錄）放在獨立的 SQLite（`meta_db`），不直接加一張表進 `CLASSROOM_DB`？**  
   **A**：因為第 4、5 章已定稿 `CLASSROOM_DB` 為嚴謹的 8 張 3NF 核心表與 4 個 View（包含提供收件人 Email 的 `V_NOTIFY_CONTACTS`）。透過 Django `DatabaseRouter` 將系統輔助的模擬寄信日誌隔離到 `meta_db`，既完整展示 Functional Map 模組 J 與 BR16，又保證核心資料庫 100% 乾淨符合文件規格。

9. **Q：`CLASSROOM_EQUIPMENT` 是複合主鍵 `(room_id, equip_id)`，Django ORM 怎麼處理？**  
   **A**：在 `models.py` 映射 `managed = False` 與 `unique_together = (("room", "equip"),)` 供查詢關聯使用；管理者後台更新教室設備配置時，皆在 `transaction.atomic(using="admin_db")` 內以 `room_id` 條件批次更新，避免單一主鍵假設造成誤更新。

10. **Q：`APP_USER` 沒有密碼欄位，正式上線時登入怎麼做？**  
    **A**：依規格書（FR1），正式環境對接學校單一入口（NYCU Portal SSO / OAuth2 / SAML），由校方驗證身分後回傳學號或教職員工編號，系統再以 `user_id` 對應 `APP_USER.user_type` 核發 JWT 與權限。Demo 階段提供模擬 SSO 登入與快速切換身分，方便展示三種角色的權限差異。
