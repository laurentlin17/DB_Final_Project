# 系統架構圖（第 6 章 6.1 系統架構）

本目錄提供**兩種視角**的系統架構圖，皆為 16:9 高解析度（3200×1800），可依簡報／報告場合選用：

1. **使用者與子系統互動視角（推薦放簡報主頁，外行人一眼看懂）**：
   - 圖片：`docs/system_architecture_user_view.png`
   - 向量原檔：`docs/system_architecture_user_view.svg`
2. **技術分層與實作視角（適合技術附錄／教授提問對照）**：
   - 圖片：`docs/system_architecture.png`
   - 向量原檔：`docs/system_architecture.svg`

---

## 版本一：使用者與子系統互動視角（Mermaid 原始碼）

```mermaid
flowchart LR
  subgraph U["1. 誰來使用系統？"]
    S["學生\n查空教室・看週課表\n指定教授申請・異動"]
    T["教師\n借用免填教授\n檢視學生申請・收通知"]
    A["管理者（系辦／籌備處）\n審核・代借・校外借用\nCSV 匯入課表・維護場地"]
  end

  subgraph SUB["2. 四大業務子系統"]
    S1["① 教室查詢與週行事曆\n依日期／人數／固定設備查空檔\n即時整合三類佔用產出四色週課表"]
    S2["② 借用申請、修改與取消\n送出前預覽・15 分鐘防呆\n自動檢查規則，違規即時退回"]
    S3["③ 線上審核與自動通知\n待審清單標示逾期\n核准鎖定防撞期＋自動寄信"]
    S4["④ 場地、課表與帳號維護\nCSV 整批匯入課表・校外借用\n停用教室・帳號與重設密碼"]
  end

  subgraph DATA["3. 底層資料庫與自動防護網"]
    DB[("核心資料庫 MySQL 8.0\n一般借用通道 vs 管理者通道\n場地設備・人員・申請時段・即時視圖(View)\n自動規則把關(Trigger)＋併發鎖定(Transaction)")]
    AUX[("獨立輔助紀錄區\n密碼單向加密庫\n系統通知寄信紀錄")]
  end

  S & T --> S1 & S2
  A --> S3 & S4
  S1 <-->|"查空檔與週課表"| DB
  S2 <-->|"寫申請＋規則檢查"| DB
  S3 <-->|"鎖定核准＋查信箱"| DB
  S3 -->|"留存通知紀錄"| AUX
  S4 <-->|"維護場地／批次入庫"| DB
  S4 <-->|"管理與重設密碼"| AUX
```

---

## 版本二：技術分層與實作視角（Mermaid 原始碼）

```mermaid
flowchart LR
  subgraph U["1. 使用者角色"]
    S["學生\n查空教室・週課表\n指定教授申請・異動"]
    T["教師\n借用教室・免指定教授\n查看負責之學生申請"]
    A["管理者（系辦／籌備處）\n審核・代借・校外借用\nCSV 匯入・教室維護"]
  end

  subgraph FE["2. 展示層 Frontend (React 18 + TypeScript + Tailwind)"]
    FP["師生前台（模組 A–D）\n帳密登入・多條件篩選\n週行事曆・預覽申請・15分鐘防呆"]
    AP["管理者後台（模組 E–J）\n待審與逾期警示・強制異動\nCSV 批次課表・教室與權限維護"]
  end

  subgraph BE["3. 應用層 Backend (Django 5.1 + DRF + PyMySQL)"]
    AUTH["身分驗證與授權 (BR17)\nPBKDF2 雜湊 + JWT"]
    ORM["Django ORM (managed=False)\n原子交易 Rollback・防 SQLi"]
    SP["Stored Procedure 呼叫\nsp_apply / sp_approve / sp_reject"]
    ERR["Error 1644 轉譯 + BR16 通知"]
  end

  subgraph DB["4. 資料層 Data"]
    subgraph MYSQL["MySQL 8.0 (CLASSROOM_DB · 100% DBA 結構)"]
      C1["app_applicant\n(r_applicant 最小權限)"]
      C2["app_admin\n(r_admin 審核豁免)"]
      T8["8 張 3NF 資料表\n5 Triggers · 4 Routines · 4 Views\n(BR6–BR15 強制把關 + FOR UPDATE 行鎖)"]
      C1 --> T8
      C2 --> T8
    end
    META[("SQLite 3 (meta_db)\nUSER_CREDENTIAL\nNOTIFICATION_LOG")]
  end

  S & T --> FP
  A --> AP
  FP <-->|"REST API (JSON + JWT)"| BE
  AP <-->|"REST API (JSON / CSV)"| BE
  BE -->|"default"| C1
  BE -->|"admin_db"| C2
  T8 -.->|"Error 1644 (BR6–BR15)"| ERR
  BE -->|"meta_db"| META
```


