# 学生参赛作品提交系统 - 一键运行 (PowerShell)
# 使用方法: 右键 -> 使用 PowerShell 运行

$ErrorActionPreference = "Stop"
$Host.UI.RawUI.WindowTitle = "学生参赛作品提交系统"

$root = Split-Path -Parent $PSScriptRoot
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "  学生参赛作品提交系统 - 一键运行" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# 检查依赖
foreach ($cmd in @("python", "node")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        Write-Host "[错误] 未检测到 $cmd，请先运行 一键部署.bat" -ForegroundColor Red
        Read-Host "按回车退出"
        exit 1
    }
}

# 启动后端
Write-Host "[1/2] 启动后端服务 (端口 8001)..." -ForegroundColor Green
$backend = Start-Process -PassThru -FilePath "python" `
    -ArgumentList "-m", "uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8001" `
    -WorkingDirectory "$root\backend"

# 启动前端
Write-Host "[2/2] 启动前端服务 (端口 3000)..." -ForegroundColor Green
$frontend = Start-Process -PassThru -FilePath "npx" `
    -ArgumentList "vite", "--port", "3000", "--host", "0.0.0.0" `
    -WorkingDirectory "$root\frontend"

Write-Host ""
Write-Host "  前端地址: http://localhost:3000" -ForegroundColor Yellow
Write-Host "  后端地址: http://localhost:8001" -ForegroundColor Yellow
Write-Host "  API 文档: http://localhost:8001/docs" -ForegroundColor Yellow
Write-Host ""
Write-Host "按回车键停止所有服务..." -ForegroundColor Gray
Read-Host

# 停止服务
Write-Host "正在停止服务..." -ForegroundColor Yellow
if ($backend -and -not $backend.HasExited) { Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue }
if ($frontend -and -not $frontend.HasExited) { Stop-Process -Id $frontend.Id -Force -ErrorAction SilentlyContinue }
Write-Host "已停止。" -ForegroundColor Green
