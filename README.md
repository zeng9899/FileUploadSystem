# 🏆 学生参赛作品提交系统

> 本项目 100% 通过 **Vibe Coding** 完成 —— 全程与 GitHub Copilot (Claude) 对话驱动开发，零手写代码。

为韩国某高校 AI 创新杯竞赛打造的在线作品提交平台，支持团队登录、信息确认、文件上传与最终提交。

## ✨ 功能特性

- **团队认证** — 管理员通过 Excel 批量导入队伍账号，参赛队伍使用手机号 + 随机密码登录
- **信息确认** — 登录后核对队伍信息（成员、赛道），确认无误后解锁上传功能
- **文件上传** — 支持 `.zip` / `.rar` / `.7z`，最大 1GB，实时进度条显示
- **草稿管理** — 上传的文件先存为草稿，可删除重传，跨登录持久化
- **最终提交** — 一键确认提交，文件自动重命名为 `赛道-队伍名称-原始文件名` 格式，提交后锁定（仅可下载）
- **截止倒计时** — 页面顶部实时显示距截止时间的倒计时，超时自动关闭提交通道
- **响应式设计** — 适配桌面端与移动端

## 🛠 技术栈

| 层级 | 技术 |
|------|------|
| 前端 | React 19 + TypeScript + Vite + Tailwind CSS 4 |
| 后端 | FastAPI + SQLAlchemy + SQLite |
| 认证 | JWT (python-jose) + bcrypt (passlib) |
| 动画 | motion/react + lucide-react 图标 |

## 📁 项目结构

```
FileUploadSystem/
├── backend/
│   ├── main.py              # FastAPI 入口
│   ├── config.py            # 配置（密钥、路径、截止时间）
│   ├── database.py          # SQLAlchemy 模型 & 建表
│   ├── auth.py              # JWT & 密码工具
│   ├── import_data.py       # Excel → 数据库导入脚本
│   ├── init_db.py           # 初始化数据库
│   ├── requirements.txt
│   └── routers/
│       ├── auth_router.py   # 登录接口
│       ├── team_router.py   # 队伍信息 & 确认
│       └── upload_router.py # 上传、删除、提交、下载
├── frontend/
│   ├── src/
│   │   ├── App.tsx          # 单文件 React 应用
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   └── vite.config.ts
└── scripts/
    ├── 一键部署.bat          # Windows 一键安装依赖
    └── 一键运行.bat          # Windows 一键启动前后端
```

## 🚀 快速开始

### 前置要求

- Python 3.10+
- Node.js 18+

### 1. 安装依赖

```bash
# 后端
cd backend
pip install -r requirements.txt

# 前端
cd ../frontend
npm install
```

### 2. 初始化数据库

有两种方式：

**方式 A — 使用示例数据（推荐体验）：**

```bash
cd backend
python init_db.py
```

这会创建包含一个示例队伍的数据库，账号 `team_alpha`，密码 `123456`。

**方式 B — 从 Excel 导入真实数据：**

将报名 Excel 文件放入 `scripts/` 目录，然后运行：

```bash
cd backend
python import_data.py
```

这会创建 SQLite 数据库并生成 `scripts/队伍账号密码.csv` 供分发。

### 3. 启动服务

```bash
# 终端 1 — 后端（端口 8001）
cd backend
uvicorn main:app --host 0.0.0.0 --port 8001

# 终端 2 — 前端（端口 3000）
cd frontend
npm run dev
```

或在 Windows 上直接双击 `scripts/一键运行.bat`。

打开浏览器访问 `http://localhost:3000`。

### 4. 环境变量（可选）

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `SECRET_KEY` | JWT 签名密钥 | `dev-secret-change-in-production` |

生产环境请务必设置强随机密钥：

```bash
export SECRET_KEY=$(openssl rand -hex 32)
```

## 🤖 关于 Vibe Coding

本项目是一次完整的 **Vibe Coding** 实践：

1. **需求描述** → 向 AI 描述功能需求（中文对话）
2. **代码生成** → AI 直接生成前后端代码
3. **调试迭代** → 遇到 Bug 复制报错信息，AI 诊断并修复
4. **功能演进** → 通过持续对话逐步添加新功能

整个过程无手写代码，开发周期约 1 天，涵盖了从项目初始化、数据库设计、API 开发、前端 UI 到部署脚本的完整流程。

## 📜 License

MIT
