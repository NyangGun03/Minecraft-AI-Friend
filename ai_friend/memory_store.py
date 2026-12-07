from __future__ import annotations

import json
import re
import tempfile
import time
from pathlib import Path
from typing import Any

from .models import Position


DEFAULT_MEMORY = {
    "playerName": None,
    "home": None,
    "events": [],
}


def normalize_player_name(raw_name: str | None) -> str | None:
    if not raw_name:
        return None

    name = re.sub(r"[.!?。！？~]+$", "", str(raw_name).strip())
    name = re.sub(r"\s+", " ", name)
    name = re.sub(r"(이라고|라고|입니다|이에요|예요|이야|야)$", "", name)
    name = name.strip()
    return name or None


class MemoryStore:
    """Small JSON memory layer used by chat commands and AI responses."""

    def __init__(self, path: str | Path = "memory.json") -> None:
        self.path = Path(path)
        self.data = self.load()

    def load(self) -> dict[str, Any]:
        if not self.path.exists():
            return dict(DEFAULT_MEMORY)

        try:
            loaded = json.loads(self.path.read_text(encoding="utf-8"))
            if not isinstance(loaded, dict):
                return dict(DEFAULT_MEMORY)
            return {**DEFAULT_MEMORY, **loaded}
        except (OSError, json.JSONDecodeError):
            return dict(DEFAULT_MEMORY)

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(self.data, ensure_ascii=False, indent=2)
        with tempfile.NamedTemporaryFile(
            "w",
            encoding="utf-8",
            delete=False,
            dir=self.path.parent,
            suffix=".tmp",
        ) as temp_file:
            temp_file.write(payload)
            temp_path = Path(temp_file.name)
        temp_path.replace(self.path)

    def remember_player_name(self, name: str) -> None:
        self.data["playerName"] = normalize_player_name(name)
        self.add_event("remember_player_name", {"playerName": self.data["playerName"]}, save=False)
        self.save()

    def get_player_name(self) -> str | None:
        return normalize_player_name(self.data.get("playerName"))

    def remember_home(self, position: Position) -> None:
        self.data["home"] = position.to_dict()
        self.add_event("remember_home", self.data["home"], save=False)
        self.save()

    def get_home(self) -> dict[str, float] | None:
        return self.data.get("home")

    def add_event(self, event_type: str, detail: dict[str, Any] | None = None, save: bool = True) -> None:
        events = self.data.setdefault("events", [])
        if not isinstance(events, list):
            events = []
            self.data["events"] = events

        events.append(
            {
                "type": event_type,
                "detail": detail or {},
                "timestamp": time.time(),
            }
        )
        self.data["events"] = events[-50:]

        if save:
            self.save()

    def summary(self) -> dict[str, Any]:
        return {
            "playerName": self.data.get("playerName"),
            "home": self.data.get("home"),
            "eventCount": len(self.data.get("events", [])),
        }
