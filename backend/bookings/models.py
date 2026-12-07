from django.db import models


# ==============================================================================
# Core CLASSROOM_DB Tables (managed = False — 100% owned by DBA classroom_db.sql)
# ==============================================================================


class Building(models.Model):
    building_id = models.CharField(max_length=5, primary_key=True)
    building_name = models.CharField(max_length=30)
    address = models.CharField(max_length=100, null=True, blank=True)

    class Meta:
        managed = False
        db_table = "BUILDING"
        ordering = ["building_id"]

    def __str__(self):
        return f"{self.building_id} {self.building_name}"


class Equipment(models.Model):
    equip_id = models.AutoField(primary_key=True)
    equip_name = models.CharField(max_length=30, unique=True)

    class Meta:
        managed = False
        db_table = "EQUIPMENT"
        ordering = ["equip_id"]

    def __str__(self):
        return self.equip_name


class AppUser(models.Model):
    USER_TYPE_CHOICES = [
        ("學生", "學生"),
        ("教師", "教師"),
        ("管理者", "管理者"),
    ]

    user_id = models.CharField(max_length=10, primary_key=True)
    name = models.CharField(max_length=30)
    email = models.CharField(max_length=60, unique=True)
    phone = models.CharField(max_length=15, null=True, blank=True)
    dept = models.CharField(max_length=30)
    user_type = models.CharField(max_length=5, choices=USER_TYPE_CHOICES)

    class Meta:
        managed = False
        db_table = "APP_USER"
        ordering = ["user_type", "user_id"]

    @property
    def is_authenticated(self):
        return True

    def __str__(self):
        return f"{self.user_id} {self.name} ({self.user_type})"


class Period(models.Model):
    period_id = models.IntegerField(primary_key=True)
    start_time = models.TimeField()
    end_time = models.TimeField()

    class Meta:
        managed = False
        db_table = "PERIOD"
        ordering = ["period_id"]

    def __str__(self):
        return f"第 {self.period_id} 節 ({self.start_time.strftime('%H:%M')}-{self.end_time.strftime('%H:%M')})"


class Classroom(models.Model):
    ROOM_TYPE_CHOICES = [
        ("一般", "一般"),
        ("電腦", "電腦"),
        ("實驗", "實驗"),
        ("會議", "會議"),
    ]
    STATUS_CHOICES = [
        ("可用", "可用"),
        ("停用", "停用"),
    ]

    room_id = models.CharField(max_length=10, primary_key=True)
    building = models.ForeignKey(
        Building,
        on_delete=models.DO_NOTHING,
        db_column="building_id",
        related_name="classrooms",
    )
    room_name = models.CharField(max_length=30)
    capacity = models.IntegerField()
    room_type = models.CharField(max_length=10, choices=ROOM_TYPE_CHOICES)
    status = models.CharField(max_length=10, choices=STATUS_CHOICES, default="可用")

    class Meta:
        managed = False
        db_table = "CLASSROOM"
        ordering = ["room_id"]

    def __str__(self):
        return f"{self.room_id} {self.room_name}"


class ClassroomEquipment(models.Model):
    """
    M:N bridge table with composite PK (room_id, equip_id) in MySQL.
    Note: Django 5.1 requires a single primary_key field declaration;
    writes/updates on this table must always filter by both room_id and equip_id.
    """

    room = models.ForeignKey(
        Classroom,
        on_delete=models.CASCADE,
        db_column="room_id",
        primary_key=True,
        related_name="classroom_equipments",
    )
    equip = models.ForeignKey(
        Equipment,
        on_delete=models.DO_NOTHING,
        db_column="equip_id",
        related_name="classroom_equipments",
    )
    quantity = models.SmallIntegerField(default=1)

    class Meta:
        managed = False
        db_table = "CLASSROOM_EQUIPMENT"
        unique_together = (("room", "equip"),)

    def __str__(self):
        return f"{self.room_id} - {self.equip_id} x{self.quantity}"


class Application(models.Model):
    APP_TYPE_CHOICES = [
        ("一般借用", "一般借用"),
        ("上課佔用", "上課佔用"),
        ("校外借用", "校外借用"),
    ]
    STATUS_CHOICES = [
        ("待審", "待審"),
        ("核准", "核准"),
        ("駁回", "駁回"),
        ("取消", "取消"),
    ]

    app_id = models.AutoField(primary_key=True)
    app_type = models.CharField(max_length=5, choices=APP_TYPE_CHOICES, default="一般借用")
    applicant = models.ForeignKey(
        AppUser,
        on_delete=models.DO_NOTHING,
        db_column="applicant_id",
        related_name="submitted_applications",
    )
    advisor = models.ForeignKey(
        AppUser,
        on_delete=models.DO_NOTHING,
        db_column="advisor_id",
        null=True,
        blank=True,
        related_name="advised_applications",
    )
    approver = models.ForeignKey(
        AppUser,
        on_delete=models.DO_NOTHING,
        db_column="approver_id",
        null=True,
        blank=True,
        related_name="reviewed_applications",
    )
    event_name = models.CharField(max_length=50)
    org_name = models.CharField(max_length=50, null=True, blank=True)
    attendees = models.SmallIntegerField()
    note = models.CharField(max_length=200, null=True, blank=True)
    status = models.CharField(max_length=5, choices=STATUS_CHOICES, default="待審")
    apply_time = models.DateTimeField(auto_now_add=True)
    review_time = models.DateTimeField(null=True, blank=True)
    review_note = models.CharField(max_length=200, null=True, blank=True)

    class Meta:
        managed = False
        db_table = "APPLICATION"
        ordering = ["-apply_time", "-app_id"]

    def __str__(self):
        return f"#{self.app_id} {self.event_name} ({self.status})"


