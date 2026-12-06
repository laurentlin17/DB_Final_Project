from django.conf import settings
from django.core.mail import send_mail

from .models import NotificationLog, VNotifyContacts


def record_notification(app_id: int, event_type: str, detail: str = "") -> NotificationLog | None:
    """
    BR16: Query V_NOTIFY_CONTACTS (via admin_db) to get applicant & advisor emails,
    record a simulated email entry in meta_db (NotificationLog), and emit via console mail backend.
    """
    contact = VNotifyContacts.objects.using("admin_db").filter(app_id=app_id).first()
    if not contact:
        return None

    recipients = [contact.applicant_email]
    if contact.advisor_email and contact.advisor_email not in recipients:
        recipients.append(contact.advisor_email)

    subject = f"[NYCU高雄校區教室借用] {event_type} - {contact.event_name} (#{contact.app_id})"
    lines = [
        f"申請編號：#{contact.app_id}",
        f"活動名稱：{contact.event_name}",
        f"申請人：{contact.applicant} ({contact.applicant_email})",
    ]
    if contact.advisor:
        lines.append(f"負責教授：{contact.advisor} ({contact.advisor_email})")
    lines.append(f"目前狀態：{contact.status}")
    if contact.review_note:
        lines.append(f"審核意見／備註：{contact.review_note}")
    if detail:
        lines.append(f"說明：{detail}")

    body = "\n".join(lines)

    log = NotificationLog.objects.using("meta_db").create(
        app_id=contact.app_id,
        event_type=event_type,
        recipients=", ".join(recipients),
        subject=subject,
        body=body,
    )

    send_mail(
        subject=subject,
        message=body,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=recipients,
        fail_silently=True,
    )
    return log
