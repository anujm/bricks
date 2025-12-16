(function attachBricksAssets() {
  function withCanvas(size, drawFn) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');
    drawFn(g, size);
    return c;
  }

  function makeBrickSkin(color = '#34d399', accent = '#14b8a6') {
    return withCanvas(96, (g, s) => {
      g.fillStyle = '#0f172a';
      g.fillRect(0, 0, s, s);
      const grad = g.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, `${color}e6`);
      grad.addColorStop(0.6, `${color}aa`);
      grad.addColorStop(1, `${color}80`);
      g.fillStyle = grad;
      g.fillRect(6, 6, s - 12, s - 12);
      g.strokeStyle = `${accent}aa`;
      g.lineWidth = 3;
      g.strokeRect(8, 8, s - 16, s - 16);
      g.fillStyle = 'rgba(255,255,255,0.15)';
      g.fillRect(10, 10, s - 20, 12);
      g.fillStyle = `${accent}cc`;
      [[14, 20], [s - 20, 14], [s / 2, s / 2], [s / 3, s - 18], [s - 18, s - 18]].forEach(
        ([x, y]) => {
          g.beginPath();
          g.arc(x, y, 4, 0, Math.PI * 2);
          g.fill();
        }
      );
    });
  }

  function makePaddleSkin() {
    const w = 320;
    const h = 42;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.5, '#38bdf8');
    grad.addColorStop(1, '#0ea5e9');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(8, 6, w - 16, 10);
    g.strokeStyle = 'rgba(255,255,255,0.25)';
    g.lineWidth = 2;
    g.strokeRect(2, 2, w - 4, h - 4);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.strokeRect(1, 1, w - 2, h - 2);
    return c;
  }

  function makeBallSkin(color = '#f97316') {
    const size = 64;
    return withCanvas(size, (g) => {
      const grad = g.createRadialGradient(size / 2 - 6, size / 2 - 6, 4, size / 2, size / 2, 24);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.3, color);
      grad.addColorStop(1, 'rgba(0,0,0,0.45)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(size / 2, size / 2, 20, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.3)';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(size / 2 - 4, size / 2 - 4, 8, -Math.PI / 2, Math.PI / 2);
      g.stroke();
    });
  }

  function makeDecal(color = '#38bdf8') {
    return withCanvas(96, (g, s) => {
      g.strokeStyle = `${color}aa`;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(s / 2, s / 2, 24, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = `${color}66`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(s / 2, s / 2, 34, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = `${color}44`;
      g.beginPath();
      g.moveTo(s / 2 - 10, s / 2 - 10);
      g.lineTo(s / 2 + 22, s / 2 + 22);
      g.stroke();
    });
  }

  window.bricksAssets = {
    makeBrickSkin,
    makePaddleSkin,
    makeBallSkin,
    makeDecal,
  };
})();
