from ai_friend.chat_service import ChatService
from ai_friend.memory_store import MemoryStore


def test_chat_ignores_minecraft_server_command(tmp_path):
    service = ChatService(MemoryStore(tmp_path / "memory.json"))

    result = service.handle("/tp Steve Alex", "Steve")

    assert result.action == "ignore"
    assert result.response == ""


def test_chat_remembers_player_name(tmp_path):
    service = ChatService(MemoryStore(tmp_path / "memory.json"))

    saved = service.handle("내 이름 기억해", "Taery")
    recalled = service.handle("내 이름 뭐야?", "Taery")

    assert saved.action == "chat"
    assert "Taery" in recalled.response


def test_chat_extracts_korean_name_without_sentence_ending(tmp_path):
    memory = MemoryStore(tmp_path / "memory.json")
    service = ChatService(memory)

    service.handle("내 이름은 윤성이야", "Player")
    recalled = service.handle("내 이름 뭐야?", "Player")

    assert memory.get_player_name() == "윤성"
    assert "윤성이야이야" not in recalled.response
    assert "윤성" in recalled.response


def test_name_question_does_not_overwrite_saved_name(tmp_path):
    memory = MemoryStore(tmp_path / "memory.json")
    service = ChatService(memory)

    service.handle("내 이름은 윤성이야", "Player")
    service.handle("내 이름은 뭐야?", "Player")

    assert memory.get_player_name() == "윤성"


def test_new_name_overwrites_old_name(tmp_path):
    memory = MemoryStore(tmp_path / "memory.json")
    service = ChatService(memory)

    service.handle("내 이름은 윤성이야", "Player")
    service.handle("내 이름은 춘식이야", "Player")
    recalled = service.handle("내 이름이 뭐야?", "Player")

    assert memory.get_player_name() == "춘식"
    assert "춘식" in recalled.response
    assert "윤성" not in recalled.response


def test_chat_follow_command_returns_action(tmp_path):
    service = ChatService(MemoryStore(tmp_path / "memory.json"))

    result = service.handle("따라와", "Steve")

    assert result.action == "follow"

