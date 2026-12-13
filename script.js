/* =====================================================
   BACKROOMS GAME
   PART 1. 기본 시스템
===================================================== */


/* -----------------------------------------------------
   1. 기본 설정
----------------------------------------------------- */

const MIN_SELECTIONS = 2;
const MAX_SELECTIONS = 5;

let players = [];
let currentStage = 1;

const RELATIONSHIP_TYPES = {
    "연인": 80,
    "짝사랑": 60,
    "친구": 40,
    "지인": 20
};

const RELATIONSHIP_COLORS = {
    "연인": "#D94F78",
    "짝사랑": "#F2A9C2",
    "친구": "#82A66A",
    "지인": "#9A9A91"
};

let initialRelationships = {};


/* -----------------------------------------------------
   2. 단계별 선택지 저장 공간
----------------------------------------------------- */

// 이후 단계별 선택지 코드를 작성할 때
// 이 객체에 각 단계의 선택지 데이터를 연결한다.

const stages = {};

const thirdStageChoices = {};
const fourthStageChoices = {};
const fifthStageChoices = {};
const sixthStageChoices = {};
const seventhStageChoices = {};
const eighthStageChoices = {};

// ================================
// 사운드 효과 관리
// ================================

const soundSettings = {
    "노크.mp3": { volume: 1 },
    "웃음.mp3": { volume: 0.5 },
    "폭발.mp3": { volume: 1 },
    "유리.mp3": { volume: 1 },
    "숨.mp3": { volume: 0.5 },
    "법봉.mp3": { volume: 1, duration: 4 },
    "학교종.mp3": { volume: 1 },
    "쿵.mp3": { volume: 1 },
    "버튼.mp3": { volume: 1 },
    "호루라기.mp3": { volume: 2 },
    "무너짐.mp3": { volume: 1 },
    "교회종.mp3": { volume: 1 },
    "바람.mp3": { volume: 1 },
    "기계.mp3": { volume: 0.5, fadeIn: 0.6, fadeOut: 1.2 },
    "풍덩.mp3": { volume: 1, duration: 5 },
    "삐.mp3": { volume: 2 },
    "쾅쾅쾅.mp3": { volume: 1 }
};

const soundPlayers = {};
const activeSounds = new Map();

let soundAudioContext = null;


function playSound(fileName) {
    const settings = soundSettings[fileName];
    if (!settings) return;

    // 같은 파일이 재생 중이면 중복 재생하지 않음
    if (activeSounds.has(fileName)) return;

    if (!soundPlayers[fileName]) {
        const audio = new Audio("./" + fileName);
        soundPlayers[fileName] = audio;
    }

    const audio = soundPlayers[fileName];

    audio.pause();
    audio.currentTime = 0;

    let gainNode = null;

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (AudioContextClass) {
        if (!soundAudioContext) {
            soundAudioContext = new AudioContextClass();
        }

        if (!audio._soundSource) {
            audio._soundSource =
                soundAudioContext.createMediaElementSource(audio);

            audio._soundGain =
                soundAudioContext.createGain();

            audio._soundSource.connect(audio._soundGain);
            audio._soundGain.connect(soundAudioContext.destination);
        }

        gainNode = audio._soundGain;

        const now = soundAudioContext.currentTime;

        gainNode.gain.cancelScheduledValues(now);

        if (settings.fadeIn) {
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(
                settings.volume,
                now + settings.fadeIn
            );
        } else {
            gainNode.gain.setValueAtTime(settings.volume, now);
        }

    } else {
        audio.volume = Math.min(settings.volume, 1);
    }

    let fadeOutStarted = false;

    const cleanup = () => {
        const timer = activeSounds.get(fileName);
        if (timer) clearTimeout(timer);

        audio.removeEventListener("timeupdate", handleFadeOut);
        activeSounds.delete(fileName);
    };

    // 재생이 끝나기 직전에 서서히 음량 감소
    const handleFadeOut = () => {
        if (
            fadeOutStarted ||
            !settings.fadeOut ||
            !Number.isFinite(audio.duration)
        ) return;

        const remainingTime = audio.duration - audio.currentTime;

        if (remainingTime <= settings.fadeOut) {
            fadeOutStarted = true;

            if (gainNode && soundAudioContext) {
                const now = soundAudioContext.currentTime;

                gainNode.gain.cancelScheduledValues(now);
                gainNode.gain.setValueAtTime(
                    settings.volume,
                    now
                );

                gainNode.gain.linearRampToValueAtTime(
                    0,
                    now + remainingTime
                );
            } else {
                audio.volume = 0;
            }
        }
    };

    audio.onended = cleanup;
    audio.addEventListener("timeupdate", handleFadeOut);

    const timer = setTimeout(() => {
        audio.pause();
        audio.currentTime = 0;
        cleanup();
    }, settings.duration
        ? settings.duration * 1000
        : 60000);

    activeSounds.set(fileName, timer);

    if (
        soundAudioContext &&
        soundAudioContext.state === "suspended"
    ) {
        soundAudioContext.resume();
    }

    audio.play().catch(error => {
        cleanup();
        console.warn("사운드 재생 실패:", fileName, error);
    });
}


// 모든 사운드 즉시 정지
function stopAllSounds() {
    Object.keys(soundPlayers).forEach(fileName => {
        const audio = soundPlayers[fileName];

        audio.pause();
        audio.currentTime = 0;
        audio.onended = null;
    });

    activeSounds.forEach(timer => clearTimeout(timer));
    activeSounds.clear();
}



/* -----------------------------------------------------
   3. 선택지 데이터 생성 함수
----------------------------------------------------- */

// 선택지의 문장, 효과, 키워드, 출력 문구를 저장한다.
// 이후 단계별 선택지 데이터에서 이 함수를 사용한다.

function choice(text, effects = {}, keyword = null, output = "") {
    return {
        text: text,
        effects: effects,
        keyword: keyword,
        output: output
    };
}


/* -----------------------------------------------------
   4. 탐사자 생성
----------------------------------------------------- */

function createPlayer(name, index) {

    return {
        id: index,
        name: name,

        // 기본 능력치
        san: 70,
        obs: 0,
        risk: 0,
        sup: 0,

        // 관계 정보
        relationships: {},
        initialRelationships: {},
        initialRelationshipTypes: {},

        // 획득한 키워드
        keywords: [],

        // 단계별 장소 기록
        locationHistory: {},

        // 단계별 배정 장소
        thirdStageLocation: null,
        fourthStageLocation: null,
        fifthStageLocation: null,
        sixthStageLocation: null,

        // 단계별 선택 기록
        selections: {
            1: [],
            2: [],
            3: [],
            4: [],
            5: [],
            6: [],
            7: [],
            8: []
        },

        // 단계별 결과 기록
        results: {
            1: [],
            2: [],
            3: [],
            4: [],
            5: [],
            6: [],
            7: [],
            8: []
        },

        // 엔딩 정보
        ending: null,
        escapeStatus: null
    };
}


/* -----------------------------------------------------
   5. 관계 초기화
----------------------------------------------------- */

function initializeRelationships() {

    initialRelationships = {};

    players.forEach(player => {

        player.relationships = {};
        player.initialRelationships = {};
        player.initialRelationshipTypes = {};

        initialRelationships[player.id] = {};

        players.forEach(other => {

            if (player.id === other.id) return;

            player.relationships[other.id] = {
              type: "지인",
              affection: 20
            };

            player.initialRelationships[other.id] = 20;

            player.initialRelationshipTypes[other.id] = "지인";

            initialRelationships[player.id][other.id] = 20;
        });
    });
}


/* -----------------------------------------------------
   6. 관계 정보 변경
----------------------------------------------------- */

function setRelationship(player, other, type) {

    if (player.id === other.id) return;

    const affection = RELATIONSHIP_TYPES[type];

    if (affection === undefined) return;

    player.relationships[other.id] = {
        type: type,
        affection: affection
    };

    player.initialRelationships[other.id] = affection;

    // 초기 관계 유형 별도 저장
    player.initialRelationshipTypes[other.id] = type;

    initialRelationships[player.id][other.id] = affection;
}


/* -----------------------------------------------------
   7. 관계 호감도 계산
----------------------------------------------------- */

// 두 탐사자의 서로를 향한 호감도를 평균 낸다.
// A가 B를 좋아하는 정도와 B가 A를 좋아하는 정도는
// 서로 독립적으로 저장한다.

function getRelationshipAverage(playerA, playerB) {

    const affectionAB =
        playerA.relationships[playerB.id]?.affection ?? 0;

    const affectionBA =
        playerB.relationships[playerA.id]?.affection ?? 0;

    return (affectionAB + affectionBA) / 2;
}


/* -----------------------------------------------------
   8. 능력치 효과 적용
----------------------------------------------------- */

function applyEffect(player, effects) {

    if (!effects) return;

    if (effects.san !== undefined) {
        player.san += effects.san;
    }

    if (effects.obs !== undefined) {
        player.obs += effects.obs;
    }

    if (effects.risk !== undefined) {
        player.risk += effects.risk;
    }

    if (effects.sup !== undefined) {
        player.sup += effects.sup;
    }

    if (effects.clearSupplies) {
    player.sup = 0;
    }

    // 호감도 변화는 같은 공간에 있는 탐사자에게만 적용한다.
// A가 행동하면 B가 A를 향해 가진 호감도가 변한다.

if (effects.affinity !== undefined) {

    const playerLocation = getLocation(player, currentStage);

    players.forEach(other => {

        if (player.id === other.id) return;

        const otherLocation = getLocation(other, currentStage);

        // 서로 다른 공간에 있으면 적용하지 않는다.
        if (playerLocation !== otherLocation) return;

        const relationship = other.relationships[player.id];

        if (!relationship) return;

        relationship.affection += effects.affinity;

        relationship.affection = Math.max(
            0,
            Math.min(100, relationship.affection)
        );
    });
}

    // 정신력은 0~100 사이로 제한한다.
    player.san = Math.max(0, Math.min(100, player.san));

    // 나머지 능력치는 음수가 되지 않도록 한다.
    player.obs = Math.max(0, player.obs);
    player.risk = Math.max(0, player.risk);
    player.sup = Math.max(0, player.sup);
}


/* -----------------------------------------------------
   9. 키워드 확인 함수
----------------------------------------------------- */

function hasKeyword(player, keyword) {

    return player.keywords.includes(keyword);
}


function hasAnyKeyword(player, keywords) {

    return keywords.some(keyword =>
        player.keywords.includes(keyword)
    );
}


function hasAllKeywords(player, keywords) {

    return keywords.every(keyword =>
        player.keywords.includes(keyword)
    );
}


/* -----------------------------------------------------
   10. 선택지 FIFO 처리
----------------------------------------------------- */

// 탐사자 한 명이 선택할 수 있는 선택지는 최대 5개.
// 6번째 선택부터 가장 먼저 선택한 항목을 자동 해제한다.

function addSelection(player, choiceIndex) {

    const selected = player.selections[currentStage];

    // 이미 선택한 항목을 다시 선택하는 경우
    const existingIndex = selected.indexOf(choiceIndex);

    if (existingIndex !== -1) {

        selected.splice(existingIndex, 1);

        return {
            selected: false,
            removed: null
        };
    }

    let removed = null;

    // 최대 선택 개수를 초과하면 가장 오래된 선택 제거
    if (selected.length >= MAX_SELECTIONS) {

        removed = selected.shift();
    }

    selected.push(choiceIndex);

    return {
        selected: true,
        removed: removed
    };
}


/* -----------------------------------------------------
   11. 다음 단계 진행 가능 여부
----------------------------------------------------- */

function canContinueStage() {

    return players.every(player => {

        return player.selections[currentStage].length >= MIN_SELECTIONS;

    });
}


/* -----------------------------------------------------
   12. 선택한 선택지의 효과 적용
----------------------------------------------------- */

function applySelectionsForPlayer(player) {

    const selectedIndexes = player.selections[currentStage];

    const resultList = [];

    selectedIndexes.forEach(index => {

        const choices = getChoices(player, currentStage);

        const selectedChoice = choices[index];

        if (!selectedChoice) return;

        // 능력치 효과 적용
        applyEffect(player, selectedChoice.effects);

        // 키워드 저장
        if (
            selectedChoice.keyword &&
            !player.keywords.includes(selectedChoice.keyword)
        ) {
            player.keywords.push(selectedChoice.keyword);
        }

        // 결과 저장
        resultList.push({
            text: selectedChoice.text,
            output: selectedChoice.output,
            keyword: selectedChoice.keyword
        });
    });

    player.results[currentStage] = resultList;

    // 현재 단계의 장소 기록
    const location = getLocation(player, currentStage);

    if (location) {
        player.locationHistory[currentStage] = location;
    }
}


/* -----------------------------------------------------
   13. 전체 탐사자의 선택 결과 적용
----------------------------------------------------- */

function applyStageSelections() {

    players.forEach(player => {

        applySelectionsForPlayer(player);

    });
}


/* -----------------------------------------------------
   14. 능력치 초기화 확인용 함수
----------------------------------------------------- */

function getPlayerStats(player) {

    return {
        san: player.san,
        obs: player.obs,
        risk: player.risk,
        sup: player.sup
    };
}


/* =====================================================
   PART 1. 기본 시스템 끝
   다음 코드부터 이 아래에 이어 붙인다.
===================================================== */

/* BACKROOMS GAME - PART 2. 1단계 노란 방 선택지 */

stages[1] = {
    name: "노란 방",

    choices: [
        choice(
            "쎄한 느낌에 눈을 떴다.",
            { obs: 1 }
        ),

        choice(
            "일행의 이름을 큰 소리로 불렀다.",
            { risk: 1, affinity: 10 },
            "부름",
            "일행은 다행히도 무사했다. 그런데 어째선지 대답이 하나 더 들렸던 것 같다."
        ),

        choice(
            "어디로든 무작정 뛰어갔다.",
            { risk: 1, san: -10, affinity: -10 },
            "도주",
            "아무리 뛰어도 제자리로 돌아왔다."
        ),

        choice(
            "눈에 띄는 물건들을 닥치는대로 주워담았다.",
            { sup: 1 }
        ),

        choice(
            "일행을 진정시키고 상황을 정리했다.",
            { affinity: 20 }
        ),

        choice(
            "누구의 소행이냐며 따져보았다.",
            { san: -5 }
        ),

        choice(
            "주머니를 뒤져보았다.",
            { obs: 1, sup: 1 }
        ),

        choice(
            "멍하니 일행의 모습을 바라보았다.",
            { san: 5 }
        ),

        choice(
            "벽을 두드려 보았다.",
            { obs: 1, san: -10 },
            "노크",
            "저 멀리서 똑같이 두드리는 소리가 들린 것 같았다."
        ),

        choice(
            "눈앞의 모든 것에 위화감이 들었다.",
            { san: -15 }
        )
    ]
};

/* BACKROOMS GAME - PART 3. 2단계 노란 통로 */

stages[2] = {
    name: "노란 통로",

    choices: [
        choice(
            "앞장서서 주변을 둘러보았다.",
            { risk: 1, obs: 1, affinity: 20 }
        ),

        choice(
            "지나온 길을 메모하며 걸었다.",
            { obs: 1, san: -5 },
            "경로",
            "현실적으로 불가능한 지도가 그려졌다."
        ),

        choice(
            "아무도 없냐며 외쳤다.",
            { risk: 1, affinity: -10 },
            "여기야.",
            "저 멀리서 누군가가 대답했다."
        ),

        choice(
            "어디선가 익숙한 목소리를 들었다.",
            { risk: 1, san: -10 }
        ),

        choice(
            "바닥에 떨어진 종이 조각들을 주웠다.",
            { sup: 1 }
        ),

        choice(
            "일행에게 장난을 걸어 분위기를 풀어보았다.",
            { san: 5, affinity: 10 },
            "장난",
            "웃음소리가 하나 더 들렸던 것도 장난이었을까."
        ),

        choice(
            "다리가 아파 잠시 멈춰섰다.",
            { risk: 1, san: 5 }
        ),

        choice(
            "일행에게 둘러싸인 채 걸었다.",
            { san: 5, risk: -1 },
            "보호",
            "일행의 보호를 받으니 마음이 놓였다."
        ),

        choice(
            "어디선가 폭발음이 들렸다.",
            { san: -15 }
        ),

        choice(
            "불안했다기보다는 오히려 편안했다.",
            { san: 5 }
        )
    ]
};

/* BACKROOMS GAME - PART 4. 3단계 노란 복도 */

/* 1. 거울 미로 - hall6 */
thirdStageChoices.hall6 = {
    name: "노란 복도",
    choices: [
        choice("끝없이 반사되는 풍경에 속이 울렁거렸다.", { san: -10 }),
        choice("일단 용모를 단정하게 정리해보았다.", { san: 5 }),
        choice("거울 속 내 표정이 달라 보였다.", { san: -10 }, "거울", "기분 탓이라고 믿고 싶었다."),
        choice("어디선가 목소리가 들렸다.", { risk: 1, san: -15 }, "줘려살", "그 목소리는 울고있었다."),
        choice("거울 속 자신과 가위바위보를 했다.", { san: -5, affinity: -10 }, "가위바위보", "거울 속 나에게 졌다. 어째서."),
        choice("거울 속 일행이 하나 더 보였다.", { san: -15 }, "거울", "기분 탓이라고 믿고 싶었다."),
        choice("이참에 거울로 공중 부양을 시도했다.", { san: 10, affinity: -10 }, "공중 부양", "싸늘하기 짝이 없는 시선이 느껴졌다."),
        choice("거울이 아닌 유리창을 발견했다.", { obs: 1 }),
        choice("거울을 깨 적당한 크기의 파편을 챙겼다.", { risk: 1, sup: 1, san: 5 }, "파편", "손에 쥘 만한 것을 챙기고 나니 마음이 놓였다."),
        choice("거울들 사이에서 길을 찾았다.", { obs: 1, affinity: 10 })
    ]
};

