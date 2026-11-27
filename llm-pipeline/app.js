/* ==========================================================================
   Vector Lab — Citrus Edition Application Logic
   ========================================================================== */

const state = {
  vocab: [],
  wordToId: {},
  idToWord: {},
  nextId: 1000,
  dim: 64,
  vectors: {},
  activeStage: 0,
  anchors: {
    king: [0.82, 0.52, 0.22],
    queen: [0.82, 0.52, -0.22],
    prince: [0.72, 0.42, 0.2],
    princess: [0.72, 0.42, -0.2],
    man: [0.62, 0.3, 0.22],
    woman: [0.62, 0.3, -0.22],
    boy: [0.5, 0.14, 0.2],
    girl: [0.5, 0.14, -0.2],

    dog: [-0.48, 0.72, 0.14],
    cat: [-0.42, 0.8, 0.2],
    animal: [-0.34, 0.88, 0.16],
    fox: [-0.4, 0.74, 0.08],

    apple: [0.12, -0.72, 0.8],
    orange: [0.14, -0.64, 0.88],
    lemon: [0.16, -0.68, 0.84],
    lime: [0.18, -0.7, 0.82],
    fruit: [0.15, -0.8, 0.86],

    machine: [-0.8, -0.6, -0.6],
    learning: [-0.72, -0.7, -0.52],
    intelligence: [-0.88, -0.78, -0.44],
    artificial: [-0.84, -0.68, -0.68],
    neural: [-0.76, -0.64, -0.56],
    network: [-0.7, -0.58, -0.6],
    transformer: [-0.78, -0.72, -0.5],
    model: [-0.66, -0.54, -0.58],
    language: [-0.6, -0.48, -0.52],
    attention: [-0.82, -0.66, -0.46],
    vector: [-0.68, -0.62, -0.66],
    alpha: [-0.55, -0.45, -0.75],
    sharpe: [-0.52, -0.42, -0.78],
    matrix: [-0.62, -0.52, -0.7],

    the: [0.02, 0.02, 0.01],
    a: [0.01, -0.02, 0.02],
    is: [-0.02, 0.03, -0.01],
    on: [0.03, 0.01, -0.02],
  },
};

const defaultVocab = [
  "the", "cat", "sat", "on", "mat", "dog", "fox", "runs",
  "machine", "learning", "intelligence", "artificial", "language",
  "model", "neural", "network", "transformer", "attention", "vector",
  "king", "queen", "man", "woman", "boy", "girl",
  "apple", "orange", "lemon", "lime", "fruit", "animal", "a", "is",
];

const PRESET_PACKS = {
  ml: ["attention", "softmax", "gradient", "tensor", "logit", "perplexity", "token", "layer"],
  quant: ["alpha", "sharpe", "volatility", "signal", "matrix", "covariance", "momentum", "drift"],
};

function getClusterInfo(word) {
  const w = word.toLowerCase();
  if (["king", "queen", "prince", "princess", "man", "woman", "boy", "girl"].includes(w)) {
    return { name: "Royalty", hex: 0xeab308 };
  }
  if (["dog", "cat", "animal", "fox", "runs"].includes(w)) {
    return { name: "Animals", hex: 0x65a30d };
  }
  if (["apple", "orange", "lemon", "lime", "fruit"].includes(w)) {
    return { name: "Citrus / Fruit", hex: 0xf97316 };
  }
  if (["machine", "learning", "intelligence", "artificial", "neural", "network", "transformer", "model", "language", "attention", "vector", "softmax", "gradient", "tensor", "logit", "perplexity", "token", "layer", "alpha", "sharpe", "matrix"].includes(w)) {
    return { name: "AI / Math", hex: 0x16a34a };
  }
  return { name: "General", hex: 0x71717a };
}

/* ---------- Deterministic Math & Vector Generation ---------- */
function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return hash;
}

