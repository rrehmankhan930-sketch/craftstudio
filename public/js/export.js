// export.js
// Canva-style Share & Export popover with format, resolution/video quality,
// transparency, selection export, and clipboard copy.

const Exporter = {
  _popover: null,
  _canvas: null,
  _filename: "design",

  downloadPNG(canvas, filename) {
    this.download(canvas, { filename, format: "png", multiplier: 2, quality: 1 });
  },

  async download(canvas, opts = {}) {
    const {
      filename = "design",
      format = "png",
      multiplier = 2,
      quality = 0.92,
      transparent = false,
      selectionOnly = false,
    } = opts;

    if (!canvas) return;
    const safeName = (filename || "design").replace(/[^a-zA-Z0-9_-]/g, "_");

    if (format === "svg") {
      const svg = canvas.toSVG();
      const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
      this._triggerDownload(URL.createObjectURL(blob), safeName + ".svg", true);
      return;
    }

    if (format === "webm") {
      await this._downloadVideo(canvas, safeName, multiplier, quality);
      return;
    }

    const activeObj = selectionOnly ? canvas.getActiveObject() : null;
    const prevBg = canvas.backgroundColor;
    if (transparent && (format === "png" || format === "webp")) {
      canvas.backgroundColor = null;
      canvas.renderAll();
    }

    try {
      const target = activeObj || canvas;
      const fmt = format === "jpg" ? "jpeg" : format;
      const dataURL = target.toDataURL({
        format: fmt,
        quality: Math.min(1, Math.max(0.1, quality)),
        multiplier: multiplier,
      });
      this._triggerDownload(dataURL, safeName + "." + (format === "jpeg" ? "jpg" : format), false);
    } finally {
      if (transparent && (format === "png" || format === "webp")) {
        canvas.backgroundColor = prevBg;
        canvas.renderAll();
      }
    }
  },

  async _downloadVideo(canvas, safeName, multiplier, quality) {
    const el = canvas.lowerCanvasEl || document.getElementById("design-canvas");
    if (!el || typeof el.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      alert("Video export (WebM) is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    const fps = multiplier >= 3 ? 60 : 30;
    const bitrate = multiplier >= 3 ? 8_000_000 : multiplier === 2 ? 4_500_000 : 2_000_000;
    const stream = el.captureStream(fps);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: Math.round(bitrate * Math.max(0.4, quality)),
    });
    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    return new Promise((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        this._triggerDownload(URL.createObjectURL(blob), safeName + ".webm", true);
        resolve();
      };
      recorder.start();
      // Gently re-render frames for a clean 2.5s clip
      let count = 0;
      const timer = setInterval(() => {
        canvas.renderAll();
        count += 1;
        if (count >= 15) {
          clearInterval(timer);
          recorder.stop();
        }
      }, 160);
    });
  },

  async copyToClipboard(canvas) {
    try {
      const dataURL = canvas.toDataURL({ format: "png", quality: 1, multiplier: 2 });
      const res = await fetch(dataURL);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return true;
    } catch {
      return false;
    }
  },

  _triggerDownload(href, filename, revoke) {
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (revoke) setTimeout(() => URL.revokeObjectURL(href), 2000);
  },

  _ensurePopover() {
    if (this._popover) return this._popover;
    const pop = document.createElement("div");
    pop.id = "cs-export-popover";
    pop.className = "cs-export-popover hidden";
    pop.innerHTML = `
      <div class="cs-exp-header">
        <span class="cs-exp-title">Share &amp; Export</span>
        <button type="button" class="cs-exp-close" id="cs-exp-close" aria-label="Close">&times;</button>
      </div>

      <div class="cs-exp-tabs">
        <button type="button" class="cs-exp-tab active" data-tab="share">Share</button>
        <button type="button" class="cs-exp-tab" data-tab="download">Download</button>
      </div>

      <div class="cs-exp-pane" data-pane="share">
        <label class="cs-exp-label">Access level</label>
        <select id="cs-exp-access" class="cs-exp-select">
          <option value="private">Only you can access</option>
          <option value="view">Anyone with the link can view</option>
          <option value="edit">Anyone with the link can edit</option>
        </select>

        <button type="button" id="cs-exp-copy-link" class="cs-exp-primary-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          Copy link
        </button>

        <div class="cs-exp-divider"></div>

        <div class="cs-exp-grid">
          <button type="button" class="cs-exp-tile" id="cs-tile-download">
            <span class="cs-exp-circle"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg></span>
            <span>Download</span>
          </button>
          <button type="button" class="cs-exp-tile" id="cs-tile-copy-img">
            <span class="cs-exp-circle"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></span>
            <span>Copy image</span>
          </button>
          <button type="button" class="cs-exp-tile" id="cs-tile-selection">
            <span class="cs-exp-circle"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" stroke-dasharray="4 3"/><path d="M12 8v8M8 12h8"/></svg></span>
            <span>Selection</span>
          </button>
          <button type="button" class="cs-exp-tile" id="cs-tile-video">
            <span class="cs-exp-circle"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/></svg></span>
            <span>Video</span>
          </button>
        </div>
      </div>

      <div class="cs-exp-pane hidden" data-pane="download">
        <label class="cs-exp-label">File type</label>
        <select id="cs-exp-format" class="cs-exp-select">
          <option value="png">PNG (Best quality image)</option>
          <option value="jpg">JPG (Smaller file size)</option>
          <option value="webp">WebP (Modern web format)</option>
          <option value="svg">SVG (Scalable vector)</option>
          <option value="webm">Video — WebM (HD Clip)</option>
        </select>

        <label class="cs-exp-label">Quality / Resolution</label>
        <select id="cs-exp-res" class="cs-exp-select">
          <option value="1">Standard — 1x (720p)</option>
          <option value="2" selected>High — 2x (1080p HD)</option>
          <option value="3">Ultra — 3x (4K Crisp)</option>
        </select>

        <div id="cs-exp-quality-row">
          <div class="cs-exp-range-head">
            <label class="cs-exp-label" style="margin:0;">Compression quality</label>
            <span id="cs-exp-quality-val" class="cs-exp-val">92%</span>
          </div>
          <input type="range" id="cs-exp-quality" class="cs-exp-range" min="10" max="100" value="92" />
        </div>

        <label class="cs-exp-check" id="cs-exp-trans-row">
          <input type="checkbox" id="cs-exp-transparent" />
          <span>Transparent background</span>
        </label>

        <button type="button" id="cs-exp-do-download" class="cs-exp-primary-btn">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          Download
        </button>
      </div>

      <div id="cs-exp-status" class="cs-exp-status"></div>
    `;
    document.body.appendChild(pop);
    this._popover = pop;

    const showStatus = (msg) => {
      const el = pop.querySelector("#cs-exp-status");
      el.textContent = msg;
      clearTimeout(this._statusTimer);
      this._statusTimer = setTimeout(() => { el.textContent = ""; }, 2600);
    };

    const switchTab = (name) => {
      pop.querySelectorAll(".cs-exp-tab").forEach((t) => {
        t.classList.toggle("active", t.dataset.tab === name);
      });
      pop.querySelectorAll(".cs-exp-pane").forEach((p) => {
        p.classList.toggle("hidden", p.dataset.pane !== name);
      });
    };

    pop.querySelector("#cs-exp-close").addEventListener("click", () => this.hidePopover());
    pop.querySelectorAll(".cs-exp-tab").forEach((t) => {
      t.addEventListener("click", () => switchTab(t.dataset.tab));
    });

    const fmtSel = pop.querySelector("#cs-exp-format");
    const transRow = pop.querySelector("#cs-exp-trans-row");
    const qRow = pop.querySelector("#cs-exp-quality-row");
    const qInput = pop.querySelector("#cs-exp-quality");
    const qVal = pop.querySelector("#cs-exp-quality-val");

    const syncControls = () => {
      const f = fmtSel.value;
      transRow.style.display = f === "png" || f === "webp" ? "flex" : "none";
      qRow.style.display = f === "svg" ? "none" : "block";
    };
    fmtSel.addEventListener("change", syncControls);
    qInput.addEventListener("input", () => { qVal.textContent = qInput.value + "%"; });
    syncControls();

    pop.querySelector("#cs-exp-copy-link").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showStatus("Link copied to clipboard!");
      } catch {
        showStatus("Link ready: " + window.location.href);
      }
    });

    pop.querySelector("#cs-tile-download").addEventListener("click", () => switchTab("download"));
    pop.querySelector("#cs-tile-video").addEventListener("click", () => {
      fmtSel.value = "webm";
      syncControls();
      switchTab("download");
    });

    pop.querySelector("#cs-tile-copy-img").addEventListener("click", async () => {
      const ok = await this.copyToClipboard(this._canvas);
      showStatus(ok ? "Image copied to clipboard!" : "Copy failed — use Download instead.");
    });

    pop.querySelector("#cs-tile-selection").addEventListener("click", () => {
      if (!this._canvas.getActiveObject()) {
        showStatus("Select an object first to export it.");
        return;
      }
      this.download(this._canvas, {
        filename: this._filename + "_selection",
        format: "png",
        multiplier: 2,
        transparent: true,
        selectionOnly: true,
      });
      showStatus("Selection exported!");
    });

    pop.querySelector("#cs-exp-do-download").addEventListener("click", async () => {
      const btn = pop.querySelector("#cs-exp-do-download");
      const format = fmtSel.value;
      const multiplier = parseInt(pop.querySelector("#cs-exp-res").value, 10) || 2;
      const quality = (parseInt(qInput.value, 10) || 92) / 100;
      const transparent = pop.querySelector("#cs-exp-transparent").checked;

      btn.disabled = true;
      showStatus(format === "webm" ? "Recording video clip..." : "Preparing download...");
      await this.download(this._canvas, {
        filename: this._filename,
        format,
        multiplier,
        quality,
        transparent,
      });
      btn.disabled = false;
      showStatus("Downloaded successfully!");
    });

    document.addEventListener("click", (e) => {
      if (!this._popover || this._popover.classList.contains("hidden")) return;
      if (this._popover.contains(e.target) || e.target.closest("#btn-export")) return;
      this.hidePopover();
    });

    return pop;
  },

  togglePopover(canvas, filename, anchorEl) {
    this._canvas = canvas;
    this._filename = filename || "design";
    const pop = this._ensurePopover();
    if (!pop.classList.contains("hidden")) {
      this.hidePopover();
      return;
    }
    if (anchorEl) {
      const r = anchorEl.getBoundingClientRect();
      pop.style.top = Math.round(r.bottom + 10) + "px";
      pop.style.right = Math.max(12, Math.round(window.innerWidth - r.right)) + "px";
    }
    pop.classList.remove("hidden");
  },

  hidePopover() {
    if (this._popover) this._popover.classList.add("hidden");
  },
};