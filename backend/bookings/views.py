from collections import defaultdict
from datetime import date, timedelta

from django.db import connections, transaction
from django.db.models import Q
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from .auth import create_jwt_token, set_user_password, verify_user_password
from .models import (
    Application,
    AppUser,
    BookingSlot,
    Building,
    Classroom,
    ClassroomEquipment,
    Equipment,
    Period,
    VMyApplications,
    VOccupied,
)
from .notifications import record_notification
from .serializers import (
    ApplicationCreateSerializer,
    ApplicationUpdateSerializer,
    AppUserSerializer,
    BookingSlotDetailSerializer,
    BuildingSerializer,
    ClassroomSerializer,
    EquipmentSerializer,
    PeriodSerializer,
    VMyApplicationSerializer,
)
from .services import call_sp_apply


# ==============================================================================
# Helper builders
# ==============================================================================


def _build_classroom_equip_map(room_ids: list[str] | None = None) -> dict[str, list[dict]]:
    qs = ClassroomEquipment.objects.select_related("equip").order_by("equip__equip_id")
    if room_ids is not None:
        qs = qs.filter(room_id__in=room_ids)
    equip_map: dict[str, list[dict]] = defaultdict(list)
    for row in qs:
        equip_map[row.room_id].append(
            {
                "equip_id": row.equip_id,
                "equip_name": row.equip.equip_name,
                "quantity": row.quantity,
            }
        )
    return equip_map


def _build_slots_map(app_ids: list[int], using: str = "default") -> dict[int, list[dict]]:
    qs = (
        BookingSlot.objects.using(using)
        .filter(application_id__in=app_ids)
        .select_related("room", "period")
        .order_by("use_date", "period_id")
    )
    slots_map: dict[int, list[dict]] = defaultdict(list)
    for slot in qs:
        slots_map[slot.application_id].append(BookingSlotDetailSerializer(slot).data)
    return slots_map


# ==============================================================================
# Health Check
# ==============================================================================


@api_view(["GET"])
def health_check(request):
    """Phase 1 health endpoint verifying dual MySQL connections & schema counts."""
    with connections["default"].cursor() as cur:
        cur.execute("SELECT USER()")
        (default_user,) = cur.fetchone()
    default_is_admin = default_user.split("@")[0] == "app_admin"

    with connections["admin_db"].cursor() as cur:
        cur.execute("SELECT USER(), fn_is_admin_session()")
        admin_user, admin_is_admin = cur.fetchone()

    counts = {
        "BUILDING": Building.objects.count(),
        "CLASSROOM": Classroom.objects.count(),
        "EQUIPMENT": Equipment.objects.count(),
        "CLASSROOM_EQUIPMENT": ClassroomEquipment.objects.count(),
        "PERIOD": Period.objects.count(),
        "APP_USER": AppUser.objects.count(),
        "APPLICATION": Application.objects.count(),
        "BOOKING_SLOT": BookingSlot.objects.count(),
    }

    return Response(
        {
            "status": "ok",
            "database": "CLASSROOM_DB",
            "connections": {
                "default": {
                    "mysql_user": default_user,
                    "fn_is_admin_session": bool(default_is_admin),
                },
                "admin_db": {
                    "mysql_user": admin_user,
                    "fn_is_admin_session": bool(admin_is_admin),
                },
            },
            "table_counts": counts,
        }
    )


# ==============================================================================
# Module A: Simulated NYCU SSO Authentication
# ==============================================================================


@api_view(["GET"])
def demo_users_list(request):
    """Return available APP_USER accounts for Demo SSO login & quick role switching."""
    users = AppUser.objects.all()
    return Response(AppUserSerializer(users, many=True).data)


