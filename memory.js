const fs = require('fs');
const path = require('path');

const MEMORY_FILE = path.join(__dirname, 'memory.json');

function loadMemory(defaultMemory = {}) {
    try {
        if (!fs.existsSync(MEMORY_FILE)) {
            const newMemory = { ...defaultMemory };
            saveMemory(newMemory);
            console.log('기억 파일 생성 완료');
            return newMemory;
        }

        const data = fs.readFileSync(MEMORY_FILE, 'utf8');

        if (!data.trim()) {
            console.log('기억 파일이 비어있어서 기본 기억으로 시작');
            return { ...defaultMemory };
        }

        const savedMemory = JSON.parse(data);

        const memory = {
            ...defaultMemory,
            ...savedMemory
        };

        console.log('기억 불러오기 성공');
        return memory;

    } catch (err) {
        console.log('기억 불러오기 실패:', err.message);
        return { ...defaultMemory };
    }
}

function saveMemory(memory) {
    try {
        fs.writeFileSync(
            MEMORY_FILE,
            JSON.stringify(memory, null, 2),
            'utf8'
        );

        return true;

    } catch (err) {
        console.log('기억 저장 실패:', err.message);
        return false;
    }
}

module.exports = {
    loadMemory,
    saveMemory
};