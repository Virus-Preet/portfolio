// ==========================================================================
// Perplexity Explorer
// Real DistilGPT-2 scoring + Hand-tuned simulator + Light Astra Canvas + Normal Scroll
// ==========================================================================

const MODEL_ID = "Xenova/distilgpt2";
const START_TOKEN_ID = 50256; // GPT-2's <|endoftext|> start marker

let tokenizer = null;
let model = null;
let transformersMod = null;

const motionState = {
  scrollY: window.scrollY || 0,
  mouseX: 0.5,
  mouseY: 0.5,
};

const $ = (id) => document.getElementById(id);

// ---------- Formatting & safe token rendering ----------
function fmt(x) {
  if (x === 0) return "0";
  if (x >= 0.001 && x < 1e6) return Number(x.toPrecision(4)).toString();
  return x.toExponential(2);
}

function escapeHtml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToken(t) {
  return escapeHtml(t.replace(/ /g, "␣").replace(/\n/g, "↵"));
}

// ---------- Perplexity breakdown renderer (shared by Real & Simulated) ----------
function explain(rows) {
  const N = rows.length;
  let sumLog = 0; // sum of ln(1/P); using logs avoids overflow for long sentences

  let html = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Token</th>
            <th class="num">Probability P</th>
            <th class="num">1 / P</th>
          </tr>
        </thead>
        <tbody>`;

  rows.forEach((r, i) => {
    sumLog += -Math.log(r.p);
    const inv = 1 / r.p;
    const pctBar = Math.max(3, Math.min(100, r.p * 100));
    const rowClass = r.p < 0.05 ? "row-surprising" : "";
    html += `
          <tr class="${rowClass}">
            <td>${i + 1}</td>
            <td><span class="tok">${showToken(r.token)}</span></td>
            <td class="num">
              <span class="prob-cell">
                <span class="mini-meter" aria-hidden="true"><span style="width:${pctBar.toFixed(1)}%"></span></span>
                <span>${fmt(r.p)}</span>
              </span>
            </td>
            <td class="num">${fmt(inv)}</td>
          </tr>`;
  });

  html += `
        </tbody>
      </table>
    </div>`;

  const product = Math.exp(sumLog);
  const pp = Math.exp(sumLog / N);
  const shown =
    rows
      .slice(0, 10)
      .map((r) => fmt(1 / r.p))
      .join(" × ") + (N > 10 ? " × …" : "");

  html += `
    <div class="steps">
      <div><b>Step 1:</b> Multiply all the 1/P values: ${shown} = <b>${fmt(product)}</b></div>
      <div><b>Step 2:</b> Count the tokens: N = <b>${N}</b></div>
      <div><b>Step 3:</b> Take the N-th root: (${fmt(product)})<sup>1/${N}</sup> = <span class="result">${fmt(pp)}</span></div>
      <div class="steps-footer">
        <span>Perplexity ≈ <b>${fmt(pp)}</b>: on average the model was as unsure as choosing between about ${fmt(pp)} equally likely tokens.</span>
      </div>
    </div>`;

  return html;
}

// ---------- Real Model (Transformers.js lazy-loaded so offline sandbox still works) ----------
async function loadModel() {
  if (model && tokenizer) return;

  const statusEl = $("status");
  const trackEl = $("progressTrack");
  const fillEl = $("progressFill");

  statusEl.classList.remove("is-ready");
  statusEl.textContent = "Downloading the model… (first time only)";

  if (!transformersMod) {
    transformersMod = await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3");
  }
  const { AutoTokenizer, AutoModelForCausalLM } = transformersMod;

  tokenizer = await AutoTokenizer.from_pretrained(MODEL_ID);
  trackEl.classList.add("is-active");

  model = await AutoModelForCausalLM.from_pretrained(MODEL_ID, {
    dtype: "q8",
    progress_callback: (e) => {
      if (e.status === "progress" && e.file && e.file.endsWith(".onnx") && typeof e.progress === "number") {
        const pct = Math.round(e.progress);
        statusEl.textContent = `Downloading the model… ${pct}%`;
        fillEl.style.width = `${pct}%`;
      }
    },
  });

  trackEl.classList.remove("is-active");
}

function logSoftmaxRow(data, offset, V) {
  let max = -Infinity;
  for (let j = 0; j < V; j++) {
    if (data[offset + j] > max) max = data[offset + j];
  }
  let sum = 0;
  for (let j = 0; j < V; j++) {
    sum += Math.exp(data[offset + j] - max);
  }
  const logZ = max + Math.log(sum);
  return (id) => data[offset + id] - logZ;
}

function revealResultCard(cardEl) {
  if (cardEl.style.display === "none") {
    cardEl.style.display = "block";
    cardEl.classList.remove("reveal-dynamic");
    void cardEl.offsetWidth;
    cardEl.classList.add("reveal-dynamic");
  }
}

async function run() {
  const text = $("sentence").value;
  if (!text.trim()) return;

  const runBtn = $("runBtn");
  const statusEl = $("status");
  runBtn.disabled = true;
  runBtn.querySelector(".btn-label").textContent = "Calculating…";

  try {
    await loadModel();
    const { Tensor } = transformersMod;

    statusEl.classList.remove("is-ready");
    statusEl.textContent = "Model ready. Calculating…";

    const ids = [START_TOKEN_ID, ...tokenizer.encode(text)];
    const n = ids.length;
    const input_ids = new Tensor("int64", BigInt64Array.from(ids.map(BigInt)), [1, n]);
    const attention_mask = new Tensor("int64", new BigInt64Array(n).fill(1n), [1, n]);
    const { logits } = await model({ input_ids, attention_mask });
    const V = logits.dims[2];
    const data = logits.data;

    // P(token i | tokens before it) for every real token of the sentence
    const rows = [];
    for (let i = 1; i < n; i++) {
      const logP = logSoftmaxRow(data, (i - 1) * V, V);
      rows.push({ token: tokenizer.decode([ids[i]]), p: Math.exp(logP(ids[i])) });
    }

    $("realOut").innerHTML =
      `<p class="lead-note">The first token is predicted from the model's start marker, so every token gets a real probability.</p>` +
      explain(rows);
    revealResultCard($("realCard"));

    // Top 8 next tokens after the whole sentence
    const lastLogP = logSoftmaxRow(data, (n - 1) * V, V);
    const probs = [];
    for (let j = 0; j < V; j++) probs.push([j, Math.exp(lastLogP(j))]);
    probs.sort((a, b) => b[1] - a[1]);

    const top = probs.slice(0, 8);
    const maxP = top[0][1];

    const nextOut = $("nextOut");
    nextOut.innerHTML = `<div class="next-list">${top
      .map(([id, p], k) => {
        const rawTok = tokenizer.decode([id]);
        return `
          <button type="button" class="bar-row ${k === 0 ? "top" : ""}" data-token="${escapeHtml(rawTok)}" title="Append ${escapeHtml(rawTok)} and recalculate">
            <span class="rank">#${k + 1}</span>
            <span class="tok">${showToken(rawTok)}</span>
            <span class="bar"><span class="fill" style="width:${(p / maxP) * 100}%"></span></span>
            <span class="pct">${(p * 100).toFixed(1)}%</span>
          </button>`;
      })
      .join("")}</div>`;

    nextOut.querySelectorAll(".bar-row").forEach((btn) => {
      btn.addEventListener("click", () => {
        $("sentence").value += btn.dataset.token;
        clearActiveSampleChips();
        run();
      });
    });

    revealResultCard($("nextCard"));
    statusEl.textContent = "Model ready ✓";
    statusEl.classList.add("is-ready");
  } catch (err) {
    $("progressTrack").classList.remove("is-active");
    statusEl.classList.remove("is-ready");
    statusEl.innerHTML = `<span class="error">Could not run the model: ${escapeHtml(err.message)}.</span> Check your internet connection and that you opened the page through a local server (http://localhost…). Section 4 still works without the model.`;
    console.error(err);
  } finally {
    runBtn.disabled = false;
    runBtn.querySelector(".btn-label").textContent = "Calculate perplexity";
  }
}