---

## 直式版本一：使用者與子系統互動視角（`flowchart TD`，適合 Word 直式頁面）

```mermaid
flowchart TD
  subgraph U["1. 誰來使用系統？"]
    direction LR
    S["學生\n查空教室・看週課表\n指定教授申請・異動"]
    T["教師\n借用免填教授\n檢視學生申請・收通知"]
    A["管理者（系辦／籌備處）\n審核・代借・校外借用\nCSV 匯入課表・維護場地"]
  end

  subgraph SUB["2. 四大業務子系統（使用者操作 ↔ 系統即時處理）"]
    direction LR
    S1["① 教室查詢與週行事曆\n依日期／人數／固定設備查空檔\n即時整合三類佔用產出四色週課表"]
    S2["② 借用申請、修改與取消\n送出前預覽・15 分鐘防呆\n自動檢查規則，違規即時退回"]
    S3["③ 線上審核與自動通知\n待審清單標示逾期\n核准鎖定防撞期＋自動寄信"]
    S4["④ 場地、課表與帳號維護\nCSV 整批匯入課表・校外借用\n停用教室・帳號與重設密碼"]
  end

  subgraph DATA["3. 底層資料庫與自動防護網"]
    direction LR
    DB[("核心資料庫 MySQL 8.0\n一般借用通道 vs 管理者通道\n場地設備・人員・申請時段・即時視圖 (View)\n自動規則把關 (Trigger)＋併發鎖定 (Transaction)")]
    AUX[("獨立輔助紀錄區\n密碼單向加密庫\n系統通知寄信紀錄")]
  end

  S --> S1
  S --> S2
  T --> S1
  T --> S2
  A --> S3
  A --> S4

  S1 <-->|"查空檔與週課表"| DB
  S2 <-->|"寫申請＋規則檢查"| DB
  S3 <-->|"鎖定核准＋查信箱"| DB
  S3 -->|"留存通知紀錄"| AUX
  S4 <-->|"維護場地／批次入庫"| DB
  S4 <-->|"管理與重設密碼"| AUX
```

---

## 直式版本二：技術分層與實作視角（`flowchart TD`，適合 Word 直式頁面）

```mermaid
flowchart TD
  subgraph U["1. 使用者角色 (Users)"]
    direction LR
    S["學生\n一般借用人"]
    T["教師\n授課／指導教授"]
    A["管理者\n系辦／籌備處"]
  end

  subgraph FE["2. 展示層 Frontend (React 18 + TypeScript + Vite + Tailwind CSS)"]
    direction LR
    FP["師生前台（模組 A–D）\n帳密登入・教室多條件篩選\n週行事曆・預覽申請・15 分鐘防呆"]
    AP["管理者後台（模組 E–J）\n待審與逾期警示・強制異動\nCSV 批次課表・教室與權限維護"]
  end

  subgraph BE["3. 應用層 Backend (Python 3.12 + Django 5.1 + DRF + PyMySQL)"]
    direction LR
    AUTH["身分驗證與授權 (BR17)\nPBKDF2 雜湊 + JWT"]
    ORM["Django ORM (managed=False)\n原子交易 Rollback・防 SQLi"]
    SP["Stored Procedure 呼叫\nsp_apply / sp_approve / sp_reject"]
    ERR["Error 1644 轉譯\n＋ BR16 自動通知服務"]
  end

  subgraph DB["4. 資料層 Data (Docker Compose 容器化)"]
    direction LR
    subgraph MYSQL["MySQL 8.0 (CLASSROOM_DB · 100% DBA 結構)"]
      direction TB
      C1["app_applicant (r_applicant 最小權限)"]
      C2["app_admin (r_admin 審核豁免)"]
      T8["8 張 3NF 資料表 · 4 個 Views\n5 Triggers · 4 Routines\n(BR6–BR15 把關 + FOR UPDATE 行鎖)"]
      C1 --> T8
      C2 --> T8
    end
    META[("SQLite 3 (meta_db)\nUSER_CREDENTIAL\nNOTIFICATION_LOG")]
  end

  S --> FP
  T --> FP
  A --> AP
  FP <-->|"REST API (JSON + JWT)"| BE
  AP <-->|"REST API (JSON / CSV)"| BE
  BE -->|"default"| C1
  BE -->|"admin_db"| C2
  T8 -.->|"Error 1644 (BR6–BR15)"| ERR
  BE -->|"meta_db"| META
```
