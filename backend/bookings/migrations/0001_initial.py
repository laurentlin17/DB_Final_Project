from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="NotificationLog",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("app_id", models.IntegerField(db_index=True)),
                (
                    "event_type",
                    models.CharField(
                        choices=[
                            ("核准通知", "核准通知"),
                            ("駁回通知", "駁回通知"),
                            ("取消通知", "取消通知"),
                            ("異動通知", "異動通知"),
                        ],
                        max_length=20,
                    ),
                ),
                ("recipients", models.TextField()),
                ("subject", models.CharField(max_length=200)),
                ("body", models.TextField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
            ],
            options={
                "db_table": "NOTIFICATION_LOG",
                "ordering": ["-created_at", "-id"],
                "managed": True,
            },
        ),
    ]
