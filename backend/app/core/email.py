import json
import os
import urllib.error
import urllib.request

from fastapi import status

from app.errors import AppError

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


def _send_email(to_email: str, to_name: str, subject: str, html_content: str, fallback_code: str) -> None:
    api_key = os.getenv("BREVO_API_KEY", "").strip()
    sender_email = os.getenv("EMAIL_SENDER", "").strip()
    sender_name = os.getenv("EMAIL_SENDER_NAME", "Organizador de Rotina").strip()

    if not api_key or not sender_email:
        print(f"[DEV EMAIL] Para: {to_email} | Assunto: {subject} | Codigo: {fallback_code}")
        return

    payload = {
        "sender": {"name": sender_name, "email": sender_email},
        "to": [{"email": to_email, "name": to_name}],
        "subject": subject,
        "htmlContent": html_content,
    }

    request = urllib.request.Request(
        BREVO_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "accept": "application/json",
            "api-key": api_key,
            "content-type": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            if response.status >= 400:
                raise AppError("Não foi possível enviar o e-mail.", status.HTTP_502_BAD_GATEWAY)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="ignore")
        print(f"[BREVO HTTP ERROR] {exc.code}: {body}")
        raise AppError(
            "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
            status.HTTP_502_BAD_GATEWAY,
        ) from exc
    except urllib.error.URLError as exc:
        print(f"[BREVO URL ERROR] {exc.reason}")
        raise AppError(
            "Falha de conexão ao enviar o e-mail. Tente novamente em instantes.",
            status.HTTP_502_BAD_GATEWAY,
        ) from exc


def send_verification_email(to_email: str, name: str, code: str) -> None:
    html = f"""
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #222;">
        <h2 style="color: #e85d56; margin-bottom: 8px;">Confirme seu e-mail</h2>
        <p>Olá, {name}!</p>
        <p>Use o código de 6 dígitos abaixo para ativar sua conta no <strong>Organizador de Rotina</strong>:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 16px; background: #f8f9fa; border-radius: 12px; margin: 20px 0;">
            {code}
        </div>
        <p style="font-size: 13px; color: #666;">Este código expira em 15 minutos. Se você não criou esta conta, ignore este e-mail.</p>
    </div>
    """
    _send_email(to_email, name, "Seu código de verificação - Organizador de Rotina", html, code)


def send_password_reset_email(to_email: str, name: str, code: str) -> None:
    html = f"""
    <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #222;">
        <h2 style="color: #e85d56; margin-bottom: 8px;">Redefinição de senha</h2>
        <p>Olá, {name}!</p>
        <p>Recebemos um pedido para redefinir sua senha no <strong>Organizador de Rotina</strong>. Digite o código abaixo no aplicativo:</p>
        <div style="font-size: 32px; font-weight: bold; letter-spacing: 8px; text-align: center; padding: 16px; background: #f8f9fa; border-radius: 12px; margin: 20px 0;">
            {code}
        </div>
        <p style="font-size: 13px; color: #666;">Este código expira em 15 minutos. Se você não pediu a troca de senha, ignore este e-mail.</p>
    </div>
    """
    _send_email(to_email, name, "Código para redefinir sua senha - Organizador de Rotina", html, code)