/* Grano de película para KalterRegen.
   Adaptado del componente Noise de React Bits (reactbits.dev) a JavaScript simple, sin React.
   Uso: <script src="noise.js" defer></script> justo antes de </body>. */
(function () {
  // ===== AJUSTES: cambia estos valores a tu gusto =====
  var CONFIG = {
    opacity: 0.14,       // fuerza del grano, de 0 a 1
    size: 1,             // tamaño de cada grano en píxeles
    fps: 12,             // veces por segundo que cambia el grano (0 = quieto)
    blendMode: 'overlay',// normal, overlay, soft-light, multiply, screen, difference
    contrast: 0.6,       // 0 = grano fino y suave, 1 = grano duro
    colored: false,      // true = grano de colores
    dust: 0.25,          // motas y pelos de polvo, de 0 a 1
    scratches: 0.12,     // rayones verticales, de 0 a 1
    scanlines: 0,        // líneas horizontales de pantalla antigua, de 0 a 1
    flicker: 0.2,        // parpadeo del grano, de 0 a 1
    zIndex: 20           // por encima del contenido (no bloquea clics)
  };
  // =====================================================

  var TILE = 256;
  var TAU = Math.PI * 2;
  var BLENDS = ['normal', 'overlay', 'soft-light', 'multiply', 'screen', 'difference'];
  var clamp = function (v, min, max) { return Math.min(max, Math.max(min, v)); };

  var s = {
    opacity: clamp(CONFIG.opacity, 0, 1),
    size: Math.max(0.5, CONFIG.size),
    fps: clamp(CONFIG.fps, 0, 60),
    flicker: clamp(CONFIG.flicker, 0, 1),
    dust: clamp(CONFIG.dust, 0, 1),
    scratches: clamp(CONFIG.scratches, 0, 1),
    scanlines: clamp(CONFIG.scanlines, 0, 1)
  };
  var blend = BLENDS.indexOf(CONFIG.blendMode) >= 0 ? CONFIG.blendMode : 'normal';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Estilos de las capas
  var style = document.createElement('style');
  style.textContent =
    '.noise-layer{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}' +
    '.noise-grain{background-repeat:repeat;image-rendering:pixelated}' +
    '.noise-lines{background-image:repeating-linear-gradient(to bottom,rgba(0,0,0,.55) 0,rgba(0,0,0,.55) 1px,transparent 1px,transparent 3px)}';
  document.head.appendChild(style);

  function layer(tag, cls) {
    var el = document.createElement(tag);
    el.className = 'noise-layer ' + cls;
    el.style.zIndex = CONFIG.zIndex;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    return el;
  }

  // ---------- Grano ----------
  function generator(seed) {
    var state = seed >>> 0 || 1;
    return function () {
      state = (state + 0x6d2b79f5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paintTile(contrast, colored) {
    var c = document.createElement('canvas');
    c.width = TILE; c.height = TILE;
    var ctx = c.getContext('2d');
    if (!ctx) return null;
    var image = ctx.createImageData(TILE, TILE);
    var data = image.data;
    var random = generator(1013904223);
    var range = 0.5 + contrast * 1.1;
    var sample = function () { return clamp(0.5 + (random() + random() - 1) * range, 0, 1) * 255; };
    for (var i = 0; i < data.length; i += 4) {
      var v = sample();
      data[i] = v;
      data[i + 1] = colored ? sample() : v;
      data[i + 2] = colored ? sample() : v;
      data[i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return c;
  }

  var grain = layer('div', 'noise-grain');
  grain.style.opacity = s.opacity;
  grain.style.mixBlendMode = blend;
  grain.style.backgroundSize = (TILE * s.size) + 'px ' + (TILE * s.size) + 'px';
  var tile = paintTile(clamp(CONFIG.contrast, 0, 1), CONFIG.colored);
  if (tile && tile.toBlob) {
    tile.toBlob(function (blob) {
      if (blob) grain.style.backgroundImage = 'url("' + URL.createObjectURL(blob) + '")';
    });
  }

  // ---------- Líneas de pantalla ----------
  var lines = null;
  if (s.scanlines > 0) {
    lines = layer('div', 'noise-lines');
    lines.style.opacity = s.scanlines;
    lines.style.mixBlendMode = blend;
  }

  // ---------- Polvo y rayones ----------
  var dustCanvas = layer('canvas', 'noise-dust');
  var ctx = dustCanvas.getContext('2d');
  var scratchList = [];
  var width = 1, height = 1;

  function drawSpeck(x, y, radius, tone, alpha) {
    var lobes = 1 + Math.floor(Math.random() * 3);
    for (var k = 0; k < lobes; k++) {
      var ox = x + (Math.random() - 0.5) * radius * 1.4;
      var oy = y + (Math.random() - 0.5) * radius * 1.4;
      var size = radius * (0.55 + Math.random() * 0.5);
      var fill = ctx.createRadialGradient(ox, oy, 0, ox, oy, size);
      fill.addColorStop(0, 'rgba(' + tone + ', ' + alpha + ')');
      fill.addColorStop(0.55, 'rgba(' + tone + ', ' + (alpha * 0.85) + ')');
      fill.addColorStop(1, 'rgba(' + tone + ', 0)');
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(ox, oy, size, 0, TAU);
      ctx.fill();
    }
  }

  function drawHair() {
    var x = Math.random() * width;
    var y = Math.random() * height;
    var length = 14 + Math.random() * 46;
    var angle = Math.random() * TAU;
    var bend = (Math.random() - 0.5) * length * 0.9;
    var ex = x + Math.cos(angle) * length;
    var ey = y + Math.sin(angle) * length;
    var cx = (x + ex) / 2 - Math.sin(angle) * bend;
    var cy = (y + ey) / 2 + Math.cos(angle) * bend;
    ctx.strokeStyle = 'rgba(16, 12, 9, ' + (0.4 + Math.random() * 0.35) + ')';
    ctx.lineWidth = 0.6 + Math.random() * 0.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(cx, cy, ex, ey);
    ctx.stroke();
  }

  function paintDust(step) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, dustCanvas.width, dustCanvas.height);
    if (s.dust <= 0 && s.scratches <= 0 && scratchList.length === 0) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var area = (width * height) / 400000;

    if (s.dust > 0) {
      var specks = Math.round(s.dust * 42 * area * (0.6 + Math.random() * 0.8));
      for (var i = 0; i < specks; i++) {
        var light = Math.random() < 0.3;
        drawSpeck(
          Math.random() * width,
          Math.random() * height,
          0.6 + Math.pow(Math.random(), 2.5) * 3.4,
          light ? '255, 250, 240' : '18, 14, 10',
          0.6 + Math.random() * 0.35
        );
      }
      var hairs = Math.random() < s.dust * 0.7 ? 1 + Math.floor(Math.random() * s.dust * 2.4) : 0;
      for (var h = 0; h < hairs; h++) drawHair();
    }

    if (step) {
      if (scratchList.length < 3 && Math.random() < s.scratches * 0.06) {
        scratchList.push({
          x: Math.random() * width,
          age: 0,
          life: 0.6 + Math.random() * 2.6,
          weight: 0.6 + Math.random() * 0.8,
          light: Math.random() < 0.7,
          phase: Math.random() * TAU
        });
      }
      for (var j = scratchList.length - 1; j >= 0; j--) {
        var sc = scratchList[j];
        sc.age += step;
        sc.x += (Math.random() - 0.5) * 1.2;
        if (sc.age >= sc.life) scratchList.splice(j, 1);
      }
    }
    scratchList.forEach(function (sc) {
      var fade = Math.min(1, sc.age / 0.15, (sc.life - sc.age) / 0.3);
      var alpha = (0.25 + Math.random() * 0.35) * fade;
      ctx.strokeStyle = sc.light ? 'rgba(255, 252, 245, ' + alpha + ')' : 'rgba(14, 11, 8, ' + alpha + ')';
      ctx.lineWidth = sc.weight;
      ctx.beginPath();
      for (var y = 0; y <= height; y += 24) {
        var x = sc.x + Math.sin(y * 0.012 + sc.phase) * 1.4;
        if (y === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
  }

  function resize() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    dustCanvas.width = Math.round(width * dpr);
    dustCanvas.height = Math.round(height * dpr);
    paintDust(0);
  }

  // ---------- Animación ----------
  var raf = 0, last = 0, roll = 0;

  function tick(now) {
    raf = 0;
    var rate = reduce ? 0 : s.fps;
    if (rate > 0 && now - last >= 1000 / rate) {
      var step = last ? Math.min(0.2, (now - last) / 1000) : 1 / rate;
      last = now;
      var span = TILE * s.size;
      grain.style.backgroundPosition = (Math.random() * span).toFixed(1) + 'px ' + (Math.random() * span).toFixed(1) + 'px';
      grain.style.opacity = String(s.opacity * (1 - s.flicker * Math.random() * 0.7));
      roll = (roll + 1) % 3;
      if (lines) lines.style.backgroundPosition = '0 ' + roll + 'px';
      paintDust(step);
    }
    if (!document.hidden && rate > 0) raf = requestAnimationFrame(tick);
  }

  function wake() {
    if (!raf && !document.hidden && !reduce && s.fps > 0) raf = requestAnimationFrame(tick);
  }

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(resize, 150);
  });
  document.addEventListener('visibilitychange', wake);

  resize();
  wake();
})();
