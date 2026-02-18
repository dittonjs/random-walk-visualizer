(function () {
  const DIRECTIONS = [
    { x: 0, y: -1 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
    { x: 1, y: 0 }
  ];

  function key(p) {
    return p.x + ',' + p.y;
  }

  function runRandomWalk(minSteps, maxSteps, walkChance, disallowLoops) {
    const steps = minSteps + Math.floor(Math.random() * (maxSteps - minSteps + 1));
    const path = [{ x: 0, y: 0 }];
    let x = 0;
    let y = 0;
    const visited = disallowLoops ? new Set([key({ x: 0, y: 0 })]) : null;

    for (let i = 0; i < steps; i++) {
      if (Math.random() < walkChance) {
        let candidates = DIRECTIONS;
        if (disallowLoops) {
          candidates = DIRECTIONS.filter(function (d) {
            const nx = x + d.x;
            const ny = y + d.y;
            return !visited.has(key({ x: nx, y: ny }));
          });
        }
        if (candidates.length === 0) continue;
        const d = candidates[Math.floor(Math.random() * candidates.length)];
        x += d.x;
        y += d.y;
        if (disallowLoops) visited.add(key({ x: x, y: y }));
        path.push({ x: x, y: y });
      }
    }

    return path;
  }

  function runBranchedWalk(minSteps, maxSteps, disallowLoops) {
    const steps = minSteps + Math.floor(Math.random() * (maxSteps - minSteps + 1));
    const additions = [{ room: { x: 0, y: 0 }, parent: null }];
    const rooms = new Map();
    rooms.set(key({ x: 0, y: 0 }), true);
    const frontier = [{ x: 0, y: 0 }];

    function getNeighbors(p) {
      return DIRECTIONS.map(function (d) {
        return { x: p.x + d.x, y: p.y + d.y };
      });
    }

    for (let n = 0; n < steps && frontier.length > 0; n++) {
      const idx = Math.floor(Math.random() * frontier.length);
      const c = frontier[idx];
      const neighbors = getNeighbors(c);
      const valid = disallowLoops
        ? neighbors.filter(function (nb) { return !rooms.has(key(nb)); })
        : neighbors;
      if (valid.length === 0) {
        frontier.splice(idx, 1);
        n--;
        continue;
      }
      const nb = valid[Math.floor(Math.random() * valid.length)];
      additions.push({ room: { x: nb.x, y: nb.y }, parent: { x: c.x, y: c.y } });
      rooms.set(key(nb), true);
      if (disallowLoops) {
        frontier.push(nb);
      } else {
        if (!frontier.some(function (f) { return f.x === nb.x && f.y === nb.y; })) {
          frontier.push(nb);
        }
      }
    }

    return additions;
  }

  function getBounds(path) {
    if (path.length === 0) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    let minX = path[0].x, maxX = path[0].x;
    let minY = path[0].y, maxY = path[0].y;
    for (let i = 1; i < path.length; i++) {
      const p = path[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, maxX, minY, maxY };
  }

  function getBoundsFromAdditions(additions) {
    if (additions.length === 0) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    const r = additions[0].room;
    let minX = r.x, maxX = r.x, minY = r.y, maxY = r.y;
    for (let i = 1; i < additions.length; i++) {
      const p = additions[i].room;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, maxX, minY, maxY };
  }

  const ROOM_SIZE = 32;   // half-width of square room (side length = 2 * ROOM_SIZE)
  const HALLWAY_WIDTH = 12;

  const camera = { x: 0, y: 0 };
  let currentFrame = {
    mode: 'path',
    pathPrefix: [],
    additionsPrefix: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 }
  };

  function drawPathPrefix(pathPrefix, bounds, canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (pathPrefix.length === 0) return;

    ctx.save();
    ctx.translate(camera.x, camera.y);

    const padding = 40;
    const w = canvas.width - 2 * padding;
    const h = canvas.height - 2 * padding;
    const rangeX = Math.max(bounds.maxX - bounds.minX, 1);
    const rangeY = Math.max(bounds.maxY - bounds.minY, 1);
    const minScale = ROOM_SIZE * 2; // 1 world unit >= one room width so adjacent rooms don't overlap
    const scale = Math.max(minScale, Math.min(w / rangeX, h / rangeY));
    const cx = padding + w / 2 - (bounds.minX + bounds.maxX) / 2 * scale;
    const cy = padding + h / 2 - (bounds.minY + bounds.maxY) / 2 * scale;

    function toCanvas(x, y) {
      return {
        x: cx + x * scale,
        y: cy + y * scale
      };
    }

    // Hallways first (under rooms): thick corridor lines between room centers
    ctx.strokeStyle = '#533483';
    ctx.fillStyle = '#533483';
    ctx.lineWidth = HALLWAY_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < pathPrefix.length - 1; i++) {
      const a = toCanvas(pathPrefix[i].x, pathPrefix[i].y);
      const b = toCanvas(pathPrefix[i + 1].x, pathPrefix[i + 1].y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Rooms on top: square rooms centered at each node
    ctx.fillStyle = '#0f3460';
    ctx.strokeStyle = '#e94560';
    ctx.lineWidth = 2;
    for (let i = 0; i < pathPrefix.length; i++) {
      const c = toCanvas(pathPrefix[i].x, pathPrefix[i].y);
      const half = ROOM_SIZE;
      ctx.fillRect(c.x - half, c.y - half, half * 2, half * 2);
      ctx.strokeRect(c.x - half, c.y - half, half * 2, half * 2);
    }

    ctx.restore();
  }

  function drawAdditionsPrefix(additionsPrefix, bounds, canvas) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (additionsPrefix.length === 0) return;

    ctx.save();
    ctx.translate(camera.x, camera.y);

    const padding = 40;
    const w = canvas.width - 2 * padding;
    const h = canvas.height - 2 * padding;
    const rangeX = Math.max(bounds.maxX - bounds.minX, 1);
    const rangeY = Math.max(bounds.maxY - bounds.minY, 1);
    const minScale = ROOM_SIZE * 2;
    const scale = Math.max(minScale, Math.min(w / rangeX, h / rangeY));
    const cx = padding + w / 2 - (bounds.minX + bounds.maxX) / 2 * scale;
    const cy = padding + h / 2 - (bounds.minY + bounds.maxY) / 2 * scale;

    function toCanvas(x, y) {
      return { x: cx + x * scale, y: cy + y * scale };
    }

    ctx.strokeStyle = '#533483';
    ctx.fillStyle = '#533483';
    ctx.lineWidth = HALLWAY_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < additionsPrefix.length; i++) {
      const a = additionsPrefix[i].parent;
      const b = additionsPrefix[i].room;
      const pa = toCanvas(a.x, a.y);
      const pb = toCanvas(b.x, b.y);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    ctx.fillStyle = '#0f3460';
    ctx.strokeStyle = '#e94560';
    ctx.lineWidth = 2;
    for (let i = 0; i < additionsPrefix.length; i++) {
      const c = toCanvas(additionsPrefix[i].room.x, additionsPrefix[i].room.y);
      const half = ROOM_SIZE;
      ctx.fillRect(c.x - half, c.y - half, half * 2, half * 2);
      ctx.strokeRect(c.x - half, c.y - half, half * 2, half * 2);
    }

    ctx.restore();
  }

  function redrawCurrentFrame() {
    if (currentFrame.mode === 'path') {
      drawPathPrefix(currentFrame.pathPrefix, currentFrame.bounds, canvas);
    } else {
      drawAdditionsPrefix(currentFrame.additionsPrefix, currentFrame.bounds, canvas);
    }
  }

  let animationTimeouts = [];

  function clearAnimation() {
    animationTimeouts.forEach(function (id) { clearTimeout(id); });
    animationTimeouts = [];
  }

  function animateDungeonPath(path, delayMs, canvas, generateBtn) {
    clearAnimation();
    if (path.length === 0) {
      generateBtn.disabled = false;
      return;
    }
    const bounds = getBounds(path);
    for (let i = 0; i < path.length; i++) {
      const id = setTimeout(function () {
        const prefix = path.slice(0, i + 1);
        currentFrame = { mode: 'path', pathPrefix: prefix, additionsPrefix: [], bounds: bounds };
        drawPathPrefix(prefix, bounds, canvas);
        if (i === path.length - 1) {
          generateBtn.disabled = false;
          generateBtn.textContent = 'Generate';
        }
      }, i * delayMs);
      animationTimeouts.push(id);
    }
  }

  function animateDungeonAdditions(additions, delayMs, canvas, generateBtn) {
    clearAnimation();
    if (additions.length === 0) {
      generateBtn.disabled = false;
      return;
    }
    const bounds = getBoundsFromAdditions(additions);
    for (let i = 0; i < additions.length; i++) {
      const id = setTimeout(function () {
        const prefix = additions.slice(0, i + 1);
        currentFrame = { mode: 'additions', pathPrefix: [], additionsPrefix: prefix, bounds: bounds };
        drawAdditionsPrefix(prefix, bounds, canvas);
        if (i === additions.length - 1) {
          generateBtn.disabled = false;
          generateBtn.textContent = 'Generate';
        }
      }, i * delayMs);
      animationTimeouts.push(id);
    }
  }

  const canvas = document.getElementById('dungeon');
  const generateBtn = document.getElementById('generateBtn');

  function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    redrawCurrentFrame();
  }

  let dragging = false;
  let lastMouseX = 0;
  let lastMouseY = 0;

  canvas.addEventListener('mousedown', function (e) {
    dragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  });

  canvas.addEventListener('mousemove', function (e) {
    if (dragging) {
      camera.x += e.clientX - lastMouseX;
      camera.y += e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      redrawCurrentFrame();
    }
  });

  canvas.addEventListener('mouseup', function () { dragging = false; });
  canvas.addEventListener('mouseleave', function () { dragging = false; });

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  generateBtn.addEventListener('click', function () {
    const minSteps = Math.max(1, parseInt(document.getElementById('minSteps').value, 10) || 20);
    const maxSteps = Math.max(minSteps, parseInt(document.getElementById('maxSteps').value, 10) || 100);
    const walkChance = Math.max(0, Math.min(1, parseFloat(document.getElementById('walkChance').value) || 0.8));
    const delayMs = Math.max(10, parseInt(document.getElementById('delayMs').value, 10) || 100);
    const disallowLoops = document.getElementById('disallowLoops').checked;
    const allowBranches = document.getElementById('allowBranches').checked;

    generateBtn.disabled = true;
    generateBtn.textContent = 'Running…';

    if (allowBranches) {
      const additions = runBranchedWalk(minSteps, maxSteps, disallowLoops);
      animateDungeonAdditions(additions, delayMs, canvas, generateBtn);
    } else {
      const path = runRandomWalk(minSteps, maxSteps, walkChance, disallowLoops);
      animateDungeonPath(path, delayMs, canvas, generateBtn);
    }
  });
})();