/* 2. 그림과 구멍이 있는 복도 - hall1 */
thirdStageChoices.hall1 = {
    name: "노란 복도",
    choices: [
        choice("빈 공간에 그림을 그려보았다.", { san: 5 }, "낙서", "서투른 솜씨였지만 기분은 한결 나아졌다."),
        choice("그림이 그려진 종이를 뜯어보았다.", { sup: 1 }),
        choice("그림을 감상하며 아는 내용을 중얼거렸다.", { obs: 1, san: 5, affinity: 10 }),
        choice("지도로 추정되는 낙서를 발견했다.", { obs: 1 }, "지도", "믿을 수 있는 정보인지는 모르겠지만 정보 하나하나가 소중했다."),
        choice("벽에 뚫린 구멍에 손가락을 넣어보았다.", { risk: 1, san: -15, affinity: -20 }, "구멍", "손가락에 붉고 끈적한 액체가 묻어나왔다."),
        choice("거칠고 불안정한 숨소리를 따라갔다.", { risk: 1, san: -10 }),
        choice("미술관에 온 기분이 들었다.", { san: 5 }, "미술관", "탈출하고 나면 미술관은 무서워서 못 가겠다."),
        choice("그림 속 사람을 바라보았다.", { obs: 1, san: -5 }, "그림", "어째선지 그림 속 여인이 슬퍼 보였다."),
        choice("그림을 문질러 지워보았다.", { san: 5 }),
        choice("불길한 그림과 눈이 마주쳐버렸다.", { risk: 1, san: -10 })
    ]
};

/* 3. 재판장 - hall5 */
thirdStageChoices.hall5 = {
    name: "노란 복도",
    choices: [
        choice("부드러운 벽지를 쓰다듬어보았다.", { san: 5 }),
        choice("소리를 따라 걸었다.", { risk: 1 }),
        choice("어째선지 죄를 지은듯한 기분이 들었다.", { san: -10, affinity: -10 }, "죄의식", "두둑한 주머니가 마음에 걸렸지만 이유를 모르겠다."),
        choice("바닥에 떨어진 칭찬 스티커를 주웠다.", { sup: 1, san: -5 }, "칭찬", "스티커 속 얼굴이 어딘가 섬뜩했다."),
        choice("소리의 일정한 리듬에 마음이 차분해졌다.", { san: 5 }),
        choice("소지품을 일행과 나누었다.", { risk: -1, sup: -1, san: 5, affinity: 10 }, "나눔", "어째선지 머리가 맑아지는 기분이 들었다."),
        choice("소리를 가만히 분석해보았다.", { obs: 1 }, "소리", "일정한 간격으로, 연달아 3번씩 두드리고 있었다."),
        choice("넓은 방을 지나갔다.", { risk: 1 }, "방", "책상 두 개가 단상 앞에서 마주보고 있었다."),
        choice("단상 위의 두꺼운 책을 읽어보았다.", { obs: 1, sup: 1 }, "책", "엄청나게 두껍고 내용이 어려웠다. 필요한 정보가 있을지도 모르니 챙겼다."),
        choice("소리가 멈추는 순간 저 멀리 무언가가 보였다.", { risk: 1, obs: 1, sup: 1 }, "망치", "손때 묻은 작은 나무 망치였다.")
    ]
};

/* 4. 숲과 교칙이 있는 복도 - hall7 */
thirdStageChoices.hall7 = {
    name: "노란 복도",
    choices: [
        choice("주변을 둘러보며 느긋하게 걸었다.", { risk: 1, san: 5 }),
        choice("발이 파묻히지 않게 무작정 달렸다.", { risk: 1, san: -5, affinity: -20 }, "늪", "더 빨리 달릴수록 발이 바닥에 가라앉는 것 같았다."),
        choice("무른 바닥을 만져보았다.", { obs: 1, sup: 1 }, "한 줌", "바스러진 바닥의 조각을 주웠다."),
        choice("잡은 손을 놓지 않고 무른 바닥을 걸어나갔다.", { san: 10, affinity: 20 }),
        choice("끝이 보이지 않는 어두운 구멍을 발견했다.", { obs: 1, san: -10 }),
        choice("어디선가 종소리가 울렸다.", { san: -10 }, "종소리", "질리도록 들어왔던 종소리가 어딘가 꺼림칙했다."),
        choice("웃는 얼굴과 눈이 마주쳤다.", { risk: 1, san: -15 }, "복도의 웃는 얼굴", "그 얼굴은 나를 조롱하듯 웃고는 홀연히 사라졌다."),
        choice("크게 숨을 들이마셨다.", { obs: 1, san: 5 }, "호흡", "눅눅하고 편안한 공기였다."),
        choice("위에서 떨어지는 물방울을 받아 마셨다.", { sup: 1 }),
        choice("잠시 드러누워 휴식을 취했다.", { risk: 1, san: 10 })
    ]
};

/* BACKROOMS GAME - PART 5. 4단계 장소별 선택지 */

/* 1. 노란 복도 - hall4 */
fourthStageChoices.hall4 = {
    name: "노란 복도",
    choices: [
        choice("빈 공간에 그림을 그려보았다.", { san: -5 }, "낙서?", "그림이 그려지지 않았다."),
        choice("그림이 그려진 벽지를 찢어내었다.", { sup: 1 }),
        choice("그림들 사이의 규칙을 발견했다.", { obs: 1, san: -5, affinity: 10 }, "데칼코마니", "똑같은 그림이 대칭적으로 두 개씩 있었다."),
        choice("미술관에 온 기분이 들었다.", { san: -5 }, "미술관?", "이 상황에서도 이런 기분을 느끼는 나에게 소름 끼쳤다."),
        choice("그림 속 사람을 바라보았다.", { obs: 1, san: -5 }, "그림?", "어째선지 그림 속 모두가 슬퍼 보였다."),
        choice("그림을 문질러 지워보았다.", { san: -10 }, "물감", "붉은색이 묻어나왔다. 그림에 붉은색은 사용되지 않았다."),
        choice("불길한 그림과 눈이 마주쳐버렸다.", { san: -15 }),
        choice("큰 소리로 그림에게 말을 걸어보았다.", { risk: 1, affinity: -10 }, "대답", "알 수 없는 굉음이 대답을 대신했다."),
        choice("크게 외쳐 소리가 울리는 정도를 파악했다.", { risk: 1, obs: 1, affinity: -20 }, "울림", "어디선가 묵직하게 내리찍는 소리가 들려왔다."),
        choice("일행을 닮은 그림을 챙겼다.", { sup: 1, san: 10, affinity: 10 }, "너의 얼굴", "이렇게나마 일행의 얼굴을 보니 마음이 놓였다. 간직해두자.")
    ]
};

/* 2. 등대 - 안전형 - lighthouse1 */
fourthStageChoices.lighthouse1 = {
    name: "등대",
    choices: [
        choice("저 멀리 불빛을 보내보았다.", { obs: 1 }),
        choice("하늘이 가짜인 걸 알아차렸다.", { san: -5 }),
        choice("유리창에 손을 대어보았다.", { san: -15 }, "손자국", "밖에서 누군가가 유리창에 손을 대었다. 여긴 등대 꼭대기인데."),
        choice("유리창 너머를 둘러보았다.", { obs: 1 }, "파도", "검푸른 파도가 철썩이고 있었다."),
        choice("숨을 죽이고 가만히 서 있었다.", { san: 5 }),
        choice("등을 깨 적당한 크기의 파편을 챙겼다.", { risk: 1, sup: 1, san: 5 }, "파편", "손에 쥘 만한 것을 챙기고 나니 마음이 놓였다."),
        choice("하늘에 조각구름 하나가 떠 있었다.", { san: 5 }, "안녕.", "구름에게 인사해보니 마음이 좀 놓였다."),
        choice("기계장치를 만져보았다.", { sup: 1, san: 5 }, "버튼", "버튼 하나를 실수로 뽑아버렸다. 딸깍이는 소리가 중독적이다."),
        choice("희미하게 들려오는 노래에 귀를 기울였다.", { san: -10 }, "노래", "아름답고 구슬픈 목소리였다."),
        choice("희미하게 들려오는 노래를 따라 불렀다.", { risk: 1, san: 5 }, "불합격", "그 목소리가 멈췄다. 뭐가 마음에 안 들었던걸까.")
    ]
};

/* 3. 등대 - 기괴형 - lighthouse2 */
fourthStageChoices.lighthouse2 = {
    name: "등대",
    choices: [
        choice("저 멀리 불빛을 보내보았다.", { obs: 1 }),
        choice("하늘이 가짜인 걸 알아차렸다.", { san: -5 }),
        choice("유리창에 손을 대어보았다.", { san: -15 }, "손자국", "밖에서 누군가가 유리창에 손을 대었다. 여긴 등대 꼭대기인데."),
        choice("고개를 내밀어 아래를 내려다보았다.", { risk: 1, obs: 1, san: -15 }, "파도?", "움직이지 않는 검붉은 거대한 파도가 숨을 죽이고 등대를 감싸고 있었다."),
        choice("숨을 죽이고 가만히 서 있었다.", { san: -5 }),
        choice("등을 깨 적당한 크기의 파편을 챙겼다.", { risk: 1, sup: 1, san: 5 }, "파편", "손에 쥘 만한 것을 챙기고 나니 마음이 놓였다."),
        choice("하늘에는 구름 한 점 없었다.", { san: -5 }, "혼자", "어째선지 쓸쓸한 기분이 들었다."),
        choice("기계장치를 만져보았다.", { sup: 1, san: 5 }, "버튼", "버튼 하나를 실수로 뽑아버렸다. 딸깍이는 소리가 중독적이다."),
        choice("희미하게 들려오는 노래에 귀를 기울였다.", { san: -10 }, "노래", "아름답고 구슬픈 목소리였다."),
        choice("희미하게 들려오는 노래를 따라 불렀다.", { risk: 1, san: -5 }, "합격", "그 목소리가 다가왔다. 화음은 아름다웠다.")
    ]
};

/* 4. 체육관 - gym2 */
fourthStageChoices.gym2 = {
    name: "체육관",
    choices: [
        choice("체육복을 주워 입었다.", { risk: -1, sup: 1 }, "체육복", "나를 노려보던 시선이 더는 느껴지지 않는다."),
        choice("호루라기 소리를 들었다.", { risk: 1, san: -10 }, "호루라기", "어째선지 그 소리는 날 향해있었다."),
        choice("높게 쌓인 매트를 살펴보았다.", { obs: 1 }),
        choice("매트를 발로 걷어차보았다.", { risk: 1, affinity: -20 }, "매트", "매트가 무너지면서 길이 막혀버렸다."),
        choice("농구공을 하나 주워 던져보았다.", { san: 10, affinity: 10 }, "골!", "잠시 두려움과 긴장감을 잊을 수 있었다."),
        choice("화난 얼굴과 눈이 마주쳤다.", { risk: 1, san: -15 }, "체육관의 화난 얼굴", "나를 위아래로 훑어보고 있었다. 내가 뭘 잘못했지."),
        choice("안내문을 읽었다.", { risk: -1, obs: 1 }, "교칙", "체육관에서는 체육복 착용 필수."),
        choice("트랙을 따라 달렸다.", { san: 5 }, "러닝", "잠시 잡념을 잊을 수 있었다."),
        choice("천장을 올려다보았다.", { obs: 1, san: -5 }, "천장", "끝이 보이지 않는 어둠이 천장을 대신하고 있었다."),
        choice("어디선가 공이 튀는 소리를 들었다.", { san: -10 }, "경기", "선수는 보이지 않았다.")
    ]
};

/* 5. 교회 - 안전형 - church1 */
fourthStageChoices.church1 = {
    name: "교회",
    choices: [
        choice("의자에 앉아 잠시 기도했다.", { san: 10 }, "기도", "제발 모두 무사히 탈출할 수 있기를."),
        choice("느린 찬송가를 따라 흥얼거렸다.", { san: -5 }),
        choice("오르간을 연주해보았다.", { risk: 1, san: -5 }, "오르간", "연주는 완벽했다. 선율은 그렇지 못했다."),
        choice("의자에 누워 잠시 눈을 붙였다.", { risk: 1, san: 10 }),
        choice("유리병을 빛에 비춰보았다.", { obs: 1 }, "유리병", "작고 예쁜 유리병 3개. 오묘한 색의 액체가 들어있었다."),
        choice("유리병을 깨 적당한 크기의 파편을 챙겼다.", { risk: 1, sup: 1, san: 5 }, "파편", "손에 쥘 만한 것을 챙기고 나니 마음이 놓였다."),
        choice("확성기에 대고 말했다.", { san: -5 }, "확성기", "다른 목소리가 겹쳐 나온 것은 기분탓이라고 믿고 싶었다."),
        choice("찻주전자를 들어보았다.", { sup: 1 }, "주전자", "무거웠다. 요즘 누가 이런 무쇠 주전자를 쓰지."),
        choice("찻주전자의 내용물을 쏟아부었다.", { obs: 1 }, "내용물", "물에 비친 빛의 색이 오묘했다."),
        choice("어둠 속에서 날카로운 작은 빛을 발견했다.", { obs: 1 }, "금속", "작고 날카로운 금속조각이였다. 녹꽃이 피어있었다.")
    ]
};

/* 6. 교회 - 기괴형 - church2 */
fourthStageChoices.church2 = {
    name: "교회",
    choices: [
        choice("의자에 앉아 잠시 기도했다.", { san: 10 }, "기도", "제발 모두 무사히 탈출할 수 있기를."),
        choice("유리병을 빛에 비춰보았다.", { obs: 1 }, "유리병?", "작고 예쁜 유리병 3개. 하나는 비어있었다."),
        choice("유리병을 깨 적당한 크기의 파편을 챙겼다.", { risk: 1, sup: 1, san: 5 }, "파편", "손에 쥘 만한 것을 챙기고 나니 마음이 놓였다."),
        choice("확성기에 대고 말했다.", { risk: 1, san: -10, affinity: -10 }, "확성기?", "아니야, 이건 내가 한 말이 아니야."),
        choice("찻주전자를 들어보았다.", { sup: 1 }, "주전자?", "묵직했다. 예상보다 훨씬 더."),
        choice("찻주전자의 내용물을 쏟아부었다.", { san: -15 }, "내용물?", "붉고 걸쭉한 걸 보니 대추차로구나!"),
        choice("의자에 누워 잠시 눈을 붙였다.", { risk: 1, san: 10 }),
        choice("어둠 속에서 날카로운 작은 빛을 발견했다.", { obs: 1 }, "금속?", "작고 날카로운 금속조각이였다. 녹꽃이 유난히도 붉었다."),
        choice("종이 울리는 소리가 점점 늘어졌다.", { san: -5 }),
        choice("의자의 수를 세며 마음을 가라앉혔다.", { san: 5 })
    ]
};

/* 7. 공장 - factory1 */
fourthStageChoices.factory1 = {
    name: "공장",
    choices: [
        choice("쌓여있는 깡통들을 뒤져보았다.", { sup: 1 }),
        choice("깡통들에 쓰여있는 문구를 읽어보았다.", { obs: 1 }, "취급 주의", "알 수 없는 물질의 이름들이 늘어서있었다."),
        choice("끈적하고 물컹한 물질을 가지고 놀았다.", { san: 10, affinity: -10 }, "슬라임", "이런거 갖고 놀 나이는 지나지 않았니."),
        choice("커다란 기계에 몸을 숨기고 주변을 살폈다.", { obs: 1, affinity: 10 }),
        choice("수상한 냄새에 집중해보았다.", { san: -15 }, "냄새", "알 수 없는 역한 냄새가 덮쳐왔다."),
        choice("어느새 공기가 눅눅해진 것이 느껴졌다.", { san: -10 }, "바람", "쓸쓸한 바람이 불어오는 문을 발견했다."),
        choice("어디선가 기계가 작동하는 소리가 들렸다.", { san: -5 }),
        choice("실수로 쌓여있는 깡통들을 무너뜨려버렸다.", { risk: 1 }, "실험", "깡통들에 들어있던 것들이 섞였다. 바닥이 알록달록하게 물들어갔다."),
        choice("라이터를 주워 켜보았다.", { risk: 1, san: 5 }, "라이터", "불빛이 따뜻했다."),
        choice("컨베이어 벨트 위로 올라가 달려보았다.", { affinity: -10 }, "컨베이어 벨트", "이건 런닝머신이 아니야.")
    ]
};

// ========================================
// PART 6. 5단계 장소별 선택지
// ========================================

