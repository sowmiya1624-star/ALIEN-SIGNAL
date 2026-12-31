const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const ALIEN_SYMBOLS = [
    { id: 0, symbol: '◈', label: 'ALPHA', color: '#22d3ee', key: '1' },
    { id: 1, symbol: '⬡', label: 'BETA',  color: '#a855f7', key: '2' },
    { id: 2, symbol: '△', label: 'GAMMA', color: '#38bdf8', key: '3' },
    { id: 3, symbol: '◎', label: 'DELTA', color: '#f472b6', key: '4' }
];

const gameState = {
    screen: 'menu', // 'menu' | 'playing'
    currentLevel: 1,
    soundEnabled: true,
    score: 0,
    decodedCount: 0,
    signalSequence: [],
    playerProgress: 0,
    signalActive: false,
    signalPacketY: 90,
    feedbackText: '',
    feedbackColor: '#22d3ee',
    feedbackTimer: 0
};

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

function generateSignalSequence(length = 3) {
    const seq = [];
    for (let i = 0; i < length; i++) {
        seq.push(Math.floor(Math.random() * ALIEN_SYMBOLS.length));
    }
    gameState.signalSequence = seq;
    gameState.playerProgress = 0;
    gameState.signalActive = true;
    gameState.signalPacketY = 95;
}

function setFeedback(text, color) {
    gameState.feedbackText = text;
    gameState.feedbackColor = color;
    gameState.feedbackTimer = 45;
}

