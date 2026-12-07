const Vec3 = require('vec3');

function createActions({ bot, goals, safeChat, getMemory, getOwnerName, setCombatMode }) {

    let followInterval = null;
    let isEating = false;
    let lastEatTime = 0;

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function actionResult(success, message, detail = '') {
        return {
            success: success,
            message: message,
            detail: detail
        };
    }

    const PLANK_NAMES = [
        'oak_planks',
        'birch_planks',
        'spruce_planks',
        'jungle_planks',
        'acacia_planks',
        'dark_oak_planks',
        'mangrove_planks',
        'cherry_planks'
    ];

    const LOG_TO_PLANK = {
        oak_log: 'oak_planks',
        birch_log: 'birch_planks',
        spruce_log: 'spruce_planks',
        jungle_log: 'jungle_planks',
        acacia_log: 'acacia_planks',
        dark_oak_log: 'dark_oak_planks',
        mangrove_log: 'mangrove_planks',
        cherry_log: 'cherry_planks'
    };

    function countItems(names) {
        return bot.inventory.items()
            .filter(item => names.includes(item.name))
            .reduce((sum, item) => sum + item.count, 0);
    }

    function findItem(names) {
        return bot.inventory.items().find(item =>
            names.includes(item.name)
        );
    }

    async function craftItem(itemName, count = 1, craftingTable = null) {
        const itemData = bot.registry.itemsByName[itemName];

        if (!itemData) {
            return actionResult(false, `아이템 정보 없음: ${itemName}`);
        }

        const recipes = bot.recipesFor(
            itemData.id,
            null,
            1,
            craftingTable
        );

        if (!recipes || recipes.length === 0) {
            return actionResult(false, `제작법 없음: ${itemName}`);
        }

        let lastError = null;

        for (const recipe of recipes) {
            try {
                await bot.craft(recipe, count, craftingTable);

                console.log(`제작 성공: ${itemName}`);

                return actionResult(true, `${itemName} 제작 성공`);

            } catch (err) {
                lastError = err;
                console.log(`제작법 시도 실패: ${itemName}`, err.message);
            }
        }

        return actionResult(
            false,
            `${itemName} 제작 실패`,
            lastError ? lastError.message : '사용 가능한 제작법 없음'
        );
    }

    async function ensurePlanks(minCount) {
        if (countItems(PLANK_NAMES) >= minCount) {
            return actionResult(true, "판자 충분");
        }

        const log = findItem(Object.keys(LOG_TO_PLANK));

        if (!log) {
            return actionResult(false, "원목 없음");
        }

        const plankName = LOG_TO_PLANK[log.name];

        while (countItems(PLANK_NAMES) < minCount) {
            const result = await craftItem(plankName, 1, null);

            if (!result.success) {
                return result;
            }

            if (!findItem(Object.keys(LOG_TO_PLANK)) &&
                countItems(PLANK_NAMES) < minCount) {
                break;
            }
        }

        if (countItems(PLANK_NAMES) >= minCount) {
            return actionResult(true, "판자 준비 완료");
        }

        return actionResult(false, "판자 부족");
    }

    async function ensureSticks(minCount) {
        if (countItems(['stick']) >= minCount) {
            return actionResult(true, "막대기 충분");
        }

        const plankResult = await ensurePlanks(2);

        if (!plankResult.success) {
            return actionResult(false, "막대기 제작 재료 부족");
        }

        while (countItems(['stick']) < minCount) {
            const result = await craftItem('stick', 1, null);

            if (!result.success) {
                return result;
            }
        }

        return actionResult(true, "막대기 준비 완료");
    }

    function findNearbyCraftingTable() {
        return bot.findBlock({
            matching: block => block.name === 'crafting_table',
            maxDistance: 6
        });
    }

    async function ensureCraftingTableBlock() {
        let table = findNearbyCraftingTable();

        if (table) {
            return table;
        }

        let tableItem = bot.inventory.items().find(item =>
            item.name === 'crafting_table'
        );

        if (!tableItem) {
            const plankResult = await ensurePlanks(4);

            if (!plankResult.success) {
                console.log("작업대 제작용 판자 부족");
                return null;
            }

            const craftResult = await craftItem('crafting_table', 1, null);

            if (!craftResult.success) {
                console.log("작업대 제작 실패");
                return null;
            }

            tableItem = bot.inventory.items().find(item =>
                item.name === 'crafting_table'
            );
        }

        if (!tableItem) {
            console.log("인벤토리에 작업대 없음");
            return null;
        }

        try {
            await bot.equip(tableItem, 'hand');

            const basePos = bot.entity.position.floored();

            const placePositions = [
                basePos.offset(1, -1, 0),
                basePos.offset(-1, -1, 0),
                basePos.offset(0, -1, 1),
                basePos.offset(0, -1, -1),
                basePos.offset(2, -1, 0),
                basePos.offset(-2, -1, 0),
                basePos.offset(0, -1, 2),
                basePos.offset(0, -1, -2)
            ];

            for (const groundPos of placePositions) {
                const groundBlock = bot.blockAt(groundPos);
                const targetBlock = bot.blockAt(groundPos.offset(0, 1, 0));

                if (!groundBlock || !targetBlock) {
                    continue;
                }

                if (groundBlock.name === 'air') {
                    continue;
                }

                if (targetBlock.name !== 'air') {
                    continue;
                }

                try {
                    await bot.lookAt(
                        groundBlock.position.offset(0.5, 1, 0.5)
                    );

                    await bot.placeBlock(
                        groundBlock,
                        new Vec3(0, 1, 0)
                    );

                    await sleep(300);

                    table = findNearbyCraftingTable();

                    if (table) {
                        console.log("작업대 설치 완료");
                        return table;
                    }

                } catch (err) {
                    console.log("작업대 설치 위치 실패:", err.message);
                }
            }

            console.log("작업대를 설치할 수 있는 위치를 찾지 못함");
            return null;

        } catch (err) {
            console.log("작업대 설치 실패:", err.message);
            return null;
        }
    }

    async function ensureBasicPickaxe() {
        const pickaxes = [
            'netherite_pickaxe',
            'diamond_pickaxe',
            'iron_pickaxe',
            'stone_pickaxe',
            'golden_pickaxe',
            'wooden_pickaxe'
        ];

        if (findItem(pickaxes)) {
            return actionResult(true, "이미 곡괭이 있음");
        }

        // 나무 곡괭이 제작에는 총 판자 9개 정도가 필요함
        // 작업대 4개 + 막대기용 2개 + 곡괭이 머리 3개
        const totalPlanks = countItems(PLANK_NAMES);
        const totalLogs = countItems(Object.keys(LOG_TO_PLANK));

        if (totalPlanks + totalLogs * 4 < 9) {
            return actionResult(false, "곡괭이를 만들 나무가 부족함");
        }

        // 제작 전에 판자를 충분히 확보
        const plankResult = await ensurePlanks(9);

        if (!plankResult.success) {
            return actionResult(false, "판자 준비 실패");
        }

        // 작업대 준비
        const table = await ensureCraftingTableBlock();

        if (!table) {
            return actionResult(false, "작업대 준비 실패");
        }

        // 막대기 준비
        const stickResult = await ensureSticks(2);

        if (!stickResult.success) {
            return actionResult(false, "막대기 준비 실패");
        }

        // 곡괭이 제작 직전에 판자 3개 다시 확인
        const finalPlankResult = await ensurePlanks(3);

        if (!finalPlankResult.success) {
            return actionResult(false, "곡괭이용 판자 부족");
        }

        const result = await craftItem('wooden_pickaxe', 1, table);

        if (result.success) {
            return actionResult(true, "나무 곡괭이 제작 완료");
        }

        return actionResult(false, "나무 곡괭이 제작 실패", result.detail);
    }

    async function ensureStonePickaxe() {

        const goodPickaxes = [
            'netherite_pickaxe',
            'diamond_pickaxe',
            'iron_pickaxe',
            'stone_pickaxe'
        ];

        if (findItem(goodPickaxes)) {
            return actionResult(true, "이미 돌 이상 곡괭이 있음");
        }

        // 돌 곡괭이 제작을 위해 기본 곡괭이 준비
        const basicPickaxeResult = await ensureBasicPickaxe();

        if (!basicPickaxeResult.success) {
            return actionResult(false, "기본 곡괭이 준비 실패");
        }

        // 조약돌이 부족하면 돌을 캐서 확보
        const cobbleCount = countItems(['cobblestone']);

        if (cobbleCount < 3) {
            const needCount = 3 - cobbleCount;

            const mineResult = await mineStone(needCount);

            if (!mineResult.success) {
                return actionResult(false, "돌 곡괭이용 조약돌 확보 실패");
            }
        }

        // 막대기 준비
        const stickResult = await ensureSticks(2);

        if (!stickResult.success) {
            return actionResult(false, "막대기 준비 실패");
        }

        // 작업대 준비
        const table = await ensureCraftingTableBlock();

        if (!table) {
            return actionResult(false, "작업대 준비 실패");
        }

        // 돌 곡괭이 제작
        const result = await craftItem('stone_pickaxe', 1, table);

        if (result.success) {
            return actionResult(true, "돌 곡괭이 제작 완료");
        }

        return actionResult(false, "돌 곡괭이 제작 실패");
    }

    async function ensureBasicAxe() {
        const axes = [
            'netherite_axe',
            'diamond_axe',
            'iron_axe',
            'stone_axe',
            'golden_axe',
            'wooden_axe'
        ];

        if (findItem(axes)) {
            return actionResult(true, "이미 도끼 있음");
        }

        const table = await ensureCraftingTableBlock();

        if (!table) {
            return actionResult(false, "작업대 준비 실패");
        }

        const stickResult = await ensureSticks(2);

        if (!stickResult.success) {
            return actionResult(false, "막대기 부족");
        }

        if (countItems(['cobblestone']) >= 3) {
            const result = await craftItem('stone_axe', 1, table);

            if (result.success) {
                return actionResult(true, "돌 도끼 제작 완료");
            }
        }

        await ensurePlanks(3);

        if (countItems(PLANK_NAMES) >= 3) {
            const result = await craftItem('wooden_axe', 1, table);

            if (result.success) {
                return actionResult(true, "나무 도끼 제작 완료");
            }
        }

        return actionResult(false, "도끼 제작 재료 부족");
    }

    async function equipBestTool(toolType) {

        const toolPriority = {
            axe: [
                'netherite_axe',
                'diamond_axe',
                'iron_axe',
                'stone_axe',
                'golden_axe',
                'wooden_axe'
            ],
            pickaxe: [
                'netherite_pickaxe',
                'diamond_pickaxe',
                'iron_pickaxe',
                'stone_pickaxe',
                'golden_pickaxe',
                'wooden_pickaxe'
            ],
            shovel: [
                'netherite_shovel',
                'diamond_shovel',
                'iron_shovel',
                'stone_shovel',
                'golden_shovel',
                'wooden_shovel'
            ]
        };

        const priority = toolPriority[toolType];

        if (!priority) {
            return actionResult(false, "알 수 없는 도구 종류");
        }

        const tools = bot.inventory.items().filter(item =>
            priority.includes(item.name)
        );

        if (tools.length === 0) {
            console.log(`${toolType} 도구 없음 - 그냥 진행`);
            return actionResult(false, "도구 없음");
        }

        let bestTool = null;

        for (const toolName of priority) {
            bestTool = tools.find(item => item.name === toolName);

            if (bestTool) break;
        }

        if (!bestTool) {
            bestTool = tools[0];
        }

        try {
            if (bot.heldItem && bot.heldItem.name === bestTool.name) {
                return actionResult(true, "이미 적절한 도구 장착 중", bestTool.name);
            }

            await bot.equip(bestTool, 'hand');

            console.log(`도구 자동 장착: ${bestTool.name}`);

            return actionResult(true, "도구 자동 장착 성공", bestTool.name);

        } catch (err) {
            console.log("도구 자동 장착 실패:", err.message);

            return actionResult(false, "도구 자동 장착 실패", err.message);
        }
    }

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

    const MOB_KOREAN_NAMES = {
        zombie: '좀비',
        skeleton: '스켈레톤',
        spider: '거미',
        creeper: '크리퍼',
        husk: '허스크',
        drowned: '드라운드',
        witch: '마녀',
        slime: '슬라임',
        cave_spider: '동굴 거미',
        phantom: '팬텀',
        stray: '스트레이',
        wither_skeleton: '위더 스켈레톤',
        pillager: '약탈자',
        vindicator: '변명자',
        evoker: '소환사',
        ravager: '파괴수',
        guardian: '가디언',
        elder_guardian: '엘더 가디언',
        blaze: '블레이즈',
        silverfish: '좀벌레',
        endermite: '엔더마이트',
        magma_cube: '마그마 큐브',
        hoglin: '호글린',
        zoglin: '조글린'
    };

    function isHostileMob(entity) {
        return entity &&
            entity.isValid !== false &&
            entity.position &&
            HOSTILE_MOBS.has(entity.name);
    }

    function getMobName(entity) {
        return MOB_KOREAN_NAMES[entity.name] || entity.name;
    }

    function clearMovementControls() {
        [
            'forward',
            'back',
            'left',
            'right',
            'jump',
            'sprint',
            'sneak'
        ].forEach(control => {
            bot.setControlState(control, false);
        });
    }

    function findNearestHostile(referencePosition = bot.entity.position, radius = 24, maxYDiff = 6) {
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

    function getWoodCount() {
        return bot.inventory.items()
            .filter(item => item.name.includes('log'))
            .reduce((sum, item) => sum + item.count, 0);
    }

    async function ensureWoodLogs(minCount) {
        let currentWood = getWoodCount();

        if (currentWood >= minCount) {
            return actionResult(true, "원목 충분");
        }

        safeChat(`곡괭이를 만들려면 나무가 더 필요해. 나무를 더 캐올게!`);

        let tryCount = 0;

        while (currentWood < minCount && tryCount < 5) {
            const result = await mineWood();

            if (!result.success) {
                return actionResult(false, "나무 확보 실패", result.detail);
            }

            await sleep(500);

            currentWood = getWoodCount();
            tryCount += 1;
        }

        if (currentWood >= minCount) {
            return actionResult(true, "원목 확보 완료");
        }

        return actionResult(false, "원목이 아직 부족함");
    }
    
    async function mineWood(targetCount = 5) {

        function getWoodCount() {
            return bot.inventory.items()
                .filter(item => item.name.includes("log"))
                .reduce((sum, item) => sum + item.count, 0);
        }

        const beforeWoodCount = getWoodCount();

        try {
            stopFollow();
            bot.pvp.stop();

            const hasAxe = bot.inventory.items().some(item =>
                item.name.endsWith('_axe')
            );

            if (hasAxe && typeof equipBestTool === 'function') {
                await equipBestTool('axe');
            }

            safeChat(`나무가 부족해서 원목 ${targetCount}개를 캐러 갈게!`);

            let minedCount = 0;

            while (minedCount < targetCount) {

                const wood = bot.findBlock({
                    matching: block =>
                        block &&
                        block.name &&
                        block.name.includes("log"),
                    maxDistance: 32
                });

                if (!wood) {
                    break;
                }

                try {
                    await bot.collectBlock.collect(wood);
                    minedCount += 1;
                    await sleep(100);

                } catch (err) {
                    console.log("나무 블록 하나 채집 중 오류:", err.message);

                    const currentWoodCount = getWoodCount();

                    if (currentWoodCount > beforeWoodCount + minedCount) {
                        minedCount += 1;
                        continue;
                    }

                    break;
                }
            }

            const afterWoodCount = getWoodCount();
            const gainedWood = afterWoodCount - beforeWoodCount;

            if (gainedWood > 0) {
                safeChat(`나무 ${gainedWood}개를 캤어!`);
                return actionResult(true, "나무 채집 성공", `획득 원목: ${gainedWood}`);
            }

            safeChat("근처에 나무가 없어!");
            return actionResult(false, "근처에 나무 없음");

        } catch (err) {
            console.log("나무 채집 중 오류:", err.message);

            const afterWoodCount = getWoodCount();
            const gainedWood = afterWoodCount - beforeWoodCount;

            if (gainedWood > 0) {
                safeChat(`나무 ${gainedWood}개를 캤어!`);
                return actionResult(true, "나무 채집 성공", "오류가 있었지만 원목 획득 확인");
            }

            safeChat("나무를 캐는 데 실패했어!");
            return actionResult(false, "나무 채집 실패", err.message);
        }
    }

    async function exposeStoneNearby(maxDigCount = 8) {

        const diggableSurfaceBlocks = [
            'dirt',
            'grass_block',
            'coarse_dirt',
            'rooted_dirt',
            'sand',
            'gravel'
        ];

        let digCount = 0;

        while (digCount < maxDigCount) {

            const positions = bot.findBlocks({
                matching: block =>
                    block &&
                    diggableSurfaceBlocks.includes(block.name),
                maxDistance: 12,
                count: 30
            });

            if (!positions || positions.length === 0) {
                return actionResult(false, "팔 수 있는 흙/자갈 없음");
            }

            const botY = bot.entity.position.y;

            const candidates = positions
                .map(pos => bot.blockAt(pos))
                .filter(block => {
                    if (!block || !block.position) {
                        return false;
                    }

                    const yDiff = Math.abs(block.position.y - botY);

                    // 너무 위/아래 블록은 제외
                    if (yDiff > 2) {
                        return false;
                    }

                    // 봇 바로 밑 블록은 파지 않음
                    const botPos = bot.entity.position.floored();

                    if (
                        block.position.x === botPos.x &&
                        block.position.z === botPos.z &&
                        block.position.y <= botPos.y
                    ) {
                        return false;
                    }

                    return true;
                })
                .sort((a, b) => {
                    const da = bot.entity.position.distanceTo(a.position);
                    const db = bot.entity.position.distanceTo(b.position);

                    return da - db;
                });

            if (candidates.length === 0) {
                return actionResult(false, "안전하게 팔 수 있는 블록 없음");
            }

            const targetBlock = candidates[0];

            try {
                console.log(
                    `돌 찾기용 땅 파기: ${targetBlock.name} / 위치: ${targetBlock.position.x}, ${targetBlock.position.y}, ${targetBlock.position.z}`
                );

                await bot.collectBlock.collect(targetBlock);

                digCount += 1;

                await sleep(100);

                // 땅을 판 뒤 돌이 드러났는지 확인
                const exposedStone = bot.findBlock({
                    matching: block =>
                        block &&
                        (
                            block.name === 'stone' ||
                            block.name === 'cobblestone'
                        ),
                    maxDistance: 12
                });

                if (exposedStone) {
                    return actionResult(true, "돌 노출 성공");
                }

            } catch (err) {
                console.log("돌 찾기용 땅 파기 실패:", err.message);
                return actionResult(false, "돌 찾기용 땅 파기 실패", err.message);
            }
        }

        return actionResult(false, "돌을 찾을 만큼 땅을 팠지만 돌 없음");
    }

    async function mineStone(targetCount = 11) {

        try {
            stopFollow();
            bot.pvp.stop();

            if (typeof ensureBasicPickaxe === 'function') {
                const pickaxeResult = await ensureBasicPickaxe();

                if (!pickaxeResult.success) {
                    safeChat('곡괭이를 만들 수 없어서 돌을 못 캐!');
                    return actionResult(false, "곡괭이 준비 실패");
                }
            }

            if (typeof equipBestTool === 'function') {
                await equipBestTool('pickaxe');
            }

            safeChat('돌을 캐러 갈게!');

            let minedCount = 0;

            while (minedCount < targetCount) {

                const positions = bot.findBlocks({
                    matching: block =>
                        block &&
                        (
                            block.name === 'stone' ||
                            block.name === 'cobblestone'
                        ),
                    maxDistance: 32,
                    count: 50
                });

                if (!positions || positions.length === 0) {

                    console.log("근처에 노출된 돌 없음 - 주변 땅을 파서 돌 찾기 시도");

                    const exposeResult = await exposeStoneNearby(8);

                    if (!exposeResult.success) {
                        break;
                    }

                    await sleep(500);

                    continue;
                }

                const botY = bot.entity.position.y;

                const candidates = positions
                    .map(pos => bot.blockAt(pos))
                    .filter(block => {
                        if (!block || !block.position) {
                            return false;
                        }

                        const yDiff = Math.abs(
                            block.position.y - botY
                        );

                        return yDiff <= 4;
                    })
                    .sort((a, b) => {
                        const da = bot.entity.position.distanceTo(a.position);
                        const db = bot.entity.position.distanceTo(b.position);

                        return da - db;
                    });

                if (candidates.length === 0) {

                    console.log("노출된 돌 없음 - 주변 땅을 파서 돌 찾기 시도");

                    const exposeResult = await exposeStoneNearby(8);

                    if (!exposeResult.success) {
                        break;
                    }

                    await sleep(500);

                    continue;
                }

                const targetStone = candidates[0];

                console.log(
                    `돌 발견: ${targetStone.name} / 위치: ${targetStone.position.x}, ${targetStone.position.y}, ${targetStone.position.z}`
                );

                await bot.collectBlock.collect(targetStone);

                minedCount += 1;

                await sleep(100);
            }

            if (minedCount === 0) {
                safeChat('근처에서 캘 수 있는 돌을 못 찾았어!');
                return actionResult(false, "근처 돌 없음");
            }

            safeChat(`돌 ${minedCount}개를 캤어!`);

            return actionResult(true, "돌 채굴 성공", `채굴 개수: ${minedCount}`);

        } catch (err) {
            console.log(err);
            safeChat('돌을 캐는 데 실패했어!');

            return actionResult(false, "돌 채굴 실패", err.message);
        }
    }

    const IRON_ORES = [
        'iron_ore',
        'deepslate_iron_ore'
    ];

    function isIronOreBlock(block) {
        return block && IRON_ORES.includes(block.name);
    }

    function posKey(pos) {
        return `${pos.x},${pos.y},${pos.z}`;
    }

    function getNeighborPositions(pos) {
        const neighbors = [];

        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                for (let dz = -1; dz <= 1; dz++) {

                    if (dx === 0 && dy === 0 && dz === 0) {
                        continue;
                    }

                    neighbors.push(
                        pos.offset(dx, dy, dz)
                    );
                }
            }
        }

        return neighbors;
    }

    function findIronVein(startBlock, maxBlocks = 12) {
        const vein = [];
        const visited = new Set();
        const queue = [startBlock.position];

        while (queue.length > 0 && vein.length < maxBlocks) {
            const currentPos = queue.shift();
            const key = posKey(currentPos);

            if (visited.has(key)) {
                continue;
            }

            visited.add(key);

            const block = bot.blockAt(currentPos);

            if (!isIronOreBlock(block)) {
                continue;
            }

            vein.push(block);

            const neighbors = getNeighborPositions(currentPos);

            for (const neighborPos of neighbors) {
                const neighborKey = posKey(neighborPos);

                if (!visited.has(neighborKey)) {
                    queue.push(neighborPos);
                }
            }
        }

        return vein;
    }

    async function mineIronVein(maxBlocks = 12) {

        try {
            stopFollow();
            bot.pvp.stop();

            if (typeof ensureStonePickaxe === 'function') {
                const pickaxeResult = await ensureStonePickaxe();

                if (!pickaxeResult.success) {
                    safeChat('돌 곡괭이를 준비할 수 없어서 철을 못 캐!');
                    return actionResult(false, "돌 곡괭이 준비 실패");
                }
            }

            if (typeof equipBestTool === 'function') {
                await equipBestTool('pickaxe');
            }

            safeChat('철 광맥을 찾는 중!');

            const firstIron = bot.findBlock({
                matching: block => isIronOreBlock(block),
                maxDistance: 64
            });

            if (!firstIron) {
                safeChat('근처에서 철을 찾지 못했어!');
                return actionResult(false, "근처 철 없음");
            }

            const vein = findIronVein(firstIron, maxBlocks);

            if (vein.length === 0) {
                safeChat('철 광맥을 찾지 못했어!');
                return actionResult(false, "철 광맥 없음");
            }

            console.log(`철 광맥 발견: ${vein.length}개`);

            let minedCount = 0;

            for (const ironBlock of vein) {
                try {
                    const currentBlock = bot.blockAt(ironBlock.position);

                    if (!isIronOreBlock(currentBlock)) {
                        continue;
                    }

                    console.log(
                        `철 채굴: ${currentBlock.name} / 위치: ${currentBlock.position.x}, ${currentBlock.position.y}, ${currentBlock.position.z}`
                    );

                    await bot.collectBlock.collect(currentBlock);

                    minedCount += 1;

                    await sleep(100);

                } catch (err) {
                    console.log('철 블록 하나 채굴 실패:', err.message);
                }
            }

            if (minedCount === 0) {
                safeChat('철을 캐는 데 실패했어!');
                return actionResult(false, "철 채굴 실패");
            }

            safeChat(`철 ${minedCount}개를 캤어!`);

            return actionResult(true, "철 광맥 채굴 성공", `채굴 개수: ${minedCount}`);

        } catch (err) {
            console.log('철 광맥 채굴 오류:', err.message);
            safeChat('철을 캐는 데 실패했어!');

            return actionResult(false, "철 광맥 채굴 실패", err.message);
        }
    }

    function findNearbyDroppedItems(radius = 8) {
        return Object.values(bot.entities)
            .filter(entity => {
                if (!entity || entity.name !== "item" || !entity.position) {
                    return false;
                }

                const distance = bot.entity.position.distanceTo(entity.position);
                return Number.isFinite(distance) && distance <= radius;
            })
            .sort((a, b) =>
                bot.entity.position.distanceTo(a.position) -
                bot.entity.position.distanceTo(b.position)
            );
    }

    async function collectNearbyItem(radius = 8, maxItems = 8) {

        try {
            stopFollow();
            bot.pvp.stop();

            let collectedCount = 0;
            let lastError = null;

            safeChat("근처 아이템을 주울게!");

            for (let attempt = 0; attempt < maxItems; attempt++) {
                const items = findNearbyDroppedItems(radius);

                if (items.length === 0) {
                    break;
                }

                const item = items[0];
                const distance = bot.entity.position.distanceTo(item.position);

                if (distance > radius) {
                    break;
                }

                try {
                    await bot.pathfinder.goto(
                        new goals.GoalNear(
                            item.position.x,
                            item.position.y,
                            item.position.z,
                            1
                        )
                    );

                    await sleep(500);
                    collectedCount++;

                } catch (err) {
                    lastError = err;
                    console.log("아이템 줍기 이동 실패:", err.message);
                    await sleep(200);
                }
            }

            if (collectedCount > 0) {
                safeChat(`아이템을 ${collectedCount}번 주웠어!`);
                return actionResult(true, "아이템 줍기 성공", `수집 시도: ${collectedCount}`);
            }

            if (lastError) {
                safeChat("아이템을 줍는 데 실패했어!");
                return actionResult(false, "아이템 줍기 실패", lastError.message);
            }

            console.log("주울 아이템 없음");
            return actionResult(false, "주울 아이템 없음");

        } catch (err) {
            console.log(err);
            safeChat("아이템을 줍는 데 실패했어!");

            return actionResult(false, "아이템 줍기 실패", err.message);
        }
    }

    async function goHome() {

        const memory = getMemory();

        if (!memory.home) {
            safeChat("집 위치를 몰라!");
            return actionResult(false, "집 위치 없음");
        }

        try {
            stopFollow();
            bot.pvp.stop();

            setCombatMode(false);

            safeChat("집으로 이동할게!");

            await bot.pathfinder.goto(
                new goals.GoalNear(
                    memory.home.x,
                    memory.home.y,
                    memory.home.z,
                    2
                )
            );

            safeChat("집에 도착했어!");

            return actionResult(true, "집 이동 성공");

        } catch (err) {
            console.log(err);
            safeChat("집으로 가는 데 실패했어!");

            return actionResult(false, "집 이동 실패", err.message);
        }
    }

    async function equipBestSword() {

        const swords = bot.inventory.items()
            .filter(item => item.name.includes('sword'));

        if (swords.length === 0) {
            console.log("장착할 검 없음 - 맨손 전투");
            return actionResult(false, "검 없음");
        }

        const priority = [
            'netherite_sword',
            'diamond_sword',
            'iron_sword',
            'stone_sword',
            'golden_sword',
            'wooden_sword'
        ];

        let bestSword = null;

        for (const swordName of priority) {
            bestSword = swords.find(item => item.name === swordName);

            if (bestSword) break;
        }

        if (!bestSword) {
            bestSword = swords[0];
        }

        try {
            if (bot.heldItem && bot.heldItem.name === bestSword.name) {
                return actionResult(true, "이미 검 장착 중", bestSword.name);
            }

            await bot.equip(bestSword, 'hand');

            console.log(`전투용 검 자동 장착: ${bestSword.name}`);

            return actionResult(true, "검 자동 장착 성공", bestSword.name);

        } catch (err) {
            console.log("검 자동 장착 실패:", err.message);

            return actionResult(false, "검 자동 장착 실패", err.message);
        }
    }

    async function attackNearestZombie() {

        clearMovementControls();

        const monster = findNearestHostile(bot.entity.position, 24, 6);

        if (!monster) {
            console.log("근처 몬스터 없음");
            return actionResult(false, "근처 몬스터 없음");
        }

        const distance =
            bot.entity.position.distanceTo(
                monster.position
            );

        const monsterName = getMobName(monster);

        console.log(`${monsterName} 발견:`, distance);

        if (typeof equipBestSword === 'function') {
            await equipBestSword();
        }

        bot.pvp.attack(monster);

        return actionResult(
            true,
            `${monsterName} 공격 시작`,
            `거리: ${distance}`
        );
    }

    async function protectOwner() {

        const ownerName = getOwnerName();

        if (!ownerName) {
            console.log("보호할 주인 이름 없음");
            return actionResult(false, "주인 이름 없음");
        }

        const player = bot.players[ownerName];

        if (!player || !player.entity) {
            console.log("보호할 플레이어를 못 찾음");
            return actionResult(false, "보호할 플레이어 없음");
        }

        const playerPos = player.entity.position;

        const zombie = findNearestHostile(playerPos, 24, 6);

        if (!zombie) {
            console.log("플레이어 주변 좀비 없음");

            // 좀비를 못 찾더라도 일단 플레이어 쪽으로 감
            try {
                await bot.pathfinder.goto(
                    new goals.GoalNear(
                        playerPos.x,
                        playerPos.y,
                        playerPos.z,
                        2
                    )
                );

                return actionResult(false, "플레이어 주변으로 이동했지만 좀비 없음");

            } catch (err) {
                return actionResult(false, "플레이어 보호 이동 실패", err.message);
            }
        }

        const botDistance =
            bot.entity.position.distanceTo(zombie.position);

        try {
            stopFollow();
            bot.pvp.stop();
            clearMovementControls();

            // 좀비가 멀면 먼저 좀비 근처로 이동
            if (botDistance > 4) {
                await bot.pathfinder.goto(
                    new goals.GoalNear(
                        zombie.position.x,
                        zombie.position.y,
                        zombie.position.z,
                        3
                    )
                );
            }

            const monsterName = getMobName(zombie);

            console.log(`보호 대상 ${monsterName} 발견:`, botDistance);

            await equipBestSword();

            bot.pvp.attack(zombie);

            return actionResult(true, `${monsterName}으로부터 플레이어 보호 시작`, `거리: ${botDistance}`);

        } catch (err) {
            console.log(err);
            return actionResult(false, "플레이어 보호 실패", err.message);
        }
    }

    async function eatFood() {

        if (isEating) {
            return actionResult(false, "이미 먹는 중");
        }

        const now = Date.now();

        if (now - lastEatTime < 5000) {
            return actionResult(false, "먹기 쿨타임 중");
        }

        lastEatTime = now;

        const foodNames = [
            'cooked_beef',
            'cooked_porkchop',
            'cooked_chicken',
            'cooked_mutton',
            'cooked_cod',
            'cooked_salmon',
            'bread',
            'apple',
            'carrot',
            'potato',
            'baked_potato'
        ];

        const food = bot.inventory.items().find(item =>
            foodNames.includes(item.name)
        );

        if (!food) {
            safeChat('먹을 음식이 없어!');
            return actionResult(false, "먹을 음식 없음");
        }

        try {
            isEating = true;

            stopFollow();
            bot.pvp.stop();

            safeChat('잠깐 음식 좀 먹을게!');

            await bot.equip(food, 'hand');
            await bot.consume();

            safeChat('다 먹었어!');

            return actionResult(true, "음식 먹기 성공", food.name);

        } catch (err) {
            console.log(err);
            safeChat('음식을 먹는 데 실패했어!');

            return actionResult(false, "음식 먹기 실패", err.message);

        } finally {
            isEating = false;
        }
    }

    function startFollow() {

        const ownerName = getOwnerName();

        if (!ownerName) {
            console.log("ownerName 없음");
            return actionResult(false, "주인 이름 없음");
        }

        const player = bot.players[ownerName];

        if (!player || !player.entity) {
            console.log("따라갈 플레이어를 못 찾음");
            return actionResult(false, "따라갈 플레이어 없음");
        }

        setCombatMode(false);
        bot.pvp.stop();
        clearMovementControls();

        if (followInterval) {
            clearInterval(followInterval);
            followInterval = null;
        }

        bot.pathfinder.setGoal(
            new goals.GoalFollow(player.entity, 2),
            true
        );

        followInterval = setInterval(() => {

            const currentOwnerName = getOwnerName();
            const targetPlayer = bot.players[currentOwnerName];

            if (!targetPlayer || !targetPlayer.entity) {
                return;
            }

            if (bot.controlState && bot.controlState.sneak) {
                bot.setControlState('sneak', false);
            }

            bot.pathfinder.setGoal(
                new goals.GoalFollow(targetPlayer.entity, 2),
                true
            );

        }, 1000);

        return actionResult(true, "따라가기 시작");
    }

    function stopFollow() {

        if (followInterval) {
            clearInterval(followInterval);
            followInterval = null;
            bot.pathfinder.setGoal(null);
        }

        clearMovementControls();
    }

    return {
        mineWood,
        collectNearbyItem,
        goHome,
        attackNearestZombie,
        protectOwner,
        equipBestSword,
        eatFood,
        equipBestTool,
        startFollow,
        stopFollow,
        clearMovementControls,
        findNearestHostile,
        actionResult,
        ensureBasicPickaxe,
        ensureBasicAxe,
        ensureStonePickaxe,
        craftItem,
        ensurePlanks,
        ensureSticks,
        mineStone,
        exposeStoneNearby,
        mineIronVein,
        ensureWoodLogs,
        sleep
        
    };
}

module.exports = {
    createActions
};
