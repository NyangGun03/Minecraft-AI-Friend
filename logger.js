const CHAT_COOLDOWN = 3000;

function createLogger(bot) {
    let lastChatTime = 0;
    let lastLogTimes = {};

    function logCooldown(key, message, cooldown = 3000) {
        const now = Date.now();
        const lastTime = lastLogTimes[key] || 0;

        if (now - lastTime < cooldown) {
            return;
        }

        lastLogTimes[key] = now;
        console.log(message);
    }

    function safeChat(message) {
        const now = Date.now();

        if (now - lastChatTime < CHAT_COOLDOWN) {
            logCooldown(
                `chat-${message}`,
                `채팅 쿨타임 중: ${message}`,
                3000
            );
            return;
        }

        lastChatTime = now;
        bot.chat(message);
    }

    function forceChat(message) {
        const now = Date.now();
        const waitTime = Math.max(0, CHAT_COOLDOWN - (now - lastChatTime));

        setTimeout(() => {
            lastChatTime = Date.now();
            bot.chat(message);
        }, waitTime);
    }

    function logActionResult(action, result) {
        console.log(
            `행동 결과: ${action} / 성공: ${result.success} / 메시지: ${result.message}`
        );

        if (result.detail) {
            console.log(`상세 정보: ${result.detail}`);
        }
    }

    return {
        logCooldown,
        safeChat,
        forceChat,
        logActionResult
    };
}

module.exports = {
    createLogger
};