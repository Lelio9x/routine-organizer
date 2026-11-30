import re
import secrets
from datetime import datetime, timedelta, timezone

from fastapi import status
from sqlalchemy.orm import Session

from app.core.email import send_password_reset_email, send_verification_email
from app.core.security import create_access_token, hash_password, verify_password
from app.declarations.models import Declaration
from app.errors import AppError
from app.users.models import User
from app.users.schemas import (
    EmailRequest,
    ResetPasswordRequest,
    UserLogin,
    UserRegister,
    VerifyEmailRequest,
)

CODE_EXPIRATION_MINUTES = 15


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _generate_otp_code() -> str:
    return f"{secrets.randbelow(1000000):06d}"


def _validate_password_strength(password: str) -> None:
    has_min_length = len(password) >= 8
    has_upper = bool(re.search(r"[A-Z]", password))
    has_lower = bool(re.search(r"[a-z]", password))
    has_number = bool(re.search(r"\d", password))
    has_special = bool(re.search(r"[^A-Za-z0-9]", password))

    if not all([has_min_length, has_upper, has_lower, has_number, has_special]):
        raise AppError(
            "A senha deve ter no mínimo 8 caracteres, incluindo letra maiúscula, minúscula, número e símbolo.",
            status.HTTP_400_BAD_REQUEST,
        )


def register_user(db: Session, payload: UserRegister) -> User:
    _validate_password_strength(payload.password)

    normalized_email = payload.email.strip().lower()
    cleaned_name = payload.name.strip()
    code = _generate_otp_code()
    expires_at = _utc_now() + timedelta(minutes=CODE_EXPIRATION_MINUTES)

    existing_user = db.query(User).filter(User.email == normalized_email).first()
    if existing_user:
        if existing_user.is_verified:
            raise AppError("E-mail já cadastrado", status.HTTP_409_CONFLICT)

        existing_user.name = cleaned_name
        existing_user.password_hash = hash_password(payload.password)
        existing_user.verification_code = code
        existing_user.verification_code_expires_at = expires_at
        db.commit()
        db.refresh(existing_user)
        send_verification_email(existing_user.email, existing_user.name, code)
        return existing_user

    user = User(
        name=cleaned_name,
        email=normalized_email,
        password_hash=hash_password(payload.password),
        is_special=False,
        is_verified=False,
        verification_code=code,
        verification_code_expires_at=expires_at,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    send_verification_email(user.email, user.name, code)
    return user


def verify_email_code(db: Session, payload: VerifyEmailRequest) -> tuple[str, User]:
    normalized_email = payload.email.strip().lower()
    cleaned_code = payload.code.strip()

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        raise AppError("Conta não encontrada", status.HTTP_404_NOT_FOUND)

    if user.is_verified:
        token = create_access_token(user.id, user.name, user.is_special)
        return token, user

    if not user.verification_code or user.verification_code != cleaned_code:
        raise AppError("Código inválido. Confira os 6 dígitos enviados.", status.HTTP_400_BAD_REQUEST)

    if not user.verification_code_expires_at or user.verification_code_expires_at < _utc_now():
        raise AppError("Código expirado. Solicite um novo código.", status.HTTP_400_BAD_REQUEST)

    user.is_verified = True
    user.verification_code = None
    user.verification_code_expires_at = None
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.name, user.is_special)
    return token, user


def resend_verification_code(db: Session, payload: EmailRequest) -> None:
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        raise AppError("Conta não encontrada", status.HTTP_404_NOT_FOUND)

    if user.is_verified:
        raise AppError("Esta conta já foi verificada. Faça login normalmente.", status.HTTP_400_BAD_REQUEST)

    code = _generate_otp_code()
    user.verification_code = code
    user.verification_code_expires_at = _utc_now() + timedelta(minutes=CODE_EXPIRATION_MINUTES)
    db.commit()
    send_verification_email(user.email, user.name, code)


def authenticate_user(db: Session, payload: UserLogin) -> tuple[str, User]:
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise AppError("E-mail ou senha inválidos", status.HTTP_401_UNAUTHORIZED)

    if not user.is_verified:
        raise AppError(
            "Conta não verificada. Confirme o código de 6 dígitos enviado ao seu e-mail.",
            status.HTTP_403_FORBIDDEN,
        )

    if user.is_special:
        (
            db.query(Declaration)
            .filter(Declaration.user_id == user.id)
            .update({"is_unlocked": False})
        )
        db.commit()

    token = create_access_token(user.id, user.name, user.is_special)
    return token, user


def request_password_reset(db: Session, payload: EmailRequest) -> None:
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        return

    code = _generate_otp_code()
    user.reset_code = code
    user.reset_code_expires_at = _utc_now() + timedelta(minutes=CODE_EXPIRATION_MINUTES)
    db.commit()
    send_password_reset_email(user.email, user.name, code)


def reset_password(db: Session, payload: ResetPasswordRequest) -> None:
    _validate_password_strength(payload.new_password)

    normalized_email = payload.email.strip().lower()
    cleaned_code = payload.code.strip()

    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not user.reset_code or user.reset_code != cleaned_code:
        raise AppError("Código inválido ou e-mail incorreto.", status.HTTP_400_BAD_REQUEST)

    if not user.reset_code_expires_at or user.reset_code_expires_at < _utc_now():
        raise AppError("Código expirado. Peça um novo código de recuperação.", status.HTTP_400_BAD_REQUEST)

    user.password_hash = hash_password(payload.new_password)
    user.reset_code = None
    user.reset_code_expires_at = None
    user.is_verified = True
    db.commit()


def get_user_by_id(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise AppError("Usuário não encontrado", status.HTTP_404_NOT_FOUND)
    return user