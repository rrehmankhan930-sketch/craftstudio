// app.js
// Boots the whole frontend: home screen (templates + project list),
// and the editor screen (Fabric.js canvas + toolbar + pages + layers
// + live collaboration + save/export).

const App = {
  canvas: null,
  projectId: null,
  projectName: "Untitled Design",
  undoStack: [],
  redoStack: [],
  suppressHistory: false,

  els: {}, // cached DOM refs, filled in init()

  async init() {
    this.els = {
      homeScreen: document.getElementById("home-screen"),
      editorScreen: document.getElementById("editor-screen"),
      templateGrid: document.getElementById("template-grid"),
      sidebarTemplateGrid: document.getElementById("sidebar-template-grid"),
      projectList: document.getElementById("project-list"),
      projectNameInput: document.getElementById("project-name-input"),
      pageTabs: document.getElementById("page-tabs"),
      layersList: document.getElementById("layers-list"),
      presenceIndicator: document.getElementById("presence-indicator"),
    };

    await Templates.load();
    this.dashboardCategory = "all";
    this.dashboardQuery = "";
    this.renderDashboardTemplates();
    Templates.renderGrid(this.els.sidebarTemplateGrid, (tpl) => this.applyTemplateToCurrentPage(tpl));

    this.applyTheme(localStorage.getItem("craftstudio-theme") || "light", true);
    await this.refreshProjectList();
    this.wireHomeScreen();
    this.wireToolbar();
    this.wireSidebarTabs();
    this.wireKeyboardShortcuts();
  },

  // ---------------- Home screen ----------------

  async refreshProjectList() {
    const res = await fetch("/api/projects");
    const projects = await res.json();
    this.els.projectList.innerHTML = "";
    if (projects.length === 0) {
      this.els.projectList.innerHTML = `<p class="hint">No saved projects yet — start one above.</p>`;
      return;
    }
    projects.forEach((p) => {
      const row = document.createElement("div");
      row.className = "project-row";
      row.innerHTML = `
        <div>
          <div class="proj-name">${p.name}</div>
          <div class="meta">${p.pageCount} page(s) &middot; updated ${new Date(p.updatedAt).toLocaleString()}</div>
        </div>
        <button class="open-btn" data-id="${p.id}">Open</button>
      `;
      row.addEventListener("click", () => this.openProject(p.id));
      this.els.projectList.appendChild(row);
    });
  },

  renderDashboardTemplates() {
    Templates.renderDashboardGrid(
      this.els.templateGrid,
      (tpl) => this.createProject(tpl),
      { query: this.dashboardQuery, category: this.dashboardCategory }
    );
  },

  wireHomeScreen() {
    document.getElementById("btn-home").addEventListener("click", () => {
      this.leaveEditor();
    });

    const createBtn = document.getElementById("btn-create-design");
    if (createBtn) createBtn.addEventListener("click", () => this.createProject(null));

    const customSizeBtn = document.getElementById("btn-custom-size");
    if (customSizeBtn) customSizeBtn.addEventListener("click", () => this.createProject({ id: null, name: "Custom Design" }));

    const uploadBtn = document.getElementById("btn-upload-home");
    const uploadInput = document.getElementById("home-upload-input");
    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener("click", () => uploadInput.click());
      uploadInput.addEventListener("change", async () => {
        if (!uploadInput.files[0]) return;
        await this.createProject({ id: null, name: uploadInput.files[0].name.replace(/\.[^.]+$/, "") });
        uploadInput.value = "";
      });
    }

    const searchInput = document.getElementById("dashboard-search");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        this.dashboardQuery = e.target.value;
        this.renderDashboardTemplates();
      });
    }

    document.querySelectorAll("#hero-categories .cat-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#hero-categories .cat-item").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        this.dashboardCategory = btn.dataset.cat || "all";
        this.renderDashboardTemplates();
      });
    });

    const nextBtn = document.getElementById("btn-carousel-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        this.els.templateGrid.scrollBy({ left: 260, behavior: "smooth" });
      });
    }

    const helpBtn = document.getElementById("btn-help");
    if (helpBtn) {
      helpBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPopover(helpBtn, "Help & Shortcuts", [
          { label: "Click any template card to start editing", action: () => this.selectCategory("all") },
          { label: "Double-click text in editor to edit", action: () => this.showToast("Tip: Use + Text in the editor toolbar") },
          { label: "Create a blank design now", action: () => this.createProject(null) },
        ], true);
      });
    }

    // Brand logo refreshes the app
    const brandLogo = document.getElementById("brand-logo");
    if (brandLogo) {
      brandLogo.addEventListener("click", (e) => {
        e.preventDefault();
        window.location.reload();
      });
    }

    // Hamburger menu button -> slide-out drawer
    const menuBtn = document.getElementById("btn-menu");
    if (menuBtn) {
      menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPopover(menuBtn, "CraftStudio Menu", [
          { label: "Home Dashboard", action: () => { this.selectCategory("all"); window.scrollTo({ top: 0, behavior: "smooth" }); } },
          { label: "All Templates (12)", action: () => { this.selectCategory("all"); document.getElementById("template-grid")?.scrollIntoView({ behavior: "smooth", block: "center" }); } },
          { label: "Recent Designs", action: () => document.getElementById("project-list")?.scrollIntoView({ behavior: "smooth", block: "center" }) },
          { label: "Create New Design", action: () => this.createProject(null) },
        ]);
      });
    }

    // Top navigation dropdown buttons
    const navMenus = {
      "Design spotlight": [
        { label: "Instagram Posts & Stories", action: () => this.selectCategory("social") },
        { label: "YouTube Thumbnails", action: () => this.selectCategory("videos") },
        { label: "Posters, Flyers & Print", action: () => this.selectCategory("print") },
        { label: "Web & Blog Banners", action: () => this.selectCategory("websites") },
      ],
      "Business": [
        { label: "Pitch Deck Presentations", action: () => this.selectCategory("presentations") },
        { label: "Business Cards", action: () => this.createProject({ id: "business-card", name: "Business Card" }) },
        { label: "Promo Flyers", action: () => this.createProject({ id: "promo-flyer", name: "Promo Flyer" }) },
      ],
      "Education": [
        { label: "Modern Resume Template", action: () => this.createProject({ id: "resume-modern", name: "Modern Resume" }) },
        { label: "Docs & Notes", action: () => this.selectCategory("docs") },
        { label: "Whiteboards", action: () => this.selectCategory("whiteboards") },
      ],
      "Plans and pricing": [
        { label: "Free Plan — Unlimited local designs", action: () => this.showToast("You are using CraftStudio Free Workspace") },
        { label: "Pro Features — 12+ premium templates unlocked", action: () => this.showToast("All built-in templates are unlocked!") },
      ],
      "Learn": [
        { label: "Quick Start: Open a template", action: () => this.createProject({ id: "social-post", name: "Instagram Post (Square)" }) },
        { label: "Canvas Tips: Layers, Undo & Export PNG", action: () => this.showToast("Open any design to use Layers, Undo/Redo & Export PNG") },
      ],
    };

    document.querySelectorAll(".nav-links .nav-link").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const label = btn.textContent.replace("⌄", "").trim();
        const items = navMenus[label] || [{ label: "Browse templates", action: () => this.selectCategory("all") }];
        this.openPopover(btn, label, items);
      });
    });

    // Top-right icon buttons: Download app, Settings, Notifications
    const downloadBtn = document.querySelector('.nav-right button[title="Download app"]');
    if (downloadBtn) {
      downloadBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPopover(downloadBtn, "Get CraftStudio", [
          { label: "Use Web App (Active now)", action: () => this.showToast("CraftStudio is running locally on port 4000") },
          { label: "Add to Desktop / Bookmarks", action: () => this.showToast("Press Ctrl+D to bookmark CraftStudio") },
        ], true);
      });
    }

    const themeBtn = document.getElementById("btn-theme-toggle");
    if (themeBtn) {
      themeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const current = localStorage.getItem("craftstudio-theme") || "light";
        const themes = [
          { id: "light", label: "Light Studio" },
          { id: "dark", label: "Dark Obsidian" },
          { id: "midnight", label: "Midnight Cyber" },
          { id: "sunset", label: "Sunset Editorial" },
        ];
        this.openPopover(
          themeBtn,
          "Choose Theme",
          themes.map((t) => ({
            label: `${t.id === current ? "● " : "○ "}${t.label}`,
            action: () => this.applyTheme(t.id, false),
          })),
          true
        );
      });
    }

    const settingsBtn = document.querySelector('.nav-right button[title="Settings"]');
    if (settingsBtn) {
      settingsBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPopover(settingsBtn, "Workspace Settings", [
          { label: "Theme: Light Studio", action: () => this.applyTheme("light", false) },
          { label: "Theme: Dark Obsidian", action: () => this.applyTheme("dark", false) },
          { label: "Theme: Midnight Cyber", action: () => this.applyTheme("midnight", false) },
          { label: "Theme: Sunset Editorial", action: () => this.applyTheme("sunset", false) },
          { label: "Refresh Recent Designs", action: () => { this.refreshProjectList(); this.showToast("Projects refreshed"); } },
        ], true);
      });
    }

    const notifBtn = document.querySelector('.nav-right button[title="Notifications"]');
    if (notifBtn) {
      notifBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPopover(notifBtn, "Notifications", [
          { label: "12 new premium templates added!", action: () => this.selectCategory("all") },
          { label: "All dashboard buttons are now active", action: () => this.showToast("Everything is up to date") },
        ], true);
      });
    }

    const avatarBtn = document.querySelector(".user-avatar");
    if (avatarBtn) {
      avatarBtn.style.cursor = "pointer";
      avatarBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openPopover(avatarBtn, "Account (AP)", [
          { label: "My Recent Designs", action: () => document.getElementById("project-list")?.scrollIntoView({ behavior: "smooth", block: "center" }) },
          { label: "Create New Design", action: () => this.createProject(null) },
          { label: "Workspace: CraftStudio Local", action: () => this.showToast("Signed in as AP (Local Workspace)") },
        ], true);
      });
    }

    document.addEventListener("click", () => this.closePopover());
  },

  selectCategory(cat) {
    this.dashboardCategory = cat || "all";
    document.querySelectorAll("#hero-categories .cat-item").forEach((b) => {
      b.classList.toggle("active", (b.dataset.cat || "all") === this.dashboardCategory);
    });
    this.renderDashboardTemplates();
  },

  closePopover() {
    const existing = document.getElementById("cs-popover");
    if (existing) existing.remove();
  },

  openPopover(anchorEl, title, items, alignRight = false) {
    this.closePopover();
    const rect = anchorEl.getBoundingClientRect();
    const pop = document.createElement("div");
    pop.id = "cs-popover";
    pop.className = "cs-popover";
    pop.innerHTML = `<div class="cs-popover-title">${title}</div>`;
    items.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cs-popover-item";
      btn.textContent = item.label;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.closePopover();
        if (item.action) item.action();
      });
      pop.appendChild(btn);
    });
    pop.addEventListener("click", (e) => e.stopPropagation());
    document.body.appendChild(pop);

    const top = Math.min(rect.bottom + 8, window.innerHeight - pop.offsetHeight - 12);
    const left = alignRight
      ? Math.max(12, rect.right - pop.offsetWidth)
      : Math.min(rect.left, window.innerWidth - pop.offsetWidth - 12);
    pop.style.top = `${Math.max(12, top)}px`;
    pop.style.left = `${left}px`;
  },

  showToast(message) {
    let toast = document.getElementById("cs-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "cs-toast";
      toast.className = "cs-toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  },

  applyTheme(themeName, silent = false) {
    const valid = ["light", "dark", "midnight", "sunset"];
    const theme = valid.includes(themeName) ? themeName : "light";
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("craftstudio-theme", theme);
    if (!silent) {
      const names = { light: "Light Studio", dark: "Dark Obsidian", midnight: "Midnight Cyber", sunset: "Sunset Editorial" };
      this.showToast(`Theme switched to ${names[theme]}`);
    }
  },

  async createProject(tpl) {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: tpl ? tpl.name : "Untitled Design",
        templateId: tpl ? tpl.id : null,
      }),
    });
    const project = await res.json();
    this.enterEditor(project);
  },

  async openProject(id) {
    const res = await fetch(`/api/projects/${id}`);
    const project = await res.json();
    this.enterEditor(project);
  },

  // ---------------- Editor lifecycle ----------------

  enterEditor(project) {
    this.projectId = project.id;
    this.projectName = project.name;
    this.els.projectNameInput.value = project.name;

    Pages.setPages(project.pages);

    this.els.homeScreen.classList.add("hidden");
    this.els.editorScreen.classList.remove("hidden");

    this.initCanvas();
    this.loadCurrentPageIntoCanvas();
    this.renderPageTabs();
    this.renderLayers();
    this.initCollaboration();
  },

  async leaveEditor() {
    await this.saveProject(true);
    if (this.canvas) {
      this.canvas.dispose();
      this.canvas = null;
    }
    if (Collaboration.socket) {
      Collaboration.socket.disconnect();
      Collaboration.socket = null;
    }
    this.els.editorScreen.classList.add("hidden");
    this.els.homeScreen.classList.remove("hidden");
    this.refreshProjectList();
  },

  initCanvas() {
    const page = Pages.current();
    // Canva-style crisp selection borders and node handles
    if (window.fabric && fabric.Object && fabric.Object.prototype) {
      fabric.Object.prototype.set({
        transparentCorners: false,
        cornerStyle: "circle",
        cornerSize: 12,
        cornerColor: "#ffffff",
        cornerStrokeColor: "#7c3aed",
        borderColor: "#7c3aed",
        borderScaleFactor: 2,
        padding: 4,
        borderDashArray: null,
        touchCornerSize: 20,
      });
    }

    this.canvas = new fabric.Canvas("design-canvas", {
      backgroundColor: "#ffffff",
      selectionColor: "rgba(124, 58, 237, 0.10)",
      selectionBorderColor: "#7c3aed",
      selectionLineWidth: 1.5,
    });
    this.resizeCanvasTo(page.width || 1080, page.height || 1080);

    // Any change to the canvas: push undo snapshot, re-render layers,
    // and broadcast to collaborators.
    const onChange = () => {
      if (this.suppressHistory) return;
      this.pushUndoSnapshot();
      this.renderLayers();
      this.broadcastCurrentCanvas();
    };

    this.canvas.on("object:added", onChange);
    this.canvas.on("object:modified", onChange);
    this.canvas.on("object:removed", onChange);
    this.canvas.on("selection:created", () => this.renderLayers());
    this.canvas.on("selection:updated", () => this.renderLayers());
    this.canvas.on("selection:cleared", () => this.renderLayers());

    // Smart dotted center alignment guide lines (Canva-style)
    this.initSmartGuides(this.canvas);
  },

  resizeCanvasTo(width, height) {
    this.canvas.setWidth(width);
    this.canvas.setHeight(height);
    this.canvas.renderAll();
  },

  initSmartGuides(canvas) {
    const SNAP = 10;
    const guides = { x: null, y: null };

    const clearGuides = () => {
      if (guides.x !== null || guides.y !== null) {
        guides.x = null;
        guides.y = null;
        canvas.requestRenderAll();
      }
    };

    canvas.on("object:moving", (e) => {
      const obj = e.target;
      if (!obj) return;

      const cw = canvas.getWidth() / 2;
      const ch = canvas.getHeight() / 2;
      let center = obj.getCenterPoint();

      guides.x = null;
      guides.y = null;

      // Snap to canvas horizontal center (vertical dotted line)
      if (Math.abs(center.x - cw) <= SNAP) {
        obj.setPositionByOrigin(new fabric.Point(cw, center.y), "center", "center");
        center = obj.getCenterPoint();
        guides.x = cw;
      }

      // Snap to canvas vertical center (horizontal dotted line)
      if (Math.abs(center.y - ch) <= SNAP) {
        obj.setPositionByOrigin(new fabric.Point(center.x, ch), "center", "center");
        center = obj.getCenterPoint();
        guides.y = ch;
      }

      // Also snap to other objects' centers when not already snapped to canvas center
      if (guides.x === null || guides.y === null) {
        const objects = canvas.getObjects();
        for (let i = 0; i < objects.length; i++) {
          const other = objects[i];
          if (other === obj || !other.visible) continue;
          const oc = other.getCenterPoint();
          if (guides.x === null && Math.abs(center.x - oc.x) <= SNAP) {
            obj.setPositionByOrigin(new fabric.Point(oc.x, center.y), "center", "center");
            center = obj.getCenterPoint();
            guides.x = oc.x;
          }
          if (guides.y === null && Math.abs(center.y - oc.y) <= SNAP) {
            obj.setPositionByOrigin(new fabric.Point(center.x, oc.y), "center", "center");
            center = obj.getCenterPoint();
            guides.y = oc.y;
          }
          if (guides.x !== null && guides.y !== null) break;
        }
      }

      obj.setCoords();
    });

    canvas.on("after:render", () => {
      if (guides.x === null && guides.y === null) return;
      const ctx = canvas.getContext();
      if (!ctx) return;
      ctx.save();
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 4]);

      if (guides.x !== null) {
        ctx.beginPath();
        ctx.moveTo(guides.x, 0);
        ctx.lineTo(guides.x, canvas.getHeight());
        ctx.stroke();
      }
      if (guides.y !== null) {
        ctx.beginPath();
        ctx.moveTo(0, guides.y);
        ctx.lineTo(canvas.getWidth(), guides.y);
        ctx.stroke();
      }
      ctx.restore();
    });

    canvas.on("mouse:up", clearGuides);
    canvas.on("object:modified", clearGuides);
  },

  toggleResizePopover(anchorEl) {
    let pop = document.getElementById("cs-resize-popover");
    if (pop && pop.classList.contains("open")) {
      pop.classList.remove("open");
      return;
    }
    if (!pop) {
      pop = document.createElement("div");
      pop.id = "cs-resize-popover";
      pop.className = "cs-resize-popover";
      const presets = [
        { label: "Instagram Post", w: 1080, h: 1080 },
        { label: "Instagram Story", w: 1080, h: 1920 },
        { label: "YouTube Thumbnail", w: 1280, h: 720 },
        { label: "Blog Banner", w: 1280, h: 640 },
        { label: "Poster", w: 1000, h: 1400 },
        { label: "Business Card", w: 1050, h: 600 },
        { label: "A4 Document", w: 900, h: 1273 },
      ];
      pop.innerHTML = `
        <div class="cs-rp-head">
          <span>Resize page</span>
          <button type="button" class="cs-rp-close" aria-label="Close">&times;</button>
        </div>
        <div class="cs-rp-dims">
          <label class="cs-rp-field">
            <span>Width (px)</span>
            <input type="number" id="cs-rp-width" min="100" max="5000" step="1" />
          </label>
          <button type="button" id="cs-rp-lock" class="cs-rp-lock" title="Lock aspect ratio" aria-pressed="false">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
          </button>
          <label class="cs-rp-field">
            <span>Height (px)</span>
            <input type="number" id="cs-rp-height" min="100" max="5000" step="1" />
          </label>
        </div>
        <button type="button" id="cs-rp-apply" class="cs-rp-apply">Resize page</button>
        <div class="cs-rp-presets-label">Quick presets</div>
        <div class="cs-rp-presets">
          ${presets.map(p => `<button type="button" class="cs-rp-preset" data-w="${p.w}" data-h="${p.h}"><span>${p.label}</span><small>${p.w}&times;${p.h}</small></button>`).join("")}
        </div>
      `;
      document.body.appendChild(pop);

      let ratioLocked = false;
      let aspectRatio = 1;
      const wInput = pop.querySelector("#cs-rp-width");
      const hInput = pop.querySelector("#cs-rp-height");
      const lockBtn = pop.querySelector("#cs-rp-lock");

      lockBtn.addEventListener("click", () => {
        ratioLocked = !ratioLocked;
        lockBtn.classList.toggle("active", ratioLocked);
        lockBtn.setAttribute("aria-pressed", String(ratioLocked));
        const cw = parseFloat(wInput.value) || 1;
        const ch = parseFloat(hInput.value) || 1;
        aspectRatio = cw / ch;
      });

      wInput.addEventListener("input", () => {
        if (!ratioLocked) return;
        const w = parseFloat(wInput.value);
        if (w > 0 && aspectRatio > 0) hInput.value = Math.round(w / aspectRatio);
      });
      hInput.addEventListener("input", () => {
        if (!ratioLocked) return;
        const h = parseFloat(hInput.value);
        if (h > 0 && aspectRatio > 0) wInput.value = Math.round(h * aspectRatio);
      });

      const applySize = (w, h) => {
        const clampedW = Math.max(100, Math.min(5000, Math.round(w)));
        const clampedH = Math.max(100, Math.min(5000, Math.round(h)));
        this.resizeCanvasTo(clampedW, clampedH);
        const page = Pages.current();
        if (page) {
          page.width = clampedW;
          page.height = clampedH;
        }
        if (typeof this.pushUndoSnapshot === "function") this.pushUndoSnapshot();
        pop.classList.remove("open");
        if (typeof this.showToast === "function") {
          this.showToast(`Page resized to ${clampedW} × ${clampedH} px`);
        }
      };

      pop.querySelector("#cs-rp-apply").addEventListener("click", () => {
        const w = parseInt(wInput.value, 10);
        const h = parseInt(hInput.value, 10);
        if (!w || !h) return;
        applySize(w, h);
      });

      pop.querySelectorAll(".cs-rp-preset").forEach((btn) => {
        btn.addEventListener("click", () => {
          const w = parseInt(btn.dataset.w, 10);
          const h = parseInt(btn.dataset.h, 10);
          wInput.value = w;
          hInput.value = h;
          applySize(w, h);
        });
      });

      pop.querySelector(".cs-rp-close").addEventListener("click", () => pop.classList.remove("open"));
      pop.addEventListener("click", (e) => e.stopPropagation());
      document.addEventListener("click", (e) => {
        if (!pop.contains(e.target) && e.target !== anchorEl && !anchorEl.contains(e.target)) {
          pop.classList.remove("open");
        }
      });
    }

    // Sync current canvas dimensions
    const curW = Math.round(this.canvas.getWidth() || 1080);
    const curH = Math.round(this.canvas.getHeight() || 1080);
    pop.querySelector("#cs-rp-width").value = curW;
    pop.querySelector("#cs-rp-height").value = curH;

    // Position below anchor button
    const rect = anchorEl.getBoundingClientRect();
    pop.style.top = `${Math.round(rect.bottom + 8)}px`;
    pop.style.left = `${Math.max(12, Math.round(rect.left))}px`;
    pop.classList.add("open");
  },

  loadCurrentPageIntoCanvas() {
    const page = Pages.current();
    this.suppressHistory = true;
    this.resizeCanvasTo(page.width || 1080, page.height || 1080);
    this.canvas.loadFromJSON(page.canvasJSON, () => {
      this.canvas.renderAll();
      this.suppressHistory = false;
      this.undoStack = [JSON.stringify(this.canvas.toJSON())];
      this.redoStack = [];
      this.renderLayers();
    });
  },

  renderPageTabs() {
    Pages.renderTabs(this.els.pageTabs, this.canvas, () => {
      this.loadCurrentPageIntoCanvas();
    });
  },

  renderLayers() {
    Layers.render(this.els.layersList, this.canvas);
  },

  // ---------------- Toolbar ----------------

  wireToolbar() {
    document.getElementById("add-text").addEventListener("click", () => {
      const text = new fabric.Textbox("Double-click to edit", {
        left: 80,
        top: 80,
        width: 300,
        fontSize: Number(document.getElementById("font-size").value) || 32,
        fontFamily: document.getElementById("font-family").value,
        fill: document.getElementById("fill-color").value,
      });
      this.canvas.add(text).setActiveObject(text);
    });

    document.getElementById("add-rect").addEventListener("click", () => {
      const rect = new fabric.Rect({
        left: 100,
        top: 100,
        width: 200,
        height: 140,
        fill: document.getElementById("fill-color").value,
      });
      this.canvas.add(rect).setActiveObject(rect);
    });

    document.getElementById("add-circle").addEventListener("click", () => {
      const circle = new fabric.Circle({
        left: 120,
        top: 120,
        radius: 80,
        fill: document.getElementById("fill-color").value,
      });
      this.canvas.add(circle).setActiveObject(circle);
    });

    document.getElementById("add-line").addEventListener("click", () => {
      const line = new fabric.Line([50, 50, 250, 50], {
        stroke: document.getElementById("fill-color").value,
        strokeWidth: 4,
        left: 100,
        top: 100,
      });
      this.canvas.add(line).setActiveObject(line);
    });

    document.getElementById("add-image").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (evt) => {
        fabric.Image.fromURL(evt.target.result, (img) => {
          img.scaleToWidth(300);
          img.set({ left: 100, top: 100 });
          this.canvas.add(img).setActiveObject(img);
        });
      };
      reader.readAsDataURL(file);
      e.target.value = "";
    });

    document.getElementById("fill-color").addEventListener("input", (e) => {
      const obj = this.canvas.getActiveObject();
      if (!obj) return;
      if (obj.type === "line") obj.set("stroke", e.target.value);
      else obj.set("fill", e.target.value);
      this.canvas.renderAll();
    });

    document.getElementById("font-family").addEventListener("change", (e) => {
      const obj = this.canvas.getActiveObject();
      if (obj && (obj.type === "textbox" || obj.type === "text")) {
        obj.set("fontFamily", e.target.value);
        this.canvas.renderAll();
      }
    });

    document.getElementById("font-size").addEventListener("input", (e) => {
      const obj = this.canvas.getActiveObject();
      if (obj && (obj.type === "textbox" || obj.type === "text")) {
        obj.set("fontSize", Number(e.target.value) || 32);
        this.canvas.renderAll();
      }
    });

    document.getElementById("btn-duplicate").addEventListener("click", () => {
      const obj = this.canvas.getActiveObject();
      if (!obj) return;
      obj.clone((clone) => {
        clone.set({ left: obj.left + 20, top: obj.top + 20 });
        this.canvas.add(clone).setActiveObject(clone);
      });
    });

    document.getElementById("btn-delete").addEventListener("click", () => {
      const obj = this.canvas.getActiveObject();
      if (obj) this.canvas.remove(obj);
    });

    document.getElementById("btn-undo").addEventListener("click", () => this.undo());
    document.getElementById("btn-redo").addEventListener("click", () => this.redo());

    document.getElementById("btn-save").addEventListener("click", () => this.saveProject());
    document.getElementById("btn-export").addEventListener("click", (e) => {
      Exporter.togglePopover(this.canvas, this.projectName.replace(/\s+/g, "_"), e.currentTarget);
    });

    const resizeBtn = document.getElementById("btn-resize");
    if (resizeBtn) {
      resizeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleResizePopover(e.currentTarget);
      });
    }

    this.els.projectNameInput.addEventListener("input", (e) => {
      this.projectName = e.target.value;
    });
  },

  wireSidebarTabs() {
    document.querySelectorAll(".sidebar-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".sidebar-tab").forEach((t) => t.classList.remove("active"));
        document.querySelectorAll(".sidebar-panel").forEach((p) => p.classList.add("hidden"));
        tab.classList.add("active");
        document.getElementById(tab.dataset.panel).classList.remove("hidden");
      });
    });
  },

  async applyTemplateToCurrentPage(tpl) {
    if (!tpl) return;
    if (tpl.isWebImage && tpl.url) {
      const proxyUrl = `/api/templates/proxy-image?url=${encodeURIComponent(tpl.url)}`;
      if (this.showToast) this.showToast("Loading web template...");
      fabric.Image.fromURL(
        proxyUrl,
        (img) => {
          if (!img || !img.width) {
            if (this.showToast) this.showToast("Could not load that web image.");
            return;
          }
          const cw = this.canvas.getWidth() || 1080;
          const ch = this.canvas.getHeight() || 1080;
          const scale = Math.min(cw / img.width, ch / img.height);
          img.set({
            left: (cw - img.width * scale) / 2,
            top: (ch - img.height * scale) / 2,
            scaleX: scale,
            scaleY: scale,
            selectable: true,
          });
          this.canvas.add(img);
          this.canvas.setActiveObject(img);
          this.canvas.renderAll();
          this.pushUndoSnapshot();
          this.renderLayers();
          const cur = Pages.current();
          if (cur) cur.canvasJSON = this.canvas.toJSON();
          if (this.showToast) this.showToast(`Added: ${tpl.name || "Web Template"}`);
        },
        { crossOrigin: "anonymous" }
      );
      return;
    }
    let fullTpl = tpl;
    if (!fullTpl.canvasJSON && fullTpl.id && fullTpl.id !== "blank") {
      try {
        const res = await fetch(`/api/templates/${encodeURIComponent(fullTpl.id)}`);
        if (!res.ok) throw new Error("Failed to load template");
        fullTpl = await res.json();
        tpl.canvasJSON = fullTpl.canvasJSON;
      } catch (err) {
        console.error(err);
        if (this.showToast) this.showToast("Could not load template");
        return;
      }
    }
    const w = fullTpl.width || 1080;
    const h = fullTpl.height || 1080;
    const data = fullTpl.canvasJSON || { version: "5.3.0", objects: [], background: "#ffffff" };
    this.resizeCanvasTo(w, h);
    this.suppressHistory = true;
    this.canvas.clear();
    this.canvas.loadFromJSON(data, () => {
      this.canvas.renderAll();
      this.suppressHistory = false;
      this.pushUndoSnapshot();
      this.renderLayers();
      const cur = Pages.current();
      if (cur) {
        cur.width = w;
        cur.height = h;
        cur.canvasJSON = this.canvas.toJSON();
      }
      if (this.showToast) this.showToast(`Template loaded: ${fullTpl.name}`);
    });
  },

  // ---------------- Undo / redo ----------------

  pushUndoSnapshot() {
    this.undoStack.push(JSON.stringify(this.canvas.toJSON()));
    if (this.undoStack.length > 50) this.undoStack.shift();
    this.redoStack = [];
  },

  undo() {
    if (this.undoStack.length < 2) return;
    this.redoStack.push(this.undoStack.pop());
    const prev = this.undoStack[this.undoStack.length - 1];
    this.suppressHistory = true;
    this.canvas.loadFromJSON(JSON.parse(prev), () => {
      this.canvas.renderAll();
      this.suppressHistory = false;
      this.renderLayers();
    });
  },

  redo() {
    if (this.redoStack.length === 0) return;
    const next = this.redoStack.pop();
    this.undoStack.push(next);
    this.suppressHistory = true;
    this.canvas.loadFromJSON(JSON.parse(next), () => {
      this.canvas.renderAll();
      this.suppressHistory = false;
      this.renderLayers();
    });
  },

  // ---------------- Save ----------------

  async saveProject(silent) {
    Pages.captureCurrentCanvas(this.canvas);
    await fetch(`/api/projects/${this.projectId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: this.projectName, pages: Pages.pages }),
    });
    if (!silent) {
      const btn = document.getElementById("btn-save");
      const original = btn.textContent;
      btn.textContent = "Saved ✓";
      setTimeout(() => (btn.textContent = original), 1200);
    }
  },

  // ---------------- Collaboration ----------------

  initCollaboration() {
    Collaboration.connect(this.projectId, {
      onPresenceChange: (count) => {
        this.els.presenceIndicator.textContent =
          count > 0 ? `● ${count + 1} editing now` : "● Solo";
      },
      onRemoteUpdate: (pageId, canvasJSON) => {
        // Only apply if it's for the page we're currently looking at
        if (Pages.current().id !== pageId) {
          // Update the stored data for that page even if not visible
          const p = Pages.pages.find((pg) => pg.id === pageId);
          if (p) p.canvasJSON = canvasJSON;
          return;
        }
        Collaboration.applyingRemoteChange = true;
        this.suppressHistory = true;
        this.canvas.loadFromJSON(canvasJSON, () => {
          this.canvas.renderAll();
          this.suppressHistory = false;
          Collaboration.applyingRemoteChange = false;
          this.renderLayers();
        });
      },
    });
  },

  broadcastCurrentCanvas() {
    if (!Collaboration.socket) return;
    const page = Pages.current();
    Collaboration.broadcastChange(page.id, this.canvas.toJSON());
  },
  // ---------------- Photoshop-style Keyboard Shortcuts ----------------

  wireKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      if (this.els.editorScreen.classList.contains("hidden") || !this.canvas) return;

      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;

      const active = this.canvas.getActiveObject();
      if (active && active.isEditing) return;

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (ctrl) {
        if (key === "z" && e.shiftKey) {
          e.preventDefault();
          this.redo();
        } else if (key === "z") {
          e.preventDefault();
          this.undo();
        } else if (key === "y") {
          e.preventDefault();
          this.redo();
        } else if (key === "s") {
          e.preventDefault();
          this.saveProject();
          this.showToast("Project saved (Ctrl+S)");
        } else if (key === "e") {
          e.preventDefault();
          Exporter.downloadPNG(this.canvas, this.projectName.replace(/\s+/g, "_"));
          this.showToast("Exporting PNG (Ctrl+E)");
        } else if (key === "j" && active) {
          e.preventDefault();
          active.clone((clone) => {
            clone.set({ left: active.left + 20, top: active.top + 20 });
            this.canvas.add(clone).setActiveObject(clone);
          });
          this.showToast("Layer duplicated (Ctrl+J)");
        }
        return;
      }

      if (key === "delete" || key === "backspace") {
        if (active) {
          e.preventDefault();
          this.canvas.remove(active);
        }
      } else if (key === "t") {
        e.preventDefault();
        document.getElementById("add-text")?.click();
      } else if (key === "r" || key === "u") {
        e.preventDefault();
        document.getElementById("add-rect")?.click();
      } else if (key === "c") {
        e.preventDefault();
        document.getElementById("add-circle")?.click();
      } else if (key === "l") {
        e.preventDefault();
        document.getElementById("add-line")?.click();
      } else if (key === "[" && active) {
        e.preventDefault();
        this.canvas.sendBackwards(active);
        this.renderLayers();
      } else if (key === "]" && active) {
        e.preventDefault();
        this.canvas.bringForward(active);
        this.renderLayers();
      } else if (active && ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        if (key === "arrowup") active.top -= step;
        if (key === "arrowdown") active.top += step;
        if (key === "arrowleft") active.left -= step;
        if (key === "arrowright") active.left += step;
        active.setCoords();
        this.canvas.renderAll();
      }
    });
  },
};

document.addEventListener("DOMContentLoaded", () => App.init());

function wireStudioEditorUI() {
  const activatePanel = (target) => {
    if (!target) return;
    document.querySelectorAll('.drawer-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-panel') === target);
    });
    document.querySelectorAll('.sidebar-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-panel') === target);
    });
    document.querySelectorAll('.sidebar-panel').forEach((p) => {
      p.classList.toggle('hidden', p.id !== target);
    });
  };

  // Drawer top tabs (Discover / Templates / Layers)
  document.querySelectorAll('.drawer-tab').forEach((btn) => {
    btn.addEventListener('click', () => activatePanel(btn.getAttribute('data-panel')));
  });

  // Left icon rail panel tabs
  document.querySelectorAll('.sidebar-tab').forEach((btn) => {
    btn.addEventListener('click', () => activatePanel(btn.getAttribute('data-panel')));
  });

  // 4-column quick add tiles (direct canvas actions with safe fallbacks)
  if (!window.__quickAddDelegated) {
    window.__quickAddDelegated = true;
    document.addEventListener('click', (evt) => {
      const tile = evt.target && evt.target.closest ? evt.target.closest('.canva-app-tile[data-quick]') : null;
      if (!tile) return;
      const now = Date.now();
      if (tile.__lastQuickAt && now - tile.__lastQuickAt < 150) return;
      tile.__lastQuickAt = now;
      const action = tile.getAttribute('data-quick');
      const canvas = (typeof App !== 'undefined' && App.canvas) || window.canvas || null;
      const fill = document.getElementById('fill-color')?.value || '#7c3aed';
      const fontSize = Number(document.getElementById('font-size')?.value) || 32;
      const fontFamily = document.getElementById('font-family')?.value || 'Arial';

      if (action === 'templates') {
        activatePanel('panel-templates');
        return;
      }
      if (action === 'layers') {
        activatePanel('panel-layers');
        if (typeof App !== 'undefined' && App.renderLayers) App.renderLayers();
        return;
      }
      if (action === 'upload') {
        document.getElementById('add-image')?.click();
        return;
      }
      if (!canvas) {
        if (typeof App !== 'undefined' && App.toast) App.toast('Canvas ready nahi hai — ek template ya design kholein.');
        return;
      }

      if (action === 'text') {
        const text = new fabric.Textbox('Double-click to edit', {
          left: 80,
          top: 80,
          width: 300,
          fontSize,
          fontFamily,
          fill,
        });
        canvas.add(text).setActiveObject(text);
        canvas.requestRenderAll();
      } else if (action === 'rect') {
        const rect = new fabric.Rect({
          left: 100,
          top: 100,
          width: 200,
          height: 140,
          fill,
          rx: 8,
          ry: 8,
        });
        canvas.add(rect).setActiveObject(rect);
        canvas.requestRenderAll();
      } else if (action === 'circle') {
        const circle = new fabric.Circle({
          left: 120,
          top: 120,
          radius: 80,
          fill,
        });
        canvas.add(circle).setActiveObject(circle);
        canvas.requestRenderAll();
      } else if (action === 'line') {
        const line = new fabric.Line([50, 50, 250, 50], {
          stroke: fill,
          strokeWidth: 4,
          left: 100,
          top: 100,
        });
        canvas.add(line).setActiveObject(line);
        canvas.requestRenderAll();
      } else if (action === 'duplicate') {
        const obj = canvas.getActiveObject();
        if (!obj) {
          if (typeof App !== 'undefined' && App.toast) App.toast('Pehle canvas par koi object select karein.');
          return;
        }
        obj.clone((clone) => {
          clone.set({ left: (obj.left || 0) + 20, top: (obj.top || 0) + 20 });
          canvas.add(clone).setActiveObject(clone);
          canvas.requestRenderAll();
        });
      }
    });
  }

  // Top bar File / Editing quick actions
  const fileBtn = document.getElementById('canva-file-btn');
  if (fileBtn) {
    fileBtn.addEventListener('click', () => document.getElementById('btn-save')?.click());
  }
  const editingBtn = document.getElementById('canva-editing-btn');
  if (editingBtn) {
    editingBtn.addEventListener('click', () => activatePanel('panel-elements'));
  }
}

document.addEventListener('DOMContentLoaded', wireStudioEditorUI);

function wireSidebarCollapseAndResize() {
  const drawer = document.getElementById('canva-drawer');
  const rail = document.getElementById('sidebar-collapse-rail');
  const headerBtn = document.getElementById('btn-drawer-collapse');
  const pillToggleBtn = document.getElementById('btn-drawer-expand');
  const gripBtn = document.getElementById('drawer-resize-grip');
  if (!drawer) return;

  const setCollapsed = (collapsed) => {
    drawer.classList.toggle('collapsed', collapsed);
    if (pillToggleBtn) {
      pillToggleBtn.title = collapsed ? 'Open panel' : 'Minimize panel';
      pillToggleBtn.setAttribute('aria-label', collapsed ? 'Open panel' : 'Minimize panel');
    }
    if (headerBtn) {
      headerBtn.title = collapsed ? 'Open panel' : 'Minimize panel';
      headerBtn.setAttribute('aria-label', collapsed ? 'Open panel' : 'Minimize panel');
    }
    try {
      localStorage.setItem('studio_drawer_collapsed', collapsed ? '1' : '0');
    } catch (_) {}
  };

  // Restore saved state
  try {
    if (localStorage.getItem('studio_drawer_collapsed') === '1') {
      setCollapsed(true);
    }
  } catch (_) {}

  const toggle = () => setCollapsed(!drawer.classList.contains('collapsed'));
  if (headerBtn) headerBtn.addEventListener('click', toggle);
  if (pillToggleBtn) pillToggleBtn.addEventListener('click', toggle);

  // Reopen drawer automatically if user clicks a rail tab while collapsed
  document.querySelectorAll('.sidebar-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (drawer.classList.contains('collapsed')) {
        setCollapsed(false);
      }
    });
  });

  // Drag grip to resize drawer width
  if (gripBtn) {
    let startX = 0;
    let startWidth = 0;
    let dragging = false;

    const onMove = (e) => {
      if (!dragging) return;
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const nextWidth = Math.max(220, Math.min(480, startWidth + (clientX - startX)));
      drawer.style.width = nextWidth + 'px';
      drawer.style.minWidth = nextWidth + 'px';
    };

    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      drawer.classList.remove('is-resizing');
      if (rail) rail.classList.remove('is-active');
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onUp);
    };

    const onDown = (e) => {
      if (drawer.classList.contains('collapsed')) return;
      e.preventDefault();
      dragging = true;
      startX = e.touches ? e.touches[0].clientX : e.clientX;
      startWidth = drawer.getBoundingClientRect().width;
      drawer.classList.add('is-resizing');
      if (rail) rail.classList.add('is-active');
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('touchend', onUp);
    };

    gripBtn.addEventListener('mousedown', onDown);
    gripBtn.addEventListener('touchstart', onDown, { passive: false });
  }
}

document.addEventListener('DOMContentLoaded', wireSidebarCollapseAndResize);

function wireStageFooterControls() {
  const addPageBar = document.getElementById('canva-add-page-bar');
  const addPageMore = document.getElementById('canva-add-page-more');
  const zoomSlider = document.getElementById('canva-zoom-slider');
  const zoomLabel = document.getElementById('canva-zoom-label');
  const canvasCard = document.querySelector('.canva-canvas-card');
  const pageTabs = document.getElementById('page-tabs');
  const pageCounter = document.getElementById('canva-page-counter');
  const fullscreenBtn = document.getElementById('canva-fullscreen-btn');
  const pagesToggle = document.getElementById('canva-pages-toggle');
  const notesBtn = document.getElementById('canva-notes-btn');
  const timerBtn = document.getElementById('canva-timer-btn');
  const helpBtn = document.getElementById('canva-help-btn');

  const triggerAddPage = () => {
    const existingAdd = pageTabs?.querySelector('.add-page-btn, [data-action="add-page"], button:last-child');
    if (existingAdd && existingAdd.textContent && existingAdd.textContent.includes('Page')) {
      existingAdd.click();
    } else if (typeof Pages !== 'undefined' && typeof Pages.add === 'function') {
      Pages.add();
    }
  };

  if (addPageBar) addPageBar.addEventListener('click', triggerAddPage);
  if (addPageMore) addPageMore.addEventListener('click', triggerAddPage);

  const canvasWrap = document.querySelector('.canva-canvas-wrap');
  let userZoomed = false;
  let lastFitPercent = 100;

  const applyCanvasZoom = (percent, isFit = false) => {
    if (!canvasCard || !zoomLabel) return;
    const clamped = Math.max(15, Math.min(200, Math.round(percent)));
    if (zoomSlider) zoomSlider.value = String(clamped);
    zoomLabel.textContent = clamped + '%';
    canvasCard.style.transform = clamped === 100 ? '' : `scale(${clamped / 100})`;
    if (canvasWrap) {
      const shouldScroll = !isFit && clamped > lastFitPercent + 2;
      canvasWrap.classList.toggle('is-zoomed-in', shouldScroll);
    }
  };

  const fitCanvasToViewport = () => {
    if (!canvasWrap || !canvasCard) return;
    const wrapRect = canvasWrap.getBoundingClientRect();
    const padX = 48;
    const padY = 32;
    const availW = Math.max(120, wrapRect.width - padX);
    const availH = Math.max(120, wrapRect.height - padY);
    const naturalW = canvasCard.offsetWidth || 1080;
    const naturalH = canvasCard.offsetHeight || 1080;
    if (naturalW <= 0 || naturalH <= 0) return;
    const fitScale = Math.min(availW / naturalW, availH / naturalH, 1);
    const fitPercent = Math.max(15, Math.floor(fitScale * 100));
    lastFitPercent = fitPercent;
    applyCanvasZoom(fitPercent, true);
  };

  window.fitCanvasToViewport = fitCanvasToViewport;

  if (zoomSlider && canvasCard && zoomLabel) {
    zoomSlider.min = '15';
    zoomSlider.addEventListener('input', () => {
      userZoomed = true;
      const val = parseInt(zoomSlider.value, 10) || 100;
      applyCanvasZoom(val, false);
    });
    requestAnimationFrame(() => setTimeout(fitCanvasToViewport, 60));
    window.addEventListener('resize', () => {
      if (!userZoomed) fitCanvasToViewport();
    });
    if (canvasWrap && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (!userZoomed) fitCanvasToViewport();
      });
      ro.observe(canvasWrap);
    }
  }

  const updateCounter = () => {
    if (!pageTabs || !pageCounter) return;
    const tabs = Array.from(pageTabs.querySelectorAll('.page-tab')).filter((el) => !el.classList.contains('add-page'));
    const total = Math.max(1, tabs.length);
    const activeIdx = tabs.findIndex((el) => el.classList.contains('active'));
    pageCounter.textContent = `${activeIdx >= 0 ? activeIdx + 1 : 1} / ${total}`;
  };

  if (pageTabs) {
    const observer = new MutationObserver(updateCounter);
    observer.observe(pageTabs, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    updateCounter();
  }

  if (fullscreenBtn) {
    fullscreenBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });
  }

  if (pagesToggle && pageTabs) {
    pagesToggle.addEventListener('click', () => {
      pageTabs.style.display = pageTabs.style.display === 'none' ? '' : 'none';
    });
  }

  if (notesBtn) {
    notesBtn.addEventListener('click', () => {
      if (typeof App !== 'undefined' && App.toast) App.toast('Notes panel coming soon');
    });
  }

  if (timerBtn) {
    timerBtn.addEventListener('click', () => {
      if (typeof App !== 'undefined' && App.toast) App.toast('Timer started');
    });
  }

  if (helpBtn) {
    helpBtn.addEventListener('click', () => {
      if (typeof App !== 'undefined' && App.toast) App.toast('Shortcuts: T Text, R Rect, C Circle, L Line, [ ] Layer, Ctrl+J Duplicate');
    });
  }
}

document.addEventListener('DOMContentLoaded', wireStageFooterControls);
// === Canva-style Floating Object Toolbar Options (v=exp7) ===
(function wireFloatingToolbarOptions() {
  const init = () => {
    const getCanvas = () => (typeof App !== 'undefined' && App.canvas) || window.canvas || null;
    const notify = (msg) => {
      if (typeof showToast === 'function') return showToast(msg);
      if (window.App && typeof App.toast === 'function') return App.toast(msg);
      const el = document.createElement('div');
      el.textContent = msg;
      el.style.cssText = 'position:fixed;bottom:56px;left:50%;transform:translateX(-50%);background:#0f172a;color:#fff;padding:8px 14px;border-radius:10px;font-size:12.5px;font-weight:600;z-index:9999;box-shadow:0 8px 24px rgba(0,0,0,.22)';
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 2200);
    };

    const getActive = () => {
      const c = getCanvas();
      if (!c) return null;
      const obj = c.getActiveObject();
      if (!obj) { notify('Pehle canvas par koi object select karein.'); return null; }
      return { c, obj };
    };

    // Popover toggling
    const popBtns = document.querySelectorAll('.canva-floating-bar [data-popover]');
    const closeAllPops = () => {
      document.querySelectorAll('.canva-tool-popover').forEach((p) => { p.hidden = true; });
    };
    popBtns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-popover');
        const pop = document.getElementById(id);
        if (!pop) return;
        const wasHidden = pop.hidden;
        closeAllPops();
        pop.hidden = !wasHidden;
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.canva-tool-wrap')) closeAllPops();
    });

    // Opacity
    const rangeOp = document.getElementById('range-opacity');
    const valOp = document.getElementById('val-opacity');
    if (rangeOp) {
      rangeOp.addEventListener('input', () => {
        const pct = Number(rangeOp.value);
        if (valOp) valOp.textContent = pct + '%';
        const res = getActive();
        if (!res) return;
        res.obj.set('opacity', pct / 100);
        res.c.requestRenderAll();
      });
    }

    // Stroke / Border & Corner rounding
    const rangeSw = document.getElementById('range-stroke-w');
    const valSw = document.getElementById('val-stroke-w');
    const inputSc = document.getElementById('input-stroke-color');
    const rangeCr = document.getElementById('range-corner-r');
    const valCr = document.getElementById('val-corner-r');

    if (rangeSw) {
      rangeSw.addEventListener('input', () => {
        const w = Number(rangeSw.value);
        if (valSw) valSw.textContent = w + 'px';
        const res = getActive();
        if (!res) return;
        res.obj.set({ strokeWidth: w, stroke: w > 0 ? (inputSc ? inputSc.value : '#1e293b') : null });
        res.c.requestRenderAll();
      });
    }
    if (inputSc) {
      inputSc.addEventListener('input', () => {
        const res = getActive();
        if (!res) return;
        res.obj.set('stroke', inputSc.value);
        res.c.requestRenderAll();
      });
    }
    if (rangeCr) {
      rangeCr.addEventListener('input', () => {
        const r = Number(rangeCr.value);
        if (valCr) valCr.textContent = r + 'px';
        const res = getActive();
        if (!res) return;
        if (res.obj.type === 'rect') {
          res.obj.set({ rx: r, ry: r });
          res.c.requestRenderAll();
        }
      });
    }

    // Flip
    const btnFlipH = document.getElementById('btn-flip-h');
    const btnFlipV = document.getElementById('btn-flip-v');
    if (btnFlipH) btnFlipH.addEventListener('click', () => {
      const res = getActive(); if (!res) return;
      res.obj.set('flipX', !res.obj.flipX);
      res.c.requestRenderAll();
      closeAllPops();
    });
    if (btnFlipV) btnFlipV.addEventListener('click', () => {
      const res = getActive(); if (!res) return;
      res.obj.set('flipY', !res.obj.flipY);
      res.c.requestRenderAll();
      closeAllPops();
    });

    // Position
    const posAction = (fn) => {
      const res = getActive(); if (!res) return;
      fn(res.c, res.obj);
      res.c.requestRenderAll();
      closeAllPops();
    };
    const bindId = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener('click', fn); };
    bindId('btn-pos-forward', () => posAction((c, o) => c.bringForward(o)));
    bindId('btn-pos-backward', () => posAction((c, o) => c.sendBackwards(o)));
    bindId('btn-pos-front', () => posAction((c, o) => c.bringToFront(o)));
    bindId('btn-pos-back', () => posAction((c, o) => c.sendToBack(o)));
    bindId('btn-pos-center', () => posAction((c, o) => { o.center(); o.setCoords(); }));
    const alignObj = (edge) => posAction((c, o) => {
      const b = o.getBoundingRect(true, true);
      if (edge === 'left') o.set('left', o.left - b.left);
      if (edge === 'right') o.set('left', o.left + (c.getWidth() - (b.left + b.width)));
      if (edge === 'hcenter') o.set('left', o.left + ((c.getWidth() - b.width) / 2 - b.left));
      if (edge === 'top') o.set('top', o.top - b.top);
      if (edge === 'bottom') o.set('top', o.top + (c.getHeight() - (b.top + b.height)));
      if (edge === 'vcenter') o.set('top', o.top + ((c.getHeight() - b.height) / 2 - b.top));
      o.setCoords();
    });
    bindId('btn-align-left', () => alignObj('left'));
    bindId('btn-align-right', () => alignObj('right'));
    bindId('btn-align-hcenter', () => alignObj('hcenter'));
    bindId('btn-align-top', () => alignObj('top'));
    bindId('btn-align-bottom', () => alignObj('bottom'));
    bindId('btn-align-vcenter', () => alignObj('vcenter'));

    // Effects
    document.querySelectorAll('#pop-effects [data-effect]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const res = getActive(); if (!res) return;
        const { c, obj } = res;
        const fx = btn.getAttribute('data-effect');
        if (fx === 'none') {
          obj.set('shadow', null);
          if (obj.filters) { obj.filters = []; obj.applyFilters(); }
        } else if (fx === 'shadow' && window.fabric) {
          obj.set('shadow', new fabric.Shadow({ color: 'rgba(15,23,42,0.28)', blur: 18, offsetX: 0, offsetY: 8 }));
        } else if (obj.type === 'image' && window.fabric && fabric.Image && fabric.Image.filters) {
          obj.filters = [];
          if (fx === 'grayscale') obj.filters.push(new fabric.Image.filters.Grayscale());
          if (fx === 'sepia') obj.filters.push(new fabric.Image.filters.Sepia());
          if (fx === 'bright') obj.filters.push(new fabric.Image.filters.Brightness({ brightness: 0.18 }));
          obj.applyFilters();
        } else {
          notify('Yeh filter images par apply hota hai.');
        }
        c.requestRenderAll();
        closeAllPops();
      });
    });

    // Lock / Unlock
    const btnLock = document.getElementById('btn-tool-lock');
    if (btnLock) {
      btnLock.addEventListener('click', () => {
        const res = getActive(); if (!res) return;
        const o = res.obj;
        const locked = !o.lockMovementX;
        o.set({
          lockMovementX: locked,
          lockMovementY: locked,
          lockRotation: locked,
          lockScalingX: locked,
          lockScalingY: locked,
          hasControls: !locked
        });
        btnLock.classList.toggle('active', locked);
        res.c.requestRenderAll();
        notify(locked ? 'Object locked' : 'Object unlocked');
      });
    }

    // Copy / Paste Style
    let copiedStyle = null;
    const btnStyle = document.getElementById('btn-tool-style');
    if (btnStyle) {
      btnStyle.addEventListener('click', () => {
        const res = getActive(); if (!res) return;
        const o = res.obj;
        if (!copiedStyle) {
          copiedStyle = { fill: o.fill, stroke: o.stroke, strokeWidth: o.strokeWidth, opacity: o.opacity, shadow: o.shadow };
          btnStyle.classList.add('active');
          notify('Style copy ho gaya — ab kisi dusre object par click karein.');
        } else {
          o.set(copiedStyle);
          copiedStyle = null;
          btnStyle.classList.remove('active');
          res.c.requestRenderAll();
          notify('Style apply ho gaya!');
        }
      });
    }

    // Replace image
    const btnReplace = document.getElementById('btn-tool-replace');
    const inputReplace = document.getElementById('input-replace-image');
    if (btnReplace && inputReplace) {
      btnReplace.addEventListener('click', () => {
        if (!getActive()) return;
        inputReplace.click();
      });
      inputReplace.addEventListener('change', () => {
        const file = inputReplace.files && inputReplace.files[0];
        if (!file) return;
        const res = getActive(); if (!res) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          if (res.obj.type === 'image' && res.obj.setSrc) {
            res.obj.setSrc(ev.target.result, () => res.c.requestRenderAll());
            notify('Image replace ho gayi!');
          } else if (window.fabric) {
            fabric.Image.fromURL(ev.target.result, (img) => {
              img.set({ left: res.obj.left, top: res.obj.top, scaleX: 0.5, scaleY: 0.5 });
              res.c.add(img).setActiveObject(img);
              res.c.requestRenderAll();
              notify('Image add ho gayi!');
            });
          }
        };
        reader.readAsDataURL(file);
        inputReplace.value = '';
      });
    }

    // Informational / Pro actions
    bindId('btn-tool-edit', () => {
      const res = getActive(); if (!res) return;
      if (res.obj.type === 'i-text' || res.obj.type === 'textbox') {
        res.obj.enterEditing();
        res.c.requestRenderAll();
      } else {
        notify('Edit mode active — handles ya toolbar se adjust karein.');
      }
    });
    bindId('btn-tool-bgremover', () => notify('BG Remover AI backend ke sath available hoga (Pro feature).'));
    bindId('btn-tool-eraser', () => notify('Eraser tool jaldi aa raha hai — filhal Delete ya Crop use karein.'));
    bindId('btn-tool-crop', () => notify('Corner handles se resize/crop adjust karein.'));
    bindId('btn-tool-animate', (e) => {
      const res = getActive(); if (!res) return;
      const btn = e && e.currentTarget ? e.currentTarget : document.getElementById('btn-tool-animate');
      let pop = document.getElementById('animate-preset-popover');
      if (pop) { pop.remove(); return; }

      pop = document.createElement('div');
      pop.id = 'animate-preset-popover';
      pop.style.cssText = 'position:fixed;z-index:9999;background:#fff;border:1px solid #e2e8f0;border-radius:12px;box-shadow:0 12px 32px rgba(15,23,42,0.16);padding:8px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;width:240px;';
      const presets = [
        { id: 'none', label: 'None' },
        { id: 'fade', label: 'Fade' },
        { id: 'pop', label: 'Pop' },
        { id: 'slide', label: 'Slide' },
        { id: 'bounce', label: 'Bounce' },
        { id: 'spin', label: 'Spin' }
      ];
      presets.forEach((p) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = p.label;
        const active = (res.obj._animPreset || 'none') === p.id;
        b.style.cssText = 'padding:7px 8px;border-radius:8px;border:1px solid ' + (active ? '#7c3aed' : '#e2e8f0') + ';background:' + (active ? '#f5f3ff' : '#f8fafc') + ';color:' + (active ? '#6d28d9' : '#0f172a') + ';font-size:12px;font-weight:600;cursor:pointer;';
        b.addEventListener('click', () => {
          const cur = getActive(); if (!cur) { pop.remove(); return; }
          const { c, obj } = cur;
          obj._animPreset = p.id;
          const origOpacity = obj.opacity ?? 1;
          const origScaleX = obj.scaleX ?? 1;
          const origScaleY = obj.scaleY ?? 1;
          const origTop = obj.top ?? 0;
          const origAngle = obj.angle ?? 0;
          if (p.id === 'fade') {
            obj.set('opacity', 0); c.requestRenderAll();
            fabric.util.animate({ startValue: 0, endValue: origOpacity, duration: 550, onChange: (v) => { obj.set('opacity', v); c.requestRenderAll(); } });
          } else if (p.id === 'pop') {
            obj.set({ scaleX: origScaleX * 0.4, scaleY: origScaleY * 0.4 }); c.requestRenderAll();
            fabric.util.animate({ startValue: 0.4, endValue: 1, duration: 480, easing: fabric.util.ease.easeOutBack, onChange: (v) => { obj.set({ scaleX: origScaleX * v, scaleY: origScaleY * v }); c.requestRenderAll(); } });
          } else if (p.id === 'slide') {
            obj.set('top', origTop + 50); c.requestRenderAll();
            fabric.util.animate({ startValue: origTop + 50, endValue: origTop, duration: 480, easing: fabric.util.ease.easeOutCubic, onChange: (v) => { obj.set('top', v); c.requestRenderAll(); } });
          } else if (p.id === 'bounce') {
            fabric.util.animate({ startValue: origTop - 36, endValue: origTop, duration: 650, easing: fabric.util.ease.easeOutBounce, onChange: (v) => { obj.set('top', v); c.requestRenderAll(); } });
          } else if (p.id === 'spin') {
            fabric.util.animate({ startValue: origAngle, endValue: origAngle + 360, duration: 600, easing: fabric.util.ease.easeOutCubic, onChange: (v) => { obj.set('angle', v); c.requestRenderAll(); }, onComplete: () => { obj.set('angle', origAngle); c.requestRenderAll(); } });
          }
          notify('Animation: ' + p.label);
          pop.remove();
        });
        pop.appendChild(b);
      });
      document.body.appendChild(pop);
      if (btn) {
        const r = btn.getBoundingClientRect();
        pop.style.left = Math.max(8, Math.min(window.innerWidth - 252, r.left - 80)) + 'px';
        pop.style.top = (r.bottom + 8) + 'px';
      }
      setTimeout(() => {
        const onDoc = (ev) => { if (!pop.contains(ev.target) && ev.target !== btn) { pop.remove(); document.removeEventListener('mousedown', onDoc); } };
        document.addEventListener('mousedown', onDoc);
      }, 0);
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
// === Collapsible Bottom Pages Bar ===
(function wirePagesBarCollapse() {
  const wrap = document.getElementById('canva-pages-wrap');
  const handle = document.getElementById('pages-collapse-handle');
  const moreBtn = document.getElementById('canva-add-page-more');
  if (!wrap || !handle) return;

  const STORAGE_KEY = 'canva_pages_bar_collapsed';

  function setCollapsed(collapsed) {
    wrap.classList.toggle('collapsed', collapsed);
    handle.setAttribute('aria-expanded', String(!collapsed));
    const label = collapsed ? 'Expand pages bar' : 'Minimize pages bar';
    handle.title = label;
    handle.setAttribute('aria-label', label);
    try { localStorage.setItem(STORAGE_KEY, collapsed ? '1' : '0'); } catch (_) {}
  }

  try {
    if (localStorage.getItem(STORAGE_KEY) === '1') {
      setCollapsed(true);
    }
  } catch (_) {}

  handle.addEventListener('click', () => {
    setCollapsed(!wrap.classList.contains('collapsed'));
  });

  if (moreBtn) {
    moreBtn.addEventListener('click', () => {
      setCollapsed(!wrap.classList.contains('collapsed'));
    });
  }
})();

// === Canva-style Right-Click Context Menu ===
(function wireCanvasContextMenu() {
  if (window.__canvaCtxMenuWired) return;
  window.__canvaCtxMenuWired = true;

  let clipboardObj = null;
  let copiedStyle = null;
  let copiedPageStyle = null;
  let bgLocked = false;

  const crownSvg = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M3 18h18l-1.5-10-4.5 4L12 5l-3 7-4.5-4L3 18z"/></svg>';

  const menu = document.createElement('div');
  menu.id = 'canva-context-menu';
  menu.className = 'canva-context-menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = [
    '<button type="button" class="canva-ctx-item" data-ctx="copy"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></span><span class="canva-ctx-label">Copy</span><span class="canva-ctx-kbd">Ctrl+C</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="copy-style"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="13" height="6" rx="1"/><path d="M16 6h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-6a2 2 0 0 0-2 2v2"/><rect x="8" y="16" width="4" height="5" rx="1"/></svg></span><span class="canva-ctx-label">Copy style</span><span class="canva-ctx-kbd">Ctrl+Alt+C</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="copy-page-style"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="13" height="6" rx="1"/><path d="M16 6h2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-6a2 2 0 0 0-2 2v2"/><rect x="8" y="16" width="4" height="5" rx="1"/></svg></span><span class="canva-ctx-label">Copy page style</span><span class="canva-ctx-crown">' + crownSvg + '</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="paste"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M9 4h6a1 1 0 0 1 1 1v2H8V5a1 1 0 0 1 1-1z"/><path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/></svg></span><span class="canva-ctx-label">Paste</span><span class="canva-ctx-kbd">Ctrl+V</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="duplicate-page"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/><line x1="14" y1="11" x2="14" y2="17"/><line x1="11" y1="14" x2="17" y2="14"/></svg></span><span class="canva-ctx-label">Duplicate page</span><span class="canva-ctx-kbd">Ctrl+D</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="delete"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></span><span class="canva-ctx-label" data-role="delete-label">Delete background</span><span class="canva-ctx-kbd">DELETE</span></button>',
    '<div class="canva-ctx-sep"></div>',
    '<button type="button" class="canva-ctx-item" data-ctx="add-page"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><line x1="17" y1="3" x2="17" y2="9"/><line x1="14" y1="6" x2="20" y2="6"/></svg></span><span class="canva-ctx-label">Add page</span><span class="canva-ctx-kbd">Ctrl+Enter</span></button>',
    '<div class="canva-ctx-sep"></div>',
    '<button type="button" class="canva-ctx-item" data-ctx="comment"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z"/></svg></span><span class="canva-ctx-label">Comment</span><span class="canva-ctx-kbd">Ctrl+Alt+N</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="lock"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg></span><span class="canva-ctx-label" data-role="lock-label">Lock background</span><span class="canva-ctx-kbd">Alt+Shift+L</span></button>',
    '<div class="canva-ctx-sep"></div>',
    '<button type="button" class="canva-ctx-item" data-ctx="resize-page"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="8" width="9" height="12" rx="1.5"/><path d="M9 5h9a1.5 1.5 0 0 1 1.5 1.5V16"/><path d="M7 4h9"/></svg></span><span class="canva-ctx-label">Resize page</span><span class="canva-ctx-crown">' + crownSvg + '</span></button>',
    '<button type="button" class="canva-ctx-item" data-ctx="guides"><span class="canva-ctx-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="9" y1="4" x2="9" y2="20"/><line x1="15" y1="4" x2="15" y2="20"/></svg></span><span class="canva-ctx-label">Guides</span><span class="canva-ctx-chevron"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 6 15 12 9 18"/></svg></span></button>'
  ].join('');
  document.body.appendChild(menu);

  const toast = (msg) => {
    if (typeof App !== 'undefined' && App.toast) App.toast(msg);
  };

  const getCanvas = () => (typeof App !== 'undefined' ? App.canvas : null);

  function closeMenu() {
    menu.classList.remove('open');
  }

  function openMenu(clientX, clientY) {
    const canvas = getCanvas();
    const active = canvas ? canvas.getActiveObject() : null;
    const delLabel = menu.querySelector('[data-role="delete-label"]');
    const lockLabel = menu.querySelector('[data-role="lock-label"]');

    if (delLabel) delLabel.textContent = active ? 'Delete' : 'Delete background';
    if (lockLabel) {
      if (active) {
        lockLabel.textContent = active.selectable === false ? 'Unlock object' : 'Lock object';
      } else {
        lockLabel.textContent = bgLocked ? 'Unlock background' : 'Lock background';
      }
    }

    menu.classList.add('open');
    const rect = menu.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - rect.width - 8);
    const maxY = Math.max(8, window.innerHeight - rect.height - 8);
    menu.style.left = Math.min(Math.max(8, clientX), maxX) + 'px';
    menu.style.top = Math.min(Math.max(8, clientY), maxY) + 'px';
  }

  document.addEventListener('contextmenu', (e) => {
    const inCanvas = e.target.closest('#canvas-wrap, .canvas-container, .canva-canvas-card, .canva-stage-center');
    if (!inCanvas) return;
    e.preventDefault();
    if (window.__canvaSuppressCtxMenu) {
      window.__canvaSuppressCtxMenu = false;
      return;
    }
    openMenu(e.clientX, e.clientY);
  });

  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) closeMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });
  window.addEventListener('resize', closeMenu);
  window.addEventListener('scroll', closeMenu, true);

  menu.addEventListener('click', (e) => {
    const btn = e.target.closest('.canva-ctx-item');
    if (!btn) return;
    const action = btn.dataset.ctx;
    const canvas = getCanvas();
    const active = canvas ? canvas.getActiveObject() : null;
    closeMenu();

    switch (action) {
      case 'copy':
        if (!active) { toast('Pehle koi object select karein.'); return; }
        active.clone((cloned) => {
          clipboardObj = cloned;
          toast('Object copied');
        });
        break;

      case 'copy-style':
        if (!active) { toast('Style copy karne ke liye object select karein.'); return; }
        copiedStyle = {
          fill: active.fill,
          stroke: active.stroke,
          strokeWidth: active.strokeWidth,
          opacity: active.opacity,
          fontFamily: active.fontFamily,
          fontSize: active.fontSize
        };
        toast('Style copied');
        break;

      case 'copy-page-style':
        if (!canvas) return;
        copiedPageStyle = { backgroundColor: canvas.backgroundColor || '#ffffff' };
        toast('Page style copied');
        break;

      case 'paste':
        if (!canvas) return;
        if (clipboardObj) {
          clipboardObj.clone((cloned) => {
            cloned.set({ left: (cloned.left || 0) + 24, top: (cloned.top || 0) + 24 });
            canvas.add(cloned).setActiveObject(cloned);
            canvas.requestRenderAll();
            toast('Pasted');
          });
        } else if (copiedStyle && active) {
          Object.keys(copiedStyle).forEach((k) => {
            if (copiedStyle[k] !== undefined) active.set(k, copiedStyle[k]);
          });
          canvas.requestRenderAll();
          toast('Style applied');
        } else if (copiedPageStyle) {
          canvas.setBackgroundColor(copiedPageStyle.backgroundColor, () => canvas.requestRenderAll());
          toast('Page style applied');
        } else {
          toast('Clipboard khali hai.');
        }
        break;

      case 'duplicate-page':
        if (active && canvas) {
          active.clone((cloned) => {
            cloned.set({ left: (active.left || 0) + 20, top: (active.top || 0) + 20 });
            canvas.add(cloned).setActiveObject(cloned);
            canvas.requestRenderAll();
            toast('Object duplicated');
          });
        } else if (typeof Pages !== 'undefined' && typeof Pages.add === 'function') {
          Pages.add();
          toast('Page duplicated');
        } else {
          document.getElementById('canva-add-page-bar')?.click();
        }
        break;

      case 'delete':
        if (!canvas) return;
        if (active) {
          canvas.remove(active);
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          toast('Object deleted');
        } else if (!bgLocked) {
          canvas.setBackgroundColor('#ffffff', () => canvas.requestRenderAll());
          toast('Background reset');
        } else {
          toast('Background locked hai.');
        }
        break;

      case 'add-page':
        if (typeof Pages !== 'undefined' && typeof Pages.add === 'function') {
          Pages.add();
        } else {
          document.getElementById('canva-add-page-bar')?.click();
        }
        toast('New page added');
        break;

      case 'comment': {
        const note = window.prompt('Comment likhein:');
        if (note && note.trim()) toast('Comment added: ' + note.trim());
        break;
      }

      case 'lock':
        if (!canvas) return;
        if (active) {
          const nextLocked = active.selectable !== false;
          active.set({
            selectable: !nextLocked,
            evented: !nextLocked,
            lockMovementX: nextLocked,
            lockMovementY: nextLocked
          });
          canvas.discardActiveObject();
          canvas.requestRenderAll();
          toast(nextLocked ? 'Object locked' : 'Object unlocked');
        } else {
          bgLocked = !bgLocked;
          toast(bgLocked ? 'Background locked' : 'Background unlocked');
        }
        break;

      case 'resize-page': {
        const resizeBtn = document.getElementById('btn-resize') || document.querySelector('[data-action="resize"], .canva-resize-btn');
        if (resizeBtn) {
          resizeBtn.click();
        } else {
          toast('Resize popover open karein (top bar).');
        }
        break;
      }

      case 'guides': {
        const card = document.querySelector('.canva-canvas-card');
        if (card) {
          const on = card.classList.toggle('canva-guides-active');
          toast(on ? 'Guides on' : 'Guides off');
        }
        break;
      }
    }
  });
})();

// === Right-Click Drag Free-Hand Pan ===
(function wireRightClickPan() {
  if (window.__canvaRightPanWired) return;
  window.__canvaRightPanWired = true;

  let isRightDown = false;
  let isPanning = false;
  let startX = 0;
  let startY = 0;
  let startPanX = 0;
  let startPanY = 0;
  let panX = 0;
  let panY = 0;
  let prevCursor = '';
  let panWrap = null;
  let panCard = null;

  function applyPan() {
    if (!panCard) panCard = document.querySelector('.canva-canvas-card');
    if (panCard) {
      panCard.style.translate = panX + 'px ' + panY + 'px';
    }
  }

  window.__canvaResetPan = function () {
    panX = 0;
    panY = 0;
    applyPan();
  };

  document.addEventListener('mousedown', (e) => {
    if (e.button !== 2) return;
    const inCanvas = e.target.closest('#canvas-wrap, .canvas-container, .canva-canvas-card, .canva-stage-center, .canva-canvas-wrap');
    if (!inCanvas) return;

    isRightDown = true;
    isPanning = false;
    startX = e.clientX;
    startY = e.clientY;
    startPanX = panX;
    startPanY = panY;
    panWrap = document.querySelector('.canva-canvas-wrap') || inCanvas;
    panCard = document.querySelector('.canva-canvas-card');
    window.__canvaSuppressCtxMenu = false;
  }, true);

  document.addEventListener('mousemove', (e) => {
    if (!isRightDown) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!isPanning && Math.hypot(dx, dy) > 4) {
      isPanning = true;
      window.__canvaSuppressCtxMenu = true;
      const menu = document.getElementById('canva-context-menu');
      if (menu) menu.classList.remove('open');
      prevCursor = document.body.style.cursor;
      document.body.style.cursor = 'grabbing';
      if (panWrap) panWrap.style.cursor = 'grabbing';
    }

    if (isPanning) {
      e.preventDefault();
      panX = startPanX + dx;
      panY = startPanY + dy;
      applyPan();
    }
  }, true);

  document.addEventListener('mouseup', (e) => {
    if (!isRightDown) return;
    isRightDown = false;
    if (isPanning) {
      isPanning = false;
      document.body.style.cursor = prevCursor || '';
      if (panWrap) panWrap.style.cursor = '';
      // Clear flag slightly after mouseup so the trailing contextmenu event is suppressed
      setTimeout(() => { window.__canvaSuppressCtxMenu = false; }, 120);
    }
  }, true);
})();


// Mouse wheel scroll up = zoom in, scroll down = zoom out on canvas
(function wireWheelZoom() {
  if (window.__canvaWheelZoomWired) return;
  window.__canvaWheelZoomWired = true;

  document.addEventListener('wheel', (e) => {
    const target = e.target && e.target.closest
      ? e.target.closest('#canvas-wrap, .canvas-container, .canva-canvas-card, .canva-stage-center, .canva-canvas-wrap')
      : null;
    if (!target) return;
    if (e.deltaY === 0) return;

    const slider = document.getElementById('canva-zoom-slider')
      || document.querySelector('.canva-zoom-slider input[type="range"], input[type="range"][id*="zoom"]');
    if (!slider) return;

    e.preventDefault();

    const min = parseInt(slider.min, 10) || 15;
    const max = parseInt(slider.max, 10) || 200;
    const current = parseInt(slider.value, 10) || 100;
    const step = e.shiftKey ? 15 : 8;
    const next = Math.max(min, Math.min(max, current + (e.deltaY < 0 ? step : -step)));

    if (next !== current) {
      slider.value = String(next);
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, { passive: false });
})();
