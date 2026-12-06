from datetime import datetime, timedelta

import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication
from rest_framework.exceptions import AuthenticationFailed

from .models import AppUser

JWT_ALGORITHM = "HS256"
JWT_EXP_HOURS = 24


def create_jwt_token(user: AppUser) -> str:
    payload = {
        "user_id": user.user_id,
        "name": user.name,
        "user_type": user.user_type,
        "exp": datetime.utcnow() + timedelta(hours=JWT_EXP_HOURS),
        "iat": datetime.utcnow(),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=JWT_ALGORITHM)


class ClassroomJWTAuthentication(BaseAuthentication):
    """Authenticate requests via `Authorization: Bearer <token>` against APP_USER."""

    keyword = "Bearer"

    def authenticate(self, request):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith(f"{self.keyword} "):
            return None

        token = auth_header[len(self.keyword) + 1 :].strip()
        if not token:
            return None

        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[JWT_ALGORITHM])
        except jwt.ExpiredSignatureError:
            raise AuthenticationFailed("登入憑證已過期，請重新登入。")
        except jwt.InvalidTokenError:
            raise AuthenticationFailed("無效的登入憑證。")

        user_id = payload.get("user_id")
        try:
            user = AppUser.objects.get(user_id=user_id)
        except AppUser.DoesNotExist:
            raise AuthenticationFailed("找不到對應的使用者帳號。")

        return (user, token)
