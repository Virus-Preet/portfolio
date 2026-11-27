/* ==========================================================================
   1. Day / Evening / Night Theme Switcher
   2. Smooth Starlight Cursor Follower
   3. Interactive Particle Portrait Converter (ddark.dev style)
   4. Scroll Reveal, Active Nav, Copy Email & Photo Lightbox
   (3D Earth, Moon, Stars & Astronaut background runs in scene3d.js)
   ========================================================================== */

(function () {
  const prefersReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------------
     1. DAY / EVENING / NIGHT THEME SWITCHER
     ------------------------------------------------------------------------ */
  const VALID_THEMES = new Set(["day", "evening", "night"]);

  function getTheme() {
    return document.body.dataset.theme || "night";
  }

  function applyTheme(mode) {
    const next = VALID_THEMES.has(mode) ? mode : "night";
    document.body.dataset.theme = next;

    document.querySelectorAll(".theme-btn").forEach((btn) => {
      const active = btn.dataset.themeTarget === next;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    try {
      localStorage.setItem("preet-theme-mode", next);
    } catch {}

    window.dispatchEvent(new CustomEvent("theme:change", { detail: next }));
  }

  function initThemeSwitcher() {
    let saved = "night";
    try {
      const s = localStorage.getItem("preet-theme-mode");
      if (s && VALID_THEMES.has(s)) saved = s;
    } catch {}

    applyTheme(saved);

    document.querySelectorAll(".theme-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyTheme(btn.dataset.themeTarget));
    });
  }

  /* ------------------------------------------------------------------------
     2. CUSTOM STARLIGHT CURSOR FOLLOWER
     ------------------------------------------------------------------------ */
  function initCursor() {
    if (prefersReducedMotion) return;
    if (window.matchMedia("(hover: none), (pointer: coarse)").matches) return;

    const dot = document.getElementById("cursor-dot");
    const ring = document.getElementById("cursor-ring");
    if (!dot || !ring) return;

    let mx = -100;
    let my = -100;
    let rx = -100;
    let ry = -100;

    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType === "touch") return;
        mx = e.clientX;
        my = e.clientY;
        document.body.classList.add("cursor-active");
        dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      },
      { passive: true }
    );

    document.addEventListener("mouseleave", () => {
      document.body.classList.remove("cursor-active");
    });

    const interactiveSelector = "a, button, label, input, [role='button']";
    document.addEventListener("pointerover", (e) => {
      if (e.target.closest(interactiveSelector)) {
        document.body.classList.add("cursor-hover");
      }
    });
    document.addEventListener("pointerout", (e) => {
      if (e.target.closest(interactiveSelector)) {
        document.body.classList.remove("cursor-hover");
      }
    });

    function loop() {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------------
     3. INTERACTIVE PARTICLE PORTRAIT (ddark.dev style)
        - Adapts particle contrast automatically for Day vs Evening/Night!
     ------------------------------------------------------------------------ */
  function initParticlePortrait() {
    const box = document.getElementById("particle-portrait-box");
    const canvas = document.getElementById("particle-canvas");
    const uploadInput = document.getElementById("portrait-upload");
    if (!box || !canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particleSize = parseFloat(box.dataset.particleSize || "1.55");
    const density = parseFloat(box.dataset.particleDensity || "3.5");
    const dispersion = parseFloat(box.dataset.dispersion || "5.5");
    const returnSpeed = parseFloat(box.dataset.returnSpeed || "0.085");

    let width = 0;
    let height = 0;
    let count = 0;
    let px, py, hx, hy, vx, vy;
    let batches = [];
    let rafId = 0;
    let running = false;
    let pointer = { x: -1000, y: -1000 };
    let loadedImg = null;

    function drawDefaultSilhouette(offCtx, w, h) {
      const cx = w * 0.5;
      const cy = h * 0.44;
      const scale = Math.min(w, h) * 0.36;
      offCtx.clearRect(0, 0, w, h);
      offCtx.fillStyle = "#edeae2";
      offCtx.beginPath();
      offCtx.arc(cx, cy - scale * 0.22, scale * 0.32, 0, Math.PI * 2);
      offCtx.fill();
    }

    function buildParticles() {
      width = box.clientWidth;
      height = box.clientHeight;
      if (!width || !height) return;

      const isDay = getTheme() === "day";
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + "px";
      canvas.style.height = height + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const off = document.createElement("canvas");
      off.width = canvas.width;
      off.height = canvas.height;
      const offCtx = off.getContext("2d", { willReadFrequently: true });
      if (!offCtx) return;

      if (loadedImg && loadedImg.naturalWidth > 0) {
        const ratio = Math.min(
          (off.width * 0.84) / loadedImg.naturalWidth,
          (off.height * 0.82) / loadedImg.naturalHeight
        );
        const drawW = loadedImg.naturalWidth * ratio;
        const drawH = loadedImg.naturalHeight * ratio;
        offCtx.drawImage(
          loadedImg,
          (off.width - drawW) / 2,
          Math.round((off.height - drawH) * 0.56),
          drawW,
          drawH
        );
      } else {
        drawDefaultSilhouette(offCtx, off.width, off.height);
      }

      const imgData = offCtx.getImageData(0, 0, off.width, off.height);
      const step = Math.max(2, Math.floor(density * dpr));
      const pts = [];

      for (let y = 0; y < imgData.height; y += step) {
        for (let x = 0; x < imgData.width; x += step) {
          const idx = (y * imgData.width + x) * 4;
          const a = imgData.data[idx + 3];
          if (a > 24 && (a > 235 || Math.random() < Math.pow(a / 255, 1.15))) {
            let r = imgData.data[idx];
            let g = imgData.data[idx + 1];
            let b = imgData.data[idx + 2];

            // In Day mode, map portrait particles onto crisp dark graphite ink
            if (isDay) {
              const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
              const ink = Math.round(20 + (1 - lum) * 78);
              r = ink;
              g = ink + 6;
              b = ink + 16;
            }

            const qr = (r >> 3) << 3;
            const qg = (g >> 3) << 3;
            const qb = (b >> 3) << 3;
            pts.push({
              x: x / dpr,
              y: y / dpr,
              color: `rgb(${qr},${qg},${qb})`,
            });
          }
        }
      }

      count = pts.length;
      if (count === 0) return;

      pts.sort((a, b) => (a.color > b.color ? 1 : -1));

      px = new Float32Array(count);
      py = new Float32Array(count);
      hx = new Float32Array(count);
      hy = new Float32Array(count);
      vx = new Float32Array(count);
      vy = new Float32Array(count);
      batches = [];

      let lastColor = "";
      let startIdx = 0;

      for (let i = 0; i < count; i++) {
        const pt = pts[i];
        hx[i] = pt.x;
        hy[i] = pt.y;
        px[i] = prefersReducedMotion ? pt.x : pt.x + (Math.random() - 0.5) * 14;
        py[i] = prefersReducedMotion ? pt.y : pt.y + (Math.random() - 0.5) * 14;
        vx[i] = 0;
        vy[i] = 0;

        if (pt.color !== lastColor) {
          if (lastColor !== "") {
            batches.push({ color: lastColor, start: startIdx, count: i - startIdx });
          }
          lastColor = pt.color;
          startIdx = i;
        }
      }
      if (lastColor !== "") {
        batches.push({ color: lastColor, start: startIdx, count: count - startIdx });
      }

      draw();
      startLoop();
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      const tau = Math.PI * 2;
      for (let b = 0; b < batches.length; b++) {
        const batch = batches[b];
        ctx.fillStyle = batch.color;
        ctx.beginPath();
        const end = batch.start + batch.count;
        for (let i = batch.start; i < end; i++) {
          const x = px[i];
          const y = py[i];
          ctx.moveTo(x + particleSize, y);
          ctx.arc(x, y, particleSize, 0, tau);
        }
        ctx.fill();
      }
    }

    function stepPhysics() {
      const mx = pointer.x;
      const my = pointer.y;
      const hasMouse = mx !== -1000 && my !== -1000;
      let moving = false;
      const radius = 120;
      const radiusSq = radius * radius;

      for (let i = 0; i < count; i++) {
        let x = px[i];
        let y = py[i];
        let ivx = vx[i];
        let ivy = vy[i];

        if (hasMouse) {
          const dx = mx - x;
          const dy = my - y;
          if (dx > -radius && dx < radius && dy > -radius && dy < radius) {
            const distSq = dx * dx + dy * dy;
            if (distSq < radiusSq && distSq > 0.001) {
              const dist = Math.sqrt(distSq);
              const force = (radius - dist) / radius;
              ivx -= (dx / dist) * force * dispersion;
              ivy -= (dy / dist) * force * dispersion;
            }
          }
        }

        const homeX = hx[i];
        const homeY = hy[i];
        ivx += (homeX - x) * returnSpeed;
        ivy += (homeY - y) * returnSpeed;
        ivx *= 0.85;
        ivy *= 0.85;
        x += ivx;
        y += ivy;

        px[i] = x;
        py[i] = y;
        vx[i] = ivx;
        vy[i] = ivy;

        if (
          !moving &&
          (Math.abs(ivx) > 0.04 ||
            Math.abs(ivy) > 0.04 ||
            Math.abs(homeX - x) > 0.1 ||
            Math.abs(homeY - y) > 0.1)
        ) {
          moving = true;
        }
      }
      return moving || hasMouse;
    }

    function tick() {
      if (!running) return;
      const shouldContinue = stepPhysics();
      draw();
      if (shouldContinue) {
        rafId = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    }

    function startLoop() {
      if (prefersReducedMotion || running) return;
      running = true;
      rafId = requestAnimationFrame(tick);
    }

    function setPointer(clientX, clientY) {
      if (prefersReducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = clientX - rect.left;
      pointer.y = clientY - rect.top;
      startLoop();
    }

    canvas.addEventListener("mousemove", (e) => setPointer(e.clientX, e.clientY), {
      passive: true,
    });
    canvas.addEventListener("mouseleave", () => {
      pointer.x = -1000;
      pointer.y = -1000;
      startLoop();
    });
    canvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches[0]) setPointer(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );
    canvas.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches[0]) setPointer(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );
    canvas.addEventListener("touchend", () => {
      pointer.x = -1000;
      pointer.y = -1000;
      startLoop();
    });

    window.addEventListener("theme:change", () => buildParticles());

    const src = (box.dataset.imageSrc || "").trim();
    if (src) {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        loadedImg = img;
        buildParticles();
      };
      img.onerror = () => buildParticles();
      img.src = src;
    } else {
      buildParticles();
    }

    if (uploadInput) {
      uploadInput.addEventListener("change", (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const img = new Image();
          img.onload = () => {
            loadedImg = img;
            buildParticles();
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(file);
      });
    }

    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(() => buildParticles());
      ro.observe(box);
    } else {
      window.addEventListener("resize", buildParticles);
    }
  }

  /* ------------------------------------------------------------------------
     4. SCROLL REVEAL & ACTIVE NAV HIGHLIGHT
     ------------------------------------------------------------------------ */
  function initScrollEnhancements() {
    const revealItems = document.querySelectorAll(".reveal-item");
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealItems.forEach((el) => el.classList.add("is-visible"));
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -30px 0px" }
      );
      revealItems.forEach((el) => observer.observe(el));
    }

    const navLinks = Array.from(document.querySelectorAll('.nav-links a[href^="#"]'));
    const sections = navLinks
      .map((a) => document.querySelector(a.getAttribute("href")))
      .filter(Boolean);

    if ("IntersectionObserver" in window && sections.length) {
      const sectionObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            const id = "#" + entry.target.id;
            navLinks.forEach((link) => {
              link.classList.toggle("is-current", link.getAttribute("href") === id);
            });
          });
        },
        { rootMargin: "-35% 0px -55% 0px" }
      );
      sections.forEach((sec) => sectionObserver.observe(sec));
    }
  }

  /* ------------------------------------------------------------------------
     5. COPY EMAIL BUTTON
     ------------------------------------------------------------------------ */
  function initCopyButtons() {
    document.querySelectorAll(".copy-btn[data-copy]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = btn.dataset.copy || "";
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
          const orig = btn.textContent;
          btn.textContent = "Copied ✓";
          btn.classList.add("is-copied");
          setTimeout(() => {
            btn.textContent = orig;
            btn.classList.remove("is-copied");
          }, 1800);
        } catch {
          window.location.href = "mailto:" + text;
        }
      });
    });
  }

  /* ------------------------------------------------------------------------
     6. PHOTO LIGHTBOX (Snapshots & Nature Strip)
     ------------------------------------------------------------------------ */
  function initLightbox() {
    const lightbox = document.getElementById("lightbox");
    const imgEl = document.getElementById("lightbox-img");
    const capEl = document.getElementById("lightbox-cap");
    const closeBtn = document.getElementById("lightbox-close");
    const prevBtn = document.getElementById("lightbox-prev");
    const nextBtn = document.getElementById("lightbox-next");
    if (!lightbox || !imgEl || !capEl) return;

    const triggers = Array.from(document.querySelectorAll(".gallery-zoomable"));
    if (!triggers.length) return;

    let currentIdx = 0;

    function showAt(index) {
      currentIdx = (index + triggers.length) % triggers.length;
      const trigger = triggers[currentIdx];
      const thumb = trigger.querySelector("img");
      imgEl.src = trigger.dataset.full || (thumb ? thumb.src : "");
      imgEl.alt = thumb ? thumb.alt : "";
      capEl.textContent = trigger.dataset.caption || "";
    }

    function open(index) {
      showAt(index);
      lightbox.hidden = false;
      document.body.style.overflow = "hidden";
      if (closeBtn) closeBtn.focus();
    }

    function close() {
      lightbox.hidden = true;
      document.body.style.overflow = "";
    }

    triggers.forEach((btn, idx) => {
      btn.addEventListener("click", () => open(idx));
    });

    if (closeBtn) closeBtn.addEventListener("click", close);
    if (prevBtn) prevBtn.addEventListener("click", () => showAt(currentIdx - 1));
    if (nextBtn) nextBtn.addEventListener("click", () => showAt(currentIdx + 1));

    lightbox.addEventListener("click", (e) => {
      if (e.target === lightbox) close();
    });

    document.addEventListener("keydown", (e) => {
      if (lightbox.hidden) return;
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") showAt(currentIdx - 1);
      else if (e.key === "ArrowRight") showAt(currentIdx + 1);
    });
  }

  initThemeSwitcher();
  initCursor();
  initParticlePortrait();
  initScrollEnhancements();
  initCopyButtons();
  initLightbox();
})();
