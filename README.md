# Minecraft AI Friend 실행 설명서

Minecraft AI Friend는 마인크래프트 Java Edition에서 플레이어를 따라다니고, 채팅 명령을 이해하며, 상황에 따라 행동을 선택하는 AI 친구 봇입니다.

이 프로젝트는 두 부분으로 나뉩니다.

- Python AI Core: 상태 분석, 행동 결정, 메모리, 채팅 응답, 대시보드 담당
- JavaScript Minecraft Adapter: Minecraft 접속, 상태 수집, 실제 행동 실행 담당

즉, Minecraft 안에서 움직이는 부분은 JavaScript가 맡고, 어떤 행동을 할지 판단하는 핵심 로직은 Python이 맡습니다.

## 1. 실행 전 주의사항

이 프로그램은 Minecraft Java Edition 기준으로 동작합니다. Windows, 모바일, 콘솔에서 사용하는 Bedrock Edition에서는 같은 방식으로 실행되지 않습니다.

싱글플레이 월드를 LAN으로 열어 실행하는 방식이므로, Minecraft Java Edition이 설치되어 있어야 실제 게임 안에서 봇을 볼 수 있습니다.

또한 실제 Minecraft 봇 접속에는 Node.js가 필요합니다. 처음 컴퓨터에 Minecraft와 Python만 설치되어 있다면, 아래 안내에 따라 Node.js와 필요한 패키지를 추가로 설치해야 합니다.

일반 채팅에 AI가 자연스럽게 답변하는 기능은 Ollama를 사용합니다. Ollama가 없어도 일부 명령형 기능은 테스트할 수 있지만, 일반 대화 응답은 정상적으로 나오지 않을 수 있습니다.

## 2. 폴더 준비

프로젝트 폴더를 먼저 엽니다.

예시:

```powershell
cd .\Minecraft-AI-Friend
```

앞으로 나오는 명령어는 모두 이 프로젝트 폴더에서 실행합니다.

## 3. 실제 Minecraft에서 실행하는 방법

이 방법은 Minecraft Java Edition에서 `AI_Friend` 봇을 실제로 접속시키는 전체 실행 방법입니다.

### 3.1 필요한 프로그램 설치

컴퓨터에 Minecraft와 Python만 설치되어 있다면 다음 프로그램이 추가로 필요합니다.

1. Node.js 설치

Node.js 공식 사이트에서 LTS 버전을 설치합니다.

```text
https://nodejs.org/
```

설치 후 PowerShell을 새로 열고 다음 명령어로 확인합니다.

```powershell
node -v
npm -v
```

버전이 출력되면 정상입니다.

2. Ollama 설치

일반 채팅 AI 응답까지 사용하려면 Ollama를 설치합니다.

```text
https://ollama.com/
```

설치 후 다음 명령어로 모델을 내려받습니다.

```powershell
ollama pull qwen2.5:3b
```

Ollama는 백그라운드에서 실행되어 있어야 합니다. 일반적으로 설치 후 자동 실행되지만, 대화 응답이 나오지 않으면 Ollama가 실행 중인지 확인합니다.

### 3.2 Python 가상환경 만들기

프로젝트 폴더에서 Python 가상환경을 만듭니다.

```powershell
python -m venv .venv
```

가상환경을 실행합니다.

```powershell
.\.venv\Scripts\activate
```

PowerShell 실행 정책 때문에 activate가 막히면, 아래 명령어를 한 번 실행한 뒤 다시 시도합니다.

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

가상환경이 켜지면 줄 앞에 `(.venv)`가 보입니다.

### 3.3 Python 패키지 설치

다음 명령어로 Python 패키지를 설치합니다.

```powershell
python -m pip install -r requirements.txt
```

설치되는 주요 패키지는 다음과 같습니다.

- FastAPI: Python 서버
- Uvicorn: FastAPI 실행
- Requests: Ollama API 호출
- Pytest: Python 테스트 실행

### 3.4 Node.js 패키지 설치

다음 명령어로 JavaScript 패키지를 설치합니다.

```powershell
npm install
```

설치되는 주요 패키지는 다음과 같습니다.

- mineflayer: Minecraft 봇 접속
- mineflayer-pathfinder: 이동 경로 탐색
- mineflayer-collectblock: 블록 채집
- mineflayer-pvp: 전투 기능
- axios: Python 서버와 HTTP 통신

