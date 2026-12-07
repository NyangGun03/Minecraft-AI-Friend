from __future__ import annotations

import re
from dataclasses import dataclass

import requests

from .memory_store import MemoryStore, normalize_player_name


MINECRAFT_COMMANDS = {
    "advancement", "attribute", "ban", "ban-ip", "banlist", "bossbar",
    "clear", "clone", "damage", "data", "datapack", "debug",
    "defaultgamemode", "deop", "difficulty", "effect", "enchant",
    "execute", "experience", "fill", "fillbiome", "forceload",
    "function", "gamemode", "gamerule", "give", "help", "item", "jfr",
    "kick", "kill", "list", "locate", "loot", "me", "msg", "op",
    "pardon", "particle", "perf", "place", "playsound", "publish",
    "recipe", "reload", "ride", "save-all", "save-off", "save-on",
    "say", "schedule", "scoreboard", "seed", "setblock",
    "setidletimeout", "setworldspawn", "spawnpoint", "spectate",
    "spreadplayers", "stop", "stopsound", "summon", "tag", "team",
    "teammsg", "teleport", "tell", "tellraw", "time", "title", "tm",
    "tp", "trigger", "w", "weather", "whitelist", "worldborder", "xp",
}


@dataclass(frozen=True)
class ChatResult:
    action: str
    response: str

    def to_dict(self) -> dict[str, str]:
        return {"action": self.action, "response": self.response}


def clean_game_chat(text: str) -> str:
    cleaned = re.sub(r"<think>.*?</think>", "", str(text), flags=re.DOTALL)
    cleaned = re.sub(r"[^\uAC00-\uD7A3a-zA-Z0-9\s.,!?~:;()\[\]_-]", "", cleaned)
    cleaned = cleaned.replace("\n", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:100]


class ChatService:
    def __init__(
        self,
        memory: MemoryStore,
        ollama_url: str = "http://localhost:11434/api/generate",
        model: str = "qwen2.5:3b",
    ) -> None:
        self.memory = memory
        self.ollama_url = ollama_url
        self.model = model

    def handle(self, message: str, username: str = "Player") -> ChatResult:
        original = message.strip()
        lowered = original.lower()

        if self._is_minecraft_command(lowered):
            return ChatResult("ignore", "")

        command_result = self._handle_project_command(original, lowered, username)
        if command_result:
            return command_result

        return self._ask_ollama(original, username)

    def _is_minecraft_command(self, message: str) -> bool:
        normalized = message[1:].strip() if message.startswith("/") else message
        first_word = normalized.split()[0] if normalized.split() else ""
        return first_word in MINECRAFT_COMMANDS or any(
            message.startswith(command) for command in MINECRAFT_COMMANDS
        )

    def _handle_project_command(
        self,
        original: str,
        lowered: str,
        username: str,
    ) -> ChatResult | None:
        if "따라" in original or "follow" in lowered:
            return ChatResult("follow", "좋아, 따라갈게!")

        if "멈춰" in original or "stop" in lowered:
            return ChatResult("stop", "여기서 기다릴게.")

        if self._is_name_question(original):
            name = self.memory.get_player_name() or normalize_player_name(username)
            if name:
                return ChatResult("chat", f"네 이름은 {name}이야.")
            return ChatResult("chat", "아직 이름을 기억하지 못했어.")

        name_to_remember = self._extract_name_to_remember(original)
        if name_to_remember:
            name = normalize_player_name(name_to_remember)
            if not name:
                return ChatResult("chat", "기억할 이름을 다시 말해줘.")
            self.memory.remember_player_name(name)
            return ChatResult("chat", f"{name}, 이름 기억했어.")

        if "내 이름" in original and ("기억" in original or "저장" in original):
            name = normalize_player_name(username)
            if not name:
                return ChatResult("chat", "기억할 이름을 다시 말해줘.")
            self.memory.remember_player_name(name)
            return ChatResult("chat", f"{name}, 이름 기억했어.")

        return None

    def _is_name_question(self, message: str) -> bool:
        return bool(
            re.search(r"내\s*이름", message) and
            ("뭐" in message or "누구" in message or "알아" in message)
        )

    def _extract_name_to_remember(self, message: str) -> str | None:
        if self._is_name_question(message):
            return None

        if "기억" in message or "저장" in message:
            return None

        match = re.match(r"^내\s*이름(?:은|이)?\s+(.+)$", message)
        if not match:
            return None
        return match.group(1)

    def _ask_ollama(self, message: str, username: str) -> ChatResult:
        prompt = (
            "너는 마인크래프트에서 플레이어를 도와주는 AI 친구야.\n"
            "규칙: 한 문장으로 짧고 친근하게 답하고, 게임 채팅에 어울리게 말해.\n"
            f"플레이어 이름: {username}\n"
            f"플레이어 말: {message}\n"
            "AI:"
        )

        try:
            response = requests.post(
                self.ollama_url,
                json={
                    "model": self.model,
                    "prompt": prompt,
                    "stream": False,
                    "keep_alive": "10m",
                    "options": {
                        "num_predict": 50,
                        "temperature": 0.4,
                        "top_p": 0.8,
                    },
                },
                timeout=15,
            )
            response.raise_for_status()
            answer = clean_game_chat(response.json().get("response", ""))
            return ChatResult("chat", answer or "응, 듣고 있어.")
        except requests.RequestException:
            return ChatResult("chat", "지금은 대답이 조금 느려.")
