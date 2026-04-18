from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import init_db
from routers import auth_router, team_router, upload_router

app = FastAPI(title="学生参赛作品提交系统", version="1.0.0")

# ── CORS（开发阶段允许前端跨域访问）────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── 注册路由 ─────────────────────────────────────────────
app.include_router(auth_router.router)
app.include_router(team_router.router)
app.include_router(upload_router.router)


# ── 启动事件：自动建表 ───────────────────────────────────
@app.on_event("startup")
def on_startup():
    init_db()


@app.get("/")
def root():
    return {"message": "学生参赛作品提交系统 API 运行中"}