function clearActiveSampleChips() {
  document.querySelectorAll(".sample").forEach((b) => b.classList.remove("is-active"));
}

$("runBtn").addEventListener("click", run);
$("sentence").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    run();
  }
});
$("sentence").addEventListener("input", clearActiveSampleChips);

document.querySelectorAll(".sample").forEach((btn) => {
  btn.addEventListener("click", () => {
    clearActiveSampleChips();
    btn.classList.add("is-active");
    $("sentence").value = btn.textContent;
    run();
  });
});

// ---------- Section 4: Simulated experiment ----------
function addRow(token = "", p = 0.5) {
  const div = document.createElement("div");
  div.className = "row-input";

  const clampedSlider = Math.max(0.001, Math.min(1, Number.isFinite(p) ? p : 0.5));
  const invText = p > 0 && p <= 1 ? `1/P ${fmt(1 / p)}` : "1/P —";

  div.innerHTML = `
    <input type="text" value="${escapeHtml(token)}" placeholder="token" aria-label="Simulated token" />
    <input type="range" class="row-slider" min="0.001" max="1" step="0.001" value="${clampedSlider}" aria-label="Probability slider" />
    <input type="number" min="0.0001" max="1" step="0.01" value="${p}" aria-label="Probability value" />
    <span class="inv-pill">${invText}</span>
    <button type="button" class="row-remove">Remove</button>
  `;

  const textInput = div.querySelector('input[type="text"]');
  const sliderInput = div.querySelector(".row-slider");
  const numInput = div.querySelector('input[type="number"]');
  const invPill = div.querySelector(".inv-pill");

  const syncInvBadge = (val) => {
    invPill.textContent = val > 0 && val <= 1 ? `1/P ${fmt(1 / val)}` : "1/P —";
  };

  textInput.addEventListener("input", updateSim);

  sliderInput.addEventListener("input", () => {
    const val = parseFloat(sliderInput.value);
    numInput.value = val;
    syncInvBadge(val);
    updateSim();
  });

  numInput.addEventListener("input", () => {
    const val = parseFloat(numInput.value);
    if (Number.isFinite(val)) {
      sliderInput.value = Math.max(0.001, Math.min(1, val));
    }
    syncInvBadge(val);
    updateSim();
  });

  div.querySelector(".row-remove").addEventListener("click", () => {
    div.remove();
    updateSim();
  });

  $("simRows").appendChild(div);
}

