"""
初始化数据库并写入示例数据，方便开发/测试。
运行方式: python init_db.py
"""

from datetime import datetime

from auth import hash_password
from database import Base, Member, SessionLocal, Submission, Team, engine


def main():
    # 建表
    Base.metadata.create_all(bind=engine)
    print("✅ 数据库表已创建")

    db = SessionLocal()

    # 如果已经有数据则跳过
    if db.query(Team).first():
        print("⚠️  数据库已有数据，跳过初始化")
        db.close()
        return

    # ── 插入示例队伍 ─────────────────────────────────────
    team = Team(
        username="team_alpha",
        password_hash=hash_password("123456"),
        team_name="量子先锋队",
        track_name="高级机器人赛道",
        register_time=datetime(2024, 10, 15, 9, 30, 0),
    )
    db.add(team)
    db.flush()  # 获取 team_id

    # ── 插入示例队员 ─────────────────────────────────────
    members = [
        Member(team_id=team.team_id, name="张三", class_name="计算机2201班", phone="13800000001", role="队长"),
        Member(team_id=team.team_id, name="李四", class_name="电子信息2202班", phone="13800000002", role="队员"),
        Member(team_id=team.team_id, name="王五", class_name="自动化2203班", phone="13800000003", role="队员"),
    ]
    db.add_all(members)

    db.commit()
    db.close()

    print("✅ 示例数据已写入")
    print("   账号: team_alpha")
    print("   密码: 123456")


if __name__ == "__main__":
    main()
