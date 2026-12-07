from __future__ import annotations

from .decision import DecisionEngine


ANALYSIS_LABELS = {
    "health_status": "체력 상태",
    "hunger_status": "배고픔 상태",
    "danger_level": "위험 상태",
    "player_status": "플레이어 거리",
    "resource_status": "자원 상태",
    "risk_score": "위험도 점수",
}

ACTION_LABELS = {
    "mine_wood": "나무 캐기",
    "protect": "플레이어 보호",
    "eat": "음식 먹기",
    "go_home": "집으로 이동",
    "follow": "플레이어 따라가기",
    "attack": "몬스터 공격",
    "collect_item": "아이템 줍기",
    "idle": "대기",
}

REASON_LABELS = {
    "Need basic wood resources": "기본 자원이 부족해서 나무를 먼저 확보합니다.",
    "Player is under attack": "플레이어가 공격받고 있어서 보호를 최우선으로 선택합니다.",
    "Food level is low": "배고픔 수치가 낮아서 음식을 먹습니다.",
    "Health is critical and home is known": "체력이 위험하고 집 위치를 알고 있어서 집으로 이동합니다.",
    "Player is far enough to follow": "플레이어와 거리가 멀어져서 따라갑니다.",
}

SCENARIOS = [
    {
        "name": "처음 접속해서 나무가 없는 상황",
        "state": {
            "health": 20,
            "food": 20,
            "woodCount": 0,
            "playerDistance": 8,
            "followAllowed": True,
        },
    },
    {
        "name": "플레이어가 몬스터에게 공격받는 상황",
        "state": {
            "health": 20,
            "food": 20,
            "playerUnderAttack": True,
            "zombieNearby": True,
            "zombieDistance": 3,
            "nearestMonsterName": "zombie",
            "woodCount": 5,
        },
    },
    {
        "name": "배고픔 수치가 낮은 상황",
        "state": {
            "health": 18,
            "food": 4,
            "woodCount": 4,
            "playerDistance": 5,
        },
    },
    {
        "name": "체력이 낮고 집 위치를 알고 있는 상황",
        "state": {
            "health": 5,
            "food": 18,
            "hasHome": True,
            "homeDistance": 40,
            "woodCount": 3,
        },
    },
    {
        "name": "플레이어가 멀어진 평상시 상황",
        "state": {
            "health": 20,
            "food": 20,
            "woodCount": 8,
            "playerDistance": 25,
            "followAllowed": True,
        },
    },
]


def format_value(value: object) -> str:
    if isinstance(value, bool):
        return "예" if value else "아니오"
    return str(value)


def print_analysis(analysis: dict) -> None:
    for key in [
        "health_status",
        "hunger_status",
        "danger_level",
        "player_status",
        "resource_status",
        "risk_score",
    ]:
        print(f"   - {ANALYSIS_LABELS[key]}: {format_value(analysis[key])}")


def run_demo() -> None:
    engine = DecisionEngine()

    print("Minecraft AI Friend Python decision demo")
    print("=" * 44)

    for index, scenario in enumerate(SCENARIOS, start=1):
        engine.reset()
        explanation = engine.explain(scenario["state"])
        decision = engine.decide(scenario["state"])

        print(f"{index}. {scenario['name']}")
        print("   상태 분석")
        print_analysis(explanation["analysis"])
        print(f"   선택 행동: {ACTION_LABELS.get(decision.action, decision.action)}")
        print(f"   행동 코드: {decision.action}")
        print(f"   선택 이유: {REASON_LABELS.get(decision.reason, decision.reason)}")
        print()


if __name__ == "__main__":
    run_demo()