// 수영장 3타입
fifthStageChoices.swimming3 = {
    name: "수영장",
    choices: [
        choice("물 속을 들여다보았다.", { obs: 1, san: -10 }, "그리운 얼굴", "처음보는 얼굴이였다. 하지만 어딘가 그리운 얼굴이였다."),
        choice("홀린듯 물에 빠져들었다.", { risk: 1, san: 10 }, "포옹", "물은 나를 따뜻하게 감싸안았다."),
        choice("일행의 얼굴을 떠올려보았다.", { san: -10 }, "그리운 얼굴", "처음보는 얼굴이였다. 하지만 어딘가 그리운 얼굴이였다."),
        choice("빈 깡통을 주웠다.", { sup: 1 }, "깡통", "어째선지 표면이 약간 그을려있었다."),
        choice("어느샌가 손을 잡고 있었다.", { risk: 1, san: 5 }, "손길", "섬뜩했다. 하지만 그 손길이 싫지만은 않았다."),
        choice("바닥을 보며 걸었다.", { obs: 1 }, "타일", "발을 디딜때마다 타일이 흙처럼 바스라졌다."),
        choice("벽에 뚫린 구멍을 만져보았다.", { obs: 1, san: -15 }, "심장", "심장이 꿰뚫린 듯 가슴이 욱신거렸다."),
        choice("유난히 깊은 구멍을 발견했다.", { risk: 1 }),
        choice("뒤를 돌아보면 언제나 공장이 보였다.", { san: -5 }, "공장", "어째선지 공장 앞을 맴도는 기분이었다."),
        choice("왔던 길을 되돌아갔다.", { risk: -1 }, "운명", "운명의 손길을 뿌리치기로 했다.")
    ]
};


// 교회 3타입
fifthStageChoices.church3 = {
    name: "교회",
    choices: [
        choice("웃는 얼굴과 눈이 마주쳤다.", { san: -15 }, "교회의 웃는 얼굴", "사라지지 않는다. 그저 섬뜩하게 웃고있을 뿐이다."),
        choice("찻잔을 들여다보았다.", { obs: 1 }, "찻잔", "오묘한 빛이 감도는 물이 담겨있었다."),
        choice("찻잔에 든 물을 마셨다.", { risk: 1, sup: 1, san: -10 }, "음료", "목을 축였다. 맛이 묘했다."),
        choice("다시 한 번 기도를 했다.", { san: -5 }, "기도?", "어디선가 비웃는듯한 웃음소리가 들렸다."),
        choice("의자에 누워 잠시 눈을 붙였다.", { risk: 1, san: 10 }),
        choice("느린 종소리가 끝날 기미가 보이지 않았다.", { san: -10 }),
        choice("의자의 수를 세며 마음을 가라앉혔다.", { san: 5 }),
        choice("지나온 길을 돌아보았다.", { obs: 1, san: -5 }, "제자리걸음", "분명 아까도 교회에 있었다."),
        choice("다과상을 엎어버렸다.", { risk: -1, sup: -1 }, "다과회", "어디선가 들려오던 웃음소리가 멈췄다."),
        choice("오르간을 연주해보았다.", { risk: 1, san: -10 }, "오르간?", "건반을 누른 순간 온몸에 소름이 끼쳤다.")
    ]
};


// 발전소 2타입
fifthStageChoices.power2 = {
    name: "발전소",
    choices: [
        choice("고개를 숙이고 바닥을 뚫어져라 쳐다보았다.", { obs: -1 }),
        choice("어디선가 셔터음이 들렸다.", { san: -5 }, "찰칵.", "CCTV에서 셔터음도 나던가."),
        choice("CCTV를 빤히 바라보았다.", { obs: 1 }),
        choice("막힌 문을 온몸으로 들이받았다.", { risk: 1, affinity: 10 }, "문", "잠겨있던 문이 열렸다. 용기를 낸 보람이 있어서 다행이야."),
        choice("일행을 등 뒤에 숨긴 채 앞장서서 걸었다.", { risk: 1, affinity: 10 }),
        choice("CCTV 하나를 떼어내 챙겼다.", { risk: 1, obs: -1, sup: 1, affinity: -10 }, "적출", "어째선지 눈이 욱신거렸다."),
        choice("저 위에서 깜빡이는 작은 불빛이 보였다.", { obs: 1 }),
        choice("꽤나 가까운 곳에서 굉음이 들렸다.", { obs: -1, san: -15 }, "오케스트라", "귀가 먹먹해졌다. 굉음에도 여러 종류가 있다는 것을 실감했다."),
        choice("벽돌 사이 줄눈을 손가락으로 훑었다.", { san: 5 }),
        choice("CCTV 앞에서 괜히 춤을 춰보았다.", { san: 10, affinity: -10 }, "댄스 타임", "이게 뭐하는 짓인가 싶었다. 진심으로.")
    ]
};


// 체육관 1타입
fifthStageChoices.gym1 = {
    name: "체육관",
    choices: [
        choice("거칠게 벽을 두드리는 소리를 들었다.", { san: -15 }),
        choice("물이 남아있는 물병을 주웠다.", { risk: 1, sup: 1 }, "음료", "목을 축였다. 맛이 묘했다."),
        choice("순간적으로 일행의 얼굴이 일그러져 보였다.", { san: -15, affinity: -20 }, "불신", "일행의 손을 놓고 거리를 두었다."),
        choice("웃는 얼굴과 눈이 마주쳤다.", { san: -15 }, "체육관의 웃는 얼굴", "어째선지 화가 치밀어올랐다."),
        choice("농구공을 하나 주워 던져보았다.", { san: 10, affinity: 10 }, "골!", "잠시 두려움과 긴장감을 잊을 수 있었다."),
        choice("트랙을 따라 달렸다.", { san: 5 }, "러닝", "잠시 잡념을 잊을 수 있었다."),
        choice("천장을 올려다보았다.", { obs: 1, san: -5 }, "천장", "끝이 보이지 않는 어둠이 천장을 대신하고 있었다."),
        choice("어디선가 공이 튀는 소리를 들었다.", { san: -10 }, "경기", "선수는 보이지 않았다."),
        choice("바닥에 떨어진 신발 한 짝을 주웠다.", { obs: 1, sup: 1 }, "스파이크화", "스파이크가 빛을 받아 반짝였다."),
        choice("벽에 뚫린 구멍에 손가락을 넣어보았다.", { risk: 1, san: -15, affinity: -10 }, "구멍", "손가락에 붉고 끈적한 액체가 묻어나왔다.")
    ]
};


// 수영장 2타입
fifthStageChoices.swimming2 = {
    name: "수영장",
    choices: [
        choice("선베드에 누워 잠시 눈을 붙였다.", { san: 10, affinity: 10 }),
        choice("지도를 몰래 챙겼다.", { sup: 1, affinity: -10 }),
        choice("낡은 배에 올라탔다.", { obs: 1, san: -5 }, "배", "수영장에서 배를 타서 뭐해."),
        choice("일행의 손을 놓지 않았다.", { san: 10, affinity: 10 }),
        choice("물 위에 떠있는 공을 발견했다.", { obs: 1 }, "축구공", "보통은 비치볼이 있지 않나."),
        choice("일행을 밀어 물에 빠뜨려보았다.", { risk: 1, affinity: -20 }, "배신", "장난이야 장난."),
        choice("일행과 의견을 나누어보았다.", { risk: -1, affinity: 20 }, "협력", "우리 꼭 함께 나가자."),
        choice("수영장 물로 목을 축였다.", { san: 5 }),
        choice("타일 사이 줄눈을 손가락으로 훑었다.", { san: 5 }),
        choice("눈에 보인 노란 복도로 뛰어갔다.", { san: -10, affinity: -10 }, "함정", "그림이였다. 뒤통수에 따가운 시선이 꽂혔다.")
    ]
};


// 노란 복도 3타입
fifthStageChoices.hall3 = {
    name: "노란 복도",
    choices: [
        choice("어느새 공기가 눅눅해진 것이 느껴졌다.", { obs: 1 }, "바람", "쓸쓸한 바람이 불어오는 문을 발견했다."),
        choice("좁은 틈새에 손을 밀어넣었다.", { sup: 1 }, "파편", "손에 쥘 만한 것을 챙기고 나니 마음이 놓였다."),
        choice("쉬지 않고 걸었다.", { risk: -1 }),
        choice("어째선지 갈림길이 보이지 않는다.", { san: 5 }, "직진", "아무 생각 없이 직진만 하다보니 잡념이 사라졌다."),
        choice("튀어나온 벽을 타고 올라가보았다.", { san: 5 }, "암벽 등반", "천장에 막혀 높이 올라가진 못했지만 그래도 재밌었다."),
        choice("벽의 긁힌 자국을 쓸어보았다.", { obs: 1 }),
        choice("어디선가 익숙한 목소리를 들었다.", { risk: 1, san: -10 }),
        choice("아무도 없냐며 외쳤다.", { risk: 1, affinity: -10 }, "어서 가.", "보통 이런 상황에서는 '여기야' 아닌가."),
        choice("바닥에 떨어진 종이 조각들을 주웠다.", { sup: 1 }),
        choice("불안하다기 보다는 편안하다.", { san: 5 })
    ]
};

// ========================================
// PART 7. 6단계 장소별 선택지
// ========================================

// 수영장 1타입
sixthStageChoices.swimming1 = {
    name: "수영장",
    choices: [
        choice("숨을 죽이고 가만히 서있었다.", { san: -10 }),
        choice("저 멀리 알 수 없는 통로가 보였다.", { obs: 1 }, "통로", "왜인지 모르게 자꾸 눈이 갔다."),
        choice("타일 사이 줄눈을 손가락으로 훑었다.", { san: 5 }),
        choice("아무도 없냐며 외쳤다.", { san: -15 }, "고요", "가슴이 아리도록 쓸쓸한 고요가 내려앉았다."),
        choice("천장을 올려다보았다.", { obs: 1, san: -5 }, "천장", "끝이 보이지 않는 어둠이 천장을 대신하고 있었다."),
        choice("선베드에 누워 잠시 눈을 붙였다.", { san: 10 }),
        choice("지도로 추정되는 낙서를 발견했다.", { obs: 1 }, "지도", "믿을 수 있는 정보인지는 모르겠지만 정보 하나하나가 소중했다."),
        choice("주저앉아 일행의 이름을 부르며 울었다.", { san: -15 }, "눈물", "다들 어디로 가버린거야."),
        choice("막다른 길을 마주했다.", { san: -15 }, "막다른 길", "정말 정답은 없었던걸까."),
        choice("바닥에 떨어진 종이 조각들을 주웠다.", { sup: 1 })
    ]
};


// 노란 복도 2타입
sixthStageChoices.hall2 = {
    name: "노란 복도",
    choices: [
        choice("잠시 눈을 감았다 떴다.", { obs: 1 }, "적응", "눈이 어둠에 적응했다."),
        choice("귀를 찌르는듯한 경고음을 들었다.", { obs: -1, san: -15 }, "경고", "도망치라는걸까. 도와달라는걸까."),
        choice("경고음이 들리는 방향으로 무작정 뛰었다.", { risk: 1, affinity: 10 }, "구조", "정신 차려!"),
        choice("희미하게 흔들리는 불빛이 보였다.", { san: 5 }),
        choice("널브러진 상자를 발견했다.", { sup: 1 }, "구급상자", "쓸만한 것들을 모조리 챙겼다. 어째선지 따뜻했다."),
        choice("밝은 빛을 향해 도망쳤다.", { san: -10, affinity: -10 }, "함정", "그림이였다. 뒤통수에 따가운 시선이 꽂혔다."),
        choice("깨진 손전등을 발견했다.", { sup: 1 }, "손전등", "그러고보니 희미하게 흔들리던 불빛이 사라졌다."),
        choice("다리가 아파 잠시 멈춰섰다.", { risk: 1, san: 5 }),
        choice("불안하다기 보다는 편안하다.", { san: 5 }),
        choice("아무도 없냐며 외쳤다.", { risk: 1, affinity: -10 }, "여기야.", "저 멀리서 누군가가 대답했다.")
    ]
};


// 공장 3타입
sixthStageChoices.factory3 = {
    name: "공장",
    choices: [
        choice("웃는 얼굴과 눈이 마주쳤다.", { san: 10 }, "공장의 웃는 얼굴", "두 얼굴이 우리를 바라보다가 홀연히 사라졌다."),
        choice("나와 일행을 부르는 소리에 귀를 기울였다.", { san: -5 }, "기계음", "우리의 이름이 싸늘하게 기계적으로 식어있었다."),
        choice("어둠속에서 희미한 빛이 보였다.", { risk: -1, affinity: 10 }, "저격?", "무언가 심장을 감싸는듯한 느낌이 들었다. 일행도 마찬가지였다."),
        choice("일행의 손을 놓지 않았다.", { san: 10, affinity: 10 }, "손", "언제나처럼 우리는 손을 잡았다."),
        choice("일행과 이야기를 나누었다.", { san: 5, affinity: 10 }, "온기", "둘 사이에 몽글몽글한 기운이 감돌았다."),
        choice("벽에 뚫린 구멍을 만져보았다.", { obs: 1, san: -15 }, "상실", "뭔가를 잃은것만 같은 느낌이 들었다."),
        choice("쌓여있는 깡통들을 뒤져보았다.", { sup: 1 }),
        choice("끈적하고 물컹한 물질을 가지고 놀았다.", { san: 10, affinity: -10 }, "슬라임", "이런거 갖고 놀 나이는 지나지 않았니."),
        choice("커다란 기계에 몸을 숨기고 주변을 살폈다.", { obs: 1, affinity: 10 }),
        choice("어디선가 기계가 작동하는 소리가 들렸다.", { san: -5 })
    ]
};


// 공장 2타입
sixthStageChoices.factory2 = {
    name: "공장",
    choices: [
        choice("화난 얼굴과 눈이 마주쳤다.", { san: -10 }, "공장의 화난 얼굴", "두 얼굴이 우리를 노려보다가 홀연히 사라졌다."),
        choice("나와 일행을 부르는 소리에 귀를 기울였다.", { san: -5 }, "기계음", "우리의 이름이 싸늘하게 기계적으로 식어있었다."),
        choice("어둠속에서 희미한 빛이 보였다.", { risk: 1, affinity: -10 }, "저격", "무언가 심장을 꿰뚫는듯한 느낌이 들었다. 일행도 마찬가지였다."),
        choice("일행의 손을 놓지 않았다.", { san: 10, affinity: -10 }, "손...", "이제와서?"),
        choice("일행과 이야기를 나누었다.", { san: -5, affinity: -10 }, "냉기", "둘 사이에 싸늘한 기운이 감돌았다."),
        choice("벽에 뚫린 구멍을 만져보았다.", { obs: 1, san: 5 }, "무감각", "뭔가를 잃은것만 같은 느낌이 들었다. 동시에 차라리 잘됐다는 느낌도 들었다."),
        choice("쌓여있는 깡통들을 뒤져보았다.", { sup: 1 }),
        choice("끈적하고 물컹한 물질을 가지고 놀았다.", { san: 10, affinity: -10 }, "슬라임", "이런거 갖고 놀 나이는 지나지 않았니."),
        choice("커다란 기계에 몸을 숨기고 주변을 살폈다.", { obs: 1, affinity: 10 }),
        choice("어디선가 기계가 작동하는 소리가 들렸다.", { san: -5 })
    ]
};


// 도서관 1타입
sixthStageChoices.library1 = {
    name: "도서관",
    choices: [
        choice("일행과 함께 책장 사이를 걸었다.", { san: 10, affinity: 10 }),
        choice("지루한 책을 읽다가 잠들어버렸다.", { risk: 1 }),
        choice("어질러진 책을 정리했다.", { risk: -1, san: 5 }),
        choice("일행이 좋아하던 책을 찾았다.", { affinity: 10 }),
        choice("책장을 넘어뜨려버렸다.", { risk: 1, san: -10, affinity: -20 }, "도미노", "책장들이 연달아 넘어졌다."),
        choice("숨을 죽이고 조용히 걸었다.", { risk: -1 }),
        choice("열람실의 두꺼운 책을 읽어보았다.", { obs: 1, sup: 1 }, "책", "엄청나게 두껍고 내용이 어려웠다. 필요한 정보가 있을지도 모르니 챙겼다."),
        choice("어둠 속에서 희미한 빛이 보였다.", { obs: 1, affinity: 10 }, "공유", "손에 쥘만한 것을 주워 일행에게 건냈다."),
        choice("아무도 없냐며 외쳤다.", { risk: 1, san: -10, affinity: -10 }, "여기야.", "저 멀리서 누군가가 대답했다."),
        choice("일행과 함께 초록색 불빛을 따라 걸었다.", { obs: 1, affinity: 10 }, "비상구", "불빛은 거짓말을 하지 않을거라고 믿고싶었다.")
    ]
};


// 발전소 1타입
sixthStageChoices.power1 = {
    name: "발전소",
    choices: [
        choice("벽에 붙은 설계도를 읽어보았다.", { obs: 1 }, "설계도", "뭘 만들던건지는 이해하기 어려웠다."),
        choice("꽤나 가까운 곳에서 굉음이 들렸다.", { obs: -1, san: -15 }, "오케스트라", "귀가 먹먹해졌다. 굉음에도 여러 종류가 있다는 것을 실감했다."),
        choice("벽돌 사이 줄눈을 손가락으로 훑었다.", { san: 5 }),
        choice("불빛이 깜빡이는 기계장치를 발견했다.", { obs: 1, sup: 1 }, "기계", "언젠가 쓸 일이 있지 않을까."),
        choice("아무 버튼이나 눌러보았다.", { risk: 1, san: -10, affinity: -10 }, "소등", "불이 꺼졌다. 버튼을 다시 눌러봤지만 불은 켜지지 않았다."),
        choice("어디선가 기계가 작동하는 소리가 들렸다.", { san: -5 }),
        choice("벽에 연결된 배관으로 사다리타기를 해보았다.", { san: 5 }),
        choice("커다란 기계를 두드려보았다.", { risk: 1, san: -10, affinity: -10 }, "노크", "저 멀리서 똑같이 두드리는 소리가 들린 것 같았다."),
        choice("일행에게 장난을 걸어 분위기를 풀어보았다.", { san: 5, affinity: 10 }, "장난", "웃음소리가 하나 더 들렸던 것도 장난이었을까."),
        choice("수상한 냄새에 집중해보았다.", { obs: 1, san: -5 }, "재채기", "먼지가 코를 간질였다. 그냥 먼지 냄새였다.")
    ]
};


