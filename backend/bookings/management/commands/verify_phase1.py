from datetime import date, timedelta

from django.core.management.base import BaseCommand
from django.db import DatabaseError, connections

from bookings.exceptions import parse_business_rule_error
from bookings.models import (
    Application,
    AppUser,
    BookingSlot,
    Building,
    Classroom,
    ClassroomEquipment,
    Equipment,
    NotificationLog,
    Period,
    VMyApplications,
    VNotifyContacts,
    VOccupied,
    VPending,
)
from bookings.services import call_sp_apply, call_sp_approve, call_sp_reject


class Command(BaseCommand):
    help = "Verify Phase 1: MySQL 8.0 init, dual connections, managed=False models, views, and SPs."

    def handle(self, *args, **options):
        self.stdout.write(self.style.MIGRATE_HEADING("=== Phase 1 Verification ==="))

        # 1. Verify dual database connections & fn_is_admin_session()
        with connections["default"].cursor() as cur:
            cur.execute("SELECT USER()")
            (u_def,) = cur.fetchone()
        with connections["admin_db"].cursor() as cur:
            cur.execute("SELECT USER(), fn_is_admin_session()")
            u_adm, is_adm_adm = cur.fetchone()

        assert u_def.split("@")[0] == "app_applicant", f"Expected app_applicant, got {u_def}"
        assert u_adm.split("@")[0] == "app_admin" and is_adm_adm == 1, (
            f"Expected admin_db fn_is_admin_session()=1, got {u_adm} ({is_adm_adm})"
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"[PASS] Dual connections verified: default={u_def} (non-admin), "
                f"admin_db={u_adm} (fn_is_admin_session={is_adm_adm})"
            )
        )

        # 2. Verify all 8 managed=False tables are mapped & populated
        min_expected_counts = {
            "BUILDING": (Building, 3),
            "CLASSROOM": (Classroom, 7),
            "EQUIPMENT": (Equipment, 9),
            "CLASSROOM_EQUIPMENT": (ClassroomEquipment, 25),
            "PERIOD": (Period, 13),
            "APP_USER": (AppUser, 12),
            "APPLICATION": (Application, 25),
            "BOOKING_SLOT": (BookingSlot, 362),
        }
        for name, (model, min_expected) in min_expected_counts.items():
            actual = model.objects.count()
            assert actual >= min_expected, f"{name}: expected >= {min_expected}, got {actual}"
        self.stdout.write(self.style.SUCCESS("[PASS] All 8 unmanaged tables mapped & populated."))

        # 3. Verify all 4 MySQL Views (note: V_PENDING & V_NOTIFY_CONTACTS require admin_db)
        v_pending_cnt = VPending.objects.using("admin_db").count()
        v_occupied_cnt = VOccupied.objects.count()
        v_my_cnt = VMyApplications.objects.filter(applicant_id="313510001").count()
        v_notify_cnt = VNotifyContacts.objects.using("admin_db").count()
        assert v_occupied_cnt > 0
        assert v_my_cnt > 0
        assert v_notify_cnt >= 25
        self.stdout.write(
            self.style.SUCCESS(
                f"[PASS] All 4 views verified: V_PENDING={v_pending_cnt}, "
                f"V_OCCUPIED={v_occupied_cnt}, V_MY_APPLICATIONS(313510001)={v_my_cnt}, "
                f"V_NOTIFY_CONTACTS={v_notify_cnt}"
            )
        )

        # 4. Verify privilege isolation: app_applicant cannot call sp_approve
        denied = False
        try:
            call_sp_approve(app_id=22, approver_id="A001", review_note=None, using="default")
        except DatabaseError:
            denied = True
        assert denied, "Expected app_applicant to be denied EXECUTE on sp_approve"
        self.stdout.write(self.style.SUCCESS("[PASS] Privilege isolation verified: app_applicant denied sp_approve."))

        # 5. Verify SP round-trip + BR11 & BR6 Error 1644 interception
        test_date = (date.today() + timedelta(days=10)).isoformat()

        # 5a. BR11 closed room (dynamically pick a closed classroom if one exists)
        closed_room = Classroom.objects.filter(status="停用").first()
        if closed_room:
            br11_caught = None
            try:
                call_sp_apply(
                    user_id="313510001",
                    advisor_id="T001",
                    event_name="Phase1 BR11 測試",
                    attendees=10,
                    note=None,
                    room_id=closed_room.room_id,
                    use_date=test_date,
                    first_period=1,
                    last_period=1,
                    using="default",
                )
            except DatabaseError as exc:
                br11_caught = parse_business_rule_error(exc)
            assert br11_caught and br11_caught["code"] == "BR11", f"Expected BR11, got {br11_caught}"
            self.stdout.write(
                self.style.SUCCESS(f"[PASS] BR11 ({closed_room.room_id}) caught & translated: {br11_caught['message']}")
            )

        # 5b. Valid sp_apply -> BR6 clash -> sp_approve -> BR15 revert -> sp_reject -> cleanup
        open_room = Classroom.objects.filter(status="可用", capacity__gte=6).first()
        assert open_room is not None, "Expected at least one available classroom"
        new_app_id = call_sp_apply(
            user_id="313510002",
            advisor_id="T002",
            event_name="Phase1 整合驗證",
            attendees=6,
            note="verify_phase1",
            room_id=open_room.room_id,
            use_date=test_date,
            first_period=1,
            last_period=2,
            using="default",
        )
        soon_app_id = None
        try:
            br6_caught = None
            try:
                call_sp_apply(
                    user_id="313510003",
                    advisor_id="T001",
                    event_name="Phase1 BR6 衝突測試",
                    attendees=6,
                    note=None,
                    room_id=open_room.room_id,
                    use_date=test_date,
                    first_period=2,
                    last_period=2,
                    using="default",
                )
            except DatabaseError as exc:
                br6_caught = parse_business_rule_error(exc)
            assert br6_caught and br6_caught["code"] == "BR6", f"Expected BR6, got {br6_caught}"
            self.stdout.write(self.style.SUCCESS(f"[PASS] BR6 caught & translated: {br6_caught['message']}"))

            # Approve via sp_approve
            call_sp_approve(app_id=new_app_id, approver_id="A001", review_note="Phase1 OK", using="admin_db")
            approved = Application.objects.using("admin_db").get(app_id=new_app_id)
            assert approved.status == "核准" and approved.approver_id == "A001"
            self.stdout.write(self.style.SUCCESS(f"[PASS] sp_apply (#{new_app_id}) + sp_approve verified."))

            # BR15: modifying slot on approved app as app_applicant reverts status to 待審
            BookingSlot.objects.using("default").filter(application_id=new_app_id, period_id=2).update(period_id=3)
            reverted = Application.objects.using("admin_db").get(app_id=new_app_id)
            assert reverted.status == "待審", f"Expected BR15 revert to 待審, got {reverted.status}"
            self.stdout.write(self.style.SUCCESS("[PASS] BR15 verified: slot change reverted approved status to 待審."))

            # Reject via sp_reject
            call_sp_reject(app_id=new_app_id, approver_id="A001", review_note="Phase1 駁回測試", using="admin_db")
            rejected = Application.objects.using("admin_db").get(app_id=new_app_id)
            assert rejected.status == "駁回" and rejected.review_note == "Phase1 駁回測試"
            self.stdout.write(self.style.SUCCESS("[PASS] sp_reject verified."))

            # BR10 (15 minutes): today period 1 (08:00) is within 15 min / past -> app_applicant cannot cancel
            soon_app_id = call_sp_apply(
                user_id="313510002",
                advisor_id="T002",
                event_name="BR10 15分鐘測試",
                attendees=6,
                note=None,
                room_id=open_room.room_id,
                use_date=date.today().isoformat(),
                first_period=1,
                last_period=1,
                using="default",
            )
            br10_caught = None
            try:
                Application.objects.using("default").filter(app_id=soon_app_id).update(status="取消")
            except DatabaseError as exc:
                br10_caught = parse_business_rule_error(exc)
            assert br10_caught and br10_caught["code"] == "BR10", f"Expected BR10, got {br10_caught}"
            self.stdout.write(self.style.SUCCESS(f"[PASS] BR10 (15m) caught & translated: {br10_caught['message']}"))
        finally:
            # Clean up temporary test rows via admin_db
            ids_to_clean = [i for i in (new_app_id, soon_app_id) if i is not None]
            Application.objects.using("admin_db").filter(app_id__in=ids_to_clean).delete()

        # 6. Verify meta_db (NotificationLog)
        NotificationLog.objects.count()
        self.stdout.write(self.style.SUCCESS("[PASS] meta_db (NotificationLog) ready."))
        self.stdout.write(self.style.SUCCESS("=== Phase 1 ALL CHECKS PASSED ==="))