class BookingSlot(models.Model):
    slot_id = models.AutoField(primary_key=True)
    application = models.ForeignKey(
        Application,
        on_delete=models.CASCADE,
        db_column="app_id",
        related_name="slots",
    )
    room = models.ForeignKey(
        Classroom,
        on_delete=models.DO_NOTHING,
        db_column="room_id",
        related_name="booking_slots",
    )
    use_date = models.DateField()
    period = models.ForeignKey(
        Period,
        on_delete=models.DO_NOTHING,
        db_column="period_id",
        related_name="booking_slots",
    )

    class Meta:
        managed = False
        db_table = "BOOKING_SLOT"
        unique_together = (("application", "room", "use_date", "period"),)
        ordering = ["use_date", "period_id"]

    def __str__(self):
        return f"Slot#{self.slot_id} {self.room_id} {self.use_date} P{self.period_id}"


# ==============================================================================
# Read-only MySQL Views (managed = False)
# ==============================================================================


class VPending(models.Model):
    app_id = models.IntegerField(primary_key=True)
    apply_time = models.DateTimeField()
    event_name = models.CharField(max_length=50)
    attendees = models.SmallIntegerField()
    note = models.CharField(max_length=200, null=True)
    applicant_id = models.CharField(max_length=10)
    applicant = models.CharField(max_length=30)
    dept = models.CharField(max_length=30)
    advisor = models.CharField(max_length=30, null=True)
    first_date = models.DateField(null=True)
    n_slots = models.IntegerField()
    rooms = models.TextField(null=True)

    class Meta:
        managed = False
        db_table = "V_PENDING"
        ordering = ["apply_time", "app_id"]


class VOccupied(models.Model):
    """Read-only view of active (待審 / 核准) slots for weekly calendar."""

    room_id = models.CharField(max_length=10, primary_key=True)
    room_name = models.CharField(max_length=30)
    use_date = models.DateField()
    period_id = models.IntegerField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    app_type = models.CharField(max_length=5)
    status = models.CharField(max_length=5)
    app_id = models.IntegerField()
    title = models.CharField(max_length=50)

    class Meta:
        managed = False
        db_table = "V_OCCUPIED"
        ordering = ["use_date", "period_id", "room_id"]


class VMyApplications(models.Model):
    app_id = models.IntegerField(primary_key=True)
    applicant_id = models.CharField(max_length=10)
    applicant = models.CharField(max_length=30)
    advisor_id = models.CharField(max_length=10, null=True)
    advisor = models.CharField(max_length=30, null=True)
    app_type = models.CharField(max_length=5)
    event_name = models.CharField(max_length=50)
    attendees = models.SmallIntegerField()
    note = models.CharField(max_length=200, null=True)
    status = models.CharField(max_length=5)
    apply_time = models.DateTimeField()
    review_time = models.DateTimeField(null=True)
    review_note = models.CharField(max_length=200, null=True)
    reviewer = models.CharField(max_length=30, null=True)
    first_date = models.DateField(null=True)
    last_date = models.DateField(null=True)
    n_slots = models.IntegerField()

    class Meta:
        managed = False
        db_table = "V_MY_APPLICATIONS"
        ordering = ["-apply_time", "-app_id"]


class VNotifyContacts(models.Model):
    app_id = models.IntegerField(primary_key=True)
    event_name = models.CharField(max_length=50)
    status = models.CharField(max_length=5)
    review_note = models.CharField(max_length=200, null=True)
    applicant = models.CharField(max_length=30)
    applicant_email = models.CharField(max_length=60)
    advisor = models.CharField(max_length=30, null=True)
    advisor_email = models.CharField(max_length=60, null=True)

    class Meta:
        managed = False
        db_table = "V_NOTIFY_CONTACTS"


# ==============================================================================
# Application Meta Table (stored in SQLite `meta_db`, never touches CLASSROOM_DB)
# ==============================================================================


class NotificationLog(models.Model):
    """BR16 / Functional Map J.1 & J.2 simulated Email notification log."""

    EVENT_TYPE_CHOICES = [
        ("核准通知", "核准通知"),
        ("駁回通知", "駁回通知"),
        ("取消通知", "取消通知"),
        ("異動通知", "異動通知"),
    ]

    app_id = models.IntegerField(db_index=True)
    event_type = models.CharField(max_length=20, choices=EVENT_TYPE_CHOICES)
    recipients = models.TextField()
    subject = models.CharField(max_length=200)
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        managed = True
        db_table = "NOTIFICATION_LOG"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"[{self.event_type}] App#{self.app_id} -> {self.recipients}"


class UserCredential(models.Model):
    """
    Password credentials stored in `meta_db` (SQLite) so DBA's `CLASSROOM_DB.APP_USER`
    remains 100% unmodified. Stores PBKDF2-SHA256 password hashes only.
    """

    user_id = models.CharField(max_length=10, unique=True, db_index=True)
    password_hash = models.CharField(max_length=255)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        managed = True
        db_table = "USER_CREDENTIAL"

    def __str__(self):
        return f"Credential({self.user_id})"
