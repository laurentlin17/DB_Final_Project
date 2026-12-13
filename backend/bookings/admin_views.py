import csv
import io
from datetime import date, datetime, timedelta

from django.db import DatabaseError, transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import api_view, parser_classes, permission_classes
from rest_framework.exceptions import NotFound
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response

from .auth import DEFAULT_INITIAL_PASSWORD, set_user_password
from .exceptions import parse_business_rule_error
from .models import (
    Application,
    AppUser,
    BookingSlot,
    Classroom,
    ClassroomEquipment,
    Equipment,
    NotificationLog,
    Period,
    VMyApplications,
    VPending,
)
from .notifications import record_notification
from .serializers import (
    ApplicationUpdateSerializer,
    AppUserSerializer,
    ClassroomSerializer,
    EquipmentSerializer,
    VMyApplicationSerializer,
)
from .services import call_sp_apply, call_sp_approve, call_sp_reject
from .views import _build_classroom_equip_map, _build_slots_map


class IsAdminUser(BasePermission):
    """Restrict admin endpoints strictly to APP_USER.user_type == '管理者'."""

    message = "僅限管理者身分可存取此功能。"

    def has_permission(self, request, view):
        return bool(request.user and getattr(request.user, "user_type", None) == "管理者")


# ==============================================================================
# Module E: Application Review Management (V_PENDING, sp_approve, sp_reject)
# ==============================================================================


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_pending_list(request):
    """E.1: Query V_PENDING via admin_db and attach BOOKING_SLOT details."""
    pending_rows = list(VPending.objects.using("admin_db").all())
    app_ids = [r.app_id for r in pending_rows]
    slots_map = _build_slots_map(app_ids, using="admin_db")

    now = datetime.now()
    today = now.date()

    data = []
    for row in pending_rows:
        row_slots = slots_map.get(row.app_id, [])
        if row_slots:
            earliest = min(
                datetime.strptime(f"{s['use_date']} {s['start_time']}", "%Y-%m-%d %H:%M")
                for s in row_slots
            )
            is_overdue = earliest < now
        elif row.first_date:
            is_overdue = row.first_date < today
        else:
            is_overdue = False

        data.append(
            {
                "app_id": row.app_id,
                "apply_time": row.apply_time.isoformat(),
                "event_name": row.event_name,
                "attendees": row.attendees,
                "note": row.note,
                "applicant_id": row.applicant_id,
                "applicant": row.applicant,
                "dept": row.dept,
                "advisor": row.advisor,
                "first_date": row.first_date.isoformat() if row.first_date else None,
                "n_slots": row.n_slots,
                "rooms": row.rooms,
                "slots": row_slots,
                "is_overdue": is_overdue,
            }
        )
    return Response(data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_approve_application(request, app_id: int):
    """E.2: Approve via DBA's `sp_approve` (FOR UPDATE row locks) on admin_db + BR16 email."""
    review_note = str(request.data.get("review_note", "") or "").strip() or None
    call_sp_approve(
        app_id=app_id,
        approver_id=request.user.user_id,
        review_note=review_note,
        using="admin_db",
    )
    record_notification(app_id, "核准通知", f"管理者 {request.user.name} 已核准此教室借用申請。")

    refreshed = VMyApplications.objects.using("admin_db").get(app_id=app_id)
    slots_map = _build_slots_map([app_id], using="admin_db")
    return Response(VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_reject_application(request, app_id: int):
    """E.2: Reject via DBA's `sp_reject` (review_note required by CHECK) on admin_db + BR16 email."""
    review_note = str(request.data.get("review_note", "") or "").strip()
    if not review_note:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "駁回申請時必須填寫駁回理由。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    call_sp_reject(
        app_id=app_id,
        approver_id=request.user.user_id,
        review_note=review_note,
        using="admin_db",
    )
    record_notification(app_id, "駁回通知", f"管理者 {request.user.name} 已駁回此申請，理由：{review_note}")

    refreshed = VMyApplications.objects.using("admin_db").get(app_id=app_id)
    slots_map = _build_slots_map([app_id], using="admin_db")
    return Response(VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data)


@api_view(["PATCH"])
@permission_classes([IsAdminUser])
def admin_update_application(request, app_id: int):
    """
    E.4: Admin modifies an application or its slots via `admin_db` (`app_admin`).
    Because `fn_is_admin_session() = 1`, BR10 (24h/30d) and BR15 (revert to pending) are exempted.
    """
    if not Application.objects.using("admin_db").filter(app_id=app_id).exists():
        return Response({"message": f"找不到申請單 #{app_id}。"}, status=status.HTTP_404_NOT_FOUND)

    serializer = ApplicationUpdateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data

    with transaction.atomic(using="admin_db"):
        app_updates = {}
        for field in ("event_name", "attendees", "note"):
            if field in data:
                app_updates[field] = data[field] if data[field] != "" else None
        if app_updates:
            Application.objects.using("admin_db").filter(app_id=app_id).update(**app_updates)

        for item in data.get("slot_updates", []):
            updated = (
                BookingSlot.objects.using("admin_db")
                .filter(slot_id=item["slot_id"], application_id=app_id)
                .update(
                    room_id=item["room_id"],
                    use_date=item["use_date"],
                    period_id=item["period_id"],
                )
            )
            if updated == 0:
                raise NotFound(f"找不到屬於申請單 #{app_id} 的時段 #{item['slot_id']}。")

    record_notification(
        app_id,
        "異動通知",
        f"管理者 {request.user.name} 已協助異動此借用申請內容／時段（app_admin 權限豁免 BR10/BR15）。",
    )
    refreshed = VMyApplications.objects.using("admin_db").get(app_id=app_id)
    slots_map = _build_slots_map([app_id], using="admin_db")
    return Response(VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_cancel_application(request, app_id: int):
    """E.4: Admin cancels any active application via `admin_db` (exempts BR10 24h) + BR16 email."""
    if not Application.objects.using("admin_db").filter(app_id=app_id).exists():
        return Response({"message": f"找不到申請單 #{app_id}。"}, status=status.HTTP_404_NOT_FOUND)

    reason = str(request.data.get("reason", "") or "").strip()
    Application.objects.using("admin_db").filter(app_id=app_id).update(status="取消")
    detail = f"管理者 {request.user.name} 已取消此借用申請。" + (f" 說明：{reason}" if reason else "")
    record_notification(app_id, "取消通知", detail)

    refreshed = VMyApplications.objects.using("admin_db").get(app_id=app_id)
    slots_map = _build_slots_map([app_id], using="admin_db")
    return Response(VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data)


# ==============================================================================
# Module F: All Booking Records Management
# ==============================================================================


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_application_list(request):
    """F.1-F.3: Filter all applications by room, date range, app_type, status, and keyword."""
    qs = VMyApplications.objects.using("admin_db").all()

    app_type = request.query_params.get("app_type", "").strip()
    if app_type:
        qs = qs.filter(app_type=app_type)

    status_filter = request.query_params.get("status", "").strip()
    if status_filter:
        qs = qs.filter(status=status_filter)

    q = request.query_params.get("q", "").strip()
    if q:
        qs = qs.filter(
            Q(event_name__icontains=q)
            | Q(applicant__icontains=q)
            | Q(applicant_id__icontains=q)
            | Q(advisor__icontains=q)
        )

    room_id = request.query_params.get("room_id", "").strip()
    date_from = request.query_params.get("date_from", "").strip()
    date_to = request.query_params.get("date_to", "").strip()

    if room_id or date_from or date_to:
        slot_qs = BookingSlot.objects.using("admin_db").all()
        if room_id:
            slot_qs = slot_qs.filter(room_id=room_id)
        if date_from:
            slot_qs = slot_qs.filter(use_date__gte=date_from)
        if date_to:
            slot_qs = slot_qs.filter(use_date__lte=date_to)
        matched_ids = list(slot_qs.values_list("application_id", flat=True).distinct())
        qs = qs.filter(app_id__in=matched_ids)

    apps = list(qs[:200])
    app_ids = [a.app_id for a in apps]
    slots_map = _build_slots_map(app_ids, using="admin_db")
    org_map = dict(
        Application.objects.using("admin_db")
        .filter(app_id__in=app_ids)
        .values_list("app_id", "org_name")
    )

    serialized = VMyApplicationSerializer(apps, many=True, context={"slots_map": slots_map}).data
    for item in serialized:
        item["org_name"] = org_map.get(item["app_id"])
    return Response(serialized)


# ==============================================================================
# Module G: Admin Booking Registration (Internal Proxy, Outside, Schedule Import)
# ==============================================================================


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_booking_internal(request):
    """
    G.1: Admin proxy booking (`app_type='一般借用'`) via `sp_apply` on `admin_db`
    (exempts BR10 30-day rule). Optionally auto-approves via `sp_approve`.
    """
    applicant_id = str(request.data.get("applicant_id") or request.user.user_id).strip()
    advisor_id = str(request.data.get("advisor_id") or "").strip() or None
    event_name = str(request.data.get("event_name") or "").strip()
    attendees = int(request.data.get("attendees") or 0)
    note = str(request.data.get("note") or "").strip() or None
    room_id = str(request.data.get("room_id") or "").strip()
    use_date = str(request.data.get("use_date") or "").strip()
    first_period = int(request.data.get("first_period") or 0)
    last_period = int(request.data.get("last_period") or 0)
    auto_approve = bool(request.data.get("auto_approve", True))

    if not all([event_name, room_id, use_date]) or attendees < 1 or first_period < 1 or last_period < first_period:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請完整填寫活動名稱、教室、日期、節次與人數。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    new_app_id = call_sp_apply(
        user_id=applicant_id,
        advisor_id=advisor_id,
        event_name=event_name,
        attendees=attendees,
        note=note,
        room_id=room_id,
        use_date=use_date,
        first_period=first_period,
        last_period=last_period,
        using="admin_db",
    )

    if auto_approve:
        call_sp_approve(
            app_id=new_app_id,
            approver_id=request.user.user_id,
            review_note="管理者代為登記並直接核准",
            using="admin_db",
        )
        record_notification(new_app_id, "核准通知", f"管理者 {request.user.name} 已代為登記並核准此借用。")

    refreshed = VMyApplications.objects.using("admin_db").get(app_id=new_app_id)
    slots_map = _build_slots_map([new_app_id], using="admin_db")
    return Response(
        VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data,
        status=status.HTTP_201_CREATED,
    )


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_booking_outside(request):
    """
    G.2: Register outside booking (`app_type='校外借用'`, requires `org_name`).
    MySQL `trg_app_before_insert` (BR13) verifies admin creator and auto-approves.
    """
    org_name = str(request.data.get("org_name") or "").strip()
    event_name = str(request.data.get("event_name") or "").strip()
    attendees = int(request.data.get("attendees") or 0)
    note = str(request.data.get("note") or "").strip() or None
    room_id = str(request.data.get("room_id") or "").strip()
    use_date = str(request.data.get("use_date") or "").strip()
    first_period = int(request.data.get("first_period") or 0)
    last_period = int(request.data.get("last_period") or 0)

    if not org_name:
        return Response(
            {"code": "BR13", "message": "登錄校外借用時必須填寫校外單位名稱（org_name）。"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if not all([event_name, room_id, use_date]) or attendees < 1 or first_period < 1 or last_period < first_period:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請完整填寫活動名稱、教室、日期、節次與人數。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    period_ids = list(
        Period.objects.using("admin_db")
        .filter(period_id__gte=first_period, period_id__lte=last_period)
        .values_list("period_id", flat=True)
    )
    if not period_ids:
        return Response({"message": "所選節次範圍無效。"}, status=status.HTTP_400_BAD_REQUEST)

    with transaction.atomic(using="admin_db"):
        app = Application.objects.using("admin_db").create(
            app_type="校外借用",
            applicant_id=request.user.user_id,
            event_name=event_name,
            org_name=org_name,
            attendees=attendees,
            note=note,
        )
        for pid in period_ids:
            BookingSlot.objects.using("admin_db").create(
                application_id=app.app_id,
                room_id=room_id,
                use_date=use_date,
                period_id=pid,
            )

    refreshed = VMyApplications.objects.using("admin_db").get(app_id=app.app_id)
    slots_map = _build_slots_map([app.app_id], using="admin_db")
    data = VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data
    data["org_name"] = org_name
    return Response(data, status=status.HTTP_201_CREATED)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_import_schedule(request):
    """
    G.1 / FR12: Import semester course schedule (`app_type='上課佔用'`, auto-approved by BR13).
    Creates one APPLICATION and N weeks × periods BOOKING_SLOT rows in a single atomic transaction.
    """
    event_name = str(request.data.get("event_name") or "").strip()
    attendees = int(request.data.get("attendees") or 0)
    room_id = str(request.data.get("room_id") or "").strip()
    semester_start_str = str(request.data.get("semester_start") or "").strip()
    weeks = int(request.data.get("weeks") or 18)
    day_of_week = int(request.data.get("day_of_week", 0))  # 0=Mon .. 6=Sun
    first_period = int(request.data.get("first_period") or 0)
    last_period = int(request.data.get("last_period") or 0)
    note = str(request.data.get("note") or "").strip() or None

    if (
        not all([event_name, room_id, semester_start_str])
        or attendees < 1
        or not (1 <= weeks <= 20)
        or not (0 <= day_of_week <= 6)
        or first_period < 1
        or last_period < first_period
    ):
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請完整填寫課程名稱、教室、開學週起始日、週數（1–20）、星期與節次。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        base_monday = date.fromisoformat(semester_start_str)
    except ValueError:
        return Response({"message": "開學日格式錯誤（須為 YYYY-MM-DD）。"}, status=status.HTTP_400_BAD_REQUEST)

    period_ids = list(
        Period.objects.using("admin_db")
        .filter(period_id__gte=first_period, period_id__lte=last_period)
        .values_list("period_id", flat=True)
    )

    with transaction.atomic(using="admin_db"):
        app = Application.objects.using("admin_db").create(
            app_type="上課佔用",
            applicant_id=request.user.user_id,
            event_name=event_name,
            attendees=attendees,
            note=note,
        )
        created_slots = 0
        for w in range(weeks):
            slot_date = base_monday + timedelta(days=w * 7 + day_of_week)
            for pid in period_ids:
                BookingSlot.objects.using("admin_db").create(
                    application_id=app.app_id,
                    room_id=room_id,
                    use_date=slot_date,
                    period_id=pid,
                )
                created_slots += 1

    return Response(
        {
            "app_id": app.app_id,
            "event_name": event_name,
            "room_id": room_id,
            "weeks": weeks,
            "created_slots": created_slots,
            "status": "核准",
        },
        status=status.HTTP_201_CREATED,
    )


DOW_TEXT_MAP = {
    "0": 0, "一": 0, "週一": 0, "星期一": 0, "mon": 0,
    "1": 1, "二": 1, "週二": 1, "星期二": 1, "tue": 1,
    "2": 2, "三": 2, "週三": 2, "星期三": 2, "wed": 2,
    "3": 3, "四": 3, "週四": 3, "星期四": 3, "thu": 3,
    "4": 4, "五": 4, "週五": 4, "星期五": 4, "fri": 4,
    "5": 5, "六": 5, "週六": 5, "星期六": 5, "sat": 5,
    "6": 6, "日": 6, "週日": 6, "星期日": 6, "sun": 6,
}


@api_view(["POST"])
@permission_classes([IsAdminUser])
@parser_classes([MultiPartParser, FormParser, JSONParser])
def admin_import_schedule_csv(request):
    """
    FR12: Upload a CSV file to batch-import semester course schedules (`app_type='上課佔用'`).
    Executes inside a single `transaction.atomic(using='admin_db')`: if any row fails
    validation or triggers a MySQL BR rule (BR6/BR7/BR11), the entire batch rolls back.
    """
    uploaded = request.FILES.get("file")
    if not uploaded:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請選擇要上傳的 CSV 課表檔案。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        raw_text = uploaded.read().decode("utf-8-sig")
    except UnicodeDecodeError:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "CSV 檔案編碼須為 UTF-8（含或不含 BOM）。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    reader = csv.DictReader(io.StringIO(raw_text))
    required_cols = {
        "event_name",
        "room_id",
        "attendees",
        "semester_start",
        "day_of_week",
        "first_period",
        "last_period",
    }
    if not reader.fieldnames or not required_cols.issubset({c.strip() for c in reader.fieldnames if c}):
        return Response(
            {
                "code": "VALIDATION_ERROR",
                "message": "CSV 表頭缺少必要欄位，須包含：event_name, room_id, attendees, semester_start, day_of_week, first_period, last_period（選填：weeks, note）。",
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    parsed_rows = []
    for idx, raw_row in enumerate(reader, start=2):
        row = {(k.strip() if k else ""): (v.strip() if v else "") for k, v in raw_row.items()}
        if not any(row.values()):
            continue

        event_name = row.get("event_name", "")
        room_id = row.get("room_id", "").upper()
        semester_start_str = row.get("semester_start", "")
        dow_raw = row.get("day_of_week", "").lower()
        note = row.get("note", "") or None

        try:
            attendees = int(row.get("attendees", "0"))
            first_period = int(row.get("first_period", "0"))
            last_period = int(row.get("last_period", "0"))
            weeks = int(row.get("weeks", "18") or "18")
            base_monday = date.fromisoformat(semester_start_str)
        except ValueError:
            return Response(
                {"code": "VALIDATION_ERROR", "message": f"第 {idx} 列資料格式錯誤（請檢查人數、節次、週數與日期 YYYY-MM-DD）。"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if dow_raw not in DOW_TEXT_MAP:
            return Response(
                {"code": "VALIDATION_ERROR", "message": f"第 {idx} 列星期格式無效（請填 0–6 或 星期一～星期日）。"},
                status=status.HTTP_400_BAD_REQUEST,
            )
        day_of_week = DOW_TEXT_MAP[dow_raw]

        if not event_name or not room_id or attendees < 1 or not (1 <= weeks <= 20) or first_period < 1 or last_period < first_period:
            return Response(
                {"code": "VALIDATION_ERROR", "message": f"第 {idx} 列數值不合法（請確認課名、教室、人數≥1、週數 1–20 與起訖節次）。"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        parsed_rows.append(
            {
                "line_no": idx,
                "event_name": event_name,
                "room_id": room_id,
                "attendees": attendees,
                "base_monday": base_monday,
                "day_of_week": day_of_week,
                "first_period": first_period,
                "last_period": last_period,
                "weeks": weeks,
                "note": note,
            }
        )

    if not parsed_rows:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "CSV 檔案中沒有任何有效課程資料列。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    created_courses = []
    total_slots = 0
    current_line = 2
    try:
        with transaction.atomic(using="admin_db"):
            for item in parsed_rows:
                current_line = item["line_no"]
                period_ids = list(
                    Period.objects.using("admin_db")
                    .filter(period_id__gte=item["first_period"], period_id__lte=item["last_period"])
                    .values_list("period_id", flat=True)
                )
                if not period_ids:
                    raise ValueError(f"第 {current_line} 列所選節次範圍無效。")

                app = Application.objects.using("admin_db").create(
                    app_type="上課佔用",
                    applicant_id=request.user.user_id,
                    event_name=item["event_name"],
                    attendees=item["attendees"],
                    note=item["note"],
                )
                course_slots = 0
                for w in range(item["weeks"]):
                    slot_date = item["base_monday"] + timedelta(days=w * 7 + item["day_of_week"])
                    for pid in period_ids:
                        BookingSlot.objects.using("admin_db").create(
                            application_id=app.app_id,
                            room_id=item["room_id"],
                            use_date=slot_date,
                            period_id=pid,
                        )
                        course_slots += 1
                total_slots += course_slots
                created_courses.append(
                    {
                        "app_id": app.app_id,
                        "event_name": item["event_name"],
                        "room_id": item["room_id"],
                        "weeks": item["weeks"],
                        "created_slots": course_slots,
                    }
                )
    except ValueError as exc:
        return Response(
            {"code": "VALIDATION_ERROR", "message": str(exc)},
            status=status.HTTP_400_BAD_REQUEST,
        )
    except DatabaseError as exc:
        parsed = parse_business_rule_error(exc)
        if parsed:
            parsed["message"] = f"第 {current_line} 列匯入失敗（整批已回滾）：{parsed['message']}"
            return Response(parsed, status=status.HTTP_400_BAD_REQUEST)
        raise

    return Response(
        {
            "imported_courses": len(created_courses),
            "total_slots": total_slots,
            "courses": created_courses,
        },
        status=status.HTTP_201_CREATED,
    )


# ==============================================================================
# Module H: Classroom & Equipment Management (BR11, BR14)
# ==============================================================================


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_create_classroom(request):
    """H.3: Add a new classroom and its fixed equipments via admin_db."""
    room_id = str(request.data.get("room_id") or "").strip().upper()
    building_id = str(request.data.get("building_id") or "").strip()
    room_name = str(request.data.get("room_name") or "").strip()
    capacity = int(request.data.get("capacity") or 0)
    room_type = str(request.data.get("room_type") or "一般").strip()
    room_status = str(request.data.get("status") or "可用").strip()
    equipments = request.data.get("equipments") or []

    if not all([room_id, building_id, room_name]) or capacity < 1:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請填寫教室代碼、教學館、名稱與容納人數。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    with transaction.atomic(using="admin_db"):
        classroom = Classroom.objects.using("admin_db").create(
            room_id=room_id,
            building_id=building_id,
            room_name=room_name,
            capacity=capacity,
            room_type=room_type,
            status=room_status,
        )
        for eq in equipments:
            qty = int(eq.get("quantity", 1))
            if qty > 0:
                ClassroomEquipment.objects.using("admin_db").create(
                    room_id=classroom.room_id,
                    equip_id=int(eq["equip_id"]),
                    quantity=qty,
                )

    refreshed = Classroom.objects.using("admin_db").select_related("building").get(room_id=room_id)
    equip_map = _build_classroom_equip_map([room_id])
    return Response(
        ClassroomSerializer(refreshed, context={"equip_map": equip_map}).data,
        status=status.HTTP_201_CREATED,
    )


@api_view(["PATCH"])
@permission_classes([IsAdminUser])
def admin_update_classroom(request, room_id: str):
    """H.1 / H.3: Edit classroom info, toggle 可用/停用 (BR11), and update fixed equipments."""
    if not Classroom.objects.using("admin_db").filter(room_id=room_id).exists():
        return Response({"message": f"找不到教室 {room_id}。"}, status=status.HTTP_404_NOT_FOUND)

    updates = {}
    for field in ("building_id", "room_name", "room_type", "status"):
        if field in request.data and request.data[field] is not None:
            updates[field] = str(request.data[field]).strip()
    if "capacity" in request.data and request.data["capacity"] is not None:
        updates["capacity"] = int(request.data["capacity"])

    with transaction.atomic(using="admin_db"):
        if updates:
            Classroom.objects.using("admin_db").filter(room_id=room_id).update(**updates)

        if "equipments" in request.data and isinstance(request.data["equipments"], list):
            ClassroomEquipment.objects.using("admin_db").filter(room_id=room_id).delete()
            for eq in request.data["equipments"]:
                qty = int(eq.get("quantity", 1))
                if qty > 0:
                    ClassroomEquipment.objects.using("admin_db").create(
                        room_id=room_id,
                        equip_id=int(eq["equip_id"]),
                        quantity=qty,
                    )

    refreshed = Classroom.objects.using("admin_db").select_related("building").get(room_id=room_id)
    equip_map = _build_classroom_equip_map([room_id])
    return Response(ClassroomSerializer(refreshed, context={"equip_map": equip_map}).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_create_equipment(request):
    """H.1: Add a new fixed equipment item to EQUIPMENT."""
    equip_name = str(request.data.get("equip_name") or "").strip()
    if not equip_name:
        return Response({"message": "請輸入設備名稱。"}, status=status.HTTP_400_BAD_REQUEST)
    eq = Equipment.objects.using("admin_db").create(equip_name=equip_name)
    return Response(EquipmentSerializer(eq).data, status=status.HTTP_201_CREATED)


# ==============================================================================
# Module I: User & Role Management
# ==============================================================================


@api_view(["GET", "POST"])
@permission_classes([IsAdminUser])
def admin_user_list_create(request):
    """I.1 / I.2: List or create APP_USER via admin_db."""
    if request.method == "GET":
        qs = AppUser.objects.using("admin_db").all()
        user_type = request.query_params.get("user_type", "").strip()
        if user_type:
            qs = qs.filter(user_type=user_type)
        q = request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(user_id__icontains=q)
                | Q(name__icontains=q)
                | Q(email__icontains=q)
                | Q(dept__icontains=q)
            )
        return Response(AppUserSerializer(qs, many=True).data)

    # POST create user
    user_id = str(request.data.get("user_id") or "").strip()
    name = str(request.data.get("name") or "").strip()
    email = str(request.data.get("email") or "").strip()
    phone = str(request.data.get("phone") or "").strip() or None
    dept = str(request.data.get("dept") or "").strip()
    user_type = str(request.data.get("user_type") or "學生").strip()

    if not all([user_id, name, email, dept]):
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請完整填寫編號、姓名、Email 與系所單位。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user = AppUser.objects.using("admin_db").create(
        user_id=user_id,
        name=name,
        email=email,
        phone=phone,
        dept=dept,
        user_type=user_type,
    )
    initial_password = str(request.data.get("password") or "").strip() or DEFAULT_INITIAL_PASSWORD
    set_user_password(user.user_id, initial_password)
    return Response(AppUserSerializer(user).data, status=status.HTTP_201_CREATED)


@api_view(["PATCH"])
@permission_classes([IsAdminUser])
def admin_update_user(request, user_id: str):
    """I.2: Update APP_USER info & role via admin_db."""
    if not AppUser.objects.using("admin_db").filter(user_id=user_id).exists():
        return Response({"message": f"找不到使用者 {user_id}。"}, status=status.HTTP_404_NOT_FOUND)

    updates = {}
    for field in ("name", "email", "phone", "dept", "user_type"):
        if field in request.data:
            val = request.data[field]
            updates[field] = str(val).strip() if val not in (None, "") else None
    if updates:
        AppUser.objects.using("admin_db").filter(user_id=user_id).update(**updates)

    refreshed = AppUser.objects.using("admin_db").get(user_id=user_id)
    return Response(AppUserSerializer(refreshed).data)


@api_view(["POST"])
@permission_classes([IsAdminUser])
def admin_reset_user_password(request, user_id: str):
    """I.2: Admin force-resets a user's password to a temporary password (or default nycu1234)."""
    user = AppUser.objects.using("admin_db").filter(user_id=user_id).first()
    if not user:
        return Response({"message": f"找不到使用者 {user_id}。"}, status=status.HTTP_404_NOT_FOUND)

    new_password = str(request.data.get("new_password") or "").strip() or DEFAULT_INITIAL_PASSWORD
    if len(new_password) < 6:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "新密碼長度至少需 6 個字元。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    set_user_password(user.user_id, new_password)
    return Response(
        {
            "user_id": user.user_id,
            "message": f"已將使用者 {user.name}（{user.user_id}）的密碼重設，請通知對方登入後儘速變更密碼。",
        }
    )


# ==============================================================================
# Module J: System Notification Log (BR16 / meta_db)
# ==============================================================================


@api_view(["GET"])
@permission_classes([IsAdminUser])
def admin_notification_list(request):
    """J.1 / J.2: List simulated Email notifications recorded in meta_db."""
    qs = NotificationLog.objects.using("meta_db").all()
    event_type = request.query_params.get("event_type", "").strip()
    if event_type:
        qs = qs.filter(event_type=event_type)
    app_id = request.query_params.get("app_id", "").strip()
    if app_id.isdigit():
        qs = qs.filter(app_id=int(app_id))

    rows = [
        {
            "id": log.id,
            "app_id": log.app_id,
            "event_type": log.event_type,
            "recipients": log.recipients,
            "subject": log.subject,
            "body": log.body,
            "created_at": log.created_at.isoformat(),
        }
        for log in qs[:100]
    ]
    return Response(rows)
