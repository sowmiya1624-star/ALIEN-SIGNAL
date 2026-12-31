const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const FINAL_MESSAGE_WORDS = ['PEACE', 'ACROSS', 'THE', 'COSMOS', 'WE', 'UNITE'];
const FINAL_FRAGMENT_OPTIONS = ['COSMOS', 'PEACE', 'UNITE', 'THE', 'ACROSS', 'WE'];
const PROGRESS_STORAGE_KEY = 'alienSignalCompletedLevels';
const LEVEL_TIME_LIMITS = [0, 180, 175, 165, 240];
const ROUTE_START_Y = 182;

function loadSavedProgress() {
    try {
        const savedProgress = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
        if (savedProgress === null) {
            return { completedLevels: [], bestScores: {}, soundEnabled: true };
        }

        const parsedProgress = JSON.parse(savedProgress);
        const progress = Array.isArray(parsedProgress)
            ? { completedLevels: parsedProgress }
            : parsedProgress;
        if (!progress || typeof progress !== 'object') {
            throw new TypeError('Saved game progress must be an object.');
        }
        return {
            completedLevels: Array.isArray(progress.completedLevels)
                ? progress.completedLevels.filter((level) => Number.isInteger(level) && level >= 1 && level <= 4)
                : [],
            bestScores: progress.bestScores && typeof progress.bestScores === 'object'
                ? progress.bestScores
                : {},
            soundEnabled: typeof progress.soundEnabled === 'boolean' ? progress.soundEnabled : true
        };
    } catch (error) {
        console.error('Unable to load saved game progress.', error);
        return { completedLevels: [], bestScores: {}, soundEnabled: true };
    }
}

const savedProgress = loadSavedProgress();
const completedLevels = new Set(savedProgress.completedLevels);
const bestScores = new Map(
    Object.entries(savedProgress.bestScores)
        .map(([level, score]) => [Number(level), Number(score)])
        .filter(([level, score]) => Number.isInteger(level) && level >= 1 && level <= 4 && Number.isFinite(score) && score >= 0)
);

function getHighestUnlockedLevel() {
    let highestUnlocked = 1;
    while (highestUnlocked < 4 && completedLevels.has(highestUnlocked)) {
        highestUnlocked += 1;
    }
    return highestUnlocked;
}

function refreshLevelProgressUI() {
    const highestUnlocked = getHighestUnlockedLevel();
    document.querySelectorAll('.level-card').forEach((card) => {
        const level = Number(card.dataset.level);
        const isCompleted = completedLevels.has(level);
        card.disabled = level > highestUnlocked;
        card.classList.toggle('is-completed', isCompleted);
        const status = card.querySelector('[data-level-status]');
        status.textContent = isCompleted
            ? 'COMPLETED · REPLAY'
            : card.disabled ? 'LOCKED' : 'UNLOCKED';
        const bestScore = card.querySelector('[data-level-best]');
        bestScore.textContent = bestScores.has(level) ? `BEST SCORE: ${bestScores.get(level)}` : 'BEST SCORE: —';
    });

    const nextLevelButton = document.getElementById('btnNextLevel');
    const hasNextLevel = gameState.screen === 'levelComplete' &&
        gameState.currentLevel < 4 &&
        highestUnlocked > gameState.currentLevel;
    nextLevelButton.classList.toggle('hidden', !hasNextLevel);
    if (hasNextLevel) {
        nextLevelButton.textContent = `LEVEL ${gameState.currentLevel + 1} — CONTINUE`;
    }
}

function completeCurrentLevel() {
    awardPoints(500 * gameState.currentLevel + Math.max(0, Math.ceil(gameState.timeRemaining)) * 5);
    gameState.screen = 'levelComplete';
    gameState.signalActive = false;
    completedLevels.add(gameState.currentLevel);
    bestScores.set(gameState.currentLevel, Math.max(bestScores.get(gameState.currentLevel) || 0, gameState.levelScore));
    saveProgress();
    stopBackgroundMusic();
    playTone(740, 0.2, 'sine');
    playTone(980, 0.26, 'sine', 0.035);
    refreshLevelProgressUI();
    syncGameplayControls();
}

function saveProgress() {
    try {
        const progress = {
            completedLevels: [...completedLevels],
            unlockedLevel: getHighestUnlockedLevel(),
            bestScores: Object.fromEntries(bestScores),
            soundEnabled: gameState.soundEnabled
        };
        window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch (error) {
        console.error('Unable to save game progress.', error);
    }
}

const ALIEN_SYMBOLS = [
    { id: 0, symbol: '◈', label: 'ALPHA', color: '#22d3ee', key: '1' },
    { id: 1, symbol: '⬡', label: 'BETA',  color: '#a855f7', key: '2' },
    { id: 2, symbol: '△', label: 'GAMMA', color: '#38bdf8', key: '3' },
    { id: 3, symbol: '◎', label: 'DELTA', color: '#f472b6', key: '4' }
];

const gameState = {
    screen: 'menu', // 'menu' | 'playing' | 'levelComplete' | 'levelFailed'
    currentLevel: 1,
    soundEnabled: savedProgress.soundEnabled,
    score: 0,
    levelScore: 0,
    levelStartingScore: 0,
    decodedCount: 0,
    targetDecoded: 3,
    integrity: 3,
    maxIntegrity: 3,
    mistakes: 0,
    signalMistakes: 0,
    timeRemaining: LEVEL_TIME_LIMITS[1],
    objective: '',
    failureReason: '',
    continueCampaign: false,
    phase: 'decode', // 'decode' | 'route' | 'reconstruct'
    signalSequence: [],
    signalScoredSlots: new Set(),
    cipherShift: 0,
    playerProgress: 0,
    reconstructionProgress: 0,
    receivedFragments: [],
    signalActive: false,
    signalPacketY: 90,
    routePackets: [],
    staticObstacles: [],
    keysPressed: {},
    interruptionTimer: 0,
    feedbackText: '',
    feedbackColor: '#22d3ee',
    feedbackTimer: 0
};

let audioContext = null;
let backgroundOscillators = [];

function getAudioContext() {
    if (!gameState.soundEnabled) return null;
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) return null;

    if (!audioContext) audioContext = new AudioContextConstructor();
    if (audioContext.state === 'suspended') {
        audioContext.resume().catch((error) => console.error('Unable to resume audio.', error));
    }
    return audioContext;
}

