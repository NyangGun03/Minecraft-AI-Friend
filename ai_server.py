from __future__ import annotations

from html import escape

from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from pydantic import BaseModel

from ai_friend.chat_service import ChatService
from ai_friend.decision import DecisionEngine
from ai_friend.memory_store import MemoryStore
from ai_friend.models import BotState
from ai_friend.state_analysis import analyze_state


app = FastAPI(
    title="Minecraft AI Friend Python Core",
    description="Python decision, state analysis, memory, and chat server.",
)

current_state: dict = {}
decision_engine = DecisionEngine()
memory_store = MemoryStore("memory.json")
chat_service = ChatService(memory_store)


class ChatRequest(BaseModel):
    message: str
    username: str = "Player"


ACTION_LABELS = {
    "idle": "대기",
    "follow": "플레이어 따라가기",
    "mine_wood": "나무 캐기",
    "collect_item": "아이템 줍기",
    "go_home": "집으로 이동",
    "attack": "몬스터 공격",
    "eat": "음식 먹기",
    "protect": "플레이어 보호",
}

ANALYSIS_LABELS = {
    "health_status": "체력 상태",
    "hunger_status": "배고픔 상태",
    "danger_level": "위험 상태",
    "player_status": "플레이어 거리",
    "resource_status": "자원 상태",
    "risk_score": "위험도 점수",
}

STATE_LABELS = {
    "health": "체력",
    "food": "배고픔",
    "playerDistance": "플레이어 거리",
    "zombieNearby": "몬스터 감지",
    "zombieDistance": "몬스터 거리",
    "nearestMonsterName": "가까운 몬스터",
    "woodCount": "나무 개수",
    "hasHome": "집 위치 저장",
    "homeDistance": "집까지 거리",
    "itemNearby": "주변 아이템",
    "itemDistance": "아이템 거리",
}


def yes_no(value: object) -> str:
    if isinstance(value, bool):
        return "예" if value else "아니오"
    if value is None:
        return "없음"
    return str(value)


def display_value(value: object) -> str:
    if isinstance(value, float):
        return f"{value:.1f}"
    return yes_no(value)


def render_row(label: str, value: object) -> str:
    return (
        "<div class='row'>"
        f"<span>{escape(label)}</span>"
        f"<strong>{escape(display_value(value))}</strong>"
        "</div>"
    )


def render_status_badge(has_state: bool) -> str:
    if has_state:
        return "<span class='badge ok'>Minecraft 상태 수신 중</span>"
    return "<span class='badge wait'>Minecraft 상태 대기 중</span>"


