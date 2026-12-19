import * as THREE from 'three';
import { CarSpec, DamageState } from './types';
import { SharedTextures } from './shaders';

export interface PlayerCarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheels: {
    fl: THREE.Group;
    fr: THREE.Group;
    rl: THREE.Group;
    rr: THREE.Group;
    flSpin: THREE.Object3D;
    frSpin: THREE.Object3D;
    rlSpin: THREE.Object3D;
    rrSpin: THREE.Object3D;
  };
  paintMaterials: THREE.MeshPhysicalMaterial[];
  headlightMeshes: THREE.Mesh[];
  brakeLightMeshes: THREE.Mesh[];
  headlightL: THREE.SpotLight;
  headlightR: THREE.SpotLight;
  headlightTargetL: THREE.Object3D;
  headlightTargetR: THREE.Object3D;
  cockpit: {
    group: THREE.Group;
    steeringWheel: THREE.Group;
    wiperL: THREE.Group;
    wiperR: THREE.Group;
    rearMirrorScreen: THREE.Mesh;
    sideMirrorScreenL: THREE.Mesh;
    sideMirrorScreenR: THREE.Mesh;
    dashCanvas: HTMLCanvasElement;
    dashCtx: CanvasRenderingContext2D;
    dashTex: THREE.CanvasTexture;
    mirrorMatRear: THREE.MeshStandardMaterial;
    mirrorMatSideL: THREE.MeshStandardMaterial;
    mirrorMatSideR: THREE.MeshStandardMaterial;
  };
  damageParts: {
    frontBumper: THREE.Object3D;
    hood: THREE.Object3D;
    rearBumper: THREE.Object3D;
    sideTrimL: THREE.Object3D;
    sideTrimR: THREE.Object3D;
    spoiler: THREE.Object3D | null;
    frontBumperBase: THREE.Vector3;
    hoodBase: THREE.Vector3;
    rearBumperBase: THREE.Vector3;
  };
  headlightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  setDoorsOpen: (open: boolean, dt: number) => void;
  setPassengersInside: (count: number) => void;
  setBusRoute: (code: string, label: string, colorHex: string) => void;
  setRotorSpin: (angle: number) => void;
  updateDashboard: (speedKmh: number, rpm: number, maxRpm: number, gear: string, damage: number) => void;
  applyDamageVisuals: (damage: DamageState) => void;
  setPaintColor: (hex: string) => void;
  dispose: () => void;
}

function buildWheelMesh(radius: number, width: number, isRail = false): { pivot: THREE.Group; spin: THREE.Group } {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(spin);

  if (isRail) {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x6f7782, roughness: 0.28, metalness: 0.92 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.55, metalness: 0.72 });
    const wheelGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
    wheelGeo.rotateZ(Math.PI / 2);
    spin.add(new THREE.Mesh(wheelGeo, steelMat));
    const flangeGeo = new THREE.CylinderGeometry(radius + 0.04, radius + 0.04, width * 0.22, 20);
    flangeGeo.rotateZ(Math.PI / 2);
    const flange = new THREE.Mesh(flangeGeo, steelMat);
    flange.position.x = -width * 0.35;
    spin.add(flange);
    const hubGeo = new THREE.CylinderGeometry(radius * 0.5, radius * 0.5, width * 1.1, 14);
    hubGeo.rotateZ(Math.PI / 2);
    spin.add(new THREE.Mesh(hubGeo, darkMat));
    return { pivot, spin };
  }

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181c,
    roughness: 0.9,
    metalness: 0.06,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xd4dae2,
    roughness: 0.18,
    metalness: 0.94,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: 0xd93829,
    roughness: 0.32,
    metalness: 0.45,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x5c626a,
    roughness: 0.4,
    metalness: 0.88,
  });

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spin.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.71, radius * 0.71, width * 1.02, 22);
  rimGeo.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(rimGeo, new THREE.MeshStandardMaterial({ color: 0x1c2026, roughness: 0.45, metalness: 0.78 })));

  const discGeo = new THREE.CylinderGeometry(radius * 0.53, radius * 0.53, width * 0.45, 16);
  discGeo.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(discGeo, discMat));

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(width * 0.52, radius * 0.34, radius * 0.24), caliperMat);
  caliper.position.set(0, radius * 0.28, -radius * 0.32);
  pivot.add(caliper);

  // 5 Y-split dual-tone alloy spokes
  const spokeGeo = new THREE.BoxGeometry(width * 0.08, radius * 0.68, radius * 0.095);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.set(width * 0.49, Math.cos(angle) * radius * 0.33, Math.sin(angle) * radius * 0.33);
    spoke.rotation.x = angle;
    spin.add(spoke);
    const spokeBack = spoke.clone();
    spokeBack.position.x = -width * 0.49;
    spin.add(spokeBack);
  }
  const hubGeo = new THREE.CylinderGeometry(radius * 0.19, radius * 0.19, width * 1.08, 12);
  hubGeo.rotateZ(Math.PI / 2);
  spin.add(new THREE.Mesh(hubGeo, rimMat));

  return { pivot, spin };
}

function makeRouteSignTexture(code: string, subtitle: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, 14, 34);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(subtitle, 94, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSculptedLowerBody(spec: CarSpec): THREE.ExtrudeGeometry {
  const halfL = spec.length / 2;
  const baseY = spec.groundClearance + 0.06;
  const hoodY = spec.hoodHeight - 0.05;
  const shape = new THREE.Shape();

  // Trace sleek lower beltline profile (stays below glass line so cockpit view is unobstructed!)
  // In shape 2D space: +X maps to +Z (rear) after rotateY(-Math.PI/2), -X maps to -Z (front)
  if (spec.bodyStyle === 'hyper') {
    shape.moveTo(-halfL + 0.14, baseY + 0.06);
    shape.lineTo(halfL - 0.14, baseY + 0.06);
    shape.lineTo(halfL - 0.02, baseY + 0.24);
    shape.lineTo(halfL - 0.16, hoodY + 0.14);
    shape.lineTo(0.85, hoodY + 0.18);
    shape.lineTo(-0.55, hoodY - 0.04);
    shape.lineTo(-halfL + 0.35, hoodY - 0.1);
    shape.lineTo(-halfL + 0.02, baseY + 0.16);
    shape.closePath();
  } else if (spec.bodyStyle === 'suv') {
    shape.moveTo(-halfL + 0.14, baseY);
    shape.lineTo(halfL - 0.12, baseY);
    shape.lineTo(halfL - 0.02, baseY + 0.22);
    shape.lineTo(halfL - 0.04, hoodY + 0.02);
    shape.lineTo(-halfL + 0.2, hoodY - 0.04);
    shape.lineTo(-halfL + 0.02, baseY + 0.26);
    shape.closePath();
  } else if (spec.bodyStyle === 'sedan') {
    shape.moveTo(-halfL + 0.14, baseY);
    shape.lineTo(halfL - 0.12, baseY);
    shape.lineTo(halfL - 0.02, baseY + 0.24);
    shape.lineTo(halfL - 0.14, hoodY + 0.08);
    shape.lineTo(halfL - 0.95, hoodY + 0.08);
    shape.lineTo(-halfL + 1.05, hoodY - 0.04);
    shape.lineTo(-halfL + 0.16, hoodY - 0.12);
    shape.lineTo(-halfL + 0.02, baseY + 0.22);
    shape.closePath();
  } else {
    // Coupe
    shape.moveTo(-halfL + 0.14, baseY);
    shape.lineTo(halfL - 0.12, baseY);
    shape.lineTo(halfL - 0.02, baseY + 0.24);
    shape.lineTo(halfL - 0.18, hoodY + 0.12);
    shape.lineTo(0.95, hoodY + 0.1);
    shape.lineTo(-0.55, hoodY - 0.06);
    shape.lineTo(-halfL + 0.18, hoodY - 0.14);
    shape.lineTo(-halfL + 0.02, baseY + 0.18);
    shape.closePath();
  }

  const extrudeW = spec.width - 0.22;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeW,
    bevelEnabled: true,
    bevelThickness: 0.09,
    bevelSize: 0.06,
    bevelSegments: 4,
  });
  geo.translate(0, 0, -extrudeW / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function buildSeatedPassenger(seed: number): THREE.Group {
  const g = new THREE.Group();
  const jackets = [0x3b82f6, 0x991b1b, 0x0f766e, 0xd97706, 0x475569, 0x6d28d9, 0xdce3ec];
  const jMat = new THREE.MeshStandardMaterial({ color: jackets[seed % jackets.length], roughness: 0.78 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: seed % 2 === 0 ? 0x1e293b : 0xb45309, roughness: 0.85 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd8b090, roughness: 0.68 });
  const hairMat = new THREE.MeshStandardMaterial({ color: seed % 2 === 0 ? 0x1e1812 : 0x5c3e26, roughness: 0.86 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.165, 0.32, 6, 12), jMat);
  torso.position.y = 0.28;
  torso.scale.set(1.12, 1.0, 0.78);
  g.add(torso);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.115, 0.08, 10), scarfMat);
  collar.position.y = 0.51;
  g.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.09, 10), skinMat);
  neck.position.y = 0.57;
  g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 14, 12), skinMat);
  head.position.y = 0.68;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = 0.7;
  g.add(hair);
  return g;
}

