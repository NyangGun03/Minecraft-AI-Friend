function createChatCommands({
    bot,
    goals,
    safeChat,
    forceChat,
    askAI,
    getMemory,
    saveMemory,
    getOwnerName,
    setOwnerName,
    getCombatMode,
    setCombatMode,
    getFollowAllowed,
    setFollowAllowed,
    getCombatAllowed,
    setCombatAllowed,
    getManualBusy,
    setManualBusy,
    setPlayerUnderAttack,
    getItemCollectAllowed,
    setItemCollectAllowed,
    actions
}) {

    async function runManualAction(actionName, task) {

        if (getManualBusy && getManualBusy()) {
            safeChat('지금 다른 행동 중이야! 잠깐만!');
            return null;
        }

        setManualBusy(true);
        console.log(`수동 행동 시작: ${actionName}`);

        try {
            // 중요: 기존 자동 따라오기 interval 제거
            actions.stopFollow();

            // 현재 pathfinder 목표도 초기화
            bot.pathfinder.setGoal(null);

            // setGoal(null)이 반영될 시간 살짝 주기
            await actions.sleep(100);

            return await task();

        } catch (err) {

            if (
                err.name === 'GoalChanged' ||
                err.message.includes('goal was changed')
            ) {
                console.log(`수동 행동 목표 변경됨: ${actionName}`);
                return {
                    success: false,
                    message: '수동 행동 중 목표가 변경됨',
                    detail: err.message
                };
            }

            console.log(`수동 행동 오류: ${actionName}`, err.message);

            return {
                success: false,
                message: '수동 행동 실패',
                detail: err.message
            };

        } finally {
            setManualBusy(false);
            console.log(`수동 행동 종료: ${actionName}`);
        }
    }

    function normalizePlayerName(rawName) {
        return rawName
            .trim()
            .replace(/[.!?。！？~]+$/g, '')
            .replace(/\s+/g, ' ')
            .replace(/(이라고|라고|입니다|이에요|예요|이야|야)$/u, '')
            .trim();
    }

    function isNameQuestion(message) {
        return (
            /내\s*이름/u.test(message) &&
            (
                message.includes('뭐') ||
                message.includes('누구') ||
                message.includes('알아')
            )
        );
    }

    function extractNameToRemember(message) {
        if (isNameQuestion(message)) {
            return null;
        }

        if (message.includes('기억') || message.includes('저장')) {
            return null;
        }

        const match = message.match(/^내\s*이름(?:은|이)?\s+(.+)$/u);

        if (!match) {
            return null;
        }

        return normalizePlayerName(match[1]);
    }

    function isMinecraftCommand(message) {
        if (!message) return false;

        const text = message.trim().toLowerCase();

        const normalized = text.startsWith("/")
            ? text.slice(1).trim()
            : text;

        const commandNames = [
            "advancement",
            "attribute",
            "ban",
            "ban-ip",
            "banlist",
            "bossbar",
            "clear",
            "clone",
            "damage",
            "data",
            "datapack",
            "debug",
            "defaultgamemode",
            "deop",
            "difficulty",
            "effect",
            "enchant",
            "execute",
            "experience",
            "fill",
            "fillbiome",
            "forceload",
            "function",
            "gamemode",
            "gamerule",
            "give",
            "help",
            "item",
            "jfr",
            "kick",
            "kill",
            "list",
            "locate",
            "loot",
            "me",
            "msg",
            "op",
            "pardon",
            "particle",
            "perf",
            "place",
            "playsound",
            "publish",
            "recipe",
            "reload",
            "ride",
            "save-all",
            "save-off",
            "save-on",
            "say",
            "schedule",
            "scoreboard",
            "seed",
            "setblock",
            "setidletimeout",
            "setworldspawn",
            "spawnpoint",
            "spectate",
            "spreadplayers",
            "stop",
            "stopsound",
            "summon",
            "tag",
            "team",
            "teammsg",
            "teleport",
            "tell",
            "tellraw",
            "time",
            "title",
            "tm",
            "tp",
            "trigger",
            "w",
            "weather",
            "whitelist",
            "worldborder",
            "xp"
        ];

        const firstWord = normalized.split(/\s+/)[0];

        return commandNames.includes(firstWord);
    }

    function isMinecraftSystemMessage(message) {
        if (!message) return false;

        const text = message
            .trim()
            .replace(/\]+$/, '');

        const patterns = [
            // 게임모드
            /^Set own game mode to/i,
            /^Set .* game mode to/i,

            // 시간 / 날씨
            /^Changed the time to/i,
            /^Set the time to/i,
            /^Set the weather to/i,
            /^Weather set to/i,

            // 이동 / 소환 / 처치
            /^Teleported /i,
            /^Summoned new /i,
            /^Killed /i,

            // 아이템
            /^Gave .* to /i,
            /^Removed \d+ item\(s\) from player /i,
            /^Removed \d+ item from player /i,
            /^Cleared the inventory of /i,
            /^No items were found on player /i,

            // 효과
            /^Applied effect /i,
            /^Removed effect /i,

            // 월드 조작
            /^Set block/i,
            /^Filled /i,
            /^Located /i,
            /^Difficulty set to/i,
            /^Game rule .* is now/i,

            // 기타 시스템 메시지
            /^There are .* players online/i,
            /^Saved the game/i,
            /^Reloading/i,
            /^Unknown or incomplete command/i,
            /^You do not have permission/i
        ];

        return patterns.some(pattern => pattern.test(text));
    }
    
    async function handleChat(username, message) {

        if (username === bot.username) return;

        message = message.trim();

        console.log(`채팅 수신: ${username} / ${message}`);

        if (isMinecraftCommand(message)) {
            console.log(`마인크래프트 명령어 무시: ${message}`);
            return;
        }

        if (isMinecraftSystemMessage(message)) {
            console.log(`마인크래프트 시스템 메시지 무시: ${message}`);
            return;
        }

        setOwnerName(username);

        const memory = getMemory();

        // ===== 따라오기 =====
        if (message.includes('따라')) {

            setFollowAllowed(true);

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('너를 찾을 수 없어!');
                return;
            }

            safeChat('따라갈게!');

            const result = actions.startFollow();

            if (!result.success) {
                safeChat('따라가는 데 실패했어!');
            }
        }

        // ===== 멈춰 =====
        else if (
            message.includes('멈춰') &&
            !message.includes('공격 멈춰') &&
            !message.includes('그만 공격')
        ) {

            setFollowAllowed(false);
            setCombatAllowed(false);
            setManualBusy(false);

            if (setPlayerUnderAttack) {
                setPlayerUnderAttack(false);
            }

            actions.stopFollow();
            bot.pvp.stop();
            setCombatMode(false);

            bot.pathfinder.setGoal(null);

            safeChat('알겠어! 전부 멈출게.');
        }

        // ===== 점프 =====
        else if (message.includes('점프')) {

            bot.setControlState('jump', true);

            setTimeout(() => {
                bot.setControlState('jump', false);
            }, 500);
        }

        // ===== 나 봐 =====
        else if (message.includes('나 봐')) {

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('어디 있는지 모르겠어!');
                return;
            }

            bot.lookAt(player.entity.position.offset(0, 1.6, 0));

            safeChat('보고 있어!');
        }

        // ===== 내 앞으로 와 =====
        else if (message.includes('내 앞으로 와')) {

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('어디 있는지 모르겠어!');
                return;
            }

            await runManualAction('come_front', async () => {

                const pos = player.entity.position;
                const yaw = player.entity.yaw;

                const x = pos.x - Math.sin(yaw) * 3;
                const z = pos.z + Math.cos(yaw) * 3;

                safeChat('갈게!');

                await bot.pathfinder.goto(
                    new goals.GoalNear(
                        Math.floor(x),
                        Math.floor(pos.y),
                        Math.floor(z),
                        1
                    )
                );

                safeChat('도착했어!');
            });
        }

        // ===== 누구 있어 =====
        else if (
            message.includes('누구 있어') ||
            message.includes('접속자') ||
            message.includes('사람 있어')
        ) {

            const players = Object.keys(bot.players)
                .filter(name => name !== bot.username);

            if (players.length === 0) {
                safeChat('아무도 없어!');
            } else {
                safeChat(`지금 ${players.join(', ')} 이(가) 있어!`);
            }
        }

        // ===== 상태 알려줘 =====
        else if (
            message.includes('상태') ||
            message.includes('체력 알려') ||
            message.includes('현재 상태')
        ) {
            const memory = getMemory();

            const health = Math.floor(bot.health);
            const food = Math.floor(bot.food);

            const position = bot.entity && bot.entity.position
                ? bot.entity.position
                : null;

            const x = position ? Math.floor(position.x) : 0;
            const y = position ? Math.floor(position.y) : 0;
            const z = position ? Math.floor(position.z) : 0;

            const woodCount = bot.inventory.items()
                .filter(item => item.name.includes('log'))
                .reduce((sum, item) => sum + item.count, 0);

            const ironCount = bot.inventory.items()
                .filter(item =>
                    item.name === 'iron_ingot' ||
                    item.name === 'raw_iron'
                )
                .reduce((sum, item) => sum + item.count, 0);

            const foodCount = bot.inventory.items()
                .filter(item =>
                    [
                        'cooked_beef',
                        'cooked_porkchop',
                        'cooked_chicken',
                        'cooked_mutton',
                        'bread',
                        'apple',
                        'carrot',
                        'baked_potato'
                    ].includes(item.name)
                )
                .reduce((sum, item) => sum + item.count, 0);

            const heldItem = bot.heldItem
                ? bot.heldItem.name
                : '없음';

            let homeText = '집 위치 없음';

            if (memory.home && position) {
                const dx = position.x - memory.home.x;
                const dy = position.y - memory.home.y;
                const dz = position.z - memory.home.z;

                const homeDistance = Math.floor(
                    Math.sqrt(dx * dx + dy * dy + dz * dz)
                );

                homeText = `집까지 ${homeDistance}칸`;
            }

            safeChat(
                `체력 ${health}, 배고픔 ${food}, 위치 X:${x} Y:${y} Z:${z}, 손:${heldItem}, ${homeText}`
            );
        }

        // ===== 아이템 줍기 설정 =====
        else if (
            message.includes('아이템 줍기 켜') ||
            message.includes('아이템 자동 줍기 켜') ||
            message.includes('아이템 자동 수집 켜')
        ) {
            setItemCollectAllowed(true);
            safeChat('아이템 자동 줍기를 켰어!');
        }

        else if (
            message.includes('아이템 줍기 꺼') ||
            message.includes('아이템 자동 줍기 꺼') ||
            message.includes('아이템 자동 수집 꺼')
        ) {
            setItemCollectAllowed(false);
            safeChat('아이템 자동 줍기를 껐어!');
        }

        // ===== 아이템 한 번 줍기 =====
        else if (
            message.includes('아이템 주워') ||
            message.includes('아이템 줍자') ||
            message.includes('근처 아이템 주워')
        ) {
            const result = await runManualAction('collect_item_chat', async () => {
                return await actions.collectNearbyItem();
            });

            if (result && !result.success) {
                safeChat('근처에 주울 아이템이 없어!');
            }
        }

        // ===== 나무 캐줘 =====
        else if (message.includes('나무 캐')) {

            const result = await runManualAction('mine_wood_chat', async () => {

                safeChat('근처 나무를 찾는 중!');

                return await actions.mineWood();
            });

            if (result && !result.success) {
                console.log(result.message);
            }
        }

        // ===== 돌 캐줘 =====
        else if (
            message.includes('돌 캐') ||
            message.includes('조약돌 캐') ||
            message.includes('돌 가져와')
        ) {

            const result = await runManualAction('mine_stone_chat', async () => {

                if (!actions.mineStone) {
                    return {
                        success: false,
                        message: '돌 채굴 기능 없음'
                    };
                }

                return await actions.mineStone(11);
            });

            if (result && !result.success) {
                console.log(result.message);
            }
        }

        // ===== 철 캐줘 =====
        else if (message.includes('철 캐')) {

            const result = await runManualAction('mine_iron_vein_chat', async () => {

                if (!actions.mineIronVein) {
                    return {
                        success: false,
                        message: '철 광맥 채굴 기능 없음'
                    };
                }

                return await actions.mineIronVein(12);
            });

            if (result && !result.success) {
                console.log(result.message);
            }
        }

        // ===== 철 몇 개 있어 =====
        else if (
            message.includes('철 몇 개') ||
            message.includes('철 있어')
        ) {

            const ironNames = {
                iron_ingot: '철 주괴',
                raw_iron: '원시 철',
                iron_ore: '철 광석',
                deepslate_iron_ore: '심층암 철 광석'
            };

            const ironItems = bot.inventory.items()
                .filter(item =>
                    Object.keys(ironNames).includes(item.name)
                );

            if (ironItems.length === 0) {
                safeChat('철은 없어!');
                return;
            }

            const totalIron = ironItems.reduce(
                (sum, item) => sum + item.count,
                0
            );

            const detail = ironItems
                .map(item => `${ironNames[item.name]} ${item.count}개`)
                .join(', ');

            safeChat(`철 관련 아이템은 총 ${totalIron}개 있어. ${detail}`);
        }

        // ===== 돌 곡괭이 만들어 =====
        else if (
            message.includes('돌 곡괭이 만들어') ||
            message.includes('돌곡괭이 만들어')
        ) {

            setFollowAllowed(false);
            actions.stopFollow();
            bot.pathfinder.setGoal(null);
            
            const result = await runManualAction('craft_stone_pickaxe_chat', async () => {

                safeChat('돌 곡괭이를 준비해볼게!');

                if (!actions.ensureStonePickaxe) {
                    return {
                        success: false,
                        message: '돌 곡괭이 제작 기능 없음'
                    };
                }

                return await actions.ensureStonePickaxe();
            });

            if (result && result.success) {
                forceChat(result.message);
            } else {
                forceChat('돌 곡괭이를 만들 수 없어!');
            }
        }

        // ===== 곡괭이 만들어 =====
        else if (
            message.includes('곡괭이 만들어') ||
            message.includes('곡괭이 제작')
        ) {

            setFollowAllowed(false);
            actions.stopFollow();
            bot.pathfinder.setGoal(null);

            const result = await runManualAction('craft_pickaxe_chat', async () => {

                safeChat('곡괭이를 만들어볼게!');

                if (!actions.ensureBasicPickaxe) {
                    return {
                        success: false,
                        message: '곡괭이 제작 기능 없음'
                    };
                }

                return await actions.ensureBasicPickaxe();
            });

            if (result && result.success) {
                forceChat(result.message);
            } else {
                forceChat('곡괭이를 만들 재료가 부족해!');
            }
        }

        // ===== 도끼 만들어 =====
        else if (
            message.includes('도끼 만들어') ||
            message.includes('도끼 제작')
        ) {
            const result = await runManualAction('craft_axe_chat', async () => {

                safeChat('도끼를 만들어볼게!');

                if (!actions.ensureBasicAxe) {
                    return {
                        success: false,
                        message: '도끼 제작 기능 없음'
                    };
                }

                return await actions.ensureBasicAxe();
            });

            if (result && result.success) {
                safeChat(result.message);
            } else {
                safeChat('도끼를 만들 재료가 부족해!');
            }
        }
        
        // ===== 곡괭이 있니 =====
        else if (
            message.includes('곡괭이 있니') ||
            message.includes('곡괭이 있어')
        ) {

            const pickaxeNames = {
                netherite_pickaxe: '네더라이트 곡괭이',
                diamond_pickaxe: '다이아몬드 곡괭이',
                iron_pickaxe: '철 곡괭이',
                stone_pickaxe: '돌 곡괭이',
                golden_pickaxe: '금 곡괭이',
                wooden_pickaxe: '나무 곡괭이'
            };

            const pickaxes = bot.inventory.items()
                .filter(item => item.name.includes('pickaxe'));

            if (pickaxes.length === 0) {
                safeChat('곡괭이가 없어!');
                return;
            }

            const result = pickaxes
                .map(item => {
                    const name = pickaxeNames[item.name] || item.name;
                    return `${name} ${item.count}개`;
                })
                .join(', ');

            safeChat(`곡괭이는 ${result} 있어!`);
        }

        // ===== 도끼 있니 =====
        else if (
            message.includes('도끼 있니') ||
            message.includes('도끼 있어')
        ) {

            const axeNames = {
                netherite_axe: '네더라이트 도끼',
                diamond_axe: '다이아몬드 도끼',
                iron_axe: '철 도끼',
                stone_axe: '돌 도끼',
                golden_axe: '금 도끼',
                wooden_axe: '나무 도끼'
            };

            const axes = bot.inventory.items()
                .filter(item => item.name.includes('axe') && !item.name.includes('pickaxe'));

            if (axes.length === 0) {
                safeChat('도끼가 없어!');
                return;
            }

            const result = axes
                .map(item => {
                    const name = axeNames[item.name] || item.name;
                    return `${name} ${item.count}개`;
                })
                .join(', ');

            safeChat(`도끼는 ${result} 있어!`);
        }

        // ===== 검 있니 =====
        else if (
            message.includes('검 있니') ||
            message.includes('검 있어')
        ) {

            const swordNames = {
                netherite_sword: '네더라이트 검',
                diamond_sword: '다이아몬드 검',
                iron_sword: '철 검',
                stone_sword: '돌 검',
                golden_sword: '금 검',
                wooden_sword: '나무 검'
            };

            const swords = bot.inventory.items()
                .filter(item => item.name.includes('sword'));

            if (swords.length === 0) {
                safeChat('검이 없어!');
                return;
            }

            const result = swords
                .map(item => {
                    const name = swordNames[item.name] || item.name;
                    return `${name} ${item.count}개`;
                })
                .join(', ');

            safeChat(`검은 ${result} 있어!`);
        }

        // ===== 나무 줘 =====
        else if (message.includes('나무 줘')) {

            const wood = bot.inventory.items().find(item =>
                item.name.includes('log')
            );

            if (!wood) {
                safeChat('나무가 없어!');
                return;
            }

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('어디 있는지 모르겠어!');
                return;
            }

            await runManualAction('give_wood_chat', async () => {

                safeChat('가져다줄게!');

                try {
                    await bot.pathfinder.goto(
                        new goals.GoalNear(
                            player.entity.position.x,
                            player.entity.position.y,
                            player.entity.position.z,
                            2
                        )
                    );

                    await bot.lookAt(
                        player.entity.position.offset(0, 1.6, 0)
                    );

                    await bot.tossStack(wood);

                    safeChat('여기!');

                } catch (err) {
                    console.log(err);
                    safeChat('전달에 실패했어!');
                }
            });
        }

        // ===== 돌 줘 =====
        else if (
            message.includes('돌 줘') ||
            message.includes('조약돌 줘') ||
            message.includes('돌 전달')
        ) {

            const stonePriority = [
                'cobblestone',
                'cobbled_deepslate',
                'stone'
            ];

            const stone = bot.inventory.items().find(item =>
                stonePriority.includes(item.name)
            );

            if (!stone) {
                safeChat('줄 돌이 없어!');
                return;
            }

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('어디 있는지 모르겠어!');
                return;
            }

            await runManualAction('give_stone_chat', async () => {

                safeChat('돌 가져다줄게!');

                try {
                    await bot.pathfinder.goto(
                        new goals.GoalNear(
                            player.entity.position.x,
                            player.entity.position.y,
                            player.entity.position.z,
                            2
                        )
                    );

                    await bot.lookAt(
                        player.entity.position.offset(0, 1.6, 0)
                    );

                    await bot.tossStack(stone);

                    safeChat('여기 돌이야!');

                } catch (err) {
                    console.log(err);
                    safeChat('돌 전달에 실패했어!');
                }
            });
        }

        // ===== 철 줘 =====
        else if (
            message.includes('철 줘') ||
            message.includes('철 가져와') ||
            message.includes('철 전달')
        ) {

            const ironPriority = [
                'iron_ingot',
                'raw_iron',
                'iron_ore',
                'deepslate_iron_ore'
            ];

            const iron = bot.inventory.items().find(item =>
                ironPriority.includes(item.name)
            );

            if (!iron) {
                safeChat('줄 철이 없어!');
                return;
            }

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('어디 있는지 모르겠어!');
                return;
            }

            await runManualAction('give_iron_chat', async () => {

                safeChat('철 가져다줄게!');

                try {
                    await bot.pathfinder.goto(
                        new goals.GoalNear(
                            player.entity.position.x,
                            player.entity.position.y,
                            player.entity.position.z,
                            2
                        )
                    );

                    await bot.lookAt(
                        player.entity.position.offset(0, 1.6, 0)
                    );

                    await bot.tossStack(iron);

                    safeChat('여기 철이야!');

                } catch (err) {
                    console.log(err);
                    safeChat('철 전달에 실패했어!');
                }
            });
        }

        // ===== 검 들어 =====
        else if (
            message.includes('검 들어') ||
            message.includes('검 장착')
        ) {

            const swords = bot.inventory.items()
                .filter(item => item.name.includes('sword'));

            if (swords.length === 0) {
                safeChat('검이 없어!');
                return;
            }

            const priority = [
                'netherite_sword',
                'diamond_sword',
                'iron_sword',
                'stone_sword',
                'wooden_sword'
            ];

            let bestSword = null;

            for (const swordName of priority) {

                bestSword = swords.find(
                    item => item.name === swordName
                );

                if (bestSword) break;
            }

            try {

                await bot.equip(bestSword, 'hand');

                safeChat(`${bestSword.name} 장착 완료!`);

            } catch (err) {

                console.log(err);
                safeChat('검을 장착하지 못했어!');
            }
        }

        // ===== 몬스터 공격해 =====
        else if (
            message.includes('좀비 공격') ||
            message.includes('몬스터 공격')
        ) {

            setCombatAllowed(true);
            setCombatMode(true);

            safeChat('주변 몬스터를 정리할게!');

            try {
                await actions.attackNearestZombie();
            } catch (err) {
                console.log('몬스터 공격 명령 오류:', err.message);
                safeChat('공격하는 데 실패했어!');
            }
        }

        // ===== 전투 중지 =====
        else if (
            message.includes('공격 멈춰') ||
            message.includes('그만 공격')
        ) {

            setCombatAllowed(false);

            bot.pvp.stop();
            setCombatMode(false);
            safeChat('알겠어! 공격을 멈출게.');
        }

        // ===== 가진 거 보여줘 =====
        else if (
            message.includes('가진 거') ||
            message.includes('인벤토리') ||
            message.includes('뭐 가지고 있어')
        ) {

            const items = bot.inventory.items();

            if (items.length === 0) {
                safeChat('아무것도 없어!');
                return;
            }

            const itemNames = {
                oak_log: '참나무 원목',
                birch_log: '자작나무 원목',
                spruce_log: '가문비나무 원목',
                stick: '막대기',
                cobblestone: '조약돌',
                dirt: '흙',
                stone: '돌',
                coal: '석탄',
                iron_ore: '철 원석',
                iron_ingot: '철 주괴',
                wheat: '밀',
                cobblestone: '조약돌',
                torch: '횃불'
            };

            const itemList = items
                .slice(0, 5)
                .map(item => {
                    const name = itemNames[item.name] || item.name;
                    return `${name} ${item.count}개`;
                })
                .join(', ');

            safeChat(`지금 ${itemList} 가지고 있어!`);
        }

        // ===== 내 이름 확인 =====
        else if (
            isNameQuestion(message)
        ) {

            const name = normalizePlayerName(memory.playerName || '');

            if (name) {
                memory.playerName = name;
                saveMemory();
                safeChat(`네 이름은 ${name}이야!`);
            } else {
                safeChat('아직 이름을 몰라!');
            }
        }

        // ===== 이름 기억 =====
        else if (
            extractNameToRemember(message)
        ) {

            const name = extractNameToRemember(message);

            if (!name) {
                safeChat('기억할 이름을 다시 말해줘!');
                return;
            }

            memory.playerName = name;
            saveMemory();

            safeChat(`이제 ${name}으로 기억할게!`);
        }

        // ===== 내 이름 기억해? =====
        else if (
            message.includes('내 이름') &&
            message.includes('기억')
        ) {

            if (memory.playerName) {
                safeChat(`물론! 너는 ${memory.playerName}!`);
            } else {
                safeChat('아직 이름을 몰라!');
            }
        }

        // ===== 집 위치 기억 =====
        else if (
            message.includes('집 위치 기억') ||
            message.includes('여기를 집으로 기억') ||
            message.includes('여기 집')
        ) {

            const player = bot.players[username];

            if (!player || !player.entity) {
                safeChat('네 위치를 찾을 수 없어!');
                return;
            }

            memory.home = {
                x: Math.floor(player.entity.position.x),
                y: Math.floor(player.entity.position.y),
                z: Math.floor(player.entity.position.z)
            };

            saveMemory();

            safeChat(
                `집 위치 기억했어! X:${memory.home.x} Y:${memory.home.y} Z:${memory.home.z}`
            );
        }

        // ===== 집 위치 확인 =====
        else if (
            message.includes('집 어디') ||
            message.includes('집 위치 알려')
        ) {

            if (!memory.home) {
                safeChat('아직 집 위치를 기억하지 못했어!');
                return;
            }

            safeChat(
                `집 위치는 X:${memory.home.x} Y:${memory.home.y} Z:${memory.home.z} 이야!`
            );
        }

        // ===== 집으로 가기 =====
        else if (
            message.includes('집으로 가') ||
            message.includes('집 가자') ||
            message.includes('집에 가')
        ) {

            const result = await runManualAction('go_home_chat', async () => {
                return await actions.goHome();
            });

            if (result && !result.success) {
                console.log(result.message);
            }
        }

        // ===== AI 대화 =====
        else {

            if (isMinecraftCommand(message) || isMinecraftSystemMessage(message)) {
                console.log(`AI 대화 직전 시스템/명령어 차단: ${message}`);
                return;
            }

            const playerName = memory.playerName || username;

            console.log("일반 대화 요청:", message);

            try {
                const ai = await askAI(message, playerName);

                console.log("AI 응답:", ai);

                if (ai && ai.action === "ignore") {
                    console.log("AI ignore 응답 무시");
                    return;
                }

                let reply = "";

                if (typeof ai === "string") {
                    reply = ai;
                } else if (ai && ai.response) {
                    reply = ai.response;
                } else {
                    reply = "지금은 대답이 잘 안 떠올라.";
                }

                reply = reply
                    .replace(/\n/g, " ")
                    .replace(/[^\u0000-\u007F\uAC00-\uD7A3 .,!?~:;()_-]/g, "")
                    .slice(0, 100)
                    .trim();

                if (!reply) {
                    reply = "응, 듣고 있어.";
                }

                forceChat(reply);

            } catch (err) {
                console.log("일반 대화 처리 오류:", err.message);
                forceChat("지금은 대답이 조금 늦어.");
            }
        }
    }

    return {
        handleChat
    };
}

module.exports = {
    createChatCommands
};