// 도서관 2타입
sixthStageChoices.library2 = {
    name: "도서관",
    choices: [
        choice("책장 사이에 몸을 숨겼다.", { san: 5 }),
        choice("지루한 책을 읽다가 잠들어버렸다.", { san: 5 }),
        choice("어질러진 책을 정리했다.", { risk: -1, san: 5 }),
        choice("시험삼아 깡통 속 액체를 마셔보았다.", { risk: 1, sup: 1, san: -15 }, "음료", "목을 축였다. 맛이 묘했다."),
        choice("깡통들에 쓰여있는 문구를 읽어보았다.", { obs: 1 }, "취급 주의", "알 수 없는 물질의 이름들이 늘어서있었다."),
        choice("책장을 넘어뜨려버렸다.", { risk: 1, affinity: -10 }, "도미노", "책장들이 연달아 넘어졌다."),
        choice("숨을 죽이고 조용히 걸었다.", { risk: -1 }),
        choice("열람실의 두꺼운 책을 읽어보았다.", { obs: 1, sup: 1 }, "책", "엄청나게 두껍고 내용이 어려웠다. 필요한 정보가 있을지도 모르니 챙겼다."),
        choice("어둠 속에서 희미한 빛이 보였다.", { obs: 1, affinity: 10 }, "공유", "손에 쥘만한 것을 주워 일행에게 건냈다."),
        choice("아무도 없냐며 외쳤다.", { risk: 1, affinity: -10 }, "여기야.", "저 멀리서 누군가가 대답했다.")
    ]
};

// ========================================
// PART 8. 7단계 장소별 선택지
// ========================================

// 노란 통로 2타입
seventhStageChoices.yellowPassage2 = {
    name: "노란 통로",
    choices: [
        choice("일행이 무사한 걸 보고 안도했다.", { san: 10 }),
        choice("일행과 지나온 길을 맞춰보았다.", { obs: 1, san: -10 }, "엇갈림", "각자 지나온 길이 조금씩 달랐다."),
        choice("소지품을 일행과 나누었다.", { risk: -1, sup: -1, san: 5, affinity: 10 }),
        choice("어디선가 바람이 불어오는 것을 느꼈다.", { obs: 1 }),
        choice("일행과 서로의 비밀을 말해보았다.", { obs: 1, affinity: 10 }, "비밀", "정확했다. 근데 내가 그건 진짜 밖에서 말하지 말아달라고 했잖아!"),
        choice("일행을 만나자마자 얘기도 나누지 않고 바로 걷기 시작했다.", { risk: 1, obs: -1 }),
        choice("일행을 마주치자마자 깜짝 놀라 도망갔다.", { risk: 1, san: -10, affinity: -20 }, "도주", "아무리 뛰어도 제자리로 돌아왔다."),
        choice("새 물병 속 물을 마셨다.", { risk: -1 }, "갈증 해소", "타들어갈 것 같던 목이 가라앉았다."),
        choice("앞장서서 주변을 둘러보았다.", { risk: 1, obs: 1, affinity: 20 }),
        choice("일행에게 둘러싸인 채 걸었다.", { risk: -1, san: 5 }, "보호", "일행의 보호를 받으니 마음이 놓였다.")
    ]
};

// ========================================
// PART 9. 8단계 마지막 장소 선택지
// ========================================

eighthStageChoices.door = {
    name: "문",
    choices: [
        choice("문에 노크해보았다.", { risk: 1, san: -10 }, "노크", "저 멀리서 똑같이 두드리는 소리가 들린 것 같았다."),
        choice("그래도 나름 귀신의 집 같고 재밌었다는 생각이 들었다.", { san: 10 }),
        choice("한 번 뒤를 돌아보았다.", { obs: 1, san: -10 }, "추적", "어둠 속에서 얼굴이 보였던 건 기분탓이겠지."),
        choice("문에서 나가면서 일행의 손을 놓지 않았다.", { san: 10, affinity: 10 }),
        choice("앞장서서 문을 열었다.", { affinity: 10 }),
        choice("눈을 질끈 감고 문 밖으로 나아갔다.", {}),
        choice("그동안 주웠던 것들을 전부 내려놓았다.", { clearSupplies: true }),
        choice("나가기 전 뒤를 돌아 인사했다.", {}),
        choice("이 문조차 믿을 수 없어 의심했다.", { obs: 1, san: -10 }),
        choice("문을 발견하자마자 무작정 열고 나갔다.", { risk: 1, obs: -1 })
    ]
};


/* ========================================
   PART 10. 단계별 장소 배정 및 선택지 불러오기
======================================== */


/* ----------------------------------------
   1. 현재 단계의 장소 확인
---------------------------------------- */

function getLocation(player, stage) {

    switch (stage) {

        case 1:
            return stages[1].name;

        case 2:
            return stages[2].name;

        case 3:
            return player.thirdStageLocation;

        case 4:
            return player.fourthStageLocation;

        case 5:
            return player.fifthStageLocation;

        case 6:
            return player.sixthStageLocation;

        case 7:
            return "노란 통로";

        case 8:
            return "문";

        default:
            return null;
    }
}


/* ----------------------------------------
   2. 현재 단계의 선택지 불러오기
---------------------------------------- */

function getChoices(player, stage) {

    switch (stage) {

        case 1:
        case 2:
            return stages[stage]?.choices ?? [];

        case 3:
            return thirdStageChoices[player.thirdStageLocation]?.choices ?? [];

        case 4:
            return fourthStageChoices[player.fourthStageLocation]?.choices ?? [];

        case 5:
            return fifthStageChoices[player.fifthStageLocation]?.choices ?? [];

        case 6:
            return sixthStageChoices[player.sixthStageLocation]?.choices ?? [];

        case 7:
            return seventhStageChoices.yellowPassage2?.choices ?? [];

        case 8:
            return eighthStageChoices.door?.choices ?? [];

        default:
            return [];
    }
}


/* ----------------------------------------
   3. 3단계 장소 배정
---------------------------------------- */

function assignThirdStageLocations() {

    players.forEach(player => {

        if (player.risk >= 3) {
            player.thirdStageLocation = "hall6";
        }

        else if (player.obs >= 3) {
            player.thirdStageLocation = "hall1";
        }

        else if (player.sup >= 3) {
            player.thirdStageLocation = "hall5";
        }

        else {
            player.thirdStageLocation = "hall7";
        }

    });
}


/* ----------------------------------------
   4. 4단계 장소 배정
---------------------------------------- */

function assignFourthStageLocations() {

    players.forEach(player => {

        const previousLocation = player.thirdStageLocation;

        if (
            player.risk >= 4 &&
            previousLocation === "hall1"
        ) {
            player.fourthStageLocation = "hall4";
        }

        else if (
            player.obs >= 5 &&
            player.risk < 5
        ) {
            player.fourthStageLocation = "lighthouse1";
        }

        else if (
            player.obs >= 5 &&
            player.risk >= 5
        ) {
            player.fourthStageLocation = "lighthouse2";
        }

        else if (
            player.sup >= 4 &&
            player.san >= 60
        ) {
            player.fourthStageLocation = "church1";
        }

        else if (
            player.sup >= 4 &&
            player.san < 60
        ) {
            player.fourthStageLocation = "church2";
        }

        else if (player.risk >= 4) {
            player.fourthStageLocation = "gym2";
        }

        else {
            player.fourthStageLocation = "factory1";
        }

    });
}


/* ----------------------------------------
   5. 5단계 장소 배정
---------------------------------------- */

function assignFifthStageLocations() {

    // 기본 장소 초기화
    players.forEach(player => {
        player.fifthStageLocation = null;
    });


    // ① 수영장 3타입
    // 정신력 50 미만 + 4단계 공장
    // 후보 중 정신력이 가장 낮은 한 명

    const swimming3Candidates = players
        .filter(player =>
            player.san < 50 &&
            player.fourthStageLocation === "factory1"
        )
        .sort((a, b) => a.san - b.san);

    if (swimming3Candidates.length > 0) {
        swimming3Candidates[0].fifthStageLocation = "swimming3";
    }


    // ② 교회 3타입
    // 위험도 5 이상 + 4단계 교회
    // 후보 중 위험도가 가장 높은 한 명

    const church3Candidates = players
        .filter(player =>
            player.fifthStageLocation === null &&
            player.risk >= 5 &&
            ["church1", "church2"].includes(player.fourthStageLocation)
        )
        .sort((a, b) => b.risk - a.risk);

    if (church3Candidates.length > 0) {
        church3Candidates[0].fifthStageLocation = "church3";
    }


    // ③ 수영장 2타입
    // 관찰력 7 이상 + 정신력 50 미만
    // 정신력이 높은 순서로 최대 두 명

    const swimming2Candidates = players
        .filter(player =>
            player.fifthStageLocation === null &&
            player.obs >= 7 &&
            player.san < 50
        )
        .sort((a, b) => b.san - a.san);

    if (swimming2Candidates.length >= 2) {
    swimming2Candidates.slice(0, 2).forEach(player => {
        player.fifthStageLocation = "swimming2";
    });
}


    // ④ 체육관 1타입
    // 소지품 5개 이상

    players.forEach(player => {

        if (
            player.fifthStageLocation === null &&
            player.sup >= 5
        ) {
            player.fifthStageLocation = "gym1";
        }

    });


    // ⑤ 발전소 2타입
    // 관찰력 8 이상

    players.forEach(player => {

        if (
            player.fifthStageLocation === null &&
            player.obs >= 8
        ) {
            player.fifthStageLocation = "power2";
        }

    });


    // ⑥ 나머지 인원은 노란 복도 3타입

    players.forEach(player => {

        if (player.fifthStageLocation === null) {
            player.fifthStageLocation = "hall3";
        }

    });
}


/* ----------------------------------------
   6. 초기 관계 유형 확인
---------------------------------------- */

function getInitialRelationshipType(playerA, playerB) {

    return playerA.initialRelationshipTypes?.[playerB.id] ?? null;

}


/* ----------------------------------------
   7. 6단계 관계 기반 장소 배정
---------------------------------------- */

function assignRelationshipLocations() {

    const availablePlayers = new Set(
        players.map(player => player.id)
    );


    // 관계 유형에 맞는 두 명을 찾아 장소 배정
    function assignPairs(location, condition) {

        for (let i = 0; i < players.length; i++) {

            const playerA = players[i];

            if (!availablePlayers.has(playerA.id)) continue;

            for (let j = i + 1; j < players.length; j++) {

                const playerB = players[j];

                if (!availablePlayers.has(playerB.id)) continue;

                const average = getRelationshipAverage(
                    playerA,
                    playerB
                );

                if (!condition(playerA, playerB, average)) {
                    continue;
                }

                playerA.sixthStageLocation = location;
                playerB.sixthStageLocation = location;

                availablePlayers.delete(playerA.id);
                availablePlayers.delete(playerB.id);

                return;
            }
        }
    }


    // ① 초기 관계가 양쪽 모두 연인이고
    // 평균 호감도가 60 이상
    assignPairs("factory3", (a, b, average) => {

        return (
            getInitialRelationshipType(a, b) === "연인" &&
            getInitialRelationshipType(b, a) === "연인" &&
            average >= 60
        );

    });


    // ② 초기 관계가 양쪽 모두 연인이고
    // 평균 호감도가 60 미만
    assignPairs("factory2", (a, b, average) => {

        return (
            getInitialRelationshipType(a, b) === "연인" &&
            getInitialRelationshipType(b, a) === "연인" &&
            average < 60
        );

    });


    // ③ 초기 관계가 양쪽 모두 연인이 아니고
    // 평균 호감도가 60 이상
    assignPairs("library1", (a, b, average) => {

        return (
            getInitialRelationshipType(a, b) !== "연인" &&
            getInitialRelationshipType(b, a) !== "연인" &&
            average >= 60
        );

    });

}


function assignSixthStageLocations() {

    players.forEach(player => {
        player.sixthStageLocation = null;
    });


    // ① 노란 복도 2타입
    // 위험도 7 미만 + 정신력 80 이상

    players.forEach(player => {

        if (
            player.sixthStageLocation === null &&
            player.risk < 7 &&
            player.san >= 80
        ) {
            player.sixthStageLocation = "hall2";
        }

    });


    // ② 수영장 1타입
    // 정신력 50 이상 + 5단계 노란 복도
    // 정신력이 가장 높은 한 명

    const swimming1Candidates = players
        .filter(player =>
            player.sixthStageLocation === null &&
            player.san >= 50 &&
            player.fifthStageLocation === "hall3"
        )
        .sort((a, b) => b.san - a.san);

    if (swimming1Candidates.length > 0) {
        swimming1Candidates[0].sixthStageLocation = "swimming1";
    }


    // ③ 관계에 따른 장소 배정
    assignRelationshipLocations();


    // ④ 발전소 1타입
    // 관찰력 9 이상

    players.forEach(player => {

        if (
            player.sixthStageLocation === null &&
            player.obs >= 9
        ) {
            player.sixthStageLocation = "power1";
        }

    });


    // ⑤ 나머지는 도서관 2타입

    players.forEach(player => {

        if (player.sixthStageLocation === null) {
            player.sixthStageLocation = "library2";
        }

    });

}


/* ----------------------------------------
   9. 단계별 장소 배정 실행
---------------------------------------- */

function assignStageLocations(stage) {

    switch (stage) {

        case 3:
            assignThirdStageLocations();
            break;

        case 4:
            assignFourthStageLocations();
            break;

        case 5:
            assignFifthStageLocations();
            break;

        case 6:
            assignSixthStageLocations();
            break;

        case 7:
            players.forEach(player => {
                player.seventhStageLocation = "yellowPassage2";
            });
            break;

        case 8:
            players.forEach(player => {
                player.eighthStageLocation = "door";
            });
            break;

        default:
            break;
    }

}

/* ========================================
   PART 11. 단계 진행 및 선택 결과 처리
======================================== */


/* ----------------------------------------
   1. 현재 단계 선택 개수 확인
---------------------------------------- */

function getSelectionCount(player, stage) {

    return player.selections[stage]?.length ?? 0;

}


/* ----------------------------------------
   2. 모든 플레이어의 선택 완료 여부 확인
---------------------------------------- */

function canAdvanceStage() {

    return players.every(player => {

        const count = getSelectionCount(player, currentStage);

        return (
            count >= MIN_SELECTIONS &&
            count <= MAX_SELECTIONS
        );

    });

}


/* ----------------------------------------
   3. 선택 결과 적용
---------------------------------------- */

function processCurrentStage() {

    if (!canAdvanceStage()) {
        return false;
    }

    // 현재 단계에서 선택한 항목들의 효과 적용
    applyStageSelections();

    return true;

}


/* ----------------------------------------
   4. 다음 단계로 이동
---------------------------------------- */

function advanceStage() {

    // 게임이 이미 끝났는지 확인
    if (currentStage >= 8) {
        return false;
    }

    // 모든 플레이어의 선택이 완료되었는지 확인
    if (!canAdvanceStage()) {
        return false;
    }

    // 현재 단계의 선택 결과 적용
    const processed = processCurrentStage();

    if (!processed) {
        return false;
    }

    // 다음 단계로 이동
    currentStage++;

    // 다음 단계의 장소 배정
    assignStageLocations(currentStage);

    return true;

}


/* ----------------------------------------
   5. 현재 단계 정보 확인
---------------------------------------- */

function getCurrentStageInfo() {

    return {
        stage: currentStage,
        players: players.map(player => ({
            id: player.id,
            name: player.name,
            location: getLocation(player, currentStage),
            choices: getChoices(player, currentStage),
            selectedCount: getSelectionCount(player, currentStage)
        }))
    };

}


/* ----------------------------------------
   6. 게임의 마지막 단계 확인
---------------------------------------- */

function isLastStage() {

    return currentStage === 8;

}


/* ----------------------------------------
   7. 마지막 단계 선택 결과 처리
---------------------------------------- */


function finishFinalStage() {

    if (!isLastStage()) {
        return false;
    }

    if (!canAdvanceStage()) {
        return false;
    }

    // 8단계 선택 결과 적용
    applyStageSelections();

    // 40개 엔딩 판정
    determineAllEndings();

    return true;

}



/* ========================================
   PART 12. 40개 엔딩 판정 시스템
======================================== */


/* ----------------------------------------
   1. 기본 판정 함수
---------------------------------------- */

// 키워드 보유 여부
function hasKeyword(player, keyword) {
    return player.keywords.includes(keyword);
}


// 여러 키워드 중 하나라도 보유했는지 확인
function hasAnyKeyword(player, keywords) {
    return keywords.some(keyword =>
        hasKeyword(player, keyword)
    );
}


// 여러 키워드 중 몇 개를 보유했는지 확인
function countKeywords(player, keywords) {
    return keywords.filter(keyword =>
        hasKeyword(player, keyword)
    ).length;
}