function seededRandom(seed) {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function generateVectorForWord(word, dim) {
  const vec = new Float32Array(dim);
  const w = word.toLowerCase();
  const seedBase = hashString(w);
  const anchor = state.anchors[w];

  for (let i = 0; i < dim; i++) {
    if (anchor && i < 3) {
      vec[i] = anchor[i] + (seededRandom(seedBase + i) - 0.5) * 0.08;
    } else if (anchor) {
      // Share subtle cluster signature in dims 3..7 so higher-D analogies remain faithful
      vec[i] = ((seededRandom(seedBase + i) * 2) - 1) * (i < 8 ? 0.35 : 0.65);
    } else {
      vec[i] = (seededRandom(seedBase + i) * 2) - 1;
    }
  }

  let mag = 0;
  for (let i = 0; i < dim; i++) mag += vec[i] * vec[i];
  mag = Math.sqrt(mag);
  if (mag > 0) {
    for (let i = 0; i < dim; i++) vec[i] /= mag;
  }
  return vec;
}

function generateAllVectors() {
  state.vectors = {};
  state.vocab.forEach((word) => {
    state.vectors[word] = generateVectorForWord(word, state.dim);
  });
}

function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function magnitude(a) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * a[i];
  return Math.sqrt(sum);
}

function cosineSimilarity(a, b) {
  const magA = magnitude(a);
  const magB = magnitude(b);
  if (magA === 0 || magB === 0) return 0;
  return dotProduct(a, b) / (magA * magB);
}

function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

function positionalEncoding(pos, dim) {
  const pe = new Float32Array(dim);
  for (let i = 0; i < dim; i++) {
    pe[i] =
      i % 2 === 0
        ? Math.sin(pos / Math.pow(10000, i / dim))
        : Math.cos(pos / Math.pow(10000, (i - 1) / dim));
  }
  return pe;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* ---------- Vocabulary Management ---------- */
function _addSingleWord(word) {
  const w = word.trim().toLowerCase();
  if (!w || state.wordToId[w] !== undefined) return false;
  state.vocab.push(w);
  state.wordToId[w] = state.nextId;
  state.idToWord[state.nextId] = w;
  state.nextId++;
  return true;
}

function resetVocab() {
  state.vocab = [];
  state.wordToId = {};
  state.idToWord = {};
  state.nextId = 1000;
  defaultVocab.forEach((w) => _addSingleWord(w));
  postVocabUpdate();
}

function addVocab() {
  const input = document.getElementById("vocab-input");
  if (_addSingleWord(input.value)) {
    input.value = "";
    postVocabUpdate();
  }
}

function bulkAddVocab() {
  const input = document.getElementById("vocab-bulk");
  const words = input.value.split(/[,\n]+/).map((w) => w.trim()).filter(Boolean);
  let added = false;
  words.forEach((w) => {
    if (_addSingleWord(w)) added = true;
  });
  if (added) {
    input.value = "";
    postVocabUpdate();
  }
}

function addPresetPack(packKey) {
  const words = PRESET_PACKS[packKey] || [];
  let added = false;
  words.forEach((w) => {
    if (_addSingleWord(w)) added = true;
  });
  if (added) postVocabUpdate();
}

function removeVocab(word, ev) {
  if (ev) ev.stopPropagation();
  const id = state.wordToId[word];
  delete state.wordToId[word];
  delete state.idToWord[id];
  state.vocab = state.vocab.filter((w) => w !== word);
  postVocabUpdate();
}

function inspectWordFromVocab(word) {
  const sel = document.getElementById("embed-select");
  if (sel) {
    sel.value = word;
    renderEmbeddingView();
    document.getElementById("embedding").scrollIntoView({ behavior: "smooth" });
  }
}

function postVocabUpdate() {
  generateAllVectors();
  updateVocabUI();
  updateDropdowns();
  update3DScene();
  runTokenization();
  showPipelineStage(state.activeStage);
  updateNavStats();
}

function updateNavStats() {
  const el = document.getElementById("nav-stats");
  if (el) el.textContent = `${state.vocab.length} tokens · ${state.dim}D`;
}

function updateVocabUI() {
  document.getElementById("vocab-size").innerText = state.vocab.length;
  const query = (document.getElementById("vocab-search")?.value || "").trim().toLowerCase();
  const tbody = document.getElementById("vocab-table-body");
  tbody.innerHTML = "";

  const sorted = [...state.vocab]
    .filter((w) => !query || w.includes(query))
    .sort();

  sorted.forEach((w) => {
    const cluster = getClusterInfo(w);
    const tr = document.createElement("tr");
    tr.title = `Click to inspect embedding for "${w}"`;
    tr.onclick = () => inspectWordFromVocab(w);
    tr.innerHTML = `
      <td class="mono">${state.wordToId[w]}</td>
      <td><strong>${escapeHtml(w)}</strong></td>
      <td><span class="cluster-tag">${cluster.name}</span></td>
      <td class="right"><button type="button" class="remove-btn">Remove</button></td>
    `;
    tr.querySelector(".remove-btn").addEventListener("click", (e) => removeVocab(w, e));
    tbody.appendChild(tr);
  });
}

function updateDropdowns() {
  const selects = ["embed-select", "sim-word-a", "sim-word-b", "ana-a", "ana-b", "ana-c"];
  const sorted = [...state.vocab].sort();

  selects.forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    const prev = el.value;
    el.innerHTML = sorted.map((w) => `<option value="${escapeHtml(w)}">${escapeHtml(w)}</option>`).join("");
    if (sorted.includes(prev)) el.value = prev;
  });

  // Set sensible defaults if unset or initial load
  const setIfPresent = (id, val) => {
    const el = document.getElementById(id);
    if (el && sorted.includes(val) && !el.dataset.userTouched) el.value = val;
  };
  setIfPresent("sim-word-a", "king");
  setIfPresent("sim-word-b", "queen");
  setIfPresent("ana-a", "king");
  setIfPresent("ana-b", "man");
  setIfPresent("ana-c", "woman");

  renderEmbeddingView();
  calculateSimilarity();
  calculateAnalogy();
}

