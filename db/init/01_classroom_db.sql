-- Classroom booking system, NYCU Kaohsiung campus (MySQL 8)
-- Open with File > Open SQL Script in Workbench

DROP DATABASE IF EXISTS CLASSROOM_DB;
CREATE DATABASE CLASSROOM_DB CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE CLASSROOM_DB;
SET NAMES utf8mb4;
SET SQL_SAFE_UPDATES = 0;

-- 1. Tables

CREATE TABLE BUILDING (
  building_id    VARCHAR(5)   NOT NULL,
  building_name  VARCHAR(30)  NOT NULL,
  address        VARCHAR(100),
  PRIMARY KEY (building_id)
);

-- BR14 fixed equipment only, not lent out
CREATE TABLE EQUIPMENT (
  equip_id     INT          NOT NULL AUTO_INCREMENT,
  equip_name   VARCHAR(30)  NOT NULL UNIQUE,
  PRIMARY KEY (equip_id)
);

CREATE TABLE APP_USER (
  user_id    VARCHAR(10)  NOT NULL,
  name       VARCHAR(30)  NOT NULL,
  email      VARCHAR(60)  NOT NULL UNIQUE,
  phone      VARCHAR(15),
  dept       VARCHAR(30)  NOT NULL,
  user_type  VARCHAR(5)   NOT NULL CHECK (user_type IN ('學生','教師','管理者')),
  PRIMARY KEY (user_id),
  CHECK (email LIKE '%_@_%._%')
);

-- BR5
CREATE TABLE PERIOD (
  period_id   INT   NOT NULL CHECK (period_id BETWEEN 1 AND 14),
  start_time  TIME  NOT NULL CHECK (start_time BETWEEN '07:00' AND '21:00'),
  end_time    TIME  NOT NULL,
  PRIMARY KEY (period_id),
  CHECK (end_time > start_time)
);

-- BR1
CREATE TABLE CLASSROOM (
  room_id      VARCHAR(10)  NOT NULL,
  building_id  VARCHAR(5)   NOT NULL,
  room_name    VARCHAR(30)  NOT NULL,
  capacity     INT          NOT NULL CHECK (capacity BETWEEN 1 AND 500),
  room_type    VARCHAR(10)  NOT NULL CHECK (room_type IN ('一般','電腦','實驗','會議')),
  status       VARCHAR(10)  NOT NULL DEFAULT '可用' CHECK (status IN ('可用','停用')),
  PRIMARY KEY (room_id),
  FOREIGN KEY (building_id) REFERENCES BUILDING(building_id) ON UPDATE CASCADE
);

-- BR2
CREATE TABLE CLASSROOM_EQUIPMENT (
  room_id   VARCHAR(10)  NOT NULL,
  equip_id  INT          NOT NULL,
  quantity  SMALLINT     NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 99),
  PRIMARY KEY (room_id, equip_id),
  FOREIGN KEY (room_id)  REFERENCES CLASSROOM(room_id) ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY (equip_id) REFERENCES EQUIPMENT(equip_id)
);

-- BR3, BR8, BR9, BR12, BR13
CREATE TABLE APPLICATION (
  app_id        INT           NOT NULL AUTO_INCREMENT,
  app_type      VARCHAR(5)    NOT NULL DEFAULT '一般借用'
                CHECK (app_type IN ('一般借用','上課佔用','校外借用')),
  applicant_id  VARCHAR(10)   NOT NULL,
  advisor_id    VARCHAR(10),
  approver_id   VARCHAR(10),
  event_name    VARCHAR(50)   NOT NULL,
  org_name      VARCHAR(50),
  attendees     SMALLINT      NOT NULL CHECK (attendees BETWEEN 1 AND 500),
  note          VARCHAR(200),
  status        VARCHAR(5)    NOT NULL DEFAULT '待審'
                CHECK (status IN ('待審','核准','駁回','取消')),
  apply_time    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  review_time   DATETIME,
  review_note   VARCHAR(200),
  PRIMARY KEY (app_id),
  FOREIGN KEY (applicant_id) REFERENCES APP_USER(user_id),
  FOREIGN KEY (advisor_id)   REFERENCES APP_USER(user_id),
  FOREIGN KEY (approver_id)  REFERENCES APP_USER(user_id),
  -- BR9
  CHECK (status NOT IN ('核准','駁回') OR (approver_id IS NOT NULL AND review_time IS NOT NULL)),
  -- reject needs a reason
  CHECK (status <> '駁回' OR review_note IS NOT NULL),
  CHECK (review_time IS NULL OR review_time >= apply_time),
  -- BR13
  CHECK (app_type <> '校外借用' OR org_name IS NOT NULL),
  CHECK (advisor_id IS NULL OR advisor_id <> applicant_id),
  INDEX idx_app_status (status),
  INDEX idx_app_applicant (applicant_id)
);

