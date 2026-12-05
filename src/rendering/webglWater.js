const VERT_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SHADER = `#version 300 es
precision highp float;

uniform sampler2D uSceneTex;
uniform sampler2D uWaveTex;
uniform vec2 uResolution;
uniform float uTime;
uniform float uColCount;

in vec2 vUv;
out vec4 outColor;

vec4 sampleRaw(int idx) {
  int maxIdx = int(uColCount) - 1;
  int clamped = clamp(idx, 0, maxIdx);
  vec4 c = texelFetch(uWaveTex, ivec2(clamped, 0), 0);
  float y = c.r + c.g / 255.0;
  float slope = c.b * 2.0 - 1.0;
  return vec4(y, slope, c.a, 1.0);
}

// Catmull-Rom cubic interpolation for silky-smooth waterline & slope
vec4 sampleWave(float xNorm) {
  float fIdx = clamp(xNorm, 0.0, 1.0) * (uColCount - 1.0);
  int i1 = int(floor(fIdx));
  float t = fIdx - float(i1);
  float t2 = t * t;
  float t3 = t2 * t;

  vec4 w0 = sampleRaw(i1 - 1);
  vec4 w1 = sampleRaw(i1);
  vec4 w2 = sampleRaw(i1 + 1);
  vec4 w3 = sampleRaw(i1 + 2);

  float y = 0.5 * (
    (2.0 * w1.x) +
    (-w0.x + w2.x) * t +
    (2.0 * w0.x - 5.0 * w1.x + 4.0 * w2.x - w3.x) * t2 +
    (-w0.x + 3.0 * w1.x - 3.0 * w2.x + w3.x) * t3
  );

  // Smooth averaged slope across neighboring columns to prevent jagged refraction lines
  float slope = mix(
    (w0.y + w1.y + w2.y) / 3.0,
    (w1.y + w2.y + w3.y) / 3.0,
    t
  );
  float foam = mix(w1.z, w2.z, t);
  return vec4(y, slope, foam, 1.0);
}

float causticPattern(vec2 p, float t) {
  float a = sin(p.x * 10.0 + t * 1.25 + cos(p.y * 8.0 - t * 0.95));
  float b = cos(p.y * 11.5 - t * 1.1 + sin(p.x * 9.0 + t * 0.85));
  float v = 1.0 - abs(a * 0.55 + b * 0.45);
  return pow(clamp(v, 0.0, 1.0), 4.0);
}

void main() {
  float yDown = 1.0 - vUv.y;
  vec4 w = sampleWave(vUv.x);
  float surfY = w.x;
  float slope = clamp(w.y * 1.15, -0.85, 0.85);
  float foam = w.z;

  float depthNorm = yDown - surfY;
  float depthPx = depthNorm * uResolution.y;

  // Above the waterline: crisp dry scene
  if (depthPx < 0.0) {
    vec4 airCol = texture(uSceneTex, vUv);
    float crestAura = exp(depthPx * 0.24) * (0.04 + foam * 0.08);
    airCol.rgb += vec3(0.35, 0.86, 0.95) * crestAura;
    outColor = airCol;
    return;
  }

  // Smooth optical refraction through the curved water surface
  float crestFactor = exp(-depthNorm * 3.2);
  float energy = clamp(abs(slope) * 0.95 + foam * 0.85, 0.0, 1.3);

  float rippleX =
    sin(vUv.x * 26.0 + uTime * 2.2 + depthNorm * 14.0) * 0.0028 +
    cos(vUv.x * 52.0 - uTime * 2.8 - depthNorm * 10.0) * 0.0014;
  float rippleY =
    cos(vUv.x * 21.0 - uTime * 1.9 + depthNorm * 12.0) * 0.0024 +
    sin(vUv.x * 42.0 + uTime * 3.1) * 0.0011;

  vec2 refractOffset = vec2(
    (-slope * 0.018 + rippleX * (1.0 + energy * 1.2)) * (0.32 + 0.78 * crestFactor),
    (-abs(slope) * 0.008 + rippleY * (1.0 + energy)) * (0.3 + 0.8 * crestFactor)
  );

  // Subtle chromatic dispersion near wave crests
  float disp = (0.0008 + energy * 0.0024) * (0.2 + 0.8 * crestFactor);
  vec2 uvR = clamp(vUv + refractOffset + vec2(disp, disp * 0.35), 0.001, 0.999);
  vec2 uvG = clamp(vUv + refractOffset, 0.001, 0.999);
  vec2 uvB = clamp(vUv + refractOffset - vec2(disp, disp * 0.35), 0.001, 0.999);

  vec3 waterScene = vec3(
    texture(uSceneTex, uvR).r,
    texture(uSceneTex, uvG).g,
    texture(uSceneTex, uvB).b
  );

  // 3D perspective surface meniscus ribbon
  float ribbonPx = 7.0 + abs(slope) * 14.0 + foam * 8.0;
  float inRibbon = 1.0 - smoothstep(0.0, ribbonPx, depthPx);

  vec2 reflectUv = clamp(vec2(vUv.x + slope * 0.012, 1.0 - (surfY - depthNorm * 0.55)), 0.001, 0.999);
  vec3 reflectedScene = texture(uSceneTex, reflectUv).rgb;
  waterScene = mix(waterScene, max(waterScene, reflectedScene * 0.85 + vec3(0.05, 0.2, 0.26)), inRibbon * 0.32);

  // Crystal-clear emerald-aqua water absorption
  float depthBlend = clamp(depthNorm / 0.58, 0.0, 1.0);
  vec3 shallowTint = vec3(0.14, 0.54, 0.60);
  vec3 deepTint = vec3(0.03, 0.14, 0.19);
  vec3 tint = mix(shallowTint, deepTint, pow(depthBlend, 0.85));

  float lum = dot(waterScene, vec3(0.299, 0.587, 0.114));
  vec3 absorbed = mix(waterScene * vec3(0.78, 0.96, 1.0), waterScene, 0.4);
  vec3 col = mix(absorbed, tint, 0.12 + depthBlend * 0.20);
  col += tint * (0.11 * (1.0 - lum * 0.55));

  // Delicate underwater caustic network (no harsh vertical stripes)
  vec2 causticUV = vec2(vUv.x + depthNorm * (0.28 + slope * 0.25), depthNorm * 1.5);
  float caust = causticPattern(causticUV * vec2(1.2, 1.0), uTime) * exp(-depthNorm * 2.9);
  col += vec3(0.42, 0.90, 0.96) * caust * (0.20 + energy * 0.14);

  // Soft diagonal sunlit water shafts
  float sunShaft = sin((vUv.x + depthNorm * 0.55) * 9.0 + uTime * 0.45) * 0.5 + 0.5;
  col += vec3(0.25, 0.72, 0.80) * pow(sunShaft, 4.0) * exp(-depthNorm * 2.6) * 0.055;

  // Glossy Fresnel ribbon sheen
  col += vec3(0.32, 0.82, 0.92) * inRibbon * (0.14 + energy * 0.12);

  // Subtle dark internal-reflection line just below meniscus
  float subShadow = smoothstep(0.0, 2.2, depthPx) * (1.0 - smoothstep(2.2, 6.5, depthPx));
  col *= 1.0 - subShadow * 0.14;

  // Crisp luminous cyan-white surface meniscus rim
  float meniscus = 1.0 - smoothstep(0.0, 2.2, depthPx);
  float foamGlow = (1.0 - smoothstep(0.0, 10.0, depthPx)) * foam;
  vec3 rimColor = vec3(0.86, 0.98, 1.0);
  col = mix(col, rimColor, clamp(meniscus * 0.88 + foamGlow * 0.36, 0.0, 0.94));

  outColor = vec4(col, 1.0);
}
`;