function updateSim() {
  const rows = [...document.querySelectorAll("#simRows .row-input")].map((d) => {
    const textVal = d.querySelector('input[type="text"]').value;
    const probVal = parseFloat(d.querySelector('input[type="number"]').value);
    return { token: textVal || "?", p: probVal };
  });

  if (rows.length === 0) {
    $("simOut").innerHTML = "";
    return;
  }
  if (rows.some((r) => !(r.p > 0 && r.p <= 1))) {
    $("simOut").innerHTML = `<p class="error">Each probability must be more than 0 and at most 1.</p>`;
    return;
  }
  $("simOut").innerHTML = explain(rows);
}

function loadPreset(str, activeBtn = null) {
  document.querySelectorAll(".preset").forEach((b) => b.classList.remove("is-active"));
  if (activeBtn) activeBtn.classList.add("is-active");

  $("simRows").innerHTML = "";
  str.split(",").forEach((pair) => {
    const [t, p] = pair.split(":");
    addRow(t, parseFloat(p));
  });
  updateSim();
}

document.querySelectorAll(".preset").forEach((btn) => {
  btn.addEventListener("click", () => loadPreset(btn.dataset.p, btn));
});

$("addRow").addEventListener("click", () => {
  document.querySelectorAll(".preset").forEach((b) => b.classList.remove("is-active"));
  addRow("new", 0.5);
  updateSim();
});

loadPreset("I:0.5,love:0.8,Python:0.2", document.querySelector(".preset"));

// ---------- Normal Native Scrolling + Progress & Active Nav ----------
function updateScrollTelemetry() {
  motionState.scrollY = window.scrollY || 0;
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  const progress = docHeight > 0 ? Math.min(100, Math.max(0, (motionState.scrollY / docHeight) * 100)) : 0;
  const progressEl = $("scrollProgress");
  if (progressEl) progressEl.style.width = `${progress.toFixed(2)}%`;

  const sections = [
    { id: "#section-model", link: '.nav-links a[href="#section-model"]' },
    { id: "#section-results", link: '.nav-links a[href="#section-results"]' },
    { id: "#section-sandbox", link: '.nav-links a[href="#section-sandbox"]' },
  ];

  let activeLink = sections[0].link;
  const triggerY = motionState.scrollY + window.innerHeight * 0.35;
  for (const s of sections) {
    const node = document.querySelector(s.id);
    if (node && node.offsetHeight > 0 && node.offsetTop <= triggerY) {
      activeLink = s.link;
    }
  }
  document.querySelectorAll(".nav-links a").forEach((a) => {
    a.classList.toggle("is-active", a.matches(activeLink));
  });
}

function initNormalScroll() {
  document.querySelectorAll("[data-scroll]").forEach((link) => {
    link.addEventListener("click", (e) => {
      const href = link.getAttribute("href");
      if (href && href.startsWith("#")) {
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }
    });
  });

  window.addEventListener("scroll", updateScrollTelemetry, { passive: true });
  updateScrollTelemetry();
}

