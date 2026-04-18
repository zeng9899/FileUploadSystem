@echo off
chcp 65001 >nul
title 学生参赛作品提交系统 - 一键运行

echo ============================================
echo   学生参赛作品提交系统 - 一键运行
echo ============================================
echo.

cd /d "%~dp0"

:: ── 检查 Python ──────────────────────────────────────
where python >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Python，请先安装 Python 3.10+
    pause
    exit /b 1
)

:: ── 检查 Node.js ─────────────────────────────────────
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js 18+
    pause
    exit /b 1
)

:: ── 启动后端 ─────────────────────────────────────────
echo [1/3] 启动后端服务 (端口 8001)...
cd backend
start "后端服务" cmd /k "python -m uvicorn main:app --host 0.0.0.0 --port 8001"
cd ..

:: ── 启动前端 ─────────────────────────────────────────
echo [2/3] 启动前端服务 (端口 3000)...
cd frontend
start "前端服务" cmd /k "npx vite --port 3000 --host 0.0.0.0"
cd ..

echo.
echo [3/3] 服务已启动！
echo.
echo   前端地址: http://localhost:3000
echo   后端地址: http://localhost:8001
echo   API 文档: http://localhost:8001/docs
echo.
echo   关闭窗口即可停止对应服务。
echo ============================================
pause