### 3.5 Minecraft LAN 서버 열기

Minecraft Java Edition을 실행합니다.

1. 싱글플레이 월드에 들어갑니다.
2. `Esc` 키를 누릅니다.
3. `LAN 서버 열기`를 누릅니다.
4. 필요하면 치트 허용을 켭니다.
5. `LAN 세계 시작`을 누릅니다.
6. 채팅창에 표시되는 포트 번호를 확인합니다.

예를 들어 채팅창에 다음과 같이 표시될 수 있습니다.

```text
로컬 게임이 63299 포트에서 열렸습니다
```

이 경우 LAN 포트 번호는 `63299`입니다.

### 3.6 config.js에 포트 번호 입력

프로젝트 폴더의 `config.js` 파일을 엽니다.

아래 부분의 `port` 값을 Minecraft LAN 포트 번호로 바꾼 후 파일을 저장합니다

```js
const BOT_CONFIG = {
    host: '127.0.0.1',
    port: 63299,
    username: 'AI_Friend'
};
```

주의할 점은 LAN 서버를 새로 열 때마다 포트 번호가 바뀔 수 있다는 것입니다. Minecraft를 껐다 켜거나 LAN 서버를 다시 열었다면, 새 포트 번호를 다시 확인해서 `config.js`에 입력해야 합니다.

### 3.7 Python 서버 실행

PowerShell 창을 하나 열고 프로젝트 폴더로 이동합니다.

가상환경을 켭니다.

```powershell
.\.venv\Scripts\activate
```

Python FastAPI 서버를 실행합니다.

```powershell
python -m uvicorn ai_server:app --reload
```

정상 실행되면 다음 주소에서 서버가 열립니다.

```text
http://127.0.0.1:8000
```

대시보드는 아래 주소에서 확인할 수 있습니다.

```text
http://127.0.0.1:8000/dashboard
```

이 PowerShell 창은 끄지 않고 그대로 둡니다.

### 3.8 Minecraft 봇 실행

새 PowerShell 창을 하나 더 엽니다.

프로젝트 폴더로 이동한 뒤 다음 명령어를 실행합니다.

```powershell
npm start
```

또는 아래 명령어를 사용해도 됩니다.

```powershell
node bot.js
```

정상 실행되면 Minecraft 월드 안에 `AI_Friend`라는 봇이 접속합니다.

### 3.9 실행 확인

Minecraft 채팅창에서 다음 명령을 입력해 봅니다.

```text
안녕
따라와
멈춰
상태 알려줘
내 이름은 윤성이야
내 이름 기억해?
여기를 집으로 기억해
집 어디야?
나무 캐줘
나무 줘
좀비 공격해
```

대시보드에서는 다음 내용을 확인할 수 있습니다.

- Python 서버 상태
- 봇 체력과 배고픔
- 플레이어와의 거리
- 주변 몬스터 정보
- Python이 선택한 다음 행동
- 최근 의사결정 기록
- 저장된 메모리 정보

## 4. Python만 설치된 컴퓨터에서 확인하는 방법

Minecraft, Node.js, Ollama가 없어도 Python 핵심 로직은 확인할 수 있습니다.

이 방법은 실제 Minecraft 봇을 접속시키는 것이 아니라, Python 코드가 상태를 분석하고 행동을 결정하는 과정을 터미널에서 확인하는 방식입니다.

### 4.1 프로젝트 폴더 열기

PowerShell에서 프로젝트 폴더로 이동합니다.

```powershell
cd .\Minecraft-AI-Friend
```

### 4.2 Python 가상환경 만들기

```powershell
python -m venv .venv
```

### 4.3 가상환경 실행

```powershell
.\.venv\Scripts\activate
```

### 4.4 Python 패키지 설치

```powershell
python -m pip install -r requirements.txt
```

### 4.5 자가진단 실행

자가진단은 Minecraft를 켜지 않고도 Python 핵심 기능이 정상인지 확인하는 코드입니다.

```powershell
python -m ai_friend.self_check
```

정상이라면 다음과 같은 내용이 출력됩니다.

```text
Minecraft AI Friend Python 자가진단
- Minecraft 상태가 없을 때 안전하게 대기하는지 확인 완료
- 잘못된 상태값을 안전하게 정리하는지 확인 완료
- 체력, 배고픔, 몬스터 정보를 바탕으로 위험도를 계산하는지 확인 완료
- 메모리 저장과 채팅 명령 처리가 정상인지 확인 완료
- 행동 선택 이유와 의사결정 기록이 남는지 확인 완료
모든 Python 핵심 기능 자가진단을 통과했습니다.
```