-- BR4
CREATE TABLE BOOKING_SLOT (
  slot_id    INT          NOT NULL AUTO_INCREMENT,
  app_id     INT          NOT NULL,
  room_id    VARCHAR(10)  NOT NULL,
  use_date   DATE         NOT NULL,
  period_id  INT          NOT NULL,
  PRIMARY KEY (slot_id),
  UNIQUE (app_id, room_id, use_date, period_id),
  FOREIGN KEY (app_id)    REFERENCES APPLICATION(app_id) ON DELETE CASCADE,
  FOREIGN KEY (room_id)   REFERENCES CLASSROOM(room_id) ON UPDATE CASCADE,
  FOREIGN KEY (period_id) REFERENCES PERIOD(period_id),
  INDEX idx_room_date (room_id, use_date, period_id),
  INDEX idx_date (use_date)
);

-- 2. Functions and triggers
DELIMITER //

-- admin account is exempt from BR10
CREATE FUNCTION fn_is_admin_session()
RETURNS BOOLEAN
NOT DETERMINISTIC NO SQL
BEGIN
  RETURN SUBSTRING_INDEX(USER(), '@', 1) = 'app_admin';
END//

-- slot checks: BR11, BR7, BR10, BR6
CREATE PROCEDURE sp_check_slot(IN p_app INT, IN p_room VARCHAR(10), IN p_date DATE,
                               IN p_period INT, IN p_from DATE)
BEGIN
  DECLARE v_status    VARCHAR(5);
  DECLARE v_type      VARCHAR(5);
  DECLARE v_people    SMALLINT;
  DECLARE v_applicant VARCHAR(5);

  SELECT a.status, a.app_type, a.attendees, u.user_type
    INTO v_status, v_type, v_people, v_applicant
  FROM APPLICATION a JOIN APP_USER u ON u.user_id = a.applicant_id
  WHERE a.app_id = p_app;

  -- skip rejected / cancelled
  IF v_status IN ('待審','核准') THEN

    -- BR11
    IF (SELECT status FROM CLASSROOM WHERE room_id = p_room) = '停用' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR11: classroom is closed';
    END IF;

    -- BR7
    IF v_people > (SELECT capacity FROM CLASSROOM WHERE room_id = p_room) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR7: attendees exceed classroom capacity';
    END IF;

    -- BR10 30 days
    IF v_type = '一般借用' AND v_applicant <> '管理者' AND NOT fn_is_admin_session()
       AND (p_date < p_from OR p_date > p_from + INTERVAL 30 DAY) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR10: slot must be within the next 30 days';
    END IF;

    -- BR6
    IF EXISTS (SELECT 1 FROM BOOKING_SLOT s JOIN APPLICATION a ON a.app_id = s.app_id
               WHERE s.room_id = p_room AND s.use_date = p_date AND s.period_id = p_period
                 AND a.status IN ('待審','核准') AND a.app_id <> p_app) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR6: room already booked for that date and period';
    END IF;
  END IF;
END//

CREATE TRIGGER trg_app_before_insert
BEFORE INSERT ON APPLICATION
FOR EACH ROW
BEGIN
  DECLARE v_type VARCHAR(5);
  SELECT user_type INTO v_type FROM APP_USER WHERE user_id = NEW.applicant_id;

  -- BR12
  IF v_type = '學生' AND NEW.advisor_id IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR12: student applications need an advisor teacher';
  END IF;
  IF NEW.advisor_id IS NOT NULL AND
     (SELECT user_type FROM APP_USER WHERE user_id = NEW.advisor_id) <> '教師' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR12: the advisor must be a teacher';
  END IF;

  -- BR13 admin only, approved at once
  IF NEW.app_type IN ('上課佔用','校外借用') THEN
    IF v_type <> '管理者' THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR13: only administrators create class or outside bookings';
    END IF;
    SET NEW.status = '核准';
    SET NEW.approver_id = COALESCE(NEW.approver_id, NEW.applicant_id);
    SET NEW.review_time = COALESCE(NEW.review_time, NEW.apply_time);
  END IF;

  -- BR9
  IF NEW.approver_id IS NOT NULL AND
     (SELECT user_type FROM APP_USER WHERE user_id = NEW.approver_id) <> '管理者' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR9: the reviewer must be an administrator';
  END IF;
