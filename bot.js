const mineflayer = require('mineflayer');
const { pathfinder, goals } = require('mineflayer-pathfinder');
const collectBlock = require('mineflayer-collectblock').plugin;
const pvp = require('mineflayer-pvp').plugin;
const memoryStore = require('./memory');
const { createLogger } = require('./logger');
const { createActions } = require('./actions');
const { createState } = require('./state');
const { createActionRunner } = require('./actionRunner');
const { createChatCommands } = require('./chatCommands');
const { BOT_CONFIG } = require('./config');
const { createApiClient } = require('./apiClient');
const { startLoops } = require('./loops');
const bot = mineflayer.createBot(BOT_CONFIG);
const apiClient = createApiClient();

const {
    logCooldown,
    safeChat,
    forceChat,
    logActionResult
} = createLogger(bot);

const DEFAULT_MEMORY = {
    playerName: null,
    home: null
};

const actions = createActions({
    bot,
    goals,
    safeChat,
    getMemory: () => memory,
    getOwnerName: () => ownerName,
    setCombatMode: value => {
        combatMode = value;
    }
});

const {
    mineWood,
    collectNearbyItem,
    goHome,
    attackNearestZombie,
    eatFood,
    startFollow,
    stopFollow,
    actionResult
} = actions;

const { runAction } = createActionRunner({
    bot,
    actions,
    safeChat,
    logCooldown,
    logActionResult,
    setCombatMode: value => {
        combatMode = value;
    },
    getManualBusy: () => manualBusy
});

const { getState } = createState({
    bot,
    getMemory: () => memory,
    getOwnerName: () => ownerName,
    setOwnerName: value => {
        ownerName = value;
    },
    getPlayerUnderAttack: () => playerUnderAttack,
    getFollowAllowed: () => followAllowed,
    getCombatAllowed: () => combatAllowed,
    getManualBusy: () => manualBusy,
    getItemCollectAllowed: () => itemCollectAllowed,
    logCooldown
});

startLoops({
    getState,
    runAction,
    apiClient
});

const { handleChat } = createChatCommands({
    bot,
    goals,
    safeChat,
    forceChat,
    askAI: apiClient.askAI,
    getMemory: () => memory,
    saveMemory,
    getOwnerName: () => ownerName,
    setOwnerName: value => {
        ownerName = value;
    },
    getCombatMode: () => combatMode,
    setCombatMode: value => {
        combatMode = value;
    },
    getFollowAllowed: () => followAllowed,
    setFollowAllowed: value => {
        followAllowed = value;
    },
    getCombatAllowed: () => combatAllowed,
    setCombatAllowed: value => {
        combatAllowed = value;
    },
    getManualBusy: () => manualBusy,
    setManualBusy: value => {
        manualBusy = value;
    },
    setPlayerUnderAttack: value => {
        playerUnderAttack = value;
    },
    getItemCollectAllowed: () => itemCollectAllowed,
    setItemCollectAllowed: value => {
        itemCollectAllowed = value;
    },
    actions
});

const HOSTILE_MOBS = new Set([
    'zombie',
    'skeleton',
    'spider',
    'cave_spider',
    'creeper',
    'husk',
    'drowned',
    'witch',
    'slime',
    'magma_cube',
    'phantom',
    'stray',
    'wither_skeleton',
    'pillager',
    'vindicator',
    'evoker',
    'ravager',
    'guardian',
    'elder_guardian',
    'blaze',
    'silverfish',
    'endermite',
    'hoglin',
    'zoglin'
]);

function isHostileMob(entity) {
    return entity &&
        entity.isValid !== false &&
        entity.position &&
        HOSTILE_MOBS.has(entity.name);
}

function findNearestHostileNear(position, radius = 24, maxYDiff = 6) {
    return Object.values(bot.entities)
        .filter(entity => {
            if (!isHostileMob(entity)) {
                return false;
            }

            const yDiff = Math.abs(entity.position.y - position.y);

            if (yDiff > maxYDiff) {
                return false;
            }

            const distance = entity.position.distanceTo(position);
            return Number.isFinite(distance) && distance <= radius;
        })
        .sort((a, b) =>
            a.position.distanceTo(position) -
            b.position.distanceTo(position)
        )[0] || null;
}