### 4.6 시뮬레이션 실행

시뮬레이션은 미리 준비된 여러 Minecraft 상황을 Python 코드에 넣고, Python이 어떤 행동을 선택하는지 보여줍니다.

```powershell
python -m ai_friend.simulator
```

예를 들어 다음과 같은 상황을 확인할 수 있습니다.

- 처음 접속했는데 나무가 없는 상황
- 플레이어가 몬스터에게 공격받는 상황
- 배고픔 수치가 낮은 상황
- 체력이 낮고 집 위치를 알고 있는 상황
- 플레이어가 멀어진 상황

각 상황마다 Python은 상태를 분석하고 다음 행동을 선택합니다.

예시 행동:

- `mine_wood`: 나무 캐기
- `protect`: 플레이어 보호
- `eat`: 음식 먹기
- `go_home`: 집으로 이동
- `follow`: 플레이어 따라가기
- `attack`: 몬스터 공격
- `idle`: 대기

이 방법을 사용하면 Minecraft가 없는 컴퓨터에서도 Python 의사결정 로직을 확인할 수 있습니다.

## 5. 선택 기능: Python 서버만 실행해서 대시보드 보기

Minecraft 봇을 접속하지 않아도 Python 서버 자체는 실행할 수 있습니다.

```powershell
python -m uvicorn ai_server:app --reload
```

브라우저에서 아래 주소를 엽니다.

```text
http://127.0.0.1:8000/dashboard
```

다만 Minecraft 봇이 접속하지 않은 상태에서는 실제 게임 상태가 들어오지 않으므로, 대시보드에 표시되는 정보가 비어 있거나 대기 상태로 보일 수 있습니다.

## 6. 자주 발생하는 문제

### PowerShell에서 npm 명령이 막히는 경우

PowerShell 실행 정책 문제일 수 있습니다.

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

그 뒤 PowerShell을 다시 열고 실행합니다.

### AI_Friend가 Minecraft에 접속하지 않는 경우

다음을 확인합니다.

- Minecraft Java Edition인지 확인
- 싱글플레이 월드를 LAN으로 열었는지 확인
- LAN 포트 번호를 `config.js`에 정확히 입력했는지 확인
- Python 서버가 먼저 실행되어 있는지 확인
- `npm install`을 실행했는지 확인

### 일반 대화 답변이 나오지 않는 경우

Ollama가 실행 중인지 확인합니다.

```powershell
ollama list
```

`qwen2.5:3b` 모델이 없다면 다음 명령어를 실행합니다.

```powershell
ollama pull qwen2.5:3b
```

### Python 패키지를 찾을 수 없다는 오류가 나는 경우

가상환경을 켰는지 확인합니다.

```powershell
.\.venv\Scripts\activate
```

그 뒤 다시 설치합니다.

```powershell
python -m pip install -r requirements.txt
```

### 포트 번호 오류가 나는 경우

Minecraft LAN 포트는 매번 바뀔 수 있습니다.

Minecraft 채팅창에 표시된 최신 포트 번호를 다시 확인하고 `config.js`의 `port` 값을 수정합니다.

## 7. 검증 명령어

JavaScript 문법 검사는 다음 명령어로 실행합니다.

```powershell
npm run check
```

Python 핵심 기능 자가진단은 다음 명령어로 실행합니다.

```powershell
python -m ai_friend.self_check
```

Python 테스트는 다음 명령어로 실행합니다.

```powershell
python -m pytest
```

## 8. 핵심 정리

실제 Minecraft에서 실행하려면 다음 순서로 진행합니다.

1. Minecraft Java Edition에서 싱글플레이 월드 접속
2. LAN 서버 열기
3. 표시된 LAN 포트 번호를 `config.js`에 입력
4. Python 서버 실행
5. JavaScript 봇 실행
6. Minecraft 안에서 `AI_Friend` 접속 확인
7. `/dashboard`에서 상태와 판단 기록 확인

Python만 설치된 컴퓨터에서는 다음 두 명령어로 핵심 로직을 확인할 수 있습니다.

```powershell
python -m ai_friend.self_check
python -m ai_friend.simulator
```