// 최종 호감도 양방향 평균
function getPairAverageFinal(playerA, playerB) {

    const affectionA =
        playerA.relationships[playerB.id]?.affection ?? 0;

    const affectionB =
        playerB.relationships[playerA.id]?.affection ?? 0;

    return (affectionA + affectionB) / 2;
}


// 초기 관계 유형 확인
function getInitialType(playerA, playerB) {

    return playerA.initialRelationshipTypes?.[playerB.id] ?? null;

}


// 서로 초기 관계가 같은 유형인지 확인
function hasMutualInitialType(playerA, playerB, type) {

    return (
        getInitialType(playerA, playerB) === type &&
        getInitialType(playerB, playerA) === type
    );
}


// 엔딩 배정
function setEnding(player, ending, status) {

    if (player.ending !== null) return false;

    player.ending = ending;
    player.escapeStatus = status;

    return true;
}


/* ----------------------------------------
   2. 함께 장소를 배정받은 상대 찾기
---------------------------------------- */

// 5단계 장소의 상대 찾기
function getFifthStagePartner(player, location) {

    return players.find(other =>
        other.id !== player.id &&
        other.fifthStageLocation === location
    ) ?? null;

}


// 6단계 장소의 상대 찾기
function getSixthStagePartner(player, location) {

    return players.find(other =>
        other.id !== player.id &&
        other.sixthStageLocation === location
    ) ?? null;

}


/* ----------------------------------------
   3. 엔딩 조건 보조 함수
---------------------------------------- */

// 큐피드 조건 확인
function meetsCupidCondition(player) {

    const factory3Partner =
        getSixthStagePartner(player, "factory3");

    const factory2Partner =
        getSixthStagePartner(player, "factory2");


    if (factory3Partner) {

        return (
            (
                hasKeyword(player, "저격?") ||
                hasKeyword(factory3Partner, "저격?")
            ) &&
            player.risk >= 8
        );

    }


    if (factory2Partner) {

        return (
            (
                hasKeyword(player, "저격") ||
                hasKeyword(factory2Partner, "저격")
            ) &&
            player.risk >= 8
        );

    }

    return false;

}


// 관계 엔딩에 사용할 상대 목록
function getRelationshipPartners(player) {

    return players.filter(other =>
        other.id !== player.id &&
        player.relationships[other.id] !== undefined
    );

}


// 상대와 둘 다 탈출에 성공했는지 확인
function bothEscaped(player, other) {

    return (
        player.escapeStatus === "success" &&
        other.escapeStatus === "success"
    );

}


/* ----------------------------------------
   4. 실패 엔딩 판정
---------------------------------------- */

function determineFailureEndings() {

    // ① 큐피드
    // 공장 3타입 또는 2타입

    players.forEach(player => {

        if (meetsCupidCondition(player)) {
            setEnding(player, "큐피드", "failure");
        }

    });


    // ② 상실
    // 공장 3타입에서 상대가 큐피드 엔딩

    players.forEach(player => {

        if (player.ending !== null) return;

        const partner =
            getSixthStagePartner(player, "factory3");

        if (!partner) return;

        if (
            partner.ending === "큐피드" &&
            !meetsCupidCondition(player)
        ) {
            setEnding(player, "상실", "failure");
        }

    });


    // ③ 배신
    // 수영장 2타입의 두 사람 모두 배신 키워드 보유
    // 또는 두 사람의 평균 호감도 40 미만
    // 두 사람 모두 배정 가능해야 함

    const betrayalPair = players.filter(player =>
        player.fifthStageLocation === "swimming2"
    );

    if (betrayalPair.length === 2) {

        const [a, b] = betrayalPair;

        const betrayalCondition =
            (
                hasKeyword(a, "배신") &&
                hasKeyword(b, "배신")
            ) ||
            getPairAverageFinal(a, b) < 40;

        if (
            betrayalCondition &&
            a.ending === null &&
            b.ending === null
        ) {

            setEnding(a, "배신", "failure");
            setEnding(b, "배신", "failure");

        }

    }


    // ④~20. 나머지 실패 엔딩
    // 아래 순서는 사용자가 지정한 우선순위와 동일

    players.forEach(player => {

        if (player.ending !== null) return;


        // ④ 거울 세계
        if (
            hasKeyword(player, "줘려살") &&
            player.risk >= 8
        ) {
            setEnding(player, "거울 세계", "failure");
            return;
        }


        // ⑤ 아이스 브레이킹
        if (
            hasKeyword(player, "구멍") &&
            player.risk >= 8
        ) {
            setEnding(player, "아이스 브레이킹", "failure");
            return;
        }


        // ⑥ 데칼코마니
        if (
            hasKeyword(player, "울림") &&
            player.risk >= 8
        ) {
            setEnding(player, "데칼코마니", "failure");
            return;
        }


        // ⑦ 복장 불량
        if (
            hasKeyword(player, "체육관의 화난 얼굴") &&
            !hasKeyword(player, "체육복") &&
            player.risk >= 8
        ) {
            setEnding(player, "복장 불량", "failure");
            return;
        }


        // ⑧ 폭발
        if (
            hasKeyword(player, "실험") &&
            hasKeyword(player, "라이터") &&
            player.risk >= 8
        ) {
            setEnding(player, "폭발", "failure");
            return;
        }


        // ⑨ 데뷔
        if (
            hasKeyword(player, "합격") &&
            player.risk >= 6 &&
            player.san < 40
        ) {
            setEnding(player, "데뷔", "failure");
            return;
        }


        // ⑩ 이끌림
        if (
            hasAnyKeyword(player, ["노크", "여기야.", "대답"]) &&
            player.risk >= 8 &&
            player.san < 40
        ) {
            setEnding(player, "이끌림", "failure");
            return;
        }


        // ⑪ 포옹
        if (
            player.fifthStageLocation === "swimming3" &&
            !hasKeyword(player, "운명") &&
            player.san < 60
        ) {
            setEnding(player, "포옹", "failure");
            return;
        }


        // ⑫ 영원한 다과회
        if (
            ["church3", "gym1"].includes(player.fifthStageLocation) &&
            hasKeyword(player, "음료") &&
            !hasKeyword(player, "갈증 해소")
        ) {
            setEnding(player, "영원한 다과회", "failure");
            return;
        }


        // ⑬ 무기징역
        if (
            player.thirdStageLocation === "hall5" &&
            player.sup >= 7
        ) {
            setEnding(player, "무기징역", "failure");
            return;
        }


        // ⑭ 살신성인
        if (
            hasKeyword(player, "경고") &&
            hasAnyKeyword(player, ["구조", "구급상자"]) &&
            hasKeyword(player, "손전등")
        ) {
            setEnding(player, "살신성인", "failure");
            return;
        }


        // ⑮ 결단
        if (
            hasKeyword(player, "음료") &&
            !hasKeyword(player, "갈증 해소")
        ) {
            setEnding(player, "결단", "failure");
            return;
        }


        // ⑯ 무기력
        if (player.san < 20) {
            setEnding(player, "무기력", "failure");
            return;
        }


        // ⑰ 길치
        if (
            player.risk >= 10 &&
            player.obs < 6
        ) {
            setEnding(player, "길치", "failure");
            return;
        }


        // ⑱ 빈 껍데기
        if (
            player.risk >= 10 &&
            player.sup < 6
        ) {
            setEnding(player, "빈 껍데기", "failure");
            return;
        }


        // ⑲ 트러블 메이커
        if (player.risk >= 13) {
            setEnding(player, "트러블 메이커", "failure");
            return;
        }


        // ⑳ 다시
        if (player.risk >= 10) {
            setEnding(player, "다시", "failure");
            return;
        }

    });

}


/* ----------------------------------------
   5. 실패 엔딩이 없는 플레이어 탈출 성공 처리
---------------------------------------- */

function determineEscapeStatus() {

    players.forEach(player => {

        if (player.ending !== null) {

            player.escapeStatus = "failure";

        } else {

            player.escapeStatus = "success";

        }

    });

}


/* ----------------------------------------
   6. 성공 엔딩 판정
---------------------------------------- */

function determineSuccessEndings() {

    // 21. 협력
    // 수영장 2타입 두 명 모두 탈출 성공
    // 배신 키워드 보유자 1명 이하
    // 평균 호감도 40 이상

    const cooperationPair = players.filter(player =>
        player.fifthStageLocation === "swimming2"
    );

    if (cooperationPair.length === 2) {

        const [a, b] = cooperationPair;

        const betrayalCount =
            Number(hasKeyword(a, "배신")) +
            Number(hasKeyword(b, "배신"));

        if (
            betrayalCount <= 1 &&
            getPairAverageFinal(a, b) >= 40 &&
            bothEscaped(a, b) &&
            a.ending === null &&
            b.ending === null
        ) {

            setEnding(a, "협력", "success");
            setEnding(b, "협력", "success");

        }

    }


    // 22. 무감각
    // 공장 2타입 상대가 큐피드
    // 본인은 큐피드 조건 미충족

    players.forEach(player => {

        if (player.ending !== null) return;

        const partner =
            getSixthStagePartner(player, "factory2");

        if (!partner) return;

        if (
            partner.ending === "큐피드" &&
            !meetsCupidCondition(player)
        ) {
            setEnding(player, "무감각", "success");
        }

    });


    // 23~40. 나머지 성공 엔딩

    players.forEach(player => {

        if (player.ending !== null) return;

        if (player.escapeStatus !== "success") return;


        const partners = getRelationshipPartners(player);


        // 23. 집행유예
        if (
            player.thirdStageLocation === "hall5" &&
            player.sup < 7
        ) {
            setEnding(player, "집행유예", "success");
            return;
        }


        // 24. 홀로
        // 전체 탐사자 중 성공자가 한 명뿐인 경우

        const successfulCount = players.filter(other =>
            other.escapeStatus === "success"
        ).length;

        if (
            hasKeyword(player, "통로") &&
            successfulCount === 1
        ) {
            setEnding(player, "홀로", "success");
            return;
        }


        // 25. SOS
        if (
            hasKeyword(player, "기계") &&
            player.obs >= 11
        ) {
            setEnding(player, "SOS", "success");
            return;
        }


        // 26. 완벽주의자
        if (
            player.obs >= 7 &&
            player.sup >= 5 &&
            player.san >= 70
        ) {
            setEnding(player, "완벽주의자", "success");
            return;
        }


        // 27. 미로찾기
        if (
            hasAnyKeyword(player, ["경로", "지도", "비상구"]) &&
            player.obs >= 8
        ) {
            setEnding(player, "미로찾기", "success");
            return;
        }


        // 28. 분위기 메이커
        if (
            countKeywords(player, [
                "장난",
                "가위바위보",
                "공중 부양",
                "버튼",
                "골!",
                "슬라임",
                "컨베이어 벨트"
            ]) >= 3 &&
            player.san >= 60
        ) {
            setEnding(player, "분위기 메이커", "success");
            return;
        }


        // 29. 러브레터
        // 짝사랑 상대 중 조건을 충족하는 사람이 있는지 확인

        const loveLetterPartner = partners.find(other =>

            getInitialType(player, other) === "짝사랑" &&
            getPairAverageFinal(player, other) >= 60 &&
            bothEscaped(player, other) &&
            player.san >= 70

        );

        if (loveLetterPartner) {
            setEnding(player, "러브레터", "success");
            return;
        }


        // 30. 전하지 못한 진심
        // 러브레터 조건을 충족하지 못한 짝사랑 관계

        const unspokenPartner = partners.find(other =>

            getInitialType(player, other) === "짝사랑" &&
            player.san >= 70

        );

        if (unspokenPartner) {
            setEnding(player, "전하지 못한 진심", "success");
            return;
        }


        // 31. 이별
        // 초기 관계가 양쪽 모두 연인
        // 두 사람 모두 성공
        // 평균 호감도 60 미만

        const breakupPartner = partners.find(other =>

            hasMutualInitialType(player, other, "연인") &&
            bothEscaped(player, other) &&
            getPairAverageFinal(player, other) < 60

        );

        if (breakupPartner) {
            setEnding(player, "이별", "success");
            return;
        }


        // 32. 사별
        // 초기 관계가 양쪽 모두 연인
        // 상대 실패, 본인 성공
        // 평균 호감도 60 이상
        // 상실 조건 미충족

        const bereavementPartner = partners.find(other =>

            hasMutualInitialType(player, other, "연인") &&
            player.escapeStatus === "success" &&
            other.escapeStatus === "failure" &&
            other.ending !== "큐피드" &&
            getPairAverageFinal(player, other) >= 60

        );

        if (bereavementPartner) {
            setEnding(player, "사별", "success");
            return;
        }


        // 33. 절연
        // 상대를 향한 초기 관계가 친구
        // 최종 호감도 30 미만
        // 두 사람 모두 성공

        const severancePartner = partners.find(other =>

            getInitialType(player, other) === "친구" &&
            (player.relationships[other.id]?.affection ?? 0) < 30 &&
            bothEscaped(player, other) &&
            player.san >= 70

        );

        if (severancePartner) {
            setEnding(player, "절연", "success");
            return;
        }


        // 34. 절친
        // 양쪽 모두 초기 관계가 친구
        // 평균 호감도 60 이상
        // 두 사람 모두 성공

        const bestFriendPartner = partners.find(other =>

            hasMutualInitialType(player, other, "친구") &&
            getPairAverageFinal(player, other) >= 60 &&
            bothEscaped(player, other) &&
            player.san >= 70

        );

        if (bestFriendPartner) {
            setEnding(player, "절친", "success");
            return;
        }


        // 35. 새친구
        // 상대를 향한 초기 관계가 지인
        // 최종 호감도 50 이상
        // 두 사람 모두 성공

        const newFriendPartner = partners.find(other =>

            getInitialType(player, other) === "지인" &&
            (player.relationships[other.id]?.affection ?? 0) >= 50 &&
            bothEscaped(player, other) &&
            player.san >= 70

        );

        if (newFriendPartner) {
            setEnding(player, "새친구", "success");
            return;
        }


        // 36. 기념품
        if (player.sup >= 7) {
            setEnding(player, "기념품", "success");
            return;
        }


        // 37. 공수레공수거
        if (player.sup === 0) {
            setEnding(player, "공수레공수거", "success");
            return;
        }


        // 38. 공허
        if (player.san < 40) {
            setEnding(player, "공허", "success");
            return;
        }


        // 39. 집으로
        if (player.san < 70) {
            setEnding(player, "집으로", "success");
            return;
        }


        // 40. 추억
        if (player.san >= 70) {
            setEnding(player, "추억", "success");
            return;
        }

    });

}


/* ----------------------------------------
   7. 전체 엔딩 판정 실행
---------------------------------------- */

function determineAllEndings() {

    // 기존 엔딩 정보 초기화
    players.forEach(player => {

        player.ending = null;
        player.escapeStatus = null;

    });


    // 1단계: 실패 엔딩 판정
    determineFailureEndings();


    // 2단계: 실패 엔딩이 없는 사람은 탈출 성공
    determineEscapeStatus();


    // 3단계: 성공 엔딩 판정
    determineSuccessEndings();


    // 최종 결과 반환
    return players.map(player => ({

        id: player.id,
        name: player.name,
        escapeStatus: player.escapeStatus,
        ending: player.ending

    }));

}


/* =================================
PART 13. 탐사자 등록 및 관계도 시스템
================================= */

// 화면 요소
const startScreen = document.getElementById("start-screen");
const gameScreen = document.getElementById("game-screen");

const playerCountSelect = document.getElementById("player-count");
const nameInputs = document.getElementById("name-inputs");
const startButton = document.getElementById("start-button");


// 관계 설정 대상
let selectedRelationship = null;


// 이름 입력 단계에서 임시로 저장할 관계
let relationshipDraft = {};


// =================================
// 관계도 배치 정보
// =================================

function getRelationshipMapConfig(count) {

    if (count === 2) {
        return {
            width: 600,
            height: 500,
            nodes: [
                { x: 100, y: 250 },
                { x: 500, y: 250 }
            ]
        };
    }

    if (count === 3) {
        return {
            width: 600,
            height: 500,
            nodes: [
                { x: 300, y: 65 },
                { x: 95, y: 405 },
                { x: 505, y: 405 }
            ]
        };
    }

    return {
        width: 600,
        height: 500,
        nodes: [
            { x: 90, y: 80 },
            { x: 510, y: 80 },
            { x: 90, y: 420 },
            { x: 510, y: 420 }
        ]
    };
}


// =================================
// 관계 임시 데이터 초기화
// =================================

function resetRelationshipDraft(count) {

    const previousDraft = relationshipDraft;

    relationshipDraft = {};

    for (let i = 0; i < count; i++) {

        relationshipDraft[i] = {};

        for (let j = 0; j < count; j++) {

            if (i === j) continue;

            relationshipDraft[i][j] =
                previousDraft[i]?.[j] || "지인";
        }
    }
}


// =================================
// 직선 화살표 계산
// =================================

