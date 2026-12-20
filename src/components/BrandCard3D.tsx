import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUSINESS } from '../constants/business';
import {
  createBusinessCardGroup,
  createContactShadowPlane,
  createPedestalGroup,
  createSeedField,
  detectSoftwareWebGL,
} from './threeHelpers';

export function BrandCard3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const isSoftwareGl = detectSoftwareWebGL();
      const width = container.clientWidth || 560;
      const height = container.clientHeight || 380;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c100e');
      scene.fog = new THREE.FogExp2('#0c100e', 0.08);

      const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
      camera.position.set(0, 0.72, 5.4);
      camera.lookAt(0, 0.05, 0);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      container.appendChild(renderer.domElement);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();

      scene.add(new THREE.HemisphereLight('#c8d5dc', '#3b2b14', 0.65));

      const key = new THREE.DirectionalLight('#ffdc94', 2.4);
      key.position.set(4, 5, 4);
      scene.add(key);

      const rim = new THREE.PointLight('#d4a948', 11, 18);
      rim.position.set(-4, 2.5, -3);
      scene.add(rim);

      const seeds = createSeedField(54, 4.8, 2.4, 3.5);
      scene.add(seeds);

      const shadow = createContactShadowPlane(2.7);
      shadow.position.y = -1.22;
      scene.add(shadow);

      const pedestal = createPedestalGroup();
      pedestal.position.y = -1.21;
      pedestal.scale.setScalar(0.84);
      scene.add(pedestal);

      const cardGroup = createBusinessCardGroup(null);
      cardGroup.position.y = 0.08;
      scene.add(cardGroup);

      const loader = new THREE.TextureLoader();
      let cardTex: THREE.Texture | null = null;
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      loader.load(BUSINESS.assets.businessCard, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        cardTex = tex;
        cardGroup.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.PlaneGeometry) {
            const mat = obj.material as THREE.MeshStandardMaterial;
            mat.map = tex;
            mat.color.setHex(0xffffff);
            mat.needsUpdate = true;
          }
        });
      });

      let frameId = 0;
      let disposed = false;
      const start = performance.now();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const t = (performance.now() - start) / 1000;
        const targetY = pointerRef.current.x * 0.42 + Math.sin(t * 0.55) * 0.14;
        const targetX = -pointerRef.current.y * 0.22 + 0.03;

        cardGroup.rotation.y += (targetY - cardGroup.rotation.y) * 0.06;
        cardGroup.rotation.x += (targetX - cardGroup.rotation.x) * 0.06;
        cardGroup.position.y = 0.08 + Math.sin(t * 1.1) * 0.04;
        seeds.rotation.y = t * 0.08;

        renderer.render(scene, camera);
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
      };

      tick();

      const onResize = () => {
        if (!container || disposed) return;
        const w = container.clientWidth || 560;
        const h = container.clientHeight || 380;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      };

      const onMove = (e: PointerEvent) => {
        const rect = container.getBoundingClientRect();
        pointerRef.current.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointerRef.current.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      };

      const onLeave = () => {
        pointerRef.current.x = 0;
        pointerRef.current.y = 0;
      };

      window.addEventListener('resize', onResize);
      container.addEventListener('pointermove', onMove);
      container.addEventListener('pointerleave', onLeave);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        window.removeEventListener('resize', onResize);
        container.removeEventListener('pointermove', onMove);
        container.removeEventListener('pointerleave', onLeave);
        if (cardTex) cardTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    } catch {
      setFallbackMode(true);
    }
  }, []);

  if (fallbackMode) {
    return (
      <div className="w-full h-[360px] rounded-xl overflow-hidden bg-[#121614] border border-[#d4a948]/30 flex items-center justify-center p-6">
        <img
          src={BUSINESS.assets.businessCard}
          alt="Adarsh Traders Business Card"
          referrerPolicy="no-referrer"
          className="max-h-full w-auto rounded-lg shadow-2xl border border-[#d4a948]/40"
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-[360px] sm:h-[400px] rounded-xl overflow-hidden border border-[#d4a948]/25 bg-[#0c100e]">
      <div ref={mountRef} className="w-full h-full" />
      <p className="pointer-events-none absolute bottom-3 left-0 right-0 text-center text-[11px] text-[#b8b09c]">
        Move pointer across card to inspect 3D angle
      </p>
    </div>
  );
}
