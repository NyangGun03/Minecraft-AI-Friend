from __future__ import annotations

from ai_friend.chat_service import ChatService
from ai_friend.memory_store import MemoryStore


class AICompanion:
    """Compatibility wrapper around the new Python chat service."""

    def __init__(self, memory_path: str = "memory.json") -> None:
        self.chat_service = ChatService(MemoryStore(memory_path))

    def think(self, command: str, player) -> str:
        username = getattr(player, "name", None) or getattr(player, "username", "Player")
        result = self.chat_service.handle(command, username)
        return result.response
