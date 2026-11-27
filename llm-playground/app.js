(() => {
  "use strict";

  const $ = (sel) => document.querySelector(sel);

  const els = {
    modeDemo: $("#mode-demo"),
    modeLive: $("#mode-live"),
    apiKey: $("#api-key"),
    rememberKey: $("#remember-key"),
    keySection: $("#key-section"),
    providerNote: $("#provider-note"),
    model: $("#model-select"),
    activeModel: $("#active-model"),
    temperature: $("#temperature"),
    temperatureValue: $("#temperature-value"),
    maxTokens: $("#max-tokens"),
    maxTokensValue: $("#max-tokens-value"),
    systemPrompt: $("#system-prompt"),
    stopSequences: $("#stop-sequences"),
    topP: $("#top-p"),
    prompt: $("#prompt-input"),
    send: $("#send-button"),
    sendLabel: $("#send-label"),
    conversation: $("#conversation"),
    messages: $("#messages"),
    welcome: $("#welcome"),
    error: $("#error-banner"),
    connection: $("#connection-label"),
    statusDot: $("#status-dot"),
    turnCount: $("#turn-count"),
    charCount: $("#char-count"),
    wordCount: $("#word-count"),
    promptScore: $("#prompt-score"),
    scoreMeter: $("#score-meter-fill"),
    scoreAdvice: $("#score-advice"),
    promptSignals: $("#prompt-signals"),
    estimatedTokens: $("#estimated-tokens"),
    metricsStatus: $("#metrics-status"),
    ttft: $("#ttft-value"),
    totalTime: $("#total-time-value"),
    tokensPerSecond: $("#tokens-per-second"),
    budgetPct: $("#budget-pct"),
    budgetFill: $("#budget-fill"),
    inputTokens: $("#input-tokens"),
    outputTokens: $("#output-tokens"),
    totalTokens: $("#total-tokens"),
    compareToggle: $("#compare-toggle"),
    exportMd: $("#export-md"),
  };

  const modelLabels = new Map(
    Array.from(els.model.options, (opt) => [opt.value, opt.textContent.trim().toUpperCase()])
  );

  const conversation = [];
  const promptHistory = [];
  let historyCursor = -1;
  let mode = "demo"; // "demo" | "live"
  let compareMode = false;
  let sending = false;
  let requestId = 0;
  let requestControllers = [];

  /* ---------- Safe Markdown Renderer ---------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMarkdown(rawText) {
    const escaped = escapeHtml(rawText);
    const codeBlocks = [];
    const withPlaceholders = escaped.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      codeBlocks.push(`<pre><code>${code.trimEnd()}</code></pre>`);
      return `\u0000CODE${idx}\u0000`;
    });

    const lines = withPlaceholders.split("\n");
    const out = [];
    let inList = false;
    let inTable = false;
    let tableRows = [];

    const formatInline = (txt) =>
      txt
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>");

    const flushTable = () => {
      if (!inTable || !tableRows.length) return;
      const parseRow = (r) =>
        r
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = parseRow(tableRows[0]);
      const bodyRows = tableRows.slice(1).filter((r) => !/^\s*\|?[\s:-]+\|/.test(r));
      let html = "<table><thead><tr>" + headers.map((h) => `<th>${formatInline(h)}</th>`).join("") + "</tr></thead>";
      if (bodyRows.length) {
        html +=
          "<tbody>" +
          bodyRows
            .map((r) => "<tr>" + parseRow(r).map((c) => `<td>${formatInline(c)}</td>`).join("") + "</tr>")
            .join("") +
          "</tbody>";
      }
      html += "</table>";
      out.push(html);
      tableRows = [];
      inTable = false;
    };

    for (const line of lines) {
      if (/^\s*\|.*\|\s*$/.test(line)) {
        if (inList) {
          out.push("</ul>");
          inList = false;
        }
        inTable = true;
        tableRows.push(line);
        continue;
      }
      flushTable();

      const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
      if (bullet) {
        if (!inList) {
          out.push("<ul>");
          inList = true;
        }
        out.push(`<li>${formatInline(bullet[1])}</li>`);
        continue;
      }

      if (inList) {
        out.push("</ul>");
        inList = false;
      }

      if (line.trim() === "") {
        continue;
      }
      out.push(`<p>${formatInline(line)}</p>`);
    }

    flushTable();
    if (inList) out.push("</ul>");

    return out.join("").replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeBlocks[Number(idx)] || "");
  }

  /* ---------- Mode & Settings ---------- */
  function setMode(nextMode) {
    mode = nextMode === "live" ? "live" : "demo";
    els.modeDemo.classList.toggle("is-active", mode === "demo");
    els.modeLive.classList.toggle("is-active", mode === "live");
    els.providerNote.textContent = mode === "demo" ? "SANDBOX" : "GROQ API";
    els.keySection.style.opacity = mode === "demo" ? "0.75" : "1";
    updateConnectionStatus();
  }

  function updateConnectionStatus() {
    if (sending) {
      els.connection.textContent = compareMode ? "STREAMING A/B COMPARE" : "GENERATING RESPONSE";
      return;
    }
    if (!els.error.hidden) {
      els.connection.textContent = "REQUEST NEEDS ATTENTION";
      return;
    }
    if (mode === "demo") {
      els.connection.textContent = "DEMO SANDBOX READY";
    } else {
      els.connection.textContent = els.apiKey.value.trim() ? "KEY READY · DIRECT TO GROQ" : "ADD GROQ KEY FOR LIVE API";
    }
  }

  function setRangeProgress(input) {
    const min = Number(input.min);
    const max = Number(input.max);
    const pct = ((Number(input.value) - min) / (max - min)) * 100;
    input.style.setProperty("--range-progress", `${pct}%`);
  }

  function syncModel() {
    els.activeModel.textContent = modelLabels.get(els.model.value) || els.model.value.toUpperCase();
  }

  function syncSettings() {
    els.temperatureValue.textContent = Number(els.temperature.value).toFixed(2);
    els.maxTokensValue.textContent = Number(els.maxTokens.value).toLocaleString();
    setRangeProgress(els.temperature);
    setRangeProgress(els.maxTokens);
  }

  /* ---------- Prompt Signals & Clarity Score ---------- */
  function updatePromptAnalysis() {
    const prompt = els.prompt.value.trim();
    const sys = els.systemPrompt.value.trim();
    const words = prompt.match(/\S+/g) || [];
    els.charCount.textContent = els.prompt.value.length.toLocaleString();
    els.wordCount.textContent = words.length.toLocaleString();

    const est = prompt ? Math.max(1, Math.ceil((prompt.length + sys.length) / 4)) : 0;
    els.estimatedTokens.textContent = prompt ? `~${est.toLocaleString()}` : "—";

    if (!prompt) {
      els.promptScore.textContent = "—";
      els.scoreMeter.style.width = "0%";
      els.scoreAdvice.textContent = "Start typing to analyze structure.";
      els.promptSignals.innerHTML =
        '<div class="signal-row muted"><span class="signal-mark">○</span><span>Waiting for your prompt</span><span class="signal-value">—</span></div>';
      return;
    }

    const signals = [
      {
        label: "Clear action verb",
        pass: /\b(explain|write|summari[sz]e|list|compare|describe|create|translate|classify|analy[sz]e|give|tell|generate|draft|help|make|review|rewrite|build|compute|design)\b/i.test(prompt),
        tip: "Start with an explicit verb (e.g. Compare, Explain, Draft).",
      },
      {
        label: "Helpful context (10+ words)",
        pass: words.length >= 10,
        tip: "Add a sentence of context or target audience.",
      },
      {
        label: "Specific constraints",
        pass: /\b(in|under|exactly|only|no more than|at least|limit|include|exclude|must|concise|short|4|3|5)\b/i.test(prompt),
        tip: "Specify length, scope, or boundaries.",
      },
      {
        label: "Output format",
        pass: /\b(bullet|json|table|paragraph|steps|format|list|csv|markdown|sentence|code|vignette|example)\b/i.test(prompt),
        tip: "Ask for bullets, a markdown table, JSON, or steps.",
      },
      {
        label: "System persona set",
        pass: sys.length >= 8,
        tip: "Pick a System Prompt preset on the left for sharper tone.",
      },
    ];

    const passed = signals.filter((s) => s.pass).length;
    const score = Math.round((passed / signals.length) * 100);
    els.promptScore.textContent = String(score).padStart(2, "0");
    els.scoreMeter.style.width = `${score}%`;

    const firstMiss = signals.find((s) => !s.pass);
    els.scoreAdvice.textContent = firstMiss ? firstMiss.tip : "Well-structured prompt — ready to run!";

    els.promptSignals.innerHTML = signals
      .map(
        (s) => `
      <div class="signal-row ${s.pass ? "" : "miss"}">
        <span class="signal-mark">${s.pass ? "✓" : "○"}</span>
        <span>${s.label}</span>
        <span class="signal-value">${s.pass ? "OK" : "—"}</span>
      </div>`
      )
      .join("");
  }

  /* ---------- UI Helpers ---------- */
  function setBusy(busy) {
    sending = busy;
    els.send.classList.toggle("is-stop", busy);
    els.sendLabel.textContent = busy ? "Stop response" : "Send prompt";
    els.send.querySelector(".send-arrow").textContent = busy ? "■" : "↗";
    els.statusDot.classList.toggle("busy", busy);
    els.metricsStatus.textContent = busy ? "STREAMING" : "IDLE";
    els.metricsStatus.classList.toggle("active", busy);
    updateConnectionStatus();
  }

  function clearError() {
    els.error.hidden = true;
    els.error.textContent = "";
    els.statusDot.classList.remove("error");
    updateConnectionStatus();
  }

  function showError(msg) {
    els.error.textContent = msg;
    els.error.hidden = false;
    els.statusDot.classList.add("error");
    updateConnectionStatus();
  }

  function scrollToLatest() {
    els.conversation.scrollTop = els.conversation.scrollHeight;
  }

  function updateTurns() {
    const turns = conversation.filter((m) => m.role === "user").length;
    els.turnCount.textContent = `${turns} ${turns === 1 ? "TURN" : "TURNS"}`;
  }

  function resetMetrics() {
    els.ttft.textContent = "—";
    els.totalTime.textContent = "—";
    els.tokensPerSecond.textContent = "—";
    els.inputTokens.textContent = "—";
    els.outputTokens.textContent = "—";
    els.totalTokens.textContent = "—";
    els.budgetPct.textContent = "0%";
    els.budgetFill.style.width = "0%";
    els.metricsStatus.textContent = "IDLE";
    els.metricsStatus.classList.remove("active");
  }

  function setResponseMetrics(startedAt, firstTokenAt, finished, usage) {
    const durationMs = Math.max(1, finished - startedAt);
    els.totalTime.textContent = (durationMs / 1000).toFixed(2);
    const outToks = usage?.completion || 0;
    if (outToks) {
      const genMs = Math.max(1, finished - (firstTokenAt ?? startedAt));
      els.tokensPerSecond.textContent = (outToks / (genMs / 1000)).toFixed(1);
      const maxTok = Math.max(64, Number(els.maxTokens.value) || 1024);
      const pct = Math.min(100, Math.round((outToks / maxTok) * 100));
      els.budgetPct.textContent = `${pct}%`;
      els.budgetFill.style.width = `${pct}%`;
    }
    if (usage) {
      els.inputTokens.textContent = usage.prompt.toLocaleString();
      els.outputTokens.textContent = usage.completion.toLocaleString();
      els.totalTokens.textContent = usage.total.toLocaleString();
    }
  }

  /* ---------- Messages & Compare Cards ---------- */
  function addMessage(role, content, streaming = false) {
    els.welcome.hidden = true;
    const article = document.createElement("article");
    article.className = `message ${role}`;

    const meta = document.createElement("div");
    meta.className = "message-meta";
    meta.innerHTML = `
      <span class="message-role">
        <i class="message-role-mark"></i>
        <span>${role === "user" ? "YOU" : mode === "demo" ? "SANDBOX MODEL" : "MODEL"}</span>
      </span>
      <span class="message-time">${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
    `;

    const body = document.createElement("div");
    body.className = "message-content";
    if (role === "user") {
      body.textContent = content;
    } else {
      body.innerHTML = renderMarkdown(content);
      if (streaming) body.insertAdjacentHTML("beforeend", '<span class="message-cursor"></span>');
    }

    article.append(meta, body);
    els.messages.append(article);
    scrollToLatest();
    return { article, body };
  }

  function addCompareContainer(tempA, tempB) {
    els.welcome.hidden = true;
    const wrap = document.createElement("div");
    wrap.className = "compare-grid";

    const makeCard = (label) => {
      const card = document.createElement("article");
      card.className = "compare-card";
      card.innerHTML = `
        <span class="compare-tag">${label}</span>
        <div class="message-content"><span class="message-cursor"></span></div>
      `;
      return { card, body: card.querySelector(".message-content") };
    };

    const a = makeCard(`Variant A · Temp ${tempA.toFixed(2)}`);
    const b = makeCard(`Variant B · Temp ${tempB.toFixed(2)}`);
    wrap.append(a.card, b.card);
    els.messages.append(wrap);
    scrollToLatest();
    return { wrap, a, b };
  }

  function attachActions(containerEl, rawText, canRegenerate = true) {
    const actions = document.createElement("div");
    actions.className = "message-actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "message-action";
    copyBtn.textContent = "COPY";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(rawText);
        copyBtn.textContent = "COPIED ✓";
        setTimeout(() => (copyBtn.textContent = "COPY"), 1400);
      } catch {
        copyBtn.textContent = "FAILED";
      }
    });
    actions.append(copyBtn);

    if (canRegenerate) {
      const regenBtn = document.createElement("button");
      regenBtn.type = "button";
      regenBtn.className = "message-action";
      regenBtn.textContent = "REGENERATE";
      regenBtn.addEventListener("click", () => {
        if (sending) return;
        const lastUser = [...conversation].reverse().find((m) => m.role === "user");
        if (!lastUser) return;
        els.prompt.value = lastUser.content;
        updatePromptAnalysis();
        sendPrompt();
      });
      actions.append(regenBtn);
    }

    containerEl.append(actions);
  }

  function clearConversation() {
    if (sending) {
      requestId += 1;
      requestControllers.forEach((c) => c.abort());
    }
    conversation.length = 0;
    els.messages.replaceChildren();
    els.welcome.hidden = false;
    els.prompt.value = "";
    updatePromptAnalysis();
    updateTurns();
    resetMetrics();
    clearError();
    setBusy(false);
    els.prompt.focus();
  }

  /* ---------- Built-in Demo Sandbox Generator ---------- */
  function buildDemoReply(prompt, temp, sys) {
    const p = prompt.toLowerCase();
    const isCreative = temp >= 0.9;
    const roleTag = sys ? `*(System persona active)*\n\n` : "";

    if (p.includes("bayesian") || p.includes("weather")) {
      return (
        roleTag +
        (isCreative
          ? `Imagine probability as a living compass that tilts with every fresh clue in the sky:\n\n- **Prior belief**: Before looking outside, historical climate says there's a **30%** chance of afternoon rain.\n- **New evidence**: Dark cumulus clouds roll in—clouds that appear **80%** of the time before rain, vs. only **20%** on dry days.\n- **Likelihood ratio**: Seeing those clouds makes rain **4× more plausible** than clear skies.\n- **Posterior update**: Updating via Bayes' rule lifts your rain forecast from **30% → 63%**—not certainty, just calibrated sharpness.`
          : `- **Prior $P(\\text{Rain}) = 0.30$**: Baseline forecast from seasonal averages.\n- **Likelihood $P(\\text{Clouds}\\mid\\text{Rain}) = 0.80$** vs. **$P(\\text{Clouds}\\mid\\text{Dry}) = 0.20$**: Observation weight of dark clouds.\n- **Bayes update**: $P(\\text{Rain}\\mid\\text{Clouds}) = \\frac{0.80 \\times 0.30}{0.80 \\times 0.30 + 0.20 \\times 0.70} \\approx 0.632$.\n- **Takeaway**: Each new signal multiplies prior odds by the likelihood ratio to produce a calibrated **63.2%** posterior.`)
      );
    }

    if (p.includes("cosine") || p.includes("dot product") || p.includes("table")) {
      return (
        roleTag +
        `| Metric | Formula | Sensitive to Vector Length? | Best Used When |\n| --- | --- | --- | --- |\n| **Cosine Similarity** | \`(A · B) / (‖A‖‖B‖)\` | No (angle only, range \`[-1, 1]\`) | Comparing semantic direction across texts |\n| **Dot Product** | \`Σ Aᵢ Bᵢ\` | Yes (scales with magnitude) | Vectors are unit-normalized or magnitude encodes confidence |\n\nWhen embeddings are L2-normalized (\`‖A‖ = ‖B‖ = 1\`), **cosine similarity and dot product are numerically identical**.`
      );
    }

    if (p.includes("observatory") || p.includes("vignette") || p.includes("story")) {
      return (
        roleTag +
        (isCreative
          ? `At 3,400 meters, the brass dome of the **Citron Ridge Observatory** hummed like a tuning fork above a sea of silver cloud. Every star on the glass plate seemed to whisper a different probability—some bright and near-certain, others faint as distant hypotheses waiting for one clean telescope sweep before dawn.`
          : `Above the cloud deck, the observatory dome rotated silently against a clear night sky. Inside, the telescope tracked faint starlight while a small console logged coordinates, turning quiet atmospheric darkness into steady numerical measurements until sunrise.`)
      );
    }

    if (sys.toLowerCase().includes("json")) {
      return `\`\`\`json\n{\n  "model": "${els.model.value}",\n  "temperature": ${temp.toFixed(2)},\n  "summary": "Sandbox structured response generated locally",\n  "tokens_estimated": ${Math.max(12, Math.ceil(prompt.length / 4))}\n}\n\`\`\``;
    }

    return (
      roleTag +
      (isCreative
        ? `Sampling at **temperature ${temp.toFixed(2)}** widens the token distribution—favoring expressive phrasing and unexpected connections:\n\n- **Prompt focus**: "${prompt.slice(0, 90)}${prompt.length > 90 ? "…" : ""}"\n- **Sampling behavior**: Higher entropy lets lower-probability continuations surface cleanly.\n- **Next step**: Toggle **Live Groq API** at the top and paste a \`gsk_\` key to stream from **${els.model.value}** directly.`
        : `Sampling at **temperature ${temp.toFixed(2)}** keeps token probabilities tightly concentrated on high-confidence continuations:\n\n- **Prompt received**: "${prompt.slice(0, 90)}${prompt.length > 90 ? "…" : ""}"\n- **Deterministic focus**: Lower temperature sharpens the softmax curve (\`logit / T\`), reducing variance across runs.\n- **Live inference**: Switch to **Live Groq API** above with a Groq key to stream real responses from **${els.model.value}**.`)
    );
  }

  async function streamDemoResponse(prompt, temp, sys, targetBody, signal, onFirstToken) {
    const fullText = buildDemoReply(prompt, temp, sys);
    const chunks = fullText.match(/\S+\s*/g) || [fullText];
    const started = performance.now();
    let acc = "";

    await new Promise((r) => setTimeout(r, 110 + Math.round(Math.random() * 70)));
    if (signal.aborted) throw new DOMException("Aborted", "AbortError");

    for (let i = 0; i < chunks.length; i++) {
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (i === 0 && onFirstToken) onFirstToken(performance.now() - started);
      acc += chunks[i];
      targetBody.innerHTML = renderMarkdown(acc) + '<span class="message-cursor"></span>';
      scrollToLatest();
      await new Promise((r) => setTimeout(r, 16 + Math.round(Math.random() * 14)));
    }

    targetBody.innerHTML = renderMarkdown(acc);
    const promptTok = Math.max(8, Math.ceil((prompt.length + sys.length) / 4));
    const compTok = Math.max(12, Math.ceil(acc.length / 4));
    return {
      text: acc,
      usage: { prompt: promptTok, completion: compTok, total: promptTok + compTok },
    };
  }

  /* ---------- Live Groq SSE Streaming ---------- */
  function friendlyApiError(status, body) {
    let detail = "";
    try {
      const parsed = JSON.parse(body);
      detail = parsed.error?.message || parsed.message || "";
    } catch {
      detail = body.slice(0, 220);
    }
    if (status === 401) return "Groq rejected that API key. Check your key and try again.";
    if (status === 429) return "Groq rate limit reached. Wait a moment and retry.";
    return detail || `Groq returned HTTP ${status}.`;
  }

  async function streamGroqResponse(messages, temp, apiKey, targetBody, signal, onFirstToken) {
    const stop = els.stopSequences.value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4);

    const payload = {
      model: els.model.value,
      messages,
      temperature: temp,
      max_tokens: Number(els.maxTokens.value),
      top_p: Math.min(1, Math.max(0, Number(els.topP.value) || 1)),
      stream: true,
      stream_options: { include_usage: true },
    };
    if (stop.length) payload.stop = stop;

    const started = performance.now();
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      throw new Error(friendlyApiError(res.status, await res.text()));
    }
    if (!res.body) throw new Error("Streaming is unavailable in this browser.");

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let acc = "";
    let usage = null;
    let firstTokenSeen = false;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) continue;
        const dataText = line.slice(5).trim();
        if (dataText === "[DONE]") break;
        let parsed;
        try {
          parsed = JSON.parse(dataText);
        } catch {
          continue;
        }
        if (parsed.error) throw new Error(parsed.error.message || "Streaming error.");
        if (parsed.usage) {
          usage = {
            prompt: Number(parsed.usage.prompt_tokens) || 0,
            completion: Number(parsed.usage.completion_tokens) || 0,
            total: Number(parsed.usage.total_tokens) || 0,
          };
        }
        const delta = parsed.choices?.[0]?.delta?.content;
        if (typeof delta === "string" && delta) {
          if (!firstTokenSeen) {
            firstTokenSeen = true;
            if (onFirstToken) onFirstToken(performance.now() - started);
          }
          acc += delta;
          targetBody.innerHTML = renderMarkdown(acc) + '<span class="message-cursor"></span>';
          scrollToLatest();
        }
      }
    }

    targetBody.innerHTML = renderMarkdown(acc);
    return { text: acc, usage };
  }

  /* ---------- Send Prompt Orchestration ---------- */
  async function sendPrompt() {
    if (sending) {
      requestControllers.forEach((c) => c.abort());
      return;
    }

    const prompt = els.prompt.value.trim();
    if (!prompt) {
      els.prompt.focus();
      return;
    }

    const apiKey = els.apiKey.value.trim();
    if (mode === "live" && !apiKey) {
      showError("Add your Groq API key for Live API mode, or switch to Demo Sandbox above.");
      els.apiKey.focus();
      return;
    }

    clearError();
    promptHistory.push(prompt);
    historyCursor = promptHistory.length;

    const userMsg = { role: "user", content: prompt };
    conversation.push(userMsg);
    const userView = addMessage("user", prompt);

    els.prompt.value = "";
    updatePromptAnalysis();
    updateTurns();
    resetMetrics();
    setBusy(true);

    const sys = els.systemPrompt.value.trim();
    const apiMessages = sys ? [{ role: "system", content: sys }, ...conversation] : [...conversation];
    const thisReqId = ++requestId;
    const startedAt = performance.now();
    let firstTokenAt = null;
    requestControllers = [];

    try {
      if (compareMode) {
        const tempA = Math.max(0, Math.min(2, Number(els.temperature.value) - 0.55));
        const tempB = Math.max(0, Math.min(2, Number(els.temperature.value) + 0.45));
        const ctrlA = new AbortController();
        const ctrlB = new AbortController();
        requestControllers.push(ctrlA, ctrlB);

        const cmp = addCompareContainer(tempA, tempB);
        const runVariant = (temp, body, signal) =>
          mode === "demo"
            ? streamDemoResponse(prompt, temp, sys, body, signal, (ttftMs) => {
                if (firstTokenAt === null) {
                  firstTokenAt = performance.now();
                  els.ttft.textContent = Math.round(ttftMs).toLocaleString();
                }
              })
            : streamGroqResponse(apiMessages, temp, apiKey, body, signal, (ttftMs) => {
                if (firstTokenAt === null) {
                  firstTokenAt = performance.now();
                  els.ttft.textContent = Math.round(ttftMs).toLocaleString();
                }
              });

        const [resA, resB] = await Promise.all([
          runVariant(tempA, cmp.a.body, ctrlA.signal),
          runVariant(tempB, cmp.b.body, ctrlB.signal),
        ]);

        conversation.push({ role: "assistant", content: resA.text });
        attachActions(cmp.a.card, resA.text, true);
        attachActions(cmp.b.card, resB.text, false);
        setResponseMetrics(startedAt, firstTokenAt, performance.now(), resA.usage || resB.usage);
        els.metricsStatus.textContent = "COMPLETE";
      } else {
        const ctrl = new AbortController();
        requestControllers.push(ctrl);
        const view = addMessage("assistant", "", true);
        const temp = Number(els.temperature.value);

        const res =
          mode === "demo"
            ? await streamDemoResponse(prompt, temp, sys, view.body, ctrl.signal, (ttftMs) => {
                firstTokenAt = performance.now();
                els.ttft.textContent = Math.round(ttftMs).toLocaleString();
              })
            : await streamGroqResponse(apiMessages, temp, apiKey, view.body, ctrl.signal, (ttftMs) => {
                firstTokenAt = performance.now();
                els.ttft.textContent = Math.round(ttftMs).toLocaleString();
              });

        if (res.text.trim()) {
          conversation.push({ role: "assistant", content: res.text.trim() });
          attachActions(view.article, res.text.trim(), true);
        } else {
          view.article.remove();
        }
        setResponseMetrics(startedAt, firstTokenAt, performance.now(), res.usage);
        els.metricsStatus.textContent = "COMPLETE";
      }
      updateTurns();
    } catch (err) {
      if (thisReqId !== requestId) return;
      if (err.name === "AbortError") {
        els.metricsStatus.textContent = "STOPPED";
      } else {
        userView.article.remove();
        conversation.pop();
        updateTurns();
        els.prompt.value = prompt;
        updatePromptAnalysis();
        showError(err.message || "Request failed.");
      }
    } finally {
      if (thisReqId === requestId) {
        requestControllers = [];
        setBusy(false);
      }
    }
  }

  /* ---------- Refresh Groq Models ---------- */
  async function refreshModels() {
    const apiKey = els.apiKey.value.trim();
    if (!apiKey) {
      showError("Enter a Groq API key first to fetch live models from your account.");
      els.apiKey.focus();
      return;
    }
    clearError();
    const btn = $("#refresh-models");
    btn.disabled = true;
    btn.textContent = "↻ Loading models…";
    try {
      const res = await fetch("https://api.groq.com/openai/v1/models", {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(friendlyApiError(res.status, await res.text()));
      const data = await res.json();
      const models = (data.data || []).filter(
        (m) => m.id && !m.id.includes("whisper") && !m.id.includes("guard")
      );
      if (!models.length) throw new Error("No chat models returned.");
      const prev = els.model.value;
      els.model.replaceChildren(
        ...models.map((m) => {
          const opt = document.createElement("option");
          opt.value = m.id;
          opt.textContent = m.id;
          return opt;
        })
      );
      if (models.some((m) => m.id === prev)) els.model.value = prev;
      modelLabels.clear();
      for (const opt of els.model.options) modelLabels.set(opt.value, opt.textContent.toUpperCase());
      syncModel();
      els.connection.textContent = "MODELS REFRESHED";
    } catch (err) {
      showError(err.message || "Could not load models.");
    } finally {
      btn.disabled = false;
      btn.textContent = "↻ Refresh available models";
    }
  }

  /* ---------- Export Markdown ---------- */
  function exportMarkdown() {
    if (!conversation.length) {
      showError("Run at least one prompt before exporting.");
      return;
    }
    const sys = els.systemPrompt.value.trim();
    const lines = [`# Citron Playground Transcript\n`, `- Model: \`${els.model.value}\``, `- Temperature: \`${els.temperature.value}\`\n`];
    if (sys) lines.push(`> **System:** ${sys}\n`);
    conversation.forEach((m) => {
      lines.push(`## ${m.role === "user" ? "User" : "Assistant"}\n\n${m.content}\n`);
    });
    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "citron-playground-transcript.md";
    a.click();
    URL.revokeObjectURL(url);
  }

  /* ---------- Event Wiring ---------- */
  els.modeDemo.addEventListener("click", () => setMode("demo"));
  els.modeLive.addEventListener("click", () => setMode("live"));

  els.compareToggle.addEventListener("click", () => {
    compareMode = !compareMode;
    els.compareToggle.classList.toggle("is-on", compareMode);
    els.compareToggle.textContent = compareMode ? "A/B Compare: On" : "A/B Compare: Off";
  });

  els.exportMd.addEventListener("click", exportMarkdown);
  els.temperature.addEventListener("input", syncSettings);
  els.maxTokens.addEventListener("input", syncSettings);
  els.model.addEventListener("change", syncModel);
  els.prompt.addEventListener("input", updatePromptAnalysis);
  els.systemPrompt.addEventListener("input", updatePromptAnalysis);
  els.send.addEventListener("click", sendPrompt);
  $("#refresh-models").addEventListener("click", refreshModels);
  $("#reset-chat").addEventListener("click", clearConversation);
  $("#clear-conversation").addEventListener("click", clearConversation);

  $("#toggle-key").addEventListener("click", (e) => {
    const show = els.apiKey.type === "password";
    els.apiKey.type = show ? "text" : "password";
    e.currentTarget.setAttribute("aria-label", show ? "Hide API key" : "Show API key");
  });

  $("#clear-key").addEventListener("click", () => {
    els.apiKey.value = "";
    els.rememberKey.checked = false;
    sessionStorage.removeItem("citron-groq-api-key");
    clearError();
    updateConnectionStatus();
  });

  els.apiKey.addEventListener("input", () => {
    clearError();
    if (els.apiKey.value.trim() && mode === "demo") setMode("live");
    if (els.rememberKey.checked) sessionStorage.setItem("citron-groq-api-key", els.apiKey.value);
    updateConnectionStatus();
  });

  els.rememberKey.addEventListener("change", () => {
    if (els.rememberKey.checked && els.apiKey.value) {
      sessionStorage.setItem("citron-groq-api-key", els.apiKey.value);
    } else {
      sessionStorage.removeItem("citron-groq-api-key");
    }
  });

  document.querySelectorAll(".persona-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.systemPrompt.value = btn.dataset.sys || "";
      updatePromptAnalysis();
    });
  });

  document.querySelectorAll(".suggestion").forEach((btn) => {
    btn.addEventListener("click", () => {
      els.prompt.value = btn.dataset.prompt || "";
      updatePromptAnalysis();
      els.prompt.focus();
    });
  });

  els.prompt.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sending) {
      requestControllers.forEach((c) => c.abort());
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      sendPrompt();
    } else if (e.key === "ArrowUp" && !els.prompt.value && promptHistory.length > 0) {
      historyCursor = Math.max(0, historyCursor - 1);
      els.prompt.value = promptHistory[historyCursor];
      updatePromptAnalysis();
    }
  });

  const savedKey = sessionStorage.getItem("citron-groq-api-key");
  if (savedKey) {
    els.apiKey.value = savedKey;
    els.rememberKey.checked = true;
    setMode("live");
  } else {
    setMode("demo");
  }

  syncSettings();
  syncModel();
  updatePromptAnalysis();
})();