def render_dashboard() -> str:
    has_state = bool(current_state)
    memory = memory_store.summary()
    analysis = get_analysis()
    explanation = explain_action()
    history = decision_engine.get_history()[-5:]
    action = explanation.get("action", "idle")
    reason = explanation.get("reason", "No Minecraft state has been received yet")
    home = memory.get("home")

    analysis_rows = []
    if has_state:
        for key, label in ANALYSIS_LABELS.items():
            analysis_rows.append(render_row(label, analysis.get(key, "-")))
    else:
        analysis_rows.append(
            "<p class='empty'>아직 JS 봇이 Minecraft 상태를 보내지 않았습니다.</p>"
        )

    state_rows = []
    if has_state:
        for key, label in STATE_LABELS.items():
            state_rows.append(render_row(label, current_state.get(key, "-")))
    else:
        state_rows.append("<p class='empty'>봇이 접속하면 이곳에 체력, 배고픔, 거리 정보가 표시됩니다.</p>")

    if home:
        home_text = f"X:{home.get('x')} Y:{home.get('y')} Z:{home.get('z')}"
    else:
        home_text = "저장된 집 위치 없음"

    history_items = []
    for item in reversed(history):
        item_action = item.get("action", "idle")
        history_items.append(
            "<li>"
            f"<b>{escape(ACTION_LABELS.get(item_action, item_action))}</b>"
            f"<span>{escape(str(item.get('reason', '')))}</span>"
            "</li>"
        )

    if not history_items:
        history_items.append("<li><b>기록 없음</b><span>아직 실제 의사결정 기록이 없습니다.</span></li>")

    return f"""
<!doctype html>
<html lang="ko">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="3">
  <title>Minecraft AI Friend 진단 대시보드</title>
  <style>
    :root {{
      color-scheme: light;
      --bg: #f5f7fb;
      --panel: #ffffff;
      --ink: #172033;
      --muted: #667085;
      --line: #d9e0ea;
      --green: #16803c;
      --amber: #9a6500;
      --blue: #1d5fd1;
      --red: #c0362c;
    }}
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: "Segoe UI", "Malgun Gothic", Arial, sans-serif;
    }}
    header {{
      padding: 28px 32px 18px;
      border-bottom: 1px solid var(--line);
      background: #fff;
    }}
    h1 {{ margin: 0 0 8px; font-size: 28px; letter-spacing: 0; }}
    h2 {{ margin: 0 0 14px; font-size: 18px; letter-spacing: 0; }}
    p {{ margin: 0; color: var(--muted); line-height: 1.55; }}
    main {{
      max-width: 1180px;
      margin: 0 auto;
      padding: 22px;
      display: grid;
      grid-template-columns: repeat(12, 1fr);
      gap: 16px;
    }}
    section {{
      background: var(--panel);
      border: 1px solid var(--line);
      border-radius: 8px;
      padding: 18px;
      min-width: 0;
    }}
    .span-4 {{ grid-column: span 4; }}
    .span-6 {{ grid-column: span 6; }}
    .span-8 {{ grid-column: span 8; }}
    .span-12 {{ grid-column: span 12; }}
    .badge {{
      display: inline-flex;
      align-items: center;
      min-height: 28px;
      padding: 4px 10px;
      border-radius: 999px;
      font-weight: 700;
      font-size: 13px;
      border: 1px solid;
    }}
    .ok {{ color: var(--green); background: #eaf7ee; border-color: #bfe8ca; }}
    .wait {{ color: var(--amber); background: #fff7df; border-color: #f1d58a; }}
    .action {{
      font-size: 30px;
      line-height: 1.2;
      font-weight: 800;
      color: var(--blue);
      margin: 10px 0 8px;
    }}
    .code {{
      display: inline-block;
      font-family: Consolas, monospace;
      color: #364152;
      background: #eef2f7;
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 4px 8px;
      margin-bottom: 12px;
    }}
    .row {{
      display: flex;
      justify-content: space-between;
      gap: 14px;
      padding: 9px 0;
      border-bottom: 1px solid #edf1f6;
    }}
    .row:last-child {{ border-bottom: 0; }}
    .row span {{ color: var(--muted); }}
    .row strong {{ text-align: right; overflow-wrap: anywhere; }}
    .empty {{
      padding: 10px 0;
      color: var(--muted);
    }}
    ul {{
      list-style: none;
      padding: 0;
      margin: 0;
      display: grid;
      gap: 10px;
    }}
    li {{
      border: 1px solid #edf1f6;
      border-radius: 8px;
      padding: 10px 12px;
      background: #fbfcfe;
    }}
    li b {{ display: block; margin-bottom: 4px; }}
    li span {{ color: var(--muted); font-size: 14px; }}
    .links {{
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
    }}
    .links a {{
      color: var(--blue);
      text-decoration: none;
      border: 1px solid var(--line);
      border-radius: 6px;
      padding: 7px 10px;
      background: #fff;
    }}
    .note {{
      color: var(--muted);
      font-size: 13px;
      margin-top: 10px;
    }}
    @media (max-width: 900px) {{
      main {{ grid-template-columns: 1fr; padding: 14px; }}
      .span-4, .span-6, .span-8, .span-12 {{ grid-column: span 1; }}
      header {{ padding: 22px 18px 14px; }}
    }}
  </style>
</head>
<body>
  <header>
    <h1>Minecraft AI Friend 진단 대시보드</h1>
    <p>Python AI 코어가 현재 상태를 어떻게 분석하고 어떤 행동을 선택하는지 한 화면에서 확인합니다.</p>
  </header>
  <main>
    <section class="span-4">
      <h2>서버 상태</h2>
      {render_status_badge(has_state)}
      {render_row("Python 서버", "실행 중")}
      {render_row("저장된 이름", memory.get("playerName") or "없음")}
      {render_row("집 위치", home_text)}
      {render_row("메모리 이벤트", memory.get("eventCount", 0))}
    </section>

    <section class="span-8">
      <h2>다음 행동</h2>
      <p>Python 의사결정 엔진이 현재 상태를 보고 선택한 행동입니다.</p>
      <div class="action">{escape(ACTION_LABELS.get(action, action))}</div>
      <div class="code">{escape(action)}</div>
      <p><b>선택 이유:</b> {escape(str(reason))}</p>
    </section>

    <section class="span-6">
      <h2>상태 분석</h2>
      {"".join(analysis_rows)}
    </section>

    <section class="span-6">
      <h2>Minecraft 원본 상태</h2>
      {"".join(state_rows)}
    </section>

    <section class="span-6">
      <h2>최근 의사결정 기록</h2>
      <ul>{"".join(history_items)}</ul>
    </section>

    <section class="span-6">
      <h2>API 바로가기</h2>
      <p>영상에서는 이 대시보드를 보여주고, 필요할 때만 JSON API를 열면 됩니다.</p>
      <div class="links">
        <a href="/health">health</a>
        <a href="/analysis">analysis</a>
        <a href="/explain">explain</a>
        <a href="/history">history</a>
        <a href="/memory">memory</a>
        <a href="/report">report</a>
        <a href="/docs">FastAPI docs</a>
      </div>
      <p class="note">이 화면은 3초마다 자동 새로고침됩니다.</p>
    </section>
  </main>
</body>
</html>
"""


