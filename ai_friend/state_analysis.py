from __future__ import annotations

from dataclasses import dataclass

from .models import BotState


@dataclass(frozen=True)
class StateAnalysis:
    health_status: str
    hunger_status: str
    danger_level: str
    player_status: str
    resource_status: str
    risk_score: int
    summary: str
    should_protect_player: bool
    should_eat: bool
    should_retreat_home: bool
    should_rest: bool
    should_attack: bool
    should_collect_item: bool
    should_gather_wood: bool
    should_follow_player: bool

    def to_dict(self) -> dict[str, str | int | bool]:
        return {
            "health_status": self.health_status,
            "hunger_status": self.hunger_status,
            "danger_level": self.danger_level,
            "player_status": self.player_status,
            "resource_status": self.resource_status,
            "risk_score": self.risk_score,
            "summary": self.summary,
            "should_protect_player": self.should_protect_player,
            "should_eat": self.should_eat,
            "should_retreat_home": self.should_retreat_home,
            "should_rest": self.should_rest,
            "should_attack": self.should_attack,
            "should_collect_item": self.should_collect_item,
            "should_gather_wood": self.should_gather_wood,
            "should_follow_player": self.should_follow_player,
        }


def analyze_state(state: BotState) -> StateAnalysis:
    health_status = "critical" if state.health <= 6 else "low" if state.health <= 12 else "safe"
    hunger_status = "hungry" if state.food <= 6 else "normal"

    if state.player_under_attack:
        danger_level = "player_in_danger"
    elif state.bot_under_attack:
        danger_level = "bot_in_danger"
    elif state.zombie_nearby and state.zombie_distance <= 8:
        danger_level = "nearby_hostile"
    else:
        danger_level = "safe"

    if state.player_distance <= 6:
        player_status = "near"
    elif state.player_distance < 100:
        player_status = "far"
    else:
        player_status = "unknown"

    resource_status = "needs_wood" if state.wood_count <= 0 else "basic_wood_ready"
    risk_score = _calculate_risk_score(
        health_status=health_status,
        hunger_status=hunger_status,
        danger_level=danger_level,
        state=state,
    )
    summary = _build_summary(
        health_status=health_status,
        hunger_status=hunger_status,
        danger_level=danger_level,
        player_status=player_status,
        resource_status=resource_status,
        risk_score=risk_score,
    )

    return StateAnalysis(
        health_status=health_status,
        hunger_status=hunger_status,
        danger_level=danger_level,
        player_status=player_status,
        resource_status=resource_status,
        risk_score=risk_score,
        summary=summary,
        should_protect_player=state.player_under_attack,
        should_eat=state.food <= 6,
        should_retreat_home=state.health <= 6 and state.has_home and state.home_distance > 5,
        should_rest=state.health <= 12,
        should_attack=state.combat_allowed and (
            state.bot_under_attack or
            (state.zombie_nearby and state.zombie_distance <= 16)
        ),
        should_collect_item=state.item_collect_allowed and state.item_nearby,
        should_gather_wood=state.wood_count <= 0,
        should_follow_player=state.follow_allowed and 6 < state.player_distance < 100,
    )


def _calculate_risk_score(
    health_status: str,
    hunger_status: str,
    danger_level: str,
    state: BotState,
) -> int:
    score = 0

    if health_status == "critical":
        score += 50
    elif health_status == "low":
        score += 25

    if hunger_status == "hungry":
        score += 20

    if danger_level == "player_in_danger":
        score += 40
    elif danger_level == "bot_in_danger":
        score += 35
    elif danger_level == "nearby_hostile":
        score += 25

    if state.zombie_nearby and state.zombie_distance <= 4:
        score += 10

    return min(score, 100)


def _build_summary(
    health_status: str,
    hunger_status: str,
    danger_level: str,
    player_status: str,
    resource_status: str,
    risk_score: int,
) -> str:
    return (
        f"health={health_status}, hunger={hunger_status}, "
        f"danger={danger_level}, player={player_status}, "
        f"resources={resource_status}, risk={risk_score}"
    )