END//

CREATE TRIGGER trg_app_before_update
BEFORE UPDATE ON APPLICATION
FOR EACH ROW
BEGIN
  IF NEW.status <> OLD.status THEN
    -- BR8 allowed status changes; back to pending only via BR15
    IF NOT ((OLD.status = '待審' AND NEW.status IN ('核准','駁回','取消'))
         OR (OLD.status = '核准' AND NEW.status = '取消')
         OR (OLD.status = '核准' AND NEW.status = '待審' AND COALESCE(@br15_slot_changed, 0) = 1)) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR8: this status change is not allowed';
    END IF;

    IF NEW.status IN ('核准','駁回') THEN
      IF NEW.review_time IS NULL THEN SET NEW.review_time = NOW(); END IF;
      IF NEW.approver_id IS NULL OR
         (SELECT user_type FROM APP_USER WHERE user_id = NEW.approver_id) <> '管理者' THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR9: the reviewer must be an administrator';
      END IF;
    END IF;

    -- BR10 15 minutes
    IF NEW.status = '取消' AND OLD.app_type = '一般借用' AND NOT fn_is_admin_session() AND EXISTS (
         SELECT 1 FROM BOOKING_SLOT s JOIN PERIOD p ON p.period_id = s.period_id
         WHERE s.app_id = OLD.app_id
           AND TIMESTAMP(s.use_date, p.start_time) < NOW() + INTERVAL 15 MINUTE) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR10: cannot cancel within 15 minutes of use';
    END IF;
  END IF;

  -- BR7
  IF NEW.attendees > OLD.attendees AND EXISTS (
       SELECT 1 FROM BOOKING_SLOT s JOIN CLASSROOM c ON c.room_id = s.room_id
       WHERE s.app_id = OLD.app_id AND c.capacity < NEW.attendees) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR7: attendees exceed classroom capacity';
  END IF;
END//

CREATE TRIGGER trg_slot_before_insert
BEFORE INSERT ON BOOKING_SLOT
FOR EACH ROW
BEGIN
  CALL sp_check_slot(NEW.app_id, NEW.room_id, NEW.use_date, NEW.period_id,
                     (SELECT DATE(apply_time) FROM APPLICATION WHERE app_id = NEW.app_id));
END//

-- BR15 change room or time
CREATE TRIGGER trg_slot_before_update
BEFORE UPDATE ON BOOKING_SLOT
FOR EACH ROW
BEGIN
  IF NEW.app_id <> OLD.app_id THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A slot cannot move to another application';
  END IF;

  IF (NEW.room_id, NEW.use_date, NEW.period_id) <> (OLD.room_id, OLD.use_date, OLD.period_id) THEN
    IF (SELECT status FROM APPLICATION WHERE app_id = OLD.app_id) NOT IN ('待審','核准') THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR15: only pending or approved applications can be changed';
    END IF;

    -- BR10 15 minutes
    IF NOT fn_is_admin_session() AND
       TIMESTAMP(OLD.use_date, (SELECT start_time FROM PERIOD WHERE period_id = OLD.period_id))
         < NOW() + INTERVAL 15 MINUTE THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR10: cannot change a booking within 15 minutes of use';
    END IF;

    CALL sp_check_slot(OLD.app_id, NEW.room_id, NEW.use_date, NEW.period_id, CURDATE());
  END IF;
END//