/* ---------- 01 · Live Pipeline Explorer ---------- */
function tokenizeWords(text) {
  return (text.toLowerCase().match(/\w+|[^\w\s]/g) || []);
}

function showPipelineStage(idx) {
  state.activeStage = idx;
  document.querySelectorAll(".pipeline-node").forEach((n, i) => {
    n.classList.toggle("active", i === idx);
  });

  const rawText = (document.getElementById("pipe-live-input")?.value || "The quick brown fox").trim() || "The quick brown fox";
  const words = tokenizeWords(rawText);
  const ids = words.map((w) => (state.wordToId[w] !== undefined ? state.wordToId[w] : 9999));
  const vecs = words.map((w) => state.vectors[w] || generateVectorForWord(w, state.dim));
  const firstVecPreview = vecs[0]
    ? `[${Array.from(vecs[0].slice(0, 6)).map((v) => v.toFixed(3)).join(", ")}, …]`
    : "[]";
  const posZero = vecs[0]
    ? (() => {
        const pe = positionalEncoding(0, state.dim);
        return `[${Array.from(vecs[0].slice(0, 6)).map((v, i) => (v + pe[i]).toFixed(3)).join(", ")}, …]`;
      })()
    : "[]";

  const stages = [
    {
      title: "1. Text Input",
      shape: `String · ${rawText.length} chars`,
      desc: "Raw sequence of characters entered by the user. Language models cannot compute directly on characters — they normalize and split this string first.",
      label: "Raw String",
      io: `"${rawText}"`,
    },
    {
      title: "2. Tokenizer",
      shape: `${words.length} tokens`,
      desc: "Splits text into discrete words or subwords defined by the model's vocabulary rules so frequent patterns become compact units.",
      label: "Token Sequence",
      io: `[ ${words.map((w) => `"${w}"`).join(", ")} ]`,
    },
    {
      title: "3. Token IDs",
      shape: `Int64 Tensor · [1, ${words.length}]`,
      desc: "Maps each token string to its unique integer index in the vocabulary lookup table (unknown words receive [UNK] = 9999).",
      label: "Integer IDs",
      io: `[ ${ids.join(", ")} ]`,
    },
    {
      title: "4. Embedding Lookup",
      shape: `Float32 Tensor · [1, ${words.length}, ${state.dim}]`,
      desc: `Each integer ID selects a ${state.dim}-dimensional learned vector from the embedding matrix W_e, placing semantically related words near each other.`,
      label: `Token 0 ("${words[0] || ""}") Embedding`,
      io: firstVecPreview,
    },
    {
      title: "5. Positional Encoding",
      shape: `Float32 Tensor · [1, ${words.length}, ${state.dim}]`,
      desc: "Transformer attention processes all tokens in parallel, so sine/cosine position waves are added to inject word order.",
      label: `Token 0 + PE(pos=0)`,
      io: posZero,
    },
    {
      title: "6. Transformer Vector Space",
      shape: `Ready · [Batch=1, Seq=${words.length}, Dim=${state.dim}]`,
      desc: "The position-aware tensor enters the first Self-Attention block, where each token attends to every earlier token via Q·Kᵀ / √d_k.",
      label: "Input Tensor Summary",
      io: `Shape [1, ${words.length}, ${state.dim}] · ${words.length * state.dim} floating-point activations`,
    },
  ];

  const s = stages[idx] || stages[0];
  document.getElementById("pipe-title").innerText = s.title;
  document.getElementById("pipe-shape").innerText = s.shape;
  document.getElementById("pipe-desc").innerText = s.desc;
  document.getElementById("pipe-io-label").innerText = s.label;
  document.getElementById("pipe-io").innerText = s.io;
}

