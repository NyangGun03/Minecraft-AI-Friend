const { LOOP_INTERVAL } = require('./config');

function startLoops({
    getState,
    runAction,
    apiClient
}) {

    const stateLoop = setInterval(async () => {
        try {
            const state = getState();

            await apiClient.sendState(state);

        } catch (err) {
            console.log('state 전송 실패:', err.message);
        }
    }, LOOP_INTERVAL.state);

    const actionLoop = setInterval(async () => {
        try {
            const actionData = await apiClient.getAction();

            await runAction(actionData);

        } catch (err) {
            console.log('action 요청 오류:', err.message);
        }
    }, LOOP_INTERVAL.action);

    function stopLoops() {
        clearInterval(stateLoop);
        clearInterval(actionLoop);
    }

    return {
        stopLoops
    };
}

module.exports = {
    startLoops
};