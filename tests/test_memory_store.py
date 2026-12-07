from ai_friend.memory_store import MemoryStore
from ai_friend.models import Position


def test_memory_store_saves_and_reloads(tmp_path):
    path = tmp_path / "memory.json"
    memory = MemoryStore(path)

    memory.remember_player_name("Taery")
    memory.remember_home(Position(1, 2, 3))

    reloaded = MemoryStore(path)

    assert reloaded.get_player_name() == "Taery"
    assert reloaded.get_home() == {"x": 1, "y": 2, "z": 3}
    assert reloaded.summary()["eventCount"] >= 2
