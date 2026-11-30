from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.users import service
from app.users.schemas import (
    EmailRequest,
    MessageResponse,
    RegisterResponse,
    ResetPasswordRequest,
    TokenResponse,
    UserLogin,
    UserRegister,
    UserResponse,
    VerifyEmailRequest,
)
from app.users.service import (
    authenticate_user,
    register_user,
    request_password_reset,
    resend_verification_code,
    reset_password,
    verify_email_code,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    user = register_user(db, payload)
    return RegisterResponse(
        message="Enviamos um código de 6 dígitos para o seu e-mail.",
        email=user.email,
        requires_verification=True,
    )


@router.post("/verify-email", response_model=TokenResponse)
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    token, user = verify_email_code(db, payload)
    return TokenResponse(access_token=token, user=user)


@router.post("/resend-verification", response_model=MessageResponse)
def resend_verification(payload: EmailRequest, db: Session = Depends(get_db)):
    resend_verification_code(db, payload)
    return MessageResponse(message="Enviamos um novo código de 6 dígitos para o seu e-mail.")


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    token, user = authenticate_user(db, payload)
    return TokenResponse(access_token=token, user=user)


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(payload: EmailRequest, db: Session = Depends(get_db)):
    request_password_reset(db, payload)
    return MessageResponse(
        message="Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos."
    )


@router.post("/reset-password", response_model=MessageResponse)
def confirm_reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    reset_password(db, payload)
    return MessageResponse(message="Senha atualizada com sucesso! Agora você já pode entrar.")