-- BR15 back to pending
CREATE TRIGGER trg_slot_after_update
AFTER UPDATE ON BOOKING_SLOT
FOR EACH ROW
BEGIN
  IF (NEW.room_id, NEW.use_date, NEW.period_id) <> (OLD.room_id, OLD.use_date, OLD.period_id)
     AND NOT fn_is_admin_session() THEN
    SET @br15_slot_changed = 1;
    UPDATE APPLICATION
    SET status = '待審', approver_id = NULL, review_time = NULL, review_note = NULL
    WHERE app_id = NEW.app_id AND status = '核准';
    SET @br15_slot_changed = NULL;
  END IF;
END//

-- 3. Procedures

-- approve with row locks
CREATE PROCEDURE sp_approve(IN p_app INT, IN p_approver VARCHAR(10), IN p_note VARCHAR(200))
BEGIN
  DECLARE v_clash  INT DEFAULT 0;
  DECLARE v_status VARCHAR(5);
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  SELECT status INTO v_status FROM APPLICATION WHERE app_id = p_app FOR UPDATE;
  IF v_status IS NULL OR v_status <> '待審' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Only pending applications can be approved';
  END IF;
  SELECT COUNT(*) INTO v_clash FROM (
    SELECT o.slot_id
    FROM BOOKING_SLOT s
    JOIN BOOKING_SLOT o ON o.room_id = s.room_id AND o.use_date = s.use_date
                       AND o.period_id = s.period_id AND o.app_id <> s.app_id
    JOIN APPLICATION a  ON a.app_id = o.app_id AND a.status IN ('待審','核准')
    WHERE s.app_id = p_app
    FOR UPDATE) x;

  IF v_clash > 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'BR6: another active booking uses the same slot';
  END IF;

  UPDATE APPLICATION
  SET status = '核准', approver_id = p_approver, review_time = NOW(), review_note = p_note
  WHERE app_id = p_app;
  COMMIT;
END//

CREATE PROCEDURE sp_reject(IN p_app INT, IN p_approver VARCHAR(10), IN p_note VARCHAR(200))
BEGIN
  UPDATE APPLICATION
  SET status = '駁回', approver_id = p_approver, review_time = NOW(), review_note = p_note
  WHERE app_id = p_app;
END//

-- apply for consecutive periods in one transaction
CREATE PROCEDURE sp_apply(IN p_user VARCHAR(10), IN p_advisor VARCHAR(10),
                          IN p_event VARCHAR(50), IN p_people SMALLINT, IN p_note VARCHAR(200),
                          IN p_room VARCHAR(10), IN p_date DATE,
                          IN p_first_period INT, IN p_last_period INT,
                          OUT p_app INT)
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  INSERT INTO APPLICATION (applicant_id, advisor_id, event_name, attendees, note)
  VALUES (p_user, p_advisor, p_event, p_people, p_note);
  SET p_app = LAST_INSERT_ID();
  INSERT INTO BOOKING_SLOT (app_id, room_id, use_date, period_id)
  SELECT p_app, p_room, p_date, period_id
  FROM PERIOD WHERE period_id BETWEEN p_first_period AND p_last_period;
  COMMIT;
END//

DELIMITER ;

-- 4. Views

CREATE VIEW V_PENDING AS
SELECT a.app_id, a.apply_time, a.event_name, a.attendees, a.note,
       u.user_id AS applicant_id, u.name AS applicant, u.dept,
       t.name AS advisor,
       MIN(s.use_date) AS first_date,
       COUNT(s.slot_id) AS n_slots,
       GROUP_CONCAT(DISTINCT s.room_id ORDER BY s.room_id) AS rooms
FROM APPLICATION a
JOIN APP_USER u          ON u.user_id = a.applicant_id
LEFT JOIN APP_USER t     ON t.user_id = a.advisor_id
LEFT JOIN BOOKING_SLOT s ON s.app_id = a.app_id
WHERE a.status = '待審'
GROUP BY a.app_id, a.apply_time, a.event_name, a.attendees, a.note, u.user_id, u.name, u.dept, t.name;

CREATE VIEW V_OCCUPIED AS
SELECT s.room_id, c.room_name, s.use_date, s.period_id, p.start_time, p.end_time,
       a.app_type, a.status, a.app_id,
       CASE a.app_type WHEN '校外借用' THEN a.org_name ELSE a.event_name END AS title
