from datetime import datetime
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth import get_current_team
from config import SUBMISSION_DEADLINE
from database import Member, Submission, Team, get_db

router = APIRouter(prefix="/api/team", tags=["队伍"])


# ── 响应模型 ─────────────────────────────────────────────

class MemberOut(BaseModel):
    member_id: int
    name: str
    class_name: str
    phone: str
    role: str

    class Config:
        from_attributes = True


class SubmissionOut(BaseModel):
    submission_id: int
    file_name: str
    stored_name: str
    file_size: float
    upload_time: str


class TeamInfoOut(BaseModel):
    team_id: int
    username: str
    team_name: str
    track_name: str
    register_time: str
    info_confirmed_at: str | None
    final_submitted_at: str | None
    submission_deadline: str
    is_submission_closed: bool
    members: List[MemberOut]
    submissions: List[SubmissionOut]


# ── GET /api/team/info ───────────────────────────────────

@router.get("/info", response_model=TeamInfoOut)
def get_team_info(
    team: Team = Depends(get_current_team),
    db: Session = Depends(get_db),
):
    members = db.query(Member).filter(Member.team_id == team.team_id).all()
    submissions = (
        db.query(Submission)
        .filter(Submission.team_id == team.team_id)
        .order_by(Submission.upload_time.desc(), Submission.submission_id.desc())
        .all()
    )
    return TeamInfoOut(
        team_id=team.team_id,
        username=team.username,
        team_name=team.team_name,
        track_name=team.track_name,
        register_time=team.register_time.strftime("%Y-%m-%d %H:%M:%S"),
        info_confirmed_at=team.info_confirmed_at.strftime("%Y-%m-%d %H:%M:%S") if team.info_confirmed_at else None,
        final_submitted_at=team.final_submitted_at.strftime("%Y-%m-%d %H:%M:%S") if team.final_submitted_at else None,
        submission_deadline=SUBMISSION_DEADLINE.strftime("%Y-%m-%d %H:%M:%S"),
        is_submission_closed=datetime.now() >= SUBMISSION_DEADLINE,
        members=[MemberOut.model_validate(m) for m in members],
        submissions=[
            SubmissionOut(
                submission_id=s.submission_id,
                file_name=s.file_name,
                stored_name=Path(s.file_path).name,
                file_size=s.file_size,
                upload_time=s.upload_time.strftime("%Y-%m-%d %H:%M:%S"),
            )
            for s in submissions
        ],
    )


@router.post("/confirm-info", response_model=TeamInfoOut)
def confirm_team_info(
    team: Team = Depends(get_current_team),
    db: Session = Depends(get_db),
):
    if datetime.now() >= SUBMISSION_DEADLINE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="作品提交通道已关闭")

    if team.info_confirmed_at is None:
        team.info_confirmed_at = datetime.now()
        db.add(team)
        db.commit()
        db.refresh(team)

    return get_team_info(team=team, db=db)
