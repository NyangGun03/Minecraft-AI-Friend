from ai_friend.decision import DecisionEngine
from ai_friend.models import BotState
from ai_friend.state_analysis import analyze_state


def test_state_analysis_detects_hunger_and_danger():
    state = BotState.from_dict(
        {
            "health": 20,
            "food": 5,
            "zombieNearby": True,
            "zombieDistance": 4,
        }
    )

    analysis = analyze_state(state)

    assert analysis.hunger_status == "hungry"
    assert analysis.danger_level == "nearby_hostile"
    assert analysis.risk_score > 0
    assert analysis.should_eat is True


def test_decision_protects_player_before_other_actions():
    engine = DecisionEngine()
    decision = engine.decide(
        {
            "health": 20,
            "food": 3,
            "playerUnderAttack": True,
            "zombieNearby": True,
            "zombieDistance": 3,
        }
    )

    assert decision.action == "protect"


def test_decision_eats_when_food_is_low():
    engine = DecisionEngine()
    decision = engine.decide({"health": 20, "food": 4})

    assert decision.action == "eat"


def test_decision_goes_home_when_health_is_critical():
    engine = DecisionEngine()
    decision = engine.decide(
        {
            "health": 5,
            "food": 20,
            "hasHome": True,
            "homeDistance": 30,
        }
    )

    assert decision.action == "go_home"


def test_decision_gathers_wood_before_following():
    engine = DecisionEngine()
    decision = engine.decide(
        {
            "health": 20,
            "food": 20,
            "woodCount": 0,
            "playerDistance": 20,
            "followAllowed": True,
        }
    )

    assert decision.action == "mine_wood"


def test_decision_attacks_when_bot_is_under_attack():
    engine = DecisionEngine()
    decision = engine.decide(
        {
            "health": 18,
            "food": 20,
            "woodCount": 4,
            "botUnderAttack": True,
            "zombieNearby": True,
            "zombieDistance": 12,
            "combatAllowed": True,
        }
    )

    assert decision.action == "attack"


def test_decision_waits_when_state_is_missing():
    engine = DecisionEngine()
    decision = engine.decide(None)

    assert decision.action == "idle"


def test_explain_returns_analysis_without_changing_history():
    engine = DecisionEngine()

    explanation = engine.explain({"health": 20, "food": 20, "woodCount": 0})

    assert explanation["action"] == "mine_wood"
    assert explanation["analysis"]["resource_status"] == "needs_wood"
    assert engine.get_history() == []


def test_history_records_real_decisions():
    engine = DecisionEngine()

    engine.decide({"health": 20, "food": 20, "woodCount": 0})

    history = engine.get_history()
    assert len(history) == 1
    assert history[0]["action"] == "mine_wood"
