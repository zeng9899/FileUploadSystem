@echo off
chcp 65001 >nul
title 学生参赛作品提交系统 - 一键部署

echo ============================================
echo   学生参赛作品提交系统 - 一键部署
echo   适用于 Windows 11 服务器首次部署
echo ============================================
echo.

cd /d "%~dp0"

:: ── 1. 检查 Python ───────────────────────────────────
echo [1/6] 检查 Python 环境...
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Python，请先安装 Python 3.10+
    echo        下载地址: https://www.python.org/downloads/
    pause
    exit /b 1
)
python --version
echo.

:: ── 2. 检查 Node.js ─────────────────────────────────
echo [2/6] 检查 Node.js 环境...
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [提示] 未检测到 Node.js，尝试自动安装...
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo [错误] Node.js 安装失败，请手动安装
        echo        下载地址: https://nodejs.org/
        pause
        exit /b 1
    )
    echo [提示] Node.js 安装完成，请关闭此窗口并重新运行部署脚本以刷新 PATH
    pause
    exit /b 0
)
node --version
echo.

:: ── 3. 安装后端依赖 ──────────────────────────────────
echo [3/6] 安装后端 Python 依赖...
cd ..\backend
pip install -r requirements.txt
if %errorlevel% neq 0 (
    echo [错误] 后端依赖安装失败
    pause
    exit /b 1
)
echo.

:: ── 4. 初始化数据库 ──────────────────────────────────
echo [4/6] 初始化数据库并导入报名数据...
if not exist data.db (
    python import_data.py
) else (
    echo   数据库已存在，跳过导入。如需重新导入请先删除 backend\data.db
)
echo.

:: ── 5. 创建上传目录 ──────────────────────────────────
echo [5/6] 创建上传目录...
if not exist uploads mkdir uploads
echo   uploads 目录已就绪
echo.

:: ── 6. 安装前端依赖 ──────────────────────────────────
echo [6/6] 安装前端依赖...
cd ..\frontend
call npm install
if %errorlevel% neq 0 (
    echo [错误] 前端依赖安装失败
    pause
    exit /b 1
)
echo.

cd ..
echo ============================================
echo   部署完成！
echo.
echo   运行 "scripts\一键运行.bat" 启动系统
echo   或手动启动:
echo     后端: cd backend ^& python -m uvicorn main:app --host 0.0.0.0 --port 8001
echo     前端: cd frontend ^& npx vite --port 3000 --host 0.0.0.0
echo ============================================
pause
