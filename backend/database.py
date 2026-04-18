from datetime import datetime

from sqlalchemy import (
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    create_engine,
    inspect,
    text,
)
from sqlalchemy.orm import declarative_base, relationship, sessionmaker

from config import DATABASE_URL

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# ── 数据库模型 ──────────────────────────────────────────────


class Team(Base):
    __tablename__ = "team"

    team_id = Column(Integer, primary_key=True, autoincrement=True)
    username = Column(String(64), unique=True, nullable=False, index=True)
    password_hash = Column(String(256), nullable=False)
    team_name = Column(String(128), nullable=False)
    track_name = Column(String(128), nullable=False)
    register_time = Column(DateTime, default=datetime.now)
    info_confirmed_at = Column(DateTime, nullable=True)
    final_submitted_at = Column(DateTime, nullable=True)

    members = relationship("Member", back_populates="team", cascade="all, delete-orphan")
    submissions = relationship("Submission", back_populates="team", cascade="all, delete-orphan")


class Member(Base):
    __tablename__ = "member"

    member_id = Column(Integer, primary_key=True, autoincrement=True)
    team_id = Column(Integer, ForeignKey("team.team_id"), nullable=False)
    name = Column(String(64), nullable=False)
    class_name = Column(String(128), nullable=False)
    phone = Column(String(20), nullable=False)
    role = Column(String(10), nullable=False)  # "队长" / "队员"

    team = relationship("Team", back_populates="members")


class Submission(Base):
    __tablename__ = "submission"

    submission_id = Column(Integer, primary_key=True, autoincrement=True)
    team_id = Column(Integer, ForeignKey("team.team_id"), nullable=False)
    file_path = Column(Text, nullable=False)
    file_name = Column(String(256), nullable=False)
    file_size = Column(Float, nullable=False)  # 字节
    upload_time = Column(DateTime, default=datetime.now)

    team = relationship("Team", back_populates="submissions")


# ── 建表 & DB 依赖 ──────────────────────────────────────────


def init_db():
    """创建所有表（如不存在）"""
    Base.metadata.create_all(bind=engine)
    _migrate_existing_db()


def _migrate_existing_db():
    inspector = inspect(engine)
    team_columns = {col["name"] for col in inspector.get_columns("team")}

    statements = []
    if "info_confirmed_at" not in team_columns:
        statements.append("ALTER TABLE team ADD COLUMN info_confirmed_at DATETIME")
    if "final_submitted_at" not in team_columns:
        statements.append("ALTER TABLE team ADD COLUMN final_submitted_at DATETIME")

    if not statements:
        return

    with engine.begin() as conn:
        for stmt in statements:
            conn.execute(text(stmt))


def get_db():
    """FastAPI 依赖注入：每个请求一个 Session"""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
