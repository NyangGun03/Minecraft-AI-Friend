const ACTION_BUSY_TIME = {
    protect: 1500,
    attack: 1800,
    eat: 3000,
    follow: 2500,
    mine_wood: 6000,
    go_home: 6000,
    collect_item: 2500,
    idle: 500
};

const REPEATABLE_ACTIONS = [
    'protect',
    'attack',
    'eat',
    'mine_wood',
    'collect_item',
    'go_home'
];

const ACTION_PRIORITY_JS = {
    idle: 0,
    follow: 1,
    mine_wood: 2,
    collect_item: 3,
    go_home: 4,
    attack: 5,
    eat: 6,
    protect: 7
};

function createActionRunner({
    bot,
    actions,
    safeChat,
    logCooldown,
    logActionResult,
    setCombatMode,
    getManualBusy
}) {
    let currentBotAction = 'idle';
    let actionBusy = false;
    let lastActionStartedAt = 0;

    function canRunAction(newAction) {

        if (
            getManualBusy &&
            getManualBusy() &&
            newAction !== 'protect'
        ) {
            logCooldown(
                `manual-busy-${newAction}`,
                `수동 명령 진행 중이라 자동 행동 무시: ${newAction}`,
                3000
            );

            return false;
        }

        if (actionBusy) {

            const currentPriority = ACTION_PRIORITY_JS[currentBotAction] || 0;
            const newPriority = ACTION_PRIORITY_JS[newAction] || 0;

            if (newAction === 'protect' && newPriority > currentPriority) {
                logCooldown(
                    `interrupt-${currentBotAction}-${newAction}`,
                    `긴급 행동 허용: ${currentBotAction} -> ${newAction}`,
                    1000
                );
                return true;
            }

            logCooldown(
                `busy-${currentBotAction}-${newAction}`,
                `행동 진행 중이라 무시: ${newAction} / 현재: ${currentBotAction}`,
                3000
            );

            return false;
        }

        if (
            newAction === currentBotAction &&
            !REPEATABLE_ACTIONS.includes(newAction)
        ) {
            logCooldown(
                `same-${newAction}`,
                `이미 같은 행동 중이라 무시: ${newAction}`,
                3000
            );

            return false;
        }

        return true;
    }

    async function runAction(actionData) {
        const action = actionData.action;
        const reason = actionData.reason;

        if (action === 'idle') {
            logCooldown(
                'auto-idle',
                `자동 대기 상태: ${reason}`,
                5000
            );
            return;
        }

        if (!canRunAction(action)) {
            return;
        }

        currentBotAction = action;
        actionBusy = true;
        lastActionStartedAt = Date.now();

        console.log(`행동 실행: ${action} / 이유: ${reason}`);

        let result = actions.actionResult(true, "처리 완료");

        try {
            if (action === 'protect') {
                actions.stopFollow();
                setCombatMode(true);
                safeChat("도와줄게!");
                result = await actions.protectOwner();

            } else if (action === 'attack') {
                actions.stopFollow();
                setCombatMode(true);
                safeChat("몬스터 발견!");
                result = await actions.attackNearestZombie();

            } else if (action === 'eat') {
                result = await actions.eatFood();

            } else if (action === 'follow') {
                safeChat("따라갈게!");
                result = actions.startFollow();

            } else if (action === 'mine_wood') {
                result = await actions.mineWood();

            } else if (action === 'go_home') {
                result = await actions.goHome();

            } else if (action === 'collect_item') {
                result = await actions.collectNearbyItem();

            } else if (action === 'idle') {
                console.log("대기 상태");

                result = actions.actionResult(true, "대기 상태 전환");
            }

            logActionResult(action, result);

        } catch (err) {
            console.log('행동 실행 오류:', err.message);

        } finally {
            const busyTime = ACTION_BUSY_TIME[action] || 1000;
            const elapsed = Date.now() - lastActionStartedAt;
            const remain = Math.max(0, busyTime - elapsed);

            setTimeout(() => {
                actionBusy = false;
                console.log(`행동 잠금 해제: ${action}`);
            }, remain);
        }
    }

    return {
        runAction
    };
}

module.exports = {
    createActionRunner
};
