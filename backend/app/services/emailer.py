import logging
import smtplib
from email.message import EmailMessage

from app.config import get_settings

log = logging.getLogger("findly.email")


def email_configured() -> bool:
    return bool(get_settings().smtp_host)


def send_email(to: str, subject: str, body: str) -> bool:
    """Send through the configured SMTP server. Returns False (and sends nothing) when SMTP is not configured."""
    s = get_settings()
    if not s.smtp_host:
        log.info("SMTP is not configured, email was not sent")
        return False
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = s.smtp_from, to, subject
    msg.set_content(body)
    try:
        with smtplib.SMTP(s.smtp_host, s.smtp_port, timeout=10) as smtp:
            if s.smtp_username:
                smtp.starttls()
                smtp.login(s.smtp_username, s.smtp_password)
            smtp.send_message(msg)
        return True
    except (OSError, smtplib.SMTPException):
        log.exception("Email delivery failed")
        return False
