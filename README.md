# 國立陽明交通大學高雄校區校屬教學館｜教室場地借用管理系統

資料庫管理期末專題（`DB_Final_Project`）。本系統以 **Docker Compose** 封裝，組員不需要在本機安裝 MySQL、Python 或 Node.js，只要安裝 **Docker Desktop** 即可一鍵啟動完整前後端與資料庫。

- **資料庫**：MySQL 8.0（100% 載入 `db/init/01_classroom_db.sql`：8 張 3NF 資料表、CHECK/FK 約束、5 個 Trigger、4 個 Stored Procedure/Function、4 個 View 與角色權限隔離）
- **後端**：Python 3.12 + Django 5.1 + DRF + PyMySQL（雙連線 `app_applicant` / `app_admin`、`managed = False`）
- **前端**：React 18 + Vite + TypeScript + Tailwind CSS（依循《交大品牌識別手冊》群青 `#0033A0` 視覺規範）

---

## 1. 事前準備

請先確認電腦已安裝：
1. **Git**
2. **Docker Desktop**（安裝後請先打開 Docker Desktop，確認左下角顯示 Engine Running）

---

## 2. 快速啟動（從 GitHub Clone 到打開網頁）

### 步驟 1：下載專案
```bash
git clone https://github.com/laurentlin17/DB_Final_Project.git
cd DB_Final_Project
```

### 步驟 2：建立環境變數檔 `.env`（必做）
為了不將密碼上傳至 GitHub，`.env` 未納入版控，請先從範本複製一份：

- **macOS / Linux**：
  ```bash
  cp .env.example .env
  ```
- **Windows（PowerShell / CMD）**：
  ```powershell
  copy .env.example .env
  ```

### 步驟 3：啟動 Docker 容器
```bash
docker compose up -d --build
```
> 第一次啟動會下載 MySQL 8.0 映像檔、建置前後端並自動匯入 `01_classroom_db.sql` 測試資料，約需 **1～2 分鐘**。

可用以下指令確認三個容器都已啟動（`nycu_classroom_db` 顯示 `healthy`）：
```bash
docker compose ps
```

---

## 3. 打開瀏覽器操作系統

容器啟動完成後，打開瀏覽器進入：

- **系統主畫面（前端）**：http://localhost:5173
- **後端 API 健康檢查（可驗證雙連線狀態）**：http://localhost:8000/api/health/

### 測試帳號與預設密碼
所有內建測試帳號（`APP_USER`）的預設初始密碼皆為 **`nycu1234`**（登入頁下方有提供學生／教師一鍵填入，管理者請手動輸入）：

| 身分 | 帳號（`user_id`） | 姓名 | 預設密碼 | 註冊 Email（忘記重設密碼用） |
| --- | --- | --- | --- | --- |
| **學生** | `313510001` | 王小明 | `nycu1234` | `xm.wang@nycu.edu.tw` |
| **教師** | `T001` | 陳建志 | `nycu1234` | `t001@nycu.edu.tw` |
| **管理者** | `A001` | 張雅婷 | `nycu1234` | `a001@nycu.edu.tw` |

> 其他測試帳號（`313510002`–`314510006`、`T002`–`T004`、`A002`）皆可使用，預設密碼同樣為 `nycu1234`。

### 用 MySQL Workbench 檢視資料庫（選用）
若想直接查看容器內的 `CLASSROOM_DB` 資料表與內容，可在 MySQL Workbench 新增連線：
- **Hostname**：`127.0.0.1`
- **Port**：`3307`（刻意避開本機原本可能佔用的 `3306`）
- **Username**：`root`
- **Password**：`root_dev_password_2026`（同 `.env` 中的 `MYSQL_ROOT_PASSWORD`）
- **Default Schema**：`CLASSROOM_DB`

---

## 4. 常用維護與更新指令

```bash
# 拉取 GitHub 最新程式碼並重新套用
git pull
docker compose up -d --build

# 執行後端整合與商業規則回歸驗證（檢查雙連線、8張表、4個View、SP 與 BR6/10/11/15）
docker compose exec backend python manage.py verify_phase1

# 停止所有容器（資料庫資料會保留）
docker compose down

# 清空並還原回最初乾淨的 DBA 測試資料（Demo 上台前推薦執行）
docker compose down -v && docker compose up -d
```

### 公開展示模式（產生臨時 HTTPS 網址給外部手機／教授連線）
```bash
# 啟動 Nginx 單一入口（:8080）+ Cloudflare Quick Tunnel
docker compose -f docker-compose.yml -f docker-compose.public.yml up -d --build

# 取得公開網址（https://xxxx.trycloudflare.com）
docker compose -f docker-compose.yml -f docker-compose.public.yml logs tunnel | grep trycloudflare.com

# 用完立刻關閉外網入口（保留本機開發環境）
docker compose -f docker-compose.yml -f docker-compose.public.yml rm -sf tunnel nginx
```

---

## 5. 常見問題排解（Troubleshooting）

1. **執行 `docker compose` 失敗並顯示 `Cannot connect to the Docker daemon`**
   - 請先打開電腦上的 **Docker Desktop** 應用程式，等它完全啟動後再重試。
2. **MySQL 啟動失敗或報環境變數為空**
   - 請確認是否已執行步驟 2：`cp .env.example .env`（檔案必須命名為 `.env` 且放在專案根目錄）。
3. **開啟 `http://localhost:5173` 出現白畫面或無法連線後端**
   - 第一次啟動 MySQL 初始化約需 1 分鐘，請稍等片刻再用 `docker compose ps` 確認 `nycu_classroom_db` 變為 `healthy`，並可執行 `docker compose logs backend` 查看後端啟動進度。
4. **埠號被佔用（`port is already allocated`）**
   - 本專案預設使用本機的 `5173`（前端）、`8000`（後端）、`3307`（MySQL）。若 `3307` 仍與電腦其他服務衝突，可修改 `.env` 中的 `MYSQL_HOST_PORT` 後重新 `docker compose up -d`。

---

## 6. 專案重要文件與目錄

- `SPEC.md`：系統架構、資料庫映射、API 與 NYCU 品牌設計規格書
- `DEMO_GUIDE.md`：第 6 章報告素材、SQL/Trigger 對照表、5 分鐘 Demo 劇本與模擬 QA
- `docs/`：系統架構圖與第 6 章功能畫面截圖（`docs/screenshots/`）
- `db/init/`：MySQL 初始化腳本（`01_classroom_db.sql` 與 `02_docker_users.sh`）
- `backend/`：Django + DRF 後端專案
- `frontend/`：React + Vite + Tailwind 前端專案
