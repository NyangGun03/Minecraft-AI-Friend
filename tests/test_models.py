from ai_friend.models import BotState


def test_bot_state_normalizes_bad_values():
    state = BotState.from_dict(
        {
            "health": "999",
            "food": "-2",
            "followAllowed": "false",
            "combatAllowed": "0",
            "playerDistance": "-10",
            "zombieDistance": "nan",
            "woodCount": "-3",
        }
    )

    assert state.health == 20.0
    assert state.food == 0.0
    assert state.follow_allowed is False
    assert state.combat_allowed is False
    assert state.player_distance == 0.0
    assert state.zombie_distance == 999.0
    assert state.wood_count == 0.0