function playTone(frequency, duration, waveform = 'sine', volume = 0.045) {
    const audio = getAudioContext();
    if (!audio) return;

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    const startTime = audio.currentTime;
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration);
}

function startBackgroundMusic() {
    if (backgroundOscillators.length || !getAudioContext()) return;
    const audio = getAudioContext();
    [55, 82.4].forEach((frequency, index) => {
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.value = index === 0 ? 0.012 : 0.007;
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        backgroundOscillators.push({ oscillator, gain });
    });
}

function stopBackgroundMusic() {
    backgroundOscillators.forEach(({ oscillator, gain }) => {
        if (audioContext) {
            gain.gain.cancelScheduledValues(audioContext.currentTime);
            gain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.04);
            oscillator.stop(audioContext.currentTime + 0.2);
        }
    });
    backgroundOscillators = [];
}

function awardPoints(points) {
    gameState.score += points;
    gameState.levelScore += points;
}

function failCurrentLevel(reason) {
    gameState.screen = 'levelFailed';
    gameState.failureReason = reason;
    gameState.signalActive = false;
    stopBackgroundMusic();
    syncGameplayControls();
}

function registerMistake(reason, soundFrequency = 150) {
    gameState.mistakes += 1;
    gameState.signalMistakes += 1;
    gameState.integrity -= 1;
    gameState.interruptionTimer = 18;
    playTone(soundFrequency, 0.18, 'sawtooth', 0.035);
    if (gameState.integrity <= 0) {
        failCurrentLevel(`${reason} — INTEGRITY EXHAUSTED`);
        return false;
    }
    setFeedback(`${reason} — ${gameState.integrity} INTEGRITY LEFT`, '#f87171');
    return true;
}

function syncGameplayControls() {
    const active = gameState.screen === 'playing';
    const routeActive = active && gameState.phase === 'route';
    document.getElementById('btnPause').classList.toggle('hidden', !active);
    document.getElementById('btnSteerLeft').classList.toggle('hidden', !routeActive);
    document.getElementById('btnSteerRight').classList.toggle('hidden', !routeActive);
    document.getElementById('touchSymbolControls').classList.toggle('hidden', !active || gameState.phase !== 'decode');
    document.getElementById('touchFragmentControls').classList.toggle('hidden', !active || gameState.phase !== 'reconstruct');
    document.querySelectorAll('[data-touch-fragment]').forEach((button) => {
        button.disabled = FINAL_MESSAGE_WORDS
            .slice(0, gameState.reconstructionProgress)
            .includes(button.dataset.touchFragment);
    });
    if (gameState.screen !== 'paused') {
        document.getElementById('pausePanel').classList.add('hidden');
    }
}

function getMissionObjective() {
    if (gameState.phase === 'decode') {
        return gameState.currentLevel === 4
            ? `DECRYPT SIGNAL ${gameState.decodedCount + 1} / ${gameState.targetDecoded}: SHIFT BACK THE DISPLAYED KEY`
            : `DECODE SIGNAL ${gameState.decodedCount + 1} / ${gameState.targetDecoded} IN THE DISPLAYED ORDER`;
    }
    if (gameState.phase === 'route') {
        return gameState.currentLevel === 2
            ? 'STEER BOTH PACKETS AROUND RED HAZARDS TO THE RECEIVER'
            : 'STEER THE PACKET AROUND RED HAZARDS TO THE RECEIVER';
    }
    return 'REBUILD THE FINAL MESSAGE BY SELECTING FRAGMENTS IN TRANSMISSION ORDER';
}

