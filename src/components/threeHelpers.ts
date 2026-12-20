import * as THREE from 'three';

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createSeedField(count: number, radiusX = 7.5, radiusY = 4.2, radiusZ = 6): THREE.InstancedMesh {
  const geo = new THREE.SphereGeometry(0.055, 8, 6);
  geo.scale(0.65, 1.45, 0.55);

  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.42,
    metalness: 0.65,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const dummy = new THREE.Object3D();
  const palette = [
    new THREE.Color('#e6bd5c'),
    new THREE.Color('#d4a948'),
    new THREE.Color('#b68430'),
    new THREE.Color('#7a5b2c'),
    new THREE.Color('#c9b179'),
  ];

  for (let i = 0; i < count; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const r = 1.4 + ((i * 73) % 100) / 100 * radiusX;
    const y = (((i * 37) % 100) / 100 - 0.5) * radiusY * 2;
    const z = (((i * 53) % 100) / 100 - 0.5) * radiusZ * 2;

    dummy.position.set(Math.cos(theta) * r * 0.72, y, z);
    dummy.rotation.set((i * 1.1) % Math.PI, (i * 0.7) % Math.PI, (i * 0.4) % Math.PI);
    const s = 0.7 + ((i * 19) % 100) / 100 * 0.9;
    dummy.scale.set(s, s * 1.15, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, palette[i % palette.length]);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  return mesh;
}

export function createPedestalGroup(): THREE.Group {
  const group = new THREE.Group();

  const obsidianMat = new THREE.MeshStandardMaterial({
    color: '#111513',
    roughness: 0.65,
    metalness: 0.2,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: '#d4a948',
    roughness: 0.22,
    metalness: 0.92,
    clearcoat: 0.35,
  });

  const glowRingMat = new THREE.MeshStandardMaterial({
    color: '#f2cd72',
    emissive: '#d4a948',
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.8,
  });

  // Base tiered plinth (grounded bottom at y=0)
  const baseTier = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.55, 0.18, 48), obsidianMat);
  baseTier.position.y = 0.09;
  baseTier.receiveShadow = true;
  group.add(baseTier);

  const lowerBrassRing = new THREE.Mesh(new THREE.TorusGeometry(2.36, 0.028, 12, 64), goldMat);
  lowerBrassRing.rotation.x = Math.PI / 2;
  lowerBrassRing.position.y = 0.18;
  group.add(lowerBrassRing);

  const midTier = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.15, 0.16, 48), obsidianMat);
  midTier.position.y = 0.26;
  midTier.receiveShadow = true;
  group.add(midTier);

  const glowingRing = new THREE.Mesh(new THREE.TorusGeometry(1.88, 0.022, 12, 64), glowRingMat);
  glowingRing.rotation.x = Math.PI / 2;
  glowingRing.position.y = 0.35;
  group.add(glowingRing);

  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.72, 0.08, 48), goldMat);
  topCap.position.y = 0.38;
  topCap.receiveShadow = true;
  group.add(topCap);

  return group;
}

export function createBusinessCardGroup(cardTexture: THREE.Texture | null): THREE.Group {
  const group = new THREE.Group();
  const cardW = 3.5;
  const cardH = 1.62;
  const depth = 0.055;

  const goldFrameMat = new THREE.MeshPhysicalMaterial({
    color: '#d4a948',
    metalness: 0.94,
    roughness: 0.2,
    clearcoat: 0.4,
  });

  const backMat = new THREE.MeshStandardMaterial({
    color: '#121614',
    metalness: 0.35,
    roughness: 0.52,
  });

  // Outer beveled metallic frame body
  const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(cardW + 0.09, cardH + 0.09, depth), goldFrameMat);
  frameMesh.castShadow = true;
  group.add(frameMesh);

  // Dark inner backing slab
  const innerSlab = new THREE.Mesh(new THREE.BoxGeometry(cardW + 0.02, cardH + 0.02, depth + 0.008), backMat);
  group.add(innerSlab);

  // Front face with original uploaded business card image
  const frontMat = new THREE.MeshStandardMaterial({
    color: cardTexture ? 0xffffff : 0x1a1e1c,
    map: cardTexture || undefined,
    roughness: 0.36,
    metalness: 0.14,
  });
  const frontPlane = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), frontMat);
  frontPlane.position.z = depth / 2 + 0.007;
  group.add(frontPlane);

  // Back face displays matching card texture subtly mirrored for 360 rotation
  const backPlane = new THREE.Mesh(new THREE.PlaneGeometry(cardW, cardH), frontMat);
  backPlane.position.z = -(depth / 2 + 0.007);
  backPlane.rotation.y = Math.PI;
  group.add(backPlane);

  // Corner brass accent studs
  const studGeo = new THREE.CylinderGeometry(0.026, 0.026, depth + 0.02, 12);
  studGeo.rotateX(Math.PI / 2);
  const sx = cardW / 2 + 0.025;
  const sy = cardH / 2 + 0.025;
  for (const [x, y] of [
    [-sx, sy],
    [sx, sy],
    [-sx, -sy],
    [sx, -sy],
  ]) {
    const stud = new THREE.Mesh(studGeo, goldFrameMat);
    stud.position.set(x, y, 0);
    group.add(stud);
  }

  return group;
}

export function createContactShadowPlane(radius = 3.2): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(radius * 2, radius * 2),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.01;
  return mesh;
}
