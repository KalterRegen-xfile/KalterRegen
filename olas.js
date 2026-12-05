/* Olas de orilla para el fondo de KalterRegen.
   Toma el video olas.mp4 y lo convierte en espuma roja con umbral alto:
   solo las partes más claras (la espuma) se ven, sobre un fondo oscuro.
   Uso: <script src="olas.js" defer></script> antes de </body>, junto a noise.js. */
(function () {
  // ===== AJUSTES: cambia estos valores a tu gusto =====
  var CONFIG = {
    video: 'olas.mp4', // archivo de video (debe estar junto a index.html)
    threshold: 0.62,   // umbral: más alto = solo la espuma más blanca (0.45 a 0.85)
    softness: 0.08,    // suavidad del borde de la espuma (0.02 = muy duro, 0.2 = suave)
    intensity: 0.55,   // brillo del rojo, de 0 a 1 (más bajo = más discreto y legible)
    shadows: 0.25,     // cuánto se insinúa el resto del mar y la arena (0 = nada)
    speed: 0.8,        // velocidad del video: 0.5 = lento, 1 = normal
    resolution: 0.7,   // calidad: 1 = nítido y pesado, 0.4 = suave y ligero
    fps: 30            // fotogramas por segundo
  };
  // =====================================================

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
  var gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return; // sin WebGL la página sigue funcionando, solo sin olas

  var video = document.createElement('video');
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('aria-hidden', 'true');
  video.preload = 'auto';
  video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:0;top:0';
  video.src = CONFIG.video;

  document.body.insertBefore(canvas, document.body.firstChild);
  document.body.appendChild(video);

  function fail() { canvas.remove(); video.remove(); }
  video.addEventListener('error', fail);

  var vertex =
    'attribute vec2 aPos;' +
    'void main(){gl_Position=vec4(aPos,0.0,1.0);}';

  var fragment = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform sampler2D uTex;',
    'uniform vec2 uRes;',
    'uniform vec2 uVid;',
    'uniform float uThr;',
    'uniform float uSoft;',
    'uniform float uInt;',
    'uniform float uShadow;',
    'void main(){',
    '  vec2 uv = gl_FragCoord.xy / uRes;',
    '  float ra = uRes.x / uRes.y;',
    '  float va = uVid.x / uVid.y;',
    '  vec2 s = ra > va ? vec2(1.0, va / ra) : vec2(ra / va, 1.0);',   // recorte tipo "cover"
    '  vec2 tuv = (vec2(uv.x, 1.0 - uv.y) - 0.5) * s + 0.5;',
    '  vec3 c = texture2D(uTex, tuv).rgb;',
    '  float lum = dot(c, vec3(0.299, 0.587, 0.114));',
    '  float foam = smoothstep(uThr - uSoft, uThr + uSoft, lum);',
    '  float peak = smoothstep(uThr + 0.12, 0.95, lum);',
    '  vec3 bg = vec3(0.043, 0.020, 0.024);',
    '  vec3 shade = vec3(0.30, 0.04, 0.06) * lum * lum * uShadow;',
    '  vec3 red = mix(vec3(0.80, 0.12, 0.16), vec3(0.98, 0.42, 0.40), peak);',
    '  vec3 col = bg + shade + red * foam * uInt;',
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
  if (!vs || !fs) { fail(); return; }

  var program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { fail(); return; }
  gl.useProgram(program);

  var buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aPos = gl.getAttribLocation(program, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  var texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  var uRes = gl.getUniformLocation(program, 'uRes');
  var uVid = gl.getUniformLocation(program, 'uVid');
  gl.uniform1f(gl.getUniformLocation(program, 'uThr'), CONFIG.threshold);
  gl.uniform1f(gl.getUniformLocation(program, 'uSoft'), CONFIG.softness);
  gl.uniform1f(gl.getUniformLocation(program, 'uInt'), CONFIG.intensity);
  gl.uniform1f(gl.getUniformLocation(program, 'uShadow'), CONFIG.shadows);

  function resize() {
    var w = Math.max(2, Math.round(window.innerWidth * CONFIG.resolution));
    var h = Math.max(2, Math.round(window.innerHeight * CONFIG.resolution));
    canvas.width = w;
    canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.uniform2f(uRes, w, h);
  }

  var hasFrame = false;
  function draw() {
    if (video.readyState < 2 || !video.videoWidth) return;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    gl.uniform2f(uVid, video.videoWidth, video.videoHeight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    hasFrame = true;
  }

  var raf = 0, last = 0, lastTime = -1;
  function frame(now) {
    raf = 0;
    if (document.hidden) return;
    if (now - last >= 1000 / CONFIG.fps && video.currentTime !== lastTime) {
      last = now;
      lastTime = video.currentTime;
      draw();
    }
    raf = requestAnimationFrame(frame);
  }

  function play() {
    video.playbackRate = CONFIG.speed;
    var p = video.play();
    if (p && p.catch) p.catch(function () { draw(); }); // si el navegador no deja reproducir, queda un fotograma fijo
  }

  function wake() {
    if (document.hidden) { video.pause(); return; }
    if (reduce) { draw(); return; }            // con "reducir movimiento": una imagen fija
    play();
    if (!raf) raf = requestAnimationFrame(frame);
  }

  video.addEventListener('loadeddata', function () {
    if (reduce) { video.currentTime = 6; }     // fotograma bonito para la imagen fija
    draw();
    wake();
  });
  video.addEventListener('seeked', function () { if (reduce) draw(); });

  var timer;
  window.addEventListener('resize', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { resize(); if (hasFrame) draw(); }, 150);
  });
  document.addEventListener('visibilitychange', wake);

  resize();
})();
