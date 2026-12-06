from django.urls import path
from . import views

urlpatterns = [
    path("health/", views.health_check, name="health-check"),
    # Module A: Auth (Simulated SSO)
    path("auth/demo-users/", views.demo_users_list, name="demo-users"),
    path("auth/login/", views.sso_login, name="sso-login"),
    path("auth/me/", views.auth_me, name="auth-me"),
    # Module B: Reference Data, Classrooms & Weekly Calendar
    path("buildings/", views.building_list, name="building-list"),
    path("equipment/", views.equipment_list, name="equipment-list"),
    path("periods/", views.period_list, name="period-list"),
    path("teachers/", views.teacher_list, name="teacher-list"),
    path("classrooms/", views.classroom_list, name="classroom-list"),
    path("classrooms/<str:room_id>/", views.classroom_detail, name="classroom-detail"),
    path("calendar/", views.weekly_calendar, name="weekly-calendar"),
    # Module C & D: Applications
    path("applications/my/", views.my_applications, name="my-applications"),
    path("applications/", views.create_application, name="create-application"),
    path("applications/<int:app_id>/", views.application_detail_or_update, name="application-detail"),
    path("applications/<int:app_id>/cancel/", views.cancel_application, name="cancel-application"),
]