function getArrowGeometry(
    startNode,
    endNode,
    offset,
    markerPosition,
    nodeRadius
) {

    const dx = endNode.x - startNode.x;
    const dy = endNode.y - startNode.y;

    const distance = Math.sqrt(dx * dx + dy * dy);

    const ux = dx / distance;
    const uy = dy / distance;

    const px = -uy;
    const py = ux;

    const arrowInset = nodeRadius;

    const start = {
        x: startNode.x + ux * arrowInset + px * offset,
        y: startNode.y + uy * arrowInset + py * offset
    };

    const end = {
        x: endNode.x - ux * arrowInset + px * offset,
        y: endNode.y - uy * arrowInset + py * offset
    };

    const dot = {
        x: start.x + (end.x - start.x) * markerPosition,
        y: start.y + (end.y - start.y) * markerPosition
    };

    return {
        start,
        end,
        dot
    };
}


// =================================
// 관계 설정 원 색상
// =================================

function getRelationshipColor(from, to) {

    const type =
        relationshipDraft[from]?.[to] || "지인";

    return RELATIONSHIP_COLORS[type];
}


// =================================
// 관계도 SVG 생성
// =================================

function createRelationshipSVG(count, config, map) {

    const svgNS = "http://www.w3.org/2000/svg";

    const svg = document.createElementNS(svgNS, "svg");

    svg.setAttribute("class", "relationship-svg");

    svg.setAttribute(
        "viewBox",
        `0 0 ${config.width} ${config.height}`
    );

    const defs = document.createElementNS(svgNS, "defs");

    const marker = document.createElementNS(svgNS, "marker");

    marker.setAttribute("id", "relationship-arrowhead");
    marker.setAttribute("markerWidth", "6");
    marker.setAttribute("markerHeight", "6");
    marker.setAttribute("refX", "5");
    marker.setAttribute("refY", "3");
    marker.setAttribute("orient", "auto");
    marker.setAttribute("markerUnits", "strokeWidth");

    const markerPath = document.createElementNS(svgNS, "path");

    markerPath.setAttribute("d", "M0,0 L5,3 L0,6");
    markerPath.setAttribute("fill", "none");
    markerPath.setAttribute("stroke", "var(--accent)");
    markerPath.setAttribute("stroke-width", "1.2");

    marker.appendChild(markerPath);
    defs.appendChild(marker);
    svg.appendChild(defs);

    const mapWidth = map.clientWidth;

    const nodeElement = map.querySelector(".relationship-node");

    const nodeSize = nodeElement
        ? nodeElement.getBoundingClientRect().width
        : 86;

    const scale = mapWidth / config.width;

    const nodeRadius = (nodeSize / 2 + 5) / scale;

    for (let i = 0; i < count; i++) {

        for (let j = i + 1; j < count; j++) {

            const nodeA = config.nodes[i];
            const nodeB = config.nodes[j];

            const isDiagonal =
                nodeA.x !== nodeB.x &&
                nodeA.y !== nodeB.y;

            const markerPosition =
                count === 4 && isDiagonal ? 0.25 : 0.5;

            const offset = isDiagonal ? 12 : 18;

            const forward = getArrowGeometry(
                nodeA,
                nodeB,
                offset,
                markerPosition,
                nodeRadius
            );

            const backward = getArrowGeometry(
                nodeB,
                nodeA,
                offset,
                markerPosition,
                nodeRadius
            );

            const arrows = [
                { from: i, to: j, geometry: forward },
                { from: j, to: i, geometry: backward }
            ];

            arrows.forEach(arrow => {

                const geometry = arrow.geometry;

                const path = document.createElementNS(
                    svgNS,
                    "path"
                );

                path.setAttribute(
                    "d",
                    `M ${geometry.start.x} ${geometry.start.y} L ${geometry.end.x} ${geometry.end.y}`
                );

                path.setAttribute("class", "relationship-path");

                path.setAttribute(
                    "marker-end",
                    "url(#relationship-arrowhead)"
                );

                svg.appendChild(path);

                const dot = document.createElementNS(
                    svgNS,
                    "circle"
                );

                dot.setAttribute("cx", geometry.dot.x);
                dot.setAttribute("cy", geometry.dot.y);
                dot.setAttribute("r", "12");
                dot.setAttribute("class", "relationship-dot");

                dot.setAttribute(
                    "fill",
                    getRelationshipColor(arrow.from, arrow.to)
                );

                dot.dataset.from = arrow.from;
                dot.dataset.to = arrow.to;

                dot.setAttribute(
                    "aria-label",
                    `탐사자 ${arrow.from + 1}이 탐사자 ${arrow.to + 1}을 생각하는 관계 설정`
                );

                dot.setAttribute("role", "button");
                dot.setAttribute("tabindex", "0");

                svg.appendChild(dot);
            });
        }
    }

    return svg;
}


// =================================
// 관계 선택 팝업 생성
// =================================

function createRelationshipModal() {

    if (document.getElementById("relationship-modal")) {
        return;
    }

    const modal = document.createElement("div");

    modal.className = "relationship-modal hidden";
    modal.id = "relationship-modal";

    const box = document.createElement("div");

    box.className = "relationship-modal-box";

    const title = document.createElement("h3");

    title.className = "relationship-modal-title";
    title.textContent = "관계 설정";

    const description = document.createElement("p");

    description.className = "relationship-modal-description";
    description.id = "relationship-modal-description";
    description.textContent = "서로의 관계를 선택하세요.";

    box.appendChild(title);
    box.appendChild(description);

    Object.keys(RELATIONSHIP_TYPES).forEach(type => {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "relationship-option";

        const dot = document.createElement("span");

        dot.className = "relationship-option-dot";
        dot.style.background = RELATIONSHIP_COLORS[type];

        const text = document.createElement("span");

        text.textContent = type;

        button.appendChild(dot);
        button.appendChild(text);

        
        button.addEventListener("click", () => {

          if (!selectedRelationship) return;

          const { from, to } = selectedRelationship;

          // 선택한 방향의 관계 저장
          relationshipDraft[from][to] = type;

          // 연인은 반드시 양방향으로 설정
          if (type === "연인") {

              relationshipDraft[to][from] = "연인";

          } else if (relationshipDraft[to][from] === "연인") {

              // 상대방이 연인이었다면 연인 관계 해제
              relationshipDraft[to][from] = "지인";
          }

          updateRelationshipDots();

          closeRelationshipModal();
        });


        box.appendChild(button);
    });

    const closeButton = document.createElement("button");

    closeButton.type = "button";
    closeButton.className = "relationship-close";
    closeButton.textContent = "닫기";

    closeButton.addEventListener(
        "click",
        closeRelationshipModal
    );

    box.appendChild(closeButton);
    modal.appendChild(box);

    modal.addEventListener("click", event => {

        if (event.target === modal) {
            closeRelationshipModal();
        }
    });

    document.body.appendChild(modal);
}


// =================================
// 관계 선택 팝업 열기
// =================================

function openRelationshipModal(from, to) {

    const modal = document.getElementById("relationship-modal");

    if (!modal) return;

    selectedRelationship = { from, to };

    const nameFields = nameInputs.querySelectorAll(
        ".relationship-node textarea"
    );

    const fromName =
        nameFields[from]?.value.trim() || `탐사자 ${from + 1}`;

    const toName =
        nameFields[to]?.value.trim() || `탐사자 ${to + 1}`;

    const description = document.getElementById(
        "relationship-modal-description"
    );

    description.textContent = `${fromName} → ${toName}`;

    modal.classList.remove("hidden");
}


// =================================
// 관계 선택 팝업 닫기
// =================================

function closeRelationshipModal() {

    const modal = document.getElementById("relationship-modal");

    if (modal) {
        modal.classList.add("hidden");
    }

    selectedRelationship = null;
}


// =================================
// 관계 설정 원 색상 갱신
// =================================

function updateRelationshipDots() {

    const dots = nameInputs.querySelectorAll(".relationship-dot");

    dots.forEach(dot => {

        const from = Number(dot.dataset.from);
        const to = Number(dot.dataset.to);

        dot.setAttribute(
            "fill",
            getRelationshipColor(from, to)
        );
    });
}


// =================================
// 이름 글자 크기 자동 조절
// =================================

function adjustNameFontSize(textarea) {

    const length = textarea.value.length;

    let fontSize;

    if (window.innerWidth <= 600) {

        fontSize =
            length <= 5 ? 14 :
            length <= 8 ? 12 :
            10;

    } else {

        fontSize =
            length <= 5 ? 16 :
            length <= 8 ? 14 :
            12;
    }

    textarea.style.fontSize = `${fontSize}px`;
}


// =================================
// 이름 입력창 높이 자동 조절
// =================================

function adjustNameTextareaHeight(textarea) {

    const style = window.getComputedStyle(textarea);

    const lineHeight = parseFloat(style.lineHeight) || 18;

    const maxHeight = lineHeight * 4;

    textarea.style.height = "auto";

    const newHeight = Math.min(
        textarea.scrollHeight,
        maxHeight
    );

    textarea.style.height = `${newHeight}px`;
}


// =================================
// 관계도 이름 입력창 생성
// =================================

function createRelationshipNodes(count, config, map) {

    config.nodes.forEach((position, index) => {

        const node = document.createElement("div");

        node.className = "relationship-node";

        node.style.left =
            `${position.x / config.width * 100}%`;

        node.style.top =
            `${position.y / config.height * 100}%`;

        const inner = document.createElement("div");

        inner.className = "relationship-node-inner";

        const textarea = document.createElement("textarea");

        textarea.id = `player-name-${index}`;
        textarea.placeholder = `이름 ${index + 1}`;
        textarea.maxLength = 12;
        textarea.rows = 2;
        textarea.autocomplete = "off";
        textarea.spellcheck = false;

        textarea.addEventListener("input", () => {

            adjustNameFontSize(textarea);
            adjustNameTextareaHeight(textarea);
        });

        textarea.addEventListener("keydown", event => {

            if (event.key === "Enter") {
                event.preventDefault();
            }
        });

        adjustNameFontSize(textarea);
        adjustNameTextareaHeight(textarea);

        inner.appendChild(textarea);
        node.appendChild(inner);
        map.appendChild(node);
    });
}


// =================================
// 탐사자 이름 및 관계 입력창 생성
// =================================

function renderNameInputs() {

    const count = Number(playerCountSelect.value);

    nameInputs.innerHTML = "";

    resetRelationshipDraft(count);

    const section = document.createElement("div");

    section.className = "relationship-section";

    const heading = document.createElement("p");

    heading.className = "relationship-heading";
    heading.textContent = "탐사자 이름 및 초기 관계";

    const description = document.createElement("p");

    description.className = "relationship-description";

    description.textContent =
        "이름을 입력하고 화살표 위의 원을 눌러 관계를 설정하세요.";

    section.appendChild(heading);
    section.appendChild(description);

    const config = getRelationshipMapConfig(count);

    const map = document.createElement("div");

    map.className =
        `relationship-map map-${count === 2 ? "two" : count === 3 ? "three" : "four"}`;

    createRelationshipNodes(count, config, map);

    section.appendChild(map);
    nameInputs.appendChild(section);

    const svg = createRelationshipSVG(count, config, map);

    map.insertBefore(svg, map.firstChild);

    createRelationshipModal();

    // 관계 설정 원 클릭
    map.addEventListener("click", event => {

        const dot = event.target.closest(".relationship-dot");

        if (!dot) return;

        openRelationshipModal(
            Number(dot.dataset.from),
            Number(dot.dataset.to)
        );
    });

    // 키보드로도 관계 설정 가능
    map.addEventListener("keydown", event => {

        if (event.key !== "Enter" && event.key !== " ") {
            return;
        }

        const dot = event.target.closest(".relationship-dot");

        if (!dot) return;

        event.preventDefault();

        openRelationshipModal(
            Number(dot.dataset.from),
            Number(dot.dataset.to)
        );
    });
}


// =================================
// 탐사자 등록
// =================================

function registerPlayers() {

    const nameFields = nameInputs.querySelectorAll(
        ".relationship-node textarea"
    );

    const names = Array.from(nameFields).map(input =>
        input.value.trim()
    );

    if (names.some(name => name.length === 0)) {
        alert("모든 탐사자의 이름을 입력하세요.");
        return false;
    }

    if (new Set(names).size !== names.length) {
        alert("탐사자의 이름은 서로 달라야 합니다.");
        return false;
    }

    // 기존 PART 1의 탐사자 생성 함수 사용
    players = names.map((name, index) =>
        createPlayer(name, index)
    );

    // 기존 PART 1의 기본 관계 초기화
    initializeRelationships();

    // 입력 단계에서 설정한 양방향 관계 적용
    for (let i = 0; i < players.length; i++) {

        for (let j = 0; j < players.length; j++) {

            if (i === j) continue;

            const type =
                relationshipDraft[i]?.[j] || "지인";

            setRelationship(
                players[i],
                players[j],
                type
            );
        }
    }

    currentStage = 1;

    return true;
}


// =================================
// 화면 전환
// =================================

function showScreen(screen) {

    // 화면을 전환하기 전에 진행 중인 효과 정리
    clearVisualEffects();

    document.getElementById("start-screen").classList.add("hidden");
    document.getElementById("game-screen").classList.add("hidden");
    document.getElementById("result-screen").classList.add("hidden");
    document.getElementById("complete-screen").classList.add("hidden");
    document.getElementById("game-screen").classList.remove("handprint-background-blur");

    screen.classList.remove("hidden");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}


// =================================
// 시작 화면 이벤트 연결
// =================================

function initializeStartScreen() {

    playerCountSelect.addEventListener(
        "change",
        renderNameInputs
    );

    startButton.addEventListener("click", () => {

        if (!registerPlayers()) return;

        showScreen(gameScreen);

        // 탐사 화면 출력 함수가 존재할 때만 실행
        if (typeof renderCurrentStage === "function") {
            renderCurrentStage();
        }
    });

    renderNameInputs();
}


// =================================
// 최초 실행
// =================================

document.addEventListener("DOMContentLoaded", () => {

    initializeStartScreen();

});


/* ==========================================
PART 14. 탐사 화면 및 선택지 시스템
========================================== */


/* =================================
1. 화면 요소 연결
================================= */

const stageNumber = document.getElementById("stage-number");
const stageTitle = document.getElementById("stage-title");
const stageDescription = document.getElementById("stage-description");

const explorerGroups = document.getElementById("explorer-groups");

const selectionStatus = document.getElementById("selection-status");
const continueButton = document.getElementById("continue-button");


/* =================================
2. 장소 이름 가져오기
================================= */

function getDisplayLocationName(location) {

    if (currentStage === 1 || currentStage === 2) {
        return stages[currentStage].name;
    }

    if (currentStage === 3) {
        return thirdStageChoices[location]?.name;
    }

    if (currentStage === 4) {
        return fourthStageChoices[location]?.name;
    }

    if (currentStage === 5) {
        return fifthStageChoices[location]?.name;
    }

    if (currentStage === 6) {
        return sixthStageChoices[location]?.name;
    }

    if (currentStage === 7) {
        return "노란 통로";
    }

    if (currentStage === 8) {
        return "문";
    }

    return "";
}


/* =================================
3. 선택지 테이블 생성
================================= */

function createChoiceTable(groupPlayers, choices) {

    const table = document.createElement("table");

    table.className = "choice-table";


    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");


    const numberHeader = document.createElement("th");

    numberHeader.className = "number";
    numberHeader.textContent = "NO.";

    headerRow.appendChild(numberHeader);


    const actionHeader = document.createElement("th");

    actionHeader.className = "action";
    actionHeader.textContent = "선택지";

    headerRow.appendChild(actionHeader);


    groupPlayers.forEach(player => {

        const th = document.createElement("th");

        th.className = "explorer-check";
        th.textContent = player.name;

        headerRow.appendChild(th);

    });


    thead.appendChild(headerRow);
    table.appendChild(thead);


    const tbody = document.createElement("tbody");


    choices.forEach((choice, choiceIndex) => {

        const row = document.createElement("tr");


        // 번호

        const numberCell = document.createElement("td");

        numberCell.className = "number";
        numberCell.textContent =
            String(choiceIndex + 1).padStart(2, "0");

        row.appendChild(numberCell);


        // 선택지 문구

        const actionCell = document.createElement("td");

        actionCell.className = "action";
        actionCell.textContent = choice.text;

        row.appendChild(actionCell);


        // 탐사자별 체크박스

        let selectedCount = 0;


        groupPlayers.forEach(player => {

            const playerIndex = players.indexOf(player);

            const checkCell = document.createElement("td");

            checkCell.className = "check";


            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";

            checkbox.dataset.playerIndex = playerIndex;
            checkbox.dataset.choiceIndex = choiceIndex;


            checkbox.checked =
                player.selections[currentStage].includes(choiceIndex);


            if (checkbox.checked) {
                selectedCount++;
            }


            checkCell.appendChild(checkbox);
            row.appendChild(checkCell);

        });


        if (selectedCount > 0) {
            row.classList.add("selected");
        }


        tbody.appendChild(row);

    });


    table.appendChild(tbody);

    return table;

}


/* =================================
4. 같은 장소의 탐사자끼리 그룹화
================================= */

function groupPlayersByLocation(stageInfo) {

    const groups = new Map();


    stageInfo.players.forEach(playerInfo => {

        const location = playerInfo.location;


        if (!groups.has(location)) {

            groups.set(location, {
                location: location,
                name: getDisplayLocationName(location),
                players: [],
                choices: playerInfo.choices
            });

        }


        const player = players.find(
            player => player.id === playerInfo.id
        );


        if (player) {
            groups.get(location).players.push(player);
        }

    });


    return Array.from(groups.values());

}


/* =================================
5. 탐사 화면 출력
================================= */



