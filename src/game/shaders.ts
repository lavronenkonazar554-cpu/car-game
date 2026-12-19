import * as THREE from 'three';

// -----------------------------------------------------------------------------
// 1. Procedural Canvas Textures (Zero-404, SRGB color maps, linear data maps)
// -----------------------------------------------------------------------------

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, Math.min(anisotropy, 16));
  tex.needsUpdate = true;
  return tex;
}

export interface SharedTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltBump: THREE.CanvasTexture;
  sidewalkMap: THREE.CanvasTexture;
  sidewalkBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  buildingBrickMap: THREE.CanvasTexture;
  buildingBrickBump: THREE.CanvasTexture;
  buildingConcreteMap: THREE.CanvasTexture;
  buildingStoneMap: THREE.CanvasTexture;
  buildingBump: THREE.CanvasTexture;
  carFlakeBump: THREE.CanvasTexture;
  interiorDayMap: THREE.CanvasTexture;
  interiorNightMap: THREE.CanvasTexture;
  glowSprite: THREE.CanvasTexture;
  smokeSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createSharedTextures(maxAnisotropy: number): SharedTextures {
  // Asphalt Albedo + Bump (512x512 seamless aggregate)
  const aspCanvas = document.createElement('canvas');
  aspCanvas.width = 512;
  aspCanvas.height = 512;
  const actx = aspCanvas.getContext('2d')!;
  actx.fillStyle = '#2d3138';
  actx.fillRect(0, 0, 512, 512);

  const aspBumpCanvas = document.createElement('canvas');
  aspBumpCanvas.width = 512;
  aspBumpCanvas.height = 512;
  const bctx = aspBumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  // Fine mineral grain
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 24000; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const sz = rnd() < 0.85 ? 1.5 : 3;
    const shade = 34 + Math.floor(rnd() * 34);
    actx.fillStyle = `rgb(${shade},${shade + 2},${shade + 6})`;
    actx.fillRect(x, y, sz, sz);
    const bShade = 85 + Math.floor(rnd() * 90);
    bctx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bctx.fillRect(x, y, sz, sz);
  }
  // Subtle tar crack / patching seams
  actx.strokeStyle = 'rgba(18, 20, 24, 0.55)';
  actx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    actx.beginPath();
    let cx = rnd() * 512;
    let cy = rnd() * 512;
    actx.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rnd() - 0.5) * 48;
      cy += (rnd() - 0.5) * 48;
      actx.lineTo(cx, cy);
    }
    actx.stroke();
  }

  const asphaltMap = configureTexture(new THREE.CanvasTexture(aspCanvas), true, maxAnisotropy, 4, 4);
  const asphaltBump = configureTexture(new THREE.CanvasTexture(aspBumpCanvas), false, maxAnisotropy, 4, 4);

  // Sidewalk concrete slabs (256x256, weathered urban wet concrete)
  const swCanvas = document.createElement('canvas');
  swCanvas.width = 256;
  swCanvas.height = 256;
  const swctx = swCanvas.getContext('2d')!;
  swctx.fillStyle = '#5a5f66';
  swctx.fillRect(0, 0, 256, 256);

  const swBumpCanvas = document.createElement('canvas');
  swBumpCanvas.width = 256;
  swBumpCanvas.height = 256;
  const swbctx = swBumpCanvas.getContext('2d')!;
  swbctx.fillStyle = '#c4c4c4';
  swbctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 6500; i++) {
    const x = rnd() * 256;
    const y = rnd() * 256;
    const v = 72 + Math.floor(rnd() * 34);
    swctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    swctx.fillRect(x, y, 2, 2);
  }
  swctx.strokeStyle = 'rgba(28, 30, 35, 0.72)';
  swctx.lineWidth = 3;
  swbctx.strokeStyle = '#252525';
  swbctx.lineWidth = 4;
  for (let g = 0; g <= 256; g += 64) {
    swctx.beginPath();
    swctx.moveTo(g, 0);
    swctx.lineTo(g, 256);
    swctx.moveTo(0, g);
    swctx.lineTo(256, g);
    swctx.stroke();
    swbctx.beginPath();
    swbctx.moveTo(g, 0);
    swbctx.lineTo(g, 256);
    swbctx.moveTo(0, g);
    swbctx.lineTo(256, g);
    swbctx.stroke();
  }
  const sidewalkMap = configureTexture(new THREE.CanvasTexture(swCanvas), true, maxAnisotropy, 6, 6);
  const sidewalkBump = configureTexture(new THREE.CanvasTexture(swBumpCanvas), false, maxAnisotropy, 6, 6);

  // Soft radial contact shadow
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csctx = csCanvas.getContext('2d')!;
  const grad = csctx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.82)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  csctx.fillStyle = grad;
  csctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // Rich weathered terracotta & clinker running-bond brick facade + matching mortar bump map
  const brCanvas = document.createElement('canvas');
  brCanvas.width = 512;
  brCanvas.height = 512;
  const brctx = brCanvas.getContext('2d')!;
  brctx.fillStyle = '#5c554d'; // deep aged lime mortar
  brctx.fillRect(0, 0, 512, 512);

  const brBumpCanvas = document.createElement('canvas');
  brBumpCanvas.width = 512;
  brBumpCanvas.height = 512;
  const brbctx = brBumpCanvas.getContext('2d')!;
  brbctx.fillStyle = '#242424'; // recessed mortar joints
  brbctx.fillRect(0, 0, 512, 512);

  const bRows = 24;
  const bCols = 8;
  const bh = 512 / bRows;
  const bw = 512 / bCols;
  for (let r = 0; r < bRows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= bCols; c++) {
      const shade = rnd();
      const tint = rnd();
      let red = 112 + Math.floor(shade * 58);
      let grn = 54 + Math.floor(shade * 32);
      let blu = 39 + Math.floor(shade * 22);
      if (tint > 0.84) {
        // Darker clinker brick accent
        red -= 36;
        grn -= 20;
        blu -= 14;
      } else if (tint < 0.14) {
        // Warm kiln-fired ochre brick
        red += 24;
        grn += 22;
        blu += 8;
      }
      const bx = c * bw + off + 2.2;
      const by = r * bh + 2.2;
      const bWidth = bw - 4.4;
      const bHeight = bh - 4.4;
      brctx.fillStyle = `rgb(${Math.max(40, red)},${Math.max(24, grn)},${Math.max(18, blu)})`;
      brctx.fillRect(bx, by, bWidth, bHeight);

      // Subtle top/left highlight bevel and bottom grime
      brctx.fillStyle = 'rgba(255,220,185,0.12)';
      brctx.fillRect(bx, by, bWidth, 2.2);
      brctx.fillStyle = 'rgba(22,12,8,0.22)';
      brctx.fillRect(bx, by + bHeight - 2.6, bWidth, 2.6);

      // Matching bump height with per-brick surface micro variation
      const bumpVal = 175 + Math.floor(shade * 62);
      brbctx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
      brbctx.fillRect(bx, by, bWidth, bHeight);
      for (let sp = 0; sp < 4; sp++) {
        const sx = bx + rnd() * Math.max(2, bWidth - 4);
        const sy = by + rnd() * Math.max(2, bHeight - 3);
        brctx.fillStyle = rnd() > 0.5 ? 'rgba(30,18,12,0.24)' : 'rgba(235,195,155,0.12)';
        brctx.fillRect(sx, sy, 3 + rnd() * 5, 2 + rnd() * 2.5);
        const bv = bumpVal - 28 + Math.floor(rnd() * 45);
        brbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
        brbctx.fillRect(sx, sy, 3, 2);
      }
    }
  }
  // Subtle vertical rainwater weathering streaks
  for (let s = 0; s < 14; s++) {
    const sx = rnd() * 512;
    const sg = brctx.createLinearGradient(sx, 0, sx, 512);
    sg.addColorStop(0, 'rgba(20,16,14,0.18)');
    sg.addColorStop(0.5, 'rgba(20,16,14,0.03)');
    sg.addColorStop(1, 'rgba(20,16,14,0.14)');
    brctx.fillStyle = sg;
    brctx.fillRect(sx, 0, 8 + rnd() * 18, 512);
  }
  const buildingBrickMap = configureTexture(new THREE.CanvasTexture(brCanvas), true, maxAnisotropy, 3, 3);
  const buildingBrickBump = configureTexture(new THREE.CanvasTexture(brBumpCanvas), false, maxAnisotropy, 3, 3);

  // Architectural concrete panel facade
  const coCanvas = document.createElement('canvas');
  coCanvas.width = 256;
  coCanvas.height = 256;
  const coctx = coCanvas.getContext('2d')!;
  coctx.fillStyle = '#8d9299';
  coctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 128 + Math.floor(rnd() * 34);
    coctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    coctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  coctx.strokeStyle = 'rgba(42, 46, 54, 0.45)';
  coctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 64) {
    coctx.beginPath();
    coctx.moveTo(x, 0);
    coctx.lineTo(x, 256);
    coctx.stroke();
  }
  for (let y = 0; y <= 256; y += 64) {
    coctx.beginPath();
    coctx.moveTo(0, y);
    coctx.lineTo(256, y);
    coctx.stroke();
  }
  const buildingConcreteMap = configureTexture(new THREE.CanvasTexture(coCanvas), true, maxAnisotropy, 2, 4);

  // Warm limestone / sandstone facade
  const stCanvas = document.createElement('canvas');
  stCanvas.width = 256;
  stCanvas.height = 256;
  const stctx = stCanvas.getContext('2d')!;
  stctx.fillStyle = '#c4baa8';
  stctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 175 + Math.floor(rnd() * 36);
    stctx.fillStyle = `rgb(${v},${v - 9},${v - 24})`;
    stctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }
  stctx.strokeStyle = 'rgba(90, 82, 70, 0.32)';
  stctx.lineWidth = 2;
  for (let y = 0; y <= 256; y += 32) {
    stctx.beginPath();
    stctx.moveTo(0, y);
    stctx.lineTo(256, y);
    stctx.stroke();
  }
  const buildingStoneMap = configureTexture(new THREE.CanvasTexture(stCanvas), true, maxAnisotropy, 2, 3);

  // Building bump map (reused)
  const bbCanvas = document.createElement('canvas');
  bbCanvas.width = 128;
  bbCanvas.height = 128;
  const bbctx = bbCanvas.getContext('2d')!;
  bbctx.fillStyle = '#888';
  bbctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 3000; i++) {
    const v = 90 + Math.floor(rnd() * 80);
    bbctx.fillStyle = `rgb(${v},${v},${v})`;
    bbctx.fillRect(rnd() * 128, rnd() * 128, 2, 2);
  }
  const buildingBump = configureTexture(new THREE.CanvasTexture(bbCanvas), false, maxAnisotropy, 2, 2);

  // Automotive metallic paint micro-flake bump map
  const flCanvas = document.createElement('canvas');
  flCanvas.width = 128;
  flCanvas.height = 128;
  const flctx = flCanvas.getContext('2d')!;
  flctx.fillStyle = '#808080';
  flctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4200; i++) {
    const v = 108 + Math.floor(rnd() * 44);
    flctx.fillStyle = `rgb(${v},${v},${v})`;
    flctx.fillRect(rnd() * 128, rnd() * 128, 1.5, 1.5);
  }
  const carFlakeBump = configureTexture(new THREE.CanvasTexture(flCanvas), false, maxAnisotropy, 10, 10);

  // Clean zero-NPC interior room maps (kept as fallback/reference)
  const createInteriorCanvas = (lit: boolean) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = lit ? '#161310' : '#1b222c';
    ctx.fillRect(0, 0, 256, 256);

    const rows = 4;
    const cols = 4;
    const rw = 256 / cols;
    const rh = 256 / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const px = col * rw;
        const py = r * rh;
        const active = rnd() < (lit ? 0.65 : 0.25);
        if (lit && active) {
          const palettePick = rnd();
          const rg = ctx.createLinearGradient(px, py, px, py + rh);
          if (palettePick < 0.45) {
            rg.addColorStop(0, '#ffeec2');
            rg.addColorStop(0.6, '#c9964f');
            rg.addColorStop(1, '#3b2b1a');
          } else if (palettePick < 0.78) {
            rg.addColorStop(0, '#dff2ff');
            rg.addColorStop(0.55, '#78a2be');
            rg.addColorStop(1, '#202c38');
          } else {
            rg.addColorStop(0, '#ffd8c2');
            rg.addColorStop(0.55, '#b87654');
            rg.addColorStop(1, '#382218');
          }
          ctx.fillStyle = rg;
          ctx.fillRect(px + 3, py + 3, rw - 6, rh - 6);
        } else {
          const dg = ctx.createLinearGradient(px, py, px, py + rh);
          dg.addColorStop(0, lit ? '#18202c' : '#2a3848');
          dg.addColorStop(1, lit ? '#0d1118' : '#18212b');
          ctx.fillStyle = dg;
          ctx.fillRect(px + 3, py + 3, rw - 6, rh - 6);
        }
        ctx.strokeStyle = '#111419';
        ctx.lineWidth = 4;
        ctx.strokeRect(px + 1, py + 1, rw - 2, rh - 2);
      }
    }
    return c;
  };
  const interiorDayMap = configureTexture(
    new THREE.CanvasTexture(createInteriorCanvas(false)),
    true,
    maxAnisotropy,
    1,
    1
  );
  const interiorNightMap = configureTexture(
    new THREE.CanvasTexture(createInteriorCanvas(true)),
    true,
    maxAnisotropy,
    1,
    1
  );

  // Soft glow sprite (headlights / streetlamp halos)
  const glCanvas = document.createElement('canvas');
  glCanvas.width = 64;
  glCanvas.height = 64;
  const gctx = glCanvas.getContext('2d')!;
  const gg = gctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  gg.addColorStop(0, 'rgba(255,255,255,1)');
  gg.addColorStop(0.28, 'rgba(255,240,210,0.65)');
  gg.addColorStop(1, 'rgba(255,220,160,0)');
  gctx.fillStyle = gg;
  gctx.fillRect(0, 0, 64, 64);
  const glowSprite = new THREE.CanvasTexture(glCanvas);
  glowSprite.colorSpace = THREE.SRGBColorSpace;

  // Soft smoke puff sprite
  const smCanvas = document.createElement('canvas');
  smCanvas.width = 64;
  smCanvas.height = 64;
  const sctx = smCanvas.getContext('2d')!;
  const sg = sctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  sg.addColorStop(0, 'rgba(220,224,230,0.65)');
  sg.addColorStop(0.6, 'rgba(180,188,196,0.28)');
  sg.addColorStop(1, 'rgba(150,158,168,0)');
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 64, 64);
  const smokeSprite = new THREE.CanvasTexture(smCanvas);
  smokeSprite.colorSpace = THREE.SRGBColorSpace;

  return {
    asphaltMap,
    asphaltBump,
    sidewalkMap,
    sidewalkBump,
    contactShadow,
    buildingBrickMap,
    buildingBrickBump,
    buildingConcreteMap,
    buildingStoneMap,
    buildingBump,
    carFlakeBump,
    interiorDayMap,
    interiorNightMap,
    glowSprite,
    smokeSprite,
    dispose: () => {
      asphaltMap.dispose();
      asphaltBump.dispose();
      sidewalkMap.dispose();
      sidewalkBump.dispose();
      contactShadow.dispose();
      buildingBrickMap.dispose();
      buildingBrickBump.dispose();
      buildingConcreteMap.dispose();
      buildingStoneMap.dispose();
      buildingBump.dispose();
      carFlakeBump.dispose();
      interiorDayMap.dispose();
      interiorNightMap.dispose();
      glowSprite.dispose();
      smokeSprite.dispose();
    },
  };
}

