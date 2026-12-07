class ClassroomDBRouter:
    """
    Route managed Django/meta models (e.g. NotificationLog) to `meta_db` (SQLite),
    so CLASSROOM_DB remains 100% untouched by Django migrations.
    Unmanaged CLASSROOM_DB models default to `default` (`app_applicant`)
    and can explicitly switch to `admin_db` (`app_admin`) via `.using('admin_db')`.
    """

    META_MODEL_NAMES = {"notificationlog", "usercredential"}
    META_APP_LABELS = {"auth", "contenttypes", "sessions", "admin"}

    def _is_meta(self, model):
        return (
            model._meta.app_label in self.META_APP_LABELS
            or model._meta.model_name in self.META_MODEL_NAMES
        )

    def db_for_read(self, model, **hints):
        if self._is_meta(model):
            return "meta_db"
        return "default"

    def db_for_write(self, model, **hints):
        if self._is_meta(model):
            return "meta_db"
        return "default"

    def allow_relation(self, obj1, obj2, **hints):
        return True

    def allow_migrate(self, db, app_label, model_name=None, **hints):
        if app_label in self.META_APP_LABELS or model_name in self.META_MODEL_NAMES:
            return db == "meta_db"
        return False