function renderStage() {

    const info = getCurrentStageInfo();

    // 단계 정보
    stageNumber.textContent =
        `EXPLORATION / STAGE ${info.stage}`;

    stageTitle.textContent =
        `탐사 ${currentStage}단계`;

    stageDescription.textContent =
        "탐사자의 행동을 기록해주시기 바랍니다..";

    // 기존 선택지 제거
    explorerGroups.innerHTML = "";

    // 장소별 그룹 생성
    const groups = groupPlayersByLocation(info);

    groups.forEach(group => {

        // 장소 이름 표시
        if (group.name) {

            const locationHeading = document.createElement("h2");

            locationHeading.textContent = group.name;

            explorerGroups.appendChild(locationHeading);

        }

        // 장소 설명 표시
        if (group.players.length > 0) {

            const description = document.createElement("p");

            description.className = "location-description";

            description.textContent = getStageDescription(
                group.players[0],
                currentStage
            );

            explorerGroups.appendChild(description);

        }

        // 선택지 테이블 표시
        const table = createChoiceTable(
    group.players,
    group.choices
);

// 장소 정보 저장
table.dataset.location = group.location;

// 6단계 노란 복도 2타입만 주변 배경을 어둡게 표시
explorerGroups.appendChild(table);

    });

    updateSelectionStatus();

}



/* =================================
6. 선택 개수 및 다음 단계 버튼 관리
================================= */


function updateSelectionStatus() {

    const counts = players.map(player =>
        getSelectionCount(player, currentStage)
    );

    selectionStatus.textContent =
        "2개에서 5개의 행동을 선택해주세요.";

    const allReady = counts.every(count =>
        count >= MIN_SELECTIONS &&
        count <= MAX_SELECTIONS
    );

    continueButton.disabled = !allReady;

}




/* ==========================================
   시각 효과 시스템
========================================== */

// 같은 종류의 효과가 실행 중이면 중복 실행하지 않음
const activeVisualEffects = new Set();

// 효과별 잠금 해제 타이머
const visualEffectTimers = {};


/* ==========================================
   1. 효과 잠금 및 실행 관리
========================================== */

function runVisualEffect(kind, duration, callback) {

    // 같은 종류의 효과가 이미 실행 중이면 무시
    if (activeVisualEffects.has(kind)) {
        return;
    }

    activeVisualEffects.add(kind);

    callback();

    visualEffectTimers[kind] = setTimeout(() => {
        activeVisualEffects.delete(kind);
        delete visualEffectTimers[kind];
    }, duration);
}


/* ==========================================
   2. 화면 효과 요소 생성
========================================== */

function createVisualOverlay(className) {

    const overlay = document.createElement("div");

    overlay.className = className;
    overlay.setAttribute("aria-hidden", "true");

    document.body.appendChild(overlay);

    return overlay;
}


/* ==========================================
   화면 전환 시 시각 효과 정리
========================================== */

function clearVisualEffects() {

    // 실행 중인 모든 효과 타이머 취소
    Object.values(visualEffectTimers).forEach(timer => {
        clearTimeout(timer);
    });

    // 타이머 목록 초기화
    Object.keys(visualEffectTimers).forEach(kind => {
        delete visualEffectTimers[kind];
    });

    // 효과 잠금 초기화
    activeVisualEffects.clear();

    // 화면에 남은 시각 효과 제거
    document.querySelectorAll(
        ".visual-whisper, " +
        ".visual-spotlight, " +
        ".visual-local-flash, " +
        ".visual-white-flash, " +
        ".visual-handprint"
    ).forEach(element => {
        element.remove();
    });

    // 탐사 화면의 효과 클래스 제거
    const game = document.getElementById("game-screen");

    game.classList.remove(
        "visual-blur",
        "visual-mirror"
    );
}



/* ==========================================
   3. 희미한 목소리 텍스트
========================================== */


function showWhisper(text, checkbox, mirrored = false) {

    runVisualEffect("whisper", 3700, () => {

        const area = document.getElementById("explorer-groups");
        const rect = area.getBoundingClientRect();

        const whisper = createVisualOverlay("visual-whisper");

        whisper.textContent = text;

        // 탐사 화면 영역 안에서 무작위 위치 지정
        const padding = 35;

        const randomX =
            rect.left + padding +
            Math.random() * Math.max(0, rect.width - padding * 2);

        const randomY =
            rect.top + padding +
            Math.random() * Math.max(0, rect.height - padding * 2);

        whisper.style.left = `${randomX}px`;
        whisper.style.top = `${randomY}px`;

        if (mirrored) {
            whisper.classList.add("whisper-mirrored");
        }

        setTimeout(() => {
            whisper.remove();
        }, 3700);

    });

}



/* ==========================================
   4. 일시적인 화면 흐림
========================================== */

function showBlurEffect() {

    runVisualEffect("blur", 2700, () => {

        const screen = document.getElementById("game-screen");

        screen.classList.add("visual-blur");

        setTimeout(() => {
            screen.classList.remove("visual-blur");
        }, 2700);

    });

}


/* ==========================================
   5. 일시적인 좌우 반전
========================================== */

function showMirrorEffect() {

    runVisualEffect("mirror", 2700, () => {

        const screen = document.getElementById("game-screen");

        screen.classList.add("visual-mirror");

        setTimeout(() => {
            screen.classList.remove("visual-mirror");
        }, 2700);

    });

}


/* ==========================================
   6. 주변을 제외한 화면 어둡게 만들기
========================================== */

function showSpotlightEffect(checkbox) {

    runVisualEffect("spotlight", 3300, () => {

        const rect = checkbox.getBoundingClientRect();

        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;

        const spotlight = createVisualOverlay(
            "visual-spotlight"
        );

        spotlight.style.setProperty("--spot-x", `${x}px`);
        spotlight.style.setProperty("--spot-y", `${y}px`);

        setTimeout(() => {
            spotlight.remove();
        }, 3300);

    });

}


/* ==========================================
   7. 체크박스 주변 빛 번쩍임
========================================== */

function showLocalFlash() {

    runVisualEffect("local-flash", 900, () => {

        const rect = checkbox.getBoundingClientRect();

        const flash = createVisualOverlay("visual-local-flash");

        flash.style.left =
            `${rect.left + rect.width / 2}px`;

        flash.style.top =
            `${rect.top + rect.height / 2}px`;

        setTimeout(() => {
            flash.remove();
        }, 900);

    });

}


/* ==========================================
   8. 순간적인 흰 화면
========================================== */

function showWhiteFlash() {

    runVisualEffect("white-flash", 1500, () => {

        const flash = createVisualOverlay("visual-white-flash");

        setTimeout(() => {
            flash.remove();
        }, 1500);

    });

}


/* ==========================================
   9. 유리창 손자국
========================================== */


function showHandprintEffect() {
  runVisualEffect("handprint", 4500, () => {
    const game = document.getElementById("game-screen");
    game.classList.add("handprint-background-blur");

    const handprint = document.createElement("div");
    handprint.className = "visual-handprint";

    const image = document.createElement("img");
    image.src = "./image_54f1a1bd.png";
    image.alt = "";
    image.setAttribute("aria-hidden", "true");

    handprint.appendChild(image);
    document.body.appendChild(handprint);

    setTimeout(() => {
      handprint.remove();
      game.classList.remove("handprint-background-blur");
    }, 4500);
  });
}



/* ==========================================
   10. 선택지별 시각 효과 판정
========================================== */

function triggerChoiceVisualEffect(player, choiceIndex, checkbox) {

    const stage = currentStage;

    const location = getLocation(player, stage);

    const choices = getChoices(player, stage);

    const selectedChoice = choices[choiceIndex];

    if (!selectedChoice) return;

    const text = selectedChoice.text;


    // 1단계
    if (stage === 1) {

        if (text === "일행의 이름을 큰 소리로 불렀다.") {
            showWhisper("난 괜찮아.", checkbox);
        }

        if (text === "눈앞의 모든 것에 위화감이 들었다.") {
            showBlurEffect();
        }

        return;
    }


    // 2단계
    if (stage === 2) {

        if (text === "아무도 없냐며 외쳤다.") {
            showWhisper("여기야.", checkbox);
        }

        return;
    }


    // 3단계
    if (stage === 3) {

        if (location === "hall6") {

            if (text === "끝없이 반사되는 풍경에 속이 울렁거렸다.") {
                showBlurEffect();
            }

            if (
                text === "거울 속 내 표정이 달라 보였다." ||
                text === "거울 속 일행이 하나 더 보였다."
            ) {
                showMirrorEffect();
            }

            if (text === "어디선가 목소리가 들렸다.") {
                showWhisper("살려줘...", checkbox, true);
            }

        }


        if (location === "hall7") {

            if (text === "끝이 보이지 않는 어두운 구멍을 발견했다.") {
                showSpotlightEffect(checkbox);
            }

        }

        return;
    }


    // 4단계
    if (stage === 4) {

        if (
            location === "lighthouse1" ||
            location === "lighthouse2"
        ) {

            if (text === "유리창에 손을 대어보았다.") {
                showHandprintEffect();
            }

        }


        if (location === "factory1") {

            if (text === "수상한 냄새에 집중해보았다.") {
                showBlurEffect();
            }

            if (text === "라이터를 주워 켜보았다.") {
                showSpotlightEffect(checkbox);
            }

        }

        return;
    }


    // 5단계
    if (stage === 5) {

        if (location === "church3") {

            if (text === "찻잔에 든 물을 마셨다.") {
                showBlurEffect();
            }

        }


        if (location === "power2") {

            if (text === "어디선가 셔터음이 들렸다.") {
                showwhiteFlash();
            }

            if (text === "CCTV 하나를 떼어내 챙겼다.") {
                showBlurEffect();
            }

            if (text === "꽤나 가까운 곳에서 굉음이 들렸다.") {
                showWhiteFlash();
            }

        }


        if (location === "gym1") {

            if (text === "물이 남아있는 물병을 주웠다.") {
                showBlurEffect();
            }

            if (text === "순간적으로 일행의 얼굴이 일그러져 보였다.") {
                showMirrorEffect();
            }

        }


        if (location === "hall3") {

            if (text === "아무도 없냐며 외쳤다.") {
                showWhisper("어서 가!", checkbox);
            }

        }

        return;
    }


    // 6단계
    if (stage === 6) {

        if (location === "swimming1") {

            if (text === "저 멀리 알 수 없는 통로가 보였다.") {
                showSpotlightEffect(checkbox);
            }

        }


        if (location === "hall2") {

            if (text === "희미하게 흔들리는 불빛이 보였다.") {
                showwhiteFlash();
            }

            if (text === "아무도 없냐며 외쳤다.") {
                showWhisper("여기야.", checkbox);
            }

        }


        if (location === "library1" || location === "library2") {

            if (text === "아무도 없냐며 외쳤다.") {
                showWhisper("여기야.", checkbox);
            }

        }


        if (location === "library2") {

            if (text === "시험삼아 깡통 속 액체를 마셔보았다.") {
                showBlurEffect();
            }

        }


        if (location === "power1") {

            if (text === "꽤나 가까운 곳에서 굉음이 들렸다.") {
                showWhiteFlash();
            }

            if (text === "아무 버튼이나 눌러보았다.") {
                showSpotlightEffect(checkbox);
            }

        }

        return;
    }

}


/* ==========================================
   11. 선택지 체크박스 이벤트
========================================== */


function triggerChoiceSoundEffect(player, choiceIndex) {

    const stage = currentStage;
    const location = getLocation(player, stage);
    const choices = getChoices(player, stage);
    const selectedChoice = choices[choiceIndex];

    if (!selectedChoice) return;

    const text = selectedChoice.text;

    const soundMap = [

        // 1단계
        { stage: 1, text: "벽을 두드려 보았다.", file: "노크.mp3" },

        // 2단계
        { stage: 2, text: "일행에게 장난을 걸어 분위기를 풀어보았다.", file: "웃음.mp3" },
        { stage: 2, text: "어디선가 폭발음이 들렸다.", file: "폭발.mp3" },

        // 3단계
        { stage: 3, location: "hall6", text: "거울을 깨 적당한 크기의 파편을 챙겼다.", file: "유리.mp3" },
        { stage: 3, location: "hall7", text: "웃는 얼굴과 눈이 마주쳤다.", file: "웃음.mp3" },
        { stage: 3, location: "hall7", text: "어디선가 종소리가 울렸다.", file: "학교종.mp3" },

        // 4단계
        { stage: 4, location: "hall1", text: "거칠고 불안정한 숨소리를 따라갔다.", file: "숨.mp3" },
        { stage: 4, location: "hall5", text: "소리를 가만히 분석해보았다.", file: "법봉.mp3" },
        { stage: 4, location: "hall4", text: "큰 소리로 그림에게 말을 걸어보았다.", file: "쿵.mp3" },
        { stage: 4, location: "hall4", text: "크게 외쳐 소리가 울리는 정도를 파악했다.", file: "쿵.mp3" },

        { stage: 4, location: "lighthouse1", text: "등을 깨 적당한 크기의 파편을 챙겼다.", file: "유리.mp3" },
        { stage: 4, location: "lighthouse2", text: "등을 깨 적당한 크기의 파편을 챙겼다.", file: "유리.mp3" },
        { stage: 4, location: "lighthouse1", text: "기계장치를 만져보았다.", file: "버튼.mp3" },
        { stage: 4, location: "lighthouse2", text: "기계장치를 만져보았다.", file: "버튼.mp3" },

        { stage: 4, location: "gym2", text: "호루라기 소리를 들었다.", file: "호루라기.mp3" },
        { stage: 4, location: "gym2", text: "매트를 발로 걷어차보았다.", file: "무너짐.mp3" },

        { stage: 4, location: "church1", text: "유리병을 깨 적당한 크기의 파편을 챙겼다.", file: "유리.mp3" },
        { stage: 4, location: "church2", text: "유리병을 깨 적당한 크기의 파편을 챙겼다.", file: "유리.mp3" },
        { stage: 4, location: "church2", text: "종이 울리는 소리가 점점 늘어졌다.", file: "교회종.mp3" },

        { stage: 4, location: "factory1", text: "어느새 공기가 눅눅해진 것이 느껴졌다.", file: "바람.mp3" },
        { stage: 4, location: "factory1", text: "어디선가 기계가 작동하는 소리가 들렸다.", file: "기계.mp3" },

        // 5단계
        { stage: 5, location: "swimming3", text: "홀린듯 물에 빠져들었다.", file: "풍덩.mp3" },
        { stage: 5, location: "church3", text: "웃는 얼굴과 눈이 마주쳤다.", file: "웃음.mp3" },
        { stage: 5, location: "church3", text: "느린 종소리가 끝날 기미가 보이지 않았다.", file: "교회종.mp3" },

        { stage: 5, location: "power2", text: "꽤나 가까운 곳에서 굉음이 들렸다.", file: "삐.mp3" },

        { stage: 5, location: "gym1", text: "거칠게 벽을 두드리는 소리를 들었다.", file: "쾅쾅쾅.mp3" },
        { stage: 5, location: "gym1", text: "웃는 얼굴과 눈이 마주쳤다.", file: "웃음.mp3" },

        { stage: 5, location: "swimming2", text: "일행을 밀어 물에 빠뜨려보았다.", file: "풍덩.mp3" },
        { stage: 5, location: "hall3", text: "어느새 공기가 눅눅해진 것이 느껴졌다.", file: "바람.mp3" },

        // 6단계
        { stage: 6, location: "hall2", text: "귀를 찌르는듯한 경고음을 들었다.", file: "삐.mp3" },

        { stage: 6, location: "factory3", text: "웃는 얼굴과 눈이 마주쳤다.", file: "웃음.mp3" },
        { stage: 6, location: "factory2", text: "어디선가 기계가 작동하는 소리가 들렸다.", file: "기계.mp3" },
        { stage: 6, location: "factory3", text: "어디선가 기계가 작동하는 소리가 들렸다.", file: "기계.mp3" },

        { stage: 6, location: "library1", text: "책장을 넘어뜨려버렸다.", file: "무너짐.mp3" },
        { stage: 6, location: "library2", text: "책장을 넘어뜨려버렸다.", file: "무너짐.mp3" },

        { stage: 6, location: "power1", text: "꽤나 가까운 곳에서 굉음이 들렸다.", file: "삐.mp3" },
        { stage: 6, location: "power1", text: "커다란 기계를 두드려보았다.", file: "노크.mp3" },
        { stage: 6, location: "power1", text: "일행에게 장난을 걸어 분위기를 풀어보았다.", file: "웃음.mp3" },
        { stage: 6, location: "power1", text: "어디선가 기계가 작동하는 소리가 들렸다.", file: "기계.mp3" },

        // 8단계
        { stage: 8, text: "문에 노크해보았다.", file: "노크.mp3" }
    ];

    const matchedSound = soundMap.find(item =>
        item.stage === stage &&
        item.text === text &&
        (!item.location || item.location === location)
    );

    if (matchedSound) {
        playSound(matchedSound.file);
    }
}


explorerGroups.addEventListener("change", event => {

    const checkbox = event.target;

    if (!checkbox.matches('input[type="checkbox"]')) {
        return;
    }

    const playerIndex = Number(checkbox.dataset.playerIndex);

    const choiceIndex = Number(checkbox.dataset.choiceIndex);

    const player = players[playerIndex];

    if (!player) {
        return;
    }


    // 기존 선택 시스템 유지
    const selectionResult = addSelection(
        player,
        choiceIndex
    );


    // 화면을 다시 그려 체크 상태 반영
    renderCurrentStage();


    // 실제 선택이 추가된 경우에만 효과 실행
    if (selectionResult && selectionResult.selected) {

        const updatedCheckbox = explorerGroups.querySelector(
            `input[data-player-index="${playerIndex}"][data-choice-index="${choiceIndex}"]`
        );

        if (updatedCheckbox) {

            triggerChoiceVisualEffect(
                player,
                choiceIndex,
                updatedCheckbox
            );

          triggerChoiceSoundEffect(
    player,
    choiceIndex
);

        }

    }

});



