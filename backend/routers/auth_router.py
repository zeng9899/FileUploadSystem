from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth import create_access_token, verify_password
from database import Team, get_db

router = APIRouter(prefix="/api", tags=["认证"])


# ── 请求 / 响应模型 ──────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ── POST /api/login ──────────────────────────────────────

@router.post("/login", response_model=LoginResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    team = db.query(Team).filter(Team.username == body.username).first()
    if team is None or not verify_password(body.password, team.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
        )
    token = create_access_token(team.team_id)
    return LoginResponse(access_token=token)