FROM BOOKING_SLOT s
JOIN APPLICATION a ON a.app_id = s.app_id
JOIN CLASSROOM c   ON c.room_id = s.room_id
JOIN PERIOD p      ON p.period_id = s.period_id
WHERE a.status IN ('待審','核准');

-- filter by applicant_id or advisor_id (BR17)
CREATE VIEW V_MY_APPLICATIONS AS
SELECT a.app_id, a.applicant_id, u.name AS applicant, a.advisor_id, t.name AS advisor,
       a.app_type, a.event_name, a.attendees, a.note, a.status,
       a.apply_time, a.review_time, a.review_note, r.name AS reviewer,
       MIN(s.use_date) AS first_date, MAX(s.use_date) AS last_date, COUNT(s.slot_id) AS n_slots
FROM APPLICATION a
JOIN APP_USER u          ON u.user_id = a.applicant_id
LEFT JOIN APP_USER t     ON t.user_id = a.advisor_id
LEFT JOIN APP_USER r     ON r.user_id = a.approver_id
LEFT JOIN BOOKING_SLOT s ON s.app_id = a.app_id
GROUP BY a.app_id, a.applicant_id, u.name, a.advisor_id, t.name, a.app_type, a.event_name,
         a.attendees, a.note, a.status, a.apply_time, a.review_time, a.review_note, r.name;

-- BR16
CREATE VIEW V_NOTIFY_CONTACTS AS
SELECT a.app_id, a.event_name, a.status, a.review_note,
       u.name AS applicant, u.email AS applicant_email,
       t.name AS advisor,   t.email AS advisor_email
FROM APPLICATION a
JOIN APP_USER u      ON u.user_id = a.applicant_id
LEFT JOIN APP_USER t ON t.user_id = a.advisor_id;

-- 5. Test data (capacity and equipment to be confirmed)

INSERT INTO BUILDING VALUES
('KA', '教學館 A 棟', NULL),
('KB', '教學館 B 棟', NULL),
('KC', '教學館 C 棟', NULL);

INSERT INTO CLASSROOM VALUES
('KB201', 'KB', 'KB201 一般教室', 60,  '一般', '可用'),
('KB202', 'KB', 'KB202 電腦教室', 48,  '電腦', '可用'),
('KB203', 'KB', 'KB203 一般教室', 60,  '一般', '可用'),
('KB301', 'KB', 'KB301 一般教室', 50,  '一般', '可用'),
('KB302', 'KB', 'KB302 研討室',   20,  '會議', '可用'),
('KB303', 'KB', 'KB303 一般教室', 50,  '一般', '停用'),  -- closed
('KC307', 'KC', 'KC307 階梯教室', 120, '一般', '可用');

-- 5 = lunch period
INSERT INTO PERIOD VALUES
(1,'08:00','08:50'), (2,'09:00','09:50'), (3,'10:10','11:00'), (4,'11:10','12:00'),
(5,'12:20','13:10'), (6,'13:20','14:10'), (7,'14:20','15:10'), (8,'15:30','16:20'),
(9,'16:30','17:20'), (10,'17:30','18:20'), (11,'18:30','19:20'), (12,'19:30','20:20'),
(13,'20:30','21:20');

INSERT INTO EQUIPMENT (equip_name) VALUES
('單槍投影機'),    -- 1
('電動布幕'),      -- 2
('桌上型電腦'),    -- 3
('教學廣播系統'),  -- 4
('擴音系統'),      -- 5
('白板'),          -- 6
('視訊會議設備'),  -- 7
('攝影機'),        -- 8
('無線麥克風');    -- 9

INSERT INTO CLASSROOM_EQUIPMENT VALUES
('KB201',1,1), ('KB201',2,1), ('KB201',6,1),
('KB202',1,1), ('KB202',2,1), ('KB202',3,49), ('KB202',4,1),
('KB203',1,1), ('KB203',2,1), ('KB203',6,1),
('KB301',1,1), ('KB301',2,1), ('KB301',6,1),
('KB302',1,1), ('KB302',6,1), ('KB302',7,1), ('KB302',8,1), ('KB302',9,2),
('KB303',1,1), ('KB303',6,1),
('KC307',1,1), ('KC307',2,1), ('KC307',5,1), ('KC307',8,1), ('KC307',9,4);

