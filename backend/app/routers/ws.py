from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from jose import jwt, JWTError
from app.config import get_settings
from app.websocket.manager import manager
from app.observability.logger import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.websocket("/ws/repos/{repo_id}")
async def websocket_endpoint(websocket: WebSocket, repo_id: str, token: str = Query(...)):
    settings = get_settings()
    try:
        jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except JWTError:
        await websocket.close(code=4001)
        return

    await manager.connect(websocket, repo_id)
    try:
        while True:
            # Keep connection alive; client can send pings
            data = await websocket.receive_text()
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        pass
    finally:
        await manager.disconnect(websocket, repo_id)
