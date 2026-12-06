from django.db import connections
from rest_framework.decorators import api_view
from rest_framework.response import Response

from .models import (
    Application,
    AppUser,
    BookingSlot,
    Building,
    Classroom,
    ClassroomEquipment,
    Equipment,
    Period,
)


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
