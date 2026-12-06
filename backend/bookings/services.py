from django.db import connections


def call_sp_apply(
    *,
    user_id: str,
    advisor_id: str | None,
    event_name: str,
    attendees: int,
    note: str | None,
    room_id: str,
    use_date: str,
    first_period: int,
    last_period: int,
    using: str = "default",
) -> int:
    """
    Call DBA's `sp_apply` stored procedure for consecutive period bookings.
    Uses `default` (`app_applicant`) for students/teachers or `admin_db` (`app_admin`) for admin proxy bookings.
    Returns the newly created `app_id`.
    """
    conn = connections[using]
    with conn.cursor() as cursor:
        cursor.execute("SET @sp_apply_new_app_id = NULL")
        cursor.execute(
            "CALL sp_apply(%s, %s, %s, %s, %s, %s, %s, %s, %s, @sp_apply_new_app_id)",
            [
                user_id,
                advisor_id,
                event_name,
                attendees,
                note,
                room_id,
                use_date,
                first_period,
                last_period,
            ],
        )
        cursor.execute("SELECT @sp_apply_new_app_id")
        row = cursor.fetchone()
        return int(row[0])


def call_sp_approve(
    *,
    app_id: int,
    approver_id: str,
    review_note: str | None = None,
    using: str = "admin_db",
) -> None:
    """Call DBA's `sp_approve` stored procedure (with FOR UPDATE row locks)."""
    conn = connections[using]
    with conn.cursor() as cursor:
        cursor.execute(
            "CALL sp_approve(%s, %s, %s)",
            [app_id, approver_id, review_note],
        )


def call_sp_reject(
    *,
    app_id: int,
    approver_id: str,
    review_note: str,
    using: str = "admin_db",
) -> None:
    """Call DBA's `sp_reject` stored procedure (review_note is required by CHECK constraint)."""
    conn = connections[using]
    with conn.cursor() as cursor:
        cursor.execute(
            "CALL sp_reject(%s, %s, %s)",
            [app_id, approver_id, review_note],
        )