/* ---------- 03 · Tokenization Playground ---------- */
let lastUnknownWords = [];

function setTokSample(str) {
  document.getElementById("tok-input").value = str;
  runTokenization();
}

function subwordSplitWord(word) {
  if (state.wordToId[word] !== undefined) return [{ text: word, type: "known", id: state.wordToId[word] }];
  // Greedy longest-prefix match against vocab + suffix pieces
  const pieces = [];
  let idx = 0;
  while (idx < word.length) {
    let matched = "";
    for (let end = word.length; end > idx + 1; end--) {
      const sub = word.slice(idx, end);
      if (state.wordToId[sub] !== undefined) {
        matched = sub;
        break;
      }
    }
    if (matched) {
      pieces.push({
        text: idx === 0 ? matched : `##${matched}`,
        type: idx === 0 ? "known" : "subword",
        id: state.wordToId[matched],
      });
      idx += matched.length;
    } else {
      const chunkEnd = Math.min(word.length, idx + 3);
      const chunk = word.slice(idx, chunkEnd);
      pieces.push({
        text: idx === 0 ? chunk : `##${chunk}`,
        type: "unknown",
        id: "[UNK]",
      });
      idx = chunkEnd;
    }
  }
  return pieces;
}

function runTokenization() {
  const text = document.getElementById("tok-input").value.trim();
  const strategy = document.getElementById("tokenize-strategy").value;
  const out = document.getElementById("tok-output");
  out.innerHTML = "";
  lastUnknownWords = [];

  if (!text) {
    document.getElementById("tok-count").innerText = "0";
    document.getElementById("char-count").innerText = "0";
    document.getElementById("tok-ratio").innerText = "0.0×";
    document.getElementById("unk-count").innerText = "0";
    return;
  }

  let items = [];
  if (strategy === "word") {
    const raw = tokenizeWords(text);
    items = raw.map((w) => {
      const known = state.wordToId[w] !== undefined;
      if (!known) lastUnknownWords.push(w);
      return { text: w, type: known ? "known" : "unknown", id: known ? state.wordToId[w] : "[UNK]" };
    });
  } else if (strategy === "subword") {
    const raw = tokenizeWords(text);
    raw.forEach((w) => {
      if (state.wordToId[w] === undefined) lastUnknownWords.push(w);
      items.push(...subwordSplitWord(w));
    });
  } else {
    items = text
      .split("")
      .filter((c) => c.trim() !== "")
      .map((c) => {
        const lc = c.toLowerCase();
        const known = state.wordToId[lc] !== undefined;
        return { text: lc, type: known ? "known" : "unknown", id: known ? state.wordToId[lc] : "[UNK]" };
      });
  }

  let unkCount = 0;
  items.forEach((it) => {
    if (it.type === "unknown") unkCount++;
    const block = document.createElement("div");
    const cls = it.type === "known" ? "token-known" : it.type === "subword" ? "token-subword" : "token-unknown";
    block.className = `token-block ${cls}`;
    block.title = it.type === "known" ? `Click to inspect "${it.text}" vector` : "Token not in base vocabulary";
    block.innerHTML = `
      <div class="token-text">${escapeHtml(it.text)}</div>
      <div class="token-id">${escapeHtml(it.id)}</div>
    `;
    if (it.type === "known") {
      block.onclick = () => inspectWordFromVocab(it.text.replace(/^##/, ""));
    }
    out.appendChild(block);
  });

  const ratio = items.length > 0 ? (text.length / items.length).toFixed(1) : "0.0";
  document.getElementById("tok-count").innerText = items.length;
  document.getElementById("char-count").innerText = text.length;
  document.getElementById("tok-ratio").innerText = `${ratio}×`;
  document.getElementById("unk-count").innerText = unkCount;

  const addBtn = document.getElementById("add-unks-btn");
  if (addBtn) {
    const uniqueUnks = [...new Set(lastUnknownWords)];
    addBtn.disabled = uniqueUnks.length === 0;
    addBtn.style.opacity = uniqueUnks.length === 0 ? "0.5" : "1";
  }
}

function addUnknownsToVocab() {
  let added = false;
  [...new Set(lastUnknownWords)].forEach((w) => {
    if (_addSingleWord(w)) added = true;
  });
  if (added) postVocabUpdate();
}

/* ---------- 04 · Embedding & Signed Bar Chart ---------- */
function onDimChange(val) {
  state.dim = parseInt(val, 10) || 64;
  generateAllVectors();
  renderEmbeddingView();
  update3DScene();
  calculateSimilarity();
  calculateAnalogy();
  showPipelineStage(state.activeStage);
  updateNavStats();
}

function renderEmbeddingView() {
  const select = document.getElementById("embed-select");
  const posVal = document.getElementById("embed-pos")?.value || "none";
  const word = select?.value;
  if (!word || !state.vectors[word]) return;

  const base = state.vectors[word];
  let vec = base;
  let peNote = "";

  if (posVal !== "none") {
    const pos = parseInt(posVal, 10) || 0;
    const pe = positionalEncoding(pos, state.dim);
    vec = new Float32Array(state.dim);
    for (let i = 0; i < state.dim; i++) vec[i] = base[i] + pe[i];
    peNote = ` + PE(pos=${pos})`;
  }

  document.getElementById("embed-word-title").innerText = `Vector for "${word}" (ID: ${state.wordToId[word]})${peNote}`;
  document.getElementById("embed-norm").innerText = `‖v‖ = ${magnitude(vec).toFixed(3)}`;

  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < vec.length; i++) {
    if (vec[i] < minV) minV = vec[i];
    if (vec[i] > maxV) maxV = vec[i];
  }
  document.getElementById("embed-range").innerText = `range [${minV.toFixed(2)}, ${maxV.toFixed(2)}]`;

  const bars = document.getElementById("embed-bars");
  bars.innerHTML = "";
  const scaleMax = Math.max(0.5, Math.abs(minV), Math.abs(maxV));

  for (let i = 0; i < vec.length; i++) {
    const val = vec[i];
    const col = document.createElement("div");
    col.className = "bar-col";

    const bar = document.createElement("div");
    bar.className = `vector-bar ${val >= 0 ? "positive" : "negative"}`;
    const pct = Math.max(3, (Math.abs(val) / scaleMax) * 48);
    bar.style.height = `${pct.toFixed(1)}%`;
    bar.title = `Dim ${i}: ${val.toFixed(4)}`;

    col.appendChild(bar);
    bars.appendChild(col);
  }

  document.getElementById("embed-raw").innerText = `[ ${Array.from(vec).map((v) => v.toFixed(4)).join(", ")} ]`;
}

/* ---------- 05 · Three.js Light-Theme 3D Explorer ---------- */
let scene, camera, renderer, controls, pointsGroup, neighborLinesGroup;
let raycaster, mouse;
const labels = [];
let showLabels = true;
let autoRotate = false;

function initThreeJS() {
  const container = document.getElementById("three-container");
  if (!container || typeof THREE === "undefined") return;

  scene = new THREE.Scene();

  const w = container.clientWidth || 800;
  const h = container.clientHeight || 540;

  camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 100);
  camera.position.set(3.2, 2.1, 3.4);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
  container.appendChild(renderer.domElement);

  controls = new THREE.OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;

  // Soft olive/citrus grid and axes
  const gridHelper = new THREE.GridHelper(4.4, 16, 0xa3b18a, 0xdad4b8);
  gridHelper.position.y = -2;
  scene.add(gridHelper);

  const axesHelper = new THREE.AxesHelper(2.2);
  scene.add(axesHelper);

  const ambient = new THREE.AmbientLight(0xffffff, 0.85);
  scene.add(ambient);
  const dirLight = new THREE.DirectionalLight(0xfffbeb, 0.75);
  dirLight.position.set(4, 6, 4);
  scene.add(dirLight);

  pointsGroup = new THREE.Group();
  neighborLinesGroup = new THREE.Group();
  scene.add(pointsGroup);
  scene.add(neighborLinesGroup);

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2();

  window.addEventListener("resize", () => {
    const nw = container.clientWidth || 800;
    const nh = container.clientHeight || 540;
    camera.aspect = nw / nh;
    camera.updateProjectionMatrix();
    renderer.setSize(nw, nh);
  });

  renderer.domElement.addEventListener("click", onThreeClick);
  animateThree();
}