@app.get("/", response_class=HTMLResponse)
def root() -> HTMLResponse:
    return HTMLResponse(render_dashboard())


@app.get("/dashboard", response_class=HTMLResponse)
def dashboard() -> HTMLResponse:
    return HTMLResponse(render_dashboard())


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "has_state": bool(current_state),
        "memory": memory_store.summary(),
    }


@app.post("/state")
def update_state(state: dict) -> dict[str, str]:
    global current_state
    current_state = state
    return {"status": "ok"}


@app.get("/analysis")
def get_analysis() -> dict:
    if not current_state:
        return {
            "status": "waiting",
            "message": "No Minecraft state has been received yet",
        }
    bot_state = BotState.from_dict(current_state)
    return analyze_state(bot_state).to_dict()


@app.get("/action")
def get_action() -> dict[str, str]:
    if not current_state:
        return decision_engine.decide(None).to_dict()
    return decision_engine.decide(BotState.from_dict(current_state)).to_dict()


@app.get("/explain")
def explain_action() -> dict:
    if not current_state:
        return decision_engine.explain(None)
    return decision_engine.explain(BotState.from_dict(current_state))


@app.get("/history")
def get_history() -> dict:
    return {
        "count": len(decision_engine.history),
        "items": decision_engine.get_history(),
    }


@app.get("/memory")
def get_memory() -> dict:
    return memory_store.summary()


@app.get("/report")
def get_report() -> dict:
    state_message = "Minecraft state received" if current_state else "Waiting for Minecraft state"
    return {
        "project": "Minecraft AI Friend",
        "python_core_modules": [
            "ai_friend.models",
            "ai_friend.state_analysis",
            "ai_friend.decision",
            "ai_friend.memory_store",
            "ai_friend.chat_service",
            "ai_friend.simulator",
            "ai_friend.self_check",
        ],
        "adapter_role": "JavaScript connects to Minecraft and executes Python decisions.",
        "runtime_state": state_message,
        "memory": memory_store.summary(),
        "latest_decisions": decision_engine.get_history()[-5:],
    }


@app.post("/reset")
def reset_runtime() -> dict[str, str]:
    global current_state
    current_state = {}
    decision_engine.reset()
    return {"status": "reset"}


@app.post("/chat")
def chat(data: ChatRequest) -> dict[str, str]:
    return chat_service.handle(data.message, data.username).to_dict()
