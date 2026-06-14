from fastapi import Depends, Header
from jose import JWTError, jwt
from app.config import settings
from app.utils.errors import UnauthorizedError


def verify_token(authorization: str | None = Header(default=None, alias="Authorization")) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise UnauthorizedError()
    token = authorization.removeprefix("Bearer ")
    try:
        payload = jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
        return payload
    except JWTError:
        raise UnauthorizedError("Invalid or expired token")


def require_auth(payload: dict = Depends(verify_token)) -> dict:
    return payload


def require_admin(payload: dict = Depends(verify_token)) -> dict:
    if payload.get("role") != "admin":
        raise UnauthorizedError("Admin role required")
    return payload