/* =================================
8. 현재 단계 출력
================================= */

function renderCurrentStage() {

    renderStage();

}


/* =================================
9. 다음 단계 진행
================================= */


continueButton.addEventListener("click", () => {

    if (!canAdvanceStage()) {

        updateSelectionStatus();

        return;

    }


    // 마지막 단계라면 엔딩 판정까지 진행

    if (isLastStage()) {

        if (!finishFinalStage()) {
            return;
        }

    } else {

        // 현재 단계의 선택 결과 적용

        processCurrentStage();

    }


    // 결과 화면 출력

    renderStageResults();

    showScreen(document.getElementById("result-screen"));

});



/* =================================
10. 초기 버튼 상태
================================= */

continueButton.disabled = true;


/* =========================================
   PART 15. 단계별 결과 화면
========================================= */


// 결과 화면 HTML 요소

const resultStage = document.getElementById("result-stage");
const resultContent = document.getElementById("result-content");
const resultContinueButton =
    document.getElementById("result-continue-button");


// 결과 화면 출력



function renderStageResults() {

    resultStage.textContent =
        `${currentStage}단계 결과`;

    resultContent.innerHTML = "";

    players.forEach(player => {

        const playerResults =
            player.results[currentStage] || [];

        // 출력할 문구가 있는 결과만 추출
        const displayResults = playerResults.filter(result =>
            result.output && result.output.trim() !== ""
        );

        // 출력할 결과가 없으면 탐사자 영역도 생략
        if (displayResults.length === 0) {
            return;
        }

        // 탐사자별 결과 영역
        const playerSection =
            document.createElement("section");

        playerSection.className = "result-player";

        // 탐사자 이름
        const playerHeading =
            document.createElement("h3");

        playerHeading.textContent = player.name;

        playerSection.appendChild(playerHeading);

        // 키워드 목록 영역
        const resultList =
            document.createElement("div");

        resultList.className = "result-list";

        displayResults.forEach(result => {

            const resultItem =
                document.createElement("div");

            resultItem.className = "result-item";

            // 키워드 제목
            if (result.keyword) {

                const keywordHeading =
                    document.createElement("div");

                keywordHeading.className = "result-keyword";

                keywordHeading.textContent = result.keyword;

                resultItem.appendChild(keywordHeading);

            }

            // 키워드 아래 결과 문구
            const outputText =
                document.createElement("p");

            outputText.className = "result-output";

            outputText.textContent = result.output;

            resultItem.appendChild(outputText);

            resultList.appendChild(resultItem);

        });

        playerSection.appendChild(resultList);

        resultContent.appendChild(playerSection);

    });

}




// 결과 화면에서 다음 단계로 이동

function continueFromResults() {

    // 마지막 단계라면 엔딩 화면으로 이동

    if(currentStage === 8){
      
      showEndingScreen();
      
      return;
      
    }


    // 다음 단계로 이동

    currentStage++;


    // 다음 단계의 장소 배정

    assignStageLocations(currentStage);


    // 다음 단계 화면 출력

    renderCurrentStage();

    showScreen(document.getElementById("game-screen"));

}


// 결과 화면 버튼 이벤트

resultContinueButton.addEventListener("click", () => {

    continueFromResults();

});


/* ========================================
   PART 16. 최종 엔딩 화면 및 재시작 시스템
======================================== */

// 화면 요소
const completeScreen = document.getElementById("complete-screen");
const endingContent = document.getElementById("ending-content");
const restartButton = document.getElementById("restart-button");


// ========================================
// 1. 최종 엔딩 화면 출력
// ========================================

/* 엔딩별 설명 문구 */

const endingDescriptions = {

    "큐피드": "이제 난 틀렸어. 너만이라도 여기서 벗어나.",

    "상실": "차갑게 식은 네 손을 힘껏 움켜쥐는거야. 곧 따라갈게.",

    "배신": "역시, 넌 날 실망시키지 않는구나.",

    "거울 세계": "문을 열고 나가자 나와 마주쳤다. 하염없이 외쳤다. 살려줘.",

    "아이스 브레이킹": "옆구리에서 찌르는듯한 고통이 번졌다. 얼음이 깨지듯 몸이 산산조각나버렸다.",

    "데칼코마니": "묵직하게 내리찍는 소리가 들렸다. 눈을 떠보니 바닥의 나와 마주 보고 있었다.",

    "복장 불량": "체육관에서는 체육복 착용 필수.",

    "폭발": "약물에서 알 수 없는 거품이 끓어올랐다. 눈 앞이 밝게 번쩍였다.",

    "데뷔": "나 또한 그 목소리에 다가갔다. 우리는 이제 새로운 목소리를 기다린다.",

    "이끌림": "어라, 분명 여기서 소리가 들렸는데?",

    "포옹": "너가 없는 세상은 싫어. 나도 그쪽으로 갈게.",

    "영원한 다과회": "목이 타들어갔다. 마지막으로 본 것은 소름 끼치도록 웃고 있는 얼굴이었다.",

    "무기징역": "피고인에게 절도죄로 무기징역을 선고한다.",

    "살신성인": "위험하다는 걸 알고 있었지만, 위험에 처한 이를 두고 갈 수 없었다.",

    "결단": "단번에 쭉 들이켰다. 여길 나가는 방법은 이것 뿐이야.",

    "무기력": "돌아다닐 힘도 남지 않았다. 무너지듯 바닥에 주저앉았다.",

    "길치": "발길이 닿는 곳마다 처음처럼 낯설었다. 여긴 어디지.",

    "빈 껍데기": "저 깊은 곳에서부터 비어가는 느낌이 들었다. 어느 순간부터 아무런 생각도 들지 않았다.",

    "트러블 메이커": "갈 땐 가더라도 뭐 하나 더 부수는 것 정도는 괜찮잖아.",

    "다시": "노란 방. 어째서.",

    "협력": "역시, 난 널 믿고 있었어.",

    "무감각": "살 사람은 살아야지.",

    "집행유예": "피고인에게 절도죄로 집행유예를 선고한다.",

    "홀로": "나 홀로 덩그러니 서 있었다. 옆에 있어야 할 사람들의 얼굴이 떠오르지 않았다.",

    "SOS": "버튼을 누르자 어딘가로 신호가 갔다. 잠시 후 헤드라이트가 눈앞에서 번쩍였다.",

    "완벽주의자": "호랑이 굴에 들어가도 정신만 차리면 산다.",

    "미로찾기": "복잡하게 뒤엉킨 미로에서 나는 길을 찾았다.",

    "분위기 메이커": "중요한 순간에 희생하게 될까 봐 걱정했지만 그런 일은 없었다.",

    "러브레터": "떨리는 목소리로 마음을 전했다.",

    "전하지 못한 진심": "이 마음은 평생 담아 두어야 할 것 같다.",

    "이별": "문에서 나온 우리는 서로 반대 방향으로 걸어 나갔다.",

    "사별": "나는 너와 반대 방향으로 걸어 나갔다.",

    "절연": "차라리 저걸 안에 두고 나왔어야 했는데.",

    "절친": "그 무엇도 우리를 갈라놓을 수 없다.",

    "새친구": "연락처를 교환했다. 잃은 줄만 알았는데 얻은 것도 있었다.",

    "기념품": "이건 친구 주고, 이건 가족 주고, 이건 내가 가지고.",

    "공수레공수거": "집으로 돌아가는 발걸음이 가벼웠다.",

    "공허": "뭔가 두고 온 것만 같은 기분이 들었다.",

    "집으로": "뒤돌아보지 않았다. 다시는 떠올리기도 싫었다.",

    "추억": "한 번 뒤돌아보았다. 문은 사라져 있었다."

};



/* 한 글자씩 출력하는 함수 */
function typeText(element, text, speed = 35) {
    return new Promise(resolve => {
        const characters = Array.from(text);
        let index = 0;

        function typeNext() {
            if (index >= characters.length) {
                resolve();
                return;
            }

            element.textContent += characters[index];
            index++;

            setTimeout(typeNext, speed);
        }

        typeNext();
    });
}


/* 최종 엔딩 화면 출력 */

function getDisplayLocation(location) {
    const locationNames = {
        // 3단계
        hall6: "노란 복도",
        hall1: "노란 복도",
        hall5: "노란 복도",
        hall7: "노란 복도",

        // 4단계
        hall4: "노란 복도",
        lighthouse1: "등대",
        lighthouse2: "등대",
        church1: "교회",
        church2: "교회",
        gym2: "체육관",
        factory1: "공장",

        // 5단계
        swimming3: "수영장",
        church3: "교회",
        swimming2: "수영장",
        gym1: "체육관",
        power2: "발전소",
        hall3: "노란 복도",

        // 6단계
        factory3: "공장",
        factory2: "공장",
        library1: "도서관",
        swimming1: "수영장",
        hall2: "노란 복도",
        power1: "발전소",
        library2: "도서관"
    };

    return locationNames[location] || location;
}


async function renderEndingScreen() {
    endingContent.innerHTML = "";

    const typingTargets = [];

    players.forEach(player => {
        const endingSection = document.createElement("section");
        endingSection.className = "result-player";

        const playerHeading = document.createElement("h3");
        playerHeading.textContent = player.name;
        endingSection.appendChild(playerHeading);

        const endingItem = document.createElement("div");
        endingItem.className = "result-item";

        const endingTitle = document.createElement("div");
        endingTitle.className = "result-keyword";

        const endingDescription = document.createElement("p");
endingDescription.className = "result-output ending-description";

/* 탐사 경로 */
const endingPath = document.createElement("p");
endingPath.className = "result-output ending-path";

        const endingStatus = document.createElement("p");
        endingStatus.className = "result-output";
        endingStatus.textContent =
            player.escapeStatus === "success"
                ? "탈출 성공"
                : "탈출 실패";

        endingStatus.classList.add(
            player.escapeStatus === "success"
                ? "ending-success"
                : "ending-failure"
        );
      endingStatus.classList.add("stamp-hidden");

        endingItem.appendChild(endingTitle);
endingItem.appendChild(endingDescription);
endingItem.appendChild(endingPath);
endingItem.appendChild(endingStatus);

        endingSection.appendChild(endingItem);
        endingContent.appendChild(endingSection);

        typingTargets.push({
    title: endingTitle,
    titleText: player.ending || "엔딩 없음",

    description: endingDescription,
    descriptionText: endingDescriptions[player.ending] || "",

    
path: endingPath,
pathText: Array.from({ length: 8 }, (_, i) =>
    player.locationHistory[i + 1]
)
    .filter(Boolean)
    .map(getDisplayLocation)
    .join(" - ")

});
    });

    /* 탐사자별로 위에서 아래 순서대로 타이핑 */
    for (const target of typingTargets) {
    await typeText(target.title, target.titleText, 65);

    await new Promise(resolve => setTimeout(resolve, 1000));

    await typeText(target.description, target.descriptionText, 25);

    await new Promise(resolve => setTimeout(resolve, 700));

    await typeText(target.path, target.pathText, 35);

    await new Promise(resolve => setTimeout(resolve, 500));

    /* 엔딩 도장 등장 */
    const stamp = target.path.parentElement.querySelector(
        ".ending-success, .ending-failure"
    );

    stamp.classList.remove("stamp-hidden");
    stamp.classList.add("stamp-visible");

    await new Promise(resolve => setTimeout(resolve, 1500));
}
}

// ========================================
// 2. 최종 엔딩 화면으로 전환
// ========================================

function showEndingScreen() {
    renderEndingScreen();
    showScreen(completeScreen);
}

// ========================================
// 3. 게임 데이터 초기화
// ========================================


function resetGame() {

    // 탐사 기록 초기화
    players = [];

    // 현재 단계 초기화
    currentStage = 1;

    // 초기 관계 데이터 초기화
    initialRelationships = {};

    // 관계 설정 임시 데이터 초기화
    relationshipDraft = {};

    selectedRelationship = null;

    // 먼저 시작 화면을 표시
    showScreen(startScreen);

    // 화면이 표시된 상태에서 관계도 다시 생성
    renderNameInputs();

}



// ========================================
// 4. 재시작 버튼 이벤트
// ========================================

restartButton.addEventListener("click", () => {

    resetGame();

});


/* ----------------------------------------
   장소별 설명 데이터
---------------------------------------- */

const stageDescriptions = {

    // 1단계
    1: "온통 노란색인 기괴한 방. 내가 왜 여기 있는지, 무엇을 하고 있었는지 전혀 기억나지 않는다.",

    // 2단계
    2: "일행과 함께 탐사를 시작했다. 구조가 기괴한 공간들이 이어진다. 밝고 선명한 노란색이 오히려 더 섬뜩하다.",

    // 3단계
    3: {
        hall6: "모든 벽이 거울이다. 수십 명의 내가 이곳에 서있다. 어디선가 희미하게 목소리가 들려오고 있다.",
        hall1: "벽에 그림이 그려진 종이가 덕지덕지 붙어있다. 사이사이의 낙서와 송곳으로 뚫은 듯한 구멍이 눈에 띈다.",
        hall5: "왜인지 모르게 고급스럽고 차분한 분위기. 일정한 박자로 무언가를 두드리는 소리가 들려온다.",
        hall7: "습하고 아늑하다. 발자국이 생길만큼 바닥이 무르다. 가끔씩 희미하게 종소리가 들려온다."
    },

    // 4단계
    4: {
        hall4: "바닥과 벽에 그림이 잔뜩 그려져있다. 그리고 소름이 끼치도록 고요하다.",
        lighthouse1: "온통 유리로 막힌 등대의 꼭대기. 저 멀리까지 한 눈에 내다보인다.",
        lighthouse2: "온통 유리로 막힌 등대의 꼭대기. 파도 소리도 들리지 않는 쓸쓸한 적막이 내려앉아있다.",
        church1: "교회의 고요한 예배당. 뒤편 탁자 위에는 이 장소와 다소 어울리지 않는 것들이 놓여있다.",
        church2: "교회의 고요한 예배당. 뒤편 탁자 위 물건들에는 최근까지 사용한 흔적이 남아있다.",
        gym2: "바닥에 공이 잔뜩 널브러진 체육관. 군데군데 매트가 끝이 보이지 않을 정도로 높게 쌓여있다.",
        factory1: "알 수 없는 깡통들이 잔뜩 쌓인 공장. 아직 희뿌연 연기가 가시지 않았다."
    },

    // 5단계
    5: {
        swimming3: "어째선지 견딜 수 없는 그리움과 상실감이 느껴진다. 물이 나를 이끄는 듯한 기분이 든다.",
        church3: "교회의 고요한 예배당. 뒷편 탁자 위에서 다과회가 열렸던 듯 하다.",
        swimming2: "기괴하리만치 넓은 수영장. 어째서인지 작은 배가 수영장에 떠 있다.",
        gym1: "잔뜩 어질러진 체육관. 누군가 분노에 찬 듯 벽을 두드리는 소리가 들려온다.",
        power2: "CCTV가 천장을 가득 채운 발전소의 복도. 발견하는 문마다 전부 잠겨있다.",
        hall3: "벽이 울퉁불퉁한 노란 복도. 어째 갈수록 갈림길이 줄어드는 것 같다."
    },

    // 6단계
    6: {
        swimming1: "기괴하리만치 넓은 수영장. 누군가 있을거라는 생각조차 들지 않는 쓸쓸한 기분이 덮쳐온다.",
        hall2: "깊은 동굴처럼 어두운 노란 복도. 어둡지만 어째서인지 안전하고 아늑하다는 기분이 든다.",
        factory3: "벽에 무언가로 찌른듯한 구멍들이 보이는 평범한 공장. 둘이서 함께 있으니 안심이 된다.",
        factory2: "벽에 무언가로 찌른듯한 구멍들이 보이는 평범한 공장. 둘만 있으니 조금 어색하다.",
        library1: "조용하고 아늑한 도서관. 겉으로 보기에는 너무나도 평범한 도서관이지만 그 안에 무엇이 있을지는 모르는 일이다.",
        power1: "알 수 없는 설계도와 기계가 잔뜩 늘어서있다. 여기저기서 작은 불빛이 깜빡인다.",
        library2: "조용하고 아늑한 도서관. 한 쪽에 잔뜩 쌓여있는 공업용 깡통들이 눈에 들어온다."
    },

    // 7단계
    7: "일행들과 다시 모였다. 다시 만났다는 반가움을 앞서는건 의심이였다.",

    // 8단계
    8: "막다른 방에 커다란 나무 문 하나가 덩그러니 서있다. 이 문을 열면 원래 세상이 있을 것이라는 알 수 없는 확신이 들었다."
};


/* ----------------------------------------
   현재 단계의 장소 설명 가져오기
---------------------------------------- */

function getStageDescription(player, stage) {

    if (stage === 1 || stage === 2 || stage === 7 || stage === 8) {
        return stageDescriptions[stage];
    }

    const location = getLocation(player, stage);

    return stageDescriptions[stage]?.[location] || "";
}