INSERT INTO APP_USER VALUES
('A001',      '張雅婷', 'a001@nycu.edu.tw',       '07-525-0001', '電子與光子學士學位學程', '管理者'),
('A002',      '李俊宏', 'a002@nycu.edu.tw',       '07-525-0002', '高雄校區籌備處',         '管理者'),
('T001',      '陳建志', 't001@nycu.edu.tw',       '07-525-1001', '電子與光子學士學位學程', '教師'),
('T002',      '林怡君', 't002@nycu.edu.tw',       '07-525-1002', '電子與光子學士學位學程', '教師'),
('T003',      '黃文賢', 't003@nycu.edu.tw',       '07-525-1003', '電子與光子學士學位學程', '教師'),
('T004',      '吳佩珊', 't004@nycu.edu.tw',       '07-525-1004', '通識教育中心',           '教師'),
('313510001', '王小明', 'xm.wang@nycu.edu.tw',    '0912-345-678', '電子與光子學士學位學程', '學生'),
('313510002', '劉家豪', 'jh.liu@nycu.edu.tw',     '0921-456-789', '電子與光子學士學位學程', '學生'),
('313510003', '蔡依婷', 'yt.tsai@nycu.edu.tw',    '0933-567-890', '電子與光子學士學位學程', '學生'),
('314510004', '鄭宇翔', 'yx.cheng@nycu.edu.tw',   '0955-678-901', '電子與光子學士學位學程', '學生'),
('314510005', '許芷瑜', 'zy.hsu@nycu.edu.tw',     '0966-789-012', '電子與光子學士學位學程', '學生'),
('314510006', '周柏宇', 'by.chou@nycu.edu.tw',    '0978-890-123', '電子與光子學士學位學程', '學生');

-- classes, 115-1, 18 weeks
INSERT INTO APPLICATION (app_id, app_type, applicant_id, event_name, attendees, apply_time) VALUES
(1, '上課佔用', 'A001', '電子學(一)',     55, '2026-08-25 10:00'),
(2, '上課佔用', 'A001', '計算機概論',     45, '2026-08-25 10:00'),
(3, '上課佔用', 'A001', '微積分(一)',     58, '2026-08-25 10:00'),
(4, '上課佔用', 'A001', '普通物理(一)',   48, '2026-08-25 10:00'),
(5, '上課佔用', 'A001', '資料庫管理',     40, '2026-08-25 10:00'),
(6, '上課佔用', 'A001', '程式設計',       46, '2026-08-25 10:00');

DROP TEMPORARY TABLE IF EXISTS COURSE_TIME;
CREATE TEMPORARY TABLE COURSE_TIME (app_id INT, room_id VARCHAR(10), dow TINYINT, period_id INT);
INSERT INTO COURSE_TIME VALUES  -- dow 0 = Mon
(1,'KB201',0,3), (1,'KB201',0,4), (1,'KB201',3,2),
(2,'KB202',1,6), (2,'KB202',1,7), (2,'KB202',1,8),
(3,'KB203',0,6), (3,'KB203',0,7), (3,'KB203',2,3),
(4,'KB301',2,6), (4,'KB301',2,7), (4,'KB301',4,3),
(5,'KB201',3,6), (5,'KB201',3,7), (5,'KB201',3,8),
(6,'KB202',4,6), (6,'KB202',4,7), (6,'KB202',4,8);

INSERT INTO BOOKING_SLOT (app_id, room_id, use_date, period_id)
WITH RECURSIVE WEEK_NO (n) AS (SELECT 0 UNION ALL SELECT n + 1 FROM WEEK_NO WHERE n < 17)
SELECT c.app_id, c.room_id, DATE('2026-09-07') + INTERVAL (w.n * 7 + c.dow) DAY, c.period_id
FROM COURSE_TIME c CROSS JOIN WEEK_NO w
ORDER BY c.app_id, w.n, c.dow, c.period_id;

DROP TEMPORARY TABLE COURSE_TIME;

-- outside bookings
INSERT INTO APPLICATION (app_id, app_type, applicant_id, event_name, org_name, attendees, apply_time) VALUES
(7, '校外借用', 'A002', '半導體產業人才講座', '高雄市政府經濟發展局', 110, '2026-10-20 09:30'),
(8, '校外借用', 'A002', '高中生科學營說明會', '高雄市立中山高中',     80,  '2026-11-05 14:00');

