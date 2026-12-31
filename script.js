const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const gameState = {
    screen: 'menu', // 'menu' | 'playing'
    currentLevel: 1,
    soundEnabled: true
};

const stars = Array.from({ length: 140 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height,
    radius: Math.random() * 1.6 + 0.4,
    alpha: Math.random() * 0.7 + 0.3,
    twinkleSpeed: Math.random() * 0.02 + 0.005,
    phase: Math.random() * Math.PI * 2
}));

let time = 0;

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
    const cy = canvas.height - 95;

    ctx.save();
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 90, cy + 20, 180, 32, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 20);
    ctx.lineTo(cx - 10, cy - 35);
    ctx.lineTo(cx + 10, cy - 35);
    ctx.lineTo(cx + 24, cy + 20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 45, 34, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();

    const pulse = 6 + Math.sin(time * 0.08) * 2;
    ctx.fillStyle = '#22d3ee';
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy - 62, pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawAlienSignals() {
    const cx = canvas.width / 2;
    const cy = canvas.height - 157;

    ctx.save();
    for (let i = 0; i < 4; i++) {
        const progress = ((time * 0.015) + i * 0.25) % 1;
        const radius = 35 + progress * 220;
        const alpha = (1 - progress) * 0.65;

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

function drawActiveLevelBanner() {
    if (gameState.screen !== 'playing') return;

    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(canvas.width / 2 - 180, 26, 360, 48, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 18px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ACTIVE MISSION // LEVEL ${gameState.currentLevel}`, canvas.width / 2, 56);
    ctx.restore();
}

function render() {
    time += 1;
    drawSpaceBackground();
    drawStars();
    drawPlanets();
    drawAlienSignals();
    drawCommunicationStation();
    drawActiveLevelBanner();

    requestAnimationFrame(render);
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
        showOverlay(mainMenu);
        btnReturnMenu.classList.add('hidden');
        badgeSector.textContent = 'SECTOR: ORION-7';
        badgeStatus.textContent = 'LINK: STANDBY';
    });
}

window.addEventListener('DOMContentLoaded', () => {
    setupMenu();
    render();
});
