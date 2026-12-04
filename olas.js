/* Olas de orilla para el fondo de KalterRegen.
   Espuma roja con umbral alto: solo las crestas más fuertes se ven, como encaje sobre la arena.
   Uso: <script src="olas.js" defer></script> antes de </body>, junto a noise.js. */
(function () {
  // ===== AJUSTES: cambia estos valores a tu gusto =====
  var CONFIG = {
    intensity: 0.45,   // brillo de las olas, de 0 a 1 (más bajo = más discreto y legible)
    speed: 1,          // velocidad: 0.5 = lento, 2 = rápido
    threshold: 0.62,   // umbral: más alto = espuma más fina y escasa (0.5 a 0.8)
    bands: 3.2,        // cuántas olas caben en la pantalla
    resolution: 0.6,   // calidad: 1 = nítido y pesado, 0.4 = suave y ligero
    fps: 30            // fotogramas por segundo
  };
  // =====================================================

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  var gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return; // sin WebGL la página sigue funcionando, solo sin olas
  document.body.insertBefore(canvas, document.body.firstChild);

  var vertex =
    'attribute vec2 aPos;' +
    'void main(){gl_Position=vec4(aPos,0.0,1.0);}';

  var fragment = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uRes;',
    'uniform float uTime;',
    'uniform float uThr;',
    'uniform float uInt;',
    'uniform float uBands;',
    'float hash(vec2 p){',
    '  p = fract(p * vec2(123.34, 456.21));',
    '  p += dot(p, p + 45.32);',
    '  return fract(p.x * p.y);',
    '}',
    'float noise(vec2 p){',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash(i);',
    '  float b = hash(i + vec2(1.0, 0.0));',
    '  float c = hash(i + vec2(0.0, 1.0));',
    '  float d = hash(i + vec2(1.0, 1.0));',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'float fbm(vec2 p){',
    '  float v = 0.0;',
    '  float a = 0.5;',
    '  for (int i = 0; i < 4; i++) {',
    '    v += a * noise(p);',
    '    p = p * 2.03 + vec2(7.1, 3.7);',
    '    a *= 0.5;',
    '  }',
    '  return v;',
    '}',
    // Un tren de olas: x = espuma de la cresta, y = estela mojada detrás
    'vec2 train(vec2 p, float freq, float speed, float seed){',
    '  float wob = fbm(vec2(p.x * 1.6, p.y * 1.1) + vec2(uTime * 0.04 + seed, seed * 2.0));',
    '  float along = p.y * freq + (wob - 0.5) * 1.1 + 0.12 * sin(p.x * 2.3 + seed);',
    '  float saw = fract(along - uTime * speed);',
    '  float lace = fbm(p * vec2(7.0, 4.0) + vec2(uTime * 0.07, seed));',
    '  float v = pow(saw, 6.0) + (lace - 0.5) * 0.75;',
    '  float foam = smoothstep(uThr - 0.025, uThr + 0.025, v);',
    '  float wake = smoothstep(0.2, 1.0, saw) * 0.35;',
    '  return vec2(foam, wake);',
    '}',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uRes;',
    '  vec2 p = vec2(uv.x * uRes.x / uRes.y, uv.y);',
    '  vec2 a = train(p, uBands, 0.055, 1.0);',
    '  vec2 b = train(p, uBands * 1.7, 0.036, 5.0);',
    '  float foam = max(a.x, b.x * 0.6);',
    '  float wake = max(a.y, b.y * 0.6);',
    '  vec3 bg = vec3(0.043, 0.020, 0.024);',
    '  vec3 wet = vec3(0.30, 0.04, 0.06);',
    '  vec3 fc = vec3(0.93, 0.23, 0.26);',
    '  vec3 col = bg + wet * wake * uInt * 0.6 + fc * foam * uInt;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('Olas: error de shader', gl.getShaderInfoLog(sh));
      return null;
    }
    return sh;
  }

  var vs = compile(gl.VERTEX_SHADER, vertex);
  var fs = compile(gl.FRAGMENT_SHADER, fragment);
  if (!vs || !fs) { canvas.remove(); return; }

  var program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(program);

  var buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var uRes = gl.getUniformLocation(program, 'uRes');
  var uTime = gl.getUniformLocation(program, 'uTime');
  gl.uniform1f(gl.getUniformLocation(program, 'uThr'), CONFIG.threshold);
  gl.uniform1f(gl.getUniformLocation(program, 'uInt'), CONFIG.intensity);
  gl.uniform1f(gl.getUniformLocation(program, 'uBands'), CONFIG.bands);

  function resize() {
    var w = Math.max(2, Math.round(window.innerWidth * CONFIG.resolution));
    var h = Math.max(2, Math.round(window.innerHeight * CONFIG.resolution));
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
  }

  function draw(seconds) {
    gl.uniform1f(uTime, seconds % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  var start = performance.now();
  var last = 0;
  var raf = 0;

  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    if (now - last >= 1000 / CONFIG.fps) {
      last = now;
      draw(((now - start) / 1000) * CONFIG.speed + 20);
    }
    raf = requestAnimationFrame(frame);
  }

  function wake() {
    if (reduce) { draw(28); return; }          // con "reducir movimiento": una imagen fija
    if (!raf && !document.hidden) raf = requestAnimationFrame(frame);
  }

  var timer;
  window.addEventListener('resize', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { resize(); wake(); }, 150);
  });
  document.addEventListener('visibilitychange', wake);

  resize();
  wake();
})();