function update3DScene() {
  if (!scene || !pointsGroup) return;

  while (pointsGroup.children.length > 0) pointsGroup.remove(pointsGroup.children[0]);
  while (neighborLinesGroup.children.length > 0) neighborLinesGroup.remove(neighborLinesGroup.children[0]);

  const labelsContainer = document.getElementById("labels-container");
  labelsContainer.innerHTML = "";
  labels.length = 0;

  const geometry = new THREE.SphereGeometry(0.065, 20, 20);

  state.vocab.forEach((word) => {
    const vec = state.vectors[word];
    if (!vec) return;

    const x = vec[0] * 2.2;
    const y = vec[1] * 2.2;
    const z = (vec[2] || 0) * 2.2;

    const cluster = getClusterInfo(word);
    const mat = new THREE.MeshStandardMaterial({
      color: cluster.hex,
      roughness: 0.35,
      metalness: 0.08,
    });
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.userData = { word, id: state.wordToId[word], cluster: cluster.name };
    pointsGroup.add(mesh);

    const label = document.createElement("div");
    label.className = "label3d";
    label.innerText = word;
    labelsContainer.appendChild(label);

    labels.push({
      element: label,
      pos: new THREE.Vector3(x, y + 0.12, z),
    });
  });
}

function onThreeClick(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(pointsGroup.children);
  if (!hits.length) return;

  const target = hits[0].object;
  const word = target.userData.word;
  document.getElementById("ui-selected-word").innerText = `${word} (ID ${target.userData.id})`;

  pointsGroup.children.forEach((c) => c.scale.set(1, 1, 1));
  target.scale.set(1.75, 1.75, 1.75);

  // Compute Top 3 Nearest Neighbors in full D-dimensional space & draw 3D rays
  while (neighborLinesGroup.children.length > 0) {
    neighborLinesGroup.remove(neighborLinesGroup.children[0]);
  }

  const baseVec = state.vectors[word];
  const scored = state.vocab
    .filter((other) => other !== word)
    .map((other) => ({
      word: other,
      sim: cosineSimilarity(baseVec, state.vectors[other]),
    }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 3);

  const listEl = document.getElementById("ui-neighbors");
  listEl.innerHTML = `<div>Cluster: <strong>${target.userData.cluster}</strong> · Closest in ${state.dim}D:</div>`;

  scored.forEach((item) => {
    const row = document.createElement("div");
    row.className = "neighbor-row";
    row.innerHTML = `<span>${escapeHtml(item.word)}</span><span>cos ${item.sim.toFixed(3)}</span>`;
    listEl.appendChild(row);

    const neighborMesh = pointsGroup.children.find((m) => m.userData.word === item.word);
    if (neighborMesh) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([
        target.position.clone(),
        neighborMesh.position.clone(),
      ]);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x4f8c0d, transparent: true, opacity: 0.75 });
      neighborLinesGroup.add(new THREE.Line(lineGeo, lineMat));
    }
  });
}

