"""
从 Excel 报名表导入数据到 SQLite，并为每个队长生成用户名(手机号)和8位随机密码。
同时输出 CSV 文件到 scripts/ 目录，方便分发给参赛队伍。

运行方式: cd backend && python import_data.py
"""

import csv
import os
import random
import string
import sys
from datetime import datetime
from pathlib import Path

import openpyxl

# 确保能导入同目录模块
sys.path.insert(0, os.path.dirname(__file__))

from auth import hash_password
from database import Base, Member, SessionLocal, Team, engine

EXCEL_PATH = Path(__file__).resolve().parent.parent / "scripts" / "'创新杯'比赛报名信息填写.xlsx"
CSV_OUTPUT = Path(__file__).resolve().parent.parent / "scripts" / "队伍账号密码.csv"


def generate_password(length: int = 8) -> str:
    """生成8位随机密码（含大小写字母和数字，无易混淆字符）"""
    chars = string.ascii_letters + string.digits
    # 去掉易混淆字符 0O1lI
    chars = chars.translate(str.maketrans("", "", "0O1lI"))
    return "".join(random.choice(chars) for _ in range(length))


def parse_datetime(val) -> datetime:
    """将 Excel 中的日期时间值转换为 datetime"""
    if isinstance(val, datetime):
        return val
    if isinstance(val, str):
        for fmt in ("%Y/%m/%d %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
            try:
                return datetime.strptime(val, fmt)
            except ValueError:
                continue
    return datetime.now()


def main():
    # 1. 建表
    Base.metadata.create_all(bind=engine)
    print("✅ 数据库表已创建")

    # 2. 检查是否已有数据
    db = SessionLocal()
    if db.query(Team).first():
        print("⚠️  数据库已有数据。如需重新导入，请先删除 backend/data.db")
        db.close()
        return

    # 3. 读取 Excel
    if not EXCEL_PATH.exists():
        print(f"❌ 找不到 Excel 文件: {EXCEL_PATH}")
        return

    wb = openpyxl.load_workbook(str(EXCEL_PATH))
    ws = wb.active

    # 表头: 序号(0), 提交答卷时间(1), 所用时间(2), 来源(3), 来源详情(4), 来自IP(5),
    #        队伍名称(6), 报名赛道(7), 队长姓名(8), 队长班级(9), 联系电话(10), 队员数量(11)
    rows = list(ws.iter_rows(min_row=2, values_only=True))  # 跳过表头

    credentials = []  # 存储 (队伍名称, 赛道, 队长姓名, 用户名, 密码)

    for row in rows:
        if row[0] is None:
            continue  # 跳过空行

        team_name = str(row[6]).strip()
        track_name = str(row[7]).strip()
        captain_name = str(row[8]).strip()
        captain_class = str(row[9]).strip()
        phone = str(row[10]).strip()
        member_count = int(row[11]) if row[11] else 1
        register_time = parse_datetime(row[1])

        # 用户名 = 手机号, 密码 = 8位随机
        username = phone
        plain_password = generate_password()

        # 创建队伍
        team = Team(
            username=username,
            password_hash=hash_password(plain_password),
            team_name=team_name,
            track_name=track_name,
            register_time=register_time,
        )
        db.add(team)
        db.flush()

        # 创建队长成员记录
        captain = Member(
            team_id=team.team_id,
            name=captain_name,
            class_name=captain_class,
            phone=phone,
            role="队长",
        )
        db.add(captain)

        # 如果有额外队员（Excel 中无详细信息，创建占位记录）
        for i in range(1, member_count):
            placeholder = Member(
                team_id=team.team_id,
                name=f"队员{i}",
                class_name="待补充",
                phone="待补充",
                role="队员",
            )
            db.add(placeholder)

        credentials.append((team_name, track_name, captain_name, username, plain_password))
        print(f"  导入: {team_name} | {captain_name} | {username}")

    db.commit()
    db.close()
    print(f"\n✅ 共导入 {len(credentials)} 支队伍")

    # 4. 写入 CSV
    with open(CSV_OUTPUT, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        writer.writerow(["队伍名称", "赛道", "队长姓名", "用户名(手机号)", "初始密码"])
        writer.writerows(credentials)

    print(f"✅ 账号密码已导出到: {CSV_OUTPUT}")


if __name__ == "__main__":
    main()
