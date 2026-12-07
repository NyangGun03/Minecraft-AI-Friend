const axios = require('axios');
const { API_CONFIG } = require('./config');

function createApiClient() {

    async function askAI(message, username) {
        try {
            const response = await axios.post(
                `${API_CONFIG.baseUrl}/chat`,
                {
                    message: message,
                    username: username
                },
                {
                    timeout: 15000
                }
            );

            return response.data;

        } catch (error) {
            console.log('AI 대화 요청 실패:', error.message);

            return {
                action: "chat",
                response: "지금은 대답이 조금 늦어."
            };
        }
    }

    async function sendState(state) {
        await axios.post(
            `${API_CONFIG.baseUrl}/state`,
            state
        );
    }

    async function getAction() {
        const response = await axios.get(
            `${API_CONFIG.baseUrl}/action`
        );

        return response.data;
    }

    return {
        askAI,
        sendState,
        getAction
    };
}

module.exports = {
    createApiClient
};