function resetCamera() {
  if (!camera || !controls) return;
  camera.position.set(3.2, 2.1, 3.4);
  controls.target.set(0, 0, 0);
}

function toggleLabels() {
  showLabels = !showLabels;
  document.getElementById("labels-container").style.display = showLabels ? "block" : "none";
  document.getElementById("labels-btn").innerText = showLabels ? "Hide Labels" : "Show Labels";
}

function toggleAutoRotate() {
  autoRotate = !autoRotate;
  if (controls) controls.autoRotate = autoRotate;
  document.getElementById("orbit-btn").innerText = autoRotate ? "Auto Orbit: On" : "Auto Orbit: Off";
}

function animateThree() {
  requestAnimationFrame(animateThree);
  if (!controls || !renderer) return;
  controls.update();

  if (showLabels) {
    const container = document.getElementById("three-container");
    const hw = container.clientWidth / 2;
    const hh = container.clientHeight / 2;

    labels.forEach((l) => {
      const v = l.pos.clone().project(camera);
      if (v.z < 1) {
        l.element.style.display = "block";
        l.element.style.left = `${v.x * hw + hw}px`;
        l.element.style.top = `${-v.y * hh + hh}px`;
      } else {
        l.element.style.display = "none";
      }
    });
  }

  renderer.render(scene, camera);
}

