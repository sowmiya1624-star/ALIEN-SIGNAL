const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

function init() {
    ctx.fillStyle = '#090d1f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 28px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('G0183: ALIEN SIGNAL', canvas.width / 2, canvas.height / 2 - 16);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px "Segoe UI", sans-serif';
    ctx.fillText('Communication Terminal Initialized', canvas.width / 2, canvas.height / 2 + 20);
}

window.addEventListener('DOMContentLoaded', init);