INSERT INTO BOOKING_SLOT (app_id, room_id, use_date, period_id) VALUES
(7,'KC307','2026-11-07',6), (7,'KC307','2026-11-07',7), (7,'KC307','2026-11-07',8),
(8,'KC307','2026-12-05',2), (8,'KC307','2026-12-05',3), (8,'KC307','2026-12-05',4);

-- ordinary bookings
INSERT INTO APPLICATION (app_id, applicant_id, advisor_id, event_name, attendees, apply_time) VALUES
(9,  '313510001', 'T001', '專題報告討論',         6,  '2026-10-02 21:15'),
(10, '313510002', 'T002', '畢業專題分組排練',     8,  '2026-10-12 13:40'),
(11, '313510003', 'T001', '電子學讀書會',         12, '2026-10-20 18:05'),
(12, '314510004', 'T003', '系學會幹部會議',       15, '2026-10-26 12:30'),
(13, '313510001', 'T001', '專題錄影',             5,  '2026-11-02 20:10'),
(14, '314510005', 'T004', '英文簡報練習',         10, '2026-11-03 09:20'),
(15, 'T002',      NULL,   '研究生期刊研討',       18, '2026-11-04 11:00'),
(16, '314510006', 'T003', '程式競賽集訓',         30, '2026-11-06 17:45'),
(18, '313510003', 'T001', '期末考讀書會',         20, '2026-11-12 19:00'),
(19, '314510004', 'T003', '系學會迎新籌備會',     15, '2026-11-15 12:10'),
(20, 'T001',      NULL,   '專題期末成果發表',     45, '2026-11-16 10:30'),
(21, '314510005', 'T004', '社團幹部交接',         12, '2026-11-17 20:40'),
(22, '313510001', 'T001', '專題報告討論',         6,  '2026-11-18 21:00'),
(23, '314510006', 'T003', '程式競賽集訓',         30, '2026-11-18 23:15'),
(24, '313510003', 'T002', '電子學讀書會',         12, '2026-11-19 08:30');

INSERT INTO BOOKING_SLOT (app_id, room_id, use_date, period_id) VALUES
(9,  'KB302','2026-10-07',3), (9,  'KB302','2026-10-07',4),
(10, 'KB203','2026-10-21',10), (10,'KB203','2026-10-21',11),
(11, 'KB301','2026-10-29',11), (11,'KB301','2026-10-29',12),
(12, 'KB302','2026-11-04',5),
(13, 'KB302','2026-11-11',9), (13, 'KB302','2026-11-11',10),
(14, 'KB203','2026-11-13',5),
(15, 'KB302','2026-11-18',6), (15, 'KB302','2026-11-18',7),
(16, 'KB202','2026-11-21',2), (16, 'KB202','2026-11-21',3), (16, 'KB202','2026-11-21',4),
(18, 'KB301','2026-12-03',11), (18,'KB301','2026-12-03',12),
(19, 'KB302','2026-12-02',5),
(20, 'KC307','2026-12-16',6), (20, 'KC307','2026-12-16',7), (20, 'KC307','2026-12-16',8),
(21, 'KB302','2026-12-09',5),
(22, 'KB302','2026-11-25',3), (22, 'KB302','2026-11-25',4),
(23, 'KB202','2026-11-28',2), (23, 'KB202','2026-11-28',3), (23, 'KB202','2026-11-28',4),
(24, 'KB203','2026-11-26',11), (24,'KB203','2026-11-26',12);

UPDATE APPLICATION SET note = '需使用 KB302 攝影機錄製報告影片' WHERE app_id = 13;
UPDATE APPLICATION SET note = '需要擴音與兩支無線麥克風'     WHERE app_id = 20;
UPDATE APPLICATION SET note = '需要白板與投影'               WHERE app_id = 22;

UPDATE APPLICATION SET status = '核准', approver_id = 'A001', review_time = apply_time + INTERVAL 1 DAY,
       review_note = NULL
WHERE app_id IN (9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 21);
UPDATE APPLICATION SET status = '駁回', approver_id = 'A001', review_time = apply_time + INTERVAL 2 DAY,
       review_note = '同時段已有系學會活動，請改借 KB301'
WHERE app_id = 19;
-- 22-24 pending