// -----------------------------------------------------------------------------
// 2. Rayleigh + Mie Atmospheric Sky Dome Shader (Clouds, Stars, Moon, Lightning)
// -----------------------------------------------------------------------------

export interface SkyDomeHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uNight: { value: number };
    uOvercast: { value: number };
    uLightning: { value: number };
    uHorizonColor: { value: THREE.Color };
    uZenithColor: { value: THREE.Color };
  };
  dispose: () => void;
}

export function createSkyDome(): SkyDomeHandle {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
    uNight: { value: 0 },
    uOvercast: { value: 0.15 },
    uLightning: { value: 0 },
    uHorizonColor: { value: new THREE.Color(0xcbd9ea) },
    uZenithColor: { value: new THREE.Color(0x285ea8) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uNight;
      uniform float uOvercast;
      uniform float uLightning;
      uniform vec3 uHorizonColor;
      uniform vec3 uZenithColor;

      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = m * p * 2.03 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      // Henyey-Greenstein Mie forward scattering
      float miePhase(float cosTheta, float g) {
        float g2 = g * g;
        return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(0.001, 1.0 + g2 - 2.0 * g * cosTheta), 1.5));
      }

      // Rayleigh angular scattering
      float rayleighPhase(float cosTheta) {
        return 0.75 * (1.0 + cosTheta * cosTheta);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);
        float elev = clamp(dir.y, -0.1, 1.0);
        float cosTheta = dot(dir, sunDir);

        // Base atmospheric gradient
        float horizonPow = pow(1.0 - max(elev, 0.0), 3.2);
        vec3 col = mix(uZenithColor, uHorizonColor, horizonPow);

        // Rayleigh sky scattering tint
        float rayleigh = rayleighPhase(cosTheta);
        col += vec3(0.05, 0.11, 0.22) * rayleigh * (1.0 - uNight) * (1.0 - uOvercast * 0.7);

        // Golden hour / Mie scattering glow around sun
        float sunElev = sunDir.y;
        float golden = smoothstep(0.32, 0.0, abs(sunElev - 0.06)) * (1.0 - uOvercast * 0.85);
        vec3 mieCol = mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.42, 0.14), golden);
        float mie = miePhase(cosTheta, 0.76);
        col += mieCol * min(mie * 0.36, 1.6) * (1.0 - uNight * 0.85) * (1.0 - uOvercast * 0.82);

        // Crisp solar disc
        float sunDisc = smoothstep(0.9991, 0.9997, cosTheta) * smoothstep(-0.02, 0.04, elev);
        col += vec3(3.2, 2.7, 2.0) * sunDisc * (1.0 - uOvercast * 0.92) * (1.0 - uNight);

        // Moon & subtle stars at night
        if (uNight > 0.05 && elev > 0.0) {
          vec3 moonDir = normalize(vec3(-sunDir.x, max(0.22, -sunDir.y), -sunDir.z));
          float moonCos = dot(dir, moonDir);
          float moonDisc = smoothstep(0.9990, 0.9994, moonCos);
          col += vec3(0.95, 0.98, 1.08) * moonDisc * uNight * (1.0 - uOvercast * 0.85);
          col += vec3(0.18, 0.25, 0.38) * pow(max(0.0, moonCos), 32.0) * uNight * (1.0 - uOvercast * 0.8);

          vec2 starUV = dir.xz / (elev + 0.35) * 85.0;
          vec2 cell = floor(starUV);
          float s = hash(cell);
          if (s > 0.992) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.5 + s * 200.0);
            float starFade = smoothstep(0.04, 0.32, elev) * (1.0 - uOvercast);
            col += vec3(0.85, 0.92, 1.0) * ((s - 0.992) / 0.008) * twinkle * starFade * uNight;
          }
        }

        // Drifting volumetric fBm cloud layer
        if (elev > 0.015) {
          vec2 cloudUV = (dir.xz / (elev + 0.24)) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float c = fbm(cloudUV);
          float cDetail = fbm(cloudUV * 2.4 - vec2(uTime * 0.018, 0.0));
          float density = smoothstep(0.56 - uOvercast * 0.34, 0.82 - uOvercast * 0.14, c * 0.72 + cDetail * 0.28);
          float cloudFade = smoothstep(0.015, 0.22, elev);

          vec3 dayCloudLit = mix(vec3(0.98, 0.98, 1.0), vec3(1.0, 0.72, 0.48), golden);
          vec3 dayCloudShade = mix(vec3(0.55, 0.62, 0.72), vec3(0.32, 0.36, 0.44), uOvercast);
          vec3 nightCloud = mix(vec3(0.05, 0.07, 0.11), vec3(0.11, 0.13, 0.18), uOvercast);
          float lightWrap = clamp(cDetail * 1.2 + max(0.0, cosTheta) * 0.5, 0.0, 1.0);
          vec3 cloudCol = mix(mix(dayCloudShade, dayCloudLit, lightWrap * (1.0 - uOvercast * 0.65)), nightCloud, uNight);

          col = mix(col, cloudCol, density * cloudFade * (0.45 + 0.5 * uOvercast));
        }

        // Lightning sheet illumination during storm
        col += vec3(0.65, 0.78, 1.0) * uLightning * (0.35 + 0.65 * horizonPow);

        // Ground bounce blend below horizon
        if (dir.y < 0.0) {
          col = mix(uHorizonColor, uHorizonColor * 0.35, clamp(-dir.y * 5.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(950, 32, 20);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

// -----------------------------------------------------------------------------
// 3. Wet Asphalt Puddle & Rain Ripple PBR Material (onBeforeCompile)
// -----------------------------------------------------------------------------

export interface WetAsphaltUniforms {
  uWetness: { value: number };
  uRainIntensity: { value: number };
  uTime: { value: number };
}

export function createWetAsphaltMaterial(
  asphaltMap: THREE.CanvasTexture,
  asphaltBump: THREE.CanvasTexture,
  uniforms: WetAsphaltUniforms
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.055,
    roughness: 0.88,
    metalness: 0.08,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uRainIntensity = uniforms.uRainIntensity;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosWet;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWorldPosWet = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWetness;
        uniform float uRainIntensity;
        uniform float uTime;
        varying vec3 vWorldPosWet;

        float wetHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float wetNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), u.x),
            mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float pNoise = wetNoise(vWorldPosWet.xz * 0.045) * 0.65 + wetNoise(vWorldPosWet.xz * 0.14) * 0.35;
        float puddle = smoothstep(0.58 - uWetness * 0.24, 0.72 - uWetness * 0.14, pNoise) * uWetness;
        diffuseColor.rgb *= mix(1.0, 0.34, clamp(uWetness * 0.52 + puddle * 0.48, 0.0, 1.0));`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rNoise = wetNoise(vWorldPosWet.xz * 0.045) * 0.65 + wetNoise(vWorldPosWet.xz * 0.14) * 0.35;
        float rPuddle = smoothstep(0.58 - uWetness * 0.24, 0.72 - uWetness * 0.14, rNoise) * uWetness;
        // Subtle fine rain ripples only inside puddles
        float ripple = 0.0;
        if (uRainIntensity > 0.08 && rPuddle > 0.25) {
          vec2 cell = floor(vWorldPosWet.xz * 2.1);
          vec2 local = fract(vWorldPosWet.xz * 2.1) - 0.5;
          float h = wetHash(cell);
          if (h > 0.55) {
            float t = fract(uTime * 1.45 + h * 7.0);
            float ringDist = abs(length(local) - t * 0.34);
            ripple = smoothstep(0.025, 0.0, ringDist) * (1.0 - t) * uRainIntensity * 0.55;
          }
        }
        roughnessFactor = mix(roughnessFactor, 0.36, uWetness * 0.72);
        roughnessFactor = mix(roughnessFactor, 0.03 + ripple * 0.12, rPuddle);`
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float mNoise = wetNoise(vWorldPosWet.xz * 0.045) * 0.65 + wetNoise(vWorldPosWet.xz * 0.14) * 0.35;
        float mPuddle = smoothstep(0.58 - uWetness * 0.24, 0.72 - uWetness * 0.14, mNoise) * uWetness;
        metalnessFactor = mix(metalnessFactor, 0.64, mPuddle);`
      )
      .replace(
        '#include <dithering_fragment>',
        `// Grazing-angle Schlick Fresnel wet sheen on asphalt and puddles
        vec3 wetV = normalize(cameraPosition - vWorldPosWet);
        float wetNdV = clamp(wetV.y, 0.0, 1.0);
        float wetFresnel = 0.03 + 0.97 * pow(1.0 - wetNdV, 4.2);
        float fNoise = wetNoise(vWorldPosWet.xz * 0.045) * 0.65 + wetNoise(vWorldPosWet.xz * 0.14) * 0.35;
        float fPuddle = smoothstep(0.58 - uWetness * 0.24, 0.72 - uWetness * 0.14, fNoise) * uWetness;
        float shimmer = wetNoise(vWorldPosWet.xz * 0.32 + vec2(0.0, uTime * 0.08));
        vec3 wetSkySheen = mix(vec3(0.46, 0.54, 0.68), vec3(0.85, 0.68, 0.52), 0.28);
        gl_FragColor.rgb += wetSkySheen * wetFresnel * (uWetness * 0.14 + fPuddle * (0.28 + shimmer * 0.12));
        #include <dithering_fragment>`
      );
  };
  mat.customProgramCacheKey = () => 'vektor_wet_asphalt_v2';
  return mat;
}