function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.ceil(seconds % 60);
    return `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
}

const stars = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    radius: Math.random() * 1.6 + 0.4,
    alpha: Math.random() * 0.7 + 0.3,
    twinkleSpeed: Math.random() * 0.02 + 0.005,
    phase: Math.random() * Math.PI * 2
}));

// Decoder button hitboxes on canvas
const decoderButtons = ALIEN_SYMBOLS.map((item, idx) => ({
    ...item,
    x: canvas.width / 2 - 210 + idx * 110,
    y: canvas.height - 78,
    w: 90,
    h: 56
}));

let time = 0;
let lastFrameTimestamp = null;

function generateStaticObstacles() {
    if (gameState.currentLevel === 1) {
        gameState.staticObstacles = [
            { x: 280, y: 235, w: 120, h: 22, vx: 0 },
            { x: 560, y: 235, w: 120, h: 22, vx: 0 },
            { x: 410, y: 315, w: 140, h: 22, vx: 0 }
        ];
    } else if (gameState.currentLevel === 2) {
        gameState.staticObstacles = [
            { x: 200, y: 220, w: 130, h: 22, vx: 2.2 },
            { x: 600, y: 265, w: 130, h: 22, vx: -2.4 },
            { x: 380, y: 315, w: 150, h: 22, vx: 1.8 }
        ];
    } else if (gameState.currentLevel === 3) {
        // Level 3: Mixed static + fast moving interference zones
        gameState.staticObstacles = [
            { x: 160, y: 210, w: 140, h: 22, vx: 3.0 },
            { x: 620, y: 245, w: 140, h: 22, vx: -3.2 },
            { x: 400, y: 285, w: 160, h: 22, vx: 0 },
            { x: 260, y: 325, w: 130, h: 22, vx: 2.6 }
        ];
    } else {
        // Level 4: Final Void Horizon — 5-layer advanced interference
        gameState.staticObstacles = [
            { x: 140, y: 205, w: 130, h: 20, vx: 3.4 },
            { x: 640, y: 235, w: 130, h: 20, vx: -3.6 },
            { x: 390, y: 268, w: 160, h: 20, vx: 0 },
            { x: 220, y: 300, w: 140, h: 20, vx: 3.2 },
            { x: 520, y: 332, w: 140, h: 20, vx: -3.0 }
        ];
    }
}

function generateSignalSequence(length = 3) {
    const seq = [];
    for (let i = 0; i < length; i++) {
        seq.push(Math.floor(Math.random() * ALIEN_SYMBOLS.length));
    }
    gameState.signalSequence = seq;
    gameState.playerProgress = 0;
    gameState.signalScoredSlots = new Set();
    gameState.signalMistakes = 0;
    gameState.phase = 'decode';
    gameState.cipherShift = gameState.currentLevel === 4
        ? (gameState.decodedCount % 3) + 1
        : gameState.currentLevel === 3 ? 1 : 0;
    gameState.signalActive = true;
    gameState.signalPacketY = 95;
    const packetCount = gameState.currentLevel === 2 ? 2 : 1;
    gameState.routePackets = Array.from({ length: packetCount }, (_, index) => ({
        x: canvas.width / 2 + (packetCount === 2 ? (index === 0 ? -36 : 36) : 0),
        y: ROUTE_START_Y,
        radius: 11,
        speedY: gameState.currentLevel >= 4 ? 2.6 : gameState.currentLevel >= 2 ? 2.3 : 1.9
    }));
    generateStaticObstacles();
    syncGameplayControls();
}

function setFeedback(text, color) {
    gameState.feedbackText = text;
    gameState.feedbackColor = color;
    gameState.feedbackTimer = 45;
}

function handleSymbolInput(symbolIndex) {
    if (gameState.screen !== 'playing' || !gameState.signalActive || gameState.phase !== 'decode') return;

    const expected = gameState.signalSequence[gameState.playerProgress];
    if (symbolIndex === expected) {
        if (!gameState.signalScoredSlots.has(gameState.playerProgress)) {
            gameState.signalScoredSlots.add(gameState.playerProgress);
            awardPoints(25 * gameState.currentLevel);
        }
        gameState.playerProgress += 1;
        playTone(520 + symbolIndex * 90, 0.07, 'triangle', 0.025);
        setFeedback('SYMBOL LOCKED', '#22d3ee');

        if (gameState.playerProgress >= gameState.signalSequence.length) {
            gameState.phase = 'route';
            syncGameplayControls();
            playTone(880, 0.18, 'sine');
            setFeedback('STEP 2: GUIDE SIGNAL TO DISH (← / →)', '#4ade80');
        }
    } else {
        gameState.playerProgress = 0;
        registerMistake('SIGNAL MISMATCH');
    }
}

function handleFragmentInput(word) {
    if (gameState.screen !== 'playing' || gameState.phase !== 'reconstruct') return;

    const expectedWord = FINAL_MESSAGE_WORDS[gameState.reconstructionProgress];
    if (word !== expectedWord) {
        registerMistake('WRONG FRAGMENT ORDER');
        return;
    }

    gameState.reconstructionProgress += 1;
    awardPoints(200 * gameState.currentLevel);
    playTone(680, 0.1, 'triangle', 0.035);
    setFeedback('FRAGMENT VERIFIED', '#4ade80');
    syncGameplayControls();
    if (gameState.reconstructionProgress === FINAL_MESSAGE_WORDS.length) {
        awardPoints(1000 * gameState.currentLevel);
        completeCurrentLevel();
    }
}

function drawSpaceBackground() {
    const bgGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bgGrad.addColorStop(0, '#030614');
    bgGrad.addColorStop(0.55, '#070c24');
    bgGrad.addColorStop(1, '#0b0824');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const nebula = ctx.createRadialGradient(720, 140, 20, 720, 140, 260);
    nebula.addColorStop(0, 'rgba(168, 85, 247, 0.16)');
    nebula.addColorStop(0.5, 'rgba(56, 189, 248, 0.07)');
    nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function drawStars() {
    for (const star of stars) {
        const twinkle = 0.5 + 0.5 * Math.sin(time * star.twinkleSpeed * 60 + star.phase);
        ctx.fillStyle = `rgba(226, 232, 240, ${star.alpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawPlanets() {
    ctx.save();
    const p1x = 165;
    const p1y = 135;
    const p1Grad = ctx.createRadialGradient(p1x - 16, p1y - 16, 8, p1x, p1y, 52);
    p1Grad.addColorStop(0, '#c084fc');
    p1Grad.addColorStop(0.55, '#6b21a8');
    p1Grad.addColorStop(1, '#1e1b4b');

    ctx.fillStyle = p1Grad;
    ctx.beginPath();
    ctx.arc(p1x, p1y, 50, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p1x, p1y, 82, 18, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const p2x = 780;
    const p2y = 110;
    const p2Grad = ctx.createRadialGradient(p2x - 8, p2y - 8, 4, p2x, p2y, 26);
    p2Grad.addColorStop(0, '#67e8f9');
    p2Grad.addColorStop(0.7, '#0284c7');
    p2Grad.addColorStop(1, '#082f49');
    ctx.fillStyle = p2Grad;
    ctx.beginPath();
    ctx.arc(p2x, p2y, 24, 0, Math.PI * 2);
    ctx.fill();
}

function drawCommunicationStation() {
    const cx = canvas.width / 2;
    const cy = canvas.height - 155;

    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 80, cy + 16, 160, 26, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy + 16);
    ctx.lineTo(cx - 8, cy - 28);
    ctx.lineTo(cx + 8, cy - 28);
    ctx.lineTo(cx + 20, cy + 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 38, 28, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    const pulse = 5 + Math.sin(time * 0.08) * 2;
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy - 52, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawAlienSignals() {
    const cx = canvas.width / 2;
    const cy = canvas.height - 207;

    ctx.save();
    for (let i = 0; i < 4; i++) {
        const progress = ((time * 0.015) + i * 0.25) % 1;
        const radius = 30 + progress * 190;
        const alpha = (1 - progress) * 0.55;

        ctx.strokeStyle = i % 2 === 0
            ? `rgba(34, 211, 238, ${alpha})`
            : `rgba(168, 85, 247, ${alpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
    }
    ctx.restore();
}

function updateRoutePhase(frameScale = 1) {
    if (gameState.screen !== 'playing') return;

    // Move dynamic hazards in Level 2+
    for (const obs of gameState.staticObstacles) {
        if (obs.vx) {
            obs.x += obs.vx * frameScale;
            if (obs.x <= 30) {
                obs.x = 30;
                obs.vx = Math.abs(obs.vx);
            } else if (obs.x + obs.w >= canvas.width - 30) {
                obs.x = canvas.width - 30 - obs.w;
                obs.vx = -Math.abs(obs.vx);
            }
        }
    }

    if (gameState.phase !== 'route') return;

    const packets = gameState.routePackets;
    const moveSpeed = 4.2 * frameScale;

    packets.forEach((pkt) => {
        if (gameState.keysPressed['ArrowLeft'] || gameState.keysPressed['a'] || gameState.keysPressed['A']) {
            pkt.x -= moveSpeed;
        }
        if (gameState.keysPressed['ArrowRight'] || gameState.keysPressed['d'] || gameState.keysPressed['D']) {
            pkt.x += moveSpeed;
        }
        pkt.x = Math.max(40, Math.min(canvas.width - 40, pkt.x));
        pkt.y += pkt.speedY * frameScale;
    });

    const collision = packets.some((pkt) => gameState.staticObstacles.some((obs) => {
        const nearestX = Math.max(obs.x, Math.min(pkt.x, obs.x + obs.w));
        const nearestY = Math.max(obs.y, Math.min(pkt.y, obs.y + obs.h));
        const dx = pkt.x - nearestX;
        const dy = pkt.y - nearestY;
        return dx * dx + dy * dy <= pkt.radius * pkt.radius;
    }));
    if (collision) {
        if (!registerMistake('INTERFERENCE HIT', 90)) return;
        packets.forEach((pkt, index) => {
            pkt.x = canvas.width / 2 + (packets.length === 2 ? (index === 0 ? -36 : 36) : 0);
            pkt.y = ROUTE_START_Y;
        });
        return;
    }

    // Reached communication dish
    if (packets.every((pkt) => pkt.y >= canvas.height - 205)) {
        awardPoints(150 * gameState.currentLevel * packets.length);
        if (gameState.signalMistakes === 0) {
            awardPoints(100 * gameState.currentLevel);
            setFeedback('CLEAN DELIVERY — ACCURACY BONUS', '#4ade80');
        }
        playTone(680, 0.13, 'triangle', 0.04);
        let deliveredFragment = '';
        if (gameState.currentLevel === 4) {
            deliveredFragment = FINAL_MESSAGE_WORDS[gameState.decodedCount];
            gameState.receivedFragments.push(deliveredFragment);
        }
        gameState.decodedCount += 1;

        if (gameState.decodedCount >= gameState.targetDecoded) {
            if (gameState.currentLevel === 4) {
                gameState.phase = 'reconstruct';
                gameState.staticObstacles = [];
                syncGameplayControls();
                setFeedback(`FRAGMENT RECEIVED: ${deliveredFragment} — REBUILD IN TRANSMISSION ORDER`, '#22d3ee');
                gameState.feedbackTimer = 150;
            } else {
                completeCurrentLevel();
            }
        } else {
            setFeedback(deliveredFragment
                ? `FRAGMENT RECEIVED: ${deliveredFragment} — NEXT TRANSMISSION`
                : packets.length === 2 ? 'BOTH SIGNALS DELIVERED! NEXT TRANSMISSION' : 'SIGNAL DELIVERED! NEXT TRANSMISSION',
                deliveredFragment ? '#22d3ee' : '#4ade80');
            if (deliveredFragment) gameState.feedbackTimer = 150;
            generateSignalSequence(Math.min(3 + Math.floor(gameState.currentLevel / 2), 5));
        }
    }
}

function drawGameplayUI() {
    if (!['playing', 'paused', 'levelComplete', 'levelFailed'].includes(gameState.screen)) return;

    const cx = canvas.width / 2;

    // Top HUD bar
    ctx.save();
    ctx.fillStyle = 'rgba(10, 16, 36, 0.85)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(24, 18, canvas.width - 48, 46, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LEVEL ${gameState.currentLevel}  MISSES ${gameState.mistakes}/${gameState.maxIntegrity}`, 40, 46);
    for (let i = 0; i < gameState.maxIntegrity; i++) {
        ctx.fillStyle = i < gameState.integrity ? '#4ade80' : '#f87171';
        ctx.beginPath();
        ctx.arc(242 + i * 14, 42, 4, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(`SIGNALS: ${gameState.decodedCount} / ${gameState.targetDecoded}`, 390, 46);

    ctx.fillStyle = '#a855f7';
    ctx.textAlign = 'center';
    ctx.fillText(`SCORE: ${gameState.score}`, 620, 46);
    ctx.fillStyle = gameState.timeRemaining <= 30 ? '#f87171' : '#22d3ee';
    ctx.fillText(`TIME: ${formatTime(gameState.timeRemaining)}`, 790, 46);

    ctx.fillStyle = 'rgba(10, 18, 40, 0.92)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(866, 27, 46, 28, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(881, 34);
    ctx.lineTo(881, 48);
    ctx.moveTo(890, 34);
    ctx.lineTo(890, 48);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(getMissionObjective(), cx, 79);

    if (gameState.screen === 'levelComplete' || gameState.screen === 'levelFailed') {
        const isWin = gameState.screen === 'levelComplete';
        const accent = isWin ? '#4ade80' : '#f87171';
        ctx.fillStyle = 'rgba(3, 6, 18, 0.78)';
        ctx.fillRect(0, 76, canvas.width, canvas.height - 76);

        ctx.fillStyle = 'rgba(9, 15, 34, 0.95)';
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(cx - 270, 175, 540, 180, 14);
        ctx.fill();
        ctx.globalAlpha = 0.75 + 0.25 * Math.sin(time * 0.08);
        ctx.stroke();
        ctx.globalAlpha = 1;

        ctx.fillStyle = accent;
        ctx.font = 'bold 24px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        const winTitle = gameState.currentLevel === 4
            ? 'FINAL VICTORY!'
            : `LEVEL ${gameState.currentLevel} COMPLETE!`;
        ctx.fillText(isWin ? winTitle : 'TRANSMISSION FAILED', cx, 228);

        ctx.fillStyle = '#e2e8f0';
        ctx.font = '16px "Segoe UI", sans-serif';
        ctx.fillText(`${gameState.currentLevel === 4 && isWin ? 'Final score' : 'Score'}: ${gameState.score}`, cx, 266);

        if (isWin && gameState.currentLevel === 4) {
            ctx.fillStyle = '#22d3ee';
            ctx.font = 'bold 13px "Segoe UI", sans-serif';
            ctx.fillText(`MESSAGE: "${FINAL_MESSAGE_WORDS.join(' ')}"`, cx, 290);
        } else if (!isWin) {
            ctx.fillStyle = '#fca5a5';
            ctx.font = 'bold 13px "Segoe UI", sans-serif';
            ctx.fillText(gameState.failureReason, cx, 290);
        }

        ctx.fillStyle = '#94a3b8';
        ctx.font = '14px "Segoe UI", sans-serif';
        const completionPrompt = isWin
            ? gameState.currentLevel === 4
                ? 'All sectors complete! Use MAIN MENU to replay any level.'
                : `Level ${gameState.currentLevel + 1} unlocked — press [N] or choose Continue below.`
            : 'Press [R] or click anywhere to Retry Level';
        ctx.fillText(completionPrompt, cx, 322);
        ctx.restore();
        return;
    }

    // Alien Message Display + Signal Clue
    const seqLen = gameState.signalSequence.length;
    const boxW = gameState.phase === 'reconstruct'
        ? 900
        : gameState.currentLevel === 4 ? 560 : Math.max(320, seqLen * 68 + 60);
    ctx.fillStyle = 'rgba(9, 15, 34, 0.9)';
    ctx.strokeStyle = gameState.phase === 'decode' ? '#a855f7' : '#4ade80';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - boxW / 2, 88, boxW, 78, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    const stepLabel = gameState.phase === 'decode'
        ? gameState.currentLevel >= 3
            ? `STAGE 1: DECRYPT — SHIFT BACK ${gameState.cipherShift}, THEN ENTER THE SYMBOLS`
            : 'STEP 1: DECODE ALIEN SIGNAL (CLICK OR PRESS 1-4)'
        : gameState.phase === 'route'
            ? 'STEP 2: GUIDE SIGNAL TO DISH (← / → OR A / D)'
            : 'STAGE 3: REBUILD THE MESSAGE — SELECT FRAGMENTS IN TRANSMISSION ORDER';
    ctx.fillText(stepLabel, cx, 104);

    if (gameState.phase === 'reconstruct') {
        const rebuilt = FINAL_MESSAGE_WORDS.slice(0, gameState.reconstructionProgress).join(' ');
        ctx.fillStyle = '#22d3ee';
        ctx.font = 'bold 13px "Segoe UI", sans-serif';
        ctx.fillText(`FRAGMENTS: ${rebuilt || '—'}${'  ·  ____'.repeat(FINAL_MESSAGE_WORDS.length - gameState.reconstructionProgress)}`, cx, 136);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '11px "Segoe UI", sans-serif';
        ctx.fillText('A wrong fragment costs 1 integrity; correct fragments stay locked in.', cx, 157);
    } else {
        const startX = cx - ((seqLen - 1) * 60) / 2;
        gameState.signalSequence.forEach((symIdx, i) => {
            const cipherSymbolIndex = (symIdx + gameState.cipherShift) % ALIEN_SYMBOLS.length;
            const sym = ALIEN_SYMBOLS[gameState.currentLevel >= 3 ? cipherSymbolIndex : symIdx];
            const jitterX = (gameState.currentLevel >= 3 && i >= gameState.playerProgress)
                ? Math.sin(time * 0.25 + i * 2) * 1.8
                : 0;
            const x = startX + i * 60 + jitterX;
            const y = 133;
            const isDecoded = i < gameState.playerProgress;

            ctx.fillStyle = isDecoded ? 'rgba(74, 222, 128, 0.2)' : 'rgba(15, 23, 42, 0.9)';
            ctx.strokeStyle = isDecoded ? '#4ade80' : sym.color;
            ctx.lineWidth = isDecoded ? 2.5 : 1.5;
            ctx.beginPath();
            ctx.arc(x, y, 18, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = isDecoded ? '#4ade80' : sym.color;
            ctx.font = 'bold 18px "Segoe UI", sans-serif';
            const prevAlpha = ctx.globalAlpha;
            if (gameState.currentLevel >= 3 && !isDecoded) {
                ctx.globalAlpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 0.08 + i));
            }
            ctx.fillText(sym.symbol, x, y + 6);
            ctx.globalAlpha = prevAlpha;
        });

        if (gameState.currentLevel < 3) {
            const clueText = gameState.signalSequence
                .map((idx) => ALIEN_SYMBOLS[idx].label)
                .join('  •  ');
            ctx.fillStyle = '#38bdf8';
            ctx.font = '11px "Segoe UI", sans-serif';
            ctx.fillText(`CLUE: ${clueText}`, cx, 157);
        } else if (gameState.currentLevel >= 3) {
            ctx.fillStyle = '#22d3ee';
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            ctx.fillText(`KEY: CIPHER CHANNEL = SOURCE CHANNEL + ${gameState.cipherShift} (WRAP AFTER DELTA)`, cx, 157);
        }
    }

    // Static & moving communication obstacles with hazard animation
    for (const obs of gameState.staticObstacles) {
        const isMoving = obs.vx !== 0;
        const pulse = isMoving ? 0.22 + 0.12 * Math.sin(time * 0.15) : 0.22;
        ctx.fillStyle = `rgba(248, 113, 113, ${pulse})`;
        ctx.strokeStyle = isMoving ? '#fb7185' : '#f87171';
        ctx.lineWidth = isMoving ? 2 : 1.5;
        ctx.beginPath();
        ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 10px "Segoe UI", sans-serif';
        ctx.fillText(isMoving ? '⚡ INTERFERENCE' : 'STATIC', obs.x + obs.w / 2, obs.y + 15);
    }

    // Signal interruption flash effect
    if (gameState.interruptionTimer > 0) {
        ctx.fillStyle = `rgba(248, 113, 113, ${gameState.interruptionTimer * 0.015})`;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    // Animated signal packet (Step 2 routing)
    if (gameState.phase === 'route') {
        gameState.routePackets.forEach((pkt) => {
            ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(pkt.x, pkt.y - 18);
            ctx.lineTo(pkt.x, pkt.y - 5);
            ctx.stroke();
            ctx.fillStyle = '#4ade80';
            ctx.shadowColor = '#4ade80';
            ctx.shadowBlur = 14;
            ctx.beginPath();
            ctx.arc(pkt.x, pkt.y, pkt.radius, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.shadowBlur = 0;
    }

    // Feedback message
    if (gameState.feedbackTimer > 0) {
        ctx.fillStyle = gameState.feedbackColor;
        ctx.font = 'bold 15px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(gameState.feedbackText, cx, canvas.height - 96);
    }

    if (gameState.phase === 'reconstruct') {
        FINAL_FRAGMENT_OPTIONS.forEach((word, index) => {
            const x = 54 + index * 142;
            const y = canvas.height - 78;
            const isUsed = FINAL_MESSAGE_WORDS.slice(0, gameState.reconstructionProgress).includes(word);
            ctx.fillStyle = isUsed ? 'rgba(74, 222, 128, 0.15)' : 'rgba(10, 18, 40, 0.92)';
            ctx.strokeStyle = isUsed ? '#4ade80' : '#22d3ee';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x, y, 128, 56, 10);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = isUsed ? '#4ade80' : '#22d3ee';
            ctx.font = 'bold 14px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(isUsed ? '✓' : word, x + 64, y + 34);
        });
    } else {
        // Signal decoding interface (four interactive symbol buttons).
        for (const btn of decoderButtons) {
            ctx.fillStyle = 'rgba(10, 18, 40, 0.92)';
            ctx.strokeStyle = btn.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 10);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = btn.color;
            ctx.font = 'bold 22px "Segoe UI", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(btn.symbol, btn.x + btn.w / 2, btn.y + 30);

            ctx.fillStyle = '#94a3b8';
            ctx.font = 'bold 11px "Segoe UI", sans-serif';
            ctx.fillText(`[${btn.key}] ${btn.label}`, btn.x + btn.w / 2, btn.y + 48);
        }
    }

    ctx.restore();
}

function render(timestamp = 0) {
    const elapsedSeconds = lastFrameTimestamp === null
        ? 0
        : Math.max(0, (timestamp - lastFrameTimestamp) / 1000);
    const frameScale = Math.min(elapsedSeconds * 60, 3);
    lastFrameTimestamp = timestamp;

    if (gameState.screen !== 'paused') time += frameScale;
    if (gameState.screen === 'playing') {
        gameState.timeRemaining = Math.max(0, gameState.timeRemaining - elapsedSeconds);
        gameState.feedbackTimer = Math.max(0, gameState.feedbackTimer - frameScale);
        gameState.interruptionTimer = Math.max(0, gameState.interruptionTimer - frameScale);
        if (gameState.timeRemaining <= 0) {
            failCurrentLevel('MISSION TIME EXPIRED');
        }
    }

    updateRoutePhase(frameScale);
    drawSpaceBackground();
    drawStars();
    drawPlanets();
    drawAlienSignals();
    drawCommunicationStation();
    drawGameplayUI();

    requestAnimationFrame(render);
}

function retryCurrentLevel() {
    gameState.screen = 'playing';
    gameState.score = gameState.levelStartingScore;
    gameState.levelScore = 0;
    gameState.decodedCount = 0;
    gameState.integrity = gameState.maxIntegrity;
    gameState.mistakes = 0;
    gameState.failureReason = '';
    gameState.interruptionTimer = 0;
    gameState.feedbackText = '';
    gameState.keysPressed = {};
    gameState.timeRemaining = LEVEL_TIME_LIMITS[gameState.currentLevel];
    gameState.reconstructionProgress = 0;
    gameState.receivedFragments = [];
    gameState.feedbackTimer = 0;
    generateSignalSequence(Math.min(3 + Math.floor(gameState.currentLevel / 2), 5));
    document.getElementById('pausePanel').classList.add('hidden');
    syncGameplayControls();
    startBackgroundMusic();
}

function pauseGame() {
    if (gameState.screen !== 'playing') return;
    gameState.screen = 'paused';
    gameState.keysPressed = {};
    document.getElementById('pausePanel').classList.remove('hidden');
    stopBackgroundMusic();
    syncGameplayControls();
}

function resumeGame() {
    if (gameState.screen !== 'paused') return;
    gameState.screen = 'playing';
    document.getElementById('pausePanel').classList.add('hidden');
    syncGameplayControls();
    startBackgroundMusic();
}

function setupControls() {
    canvas.addEventListener('click', (e) => {
        if (gameState.screen === 'levelComplete' || gameState.screen === 'levelFailed') {
            retryCurrentLevel();
            return;
        }
        if (gameState.screen !== 'playing') return;

        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const mx = (e.clientX - rect.left) * scaleX;
        const my = (e.clientY - rect.top) * scaleY;
        if (mx >= 866 && mx <= 912 && my >= 27 && my <= 55) {
            pauseGame();
            return;
        }

        if (gameState.screen === 'playing' && gameState.phase === 'reconstruct') {
            const optionIndex = FINAL_FRAGMENT_OPTIONS.findIndex((_, index) => {
                const x = 54 + index * 142;
                const y = canvas.height - 78;
                return mx >= x && mx <= x + 128 && my >= y && my <= y + 56;
            });
            if (optionIndex >= 0) {
                handleFragmentInput(FINAL_FRAGMENT_OPTIONS[optionIndex]);
            }
            return;
        }
        if (gameState.screen !== 'playing' || gameState.phase !== 'decode') return;

        for (const btn of decoderButtons) {
            if (mx >= btn.x && mx <= btn.x + btn.w && my >= btn.y && my <= btn.y + btn.h) {
                handleSymbolInput(btn.id);
                break;
            }
        }
    });

    window.addEventListener('keydown', (e) => {
        if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && gameState.screen === 'playing') {
            e.preventDefault();
            pauseGame();
            return;
        }
        if ((e.key === 'p' || e.key === 'P' || e.key === 'Escape') && gameState.screen === 'paused') {
            e.preventDefault();
            resumeGame();
            return;
        }
        if (gameState.screen === 'playing' && gameState.phase === 'route' && e.key.startsWith('Arrow')) {
            e.preventDefault();
        }
        gameState.keysPressed[e.key] = true;
        if ((gameState.screen === 'levelComplete' || gameState.screen === 'levelFailed') && (e.key === 'r' || e.key === 'R')) {
            retryCurrentLevel();
            return;
        }
        if (gameState.screen === 'levelComplete' && gameState.currentLevel < 4 && (e.key === 'n' || e.key === 'N')) {
            document.getElementById('btnNextLevel').click();
            return;
        }
        if (gameState.screen !== 'playing' || gameState.phase !== 'decode') return;
        const keyNum = Number(e.key);
        if (keyNum >= 1 && keyNum <= 4) {
            handleSymbolInput(keyNum - 1);
        }
    });

    window.addEventListener('keyup', (e) => {
        gameState.keysPressed[e.key] = false;
    });

    window.addEventListener('blur', () => {
        gameState.keysPressed = {};
    });

    [['btnSteerLeft', 'ArrowLeft'], ['btnSteerRight', 'ArrowRight']].forEach(([buttonId, key]) => {
        const button = document.getElementById(buttonId);
        const release = () => { gameState.keysPressed[key] = false; };
        button.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            if (gameState.screen === 'playing' && gameState.phase === 'route') {
                gameState.keysPressed[key] = true;
            }
        });
        ['pointerup', 'pointercancel', 'pointerleave'].forEach((eventName) => {
            button.addEventListener(eventName, release);
        });
    });

    document.querySelectorAll('[data-touch-symbol]').forEach((button) => {
        button.addEventListener('click', () => handleSymbolInput(Number(button.dataset.touchSymbol)));
    });
    document.querySelectorAll('[data-touch-fragment]').forEach((button) => {
        button.addEventListener('click', () => handleFragmentInput(button.dataset.touchFragment));
    });
}

function setupMenu() {
    const mainMenu = document.getElementById('mainMenu');
    const howToPanel = document.getElementById('howToPanel');
    const levelPanel = document.getElementById('levelPanel');
    const aboutPanel = document.getElementById('aboutPanel');
    const pausePanel = document.getElementById('pausePanel');
    const btnReturnMenu = document.getElementById('btnReturnMenu');
    const btnNextLevel = document.getElementById('btnNextLevel');
    const btnPause = document.getElementById('btnPause');
    const badgeSector = document.getElementById('badgeSector');
    const badgeStatus = document.getElementById('badgeStatus');
    const btnSound = document.getElementById('btnSound');
    const btnResetProgress = document.getElementById('btnResetProgress');

    const overlays = [mainMenu, howToPanel, levelPanel, aboutPanel, pausePanel];

    function showOverlay(target) {
        overlays.forEach((el) => el.classList.add('hidden'));
        if (target) target.classList.remove('hidden');
    }

    function startLevel(levelNumber) {
        if (!Number.isInteger(levelNumber) || levelNumber < 1 || levelNumber > getHighestUnlockedLevel()) return;

        gameState.currentLevel = levelNumber;
        gameState.screen = 'playing';
        if (levelNumber === 1 || !gameState.continueCampaign) {
            gameState.score = 0;
        }
        gameState.continueCampaign = false;
        gameState.levelScore = 0;
        gameState.levelStartingScore = gameState.score;
        gameState.keysPressed = {};
        gameState.decodedCount = 0;
        gameState.targetDecoded = levelNumber === 1 ? 3 : levelNumber === 2 ? 4 : levelNumber === 3 ? 5 : 6;
        gameState.maxIntegrity = levelNumber === 4 ? 5 : 3;
        gameState.integrity = gameState.maxIntegrity;
        gameState.mistakes = 0;
        gameState.interruptionTimer = 0;
        gameState.feedbackText = '';
        gameState.failureReason = '';
        gameState.timeRemaining = LEVEL_TIME_LIMITS[levelNumber];
        gameState.reconstructionProgress = 0;
        gameState.receivedFragments = [];
        gameState.feedbackTimer = 0;
        generateSignalSequence(Math.min(3 + Math.floor(levelNumber / 2), 5));

        showOverlay(null);
        btnReturnMenu.classList.remove('hidden');
        badgeSector.textContent = `SECTOR: LEVEL ${levelNumber}`;
        badgeStatus.textContent = 'LINK: ACTIVE';
        refreshLevelProgressUI();
        syncGameplayControls();
        startBackgroundMusic();
    }

    document.getElementById('btnPlay').addEventListener('click', () => startLevel(1));
    document.getElementById('btnLevels').addEventListener('click', () => {
        refreshLevelProgressUI();
        showOverlay(levelPanel);
    });
    document.getElementById('btnHowTo').addEventListener('click', () => showOverlay(howToPanel));
    document.getElementById('btnAbout').addEventListener('click', () => showOverlay(aboutPanel));

    btnSound.addEventListener('click', () => {
        gameState.soundEnabled = !gameState.soundEnabled;
        btnSound.textContent = gameState.soundEnabled ? 'Sound: ON' : 'Sound: OFF';
        saveProgress();
        if (gameState.soundEnabled && gameState.screen === 'playing') {
            startBackgroundMusic();
        } else {
            stopBackgroundMusic();
        }
    });

    document.querySelectorAll('[data-back]').forEach((btn) => {
        btn.addEventListener('click', () => showOverlay(mainMenu));
    });

    document.querySelectorAll('.level-card').forEach((card) => {
        card.addEventListener('click', () => {
            const level = Number(card.dataset.level) || 1;
            startLevel(level);
        });
    });

    btnNextLevel.addEventListener('click', () => {
        gameState.continueCampaign = true;
        startLevel(gameState.currentLevel + 1);
    });

    btnPause.addEventListener('click', pauseGame);
    document.getElementById('btnResume').addEventListener('click', resumeGame);
    document.getElementById('btnRestart').addEventListener('click', retryCurrentLevel);
    document.getElementById('btnPauseMenu').addEventListener('click', () => btnReturnMenu.click());

    btnReturnMenu.addEventListener('click', () => {
        gameState.screen = 'menu';
        gameState.signalActive = false;
        gameState.continueCampaign = false;
        gameState.keysPressed = {};
        stopBackgroundMusic();
        showOverlay(mainMenu);
        btnReturnMenu.classList.add('hidden');
        badgeSector.textContent = 'SECTOR: ORION-7';
        badgeStatus.textContent = 'LINK: STANDBY';
        syncGameplayControls();
    });

    btnResetProgress.addEventListener('click', () => {
        if (!window.confirm('Reset all completed levels, best scores, and saved sound settings?')) return;
        completedLevels.clear();
        bestScores.clear();
        gameState.soundEnabled = true;
        btnSound.textContent = 'Sound: ON';
        try {
            window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
        } catch (error) {
            console.error('Unable to reset saved game progress.', error);
        }
        refreshLevelProgressUI();
    });

    document.querySelectorAll('button').forEach((button) => {
        button.addEventListener('click', () => playTone(420, 0.035, 'triangle', 0.012));
    });

    btnSound.textContent = gameState.soundEnabled ? 'Sound: ON' : 'Sound: OFF';
    refreshLevelProgressUI();
}

window.addEventListener('DOMContentLoaded', () => {
    setupMenu();
    setupControls();
    render();
});
