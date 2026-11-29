"""
========================================
FastAPI Main Application
========================================
Description:
    จุดเริ่มต้นของ backend ทั้งหมด
    - สร้าง FastAPI app
    - เปิด CORS ให้ Next.js localhost:3000 เรียกได้
    - ลงทะเบียน router ของแต่ละระบบ
    - เริ่ม queue worker ตอน startup
    - เตรียม outputs folders
    - รองรับ LLM idle watchdog ถ้าไฟล์ llm_service มีฟังก์ชันนี้
"""
import asyncio
import hashlib
import hmac
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from app.core.env_files import load_env_files

load_env_files()

from app.core import config
from app.routers import generations, jobs, llm, media, system, uploads, workflows
from app.services import job_store
from app.services.export_service import export_service
from app.services.llm_service import llm_service
from app.services.queue_service import queue_service


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Lifecycle ของ FastAPI app

    Description:
        ตอน startup:
            - เตรียม outputs folders
            - เริ่ม queue worker
            - เริ่ม LLM idle watchdog ถ้ามี

        ตอน shutdown:
            - ยกเลิก watchdog
            - unload LLM ถ้ามีฟังก์ชัน unload
            - หยุด queue worker
    """
    for folder in ("videos", "thumbnails", "frames", "films", "audio"):
        (config.OUTPUTS_DIR / folder).mkdir(parents=True, exist_ok=True)

    job_store.fail_interrupted()
    queue_service.restore_queued(job_store.list_status("queued", "generate"))
    export_service.restore_queued(job_store.list_status("queued", "export"))
    queue_service.start_worker()
    export_service.start()

    watchdog_task = None
    if hasattr(llm_service, "idle_watchdog"):
        watchdog_task = asyncio.create_task(llm_service.idle_watchdog())

    try:
        yield
    finally:
        if watchdog_task is not None:
            watchdog_task.cancel()
            try:
                await watchdog_task
            except asyncio.CancelledError:
                pass

        if hasattr(llm_service, "unload"):
            try:
                llm_service.unload()
            except Exception:
                # ขณะ shutdown ไม่ควรให้ error มาบล็อกการปิด app
                pass

        export_service.stop()
        queue_service.stop_worker()


# สร้าง FastAPI app หลัก
app = FastAPI(
    title="ReelFire API",
    description="ReelFire compute API (4udevstudio By Firework). MiniMax H3 + ComfyUI. Based on Ai-H3-Studio-Generator by Ton (MIT).",
    version="0.1.0",
    lifespan=lifespan,
)

@app.middleware("http")
async def require_internal_secret(request: Request, call_next):
    if request.method == "GET" and request.url.path == "/health":
        return await call_next(request)
    secret = (os.environ.get("BACKEND_INTERNAL_SECRET") or os.environ.get("INTERNAL_API_SECRET") or "").strip()
    if not secret:
        return JSONResponse(status_code=503, content={"error": "internal_api_secret_unset"})
    provided = request.headers.get("x-internal-secret", "")
    left = hashlib.sha256(provided.encode()).digest()
    right = hashlib.sha256(secret.encode()).digest()
    if not provided or not hmac.compare_digest(left, right):
        return JSONResponse(status_code=401, content={"error": "unauthorized"})
    return await call_next(request)

# ลงทะเบียน router แต่ละระบบ
app.include_router(system.router, prefix="/api/system", tags=["system"])
app.include_router(generations.router, prefix="/api/generations", tags=["generations"])
app.include_router(llm.router, prefix="/api/llm", tags=["llm"])
app.include_router(uploads.router, prefix="/api/uploads", tags=["uploads"])
app.include_router(workflows.router, prefix="/api/workflows", tags=["workflows"])
app.include_router(media.router, prefix="/api/media", tags=["media"])
app.include_router(jobs.router, prefix="/jobs", tags=["jobs"])


@app.get("/health", summary="Liveness without the internal secret")
def liveness():
    return {"status": "ok"}


@app.get("/", summary="หน้ารากของ backend")
def root():
    """คืนข้อมูลพื้นฐานของ backend ใช้เช็คว่าบริการรันอยู่"""
    return {
        "service": "ReelFire API",
        "version": "0.1.0",
        "docs": "/docs",
        "engine": "comfyui-ref2va",
    }