from django.urls import path
from . import admin_views, views

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    # Module A: Auth (Password Login, Reset & Change Password)
    path("auth/demo-users/", views.demo_users_list, name="demo-users"),
    path("auth/login/", views.sso_login, name="sso-login"),
    path("auth/reset-password/", views.reset_password, name="reset-password"),
    path("auth/change-password/", views.change_password, name="change-password"),
    path("auth/me/", views.auth_me, name="auth-me"),
    # Module B: Reference Data, Classrooms & Weekly Calendar
    path("buildings/", views.building_list, name="building-list"),
    path("equipment/", views.equipment_list, name="equipment-list"),
    path("periods/", views.period_list, name="period-list"),
    path("teachers/", views.teacher_list, name="teacher-list"),
    path("classrooms/", views.classroom_list, name="classroom-list"),
    path("classrooms/<str:room_id>/", views.classroom_detail, name="classroom-detail"),
    path("calendar/", views.weekly_calendar, name="weekly-calendar"),
    # Module C & D: Student / Teacher Applications
    path("applications/my/", views.my_applications, name="my-applications"),
    path("applications/", views.create_application, name="create-application"),
    path("applications/<int:app_id>/", views.application_detail_or_update, name="application-detail"),
    path("applications/<int:app_id>/cancel/", views.cancel_application, name="cancel-application"),
    # Module E & F: Admin Review & All Applications
    path("admin/pending/", admin_views.admin_pending_list, name="admin-pending"),
    path("admin/applications/", admin_views.admin_application_list, name="admin-applications"),
    path(
        "admin/applications/<int:app_id>/approve/",
        admin_views.admin_approve_application,
        name="admin-approve",
    ),
    path(
        "admin/applications/<int:app_id>/reject/",
        admin_views.admin_reject_application,
        name="admin-reject",
    ),
    path(
        "admin/applications/<int:app_id>/",
        admin_views.admin_update_application,
        name="admin-update-application",
    ),
    path(
        "admin/applications/<int:app_id>/cancel/",
        admin_views.admin_cancel_application,
        name="admin-cancel-application",
    ),
    # Module G: Admin Booking Registration
    path("admin/bookings/internal/", admin_views.admin_booking_internal, name="admin-booking-internal"),
    path("admin/bookings/outside/", admin_views.admin_booking_outside, name="admin-booking-outside"),
    path(
        "admin/bookings/import-schedule/",
        admin_views.admin_import_schedule,
        name="admin-import-schedule",
    ),
    path(
        "admin/bookings/import-schedule-csv/",
        admin_views.admin_import_schedule_csv,
        name="admin-import-schedule-csv",
    ),
    # Module H: Admin Classroom & Equipment Management
    path("admin/classrooms/", admin_views.admin_create_classroom, name="admin-create-classroom"),
    path(
        "admin/classrooms/<str:room_id>/",
        admin_views.admin_update_classroom,
        name="admin-update-classroom",
    ),
    path("admin/equipment/", admin_views.admin_create_equipment, name="admin-create-equipment"),
    # Module I: Admin User Management
    path("admin/users/", admin_views.admin_user_list_create, name="admin-users"),
    path("admin/users/<str:user_id>/", admin_views.admin_update_user, name="admin-update-user"),
    path(
        "admin/users/<str:user_id>/reset-password/",
        admin_views.admin_reset_user_password,
        name="admin-reset-user-password",
    ),
    # Module J: Admin Notification Logs
    path("admin/notifications/", admin_views.admin_notification_list, name="admin-notifications"),
]