// -----------------------------------------------------------------------------
// 4. Heartfelt-Inspired Windshield Raindrop + Wiper + Crack Overlay Shader
// -----------------------------------------------------------------------------

export interface WindshieldShaderHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uRain: { value: number };
    uWiperPhase: { value: number }; // -1..1 sweep angle
    uWiperOn: { value: number };
    uCrack: { value: number };
    uSpeed: { value: number };
    uNight: { value: number };
    uResolution: { value: THREE.Vector2 };
  };
  dispose: () => void;
}

export function createWindshieldOverlay(): WindshieldShaderHandle {
  const uniforms = {
    uTime: { value: 0 },
    uRain: { value: 0 },
    uWiperPhase: { value: -1 },
    uWiperOn: { value: 0 },
    uCrack: { value: 0 },
    uSpeed: { value: 0 },
    uNight: { value: 0 },
    uResolution: { value: new THREE.Vector2(16, 9) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uRain;
      uniform float uWiperPhase;
      uniform float uWiperOn;
      uniform float uCrack;
      uniform float uSpeed;
      uniform float uNight;
      uniform vec2 uResolution;

      varying vec2 vUv;

      vec3 N13(float p) {
        vec3 p3 = fract(vec3(p) * vec3(0.1031, 0.11369, 0.13787));
        p3 += dot(p3, p3.yzx + 19.19);
        return fract(vec3((p3.x + p3.y) * p3.z, (p3.x + p3.z) * p3.y, (p3.y + p3.z) * p3.x));
      }

      // Heartfelt drop layer (static + running trail drops)
      vec2 dropLayer(vec2 uv, float t, float speedShift) {
        vec2 UV = uv;
        uv.y += t * (0.65 + speedShift * 0.45);
        vec2 a = vec2(6.0, 1.25);
        vec2 grid = a * 2.0;
        vec2 id = floor(uv * grid);
        float colShift = fract(sin(id.x * 127.1) * 43758.5453);
        uv.y += colShift;
        id = floor(uv * grid);
        vec3 n = N13(id.x * 35.2 + id.y * 2376.1);
        vec2 st = fract(uv * grid) - vec2(0.5, 0.0);

        float x = (n.x - 0.5) * 0.72;
        float wiggle = sin(UV.y * 16.0 + n.y * 6.28) * 0.04;
        x += wiggle * (0.5 - abs(x));

        float ti = fract(t + n.z);
        float y = (1.0 - smoothstep(0.0, 0.85, ti)) * (1.0 - smoothstep(0.85, 1.0, ti));
        y = mix(0.2, 0.85, (sin(t + sin(t + sin(t) * 0.5)) * 0.5 + 0.5));
        y *= 0.92;
        vec2 p = vec2(x, y);

        float d = length((st - p) * a.yx);
        float mainDrop = smoothstep(0.42, 0.0, d);

        float r = sqrt(smoothstep(1.0, y, st.y));
        float cd = abs(st.x - x);
        float trail = smoothstep(0.22 * r, 0.14 * r * r, cd);
        float trailFront = smoothstep(-0.02, 0.02, st.y - y);
        trail *= trailFront * r * r;

        // Micro trail droplets behind sliding drop
        float y2 = UV.y;
        float trail2 = smoothstep(0.18 * r, 0.0, cd);
        float droplets = max(0.0, (sin(y2 * (1.0 - y2) * 120.0) - st.y)) * trail2 * trailFront * n.z;
        return vec2(mainDrop + droplets * 0.55, trail * 0.65);
      }

      float staticDrops(vec2 uv, float t) {
        uv *= 32.0;
        vec2 id = floor(uv);
        uv = fract(uv) - 0.5;
        vec3 n = N13(id.x * 107.45 + id.y * 3543.654);
        vec2 p = (n.xy - 0.5) * 0.7;
        float d = length(uv - p);
        float fade = fract(sin(t * 0.28 + n.z * 6.28) * 0.5 + 0.5);
        return smoothstep(0.32, 0.0, d) * fade * smoothstep(0.2, 0.8, n.z);
      }

      // Spiderweb crack pattern from bottom-right impact point
      float crackPattern(vec2 uv) {
        vec2 origin = vec2(0.68, 0.34);
        vec2 p = uv - origin;
        float dist = length(p);
        float angle = atan(p.y, p.x);

        float spokes = abs(sin(angle * 7.0 + sin(dist * 18.0) * 0.35));
        float spokeLine = smoothstep(0.045, 0.012, spokes * max(0.08, dist * 1.4));

        float ring1 = smoothstep(0.008, 0.001, abs(dist - 0.09 - sin(angle * 5.0) * 0.015));
        float ring2 = smoothstep(0.008, 0.001, abs(dist - 0.19 - cos(angle * 9.0) * 0.025));
        float ring3 = smoothstep(0.007, 0.001, abs(dist - 0.31 - sin(angle * 6.0) * 0.032));

        float mask = smoothstep(0.58, 0.06, dist);
        return clamp((spokeLine * 0.75 + ring1 + ring2 + ring3) * mask, 0.0, 1.0);
      }

      void main() {
        vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
        vec2 uv = (vUv - 0.5) * aspect + 0.5;

        // Subtle wiper arc clearing mask
        float clearMask = 1.0;
        if (uWiperOn > 0.1) {
          vec2 pivotL = vec2(0.18, -0.08);
          vec2 pivotR = vec2(0.55, -0.08);
          float aL = atan(vUv.x - pivotL.x, vUv.y - pivotL.y);
          float aR = atan(vUv.x - pivotR.x, vUv.y - pivotR.y);
          float dL = length((vUv - pivotL) * aspect);
          float dR = length((vUv - pivotR) * aspect);
          float sweepA = uWiperPhase * 0.95;
          if (dL < 0.78 && abs(aL - sweepA) < 0.55) {
            clearMask *= smoothstep(0.0, 0.55, abs(aL - sweepA));
          }
          if (dR < 0.78 && abs(aR - sweepA) < 0.55) {
            clearMask *= smoothstep(0.0, 0.55, abs(aR - sweepA));
          }
        }

        vec3 outCol = vec3(0.0);
        float outAlpha = 0.0;

        // Raindrops & refractive highlight beads (crisp water lenses, NOT muddy dark spots)
        if (uRain > 0.02) {
          float speedShift = clamp(uSpeed / 32.0, 0.0, 1.8);
          float t = uTime * (0.48 + uRain * 0.42);
          vec2 l1 = dropLayer(uv * 1.18, t, speedShift);
          vec2 l2 = dropLayer(uv * 2.15 + vec2(3.7, 1.3), t * 1.28, speedShift);
          float sd = staticDrops(uv * 1.15, t) * uRain;

          float drop = clamp((l1.x * 0.95 + l2.x * 0.75 + sd * 0.55) * uRain * (0.25 + 0.75 * clearMask), 0.0, 1.0);
          float trail = clamp((l1.y + l2.y * 0.55) * uRain * (0.2 + 0.8 * clearMask), 0.0, 1.0);

          // Crisp water meniscus edge + upper bright sky reflection highlight
          float dropEdge = smoothstep(0.18, 0.46, drop) * (1.0 - smoothstep(0.58, 0.98, drop));
          float dropHighlight = pow(smoothstep(0.45, 0.98, drop), 2.6);

          vec3 skyTint = mix(vec3(0.86, 0.93, 1.0), vec3(0.68, 0.78, 0.95), uNight);
          vec3 glintCol = mix(vec3(1.0, 1.0, 1.0), vec3(1.0, 0.88, 0.72), uNight);

          outCol = skyTint * (dropEdge * 0.55 + trail * 0.28) + glintCol * (dropHighlight * 1.15);
          outAlpha = max(outAlpha, clamp(dropEdge * 0.48 + dropHighlight * 0.78 + trail * 0.14, 0.0, 0.82));

          // Very delicate condensation vignette around outer glass edges
          float edgeMist = smoothstep(0.56, 0.92, length((vUv - 0.5) * vec2(1.12, 1.22)));
          outCol += skyTint * edgeMist * uRain * 0.12;
          outAlpha = max(outAlpha, edgeMist * uRain * 0.14);
        }

        // Shattered windshield spiderweb cracks
        if (uCrack > 0.08) {
          float cr = crackPattern(uv);
          float crackAlpha = cr * smoothstep(0.08, 0.45, uCrack) * 0.88;
          outCol = mix(outCol, vec3(0.88, 0.94, 1.0), crackAlpha);
          outAlpha = max(outAlpha, crackAlpha);
        }

        if (outAlpha < 0.005) discard;
        gl_FragColor = vec4(outCol, outAlpha);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 999;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      material.dispose();
    },
  };
}

// -----------------------------------------------------------------------------
// 5. Volumetric Swirling Tornado Funnel Shader
// -----------------------------------------------------------------------------

export interface TornadoMeshHandle {
  group: THREE.Group;
  uniforms: {
    uTime: { value: number };
    uStrength: { value: number };
    uLightning: { value: number };
  };
  dispose: () => void;
}

export function createTornadoMesh(): TornadoMeshHandle {
  const group = new THREE.Group();
  const uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 1 },
    uLightning: { value: 0 },
  };

  // Sculpted organic supercell tornado funnel via LatheGeometry (slender menacing rope-to-anvil)
  const pts: THREE.Vector2[] = [];
  const segs = 28;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs; // 0 = ground, 1 = storm cloud top
    const radius = 2.6 + Math.pow(t, 2.2) * 58 + Math.sin(t * Math.PI * 5) * 0.85 + Math.pow(1 - t, 3.0) * 5.2;
    const height = t * 145;
    pts.push(new THREE.Vector2(radius, height));
  }

  const funnelGeo = new THREE.LatheGeometry(pts, 40);
  const funnelMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNormalView;
      void main() {
        vUv = uv;
        vHeight = clamp(position.y / 145.0, 0.0, 1.0);
        // Sinuous bending sway like a real supercell funnel
        vec3 pos = position;
        float sway = pow(vHeight, 1.25) * 14.0;
        pos.x += sin(uTime * 1.15 + vHeight * 4.5) * sway;
        pos.z += cos(uTime * 0.85 + vHeight * 3.8) * sway * 0.75;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform float uLightning;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNormalView;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.07;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        // Strong twisted horizontal wind bands wrapping around the funnel
        float twistAngle = vUv.x * 5.0 - uTime * (2.6 - vHeight * 0.7) + vHeight * 14.0;
        float bands = fbm(vec2(twistAngle, vHeight * 18.0 - uTime * 1.8));
        float wisps = fbm(vec2(twistAngle * 2.2 + 3.1, vHeight * 9.0 + uTime * 0.6));
        float density = smoothstep(0.22, 0.85, bands * 0.68 + wisps * 0.36);

        float edgeFade = pow(abs(vNormalView.z), 0.72);
        vec3 baseCol = mix(vec3(0.18, 0.16, 0.14), vec3(0.09, 0.11, 0.15), vHeight);
        vec3 highlightCol = mix(vec3(0.36, 0.39, 0.44), vec3(0.75, 0.84, 1.0), uLightning * 0.9);
        vec3 col = mix(baseCol, highlightCol, density * 0.55 + (1.0 - edgeFade) * 0.25);

        float alpha = density * edgeFade * 0.88 * uStrength;
        alpha *= smoothstep(0.0, 0.03, vHeight) * smoothstep(1.0, 0.82, vHeight);

        if (alpha < 0.03) discard;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
      }
    `,
  });

  const coreMesh = new THREE.Mesh(funnelGeo, funnelMat);
  coreMesh.frustumCulled = false;
  group.add(coreMesh);

  // Dark dense inner vortex core for stark realistic menacing silhouette
  const innerGeo = new THREE.LatheGeometry(pts, 28);
  innerGeo.scale(0.68, 1.0, 0.68);
  const innerMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: funnelMat.vertexShader,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform float uLightning;
      varying vec2 vUv;
      varying float vHeight;
      varying vec3 vNormalView;
      void main() {
        float pulse = 0.72 + 0.28 * sin(vHeight * 24.0 - uTime * 5.0 + vUv.x * 12.0);
        vec3 col = mix(vec3(0.06, 0.06, 0.07), vec3(0.14, 0.16, 0.2), vHeight * pulse);
        col += vec3(0.45, 0.56, 0.85) * uLightning * 0.5;
        float a = smoothstep(0.0, 0.06, vHeight) * smoothstep(1.0, 0.85, vHeight) * 0.72 * uStrength;
        gl_FragColor = vec4(col, a);
      }
    `,
  });
  const innerMesh = new THREE.Mesh(innerGeo, innerMat);
  innerMesh.frustumCulled = false;
  group.add(innerMesh);

  // Outer swirling condensation sheath
  const outerGeo = new THREE.LatheGeometry(pts, 28);
  outerGeo.scale(1.52, 1.0, 1.52);
  const outerMat = funnelMat.clone();
  outerMat.uniforms = uniforms;
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.frustumCulled = false;
  group.add(outerMesh);

  // Heavy billowing supercell wall-cloud cap high overhead
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x262c36,
    roughness: 0.96,
    metalness: 0.0,
    transparent: true,
    opacity: 0.88,
  });
  const capGeos: THREE.BufferGeometry[] = [];
  const capOffsets: Array<[number, number, number, number, number, number]> = [
    [0, 146, 0, 82, 16, 76],
    [-46, 142, 22, 54, 14, 48],
    [48, 144, -20, 58, 13, 52],
    [16, 140, 44, 48, 12, 46],
    [-22, 141, -46, 52, 12, 48],
  ];
  for (const [cx, cy, cz, sx, sy, sz] of capOffsets) {
    const cg = new THREE.SphereGeometry(1, 14, 10);
    cg.scale(sx, sy, sz);
    capGeos.push(cg);
    const cm = new THREE.Mesh(cg, capMat);
    cm.position.set(cx, cy, cz);
    cm.frustumCulled = false;
    group.add(cm);
  }

  // Swirling ground debris/dust collar
  const dustGeo = new THREE.CylinderGeometry(36, 16, 18, 32, 1, true);
  const dustMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i+vec2(1.,0.)), u.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), u.x), u.y);
      }
      void main() {
        float n = noise(vec2(vUv.x * 14.0 - uTime * 3.4, vUv.y * 5.0 - uTime * 0.8));
        float n2 = noise(vec2(vUv.x * 28.0 - uTime * 5.2, vUv.y * 9.0 + uTime * 0.5));
        float ndv = abs(dot(normalize(vN), normalize(vV)));
        float edgeSoft = smoothstep(0.05, 0.58, ndv);
        float fade = pow(sin(vUv.y * 3.14159), 1.45) * smoothstep(0.0, 0.25, vUv.y);
        float a = (n * 0.65 + n2 * 0.35) * fade * edgeSoft * 0.55 * uStrength;
        gl_FragColor = vec4(0.24, 0.21, 0.17, a);
      }
    `,
  });
  const dustMesh = new THREE.Mesh(dustGeo, dustMat);
  dustMesh.position.y = 8.0;
  dustMesh.frustumCulled = false;
  group.add(dustMesh);

  // Dark ground shadow disc underneath funnel
  const gShadowGeo = new THREE.CircleGeometry(38, 28);
  const gShadowMat = new THREE.MeshBasicMaterial({
    color: 0x0b0c10,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const gShadow = new THREE.Mesh(gShadowGeo, gShadowMat);
  gShadow.rotation.x = -Math.PI / 2;
  gShadow.position.y = 0.25;
  group.add(gShadow);

  return {
    group,
    uniforms,
    dispose: () => {
      funnelGeo.dispose();
      funnelMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      outerGeo.dispose();
      outerMat.dispose();
      dustGeo.dispose();
      dustMat.dispose();
      capMat.dispose();
      capGeos.forEach((g) => g.dispose());
      gShadowGeo.dispose();
      gShadowMat.dispose();
    },
  };
}

// -----------------------------------------------------------------------------
// 6. Ray-Box Interior Parallax Mapping Shader (Unique 3D Apartments, Zero NPCs)
// -----------------------------------------------------------------------------

export interface InteriorParallaxUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uNight: { value: number };
  uTime: { value: number };
  uWetness: { value: number };
  uSunDir: { value: THREE.Vector3 };
}

export interface InteriorParallaxHandle {
  material: THREE.ShaderMaterial;
  uniforms: InteriorParallaxUniforms;
  dispose: () => void;
}

export function createInteriorParallaxMaterial(): InteriorParallaxHandle {
  const uniforms: InteriorParallaxUniforms = {
    uNight: { value: 0.4 },
    uTime: { value: 0 },
    uWetness: { value: 0.5 },
    uSunDir: { value: new THREE.Vector3(0.45, 0.35, -0.82).normalize() },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vTangent;
      varying vec3 vBitangent;
      varying vec2 vRoomCoord;
      varying float vSeed;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);

        // Compute consistent horizontal tangent basis on all 4 vertical facade walls
        vec3 up = vec3(0.0, 1.0, 0.0);
        vTangent = normalize(cross(up, vWorldNormal));
        vBitangent = normalize(cross(vWorldNormal, vTangent));

        // World-space room grid coordinates (each apartment cell ~3.6m wide x 3.2m tall)
        float horiz = dot(position, vec3(1.0, 0.0, 0.0));
        vRoomCoord = vec2(horiz / 3.6, position.y / 3.2);

        // Unique seed from building world matrix translation + wall normal
        vec3 bOrigin = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vSeed = fract(sin(dot(bOrigin.xz + vWorldNormal.xz * 7.3, vec2(12.9898, 78.233))) * 43758.5453);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform float uTime;
      uniform float uWetness;
      uniform vec3 uSunDir;

      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      varying vec3 vTangent;
      varying vec3 vBitangent;
      varying vec2 vRoomCoord;
      varying float vSeed;

      float h21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec3 h23(vec2 p) {
        return vec3(
          h21(p + vec2(1.7, 9.2)),
          h21(p + vec2(8.3, 2.8)),
          h21(p + vec2(4.1, 6.5))
        );
      }

      void main() {
        vec2 cellId = floor(vRoomCoord);
        vec2 fuv = fract(vRoomCoord); // 0..1 inside this apartment facade bay

        vec3 rnd = h23(cellId + vec2(vSeed * 41.7, vSeed * 19.3));
        float rnd2 = h21(cellId * 1.7 + vSeed * 13.1);
        float rnd3 = h21(cellId * 2.3 + vSeed * 27.9);

        // Outer architectural concrete / dark aluminum window frame + mullions
        float frameMask = step(0.08, fuv.x) * step(fuv.x, 0.92) * step(0.12, fuv.y) * step(fuv.y, 0.88);
        float mullionV = smoothstep(0.015, 0.032, abs(fuv.x - (rnd.z > 0.45 ? 0.5 : 0.36)));
        float mullionH = smoothstep(0.018, 0.036, abs(fuv.y - (rnd2 > 0.5 ? 0.34 : 0.92)));
        float spandrel = smoothstep(0.06, 0.14, fuv.y);

        vec3 frameCol = mix(vec3(0.08, 0.09, 0.11), vec3(0.16, 0.18, 0.21), spandrel);
        if (frameMask < 0.5) {
          // Subtle architectural sill shadow
          vec3 N = normalize(vWorldNormal);
          float ndl = max(0.0, dot(N, normalize(uSunDir)));
          float amb = mix(0.65, 0.22, uNight);
          gl_FragColor = vec4(frameCol * (amb + ndl * 0.85 * (1.0 - uNight)), 1.0);
          return;
        }

        // Remap UV inside window opening to [-1, 1] x [-1, 1]
        vec2 roomUV = vec2(
          (fuv.x - 0.08) / 0.84,
          (fuv.y - 0.12) / 0.76
        ) * 2.0 - 1.0;

        // Transform view ray from world space to local tangent room space
        vec3 viewWorld = normalize(vWorldPos - cameraPosition);
        vec3 ray = vec3(
          dot(viewWorld, normalize(vTangent)),
          dot(viewWorld, normalize(vBitangent)),
          dot(viewWorld, normalize(vWorldNormal))
        );
        // Flip Z so positive depth enters the virtual apartment box
        ray.z = -abs(ray.z) - 0.001;

        // True Ray-Box intersection against virtual unit room box [-1..1, -1..1, 0..-depth]
        float roomDepth = 1.45 + rnd2 * 1.1; // varied deep apartments & lofts
        vec3 pos = vec3(roomUV, 0.0);

        float tx = ((ray.x > 0.0 ? 1.0 : -1.0) - pos.x) / (ray.x + (abs(ray.x) < 1e-4 ? 1e-4 : 0.0));
        float ty = ((ray.y > 0.0 ? 1.0 : -1.0) - pos.y) / (ray.y + (abs(ray.y) < 1e-4 ? 1e-4 : 0.0));
        float tz = (-roomDepth - pos.z) / ray.z;

        float t = min(min(tx, ty), tz);
        vec3 hit = pos + ray * t;

        // Determine room lighting state (varied per apartment, strongly reacts to day/night)
        float litThreshold = mix(0.84, 0.28, uNight);
        float isLit = smoothstep(litThreshold - 0.08, litThreshold + 0.06, rnd.x);

        // Distinct apartment color palettes (zero NPCs!)
        vec3 warmLamp = mix(vec3(1.0, 0.79, 0.48), vec3(1.0, 0.65, 0.34), rnd2);
        vec3 coolOffice = vec3(0.76, 0.89, 1.0);
        vec3 cozyPeach = vec3(0.98, 0.72, 0.58);
        vec3 tvCyan = vec3(0.45, 0.72, 0.96);
        vec3 lightTint = rnd.y < 0.52 ? warmLamp : (rnd.y < 0.78 ? coolOffice : (rnd.y < 0.91 ? cozyPeach : tvCyan));

        // Subtle TV / screen flicker for cyan rooms
        if (rnd.y >= 0.91 && isLit > 0.5) {
          lightTint *= 0.82 + 0.18 * sin(uTime * 3.1 + rnd3 * 20.0);
        }

        // Wall / Floor / Ceiling albedo palettes
        vec3 wallBase = mix(
          mix(vec3(0.82, 0.77, 0.69), vec3(0.68, 0.73, 0.78), rnd3),
          vec3(0.55, 0.50, 0.47),
          rnd.z * 0.45
        );
        vec3 floorCol = mix(vec3(0.32, 0.21, 0.13), vec3(0.24, 0.24, 0.26), step(0.5, rnd2));
        vec3 ceilCol = vec3(0.92, 0.91, 0.88);

        vec3 interiorCol = wallBase;
        float wallAO = 1.0;

        if (t == tz) {
          // BACK WALL (decorations, framed art, bookshelf, wardrobe, or TV unit — NO NPCs!)
          vec2 bUV = (hit.xy + 1.0) * 0.5;
          // Subtle soft corner ambient occlusion
          wallAO = smoothstep(0.0, 0.28, bUV.x) * smoothstep(1.0, 0.72, bUV.x)
                 * smoothstep(0.0, 0.24, bUV.y) * smoothstep(1.0, 0.78, bUV.y);
          wallAO = 0.45 + 0.55 * wallAO;

          // Baseboard strip
          if (bUV.y < 0.08) interiorCol = vec3(0.18, 0.15, 0.12);

          // Procedural varied furniture silhouettes on back wall
          if (rnd2 < 0.35) {
            // Bookshelf / cabinet + framed painting
            float shelf = step(0.08, bUV.x) * step(bUV.x, 0.42) * step(0.05, bUV.y) * step(bUV.y, 0.74);
            float shelfBands = step(0.2, fract(bUV.y * 5.0));
            interiorCol = mix(interiorCol, vec3(0.26, 0.18, 0.12) * (0.7 + 0.3 * shelfBands), shelf);
            float art = step(0.56, bUV.x) * step(bUV.x, 0.84) * step(0.45, bUV.y) * step(bUV.y, 0.76);
            vec3 artCol = mix(vec3(0.68, 0.36, 0.22), vec3(0.24, 0.48, 0.62), rnd3);
            interiorCol = mix(interiorCol, artCol, art);
          } else if (rnd2 < 0.68) {
            // Modern sofa + wide wall TV / mirror
            float sofa = step(0.16, bUV.x) * step(bUV.x, 0.84) * step(0.02, bUV.y) * step(bUV.y, 0.30);
            interiorCol = mix(interiorCol, mix(vec3(0.22, 0.26, 0.32), vec3(0.42, 0.28, 0.20), rnd3), sofa);
            float tv = step(0.32, bUV.x) * step(bUV.x, 0.68) * step(0.42, bUV.y) * step(bUV.y, 0.66);
            vec3 tvGlow = isLit > 0.5 && rnd.y > 0.7 ? vec3(0.38, 0.62, 0.85) : vec3(0.06, 0.08, 0.1);
            interiorCol = mix(interiorCol, tvGlow, tv);
          } else {
            // Doorway / hallway recess + warm wall sconce
            float door = step(0.34, bUV.x) * step(bUV.x, 0.66) * step(0.0, bUV.y) * step(bUV.y, 0.78);
            interiorCol = mix(interiorCol, wallBase * 0.42, door);
            float sconce = smoothstep(0.14, 0.02, length(bUV - vec2(0.2, 0.68)));
            interiorCol += lightTint * sconce * isLit * 0.55;
          }

          // Subtle rear wall depth falloff
          interiorCol *= mix(0.48, 0.86, wallAO);
        } else if (t == ty && ray.y > 0.0) {
          // CEILING with recessed LED or warm pendant lamp fixture
          vec2 cUV = vec2((hit.x + 1.0) * 0.5, -hit.z / roomDepth);
          float lampDist = length((cUV - vec2(0.5, 0.45)) * vec2(1.0, 1.35));
          float lamp = smoothstep(0.22, 0.06, lampDist);
          interiorCol = ceilCol * (0.55 + 0.45 * (1.0 - cUV.y)) + lightTint * lamp * 2.2 * isLit;
        } else if (t == ty) {
          // FLOOR (wood parquet / polished tile) with subtle rug
          vec2 fUV = vec2((hit.x + 1.0) * 0.5, -hit.z / roomDepth);
          float plank = 0.88 + 0.12 * sin(fUV.x * 26.0);
          float rug = step(0.22, fUV.x) * step(fUV.x, 0.78) * step(0.18, fUV.y) * step(fUV.y, 0.78);
          vec3 rugCol = mix(vec3(0.48, 0.24, 0.20), vec3(0.34, 0.38, 0.44), rnd3);
          interiorCol = mix(floorCol * plank, rugCol, rug * 0.85);
          interiorCol *= 0.48 + 0.52 * (1.0 - fUV.y * 0.55);
        } else {
          // LEFT / RIGHT SIDE WALLS
          float dNorm = clamp(-hit.z / roomDepth, 0.0, 1.0);
          float vertAO = 0.6 + 0.4 * (1.0 - abs(hit.y));
          interiorCol = wallBase * (0.86 - dNorm * 0.42) * vertAO;
          // Subtle side bookcase or window reflection hint
          float stripe = step(0.38, dNorm) * step(dNorm, 0.62) * step(-0.7, hit.y) * step(hit.y, 0.45);
          interiorCol = mix(interiorCol, interiorCol * 0.68, stripe * step(0.5, rnd3));
        }

        // Apply apartment interior illumination
        vec3 litRoom = interiorCol * lightTint * (0.65 + 0.85 * uNight);
        vec3 unlitRoom = interiorCol * mix(vec3(0.34, 0.40, 0.48), vec3(0.06, 0.08, 0.12), uNight);
        vec3 finalRoom = mix(unlitRoom, litRoom, isLit);

        // Realistic draped fabric curtains with curtain rod, soft gathered pleats & night backlighting
        float hasCurtains = step(0.3, rnd.z);
        if (hasCurtains > 0.5) {
          float rodMask = step(0.84, fuv.y) * step(fuv.y, 0.875);
          // Slight natural inward drape pinch near middle-height
          float pinch = 1.0 - 0.16 * sin(clamp((fuv.y - 0.14) / 0.72, 0.0, 1.0) * 3.14159);
          float drapeW = (0.14 + rnd2 * 0.15) * pinch;
          float leftEdge = 0.08 + drapeW;
          float rightEdge = 0.92 - drapeW;
          float leftCurtain = smoothstep(leftEdge + 0.018, leftEdge - 0.025, fuv.x);
          float rightCurtain = smoothstep(rightEdge - 0.018, rightEdge + 0.025, fuv.x);
          // Delicate sheer white inner tulle curtain across window
          float sheer = smoothstep(0.14, 0.88, fuv.y) * 0.22 * step(0.52, rnd2);
          float pleatWave = 0.62 + 0.38 * sin((fuv.x - 0.08) * 38.0 + sin(fuv.y * 5.0) * 0.45);
          float softHemAO = 0.82 + 0.18 * smoothstep(0.12, 0.32, fuv.y);
          vec3 fabricTint = rnd3 < 0.33
            ? vec3(0.78, 0.72, 0.63)
            : (rnd3 < 0.66 ? vec3(0.32, 0.38, 0.45) : vec3(0.58, 0.36, 0.32));
          // Soft translucent warm lamp glow passing through fabric at night
          vec3 backlit = mix(fabricTint * 0.65, fabricTint * lightTint * 1.15, isLit * uNight * 0.68);
          vec3 drapeCol = mix(fabricTint * 0.78, backlit, uNight) * pleatWave * softHemAO;
          float curtainMask = clamp(leftCurtain + rightCurtain, 0.0, 1.0);
          vec3 sheerCol = mix(vec3(0.84, 0.85, 0.87), lightTint * 0.92, isLit * uNight);
          finalRoom = mix(finalRoom, sheerCol, sheer * (1.0 - curtainMask));
          finalRoom = mix(finalRoom, drapeCol, curtainMask * 0.92);
          // Subtle brass/dark wood curtain rod at top
          vec3 rodCol = mix(vec3(0.16, 0.13, 0.10), vec3(0.45, 0.38, 0.24), step(0.5, rnd.y));
          finalRoom = mix(finalRoom, rodCol, rodMask * 0.95);
        }

        // Optional clean roller shade lowered partway (no harsh moiré)
        if (rnd.y > 0.76 && hasCurtains < 0.5) {
          float shadeBottom = 0.58 + (rnd2 - 0.5) * 0.18;
          if (fuv.y > shadeBottom) {
            float fabricGrad = 0.88 + 0.12 * sin(fuv.y * 12.0);
            vec3 shadeCol = mix(vec3(0.78, 0.76, 0.72), mix(vec3(0.18, 0.21, 0.25), lightTint * 0.65, isLit), uNight) * fabricGrad;
            finalRoom = mix(finalRoom, shadeCol, 0.82);
          }
        }

        // Exterior window glass Schlick Fresnel sky reflection
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = 0.06 + 0.94 * pow(1.0 - ndv, 3.6);
        vec3 R = reflect(-V, N);
        float skyGrad = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 daySkyRefl = mix(vec3(0.66, 0.74, 0.84), vec3(0.22, 0.48, 0.82), skyGrad);
        vec3 nightSkyRefl = mix(vec3(0.14, 0.19, 0.28), vec3(0.04, 0.07, 0.14), skyGrad);
        vec3 reflCol = mix(daySkyRefl, nightSkyRefl, uNight);
        // Subtle specular sun glint on windows
        vec3 H = normalize(V + normalize(uSunDir));
        float spec = pow(max(0.0, dot(N, H)), 48.0) * (1.0 - uNight) * 0.85;
        reflCol += vec3(1.0, 0.9, 0.72) * spec;

        float glassMix = clamp(fresnel * mix(0.65, 0.38, isLit * uNight) + 0.08 + uWetness * 0.08, 0.08, 0.78);
        vec3 col = mix(finalRoom, reflCol, glassMix);

        // Apply crisp inner window mullions
        col = mix(vec3(0.07, 0.08, 0.1), col, mullionV * mullionH);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  return {
    material,
    uniforms,
    dispose: () => {
      material.dispose();
    },
  };
}