/* ---------- 06 · Similarity & Vector Arithmetic Lab ---------- */
function calculateSimilarity() {
  const wa = document.getElementById("sim-word-a")?.value;
  const wb = document.getElementById("sim-word-b")?.value;
  if (!wa || !wb || !state.vectors[wa] || !state.vectors[wb]) return;

  const va = state.vectors[wa];
  const vb = state.vectors[wb];
  const cosSim = cosineSimilarity(va, vb);
  const euc = euclideanDistance(va, vb);
  const dot = dotProduct(va, vb);

  document.getElementById("sim-cosine").innerText = cosSim.toFixed(4);
  document.getElementById("sim-euclid").innerText = euc.toFixed(4);
  document.getElementById("sim-dot").innerText = dot.toFixed(4);

  const pct = Math.max(0, Math.min(100, ((cosSim + 1) / 2) * 100));
  document.getElementById("sim-marker").style.left = `${pct}%`;
}

function setAnalogy(a, b, c) {
  const sa = document.getElementById("ana-a");
  const sb = document.getElementById("ana-b");
  const sc = document.getElementById("ana-c");
  if (sa && state.wordToId[a] !== undefined) sa.value = a;
  if (sb && state.wordToId[b] !== undefined) sb.value = b;
  if (sc && state.wordToId[c] !== undefined) sc.value = c;
  calculateAnalogy();
}

function calculateAnalogy() {
  const a = document.getElementById("ana-a")?.value;
  const b = document.getElementById("ana-b")?.value;
  const c = document.getElementById("ana-c")?.value;
  const out = document.getElementById("analogy-results");
  if (!a || !b || !c || !out || !state.vectors[a] || !state.vectors[b] || !state.vectors[c]) return;

  const target = new Float32Array(state.dim);
  for (let i = 0; i < state.dim; i++) {
    target[i] = state.vectors[a][i] - state.vectors[b][i] + state.vectors[c][i];
  }

  const hits = state.vocab
    .filter((w) => w !== a && w !== b && w !== c)
    .map((w) => ({ word: w, sim: cosineSimilarity(target, state.vectors[w]) }))
    .sort((x, y) => y.sim - x.sim)
    .slice(0, 3);

  out.innerHTML = hits
    .map(
      (h, idx) => `
      <div class="analogy-item ${idx === 0 ? "top-hit" : ""}">
        <span>#${idx + 1} · ${escapeHtml(h.word)}</span>
        <span>cos ${h.sim.toFixed(3)}</span>
      </div>`
    )
    .join("");
}

