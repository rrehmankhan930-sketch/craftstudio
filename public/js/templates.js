// templates.js
// Fetches available templates from the backend and renders them
// both on the CraftStudio dashboard and inside the editor's sidebar.

const Templates = {
  list: [],

  categories: [
    { id: "all", label: "All" },
    { id: "social", label: "Social" },
    { id: "videos", label: "Videos" },
    { id: "websites", label: "Websites" },
    { id: "print", label: "Print" },
    { id: "presentations", label: "Decks" },
    { id: "docs", label: "Docs" },
    { id: "whiteboards", label: "Boards" },
  ],

  // Dashboard showcase presets linked directly to backend template IDs
  showcasePresets: [
    {
      id: "social-post",
      name: "Instagram Post (Square)",
      dim: "1080 × 1080 px",
      cat: "social",
      featured: true,
      mockHTML: `<div class="mock-tpl mock-ig-square"><span>NEW DROP</span><strong>Design<br>Boldly.</strong></div>`,
      overlay: "Use template",
    },
    {
      id: "ig-story",
      name: "Instagram Story",
      dim: "1080 × 1920 px",
      cat: "social",
      mockHTML: `<div class="mock-tpl mock-phone-story">PERFECT<br>YOUR<br>STORY</div>`,
    },
    {
      id: "yt-thumbnail",
      name: "YouTube Thumbnail",
      dim: "1280 × 720 px",
      cat: "videos",
      mockHTML: `<div class="mock-tpl mock-yt-thumb"><span class="mock-badge">PRO</span><strong>MASTER<br>DESIGN</strong></div>`,
    },
    {
      id: "blog-banner",
      name: "Blog Banner",
      dim: "1280 × 640 px",
      cat: "websites",
      mockHTML: `<div class="mock-tpl mock-blog-banner">Top 10 Design<br>Trends 2027</div>`,
    },
    {
      id: "logo-brand",
      name: "Logo",
      dim: "500 × 500 px",
      cat: "print",
      mockHTML: `<div class="mock-tpl mock-logo-card"><div class="mock-logo-inner">YOUR<br>BRAND</div></div>`,
    },
    {
      id: "fb-landscape",
      name: "Facebook Post (Landscape)",
      dim: "940 × 788 px",
      cat: "social",
      mockHTML: `<div class="mock-tpl mock-fb-post"><div class="mock-fb-inner">INSPIRE<br>YOUR FEED</div></div>`,
    },
    {
      id: "presentation-slide",
      name: "Presentation (16:9)",
      dim: "1280 × 720 px",
      cat: "presentations",
      mockHTML: `<div class="mock-tpl mock-presentation">Pitch Deck<br><span style="opacity:.8;font-weight:500;font-size:10px">+142% Growth</span></div>`,
    },
    {
      id: "poster",
      name: "Event Poster",
      dim: "1000 × 1400 px",
      cat: "print",
      mockHTML: `<div class="mock-tpl mock-poster"><span>SUMMIT 2027</span><strong>DESIGN<br>NIGHT</strong></div>`,
    },
    {
      id: "business-card",
      name: "Business Card",
      dim: "1050 × 600 px",
      cat: "print",
      mockHTML: `<div class="mock-tpl mock-biz-card"><strong>Amina Patel</strong><span>Creative Director</span></div>`,
    },
    {
      id: "resume-modern",
      name: "Modern Resume",
      dim: "900 × 1273 px",
      cat: "docs",
      mockHTML: `<div class="mock-tpl mock-resume"><div class="mock-resume-side"></div><div class="mock-resume-body"><strong>YOUR NAME</strong><span>Experience &amp; Skills</span></div></div>`,
    },
    {
      id: "promo-flyer",
      name: "Promo Flyer",
      dim: "1000 × 1400 px",
      cat: "print",
      mockHTML: `<div class="mock-tpl mock-flyer"><span>FLASH SALE</span><strong>50% OFF</strong></div>`,
    },
    {
      id: "blank-square",
      name: "Blank Canvas (Square)",
      dim: "1080 × 1080 px",
      cat: "whiteboards",
      mockHTML: `<div class="mock-blank">+</div>`,
    },
  ],

  buildPreviewHTML(tpl) {
    const preset = this.showcasePresets.find((p) => p.id === tpl.id);
    if (preset) return preset.mockHTML;

    const p = tpl.preview || {
      bg1: "#312E81",
      bg2: "#4F46E5",
      accent: "#38BDF8",
      textColor: "#FFFFFF",
      badge: (tpl.category || "PRO").toUpperCase().slice(0, 8),
      title: tpl.name || "Template",
      subtitle: `${tpl.width || 1080} × ${tpl.height || 1080}`,
      layout: "center",
    };

    const align = p.layout === "left" || p.layout === "split" ? "flex-start" : "center";
    const textAlign = align === "flex-start" ? "left" : "center";
    const safeBadge = String(p.badge || "").replace(/</g, "&lt;");
    const safeTitle = String(p.title || tpl.name || "").replace(/</g, "&lt;");
    const safeSub = String(p.subtitle || "").replace(/</g, "&lt;");

    return `<div class="mock-tpl" style="width:100%;height:100%;display:flex;flex-direction:column;justify-content:center;align-items:${align};text-align:${textAlign};padding:10px 12px;box-sizing:border-box;background:linear-gradient(135deg,${p.bg1},${p.bg2});color:${p.textColor};position:relative;overflow:hidden;border-radius:8px;font-family:inherit;">
      <div style="position:absolute;right:-16px;top:-16px;width:54px;height:54px;border-radius:50%;background:${p.accent};opacity:.26;pointer-events:none;"></div>
      <span style="display:inline-block;padding:2px 7px;border-radius:999px;background:${p.accent};color:#0F172A;font-size:8px;font-weight:800;letter-spacing:.05em;margin-bottom:5px;position:relative;">${safeBadge}</span>
      <strong style="font-size:12px;line-height:1.15;font-weight:800;max-width:100%;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;position:relative;">${safeTitle}</strong>
      <span style="font-size:9px;opacity:.82;margin-top:3px;position:relative;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">${safeSub}</span>
    </div>`;
  },

  async load() {
    const res = await fetch("/api/templates");
    this.list = await res.json();
    return this.list;
  },

  renderDashboardGrid(containerEl, onPick, opts = {}) {
    const query = (opts.query || "").trim().toLowerCase();
    const category = opts.category || "all";

    containerEl.innerHTML = "";

    const source = this.list.length > 0 ? this.list : this.showcasePresets;
    const filtered = source.filter((tpl) => {
      const cat = tpl.category || tpl.cat || "social";
      const matchesCat = category === "all" || cat === category;
      const matchesQuery =
        !query ||
        (tpl.name || "").toLowerCase().includes(query) ||
        cat.toLowerCase().includes(query);
      return matchesCat && matchesQuery;
    });

    if (filtered.length === 0) {
      containerEl.innerHTML = `<p class="hint" style="padding:12px 0;">No templates match your search.</p>`;
      return;
    }

    const toShow = filtered.slice(0, opts.limit || (category === "all" ? 24 : 100));

    toShow.forEach((tpl, idx) => {
      const isFeatured = idx === 0 && !query && category === "all";
      const dim = tpl.dim || `${tpl.width || 1080} × ${tpl.height || 1080} px`;
      const card = document.createElement("div");
      card.className = `try-card${isFeatured ? " featured" : ""}`;
      card.innerHTML = `
        <div class="try-thumb">
          ${this.buildPreviewHTML(tpl)}
          <div class="try-card-overlay">Use template</div>
          <span class="try-zoom-badge" title="Open template">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
        </div>
        <div class="try-name">${tpl.name}</div>
        <div class="try-dim">${dim}</div>
      `;
      card.addEventListener("click", () => {
        onPick(tpl);
      });
      containerEl.appendChild(card);
    });
  },

  renderGrid(containerEl, onPick) {
    if (!containerEl) return;
    const parent = containerEl.parentElement;
    if (!parent) return;

    // Create Web / Google template search box once above the category filter bar
    let webBox = parent.querySelector(".tpl-web-search");
    if (!webBox) {
      webBox = document.createElement("div");
      webBox.className = "tpl-web-search";
      webBox.style.cssText =
        "margin:8px 0 10px;padding:8px;border-radius:10px;border:1px solid #cbd5e1;background:#f8fafc;";
      webBox.innerHTML = `
        <div style="font-size:11px;font-weight:700;color:#334155;margin-bottom:6px;display:flex;align-items:center;justify-content:space-between;">
          <span>Search Google / Web Templates</span>
          <span class="tpl-web-badge" style="font-size:9px;padding:1px 6px;border-radius:999px;background:#e0e7ff;color:#3730a3;">WEB</span>
        </div>
        <div style="display:flex;gap:5px;">
          <input type="text" class="tpl-web-input" placeholder="e.g. poster, flyer, or paste image URL..." style="flex:1;min-width:0;padding:6px 8px;border-radius:7px;border:1px solid #cbd5e1;font-size:11px;outline:none;background:#fff;color:#0f172a;" />
          <button type="button" class="tpl-web-btn" style="padding:6px 10px;border-radius:7px;border:none;background:#6366f1;color:#fff;font-size:11px;font-weight:600;cursor:pointer;white-space:nowrap;">Search</button>
        </div>
        <div class="tpl-web-status" style="font-size:10px;color:#64748b;margin-top:5px;display:none;"></div>
        <div class="tpl-web-results" style="display:none;grid-template-columns:repeat(2,1fr);gap:6px;margin-top:8px;"></div>
      `;
      parent.insertBefore(webBox, containerEl);

      const input = webBox.querySelector(".tpl-web-input");
      const btn = webBox.querySelector(".tpl-web-btn");
      const status = webBox.querySelector(".tpl-web-status");
      const resultsEl = webBox.querySelector(".tpl-web-results");
      const badgeEl = webBox.querySelector(".tpl-web-badge");

      const runWebSearch = async () => {
        const q = (input.value || "").trim();
        if (!q) {
          resultsEl.style.display = "none";
          status.style.display = "none";
          return;
        }
        // If user pasted a direct image URL, load it straight onto the canvas
        if (/^https?:\/\//i.test(q)) {
          status.style.display = "block";
          status.textContent = "Loading image URL onto canvas...";
          onPick({
            isWebImage: true,
            id: "url-" + Date.now(),
            name: "Web Image",
            url: q,
            thumbnail: q,
            width: 1080,
            height: 1080,
          });
          return;
        }

        status.style.display = "block";
        status.textContent = "Searching web templates...";
        resultsEl.style.display = "none";
        resultsEl.innerHTML = "";
        btn.disabled = true;

        try {
          const res = await fetch(`/api/templates/web?q=${encodeURIComponent(q)}`);
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Search failed");
          const items = data.results || [];
          badgeEl.textContent = data.source === "google" ? "GOOGLE" : "WEB";
          if (items.length === 0) {
            status.textContent = "No templates found for that search.";
            return;
          }
          status.textContent = `Found ${items.length} results (${data.source === "google" ? "Google" : "Web"}). Click to use.`;
          resultsEl.style.display = "grid";
          items.forEach((item) => {
            const card = document.createElement("button");
            card.type = "button";
            card.className = "template-card";
            card.style.cssText = "padding:4px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer;text-align:left;overflow:hidden;";
            const thumbSrc = `/api/templates/proxy-image?url=${encodeURIComponent(item.thumbnail || item.url)}`;
            const safeTitle = String(item.title || q).replace(/</g, "&lt;").replace(/"/g, "&quot;");
            card.innerHTML = `
              <div style="width:100%;aspect-ratio:4/3;border-radius:5px;overflow:hidden;background:#e2e8f0;">
                <img src="${thumbSrc}" alt="${safeTitle}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;" />
              </div>
              <div style="font-size:10px;color:#1e293b;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${safeTitle}</div>
            `;
            card.addEventListener("click", () => {
              onPick({
                isWebImage: true,
                id: item.id,
                name: item.title || q,
                url: item.url,
                thumbnail: item.thumbnail,
                width: item.width || 1080,
                height: item.height || 1080,
              });
            });
            resultsEl.appendChild(card);
          });
        } catch (err) {
          status.textContent = err.message || "Search failed. Try again.";
        } finally {
          btn.disabled = false;
        }
      };

      btn.addEventListener("click", runWebSearch);
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runWebSearch();
        }
      });
    }

    // Create category filter bar once above the grid
    let filterBar = parent.querySelector(".tpl-cat-bar");
    if (!filterBar) {
      filterBar = document.createElement("div");
      filterBar.className = "tpl-cat-bar";
      filterBar.style.cssText =
        "display:flex;flex-wrap:wrap;gap:5px;margin:8px 0 10px;padding-bottom:6px;border-bottom:1px solid #e2e8f0;";
      parent.insertBefore(filterBar, containerEl);
    }

    let loadMoreBtn = parent.querySelector(".tpl-load-more");
    if (!loadMoreBtn) {
      loadMoreBtn = document.createElement("button");
      loadMoreBtn.type = "button";
      loadMoreBtn.className = "tpl-load-more";
      loadMoreBtn.style.cssText =
        "width:100%;margin:10px 0 4px;padding:8px 10px;border-radius:8px;border:1px solid #cbd5e1;background:#f8fafc;color:#1e293b;font-size:12px;font-weight:600;cursor:pointer;";
      containerEl.insertAdjacentElement("afterend", loadMoreBtn);
    }

    let activeCat = this._activeCat || "all";
    let visibleCount = 30;
    const self = this;

    const selectCard = (el) => {
      containerEl.querySelectorAll(".template-card").forEach((c) => c.classList.remove("selected"));
      el.classList.add("selected");
    };

    const drawList = () => {
      containerEl.innerHTML = "";
      const filtered =
        activeCat === "all"
          ? self.list
          : self.list.filter((t) => (t.category || "social") === activeCat);

      filtered.slice(0, visibleCount).forEach((tpl) => {
        const card = document.createElement("button");
        card.type = "button";
        card.className = "template-card";
        card.innerHTML = `
          <div class="thumb" style="padding:0;overflow:hidden;">${self.buildPreviewHTML(tpl)}</div>
          <div class="name">${tpl.name}</div>
        `;
        card.addEventListener("click", () => {
          selectCard(card);
          onPick(tpl);
        });
        containerEl.appendChild(card);
      });

      // Always offer a truly blank canvas too
      const blank = document.createElement("button");
      blank.type = "button";
      blank.className = "template-card";
      blank.innerHTML = `<div class="thumb"><div class="mock-blank" style="width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-size:28px;color:#64748b;background:#f8fafc;">+</div></div><div class="name">Blank Canvas</div>`;
      blank.addEventListener("click", () => {
        selectCard(blank);
        onPick({
          id: "blank",
          name: "Blank Canvas",
          width: 1080,
          height: 1080,
          canvasJSON: { version: "5.3.0", objects: [], background: "#ffffff" },
        });
      });
      containerEl.appendChild(blank);

      const remaining = filtered.length - visibleCount;
      if (remaining > 0) {
        loadMoreBtn.style.display = "block";
        loadMoreBtn.textContent = `Load more (${remaining} left)`;
      } else {
        loadMoreBtn.style.display = "none";
      }
    };

    const drawTabs = () => {
      filterBar.innerHTML = "";
      self.categories.forEach((c) => {
        const count =
          c.id === "all"
            ? self.list.length
            : self.list.filter((t) => (t.category || "social") === c.id).length;
        const btn = document.createElement("button");
        btn.type = "button";
        const isActive = c.id === activeCat;
        btn.textContent = `${c.label} (${count})`;
        btn.style.cssText = `padding:4px 8px;border-radius:999px;font-size:11px;font-weight:600;cursor:pointer;border:1px solid ${
          isActive ? "#6366f1" : "#cbd5e1"
        };background:${isActive ? "#6366f1" : "#ffffff"};color:${
          isActive ? "#ffffff" : "#334155"
        };`;
        btn.addEventListener("click", () => {
          activeCat = c.id;
          self._activeCat = activeCat;
          visibleCount = 30;
          drawTabs();
          drawList();
        });
        filterBar.appendChild(btn);
      });
    };

    loadMoreBtn.onclick = () => {
      visibleCount += 30;
      drawList();
    };

    drawTabs();
    drawList();
  },
};
