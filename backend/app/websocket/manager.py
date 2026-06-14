import asyncio
from fastapi import WebSocket
from app.observability.metrics import websocket_connections
from app.observability.logger import get_logger

logger = get_logger(__name__)


class ConnectionManager:
    def __init__(self):
        # repo_id → set of WebSocket connections
        self._rooms: dict[str, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, repo_id: str) -> None:
        await websocket.accept()
        async with self._lock:
            if repo_id not in self._rooms:
                self._rooms[repo_id] = set()
            self._rooms[repo_id].add(websocket)
        websocket_connections.inc()
        logger.info("WebSocket connected", repo_id=repo_id)

    async def disconnect(self, websocket: WebSocket, repo_id: str) -> None:
        async with self._lock:
            room = self._rooms.get(repo_id, set())
            room.discard(websocket)
            if not room:
                self._rooms.pop(repo_id, None)
        websocket_connections.dec()
        logger.info("WebSocket disconnected", repo_id=repo_id)

    async def broadcast_to_repo(self, repo_id: str, message: dict) -> None:
        sockets = list(self._rooms.get(repo_id, set()))
        if not sockets:
            return
        dead: list[WebSocket] = []
        for ws in sockets:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            await self.disconnect(ws, repo_id)

    async def broadcast_all(self, message: dict) -> None:
        for repo_id in list(self._rooms.keys()):
            await self.broadcast_to_repo(repo_id, message)


manager = ConnectionManager()
