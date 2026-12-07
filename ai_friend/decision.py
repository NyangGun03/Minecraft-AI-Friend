from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

from .models import ActionDecision, BotState
from .state_analysis import StateAnalysis, analyze_state


ACTION_PRIORITY = {
    "idle": 0,
    "follow": 1,
    "mine_wood": 2,
    "collect_item": 3,
    "go_home": 4,
    "attack": 5,
    "eat": 6,
    "protect": 7,
}

ACTION_COOLDOWN = {
    "protect": 1.0,
    "eat": 6.0,
    "attack": 1.5,
    "collect_item": 2.0,
    "go_home": 5.0,
    "mine_wood": 5.0,
    "follow": 2.0,
    "idle": 0.5,
}

MIN_ACTION_TIME = {
    "protect": 1.5,
    "eat": 3.0,
    "attack": 2.0,
    "collect_item": 3.0,
    "go_home": 6.0,
    "mine_wood": 6.0,
    "follow": 3.0,
    "idle": 1.0,
}


@dataclass(frozen=True)
class DecisionTrace:
    action: str
    reason: str
    analysis: dict[str, str | bool]
    state_summary: dict[str, Any]
    timestamp: float = field(default_factory=time.time)

    def to_dict(self) -> dict[str, Any]:
        return {
            "action": self.action,
            "reason": self.reason,
            "analysis": self.analysis,
            "state_summary": self.state_summary,
            "timestamp": self.timestamp,
        }


class DecisionEngine:
    """Chooses the next Minecraft action from Python-side state analysis."""

    def __init__(self) -> None:
        self.current_action = "idle"
        self.current_reason = "Waiting for Minecraft state"
        self.started_at = time.time()
        self.last_action_time: dict[str, float] = {}
        self.history: list[DecisionTrace] = []
        self.max_history = 30

    def decide(self, state: BotState | dict | None) -> ActionDecision:
        if not state:
            return ActionDecision("idle", "No Minecraft state has been received yet")

        bot_state = state if isinstance(state, BotState) else BotState.from_dict(state)
        analysis = analyze_state(bot_state)
        candidate = self.choose_action(bot_state, analysis)

        if candidate.action == self.current_action:
            return ActionDecision(self.current_action, self.current_reason)

        if self._is_on_cooldown(candidate.action):
            return ActionDecision("idle", f"{candidate.action} is cooling down")

        if not self._can_interrupt(candidate.action):
            return ActionDecision(
                self.current_action,
                f"Continuing {self.current_action}; queued {candidate.action}",
            )

        self.current_action = candidate.action
        self.current_reason = candidate.reason
        self.started_at = time.time()
        self.last_action_time[candidate.action] = self.started_at
        self._record_trace(candidate, bot_state, analysis)
        return candidate

    def choose_action(self, state: BotState, analysis: StateAnalysis) -> ActionDecision:
        if analysis.should_protect_player:
            return ActionDecision("protect", "Player is under attack")

        if state.manual_busy:
            return ActionDecision("idle", "Manual command is running")

        if analysis.should_eat:
            return ActionDecision("eat", "Food level is low")

        if analysis.should_retreat_home:
            return ActionDecision("go_home", "Health is critical and home is known")

        if analysis.should_rest:
            return ActionDecision("idle", "Health is low, waiting to recover")

        if analysis.should_attack:
            monster = state.nearest_monster_name or "hostile mob"
            return ActionDecision("attack", f"Nearby hostile detected: {monster}")

        if analysis.should_collect_item:
            return ActionDecision("collect_item", "Collectable item is nearby")

        if analysis.should_gather_wood:
            return ActionDecision("mine_wood", "Need basic wood resources")

        if analysis.should_follow_player:
            return ActionDecision("follow", "Player is far enough to follow")

        return ActionDecision("idle", "No urgent action")

    def _is_on_cooldown(self, action_name: str) -> bool:
        cooldown = ACTION_COOLDOWN.get(action_name, 1.0)
        last_time = self.last_action_time.get(action_name, 0.0)
        return time.time() - last_time < cooldown

    def _can_interrupt(self, candidate_name: str) -> bool:
        current_priority = ACTION_PRIORITY.get(self.current_action, 0)
        candidate_priority = ACTION_PRIORITY.get(candidate_name, 0)

        if candidate_priority > current_priority:
            return True

        elapsed = time.time() - self.started_at
        min_time = MIN_ACTION_TIME.get(self.current_action, 1.0)
        return elapsed >= min_time

    def explain(self, state: BotState | dict | None) -> dict[str, Any]:
        if not state:
            return {
                "action": "idle",
                "reason": "No Minecraft state has been received yet",
                "analysis": {},
                "state_summary": {},
            }

        bot_state = state if isinstance(state, BotState) else BotState.from_dict(state)
        analysis = analyze_state(bot_state)
        decision = self.choose_action(bot_state, analysis)
        return DecisionTrace(
            action=decision.action,
            reason=decision.reason,
            analysis=analysis.to_dict(),
            state_summary=self._summarize_state(bot_state),
        ).to_dict()

    def get_history(self) -> list[dict[str, Any]]:
        return [trace.to_dict() for trace in self.history]

    def reset(self) -> None:
        self.current_action = "idle"
        self.current_reason = "Waiting for Minecraft state"
        self.started_at = time.time()
        self.last_action_time.clear()
        self.history.clear()

    def _record_trace(
        self,
        decision: ActionDecision,
        state: BotState,
        analysis: StateAnalysis,
    ) -> None:
        self.history.append(
            DecisionTrace(
                action=decision.action,
                reason=decision.reason,
                analysis=analysis.to_dict(),
                state_summary=self._summarize_state(state),
            )
        )
        self.history = self.history[-self.max_history :]

    def _summarize_state(self, state: BotState) -> dict[str, Any]:
        return {
            "health": state.health,
            "food": state.food,
            "player_distance": state.player_distance,
            "zombie_nearby": state.zombie_nearby,
            "zombie_distance": state.zombie_distance,
            "wood_count": state.wood_count,
            "has_home": state.has_home,
            "home_distance": state.home_distance,
        }
