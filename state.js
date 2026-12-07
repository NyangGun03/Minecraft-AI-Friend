const Vec3 = require('vec3');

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

function findNearestHostile(bot, referencePosition, radius = 24, maxYDiff = 6) {
    return Object.values(bot.entities)
        .filter(entity => {
            if (!isHostileMob(entity)) {
                return false;
            }

            const yDiff = Math.abs(entity.position.y - referencePosition.y);

            if (yDiff > maxYDiff) {
                return false;
            }

            const distance = entity.position.distanceTo(referencePosition);
            return Number.isFinite(distance) && distance <= radius;
        })
        .sort((a, b) =>
            a.position.distanceTo(referencePosition) -
            b.position.distanceTo(referencePosition)
        )[0] || null;
}

function createState({
    bot,
    getMemory,
    getOwnerName,
    setOwnerName,
    getPlayerUnderAttack,
    getFollowAllowed,
    getCombatAllowed,
    getManualBusy,
    getItemCollectAllowed,
    logCooldown
}) {

    function getState() {
        const memory = getMemory();

        const hostileMob = findNearestHostile(bot, bot.entity.position, 24, 6);

        const droppedItem = bot.nearestEntity(entity =>
            entity.name === "item"
        );

        const woodCount = bot.inventory.items()
            .filter(item => item.name.includes("log"))
            .reduce((sum, item) => sum + item.count, 0);

        const homeDistance = memory.home
            ? bot.entity.position.distanceTo(
                new Vec3(
                    memory.home.x,
                    memory.home.y,
                    memory.home.z
                )
              )
            : 999;

        let player = null;
        const ownerName = getOwnerName();

        if (ownerName && bot.players[ownerName]) {
            player = bot.players[ownerName];
        }

        if (!player || !player.entity) {
            const players = Object.values(bot.players)
                .filter(p =>
                    p.username !== bot.username &&
                    p.entity
                );

            if (players.length > 0) {
                player = players[0];
                setOwnerName(player.username);

                logCooldown(
                    'owner-reset',
                    `주인 재설정: ${player.username}`,
                    5000
                );
            }
        }

        const playerDistanceValue =
            player && player.entity
                ? bot.entity.position.distanceTo(
                    player.entity.position
                  )
                : 999;

        return {
            health: bot.health,
            food: bot.food,

            x: bot.entity.position.x,
            y: bot.entity.position.y,
            z: bot.entity.position.z,

            zombieNearby: !!hostileMob,

            zombieDistance: hostileMob
                ? bot.entity.position.distanceTo(hostileMob.position)
                : 999,

            nearestMonsterName: hostileMob
                ? hostileMob.name
                : null,

            playerUnderAttack: getPlayerUnderAttack(),
            botUnderAttack: !!hostileMob && hostileMob.position.distanceTo(bot.entity.position) <= 8,
            playerDistance: playerDistanceValue,
            followAllowed: getFollowAllowed ? getFollowAllowed() : true,
            combatAllowed: getCombatAllowed ? getCombatAllowed() : true,
            manualBusy: getManualBusy ? getManualBusy() : false,
            woodCount: woodCount,
            itemCollectAllowed: getItemCollectAllowed ? getItemCollectAllowed() : false,

            hasHome: memory.home !== null,
            homeDistance: homeDistance,

            droppedItemNearby: !!droppedItem,

            droppedItemDistance: droppedItem
                ? bot.entity.position.distanceTo(droppedItem.position)
                : 999,

            itemNearby: droppedItem
                ? bot.entity.position.distanceTo(droppedItem.position) <= 8
                : false,

            itemDistance: droppedItem
                ? bot.entity.position.distanceTo(droppedItem.position)
                : 999
        };
    }

    return {
        getState
    };
}

module.exports = {
    createState
};
