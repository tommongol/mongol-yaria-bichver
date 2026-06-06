// Монгол Яриа → Бичвэр — Web Speech API ашигласан, бүртгэлгүй, клиент талд ажилладаг.
(function () {
  "use strict";

  // ---- DOM ----
  const $ = (id) => document.getElementById(id);
  const transcriptEl = $("transcript");
  const interimEl = $("interim");
  const startBtn = $("startBtn");
  const stopBtn = $("stopBtn");
  const copyBtn = $("copyBtn");
  const saveBtn = $("saveBtn");
  const downloadBtn = $("downloadBtn");
  const clearBtn = $("clearBtn");
  const statusDot = $("statusDot");
  const statusText = $("statusText");
  const langSelect = $("langSelect");
  const wordCount = $("wordCount");
  const charCount = $("charCount");
  const tokenCount = $("tokenCount");
  const usageTokens = $("usageTokens");
  const usageFill = $("usageFill");
  const hint = $("hint");
  const toast = $("toast");
  const historySection = $("historySection");
  const historyList = $("historyList");
  const clearHistoryBtn = $("clearHistoryBtn");

  const HISTORY_KEY = "myb_history";
  const DRAFT_KEY = "myb_draft";
  const USAGE_CAP = 1000000;

  let recognition = null;
  let listening = false;
  let manualStop = false;
  let finalText = ""; // баталгаажсан хэсэг

  // ---- Speech API дэмжлэг шалгах ----
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    setStatus("idle", "Дэмжээгүй");
    hint.classList.add("warn");
    hint.textContent =
      "⚠️ Таны хөтөч дуу таних боломжийг дэмжихгүй байна. Google Chrome (компьютер дээр) ашиглана уу.";
    startBtn.disabled = true;
  }

  // ---- Recognition тохиргоо ----
  function buildRecognition() {
    const rec = new SpeechRecognition();
    rec.lang = langSelect.value;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      listening = true;
      setStatus("listening", "Сонсож байна…");
      startBtn.classList.add("recording");
      startBtn.innerHTML = '<span class="mic-icon">⏺</span> Бичиж байна…';
      stopBtn.disabled = false;
      hint.classList.remove("warn");
      hint.textContent = "Ярьж байна… Зогсоохдоо «Зогсоох» товчийг дарна уу.";
    };

    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0].transcript;
        if (res.isFinal) {
          finalText += smartAppend(finalText, txt);
        } else {
          interim += txt;
        }
      }
      transcriptEl.value = finalText;
      interimEl.textContent = interim;
      updateCounts();
      saveDraft();
    };

    rec.onerror = (e) => {
      if (e.error === "no-speech") {
        hint.textContent = "Дуу сонсогдсонгүй. Микрофоноо шалгаад дахин оролдоно уу.";
        return;
      }
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        hint.classList.add("warn");
        hint.textContent = "🚫 Микрофоны зөвшөөрөл өгөгдөөгүй байна. Хөтчийн тохиргооноос зөвшөөрнө үү.";
        manualStop = true;
      } else if (e.error === "network") {
        hint.classList.add("warn");
        hint.textContent = "🌐 Сүлжээний алдаа. Интернэт холболтоо шалгана уу.";
      }
    };

    rec.onend = () => {
      // continuous горимд хөтөч өөрөө зогсоох тул, хэрэглэгч зориуд зогсоогоогүй бол үргэлжлүүлнэ.
      if (listening && !manualStop) {
        try { rec.start(); return; } catch (_) { /* fallthrough */ }
      }
      listening = false;
      setStatus("ready", "Бэлэн");
      startBtn.classList.remove("recording");
      startBtn.innerHTML = '<span class="mic-icon">🎙️</span> Эхлүүлэх';
      stopBtn.disabled = true;
      interimEl.textContent = "";
    };

    return rec;
  }

  // Шинэ хэсгийг зайтай/том үсэгтэйгээр залгах
  function smartAppend(prev, next) {
    next = next.trim();
    if (!next) return "";
    if (!prev || /[.!?…\n]\s*$/.test(prev)) {
      next = next.charAt(0).toUpperCase() + next.slice(1);
      return (prev && !/\s$/.test(prev) ? " " : "") + next;
    }
    return (/\s$/.test(prev) ? "" : " ") + next;
  }

  // ---- Үйлдлүүд ----
  function start() {
    if (listening) return;
    manualStop = false;
    finalText = transcriptEl.value; // одоо байгаа текст дээр нэмж бичнэ
    recognition = buildRecognition();
    try {
      recognition.start();
    } catch (err) {
      hint.textContent = "Эхлүүлэхэд алдаа гарлаа. Дахин оролдоно уу.";
    }
  }

  function stop() {
    manualStop = true;
    listening = false;
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
    }
  }

  function setStatus(state, text) {
    statusDot.className = "status-dot" + (state === "listening" ? " listening" : state === "ready" ? " ready" : "");
    statusText.textContent = text;
  }

  function updateCounts() {
    const text = transcriptEl.value.trim();
    const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
    const chars = transcriptEl.value.length;
    const tokens = Math.ceil(chars / 4); // ойролцоо токен
    wordCount.textContent = words.toLocaleString("mn-MN");
    charCount.textContent = chars.toLocaleString("mn-MN");
    tokenCount.textContent = tokens.toLocaleString("mn-MN");
    usageTokens.textContent = tokens.toLocaleString("mn-MN");
    usageFill.style.width = Math.min(100, (tokens / USAGE_CAP) * 100) + "%";
  }

  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toast.classList.remove("show"), 2200);
  }

  async function copyText() {
    const text = transcriptEl.value.trim();
    if (!text) return showToast("Хуулах текст алга байна.");
    try {
      await navigator.clipboard.writeText(text);
      showToast("📋 Хууллаа!");
    } catch (_) {
      transcriptEl.select();
      document.execCommand("copy");
      showToast("📋 Хууллаа!");
    }
  }

  function download() {
    const text = transcriptEl.value.trim();
    if (!text) return showToast("Татах текст алга байна.");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    a.href = url;
    a.download = `yaria-bichver-${stamp}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("⬇️ Татаж авлаа!");
  }

  function clearText() {
    if (!transcriptEl.value.trim()) return;
    if (!confirm("Бичвэрийг цэвэрлэх үү?")) return;
    finalText = "";
    transcriptEl.value = "";
    interimEl.textContent = "";
    updateCounts();
    saveDraft();
    showToast("🗑 Цэвэрлэлээ.");
  }

  // ---- localStorage: ноорог ----
  function saveDraft() {
    try { localStorage.setItem(DRAFT_KEY, transcriptEl.value); } catch (_) {}
  }
  function loadDraft() {
    try {
      const d = localStorage.getItem(DRAFT_KEY);
      if (d) { transcriptEl.value = d; finalText = d; }
    } catch (_) {}
  }

  // ---- localStorage: түүх ----
  function getHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) { return []; }
  }
  function setHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list)); } catch (_) {}
  }
  function saveToHistory() {
    const text = transcriptEl.value.trim();
    if (!text) return showToast("Хадгалах текст алга байна.");
    const list = getHistory();
    list.unshift({ id: Date.now(), text, date: new Date().toISOString() });
    setHistory(list.slice(0, 50));
    renderHistory();
    showToast("💾 Хадгаллаа!");
  }
  function renderHistory() {
    const list = getHistory();
    if (!list.length) { historySection.hidden = true; return; }
    historySection.hidden = false;
    historyList.innerHTML = "";
    list.forEach((item) => {
      const li = document.createElement("li");
      li.className = "history-item";
      const d = new Date(item.date);
      const dateStr = d.toLocaleString("mn-MN", { dateStyle: "medium", timeStyle: "short" });
      const preview = item.text.length > 220 ? item.text.slice(0, 220) + "…" : item.text;
      li.innerHTML = `
        <div class="h-meta">
          <span class="h-date">${dateStr}</span>
          <div class="h-actions">
            <button data-act="load">↩ Сэргээх</button>
            <button data-act="copy">📋 Хуулах</button>
            <button data-act="del" class="del">🗑 Устгах</button>
          </div>
        </div>
        <p></p>`;
      li.querySelector("p").textContent = preview;
      li.querySelector('[data-act="load"]').onclick = () => {
        transcriptEl.value = item.text; finalText = item.text; updateCounts(); saveDraft();
        window.scrollTo({ top: 0, behavior: "smooth" }); showToast("↩ Сэргээлээ.");
      };
      li.querySelector('[data-act="copy"]').onclick = async () => {
        try { await navigator.clipboard.writeText(item.text); showToast("📋 Хууллаа!"); } catch (_) {}
      };
      li.querySelector('[data-act="del"]').onclick = () => {
        setHistory(getHistory().filter((x) => x.id !== item.id)); renderHistory();
      };
      historyList.appendChild(li);
    });
  }

  // ---- Event binding ----
  startBtn.addEventListener("click", start);
  stopBtn.addEventListener("click", stop);
  copyBtn.addEventListener("click", copyText);
  saveBtn.addEventListener("click", saveToHistory);
  downloadBtn.addEventListener("click", download);
  clearBtn.addEventListener("click", clearText);
  clearHistoryBtn.addEventListener("click", () => {
    if (confirm("Бүх хадгалсан бичлэгийг устгах уу?")) { setHistory([]); renderHistory(); }
  });
  transcriptEl.addEventListener("input", () => { finalText = transcriptEl.value; updateCounts(); saveDraft(); });
  langSelect.addEventListener("change", () => {
    if (listening) { stop(); setTimeout(start, 300); }
  });

  // Spacebar (Ctrl) товчоор эхлүүлэх/зогсоох
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      listening ? stop() : start();
    }
  });

  window.addEventListener("beforeunload", saveDraft);

  // ---- Init ----
  loadDraft();
  updateCounts();
  renderHistory();
  if (SpeechRecognition) { setStatus("ready", "Бэлэн"); hint.textContent = "Зөвлөмж: Ctrl/⌘ + Зай товчоор хурдан эхлүүлж/зогсооно."; }
})();
