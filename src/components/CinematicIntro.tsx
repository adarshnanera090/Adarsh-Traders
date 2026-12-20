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

const TOTAL_DURATION = 12.0;

interface CinematicIntroProps {
  onComplete: () => void;
}

export function CinematicIntro({ onComplete }: CinematicIntroProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [hasMp4, setHasMp4] = useState(false);

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    // Respect prefers-reduced-motion immediately
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      finishIntro();
      return;
    }

    // Check if an optional Veo MP4 intro file exists in public/videos/adarsh-intro.mp4
    let cancelled = false;
    fetch(BUSINESS.assets.optionalIntroVideo, { method: 'HEAD' })
      .then((res) => {
        if (!cancelled && res.ok && (res.headers.get('content-type') || '').includes('video')) {
          setHasMp4(true);
        }
      })
      .catch(() => {
        // Optional MP4 not present — real-time 3D cinematic intro plays seamlessly
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || hasMp4) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#060807');
    scene.fog = new THREE.FogExp2('#060807', 0.085);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 80);
    camera.position.set(0, 1.35, 7.6);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Warm/cool studio 3-point lighting rig
    const hemi = new THREE.HemisphereLight('#c4d2d9', '#3a2a14', 0.55);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffd88a', 2.4);
    keyLight.position.set(4.5, 6.2, 5.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.PointLight('#d4a948', 12, 20);
    rimLight.position.set(-4.2, 2.8, -3.5);
    scene.add(rimLight);

    const sweepLight = new THREE.PointLight('#ffe7a8', 10, 10);
    sweepLight.position.set(-3.0, 1.4, 2.2);
    scene.add(sweepLight);

    // Floating seed particle field
    const seedField = createSeedField(120, 7.2, 3.6, 5.0);
    scene.add(seedField);

    // Contact shadow & glowing golden pedestal
    const shadowPlane = createContactShadowPlane(3.2);
    shadowPlane.position.y = -1.25;
    scene.add(shadowPlane);

    const pedestal = createPedestalGroup();
    pedestal.position.y = -1.24;
    pedestal.scale.set(0.01, 0.01, 0.01);
    scene.add(pedestal);

    // Rotating golden orbit ring around logo/card reveal
    const haloGeo = new THREE.TorusGeometry(2.05, 0.018, 12, 96);
    const haloMat = new THREE.MeshStandardMaterial({
      color: '#f2cd72',
      emissive: '#c8922d',
      emissiveIntensity: 0.75,
      metalness: 0.9,
      roughness: 0.2,
      transparent: true,
      opacity: 0,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.position.y = 0.12;
    scene.add(halo);

    // Original Business Card 3D Mesh
    const loader = new THREE.TextureLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    let cardTex: THREE.Texture | null = null;
    const cardGroup = createBusinessCardGroup(null);
    cardGroup.position.set(0, 0.2, 0);
    cardGroup.visible = false;
    scene.add(cardGroup);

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

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let lastReported = -1;
    const startTime = performance.now();
    let disposed = false;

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
      const t = (performance.now() - startTime) / 1000;
      const clamped = Math.min(t, TOTAL_DURATION);

      if (Math.floor(clamped * 10) !== lastReported) {
        lastReported = Math.floor(clamped * 10);
        setElapsedSec(clamped);
      }

      // Gentle seed field drift
      seedField.rotation.y = clamped * 0.085;
      seedField.rotation.x = Math.sin(clamped * 0.28) * 0.05;

      // 2-4s: Halo golden reveal ring
      if (clamped >= 1.6 && clamped <= 5.2) {
        const p = THREE.MathUtils.smoothstep(clamped, 1.6, 2.8);
        const out = 1 - THREE.MathUtils.smoothstep(clamped, 4.0, 5.1);
        haloMat.opacity = Math.min(p, out) * 0.9;
        halo.rotation.z = clamped * 0.7;
        halo.rotation.x = Math.sin(clamped * 0.8) * 0.35;
      } else {
        haloMat.opacity = 0;
      }

      // 3.8-12s: Pedestal & original 3D Business Card choreography
      if (clamped >= 3.8) {
        const enter = THREE.MathUtils.smoothstep(clamped, 3.8, 5.0);
        pedestal.scale.setScalar(Math.max(0.01, enter));
        cardGroup.visible = true;

        if (clamped < 7.0) {
          const spinProgress = (clamped - 3.8) / 3.2;
          cardGroup.rotation.y = (1 - Math.pow(1 - spinProgress, 2.4)) * Math.PI * 2;
          cardGroup.position.y = THREE.MathUtils.lerp(1.45, 0.08, enter);
          camera.position.x = Math.sin(spinProgress * Math.PI) * 1.15;
          camera.position.y = THREE.MathUtils.lerp(1.6, 0.52, enter);
          camera.position.z = THREE.MathUtils.lerp(7.6, 5.55, enter);
        } else if (clamped < 10.0) {
          const push = THREE.MathUtils.smoothstep(clamped, 7.0, 9.6);
          cardGroup.rotation.y = Math.sin((clamped - 7.0) * 0.65) * 0.08;
          cardGroup.position.y = 0.08 + Math.sin(clamped * 1.4) * 0.03;
          camera.position.x = THREE.MathUtils.lerp(0, 0, push);
          camera.position.y = THREE.MathUtils.lerp(0.52, 0.16, push);
          camera.position.z = THREE.MathUtils.lerp(5.55, 4.35, push);
          sweepLight.position.x = THREE.MathUtils.lerp(-3.5, 3.5, push);
        } else {
          const exit = THREE.MathUtils.smoothstep(clamped, 10.0, 11.4);
          cardGroup.rotation.y = Math.sin(clamped * 0.5) * 0.05;
          cardGroup.position.y = THREE.MathUtils.lerp(0.08, -0.35, exit);
          camera.position.z = THREE.MathUtils.lerp(4.35, 6.2, exit);
        }
      } else {
        cardGroup.visible = false;
        pedestal.scale.setScalar(0.01);
        camera.position.set(0, 0.3, THREE.MathUtils.lerp(8.2, 6.6, clamped / 3.8));
      }

      camera.lookAt(0, 0.05, 0);
      renderer.render(scene, camera);

      if (t >= TOTAL_DURATION) {
        finishIntro();
        return;
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      if (cardTex) cardTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [hasMp4]);

  // Sequence phase calculations for crisp DOM overlays
  const logoOpacity =
    elapsedSec < 1.8
      ? 0
      : elapsedSec < 3.6
      ? Math.min(1, (elapsedSec - 1.8) / 0.8)
      : elapsedSec < 4.4
      ? Math.max(0, 1 - (elapsedSec - 3.6) / 0.7)
      : 0;

  const detailStripOpacity =
    elapsedSec >= 7.1 && elapsedSec < 9.9
      ? Math.min(1, (elapsedSec - 7.1) / 0.5, (9.9 - elapsedSec) / 0.45)
      : 0;

  const headlineOpacity =
    elapsedSec >= 9.9 ? Math.min(1, (elapsedSec - 9.9) / 0.65) : 0;

  const progressPct = Math.min(100, (elapsedSec / TOTAL_DURATION) * 100);

  return (
    <div className="fixed inset-0 z-50 bg-[#060807] overflow-hidden select-none">
      {hasMp4 ? (
        <video
          src={BUSINESS.assets.optionalIntroVideo}
          autoPlay
          muted
          playsInline
          onEnded={finishIntro}
          onTimeUpdate={(e) => setElapsedSec(e.currentTarget.currentTime)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />
      )}

      {/* Subtle atmospheric vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_38%,rgba(6,8,7,0.78)_100%)]"
      />

      {/* Phase 2–4s: Original AT Shield Logo reveal */}
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-300"
        style={{ opacity: logoOpacity }}
      >
        <div className="relative p-4 rounded-2xl bg-white shadow-[0_0_90px_rgba(212,169,72,0.45)] border border-[#d4a948]/70">
          <img
            src={BUSINESS.assets.logo}
            alt="Adarsh Traders Official AT Logo"
            referrerPolicy="no-referrer"
            className="w-40 sm:w-52 h-auto object-contain"
          />
        </div>
        <p className="mt-5 font-display text-sm sm:text-base tracking-[0.28em] text-[#ecc86e]">
          {BUSINESS.gujaratiName}
        </p>
      </div>

      {/* Phase 7–10s: Crisp authoritative card details strip (never relies on video text!) */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-16 px-4 flex justify-center transition-opacity duration-300"
        style={{ opacity: detailStripOpacity }}
      >
        <div className="max-w-2xl w-full bg-[#0c0f0d]/92 border border-[#d4a948]/40 rounded-xl px-6 py-4 text-center">
          <p className="font-display text-lg text-[#ecc86e]">{BUSINESS.name}</p>
          <p className="text-xs text-[#f5efe2] mt-1">{BUSINESS.commoditiesLine}</p>
          <p className="text-xs font-mono tabular-nums text-[#d4cbb8] mt-1.5">
            {BUSINESS.contacts[0].name}: {BUSINESS.contacts[0].phone} · {BUSINESS.contacts[1].name}: {BUSINESS.contacts[1].phone}
          </p>
          <p className="text-[11px] text-[#b8b09c] mt-1">{BUSINESS.locationShort}</p>
        </div>
      </div>

      {/* Phase 10–12s: Main Brand Headline Reveal */}
      <div
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-[#060807]/55 transition-opacity duration-300"
        style={{ opacity: headlineOpacity }}
      >
        <img
          src={BUSINESS.assets.logo}
          alt="Adarsh Traders Official Logo"
          referrerPolicy="no-referrer"
          className="w-20 h-20 rounded-xl bg-white p-1.5 object-contain shadow-[0_0_50px_rgba(212,169,72,0.4)] mb-6"
        />
        <h1 className="font-display text-4xl sm:text-6xl font-semibold tracking-[0.12em] gold-text-gradient">
          ADARSH TRADERS
        </h1>
        <p className="mt-4 text-sm sm:text-lg tracking-[0.22em] text-[#f5efe2] font-medium">
          {BUSINESS.slogan}
        </p>
        <p className="mt-3 text-sm sm:text-base text-[#b8b09c] max-w-xl">
          {BUSINESS.tagline}
        </p>
      </div>

      {/* Top Skip control & thin timeline bar */}
      <div className="absolute top-5 right-5 z-20 flex items-center gap-3">
        <button
          type="button"
          onClick={finishIntro}
          className="px-4 py-2 rounded-lg bg-[#141816]/90 border border-[#d4a948]/45 text-xs font-medium text-[#f5efe2] hover:border-[#ecc86e] hover:text-[#ecc86e] transition-colors cursor-pointer"
        >
          Skip Intro
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/10">
        <div
          className="h-full bg-gradient-to-r from-[#9c7233] via-[#d4a948] to-[#f3d68b]"
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
