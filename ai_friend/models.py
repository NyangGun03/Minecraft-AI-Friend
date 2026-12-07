from __future__ import annotations

from dataclasses import dataclass, field
import math
from typing import Any


def safe_float(value: Any, default: float = 0.0) -> float:
    try:
        if value is None:
            return default
        number = float(value)
        if not math.isfinite(number):
            return default
        return number
    except (TypeError, ValueError):
        return default


def safe_bool(value: Any, default: bool = False) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        normalized = value.strip().lower()
        if normalized in {"true", "1", "yes", "y", "on"}:
            return True
        if normalized in {"false", "0", "no", "n", "off", ""}:
            return False
    return bool(value)


def clamp(value: float, minimum: float, maximum: float) -> float:
    return max(minimum, min(maximum, value))


def safe_distance(value: Any, default: float = 999.0) -> float:
    return max(0.0, safe_float(value, default))


@dataclass(frozen=True)
class Position:
    x: float
    y: float
    z: float

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "Position | None":
        if not data:
            return None
        return cls(
            x=safe_float(data.get("x")),
            y=safe_float(data.get("y")),
            z=safe_float(data.get("z")),
        )

    def to_dict(self) -> dict[str, float]:
        return {"x": self.x, "y": self.y, "z": self.z}


@dataclass(frozen=True)
class BotState:
    health: float = 20.0
    food: float = 20.0
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0
    player_distance: float = 999.0
    zombie_nearby: bool = False
    zombie_distance: float = 999.0
    nearest_monster_name: str | None = None
    player_under_attack: bool = False
    bot_under_attack: bool = False
    follow_allowed: bool = True
    combat_allowed: bool = True
    manual_busy: bool = False
    item_collect_allowed: bool = False
    item_nearby: bool = False
    item_distance: float = 999.0
    wood_count: float = 0.0
    has_home: bool = False
    home_distance: float = 999.0
    raw: dict[str, Any] = field(default_factory=dict)

    @classmethod
    def from_dict(cls, data: dict[str, Any] | None) -> "BotState":
        source = data or {}
        return cls(
            health=clamp(safe_float(source.get("health"), 20.0), 0.0, 20.0),
            food=clamp(safe_float(source.get("food"), 20.0), 0.0, 20.0),
            x=safe_float(source.get("x")),
            y=safe_float(source.get("y")),
            z=safe_float(source.get("z")),
            player_distance=safe_distance(source.get("playerDistance"), 999.0),
            zombie_nearby=safe_bool(source.get("zombieNearby")),
            zombie_distance=safe_distance(source.get("zombieDistance"), 999.0),
            nearest_monster_name=source.get("nearestMonsterName"),
            player_under_attack=safe_bool(source.get("playerUnderAttack")),
            bot_under_attack=safe_bool(source.get("botUnderAttack")),
            follow_allowed=safe_bool(source.get("followAllowed"), True),
            combat_allowed=safe_bool(source.get("combatAllowed"), True),
            manual_busy=safe_bool(source.get("manualBusy")),
            item_collect_allowed=safe_bool(source.get("itemCollectAllowed")),
            item_nearby=safe_bool(source.get("itemNearby")),
            item_distance=safe_distance(source.get("itemDistance"), 999.0),
            wood_count=max(0.0, safe_float(source.get("woodCount"))),
            has_home=safe_bool(source.get("hasHome")),
            home_distance=safe_distance(source.get("homeDistance"), 999.0),
            raw=dict(source),
        )

    @property
    def position(self) -> Position:
        return Position(self.x, self.y, self.z)


@dataclass(frozen=True)
class ActionDecision:
    action: str
    reason: str

    def to_dict(self) -> dict[str, str]:
        return {"action": self.action, "reason": self.reason}
