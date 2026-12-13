import re
from django.db import DatabaseError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

# Map DBA MySQL Error 1644 (SQLSTATE '45000') messages to friendly Traditional Chinese
BR_EXACT_MESSAGES = {
    "BR6: room already booked for that date and period": "該教室於所選日期與節次已有待審或核准的借用紀錄，請更換時段或教室。",
    "BR6: another active booking uses the same slot": "同時段已有其他有效借用，無法核准此申請。",
    "BR7: attendees exceed classroom capacity": "預計人數超過該教室可容納人數上限。",
    "BR8: this status change is not allowed": "目前的申請狀態不允許執行此變更。",
    "BR9: the reviewer must be an administrator": "僅限管理者身分可執行審核作業。",
    "BR10: slot must be within the next 30 days": "一般借用僅能申請 30 天內的時段。",
    "BR10: cannot cancel within 15 minutes of use": "使用時間前 15 分鐘內不可取消申請（如需異動請聯繫系辦管理者）。",
    "BR10: cannot change a booking within 15 minutes of use": "使用時間前 15 分鐘內不可修改借用時段（如需異動請聯繫系辦管理者）。",
    "BR10: cannot cancel within 24 hours of use": "使用時間前 15 分鐘內不可取消申請（如需異動請聯繫系辦管理者）。",
    "BR10: cannot change a booking within 24 hours of use": "使用時間前 15 分鐘內不可修改借用時段（如需異動請聯繫系辦管理者）。",
    "BR11: classroom is closed": "該教室目前為「停用」狀態，暫不開放借用。",
    "BR12: student applications need an advisor teacher": "學生提出借用申請時，必須指定一位負責教授。",
    "BR12: the advisor must be a teacher": "負責教授必須為「教師」身分。",
    "BR13: only administrators create class or outside bookings": "僅管理者可建立「上課佔用」或「校外借用」。",
    "BR15: only pending or approved applications can be changed": "僅「待審」或「核准」狀態的申請單可修改時段。",
    "Only pending applications can be approved": "僅「待審」狀態的申請單可進行核准。",
    "A slot cannot move to another application": "借用時段不可轉移至其他申請單。",
}

BR_PREFIX_PATTERN = re.compile(r"^(BR\d+):\s*(.+)$")


def extract_mysql_error(exc: Exception):
    """Extract (errno, message) from Django DatabaseError / PyMySQL exceptions."""
    args = getattr(exc, "args", ())
    if len(args) >= 2 and isinstance(args[0], int):
        return args[0], str(args[1])
    cause = getattr(exc, "__cause__", None)
    if cause is not None:
        c_args = getattr(cause, "args", ())
        if len(c_args) >= 2 and isinstance(c_args[0], int):
            return c_args[0], str(c_args[1])
    return None, str(exc)


def parse_business_rule_error(exc: Exception):
    """
    If `exc` is a MySQL Error 1644 (SIGNAL SQLSTATE '45000') or CHECK constraint
    violation (Error 3819), return a structured error dict; otherwise return None.
    """
    errno, raw_msg = extract_mysql_error(exc)
    if errno == 1644:
        match = BR_PREFIX_PATTERN.match(raw_msg.strip())
        code = match.group(1) if match else "DB_RULE"
        friendly = BR_EXACT_MESSAGES.get(raw_msg.strip(), raw_msg.strip())
        return {
            "code": code,
            "mysql_errno": 1644,
            "raw_message": raw_msg.strip(),
            "message": friendly,
        }
    if errno == 3819:
        return {
            "code": "CHECK_CONSTRAINT",
            "mysql_errno": 3819,
            "raw_message": raw_msg.strip(),
            "message": "資料不符合資料庫欄位約束條件（CHECK constraint），請檢查輸入內容（例如駁回原因、人數範圍或校外單位名稱）。",
        }
    if errno == 1062:
        return {
            "code": "DUPLICATE_ENTRY",
            "mysql_errno": 1062,
            "raw_message": raw_msg.strip(),
            "message": "資料重複（違反唯一性約束），請檢查是否已存在相同紀錄。",
        }
    return None


def classroom_exception_handler(exc, context):
    if isinstance(exc, DatabaseError):
        parsed = parse_business_rule_error(exc)
        if parsed:
            return Response(parsed, status=status.HTTP_400_BAD_REQUEST)
    return exception_handler(exc, context)