/* ---------- 07 · End-to-End Tensor Simulator ---------- */
async function runSimulation() {
  const input = document.getElementById("sim-input").value.trim();
  const canvas = document.getElementById("sim-canvas");
  const speed = document.getElementById("sim-speed")?.value || "animated";
  const btn = document.getElementById("sim-run-btn");
  if (!input) return;

  btn.disabled = true;
  canvas.innerHTML = "";

  const delay = (ms) => (speed === "instant" ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));
  const appendLine = (text, cls = "sim-line") => {
    const d = document.createElement("div");
    d.className = cls;
    d.textContent = text;
    canvas.appendChild(d);
  };

  try {
    appendLine("[STAGE 1] Raw Text Input", "sim-stage-title");
    appendLine(`> "${input}"`);
    await delay(450);

    const words = tokenizeWords(input);
    appendLine("[STAGE 2] Tokenization", "sim-stage-title");
    appendLine(`> Tokens (${words.length}): [ ${words.map((w) => `"${w}"`).join(", ")} ]`);
    await delay(550);

    const ids = words.map((w) => (state.wordToId[w] !== undefined ? state.wordToId[w] : 9999));
    appendLine("[STAGE 3] Vocabulary ID Lookup", "sim-stage-title");
    appendLine(`> IDs: [ ${ids.join(", ")} ]`);
    await delay(550);

    const seqVecs = words.map((w) => state.vectors[w] || generateVectorForWord(w, state.dim));
    appendLine(`[STAGE 4] Embedding Matrix Lookup (Dim = ${state.dim})`, "sim-stage-title");
    appendLine(
      `> Token 0 ("${words[0]}"): [ ${Array.from(seqVecs[0].slice(0, 5)).map((v) => v.toFixed(3)).join(", ")}, … ]`,
      "sim-muted"
    );
    await delay(550);

    const finalVecs = words.map((_, pos) => {
      const pe = positionalEncoding(pos, state.dim);
      const out = new Float32Array(state.dim);
      for (let i = 0; i < state.dim; i++) out[i] = seqVecs[pos][i] + pe[i];
      return out;
    });

    appendLine("[STAGE 5] Sinusoidal Positional Encoding Applied", "sim-stage-title");
    appendLine(
      `> Token 0 + PE(0): [ ${Array.from(finalVecs[0].slice(0, 5)).map((v) => v.toFixed(3)).join(", ")}, … ]`,
      "sim-muted"
    );
    await delay(550);

    appendLine(`[STAGE 6] Final Input Tensor [1 × ${words.length} × ${state.dim}]`, "sim-stage-title");

    const shownDims = Math.min(state.dim, 8);
    const grid = document.createElement("div");
    grid.className = "tensor-grid";
    grid.style.gridTemplateColumns = `minmax(90px, auto) repeat(${shownDims}, minmax(54px, 1fr))`;

    grid.innerHTML += `<div class="t-cell t-head">Token</div>`;
    for (let d = 0; d < shownDims; d++) {
      grid.innerHTML += `<div class="t-cell t-head">D${d}</div>`;
    }

    words.forEach((w, r) => {
      grid.innerHTML += `<div class="t-cell t-tok">${escapeHtml(w)}</div>`;
      for (let d = 0; d < shownDims; d++) {
        const val = finalVecs[r][d];
        const intensity = Math.min(0.65, Math.abs(val) * 0.48 + 0.08);
        const bg =
          val >= 0
            ? `rgba(150, 221, 44, ${intensity.toFixed(2)})`
            : `rgba(245, 158, 11, ${intensity.toFixed(2)})`;
        grid.innerHTML += `<div class="t-cell" style="background:${bg}">${val.toFixed(2)}</div>`;
      }
    });

    canvas.appendChild(grid);
  } finally {
    btn.disabled = false;
  }
}

/* ---------- Scroll Progress & Reveal ---------- */
function initScrollUI() {
  const progress = document.getElementById("scrollProgress");
  window.addEventListener(
    "scroll",
    () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / max) * 100));
      if (progress) progress.style.width = `${pct}%`;
    },
    { passive: true }
  );

  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    reveals.forEach((el) => obs.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }
}

/* ---------- Initialization ---------- */
window.addEventListener("DOMContentLoaded", () => {
  ["sim-word-a", "sim-word-b", "ana-a", "ana-b", "ana-c"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener("change", () => { el.dataset.userTouched = "1"; });
  });

  const pipeInput = document.getElementById("pipe-live-input");
  if (pipeInput) {
    pipeInput.addEventListener("input", () => showPipelineStage(state.activeStage));
  }

  initThreeJS();
  resetVocab();
  initScrollUI();
});
