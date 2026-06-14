from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
import time

from app.config import get_settings
from app.database import init_pool, close_pool
from app.redis_client import init_redis, close_redis
from app.websocket.subscriber import start_subscriber, stop_subscriber
from app.observability.metrics import http_request_duration
from app.observability.logger import get_logger
from app.utils.errors import AppError

from app.routers import health, webhooks, activity, pull_requests, metrics_router, developers, notifications, ws
from app.routers import auth as auth_router
from app.routers import user_repos, attention, dora

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logger.info("Starting DevPulse API", env=settings.environment)
    await init_redis()
    await init_pool()
    await start_subscriber()
    logger.info("All services initialized")
    yield
    logger.info("Shutting down DevPulse API")
    await stop_subscriber()
    await close_pool()
    await close_redis()
    logger.info("Shutdown complete")


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="DevPulse API",
        version="1.0.0",
        docs_url="/docs" if settings.environment != "production" else None,
        redoc_url=None,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def metrics_middleware(request: Request, call_next):
        start = time.perf_counter()
        response = await call_next(request)
        duration = time.perf_counter() - start
        route = request.url.path
        http_request_duration.labels(
            method=request.method,
            route=route,
            status_code=str(response.status_code),
        ).observe(duration)
        return response

    @app.exception_handler(AppError)
    async def app_error_handler(request: Request, exc: AppError):
        return JSONResponse(
            status_code=exc.status_code,
            content={"error": {"code": exc.code, "message": exc.detail}},
        )

    @app.exception_handler(Exception)
    async def generic_error_handler(request: Request, exc: Exception):
        logger.error("Unhandled exception", error=str(exc), path=request.url.path)
        return JSONResponse(
            status_code=500,
            content={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected error occurred"}},
        )

    app.include_router(auth_router.router)
    app.include_router(health.router)
    app.include_router(webhooks.router)
    app.include_router(activity.router)
    app.include_router(pull_requests.router)
    app.include_router(metrics_router.router)
    app.include_router(developers.router)
    app.include_router(notifications.router)
    app.include_router(ws.router)
    app.include_router(user_repos.router)
    app.include_router(attention.router)
    app.include_router(dora.router)

    return app