-- cancelled
INSERT INTO APPLICATION (app_id, applicant_id, advisor_id, event_name, attendees, status, apply_time) VALUES
(17, '313510002', 'T002', '畢業專題分組排練', 8, '取消', '2026-11-10 22:30');
INSERT INTO BOOKING_SLOT (app_id, room_id, use_date, period_id) VALUES
(17, 'KB203', '2026-11-25', 10), (17, 'KB203', '2026-11-25', 11);

-- rejected, clashed with a class
INSERT INTO APPLICATION (app_id, applicant_id, advisor_id, event_name, attendees, status,
                         approver_id, apply_time, review_time, review_note) VALUES
(25, '314510006', 'T003', '程式競賽說明會', 40, '駁回', 'A001',
 '2026-10-05 10:00', '2026-10-05 15:00', '該時段為計算機概論上課時間');
INSERT INTO BOOKING_SLOT (app_id, room_id, use_date, period_id) VALUES (25, 'KB202', '2026-10-13', 6);

-- 6. Privileges
CREATE ROLE IF NOT EXISTS 'r_applicant', 'r_admin', 'r_analyst';

-- students and teachers
GRANT SELECT ON CLASSROOM_DB.BUILDING            TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.CLASSROOM           TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.CLASSROOM_EQUIPMENT TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.EQUIPMENT           TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.PERIOD              TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.V_OCCUPIED          TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.V_MY_APPLICATIONS   TO 'r_applicant';
GRANT SELECT ON CLASSROOM_DB.APP_USER            TO 'r_applicant';
GRANT SELECT, INSERT, UPDATE (event_name, attendees, note, status) ON CLASSROOM_DB.APPLICATION TO 'r_applicant';
GRANT SELECT, INSERT, UPDATE (room_id, use_date, period_id) ON CLASSROOM_DB.BOOKING_SLOT TO 'r_applicant';
GRANT EXECUTE ON PROCEDURE CLASSROOM_DB.sp_apply TO 'r_applicant';

-- administrators
GRANT SELECT, INSERT, UPDATE, DELETE ON CLASSROOM_DB.* TO 'r_admin';
GRANT EXECUTE ON CLASSROOM_DB.* TO 'r_admin';

-- analyst, read only
GRANT SELECT ON CLASSROOM_DB.* TO 'r_analyst';

DROP USER IF EXISTS 'app_applicant'@'localhost', 'app_admin'@'localhost', 'analyst'@'localhost';
-- random passwords, shown once
CREATE USER 'app_applicant'@'localhost' IDENTIFIED BY RANDOM PASSWORD
  FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;
CREATE USER 'app_admin'@'localhost'     IDENTIFIED BY RANDOM PASSWORD
  FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;
CREATE USER 'analyst'@'localhost'       IDENTIFIED BY RANDOM PASSWORD
  FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;
GRANT 'r_applicant' TO 'app_applicant'@'localhost';
GRANT 'r_admin'     TO 'app_admin'@'localhost';
GRANT 'r_analyst'   TO 'analyst'@'localhost';
SET DEFAULT ROLE ALL TO 'app_applicant'@'localhost', 'app_admin'@'localhost', 'analyst'@'localhost';

-- 7. Backup (Terminal)
--   mysqldump -u root -p --routines --triggers --events CLASSROOM_DB > classroom_backup.sql
--   mysql -u root -p CLASSROOM_DB < classroom_backup.sql

-- row counts
SELECT 'BUILDING' AS tbl, COUNT(*) AS n FROM BUILDING
UNION ALL SELECT 'CLASSROOM', COUNT(*) FROM CLASSROOM
UNION ALL SELECT 'EQUIPMENT', COUNT(*) FROM EQUIPMENT
UNION ALL SELECT 'CLASSROOM_EQUIPMENT', COUNT(*) FROM CLASSROOM_EQUIPMENT
UNION ALL SELECT 'PERIOD', COUNT(*) FROM PERIOD
UNION ALL SELECT 'APP_USER', COUNT(*) FROM APP_USER
UNION ALL SELECT 'APPLICATION', COUNT(*) FROM APPLICATION
UNION ALL SELECT 'BOOKING_SLOT', COUNT(*) FROM BOOKING_SLOT;
