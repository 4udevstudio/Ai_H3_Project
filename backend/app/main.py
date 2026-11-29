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
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.core import config
from app.core.internal_auth import InternalSecretMiddleware, require_secret_configured
from app.routers import generations, jobs, llm, media, system, uploads, workflows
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
    require_secret_configured()

    for folder in ("videos", "thumbnails", "frames", "films", "audio"):
        (config.OUTPUTS_DIR / folder).mkdir(parents=True, exist_ok=True)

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

# The browser never calls this process. Next.js sends X-Internal-Secret.
app.add_middleware(InternalSecretMiddleware)

# ลงทะเบียน router แต่ละระบบ
app.include_router(system.router, prefix="/api/system", tags=["system"])
app.include_router(generations.router, prefix="/api/generations", tags=["generations"])
app.include_router(llm.router, prefix="/api/llm", tags=["llm"])
app.include_router(uploads.router, prefix="/api/uploads", tags=["uploads"])
app.include_router(workflows.router, prefix="/api/workflows", tags=["workflows"])
app.include_router(media.router, prefix="/api/media", tags=["media"])
app.include_router(jobs.router, prefix="/jobs", tags=["jobs"])


@app.get("/health", summary="Liveness probe")
def health():
    """Open on purpose. Reveals nothing about config, versions, or paths."""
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