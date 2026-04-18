import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from auth import get_current_team
from config import ALLOWED_EXTENSIONS, CHUNK_SIZE, MAX_FILE_SIZE, SUBMISSION_DEADLINE, UPLOAD_DIR
from database import Submission, Team, get_db

router = APIRouter(prefix="/api", tags=["上传"])


# ── 响应模型 ─────────────────────────────────────────────


class UploadResult(BaseModel):
    file_name: str
    file_size: int
    submission_id: int


class UploadResponse(BaseModel):
    uploaded: List[UploadResult]


class FinalizeResponse(BaseModel):
    detail: str
    final_submitted_at: str


# ── 工具函数 ─────────────────────────────────────────────


def _validate_extension(filename: str) -> None:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"不允许的文件类型 '{ext}'，仅支持 {', '.join(ALLOWED_EXTENSIONS)}",
        )


def _safe_filename(team_id: int, original: str) -> str:
    """生成唯一文件名：team_{id}_{uuid}_{原名}（临时存储用）"""
    ext = Path(original).suffix.lower()
    stem = Path(original).stem
    unique = uuid.uuid4().hex[:8]
    return f"team_{team_id}_{unique}_{stem}{ext}"


def _sanitize(s: str) -> str:
    """移除文件名中不安全的字符"""
    return re.sub(r'[\\/:*?"<>|]', '_', s).strip()


def _submission_filename(track_name: str, team_name: str, original: str) -> str:
    """确认提交后的命名：赛道-队伍名称-原始文件名"""
    ext = Path(original).suffix.lower()
    stem = Path(original).stem
    return f"{_sanitize(track_name)}-{_sanitize(team_name)}-{_sanitize(stem)}{ext}"


def _ensure_submission_open(team: Team) -> None:
    if datetime.now() >= SUBMISSION_DEADLINE:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="作品提交通道已关闭")
    if team.final_submitted_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="最终作品已提交，不能再修改")


# ── POST /api/upload ─────────────────────────────────────


@router.post("/upload", response_model=UploadResponse)
async def upload_files(
    request: Request,
    files: List[UploadFile],
    team: Team = Depends(get_current_team),
    db: Session = Depends(get_db),
):
    """
    多文件上传，支持单个文件最大 1 GB。
    采用流式分块写入，不会将整个文件加载到内存。
    """
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="至少上传一个文件",
        )

    _ensure_submission_open(team)

    if team.info_confirmed_at is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="请先确认报名信息无误",
        )

    # 先通过 Content-Length 做粗略预检（可能被客户端伪造，后续还会精确校验）
    content_length = request.headers.get("content-length")
    if content_length and int(content_length) > MAX_FILE_SIZE * len(files):
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="请求体超过允许的最大大小",
        )

    results: List[UploadResult] = []

    for file in files:
        # 1. 校验扩展名
        _validate_extension(file.filename)

        # 2. 准备落盘路径（草稿状态下沿用临时命名）
        temp_name = _safe_filename(team.team_id, file.filename)
        dest_path = UPLOAD_DIR / temp_name

        # 3. 流式分块写入
        total_written = 0
        try:
            with open(dest_path, "wb") as f:
                while True:
                    chunk = await file.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    total_written += len(chunk)
                    # 精确校验：写入过程中实时检测大小
                    if total_written > MAX_FILE_SIZE:
                        f.close()
                        dest_path.unlink(missing_ok=True)  # 删除不完整文件
                        raise HTTPException(
                            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                            detail=f"文件 '{file.filename}' 超过 1 GB 限制",
                        )
                    f.write(chunk)
        except HTTPException:
            raise  # 重新抛出 413
        except Exception as e:
            dest_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail=f"文件 '{file.filename}' 保存失败: {str(e)}",
            )

        # 4. 写入数据库
        submission = Submission(
            team_id=team.team_id,
            file_path=str(dest_path),
            file_name=file.filename,
            file_size=total_written,
            upload_time=datetime.now(),
        )
        db.add(submission)
        db.commit()
        db.refresh(submission)

        results.append(
            UploadResult(
                file_name=file.filename,
                file_size=total_written,
                submission_id=submission.submission_id,
            )
        )

    return UploadResponse(uploaded=results)


@router.delete("/upload/{submission_id}")
def delete_uploaded_file(
    submission_id: int,
    team: Team = Depends(get_current_team),
    db: Session = Depends(get_db),
):
    _ensure_submission_open(team)

    submission = (
        db.query(Submission)
        .filter(Submission.submission_id == submission_id, Submission.team_id == team.team_id)
        .first()
    )
    if submission is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="文件不存在")

    Path(submission.file_path).unlink(missing_ok=True)
    db.delete(submission)
    db.commit()
    return {"detail": "文件已删除"}


@router.post("/upload/finalize", response_model=FinalizeResponse)
def finalize_submission(
    team: Team = Depends(get_current_team),
    db: Session = Depends(get_db),
):
    _ensure_submission_open(team)

    if team.info_confirmed_at is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="请先确认报名信息无误")

    submissions = (
        db.query(Submission)
        .filter(Submission.team_id == team.team_id)
        .order_by(Submission.upload_time.asc(), Submission.submission_id.asc())
        .all()
    )
    if not submissions:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="请先上传至少一个作品压缩包")

    for submission in submissions:
        source_path = Path(submission.file_path)
        if not source_path.exists():
            raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"文件不存在：{submission.file_name}")

        final_name = _submission_filename(team.track_name, team.team_name, submission.file_name)
        dest_path = UPLOAD_DIR / final_name
        if dest_path.exists() and dest_path.resolve() != source_path.resolve():
            ext = source_path.suffix.lower()
            stem = Path(final_name).stem
            dest_path = UPLOAD_DIR / f"{stem}_{uuid.uuid4().hex[:6]}{ext}"

        if dest_path.resolve() != source_path.resolve():
            source_path.rename(dest_path)
            submission.file_path = str(dest_path)
        db.add(submission)

    team.final_submitted_at = datetime.now()
    db.add(team)
    db.commit()
    db.refresh(team)

    return FinalizeResponse(
        detail="最终作品已确认提交",
        final_submitted_at=team.final_submitted_at.strftime("%Y-%m-%d %H:%M:%S"),
    )


@router.get("/upload/{submission_id}/download")
def download_uploaded_file(
    submission_id: int,
    team: Team = Depends(get_current_team),
    db: Session = Depends(get_db),
):
    submission = (
        db.query(Submission)
        .filter(Submission.submission_id == submission_id, Submission.team_id == team.team_id)
        .first()
    )
    if submission is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="文件不存在")

    file_path = Path(submission.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="文件不存在")

    return FileResponse(path=file_path, filename=file_path.name, media_type="application/octet-stream")
