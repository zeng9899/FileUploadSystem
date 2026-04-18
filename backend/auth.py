from datetime import datetime, timedelta

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy.orm import Session

from config import ACCESS_TOKEN_EXPIRE_MINUTES, ALGORITHM, SECRET_KEY
from database import Team, get_db

# ── 密码哈希工具 ─────────────────────────────────────────

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def hash_password(plain: str) -> str:
    return pwd_context.hash(plain)


def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)


# ── JWT 工具 ─────────────────────────────────────────────

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/login")


def create_access_token(team_id: int) -> str:
    expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {"sub": str(team_id), "exp": expire}
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


# ── FastAPI 鉴权依赖 ─────────────────────────────────────

def get_current_team(
    token: str = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Team:
    """
    从 JWT Token 中解析 team_id，并从数据库查出 Team 对象。
    作为路由的 Depends 注入使用。
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="无效的认证凭据",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        team_id_str: str = payload.get("sub")
        if team_id_str is None:
            raise credentials_exception
        team_id = int(team_id_str)
    except (JWTError, ValueError):
        raise credentials_exception

    team = db.query(Team).filter(Team.team_id == team_id).first()
    if team is None:
        raise credentials_exception
    return team