function handleSymbolInput(symbolIndex) {
    if (gameState.screen !== 'playing' || !gameState.signalActive) return;

    const expected = gameState.signalSequence[gameState.playerProgress];
    if (symbolIndex === expected) {
        gameState.playerProgress += 1;
        setFeedback('LOCKED', '#22d3ee');

        if (gameState.playerProgress >= gameState.signalSequence.length) {
            gameState.score += 100 * gameState.currentLevel;
            gameState.decodedCount += 1;
            setFeedback('SIGNAL DECODED!', '#4ade80');
            generateSignalSequence(Math.min(3 + Math.floor(gameState.currentLevel / 2), 5));
        }
    } else {
        gameState.playerProgress = 0;
        setFeedback('SIGNAL MISMATCH', '#f87171');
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

function drawGameplayUI() {
    if (gameState.screen !== 'playing') return;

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
    ctx.fillText(`LEVEL ${gameState.currentLevel}`, 44, 46);

    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'center';
    ctx.fillText(`DECODED: ${gameState.decodedCount}`, cx, 46);

    ctx.fillStyle = '#a855f7';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE: ${gameState.score}`, canvas.width - 44, 46);

    // Alien Message Display
    const seqLen = gameState.signalSequence.length;
    const boxW = Math.max(280, seqLen * 68 + 40);
    ctx.fillStyle = 'rgba(9, 15, 34, 0.9)';
    ctx.strokeStyle = '#a855f7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - boxW / 2, 82, boxW, 74, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 11px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('INCOMING ALIEN SIGNAL', cx, 100);

    const startX = cx - ((seqLen - 1) * 60) / 2;
    gameState.signalSequence.forEach((symIdx, i) => {
        const sym = ALIEN_SYMBOLS[symIdx];
        const x = startX + i * 60;
        const y = 132;
        const isDecoded = i < gameState.playerProgress;

        ctx.fillStyle = isDecoded ? 'rgba(74, 222, 128, 0.2)' : 'rgba(15, 23, 42, 0.9)';
        ctx.strokeStyle = isDecoded ? '#4ade80' : sym.color;
        ctx.lineWidth = isDecoded ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isDecoded ? '#4ade80' : sym.color;
        ctx.font = 'bold 20px "Segoe UI", sans-serif';
        ctx.fillText(sym.symbol, x, y + 7);
    });

    // Animated incoming signal packet
    if (gameState.signalActive) {
        gameState.signalPacketY += 0.9;
        if (gameState.signalPacketY > canvas.height - 210) {
            gameState.signalPacketY = 165;
        }
        ctx.fillStyle = '#22d3ee';
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(cx, gameState.signalPacketY, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    // Feedback message
    if (gameState.feedbackTimer > 0) {
        gameState.feedbackTimer -= 1;
        ctx.fillStyle = gameState.feedbackColor;
        ctx.font = 'bold 16px "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(gameState.feedbackText, cx, canvas.height - 100);
    }

    // Signal Decoding Interface (4 interactive buttons)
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

    ctx.restore();
}

function render() {
    time += 1;
    drawSpaceBackground();
    drawStars();
    drawPlanets();
    drawAlienSignals();
    drawCommunicationStation();
    drawGameplayUI();

    requestAnimationFrame(render);
}

function setupControls() {
    canvas.addEventListener('click', (e) => {
        if (gameState.screen !== 'playing') return;

        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const mx = (e.clientX - rect.left) * scaleX;
        const my = (e.clientY - rect.top) * scaleY;

        for (const btn of decoderButtons) {
            if (mx >= btn.x && mx <= btn.x + btn.w && my >= btn.y && my <= btn.y + btn.h) {
                handleSymbolInput(btn.id);
                break;
            }
        }
    });

    window.addEventListener('keydown', (e) => {
        if (gameState.screen !== 'playing') return;
        const keyNum = Number(e.key);
        if (keyNum >= 1 && keyNum <= 4) {
            handleSymbolInput(keyNum - 1);
        }
    });
}

function setupMenu() {
    const mainMenu = document.getElementById('mainMenu');
    const howToPanel = document.getElementById('howToPanel');
    const levelPanel = document.getElementById('levelPanel');
    const aboutPanel = document.getElementById('aboutPanel');
    const btnReturnMenu = document.getElementById('btnReturnMenu');
    const badgeSector = document.getElementById('badgeSector');
    const badgeStatus = document.getElementById('badgeStatus');
    const btnSound = document.getElementById('btnSound');

    const overlays = [mainMenu, howToPanel, levelPanel, aboutPanel];

    function showOverlay(target) {
        overlays.forEach((el) => el.classList.add('hidden'));
        if (target) target.classList.remove('hidden');
    }

    function startLevel(levelNumber) {
        gameState.currentLevel = levelNumber;
        gameState.screen = 'playing';
        gameState.score = 0;
        gameState.decodedCount = 0;
        gameState.feedbackTimer = 0;
        generateSignalSequence(Math.min(3 + Math.floor(levelNumber / 2), 5));

        showOverlay(null);
        btnReturnMenu.classList.remove('hidden');
        badgeSector.textContent = `SECTOR: LEVEL ${levelNumber}`;
        badgeStatus.textContent = 'LINK: ACTIVE';
    }

    document.getElementById('btnPlay').addEventListener('click', () => startLevel(1));
    document.getElementById('btnLevels').addEventListener('click', () => showOverlay(levelPanel));
    document.getElementById('btnHowTo').addEventListener('click', () => showOverlay(howToPanel));
    document.getElementById('btnAbout').addEventListener('click', () => showOverlay(aboutPanel));

    btnSound.addEventListener('click', () => {
        gameState.soundEnabled = !gameState.soundEnabled;
        btnSound.textContent = gameState.soundEnabled ? 'Sound: ON' : 'Sound: OFF';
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

    btnReturnMenu.addEventListener('click', () => {
        gameState.screen = 'menu';
        gameState.signalActive = false;
        showOverlay(mainMenu);
        btnReturnMenu.classList.add('hidden');
        badgeSector.textContent = 'SECTOR: ORION-7';
        badgeStatus.textContent = 'LINK: STANDBY';
    });
}

window.addEventListener('DOMContentLoaded', () => {
    setupMenu();
    setupControls();
    render();
});
