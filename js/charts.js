function setup(canvas) {
  const { width } = canvas.getBoundingClientRect();
  const height = 180, ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(width * ratio)); canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.font = '12px system-ui';
  return { ctx, width, height };
}

function grid(ctx, width, height, max, label) {
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = 12 + i * (height - 42) / 4;
    ctx.strokeStyle = '#28303e'; ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(width - 8, y); ctx.stroke();
    ctx.fillStyle = '#8b98ac'; ctx.fillText((max * (4 - i) / 4).toFixed(max === 8 ? 0 : 1), 0, y + 4);
  }
  ctx.fillStyle = '#8b98ac'; ctx.fillText(label, 32, height - 4);
}

export function drawEntropy(canvas, points) {
  const { ctx, width, height } = setup(canvas);
  grid(ctx, width, height, 8, 'Recent sampled frames · up to 120');
  if (!points.length) { ctx.fillStyle = '#98a5b8'; ctx.fillText('Waiting for measured frames', 48, 88); return; }
  ctx.strokeStyle = '#b29aff'; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach((point, i) => {
    const x = 32 + i / Math.max(1, points.length - 1) * (width - 42);
    const y = 12 + (8 - point) / 8 * (height - 42);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    if (points.length === 1) { ctx.arc(x, y, 2, 0, Math.PI * 2); }
  });
  ctx.stroke();
}

export function drawDistribution(canvas, counts) {
  const { ctx, width, height } = setup(canvas);
  const total = counts?.reduce((a, b) => a + b, 0) || 0;
  const max = total ? Math.max(...counts) / total * 100 : 1;
  grid(ctx, width, height, max, 'Byte value 0–255 · frequency (%)');
  if (!total) { ctx.fillStyle = '#98a5b8'; ctx.fillText('No byte distribution yet', 48, 88); return; }
  const step = (width - 42) / 256;
  ctx.fillStyle = '#eaa469';
  counts.forEach((count, i) => {
    const bar = (count / total * 100) / max * (height - 42);
    ctx.fillRect(32 + i * step, height - 30 - bar, Math.max(0.6, step * 0.85), bar);
  });
}
