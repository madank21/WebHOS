import hmac
from fastapi import Cookie, Depends, Header, HTTPException, Request, Response, status
from typing import Optional
from collections.abc import Callable
from app.config import settings
from app.database.session_pool import session_registry, UserSession

def get_current_session(
    request: Request,
    response: Response,
    session_id: Optional[str] = Cookie(None, alias="session_id"),
    csrf_cookie: Optional[str] = Cookie(None, alias="csrf_token"),
    csrf_header: Optional[str] = Header(None, alias="X-CSRF-Token"),
) -> UserSession:
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid authentication token"
        )
    session = session_registry.get_session(session_id)
    if not session:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or invalid"
        )

    if request.method.upper() not in {"GET", "HEAD", "OPTIONS"}:
        if (
            not csrf_cookie
            or not csrf_header
            or not hmac.compare_digest(session.csrf_token, csrf_cookie)
            or not hmac.compare_digest(session.csrf_token, csrf_header)
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="CSRF validation failed."
            )

    response.set_cookie(
        key="session_id",
        value=session.session_id,
        max_age=settings.SESSION_IDLE_TIMEOUT_SECONDS,
        httponly=True,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="lax",
        path="/api",
    )
    response.set_cookie(
        key="csrf_token",
        value=session.csrf_token,
        max_age=settings.SESSION_IDLE_TIMEOUT_SECONDS,
        httponly=False,
        secure=settings.SESSION_COOKIE_SECURE,
        samesite="lax",
        path="/",
    )
    return session


def require_roles(*allowed_roles: str) -> Callable[..., UserSession]:
    def role_dependency(session: UserSession = Depends(get_current_session)) -> UserSession:
        if session.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your role is not permitted to access this resource."
            )
        return session

    return role_dependency
