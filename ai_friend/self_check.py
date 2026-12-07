from __future__ import annotations

import tempfile
from pathlib import Path

from .chat_service import ChatService
from .decision import DecisionEngine
from .memory_store import MemoryStore
from .models import BotState
from .state_analysis import analyze_state


def run_self_check() -> list[str]:
    messages: list[str] = []

    missing_state = DecisionEngine().decide(None)
    assert missing_state.action == "idle"
    messages.append("Minecraft 상태가 없을 때 안전하게 대기하는지 확인 완료")

    messy_state = BotState.from_dict(
        {
            "health": "999",
            "food": "-5",
            "followAllowed": "false",
            "playerDistance": "-20",
            "woodCount": "-1",
        }
    )
    assert messy_state.health == 20.0
    assert messy_state.food == 0.0
    assert messy_state.follow_allowed is False
    assert messy_state.player_distance == 0.0
    assert messy_state.wood_count == 0.0
    messages.append("잘못된 상태값을 안전하게 정리하는지 확인 완료")

    danger = analyze_state(
        BotState.from_dict(
            {
                "health": 4,
                "food": 4,
                "zombieNearby": True,
                "zombieDistance": 2,
            }
        )
    )
    assert danger.risk_score >= 80
    messages.append("체력, 배고픔, 몬스터 정보를 바탕으로 위험도를 계산하는지 확인 완료")

    with tempfile.TemporaryDirectory() as temp_dir:
        memory = MemoryStore(Path(temp_dir) / "memory.json")
        chat = ChatService(memory)

        assert chat.handle("/tp Steve Alex", "Steve").action == "ignore"
        chat.handle("내 이름 기억해", "Taery")
        assert memory.get_player_name() == "Taery"
        assert memory.summary()["eventCount"] >= 1
        messages.append("메모리 저장과 채팅 명령 처리가 정상인지 확인 완료")

    engine = DecisionEngine()
    explanation = engine.explain({"health": 20, "food": 20, "woodCount": 0})
    assert explanation["action"] == "mine_wood"
    assert engine.get_history() == []
    engine.decide({"health": 20, "food": 20, "woodCount": 0})
    assert len(engine.get_history()) == 1
    messages.append("행동 선택 이유와 의사결정 기록이 남는지 확인 완료")

    return messages


def main() -> None:
    print("Minecraft AI Friend Python 자가진단")
    print("=" * 42)
    for message in run_self_check():
        print(f"- {message}")
    print("모든 Python 핵심 기능 자가진단을 통과했습니다.")


if __name__ == "__main__":
    main()