export function buildPlayerCar(
  spec: CarSpec,
  sharedTextures: SharedTextures,
  isSoftwareGl: boolean
): PlayerCarRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];

  // Automotive metallic clearcoat lacquer with procedural micro-flake shimmer
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.color),
    metalness: spec.isTransit ? 0.34 : 0.78,
    roughness: spec.isTransit ? 0.38 : 0.38,
    clearcoat: 0.92,
    clearcoatRoughness: spec.isTransit ? 0.14 : 0.08,
    ior: 1.5,
    reflectivity: 0.85,
    bumpMap: sharedTextures.carFlakeBump,
    bumpScale: spec.isTransit ? 0.003 : 0.008,
    envMapIntensity: 1.15,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.accentColor),
    roughness: 0.52,
    metalness: 0.28,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.14,
    metalness: 0.96,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x162432,
    roughness: 0.05,
    metalness: 0.18,
    transparent: true,
    opacity: isSoftwareGl ? 0.4 : 0.34,
    clearcoat: 1.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(spec.interiorColor),
    roughness: 0.84,
    metalness: 0.06,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff,
    emissive: 0xfff5dc,
    emissiveIntensity: 1.8,
    roughness: 0.12,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0x6b0f0f,
    emissive: 0xff1a1a,
    emissiveIntensity: 0.55,
    roughness: 0.18,
  });

  // Contact shadow disc directly beneath the vehicle
  const shadowGeo = new THREE.PlaneGeometry(spec.width * 1.42, spec.length * 1.18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: sharedTextures.contactShadow,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);
  disposables.push(shadowGeo, shadowMat);

  // Common mirror materials & dynamic dashboard
  const mirrorMatRear = new THREE.MeshStandardMaterial({ color: 0x8ea0b2, roughness: 0.06, metalness: 0.94 });
  const mirrorMatSideL = new THREE.MeshStandardMaterial({ color: 0x8ea0b2, roughness: 0.06, metalness: 0.94 });
  const mirrorMatSideR = new THREE.MeshStandardMaterial({ color: 0x8ea0b2, roughness: 0.06, metalness: 0.94 });

  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 256;
  dashCanvas.height = 96;
  const dashCtx = dashCanvas.getContext('2d')!;
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(dashTex, paintMat, trimMat, chromeMat, glassMat, interiorMat, headlightMat, brakeLightMat);

  // Transit-specific animated sliding doors & passenger silhouettes
  const slidingDoors: Array<{ mesh: THREE.Object3D; closedZ: number; openDeltaZ: number }> = [];
  const passengerSeats: THREE.Object3D[] = [];
  let doorProgress = 0;
  let routeSignMats: THREE.MeshBasicMaterial[] = [];
  let mainRotorPivot: THREE.Group | null = null;
  let tailRotorPivot: THREE.Group | null = null;

  // Shared damage part placeholders
  let frontBumper: THREE.Object3D = new THREE.Group();
  let hood: THREE.Object3D = new THREE.Group();
  let rearBumper: THREE.Object3D = new THREE.Group();
  let sideTrimL: THREE.Object3D = new THREE.Group();
  let sideTrimR: THREE.Object3D = new THREE.Group();
  let spoiler: THREE.Object3D | null = null;
  let frontBumperBase = new THREE.Vector3();
  let hoodBase = new THREE.Vector3();
  let rearBumperBase = new THREE.Vector3();

  const headlightMeshes: THREE.Mesh[] = [];
  const brakeLightMeshes: THREE.Mesh[] = [];

  // Headlight spotlights
  const headlightL = new THREE.SpotLight(0xfff4d8, 4.5, 76, Math.PI / 4.8, 0.45, 1.25);
  headlightL.position.set(-spec.width * 0.34, spec.hoodHeight * 0.72, -spec.length / 2 + 0.05);
  const headlightTargetL = new THREE.Object3D();
  headlightTargetL.position.set(-spec.width * 0.3, 0.05, -28);
  bodyGroup.add(headlightL, headlightTargetL);
  headlightL.target = headlightTargetL;

  const headlightR = new THREE.SpotLight(0xfff4d8, 4.5, 76, Math.PI / 4.8, 0.45, 1.25);
  headlightR.position.set(spec.width * 0.34, spec.hoodHeight * 0.72, -spec.length / 2 + 0.05);
  const headlightTargetR = new THREE.Object3D();
  headlightTargetR.position.set(spec.width * 0.3, 0.05, -28);
  bodyGroup.add(headlightR, headlightTargetR);
  headlightR.target = headlightTargetR;

  const cockpitGroup = new THREE.Group();
  bodyGroup.add(cockpitGroup);
  const steeringWheel = new THREE.Group();
  let wiperL = new THREE.Group();
  let wiperR = new THREE.Group();
  let rearMirrorScreen = new THREE.Mesh();
  let sideMirrorScreenL = new THREE.Mesh();
  let sideMirrorScreenR = new THREE.Mesh();

  if (spec.bodyStyle === 'heli') {
    // -------------------------------------------------------------------------
    // Playable «Ми-Sky H1» Helicopter (Bubble Cockpit, Skids, Spinning Rotors)
    // -------------------------------------------------------------------------
    const fuselageMat = paintMat;
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.25 });
    const skidMat = new THREE.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.42, metalness: 0.85 });
    const navRed = new THREE.MeshBasicMaterial({ color: 0xff2b2b });
    const navGreen = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    disposables.push(stripeMat, skidMat, navRed, navGreen);

    // Sleek central fuselage shell
    const cabinShell = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.38, 3.25), fuselageMat);
    cabinShell.position.set(0, 1.48, -0.35);
    cabinShell.castShadow = true;
    bodyGroup.add(cabinShell);

    // Curved upper engine cowling fairing
    const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.92, 2.8, 16), fuselageMat);
    cowling.rotation.x = Math.PI / 2;
    cowling.scale.set(1.05, 1.0, 0.68);
    cowling.position.set(0, 2.28, -0.05);
    cowling.castShadow = true;
    bodyGroup.add(cowling);

    // Side accent livery stripe
    for (const sx of [-1, 1]) {
      const st = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 3.28), stripeMat);
      st.position.set(sx * 1.03, 1.28, -0.35);
      bodyGroup.add(st);
    }

    // Transparent rounded bubble cockpit nose with visible dual seats & instruments
    const bubble = new THREE.Mesh(
      new THREE.SphereGeometry(1.04, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      glassMat
    );
    bubble.rotation.x = -Math.PI / 2 + 0.18;
    bubble.scale.set(0.98, 1.1, 0.86);
    bubble.position.set(0, 1.48, -1.78);
    bodyGroup.add(bubble);

    // Dual cockpit seats + pilot stick
    for (const sx of [-0.42, 0.42]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.45), interiorMat);
      seat.position.set(sx, 1.22, -1.25);
      cockpitGroup.add(seat);
    }
    const heliDash = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 0.42), interiorMat);
    heliDash.position.set(0, 1.38, -2.18);
    cockpitGroup.add(heliDash);
    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.17), new THREE.MeshBasicMaterial({ map: dashTex }));
    dashScreen.position.set(-0.38, 1.46, -1.96);
    dashScreen.rotation.x = -0.18;
    cockpitGroup.add(dashScreen);

    // Tapered tail boom extending aft (+Z)
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.42, 4.6, 12), fuselageMat);
    boom.rotation.x = Math.PI / 2;
    boom.position.set(0, 1.85, 3.25);
    boom.castShadow = true;
    bodyGroup.add(boom);

    // Horizontal stabilizer winglet + vertical tail fin
    const hStab = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.48), stripeMat);
    hStab.position.set(0, 1.88, 4.6);
    bodyGroup.add(hStab);
    const vFin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 0.72), fuselageMat);
    vFin.position.set(0, 2.38, 5.25);
    vFin.rotation.x = -0.22;
    vFin.castShadow = true;
    bodyGroup.add(vFin);

    // Tubular twin landing skids & cross-struts
    for (const sx of [-1.05, 1.05]) {
      const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.1, 10), skidMat);
      skid.rotation.x = Math.PI / 2;
      skid.position.set(sx, 0.14, -0.45);
      skid.castShadow = true;
      bodyGroup.add(skid);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 8), skidMat);
      tip.rotation.x = Math.PI / 2 + 0.55;
      tip.position.set(sx, 0.28, -2.65);
      bodyGroup.add(tip);
      for (const sz of [-1.35, 0.65]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.92, 8), skidMat);
        strut.position.set(sx * 0.85, 0.54, sz);
        strut.rotation.z = sx * 0.34;
        bodyGroup.add(strut);
      }
      // Wingtip navigation lights
      const nav = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), sx < 0 ? navRed : navGreen);
      nav.position.set(sx * 1.12, 1.48, -0.45);
      bodyGroup.add(nav);
    }

    // Twin turbine exhaust nozzles
    for (const sx of [-0.42, 0.42]) {
      const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.45, 10), skidMat);
      noz.rotation.x = Math.PI / 2;
      noz.position.set(sx, 2.38, 1.38);
      bodyGroup.add(noz);
    }

    // Articulated 4-blade Main Rotor Assembly
    mainRotorPivot = new THREE.Group();
    mainRotorPivot.position.set(0, 2.98, -0.15);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.52, 12), skidMat);
    mast.position.y = -0.22;
    mainRotorPivot.add(mast);
    const hubCap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), chromeMat);
    hubCap.scale.y = 0.5;
    mainRotorPivot.add(hubCap);
    for (let i = 0; i < 4; i++) {
      const bladeWrap = new THREE.Group();
      bladeWrap.rotation.y = (i / 4) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 4.9), trimMat);
      blade.position.set(0, 0, 2.5);
      blade.castShadow = true;
      bladeWrap.add(blade);
      const bladeTip = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.036, 0.42), stripeMat);
      bladeTip.position.set(0, 0, 4.78);
      bladeWrap.add(bladeTip);
      mainRotorPivot.add(bladeWrap);
    }
    bodyGroup.add(mainRotorPivot);

    // Spinning Tail Rotor Assembly
    tailRotorPivot = new THREE.Group();
    tailRotorPivot.position.set(0.18, 2.68, 5.42);
    for (let i = 0; i < 2; i++) {
      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.38, 0.12), trimMat);
      tb.rotation.x = i * (Math.PI / 2);
      tailRotorPivot.add(tb);
    }
    bodyGroup.add(tailRotorPivot);

    // Subtle nose searchlight
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), headlightMat);
    hl.position.set(0, 0.86, -2.52);
    bodyGroup.add(hl);
    headlightMeshes.push(hl);
  } else if (spec.bodyStyle === 'bus' || spec.bodyStyle === 'tram') {
    const isTram = spec.bodyStyle === 'tram';
    const w = spec.width;
    const len = spec.length;
    const h = spec.height;
    const floorY = spec.groundClearance + 0.14;
    const beltY = spec.groundClearance + 1.02;

    // Lower chassis apron
    const floorPan = new THREE.Mesh(new THREE.BoxGeometry(w - 0.08, 0.22, len - 0.3), trimMat);
    floorPan.position.y = floorY;
    floorPan.castShadow = true;
    bodyGroup.add(floorPan);

    // Warm lit interior floor + ceiling strip
    const innerLightMat = new THREE.MeshStandardMaterial({
      color: 0xf7f2e8,
      emissive: 0xffe4b8,
      emissiveIntensity: 0.72,
      roughness: 0.4,
    });
    const innerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, len - 1.4), innerLightMat);
    innerStrip.position.set(0, h - 0.18, 0);
    bodyGroup.add(innerStrip);
    disposables.push(innerLightMat);

    // Left solid side skirt + painted side body (below windows)
    const lowerSideH = beltY - floorY;
    const sideLeft = new THREE.Mesh(new THREE.BoxGeometry(0.12, lowerSideH, len - 0.4), paintMat);
    sideLeft.position.set(-w / 2 + 0.06, floorY + lowerSideH / 2, 0);
    sideLeft.castShadow = true;
    sideLeft.receiveShadow = true;
    bodyGroup.add(sideLeft);
    sideTrimL = sideLeft;

    // Right painted side skirt split around door bays
    const doorZPositions = isTram ? [-3.2, 2.8] : [-2.6, 2.1];
    const sideRight = new THREE.Mesh(new THREE.BoxGeometry(0.12, lowerSideH, len - 0.4), paintMat);
    sideRight.position.set(w / 2 - 0.06, floorY + lowerSideH / 2, 0);
    sideRight.castShadow = true;
    bodyGroup.add(sideRight);
    sideTrimR = sideRight;

    // Animated sliding glass passenger doors on right side (+X)
    const doorMat = new THREE.MeshPhysicalMaterial({
      color: 0x162432,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1.0,
    });
    disposables.push(doorMat);
    for (const dz of doorZPositions) {
      for (const leaf of [-1, 1]) {
        const doorLeaf = new THREE.Group();
        const pane = new THREE.Mesh(new THREE.BoxGeometry(0.08, h - floorY - 0.52, 0.68), doorMat);
        pane.position.y = (h - floorY - 0.52) / 2;
        doorLeaf.add(pane);
        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.7), paintMat);
        frame.position.y = 0.31;
        doorLeaf.add(frame);
        const closedZ = dz + leaf * 0.36;
        doorLeaf.position.set(w / 2 - 0.01, floorY + 0.08, closedZ);
        bodyGroup.add(doorLeaf);
        slidingDoors.push({ mesh: doorLeaf, closedZ, openDeltaZ: leaf * 0.68 });
      }
    }

    // Accent livery stripe along both sides
    const stripeMat = new THREE.MeshStandardMaterial({
      color: isTram ? 0xf8fafc : 0xf59e0b,
      roughness: 0.28,
      metalness: 0.35,
    });
    disposables.push(stripeMat);
    for (const sx of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, len - 0.6), stripeMat);
      stripe.position.set(sx * (w / 2 + 0.01), beltY - 0.14, 0);
      bodyGroup.add(stripe);
    }

    // Roof deck with aerodynamic shroud & AC pods
    const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(w - 0.06, 0.22, len - 0.3), paintMat);
    roofMesh.position.y = h - 0.11;
    roofMesh.castShadow = true;
    bodyGroup.add(roofMesh);

    const podMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.42, metalness: 0.2 });
    disposables.push(podMat);
    for (const pz of isTram ? [-3.4, 3.4] : [-1.8, 2.4]) {
      const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.28, 2.2), podMat);
      acPod.position.set(0, h + 0.14, pz);
      bodyGroup.add(acPod);
    }

    // Articulated bellows joint + roof pantograph on Tram!
    if (isTram) {
      const bellows = new THREE.Mesh(
        new THREE.BoxGeometry(w - 0.14, h - floorY - 0.2, 0.9),
        new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.9 })
      );
      bellows.position.set(0, floorY + (h - floorY - 0.2) / 2, 0);
      bodyGroup.add(bellows);

      // Sleek diamond pantograph reaching overhead catenary wire at y = 6.22m
      const pantoGroup = new THREE.Group();
      const baseBar = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 0.6), trimMat);
      pantoGroup.add(baseBar);
      const armGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.82, 8);
      for (const side of [-1, 1]) {
        const lowerArm = new THREE.Mesh(armGeo, chromeMat);
        lowerArm.position.set(side * 0.18, 0.72, 0.46);
        lowerArm.rotation.x = -0.62;
        pantoGroup.add(lowerArm);
        const upperArm = new THREE.Mesh(armGeo, chromeMat);
        upperArm.position.set(side * 0.18, 1.98, 0.46);
        upperArm.rotation.x = 0.62;
        pantoGroup.add(upperArm);
      }
      const contactBar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.07, 0.14), trimMat);
      contactBar.position.set(0, 2.74, -0.02);
      pantoGroup.add(contactBar);
      pantoGroup.position.set(0, h + 0.05, -2.5);
      bodyGroup.add(pantoGroup);
    }

    // Tapered front & rear caps + panoramic glass windshield
    const frontCap = new THREE.Group();
    const fcLower = new THREE.Mesh(new THREE.BoxGeometry(w, lowerSideH + 0.25, 0.55), paintMat);
    fcLower.position.y = floorY + lowerSideH / 2 + 0.05;
    frontCap.add(fcLower);
    const fcRoof = new THREE.Mesh(new THREE.BoxGeometry(w - 0.1, 0.42, 0.58), paintMat);
    fcRoof.position.y = h - 0.26;
    frontCap.add(fcRoof);

    // Glowing LED destination route board (swappable via setBusRoute)
    const signTex = makeRouteSignTexture(
      isTram ? 'Т-4' : '04',
      isTram ? 'ЦЕНТР — ДЕПО' : 'ПРОСПЕКТ',
      '#101318',
      isTram ? '#fbbf24' : '#f97316'
    );
    disposables.push(signTex);
    const frontSignMat = new THREE.MeshBasicMaterial({ map: signTex });
    routeSignMats.push(frontSignMat);
    disposables.push(frontSignMat);
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.34), frontSignMat);
    signMesh.position.set(0, h - 0.26, -0.3);
    signMesh.rotation.y = Math.PI;
    frontCap.add(signMesh);

    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.38, 0.32), trimMat);
    fBumper.position.set(0, floorY + 0.1, -0.2);
    frontCap.add(fBumper);
    frontBumperBase = new THREE.Vector3(0, 0, -len / 2 + 0.18);
    frontCap.position.copy(frontBumperBase);
    bodyGroup.add(frontCap);
    frontBumper = frontCap;

    const rearCap = new THREE.Group();
    const rcBody = new THREE.Mesh(new THREE.BoxGeometry(w, h - floorY - 0.15, 0.48), paintMat);
    rcBody.position.y = floorY + (h - floorY - 0.15) / 2;
    rearCap.add(rcBody);
    // Dark recessed rear window surround + tinted glass
    const rcFrame = new THREE.Mesh(new THREE.BoxGeometry(w - 0.24, 1.18, 0.06), trimMat);
    rcFrame.position.set(0, h - 0.96, 0.23);
    rearCap.add(rcFrame);
    const rcWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.4, 1.0),
      new THREE.MeshPhysicalMaterial({ color: 0x0f1722, roughness: 0.08, metalness: 0.55, clearcoat: 1.0 })
    );
    rcWindow.position.set(0, h - 0.96, 0.268);
    rearCap.add(rcWindow);
    // Rear livery accent stripe wrapping around back
    const rcStripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.2, 0.06), stripeMat);
    rcStripe.position.set(0, beltY - 0.14, 0.23);
    rearCap.add(rcStripe);
    // Rear dark bumper + diffuser trim + license plate
    const rcBumper = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, 0.36, 0.26), trimMat);
    rcBumper.position.set(0, floorY + 0.14, 0.2);
    rearCap.add(rcBumper);
    const rcPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.13, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
    );
    rcPlate.position.set(0, floorY + 0.2, 0.33);
    rearCap.add(rcPlate);
    // Rear LED route matrix board
    const rearSignMat = new THREE.MeshBasicMaterial({ map: signTex });
    routeSignMats.push(rearSignMat);
    disposables.push(rearSignMat);
    const rcSign = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.26), rearSignMat);
    rcSign.position.set(0, h - 0.24, 0.255);
    rearCap.add(rcSign);
    // High center LED brake light bar + engine ventilation grille
    const thirdBrake = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.06), brakeLightMat);
    thirdBrake.position.set(0, h - 0.4, 0.255);
    rearCap.add(thirdBrake);
    if (!isTram) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.32, 0.05), trimMat);
      vent.position.set(0, floorY + 0.62, 0.24);
      rearCap.add(vent);
    }
    rearBumperBase = new THREE.Vector3(0, 0, len / 2 - 0.18);
    rearCap.position.copy(rearBumperBase);
    bodyGroup.add(rearCap);
    rearBumper = rearCap;

    // Panoramic tinted side & front windows
    const winH = h - beltY - 0.38;
    const frontWS = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.18, winH + 0.28), glassMat);
    frontWS.position.set(0, beltY + winH / 2 + 0.04, -len / 2 + 0.02);
    frontWS.rotation.y = Math.PI;
    bodyGroup.add(frontWS);

    for (const sx of [-1, 1]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.85, winH), glassMat);
      sideGlass.position.set(sx * (w / 2 - 0.02), beltY + winH / 2, 0);
      sideGlass.rotation.y = sx * Math.PI / 2;
      bodyGroup.add(sideGlass);
    }

    // Window vertical black mullions
    const pillarGeo = new THREE.BoxGeometry(0.08, winH + 0.12, 0.12);
    const pillarStep = 1.9;
    for (let pz = -len / 2 + 1.2; pz < len / 2 - 0.8; pz += pillarStep) {
      for (const sx of [-1, 1]) {
        const pil = new THREE.Mesh(pillarGeo, trimMat);
        pil.position.set(sx * (w / 2 - 0.03), beltY + winH / 2, pz);
        bodyGroup.add(pil);
      }
    }

    // Interior seats, yellow handrails & dynamic seated passenger slots
    const seatMat = new THREE.MeshStandardMaterial({ color: isTram ? 0x1e3a5f : 0x2a4562, roughness: 0.78 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.28, metalness: 0.65 });
    disposables.push(seatMat, railMat);

    const rowCount = isTram ? 9 : 6;
    let seatSeed = 0;
    for (let r = 0; r < rowCount; r++) {
      const rz = -len / 2 + 2.3 + r * ((len - 3.6) / rowCount);
      for (const sx of [-1, 1]) {
        const seatX = sx * (w * 0.31);
        const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.48), seatMat);
        cushion.position.set(seatX, floorY + 0.42, rz);
        bodyGroup.add(cushion);
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.12), seatMat);
        back.position.set(seatX, floorY + 0.72, rz + 0.2);
        bodyGroup.add(back);

        // Passenger placeholder (initially hidden until boarded at stop, or 2 already seated)
        const pax = buildSeatedPassenger(seatSeed++);
        pax.position.set(seatX, floorY + 0.44, rz);
        pax.rotation.y = Math.PI;
        pax.visible = false;
        bodyGroup.add(pax);
        passengerSeats.push(pax);
      }
      if (r % 2 === 0) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h - floorY - 0.35, 8), railMat);
        pole.position.set(0.35, floorY + (h - floorY - 0.35) / 2, rz);
        bodyGroup.add(pole);
      }
    }

    // Headlights & Taillights
    for (const s of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), headlightMat);
      hl.position.set(s * (w / 2 - 0.38), floorY + 0.46, -len / 2 - 0.08);
      bodyGroup.add(hl);
      headlightMeshes.push(hl);

      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.08), brakeLightMat);
      tl.position.set(s * (w / 2 - 0.32), floorY + 0.66, len / 2 + 0.06);
      bodyGroup.add(tl);
      brakeLightMeshes.push(tl);
    }

    // Wide driver cab dashboard & steering wheel
    const dash = new THREE.Mesh(new THREE.BoxGeometry(w - 0.26, 0.42, 0.65), interiorMat);
    dash.position.set(0, floorY + 0.92, -len / 2 + 0.6);
    cockpitGroup.add(dash);

    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.2), new THREE.MeshBasicMaterial({ map: dashTex }));
    dashScreen.position.set(spec.eyeOffset[0], floorY + 1.18, -len / 2 + 0.94);
    dashScreen.rotation.x = -0.18;
    cockpitGroup.add(dashScreen);

    if (!isTram) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 10, 24), interiorMat);
      steeringWheel.add(rim);
      steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.025), chromeMat));
      steeringWheel.position.set(spec.eyeOffset[0], floorY + 1.14, -len / 2 + 1.05);
      steeringWheel.rotation.x = -0.65;
      cockpitGroup.add(steeringWheel);
    } else {
      // Tram master controller lever
      const lever = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), chromeMat);
      lever.position.set(spec.eyeOffset[0] - 0.35, floorY + 1.12, -len / 2 + 0.95);
      cockpitGroup.add(lever);
    }

    // Wipers & Mirrors
    const makeWiper = (xOff: number) => {
      const g = new THREE.Group();
      g.position.set(xOff, beltY + 0.06, -len / 2 - 0.02);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.95), trimMat);
      arm.position.set(0.32, 0.06, 0);
      arm.rotation.z = -1.35;
      g.add(arm);
      return g;
    };
    wiperL = makeWiper(-0.75);
    wiperR = makeWiper(0.15);
    cockpitGroup.add(wiperL, wiperR);

    rearMirrorScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1), mirrorMatRear);
    rearMirrorScreen.position.set(0.05, h - 0.42, -len / 2 + 0.38);
    rearMirrorScreen.scale.x = -1;
    cockpitGroup.add(rearMirrorScreen);

    for (const side of [-1, 1] as const) {
      const mGroup = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.12), trimMat);
      mGroup.add(housing);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.36), side < 0 ? mirrorMatSideL : mirrorMatSideR);
      screen.position.z = 0.065;
      screen.scale.x = -1;
      mGroup.add(screen);
      mGroup.position.set(side * (w / 2 + 0.24), beltY + 0.45, -len / 2 + 0.32);
      bodyGroup.add(mGroup);
      if (side < 0) sideMirrorScreenL = screen;
      else sideMirrorScreenR = screen;
    }

    hood = frontCap;
    hoodBase = frontBumperBase.clone();
  } else {
    // -------------------------------------------------------------------------
    // Upgraded Sculpted Sports Car / Hypercar / Sedan / SUV
    // -------------------------------------------------------------------------
    const lowerGeo = createSculptedLowerBody(spec);
    disposables.push(lowerGeo);
    const sculptedHull = new THREE.Mesh(lowerGeo, paintMat);
    sculptedHull.castShadow = true;
    sculptedHull.receiveShadow = true;
    bodyGroup.add(sculptedHull);

    // Dark recessed underbody floorpan
    const underbody = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width - 0.14, 0.14, spec.length - 0.3),
      trimMat
    );
    underbody.position.y = spec.groundClearance + 0.09;
    bodyGroup.add(underbody);

    // Dark wheel-well recesses so tires sit crisply inside body arches
    const wellGeo = new THREE.CylinderGeometry(spec.wheelRadius + 0.075, spec.wheelRadius + 0.075, 0.38, 18);
    wellGeo.rotateZ(Math.PI / 2);
    const wellMat = new THREE.MeshBasicMaterial({ color: 0x090b0f });
    disposables.push(wellGeo, wellMat);
    for (const [wx, wz] of [
      [-spec.trackWidth / 2 + 0.05, -spec.wheelbase / 2],
      [spec.trackWidth / 2 - 0.05, -spec.wheelbase / 2],
      [-spec.trackWidth / 2 + 0.05, spec.wheelbase / 2],
      [spec.trackWidth / 2 - 0.05, spec.wheelbase / 2],
    ]) {
      const well = new THREE.Mesh(wellGeo, wellMat);
      well.position.set(wx, spec.wheelRadius, wz);
      bodyGroup.add(well);
    }

    // Sculpted flared wheel arches (4 muscular shoulders)
    const archGeo = new THREE.CylinderGeometry(spec.wheelRadius + 0.125, spec.wheelRadius + 0.125, 0.14, 20, 1, false, 0, Math.PI);
    archGeo.rotateZ(Math.PI / 2);
    for (const [ax, az] of [
      [-spec.width / 2 + 0.07, -spec.wheelbase / 2],
      [spec.width / 2 - 0.07, -spec.wheelbase / 2],
      [-spec.width / 2 + 0.07, spec.wheelbase / 2],
      [spec.width / 2 - 0.07, spec.wheelbase / 2],
    ]) {
      const arch = new THREE.Mesh(archGeo, paintMat);
      arch.position.set(ax, spec.wheelRadius + 0.015, az);
      bodyGroup.add(arch);
    }

    // Sculpted curved roof panel
    const roofCapW = spec.width - 0.44;
    const roofCapL = spec.bodyStyle === 'suv' ? spec.cabinLength * 0.9 : spec.cabinLength * 0.62;
    const roofCap = new THREE.Mesh(new THREE.BoxGeometry(roofCapW, 0.075, roofCapL), paintMat);
    roofCap.position.set(0, spec.height - 0.035, spec.cabinOffsetZ + 0.08);
    roofCap.castShadow = true;
    bodyGroup.add(roofCap);

    // Side skirts & fender trim
    const fenderGeo = new THREE.BoxGeometry(0.12, 0.11, spec.wheelbase - spec.wheelRadius * 1.8);
    const sL = new THREE.Mesh(fenderGeo, trimMat);
    sL.position.set(-spec.width / 2 + 0.05, spec.groundClearance + 0.09, 0);
    bodyGroup.add(sL);
    const sR = sL.clone();
    sR.position.x = spec.width / 2 - 0.05;
    bodyGroup.add(sR);
    sideTrimL = sL;
    sideTrimR = sR;

    // Damageable Hood
    const hoodLen = spec.bodyStyle === 'suv' ? 1.32 : 1.54;
    hood = new THREE.Group();
    const hoodMesh = new THREE.Mesh(new THREE.BoxGeometry(spec.width - 0.3, 0.065, hoodLen), paintMat);
    hoodMesh.castShadow = true;
    hood.add(hoodMesh);
    const bulge = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.42, 0.04, hoodLen * 0.78), paintMat);
    bulge.position.set(0, 0.036, 0.08);
    hood.add(bulge);
    hoodBase = new THREE.Vector3(0, spec.hoodHeight + 0.02, -spec.length / 2 + hoodLen / 2 + 0.14);
    hood.position.copy(hoodBase);
    hood.rotation.x = 0.08;
    bodyGroup.add(hood);

    // Damageable Front Bumper + Grille + Carbon Splitter
    frontBumper = new THREE.Group();
    const fbMain = new THREE.Mesh(new THREE.BoxGeometry(spec.width - 0.04, 0.32, 0.28), paintMat);
    fbMain.castShadow = true;
    frontBumper.add(fbMain);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.56, 0.2, 0.08), trimMat);
    grille.position.set(0, -0.02, -0.14);
    frontBumper.add(grille);
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(spec.width + 0.02, 0.042, 0.34), trimMat);
    splitter.position.set(0, -0.15, -0.08);
    frontBumper.add(splitter);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.032, 0.04), chromeMat);
    badge.position.set(0, 0.02, -0.17);
    frontBumper.add(badge);
    frontBumperBase = new THREE.Vector3(0, spec.groundClearance + 0.21, -spec.length / 2 + 0.11);
    frontBumper.position.copy(frontBumperBase);
    bodyGroup.add(frontBumper);

    // Damageable Rear Bumper + Diffuser + Quad Chrome Exhausts
    rearBumper = new THREE.Group();
    const rbMain = new THREE.Mesh(new THREE.BoxGeometry(spec.width - 0.04, 0.4, 0.3), paintMat);
    rbMain.castShadow = true;
    rearBumper.add(rbMain);
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.74, 0.18, 0.16), trimMat);
    diffuser.position.set(0, -0.13, 0.13);
    rearBumper.add(diffuser);
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.12, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42 })
    );
    plate.position.set(0, 0.04, 0.16);
    rearBumper.add(plate);
    const exhaustGeo = new THREE.CylinderGeometry(0.056, 0.056, 0.2, 12);
    exhaustGeo.rotateX(Math.PI / 2);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(exhaustGeo, chromeMat);
      tip.position.set(side * (spec.width * 0.3), -0.1, 0.16);
      rearBumper.add(tip);
      const tip2 = tip.clone();
      tip2.position.x = side * (spec.width * 0.22);
      rearBumper.add(tip2);
    }
    rearBumperBase = new THREE.Vector3(0, spec.groundClearance + 0.25, spec.length / 2 - 0.11);
    rearBumper.position.copy(rearBumperBase);
    bodyGroup.add(rearBumper);

    // Iconic G-Class X / Гелик exterior hardware (vertical-slat grille, bull-bar, round LED halos, spare wheel pod, side exhausts, roof rack)
    if (spec.bodyStyle === 'suv') {
      // Wide vertical-slat Panamericana grille + chrome bull-bar guard
      for (let s = -4; s <= 4; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.26, 0.06), chromeMat);
        slat.position.set(s * 0.11, 0.02, -0.175);
        frontBumper.add(slat);
      }
      const bullBar = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.56, 0.055, 0.08), chromeMat);
      bullBar.position.set(0, 0.24, -0.22);
      frontBumper.add(bullBar);
      for (const sx of [-0.54, 0.54]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.08), chromeMat);
        post.position.set(sx, 0.09, -0.22);
        frontBumper.add(post);
      }
      // Iconic round LED halo headlights on upright front fenders
      const haloGeo = new THREE.TorusGeometry(0.145, 0.026, 10, 22);
      const lensGeo = new THREE.CircleGeometry(0.125, 18);
      for (const side of [-1, 1]) {
        const halo = new THREE.Mesh(haloGeo, headlightMat);
        halo.position.set(side * (spec.width / 2 - 0.33), spec.hoodHeight - 0.13, -spec.length / 2 + 0.01);
        halo.rotation.y = Math.PI;
        bodyGroup.add(halo);
        const lens = new THREE.Mesh(lensGeo, headlightMat);
        lens.position.set(side * (spec.width / 2 - 0.33), spec.hoodHeight - 0.13, -spec.length / 2 + 0.015);
        lens.rotation.y = Math.PI;
        bodyGroup.add(lens);
        headlightMeshes.push(halo);
        // Classic hood-top orange turn indicator pods
        const pod = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.085, 0.22),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.4, roughness: 0.2 })
        );
        pod.position.set(side * (spec.width / 2 - 0.22), spec.hoodHeight + 0.08, -spec.length / 2 + 0.28);
        bodyGroup.add(pod);
      }
      // Tailgate spare-wheel carrier pod + dark cover & chrome bezel ring
      const spareTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.24, 24), trimMat);
      spareTire.rotation.x = Math.PI / 2;
      spareTire.position.set(0.08, spec.hoodHeight + 0.08, spec.length / 2 + 0.14);
      spareTire.castShadow = true;
      bodyGroup.add(spareTire);
      const spareRing = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.032, 10, 26), chromeMat);
      spareRing.position.set(0.08, spec.hoodHeight + 0.08, spec.length / 2 + 0.255);
      bodyGroup.add(spareRing);
      const spareCap = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24), paintMat);
      spareCap.rotation.x = Math.PI / 2;
      spareCap.position.set(0.08, spec.hoodHeight + 0.08, spec.length / 2 + 0.245);
      bodyGroup.add(spareCap);
      // Heavy aluminum expedition roof rack bars
      for (const sx of [-0.72, 0.72]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, spec.cabinLength * 0.85), trimMat);
        rail.position.set(sx, spec.height + 0.055, spec.cabinOffsetZ + 0.08);
        bodyGroup.add(rail);
      }
      for (const rz of [-0.55, 0.4, 1.35]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.045, 0.07), trimMat);
        bar.position.set(0, spec.height + 0.09, rz);
        bodyGroup.add(bar);
      }
      // Signature side-exit dual chrome exhaust pipes ahead of rear wheels
      for (const sx of [-1, 1]) {
        for (const ez of [0.32, 0.48]) {
          const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 10), chromeMat);
          pipe.rotation.z = Math.PI / 2;
          pipe.position.set(sx * (spec.width / 2 + 0.02), spec.groundClearance + 0.08, ez);
          bodyGroup.add(pipe);
        }
      }
    } else {
      // Sharp LED Headlight blades
      for (const side of [-1, 1]) {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.1), headlightMat);
        hl.position.set(side * (spec.width / 2 - 0.33), spec.hoodHeight - 0.12, -spec.length / 2 + 0.06);
        hl.rotation.y = side * 0.14;
        bodyGroup.add(hl);
        headlightMeshes.push(hl);
      }
    }

    // Continuous LED Taillight Blade (mounted proud of tailgate on boxy SUV)
    if (spec.bodyStyle === 'suv') {
      for (const side of [-1, 1]) {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.09), brakeLightMat);
        tl.position.set(side * (spec.width / 2 - 0.26), spec.groundClearance + 0.56, spec.length / 2 + 0.04);
        bodyGroup.add(tl);
        brakeLightMeshes.push(tl);
      }
      const centerBar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.055, 0.06), brakeLightMat);
      centerBar.position.set(0, spec.height - 0.1, spec.cabinOffsetZ + spec.cabinLength / 2 + 0.02);
      bodyGroup.add(centerBar);
      brakeLightMeshes.push(centerBar);
    } else {
      const centerBar = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.84, 0.055, 0.06), brakeLightMat);
      centerBar.position.set(0, spec.hoodHeight - 0.08, spec.length / 2 - 0.04);
      bodyGroup.add(centerBar);
      brakeLightMeshes.push(centerBar);
      for (const side of [-1, 1]) {
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.08), brakeLightMat);
        tl.position.set(side * (spec.width / 2 - 0.34), spec.hoodHeight - 0.08, spec.length / 2 - 0.04);
        bodyGroup.add(tl);
        brakeLightMeshes.push(tl);
      }
    }

    // Swan-neck Rear GT Wing Spoiler
    if (spec.spoiler) {
      spoiler = new THREE.Group();
      const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.width * 0.9, 0.045, 0.32), trimMat);
      wing.rotation.x = 0.08;
      wing.castShadow = true;
      spoiler.add(wing);
      for (const s of [-1, 1]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.24, 0.16), trimMat);
        pylon.position.set(s * 0.44, -0.12, 0.05);
        pylon.rotation.x = -0.22;
        spoiler.add(pylon);
        const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.38), paintMat);
        endplate.position.set(s * spec.width * 0.45, -0.01, 0);
        spoiler.add(endplate);
      }
      spoiler.position.set(0, spec.hoodHeight + 0.3, spec.length / 2 - 0.26);
      bodyGroup.add(spoiler);
    }

    // Pillars & Smoked Glass
    const pillarGeo = new THREE.BoxGeometry(0.075, spec.cabinHeight + 0.14, 0.085);
    const wsZ = spec.cabinOffsetZ - spec.cabinLength * 0.44;
    const rwZ = spec.cabinOffsetZ + spec.cabinLength * 0.48;
    for (const side of [-1, 1]) {
      const aPillar = new THREE.Mesh(pillarGeo, interiorMat);
      aPillar.position.set(side * (spec.width / 2 - 0.24), spec.hoodHeight + spec.cabinHeight * 0.48, wsZ);
      aPillar.rotation.x = 0.62;
      aPillar.rotation.z = side * 0.15;
      bodyGroup.add(aPillar);

      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, spec.cabinHeight + 0.16, 0.12), paintMat);
      cPillar.position.set(side * (spec.width / 2 - 0.23), spec.hoodHeight + spec.cabinHeight * 0.46, rwZ);
      cPillar.rotation.x = spec.bodyStyle === 'suv' ? -0.12 : -0.68;
      cPillar.rotation.z = side * 0.14;
      bodyGroup.add(cPillar);

      const sideGlass = new THREE.Mesh(
        new THREE.PlaneGeometry(spec.cabinLength * 0.78, spec.cabinHeight * 0.85),
        glassMat
      );
      sideGlass.position.set(side * (spec.width / 2 - 0.23), spec.hoodHeight + spec.cabinHeight * 0.45, spec.cabinOffsetZ + 0.08);
      sideGlass.rotation.y = side * Math.PI / 2;
      bodyGroup.add(sideGlass);
    }

    const rearGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0e151f,
      roughness: 0.05,
      metalness: 0.48,
      clearcoat: 1.0,
      side: THREE.DoubleSide,
    });
    disposables.push(rearGlassMat);
    const rwHeight = spec.bodyStyle === 'suv' ? spec.cabinHeight * 0.96 : spec.cabinHeight * 1.24;
    const rwMesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.width - 0.48, rwHeight), rearGlassMat);
    rwMesh.position.set(0, spec.hoodHeight + spec.cabinHeight * 0.48, rwZ - 0.02);
    rwMesh.rotation.x = spec.bodyStyle === 'suv' ? -0.14 : -0.78;
    bodyGroup.add(rwMesh);

    const wsMesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.width - 0.48, spec.cabinHeight * 1.22), glassMat);
    wsMesh.position.set(0, spec.hoodHeight + spec.cabinHeight * 0.48, wsZ + 0.04);
    wsMesh.rotation.x = 0.72;
    wsMesh.renderOrder = 3;
    bodyGroup.add(wsMesh);

    // Cockpit interior
    const dash = new THREE.Mesh(new THREE.BoxGeometry(spec.width - 0.36, 0.26, 0.56), interiorMat);
    dash.position.set(0, spec.hoodHeight - 0.05, wsZ + 0.14);
    cockpitGroup.add(dash);

    const dashScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.155), new THREE.MeshBasicMaterial({ map: dashTex }));
    dashScreen.position.set(spec.eyeOffset[0], spec.hoodHeight + 0.05, wsZ + 0.43);
    dashScreen.rotation.x = -0.14;
    cockpitGroup.add(dashScreen);

    const centerScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x0e141e, emissive: 0x1e3a5f, emissiveIntensity: 0.55, roughness: 0.15 })
    );
    centerScreen.position.set(0, spec.hoodHeight + 0.04, wsZ + 0.43);
    centerScreen.rotation.x = -0.14;
    cockpitGroup.add(centerScreen);

    const consoleMesh = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 1.15), interiorMat);
    consoleMesh.position.set(0, spec.groundClearance + 0.36, spec.cabinOffsetZ + 0.1);
    cockpitGroup.add(consoleMesh);

    // Steering wheel
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 10, 28), interiorMat);
    steeringWheel.add(rim);
    const topMarker = new THREE.Mesh(
      new THREE.TorusGeometry(0.155, 0.023, 8, 6, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 })
    );
    topMarker.rotation.z = Math.PI / 2 - 0.12;
    steeringWheel.add(topMarker);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.036, 14), trimMat);
    hub.rotation.x = Math.PI / 2;
    steeringWheel.add(hub);
    steeringWheel.add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.018), chromeMat));
    const spVert = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.13, 0.018), chromeMat);
    spVert.position.y = -0.075;
    steeringWheel.add(spVert);
    steeringWheel.position.set(spec.eyeOffset[0], spec.hoodHeight + 0.03, wsZ + 0.62);
    steeringWheel.rotation.x = -0.22;
    cockpitGroup.add(steeringWheel);

    for (const s of [-1, 1]) {
      const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.58, 0.14), interiorMat);
      seatBack.position.set(s * 0.42, spec.groundClearance + 0.62, spec.cabinOffsetZ + 0.55);
      seatBack.rotation.x = -0.2;
      cockpitGroup.add(seatBack);
    }

    const rearHousing = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.058, 0.028), trimMat);
    rearHousing.position.set(0, spec.height - 0.12, wsZ + 0.34);
    cockpitGroup.add(rearHousing);
    rearMirrorScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.045), mirrorMatRear);
    rearMirrorScreen.position.set(0, spec.height - 0.12, wsZ + 0.356);
    rearMirrorScreen.scale.x = -1;
    cockpitGroup.add(rearMirrorScreen);

    for (const side of [-1, 1] as const) {
      const mGroup = new THREE.Group();
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.12), paintMat);
      housing.castShadow = true;
      mGroup.add(housing);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.08), trimMat);
      arm.position.set(-side * 0.12, -0.02, 0.02);
      mGroup.add(arm);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.21, 0.105), side < 0 ? mirrorMatSideL : mirrorMatSideR);
      screen.position.set(0, 0, 0.064);
      screen.scale.x = -1;
      mGroup.add(screen);
      mGroup.position.set(side * (spec.width / 2 + 0.08), spec.hoodHeight + 0.08, wsZ + 0.25);
      bodyGroup.add(mGroup);
      if (side < 0) sideMirrorScreenL = screen;
      else sideMirrorScreenR = screen;
    }

    const makeWiper = (xOff: number) => {
      const g = new THREE.Group();
      g.position.set(xOff, spec.hoodHeight + 0.06, wsZ - 0.14);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.02, 0.56), trimMat);
      arm.position.set(0.2, 0.03, 0.05);
      arm.rotation.z = -1.3;
      g.add(arm);
      return g;
    };
    wiperL = makeWiper(-0.56);
    wiperR = makeWiper(0.06);
    cockpitGroup.add(wiperL, wiperR);
  }

  // 4 Articulated Wheels (hidden for helicopter which uses landing skids)
  const fl = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, !!spec.isRail);
  const fr = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, !!spec.isRail);
  const rl = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, !!spec.isRail);
  const rr = buildWheelMesh(spec.wheelRadius, spec.wheelWidth, !!spec.isRail);

  const halfT = spec.trackWidth / 2;
  const halfWb = spec.wheelbase / 2;
  fl.pivot.position.set(-halfT, spec.wheelRadius, -halfWb);
  fr.pivot.position.set(halfT, spec.wheelRadius, -halfWb);
  rl.pivot.position.set(-halfT, spec.wheelRadius, halfWb);
  rr.pivot.position.set(halfT, spec.wheelRadius, halfWb);
  if (!spec.isAir) {
    root.add(fl.pivot, fr.pivot, rl.pivot, rr.pivot);
  }

  const setDoorsOpen = (open: boolean, dt: number) => {
    const target = open ? 1 : 0;
    doorProgress += (target - doorProgress) * Math.min(1, dt * 6.5);
    for (const d of slidingDoors) {
      d.mesh.position.z = d.closedZ + d.openDeltaZ * doorProgress;
    }
  };

  const setPassengersInside = (count: number) => {
    for (let i = 0; i < passengerSeats.length; i++) {
      passengerSeats[i].visible = i < count;
    }
  };

  const setBusRoute = (code: string, label: string, colorHex: string) => {
    if (spec.bodyStyle !== 'bus') return;
    paintMat.color.set(colorHex);
    const nextTex = makeRouteSignTexture(code, label, '#101318', '#f97316');
    disposables.push(nextTex);
    for (const m of routeSignMats) {
      m.map = nextTex;
      m.needsUpdate = true;
    }
  };

  const setRotorSpin = (angle: number) => {
    if (mainRotorPivot) mainRotorPivot.rotation.y = angle;
    if (tailRotorPivot) tailRotorPivot.rotation.x = angle * 4.2;
  };

  const updateDashboard = (
    speedKmh: number,
    rpm: number,
    maxRpm: number,
    gear: string,
    damageTotal: number
  ) => {
    const ctx = dashCtx;
    ctx.fillStyle = '#0b0e14';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, 252, 92);

    const rpmFrac = Math.max(0, Math.min(1, rpm / Math.max(1000, maxRpm)));
    ctx.fillStyle = '#1b2230';
    ctx.fillRect(14, 14, 228, 12);
    ctx.fillStyle = rpmFrac > 0.85 ? '#ef4444' : rpmFrac > 0.65 ? '#f59e0b' : spec.isRail ? '#22d3ee' : '#38bdf8';
    ctx.fillRect(14, 14, 228 * rpmFrac, 12);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 44px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(speedKmh)), 108, 72);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('КМ/Ч', 108, 86);
    ctx.fillStyle = '#f59e0b';
    ctx.font = 'bold 38px monospace';
    ctx.fillText(gear, 206, 70);

    if (damageTotal > 0.25) {
      ctx.fillStyle = damageTotal > 0.6 ? '#ef4444' : '#f59e0b';
      ctx.fillRect(18, 46, 18, 18);
      ctx.fillStyle = '#0b0e14';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('!', 27, 60);
    }
    dashTex.needsUpdate = true;
  };

  const applyDamageVisuals = (damage: DamageState) => {
    if (spec.isTransit) {
      frontBumper.position.z = frontBumperBase.z + damage.front * 0.14;
      rearBumper.position.z = rearBumperBase.z - damage.rear * 0.14;
      return;
    }
    frontBumper.position.set(
      frontBumperBase.x,
      frontBumperBase.y - damage.front * 0.09,
      frontBumperBase.z + damage.front * 0.22
    );
    frontBumper.rotation.set(damage.front * 0.14, (damage.right - damage.left) * 0.08, damage.front * 0.09);

    hood.position.set(hoodBase.x, hoodBase.y + damage.front * 0.08, hoodBase.z + damage.front * 0.06);
    hood.rotation.x = 0.06 - damage.front * 0.34;
    hood.rotation.z = (damage.left - damage.right) * 0.09;

    rearBumper.position.set(
      rearBumperBase.x,
      rearBumperBase.y - damage.rear * 0.08,
      rearBumperBase.z - damage.rear * 0.18
    );
    rearBumper.rotation.set(-damage.rear * 0.12, 0, -damage.rear * 0.08);

    sideTrimL.scale.x = 1 + damage.left * 0.35;
    sideTrimR.scale.x = 1 + damage.right * 0.35;

    if (spoiler) {
      spoiler.rotation.z = damage.rear * 0.18;
      spoiler.position.y = spec.hoodHeight + 0.28 - damage.rear * 0.06;
    }
  };

  const setPaintColor = (hex: string) => {
    paintMat.color.set(hex);
  };

  updateDashboard(0, 900, spec.maxRpm, 'N', 0);

  return {
    root,
    bodyGroup,
    wheels: {
      fl: fl.pivot,
      fr: fr.pivot,
      rl: rl.pivot,
      rr: rr.pivot,
      flSpin: fl.spin,
      frSpin: fr.spin,
      rlSpin: rl.spin,
      rrSpin: rr.spin,
    },
    paintMaterials: [paintMat],
    headlightMeshes,
    brakeLightMeshes,
    headlightL,
    headlightR,
    headlightTargetL,
    headlightTargetR,
    cockpit: {
      group: cockpitGroup,
      steeringWheel,
      wiperL,
      wiperR,
      rearMirrorScreen,
      sideMirrorScreenL,
      sideMirrorScreenR,
      dashCanvas,
      dashCtx,
      dashTex,
      mirrorMatRear,
      mirrorMatSideL,
      mirrorMatSideR,
    },
    damageParts: {
      frontBumper,
      hood,
      rearBumper,
      sideTrimL,
      sideTrimR,
      spoiler,
      frontBumperBase,
      hoodBase,
      rearBumperBase,
    },
    headlightMat,
    brakeLightMat,
    setDoorsOpen,
    setPassengersInside,
    setBusRoute,
    setRotorSpin,
    updateDashboard,
    applyDamageVisuals,
    setPaintColor,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
