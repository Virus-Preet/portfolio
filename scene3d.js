import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const canvas = document.getElementById("cosmic-bg");
if (canvas) {
  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------------
     Theme Presets: Day / Evening / Night
     ------------------------------------------------------------------------ */
  const THEMES = {
    night: {
      sky: new THREE.Color(0x030407),
      ambientColor: new THREE.Color(0x1b2436),
      ambientIntensity: 0.58,
      sunColor: new THREE.Color(0xfff5e8),
      sunIntensity: 2.85,
      sunPos: new THREE.Vector3(14, 7, 6),
      bounceColor: new THREE.Color(0x6daeff),
      bounceIntensity: 1.55,
      rimColor: new THREE.Color(0xd9e8ff),
      rimIntensity: 1.35,
      atmoDay: new THREE.Color(0.42, 0.70, 1.0),
      atmoTwilight: new THREE.Color(0.14, 0.30, 0.58),
      starOpacity: 0.92,
      earthTint: new THREE.Color(0xb8c8de),
      cloudOpacity: 0.68,
    },
    evening: {
      sky: new THREE.Color(0x120d1d),
      ambientColor: new THREE.Color(0x3a243d),
      ambientIntensity: 0.72,
      sunColor: new THREE.Color(0xff945c),
      sunIntensity: 3.15,
      sunPos: new THREE.Vector3(-12, 3.5, 8),
      bounceColor: new THREE.Color(0xd47cff),
      bounceIntensity: 1.35,
      rimColor: new THREE.Color(0xffbfa0),
      rimIntensity: 1.45,
      atmoDay: new THREE.Color(0.98, 0.50, 0.34),
      atmoTwilight: new THREE.Color(0.38, 0.20, 0.56),
      starOpacity: 0.52,
      earthTint: new THREE.Color(0xcab4c4),
      cloudOpacity: 0.72,
    },
    day: {
      sky: new THREE.Color(0xd7e4f2),
      ambientColor: new THREE.Color(0x9ab8dc),
      ambientIntensity: 1.35,
      sunColor: new THREE.Color(0xffffff),
      sunIntensity: 3.45,
      sunPos: new THREE.Vector3(12, 13, 12),
      bounceColor: new THREE.Color(0x9ac6ff),
      bounceIntensity: 2.1,
      rimColor: new THREE.Color(0xffffff),
      rimIntensity: 1.1,
      atmoDay: new THREE.Color(0.54, 0.80, 1.0),
      atmoTwilight: new THREE.Color(0.32, 0.58, 0.92),
      starOpacity: 0.0,
      earthTint: new THREE.Color(0xeef4fc),
      cloudOpacity: 0.88,
    },
  };

  let activeThemeName = document.body.dataset.theme || "night";
  if (!THEMES[activeThemeName]) activeThemeName = "night";

  window.addEventListener("theme:change", (e) => {
    if (THEMES[e.detail]) activeThemeName = e.detail;
  });

  /* ------------------------------------------------------------------------
     Renderer, Scene & Camera
     ------------------------------------------------------------------------ */
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  const bgColor = THEMES[activeThemeName].sky.clone();
  scene.background = bgColor;

  const camera = new THREE.PerspectiveCamera(
    42,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    250
  );
  camera.position.set(0, 0.4, 9.2);

  /* ------------------------------------------------------------------------
     Orbital Lighting
     ------------------------------------------------------------------------ */
  const initialTheme = THEMES[activeThemeName];
  const ambient = new THREE.AmbientLight(
    initialTheme.ambientColor.clone(),
    initialTheme.ambientIntensity
  );
  scene.add(ambient);

  const sunLight = new THREE.DirectionalLight(
    initialTheme.sunColor.clone(),
    initialTheme.sunIntensity
  );
  sunLight.position.copy(initialTheme.sunPos);
  scene.add(sunLight);

  const earthBounce = new THREE.DirectionalLight(
    initialTheme.bounceColor.clone(),
    initialTheme.bounceIntensity
  );
  earthBounce.position.set(-4, -12, 4);
  scene.add(earthBounce);

  const rimLight = new THREE.DirectionalLight(
    initialTheme.rimColor.clone(),
    initialTheme.rimIntensity
  );
  rimLight.position.set(-10, 6, -8);
  scene.add(rimLight);

  /* ------------------------------------------------------------------------
     Moving 3D Starfield (soft glowing circular stars)
     ------------------------------------------------------------------------ */
  function createStarSprite() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const gctx = c.getContext("2d");
    const grad = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.28, "rgba(235,242,255,0.85)");
    grad.addColorStop(0.65, "rgba(180,205,255,0.22)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  const STAR_COUNT = 950;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starCol = new Float32Array(STAR_COUNT * 3);

  for (let i = 0; i < STAR_COUNT; i++) {
    const r = 24 + Math.random() * 75;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) - 18;

    const tint = Math.random();
    const brightness = 0.62 + Math.random() * 0.38;
    if (tint < 0.25) {
      // Pale blue-white star
      starCol[i * 3] = 0.8 * brightness;
      starCol[i * 3 + 1] = 0.9 * brightness;
      starCol[i * 3 + 2] = 1.0 * brightness;
    } else if (tint < 0.45) {
      // Warm ivory star
      starCol[i * 3] = 1.0 * brightness;
      starCol[i * 3 + 1] = 0.93 * brightness;
      starCol[i * 3 + 2] = 0.82 * brightness;
    } else {
      starCol[i * 3] = brightness;
      starCol[i * 3 + 1] = brightness;
      starCol[i * 3 + 2] = brightness;
    }
  }

  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));

  const starMat = new THREE.PointsMaterial({
    size: 0.42,
    map: createStarSprite(),
    vertexColors: true,
    transparent: true,
    opacity: initialTheme.starOpacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const starField = new THREE.Points(starGeo, starMat);
  scene.add(starField);

  /* ------------------------------------------------------------------------
     Realistic 3D Moon (NASA lunar map + crater bump relief)
     ------------------------------------------------------------------------ */
  const texLoader = new THREE.TextureLoader();
  const moonMap = texLoader.load("assets/3d/moon_1024.jpg");
  moonMap.colorSpace = THREE.SRGBColorSpace;

  const moonGroup = new THREE.Group();
  const isMobileInit = window.innerWidth < 768;
  moonGroup.position.set(isMobileInit ? -2.2 : -6.2, 3.6, -16);
  scene.add(moonGroup);

  const moonGeo = new THREE.SphereGeometry(1.55, 64, 64);
  const moonMat = new THREE.MeshStandardMaterial({
    map: moonMap,
    bumpMap: moonMap,
    bumpScale: 0.045,
    roughness: 0.92,
    metalness: 0.02,
  });
  const moonMesh = new THREE.Mesh(moonGeo, moonMat);
  moonGroup.add(moonMesh);

  /* ------------------------------------------------------------------------
     Realistic 3D Earth + Cloud Layer + Fresnel Atmospheric Glow
     ------------------------------------------------------------------------ */
  const earthGroup = new THREE.Group();
  earthGroup.position.set(isMobileInit ? 0 : 1.35, -20.5, -10.5);
  earthGroup.rotation.z = 0.24;
  scene.add(earthGroup);

  const earthMap = texLoader.load("assets/3d/earth_atmos_2048.jpg");
  earthMap.colorSpace = THREE.SRGBColorSpace;
  earthMap.anisotropy = 8;

  const earthNormal = texLoader.load("assets/3d/earth_normal_2048.jpg");
  const earthSpec = texLoader.load("assets/3d/earth_specular_2048.jpg");
  const cloudsMap = texLoader.load("assets/3d/earth_clouds_1024.png");
  cloudsMap.colorSpace = THREE.SRGBColorSpace;

  const EARTH_RADIUS = 17.6;

  const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 96);
  const earthMat = new THREE.MeshPhongMaterial({
    map: earthMap,
    color: initialTheme.earthTint.clone(),
    normalMap: earthNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    specularMap: earthSpec,
    specular: new THREE.Color(0x3b5878),
    shininess: 18,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthMesh.rotation.y = -1.65;
  earthGroup.add(earthMesh);

  const cloudGeo = new THREE.SphereGeometry(EARTH_RADIUS + 0.14, 96, 96);
  const cloudMat = new THREE.MeshLambertMaterial({
    map: cloudsMap,
    color: new THREE.Color(0xc8d8ee),
    transparent: true,
    opacity: initialTheme.cloudOpacity,
    depthWrite: false,
  });
  const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
  cloudMesh.rotation.y = -1.45;
  earthGroup.add(cloudMesh);

  const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS + 1.15, 96, 96);
  const atmoMat = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: initialTheme.sunPos.clone().normalize() },
      uDayCol: { value: initialTheme.atmoDay.clone() },
      uTwilightCol: { value: initialTheme.atmoTwilight.clone() },
    },
    vertexShader: `
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uSunDir;
      uniform vec3 uDayCol;
      uniform vec3 uTwilightCol;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        float ndv = dot(vNormalWorld, vViewDir);
        float inner = smoothstep(0.02, 0.58, 0.58 - ndv);
        float outerFade = smoothstep(-0.18, 0.22, -ndv);
        float glow = pow(inner, 3.6) * (1.0 - outerFade * 0.85);
        float sunSide = smoothstep(-0.35, 0.75, dot(vNormalWorld, uSunDir));
        vec3 col = mix(uTwilightCol, uDayCol, sunSide);
        gl_FragColor = vec4(col, glow * (0.35 + 0.52 * sunSide));
      }
    `,
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  earthGroup.add(atmoMesh);

  /* ------------------------------------------------------------------------
     Realistic 3D NASA Astronaut (.glb)
     ------------------------------------------------------------------------ */
  const astroPivot = new THREE.Group();
  astroPivot.position.set(isMobileInit ? 1.25 : 4.55, 1.45, 0.2);
  scene.add(astroPivot);

  let astroModel = null;
  const loader = new GLTFLoader();
  loader.load(
    "assets/3d/Astronaut.glb",
    (gltf) => {
      astroModel = gltf.scene;
      const box = new THREE.Box3().setFromObject(astroModel);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const scale = 2.05 / Math.max(0.001, size.y);
      astroModel.scale.setScalar(scale);
      astroModel.position.set(
        -center.x * scale,
        -center.y * scale,
        -center.z * scale
      );
      astroPivot.add(astroModel);
    },
    undefined,
    (err) => {
      console.warn("Astronaut GLB load warning:", err);
    }
  );

  /* ------------------------------------------------------------------------
     Mouse Parallax + Smooth Scroll + Day/Evening/Night Interpolation
     ------------------------------------------------------------------------ */
  const pointer = { nx: 0, ny: 0 };
  const smoothMouse = { x: 0, y: 0 };
  let smoothScroll = 0;

  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointer.ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    },
    { passive: true }
  );

  window.addEventListener("pointerleave", () => {
    pointer.nx = 0;
    pointer.ny = 0;
  });

  function onResize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", onResize);

  const clock = new THREE.Clock();
  let rafId = 0;
  const tmpSunDir = new THREE.Vector3();

  function animate() {
    const t = clock.getElapsedTime();
    const isMobile = window.innerWidth < 768;

    const maxScroll = Math.max(
      1,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));

    if (prefersReducedMotion) {
      smoothMouse.x = 0;
      smoothMouse.y = 0;
      smoothScroll = targetScroll;
    } else {
      smoothMouse.x += (pointer.nx - smoothMouse.x) * 0.055;
      smoothMouse.y += (pointer.ny - smoothMouse.y) * 0.055;
      smoothScroll += (targetScroll - smoothScroll) * 0.065;
    }

    // Smoothly transition atmosphere & lighting for Day / Evening / Night
    const target = THEMES[activeThemeName] || THEMES.night;
    const lerpRate = prefersReducedMotion ? 1 : 0.06;

    bgColor.lerp(target.sky, lerpRate);
    ambient.color.lerp(target.ambientColor, lerpRate);
    ambient.intensity += (target.ambientIntensity - ambient.intensity) * lerpRate;

    sunLight.color.lerp(target.sunColor, lerpRate);
    sunLight.intensity += (target.sunIntensity - sunLight.intensity) * lerpRate;
    tmpSunDir.set(
      target.sunPos.x - smoothScroll * 8,
      target.sunPos.y + smoothScroll * 3,
      target.sunPos.z
    );
    sunLight.position.lerp(tmpSunDir, lerpRate);

    earthBounce.color.lerp(target.bounceColor, lerpRate);
    earthBounce.intensity += (target.bounceIntensity - earthBounce.intensity) * lerpRate;

    rimLight.color.lerp(target.rimColor, lerpRate);
    rimLight.intensity += (target.rimIntensity - rimLight.intensity) * lerpRate;

    earthMat.color.lerp(target.earthTint, lerpRate);
    cloudMat.opacity += (target.cloudOpacity - cloudMat.opacity) * lerpRate;
    starMat.opacity += (target.starOpacity - starMat.opacity) * lerpRate;

    atmoMat.uniforms.uDayCol.value.lerp(target.atmoDay, lerpRate);
    atmoMat.uniforms.uTwilightCol.value.lerp(target.atmoTwilight, lerpRate);
    atmoMat.uniforms.uSunDir.value.copy(sunLight.position).normalize();

    // 1. Camera orbital flight
    camera.position.x = smoothMouse.x * 0.42 - smoothScroll * 1.1;
    camera.position.y = 0.4 - smoothMouse.y * 0.28 - smoothScroll * 1.35;
    camera.position.z = 9.2 - smoothScroll * 1.8;
    camera.lookAt(
      smoothMouse.x * 0.15 - smoothScroll * 0.45,
      -0.1 - smoothScroll * 1.05,
      -2.0
    );

    // 2. Moving Stars (continuous drift + scroll & mouse parallax)
    starField.rotation.y = (prefersReducedMotion ? 0 : t * 0.012) + smoothScroll * 0.35 + smoothMouse.x * 0.04;
    starField.rotation.x = (prefersReducedMotion ? 0 : t * 0.004) + smoothScroll * 0.12 - smoothMouse.y * 0.03;

    // 3. Moving Moon (orbits across background + rotates slowly)
    moonMesh.rotation.y = (prefersReducedMotion ? 0.5 : 0.5 + t * 0.045) + smoothScroll * 0.6;
    moonGroup.position.x =
      (isMobile ? -2.0 : -5.8) +
      smoothScroll * (isMobile ? 3.5 : 8.8) -
      smoothMouse.x * 0.55 +
      (prefersReducedMotion ? 0 : Math.sin(t * 0.18) * 0.35);
    moonGroup.position.y =
      (isMobile ? 3.8 : 3.4) -
      smoothScroll * 1.8 +
      smoothMouse.y * 0.35 +
      (prefersReducedMotion ? 0 : Math.cos(t * 0.22) * 0.25);

    // 4. Moving Earth & Cloud layer
    earthMesh.rotation.y = -1.65 + (prefersReducedMotion ? 0 : t * 0.018) + smoothScroll * 1.15;
    cloudMesh.rotation.y = -1.45 + (prefersReducedMotion ? 0 : t * 0.024) + smoothScroll * 1.28;
    earthGroup.position.x = (isMobile ? 0 : 1.35) - smoothScroll * 2.4 - smoothMouse.x * 0.35;
    earthGroup.position.y = -20.5 + smoothScroll * 3.8 + smoothMouse.y * 0.22;

    // 5. Moving Astronaut
    const baseAstroX = isMobile ? 1.25 : 4.55;
    const baseAstroY = isMobile ? 1.15 : 1.45;
    const floatX = prefersReducedMotion ? 0 : Math.sin(t * 0.55) * 0.14;
    const floatY = prefersReducedMotion ? 0 : Math.cos(t * 0.72) * 0.16;

    astroPivot.position.x =
      baseAstroX - smoothScroll * (isMobile ? 2.1 : 5.4) + floatX + smoothMouse.x * 0.32;
    astroPivot.position.y =
      baseAstroY - smoothScroll * 1.65 + floatY - smoothMouse.y * 0.25;
    astroPivot.position.z = 0.2 + Math.sin(smoothScroll * Math.PI) * 1.8;

    astroPivot.rotation.y =
      -0.55 +
      smoothScroll * 1.65 +
      smoothMouse.x * 0.35 +
      (prefersReducedMotion ? 0 : Math.sin(t * 0.32) * 0.14);
    astroPivot.rotation.x =
      0.18 -
      smoothScroll * 0.45 +
      smoothMouse.y * 0.22 +
      (prefersReducedMotion ? 0 : Math.cos(t * 0.4) * 0.06);
    astroPivot.rotation.z =
      -0.24 +
      smoothScroll * 0.52 +
      (prefersReducedMotion ? 0 : Math.sin(t * 0.28) * 0.08);

    renderer.render(scene, camera);

    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(animate);
    }
  }

  if (prefersReducedMotion) {
    animate();
  } else {
    rafId = requestAnimationFrame(animate);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(rafId);
    } else if (!prefersReducedMotion) {
      clock.getDelta();
      rafId = requestAnimationFrame(animate);
    }
  });
}