bot.loadPlugin(pathfinder);
bot.loadPlugin(collectBlock);
bot.loadPlugin(pvp);

let combatMode = false;
let combatAllowed = true;
let currentAction = "idle";
let playerUnderAttack = false;
let playerDistance = 999;
let ownerName = null;
let memory = memoryStore.loadMemory(DEFAULT_MEMORY);
let followAllowed = true;
let manualBusy = false;
let itemCollectAllowed = false;
let lastSelfDefenseAt = 0;
let lastOwnerProtectionAt = 0;

function saveMemory() {
    memoryStore.saveMemory(memory);
}

async function triggerSelfDefense(reason) {
    const now = Date.now();

    if (now - lastSelfDefenseAt < 1500) {
        return;
    }

    lastSelfDefenseAt = now;

    const monster = findNearestHostileNear(bot.entity.position, 24, 6);

    if (!monster) {
        console.log(`${reason}: 주변 몬스터를 찾지 못함`);
        return;
    }

    console.log(`${reason}: ${monster.name} 감지, 자가방어 시작`);
    combatAllowed = true;
    combatMode = true;
    followAllowed = false;
    actions.stopFollow();

    if (actions.clearMovementControls) {
        actions.clearMovementControls();
    }

    try {
        await attackNearestZombie();
    } catch (err) {
        console.log('자가방어 공격 오류:', err.message);
    }
}

async function triggerOwnerProtection(reason) {
    const now = Date.now();

    if (now - lastOwnerProtectionAt < 1000) {
        return;
    }

    lastOwnerProtectionAt = now;

    console.log(`${reason}: 주인 보호를 최우선으로 실행`);
    playerUnderAttack = true;
    combatAllowed = true;
    combatMode = true;
    followAllowed = false;
    actions.stopFollow();

    if (actions.clearMovementControls) {
        actions.clearMovementControls();
    }

    try {
        await actions.protectOwner();
    } catch (err) {
        console.log('주인 보호 오류:', err.message);
    }
}

// ===== 접속 완료 =====
bot.once('spawn', () => {
    console.log('🤖 AI 친구 접속 완료!');

    setTimeout(() => {
        const players = Object.keys(bot.players)
            .filter(name => name !== bot.username);

        if (players.length > 0) {
            ownerName = players[0];
            console.log("주인 자동 설정:", ownerName);

            // follow가 null 상태에서 실패했을 수 있으므로 다시 판단하게 만듦
            currentAction = "idle";
        }
    }, 2000);
});

// ===== 채팅 처리 =====
bot.on("chat", handleChat);

bot.on("physicsTick", () => {
    if (bot.controlState && bot.controlState.sneak) {
        bot.setControlState('sneak', false);
    }
});

bot.on('entityDead', (entity) => {

    if (!combatMode) return;

    if (HOSTILE_MOBS.has(entity.name)) {

        setTimeout(() => {
            attackNearestZombie().catch(err => {
                console.log('연속 전투 오류:', err.message);
            });
        }, 500);
    }
});

bot.on("entityHurt", (entity) => {

    if (entity === bot.entity) {
        triggerSelfDefense('봇 피격 감지');
        return;
    }

    if (!ownerName) return;

    const player = bot.players[ownerName];

    if (!player || !player.entity) {
        return;
    }

    if (entity !== player.entity) {
        return;
    }

    const playerPos = player.entity.position;

    const nearbyMonster = findNearestHostileNear(playerPos, 16, 6);

    if (!nearbyMonster) {
        console.log("플레이어가 피해를 받았지만 주변 몬스터 없음 - 보호 행동 무시");
        return;
    }

    console.log(`플레이어 몬스터 피격 감지: ${nearbyMonster.name}`);

    playerUnderAttack = true;
    triggerOwnerProtection('플레이어 피격 감지');

    setTimeout(() => {
        playerUnderAttack = false;
    }, 5000);
});