// ---------- Light Beige / Lime / Lemon Astra Orbital Particle Canvas ----------
function initAstraCanvas() {
  const canvas = $("astra-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let dpr = 1;

  const motes = Array.from({ length: 110 }, () => ({
    x: Math.random(),
    y: Math.random(),
    r: 0.9 + Math.random() * 1.8,
    alpha: 0.22 + Math.random() * 0.45,
    twinkleSpeed: 0.4 + Math.random() * 1.2,
    phase: Math.random() * Math.PI * 2,
    tint: Math.random() > 0.48 ? "lime" : "lemon",
  }));

  const spiralCount = 210;
  const spiralParticles = Array.from({ length: spiralCount }, (_, i) => {
    const t = i / spiralCount;
    const arm = i % 3;
    const angle = t * Math.PI * 5.2 + (arm * (Math.PI * 2)) / 3;
    const radiusFactor = 0.08 + Math.pow(t, 0.85) * 0.92;
    return {
      baseAngle: angle,
      radiusFactor,
      jitter: (Math.random() - 0.5) * 0.06,
      size: 1.0 + (1 - t) * 1.8 + Math.random() * 0.7,
      alpha: 0.24 + (1 - t * 0.5) * 0.48,
      isLemon: arm === 0 || Math.random() < 0.46,
      speedOffset: 0.8 + Math.random() * 0.4,
    };
  });

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener("resize", resize, { passive: true });
  window.addEventListener(
    "pointermove",
    (e) => {
      motionState.mouseX = e.clientX / Math.max(1, width);
      motionState.mouseY = e.clientY / Math.max(1, height);
    },
    { passive: true }
  );

  resize();

  let smoothMouseX = 0.5;
  let smoothMouseY = 0.5;
  let rotationAcc = 0;
  let lastTime = performance.now();

  function drawFrame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    smoothMouseX += (motionState.mouseX - smoothMouseX) * 0.04;
    smoothMouseY += (motionState.mouseY - smoothMouseY) * 0.04;
    rotationAcc += dt * 0.04;

    ctx.clearRect(0, 0, width, height);

    const parallaxX = (smoothMouseX - 0.5) * 24;
    const parallaxY = (smoothMouseY - 0.5) * 18 - motionState.scrollY * 0.03;

    const sec = now * 0.001;
    for (const m of motes) {
      const twinkle = 0.65 + 0.35 * Math.sin(sec * m.twinkleSpeed + m.phase);
      const sx = ((m.x * width + parallaxX * 0.3) % width + width) % width;
      const sy = ((m.y * height + parallaxY * 0.4) % height + height) % height;

      ctx.beginPath();
      ctx.arc(sx, sy, m.r, 0, Math.PI * 2);
      ctx.fillStyle =
        m.tint === "lime"
          ? `rgba(116, 184, 24, ${(m.alpha * twinkle).toFixed(3)})`
          : `rgba(224, 184, 20, ${(m.alpha * twinkle).toFixed(3)})`;
      ctx.fill();
    }

    const centerX = width * 0.78 + parallaxX * 0.8;
    const centerY = height * 0.25 + parallaxY * 0.5;
    const maxRadius = Math.min(width, height) * 0.5;

    const coreGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, maxRadius * 0.55);
    coreGrad.addColorStop(0, "rgba(244, 214, 61, 0.22)");
    coreGrad.addColorStop(0.45, "rgba(143, 214, 46, 0.10)");
    coreGrad.addColorStop(1, "rgba(247, 243, 232, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(centerX, centerY, maxRadius * 0.55, 0, Math.PI * 2);
    ctx.fill();

    for (const p of spiralParticles) {
      const a = p.baseAngle + rotationAcc * p.speedOffset;
      const r = (p.radiusFactor + p.jitter) * maxRadius;
      const px = centerX + Math.cos(a) * r;
      const py = centerY + Math.sin(a) * r * 0.78;

      if (px < -12 || px > width + 12 || py < -12 || py > height + 12) continue;

      ctx.beginPath();
      ctx.arc(px, py, p.size, 0, Math.PI * 2);
      ctx.fillStyle = p.isLemon
        ? `rgba(218, 178, 16, ${p.alpha.toFixed(3)})`
        : `rgba(104, 174, 20, ${(p.alpha * 0.9).toFixed(3)})`;
      ctx.fill();
    }

    if (!reducedMotion && !document.hidden) {
      requestAnimationFrame(drawFrame);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !reducedMotion) {
      lastTime = performance.now();
      requestAnimationFrame(drawFrame);
    }
  });

  requestAnimationFrame(drawFrame);
}

initAstraCanvas();
initNormalScroll();