export class WebGLWaterRenderer {
  constructor(canvas, columnCount) {
    this.canvas = canvas;
    this.columnCount = columnCount;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    this.supported = Boolean(this.gl);
    if (!this.supported) return;

    this.waveBytes = new Uint8Array(columnCount * 4);
    this.initGL();
  }

  compileShader(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error('WebGL2 shader error:', gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  initGL() {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, VERT_SHADER);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, FRAG_SHADER);
    if (!vs || !fs) {
      this.supported = false;
      return;
    }

    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.error('WebGL2 link error:', gl.getProgramInfoLog(prog));
      this.supported = false;
      return;
    }
    this.program = prog;

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.sceneTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.waveTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.waveTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.uSceneLoc = gl.getUniformLocation(prog, 'uSceneTex');
    this.uWaveLoc = gl.getUniformLocation(prog, 'uWaveTex');
    this.uResLoc = gl.getUniformLocation(prog, 'uResolution');
    this.uTimeLoc = gl.getUniformLocation(prog, 'uTime');
    this.uColLoc = gl.getUniformLocation(prog, 'uColCount');
  }

  render(sceneCanvas, width, height, waterSim, time) {
    if (!this.supported) return;
    const gl = this.gl;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    const n = this.columnCount;
    const colW = width / (n - 1);
    for (let i = 0; i < n; i++) {
      const normY = Math.max(0.02, Math.min(0.98, (waterSim.restY + waterSim.heights[i]) / height));
      const yScaled = normY * 255.0;
      const hi = Math.floor(yScaled);
      const lo = Math.floor((yScaled - hi) * 255.0);

      const hPrev = waterSim.heights[Math.max(0, i - 2)];
      const hNext = waterSim.heights[Math.min(n - 1, i + 2)];
      const slope = (hNext - hPrev) / Math.max(1, colW * 4);
      const encodedSlope = Math.max(
        0,
        Math.min(255, Math.round((Math.max(-1, Math.min(1, slope * 0.5)) * 0.5 + 0.5) * 255))
      );

      const foam = Math.max(
        0,
        Math.min(255, Math.round((waterSim.foam[i] + Math.min(0.4, Math.abs(waterSim.velocities[i]) * 0.025)) * 255))
      );

      const o = i * 4;
      this.waveBytes[o] = hi;
      this.waveBytes[o + 1] = lo;
      this.waveBytes[o + 2] = encodedSlope;
      this.waveBytes[o + 3] = foam;
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sceneCanvas);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.waveTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.waveBytes);

    gl.uniform1i(this.uSceneLoc, 0);
    gl.uniform1i(this.uWaveLoc, 1);
    gl.uniform2f(this.uResLoc, width, height);
    gl.uniform1f(this.uTimeLoc, time);
    gl.uniform1f(this.uColLoc, n);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