@api_view(["POST"])
def sso_login(request):
    """A.1: Authenticate with user_id + password (PBKDF2 hash stored in meta_db)."""
    user_id = str(request.data.get("user_id", "")).strip()
    password = str(request.data.get("password", ""))
    if not user_id or not password:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請輸入學號／員工編號與密碼。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        user = AppUser.objects.get(user_id=user_id)
    except AppUser.DoesNotExist:
        return Response(
            {"code": "AUTH_FAILED", "message": "帳號或密碼錯誤，請重新確認。"},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    if not verify_user_password(user.user_id, password):
        return Response(
            {"code": "AUTH_FAILED", "message": "帳號或密碼錯誤，請重新確認。"},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    token = create_jwt_token(user)
    return Response(
        {
            "token": token,
            "user": AppUserSerializer(user).data,
        }
    )


@api_view(["POST"])
def reset_password(request):
    """A.2: Reset password by verifying user_id + registered APP_USER.email."""
    user_id = str(request.data.get("user_id", "")).strip()
    email = str(request.data.get("email", "")).strip().lower()
    new_password = str(request.data.get("new_password", ""))

    if not user_id or not email or not new_password:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請完整填寫帳號、註冊 Email 與新密碼。"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if len(new_password) < 6:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "新密碼長度至少需 6 個字元。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    user = AppUser.objects.filter(user_id=user_id).first()
    if not user or user.email.strip().lower() != email:
        return Response(
            {"code": "AUTH_FAILED", "message": "帳號與註冊 Email 不相符，無法重設密碼。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    set_user_password(user.user_id, new_password)
    return Response({"message": f"帳號 {user.user_id}（{user.name}）密碼重設成功，請使用新密碼登入。"})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_password(request):
    """Authenticated user changes their own password."""
    old_password = str(request.data.get("old_password", ""))
    new_password = str(request.data.get("new_password", ""))

    if not old_password or not new_password:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "請輸入目前密碼與新密碼。"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if len(new_password) < 6:
        return Response(
            {"code": "VALIDATION_ERROR", "message": "新密碼長度至少需 6 個字元。"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    if not verify_user_password(request.user.user_id, old_password):
        return Response(
            {"code": "AUTH_FAILED", "message": "目前密碼不正確。"},
            status=status.HTTP_400_BAD_REQUEST,
        )

    set_user_password(request.user.user_id, new_password)
    return Response({"message": "密碼已更新成功。"})


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def auth_me(request):
    return Response(AppUserSerializer(request.user).data)


# ==============================================================================
# Module B: Reference Data, Classroom Search/Filter & Weekly Calendar
# ==============================================================================


@api_view(["GET"])
def building_list(request):
    return Response(BuildingSerializer(Building.objects.all(), many=True).data)


@api_view(["GET"])
def equipment_list(request):
    return Response(EquipmentSerializer(Equipment.objects.all(), many=True).data)


@api_view(["GET"])
def period_list(request):
    return Response(PeriodSerializer(Period.objects.all(), many=True).data)


@api_view(["GET"])
def teacher_list(request):
    teachers = AppUser.objects.filter(user_type="教師").order_by("user_id")
    return Response(AppUserSerializer(teachers, many=True).data)


@api_view(["GET"])
def classroom_list(request):
    """
    B.1-B.5: Search & filter classrooms by keyword, building, type, status,
    min_capacity, multiple fixed equipments (AND), and date + period range availability.
    """
    qs = Classroom.objects.select_related("building").all()

    keyword = request.query_params.get("q", "").strip()
    if keyword:
        qs = qs.filter(Q(room_id__icontains=keyword) | Q(room_name__icontains=keyword))

    building_id = request.query_params.get("building_id", "").strip()
    if building_id:
        qs = qs.filter(building_id=building_id)

    room_type = request.query_params.get("room_type", "").strip()
    if room_type:
        qs = qs.filter(room_type=room_type)

    room_status = request.query_params.get("status", "").strip()
    if room_status:
        qs = qs.filter(status=room_status)

    min_capacity = request.query_params.get("min_capacity", "").strip()
    if min_capacity.isdigit():
        qs = qs.filter(capacity__gte=int(min_capacity))

    # Equipment AND filter: supports ?equipment=1,7 or ?equipment=1&equipment=7
    raw_equips = request.query_params.getlist("equipment")
    equip_ids: list[int] = []
    for item in raw_equips:
        for part in item.split(","):
            part = part.strip()
            if part.isdigit():
                equip_ids.append(int(part))

    if equip_ids:
        for eid in set(equip_ids):
            matching_rooms = ClassroomEquipment.objects.filter(equip_id=eid).values_list(
                "room_id", flat=True
            )
            qs = qs.filter(room_id__in=matching_rooms)

    # Availability check via V_OCCUPIED
    use_date = request.query_params.get("date", "").strip()
    start_period = request.query_params.get("start_period", "").strip()
    end_period = request.query_params.get("end_period", "").strip()
    only_available = request.query_params.get("only_available", "").lower() in ("true", "1", "yes")

    busy_rooms: set[str] | None = None
    if use_date:
        occ_qs = VOccupied.objects.filter(use_date=use_date)
        if start_period.isdigit() and end_period.isdigit():
            occ_qs = occ_qs.filter(
                period_id__gte=int(start_period),
                period_id__lte=int(end_period),
            )
        elif start_period.isdigit():
            occ_qs = occ_qs.filter(period_id=int(start_period))
        busy_rooms = set(occ_qs.values_list("room_id", flat=True))

        if only_available:
            qs = qs.filter(status="可用").exclude(room_id__in=busy_rooms)

    classrooms = list(qs)
    equip_map = _build_classroom_equip_map([c.room_id for c in classrooms])
    serializer = ClassroomSerializer(
        classrooms,
        many=True,
        context={"equip_map": equip_map, "busy_rooms": busy_rooms},
    )
    return Response(serializer.data)


@api_view(["GET"])
def classroom_detail(request, room_id: str):
    try:
        classroom = Classroom.objects.select_related("building").get(room_id=room_id)
    except Classroom.DoesNotExist:
        return Response({"message": f"找不到教室 {room_id}。"}, status=status.HTTP_404_NOT_FOUND)

    equip_map = _build_classroom_equip_map([classroom.room_id])
    data = ClassroomSerializer(classroom, context={"equip_map": equip_map}).data
    return Response(data)


@api_view(["GET"])
def weekly_calendar(request):
    """
    B.6: Weekly calendar view querying V_OCCUPIED.
    Params: room_id (optional), week_start (YYYY-MM-DD, defaults to current Monday), week_end.
    """
    room_id = request.query_params.get("room_id", "").strip()
    week_start_str = request.query_params.get("week_start", "").strip()
    week_end_str = request.query_params.get("week_end", "").strip()

    if week_start_str:
        try:
            start_dt = date.fromisoformat(week_start_str)
        except ValueError:
            return Response({"message": "week_start 日期格式錯誤（須為 YYYY-MM-DD）。"}, status=400)
    else:
        today = date.today()
        start_dt = today - timedelta(days=today.weekday())

    if week_end_str:
        try:
            end_dt = date.fromisoformat(week_end_str)
        except ValueError:
            return Response({"message": "week_end 日期格式錯誤（須為 YYYY-MM-DD）。"}, status=400)
    else:
        end_dt = start_dt + timedelta(days=6)

    qs = VOccupied.objects.filter(use_date__gte=start_dt, use_date__lte=end_dt)
    if room_id:
        qs = qs.filter(room_id=room_id)

    rows = list(
        qs.values(
            "room_id",
            "room_name",
            "use_date",
            "period_id",
            "start_time",
            "end_time",
            "app_type",
            "status",
            "app_id",
            "title",
        )
    )
    for r in rows:
        r["use_date"] = r["use_date"].isoformat()
        r["start_time"] = r["start_time"].strftime("%H:%M")
        r["end_time"] = r["end_time"].strftime("%H:%M")

    return Response(
        {
            "week_start": start_dt.isoformat(),
            "week_end": end_dt.isoformat(),
            "room_id": room_id or None,
            "slots": rows,
        }
    )


# ==============================================================================
# Module C & D: Applications (Apply, My Applications, Modify, Cancel)
# ==============================================================================


@api_view(["GET"])
@permission_classes([IsAuthenticated])
def my_applications(request):
    """
    D.1 & D.3: Query V_MY_APPLICATIONS filtered by applicant_id or advisor_id (BR17).
    """
    user: AppUser = request.user
    role = request.query_params.get("role", "applicant").strip()
    status_filter = request.query_params.get("status", "").strip()

    if role == "advisor":
        if user.user_type != "教師":
            return Response(
                {"code": "FORBIDDEN", "message": "僅教師身分可檢視負責教授名下申請清單。"},
                status=status.HTTP_403_FORBIDDEN,
            )
        qs = VMyApplications.objects.filter(advisor_id=user.user_id)
    else:
        qs = VMyApplications.objects.filter(applicant_id=user.user_id)

    if status_filter:
        qs = qs.filter(status=status_filter)

    apps = list(qs)
    slots_map = _build_slots_map([a.app_id for a in apps])
    serializer = VMyApplicationSerializer(apps, many=True, context={"slots_map": slots_map})
    return Response(serializer.data)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def create_application(request):
    """
    C.1 & C.2: Create an ordinary booking via DBA's `sp_apply` stored procedure.
    MySQL triggers enforce BR6, BR7, BR10 (30-day), BR11, BR12.
    """
    serializer = ApplicationCreateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data

    user: AppUser = request.user
    # Front-end applications always run on `default` (app_applicant) so student/teacher rules apply
    new_app_id = call_sp_apply(
        user_id=user.user_id,
        advisor_id=data.get("advisor_id"),
        event_name=data["event_name"],
        attendees=data["attendees"],
        note=data.get("note"),
        room_id=data["room_id"],
        use_date=data["use_date"].isoformat(),
        first_period=data["first_period"],
        last_period=data["last_period"],
        using="default",
    )

    app_view = VMyApplications.objects.get(app_id=new_app_id)
    slots_map = _build_slots_map([new_app_id])
    return Response(
        VMyApplicationSerializer(app_view, context={"slots_map": slots_map}).data,
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def application_detail_or_update(request, app_id: int):
    """
    D.2 (GET): View single application detail (BR17).
    C.3 (PATCH): Modify application fields and/or slots (triggers BR10 24h & BR15 auto-pending).
    """
    user: AppUser = request.user
    app_view = VMyApplications.objects.filter(app_id=app_id).first()
    if not app_view:
        return Response({"message": f"找不到申請單 #{app_id}。"}, status=status.HTTP_404_NOT_FOUND)

    # BR17 access control
    is_owner = app_view.applicant_id == user.user_id
    is_advisor = app_view.advisor_id == user.user_id
    is_admin = user.user_type == "管理者"
    if not (is_owner or is_advisor or is_admin):
        return Response(
            {"code": "BR17", "message": "您無權查看此申請單（BR17）。"},
            status=status.HTTP_403_FORBIDDEN,
        )

    if request.method == "GET":
        slots_map = _build_slots_map([app_id])
        return Response(VMyApplicationSerializer(app_view, context={"slots_map": slots_map}).data)

    # PATCH: only owner can edit on the front-end endpoint
    if not is_owner:
        return Response(
            {"code": "BR17", "message": "僅申請人本人可修改此申請單（BR17）。"},
            status=status.HTTP_403_FORBIDDEN,
        )

    serializer = ApplicationUpdateSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    data = serializer.validated_data

    prev_status = app_view.status

    with transaction.atomic(using="default"):
        # Only update columns permitted by r_applicant GRANT (event_name, attendees, note)
        app_updates = {}
        for field in ("event_name", "attendees", "note"):
            if field in data:
                app_updates[field] = data[field] if data[field] != "" else None
        if app_updates:
            Application.objects.using("default").filter(app_id=app_id).update(**app_updates)

        # Update individual BOOKING_SLOT rows (triggers BR10 24h, BR6, BR7, BR11, BR15)
        for item in data.get("slot_updates", []):
            updated = (
                BookingSlot.objects.using("default")
                .filter(slot_id=item["slot_id"], application_id=app_id)
                .update(
                    room_id=item["room_id"],
                    use_date=item["use_date"],
                    period_id=item["period_id"],
                )
            )
            if updated == 0:
                return Response(
                    {"message": f"找不到屬於申請單 #{app_id} 的時段 #{item['slot_id']}。"},
                    status=status.HTTP_404_NOT_FOUND,
                )

    refreshed = VMyApplications.objects.get(app_id=app_id)
    reverted_to_pending = prev_status == "核准" and refreshed.status == "待審"

    if data.get("slot_updates") or app_updates:
        detail = (
            "申請人已修改借用教室／時段，依 BR15 規定狀態已退回「待審」重新審核。"
            if reverted_to_pending
            else "申請人已更新申請單內容。"
        )
        record_notification(app_id, "異動通知", detail)

    slots_map = _build_slots_map([app_id])
    resp = VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data
    resp["reverted_to_pending"] = reverted_to_pending
    return Response(resp)


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def cancel_application(request, app_id: int):
    """
    C.4: Cancel own application (triggers BR8 status transition & BR10 24h rule).
    """
    user: AppUser = request.user
    app = Application.objects.filter(app_id=app_id).first()
    if not app:
        return Response({"message": f"找不到申請單 #{app_id}。"}, status=status.HTTP_404_NOT_FOUND)

    if app.applicant_id != user.user_id:
        return Response(
            {"code": "BR17", "message": "僅申請人本人可取消此申請單（BR17）。"},
            status=status.HTTP_403_FORBIDDEN,
        )

    # Update only `status` column (permitted by r_applicant GRANT)
    Application.objects.using("default").filter(app_id=app_id).update(status="取消")
    record_notification(app_id, "取消通知", "申請人已自行取消此教室借用申請。")

    refreshed = VMyApplications.objects.get(app_id=app_id)
    slots_map = _build_slots_map([app_id])
    return Response(VMyApplicationSerializer(refreshed, context={"slots_map": slots_map}).data)
