// pages.js
// Manages the multi-page side of a project: the list of pages,
// switching between them, adding/removing pages, and keeping the
// in-memory "pages" array in sync with whatever is on the Fabric
// canvas right now.

const Pages = {
  pages: [],       // [{ id, name, canvasJSON }]
  currentIndex: 0,

  setPages(pages) {
    this.pages = pages && pages.length ? pages : [this._blankPage("Page 1")];
    this.currentIndex = 0;
  },

  _blankPage(name, width, height) {
    return {
      id: "page-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7),
      name,
      width: width || 1080,
      height: height || 1080,
      canvasJSON: { version: "5.3.0", objects: [], background: "#ffffff" },
    };
  },

  current() {
    return this.pages[this.currentIndex];
  },

  // Persist whatever is currently shown on the Fabric canvas into
  // the current page's stored JSON, before we switch away from it.
  captureCurrentCanvas(canvas) {
    if (!this.pages[this.currentIndex]) return;
    this.pages[this.currentIndex].canvasJSON = canvas.toJSON();
  },

  addPage(canvas) {
    this.captureCurrentCanvas(canvas);
    const ref = this.pages[this.currentIndex] || {};
    this.pages.push(this._blankPage(`Page ${this.pages.length + 1}`, ref.width, ref.height));
    this.currentIndex = this.pages.length - 1;
  },

  deletePage(canvas, index) {
    if (this.pages.length <= 1) return; // always keep at least one page
    this.pages.splice(index, 1);
    if (this.currentIndex >= this.pages.length) {
      this.currentIndex = this.pages.length - 1;
    }
  },

  switchTo(canvas, index, onLoaded) {
    this.captureCurrentCanvas(canvas);
    this.currentIndex = index;
    const page = this.pages[index];
    canvas.loadFromJSON(page.canvasJSON, () => {
      canvas.renderAll();
      if (onLoaded) onLoaded();
    });
  },

  renderTabs(containerEl, canvas, onSwitch) {
    containerEl.innerHTML = "";
    this.pages.forEach((page, i) => {
      const tab = document.createElement("div");
      tab.className = "page-tab" + (i === this.currentIndex ? " active" : "");
      tab.textContent = page.name;
      tab.addEventListener("click", () => {
        this.switchTo(canvas, i, () => {
          this.renderTabs(containerEl, canvas, onSwitch);
          onSwitch();
        });
      });
      // double click to delete (quick affordance, confirm first)
      tab.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        if (this.pages.length > 1 && confirm(`Delete "${page.name}"?`)) {
          this.deletePage(canvas, i);
          this.switchTo(canvas, this.currentIndex, () => {
            this.renderTabs(containerEl, canvas, onSwitch);
            onSwitch();
          });
        }
      });
      containerEl.appendChild(tab);
    });

    const addTab = document.createElement("div");
    addTab.className = "page-tab add";
    addTab.textContent = "+ Page";
    addTab.addEventListener("click", () => {
      this.addPage(canvas);
      this.switchTo(canvas, this.currentIndex, () => {
        this.renderTabs(containerEl, canvas, onSwitch);
        onSwitch();
      });
    });
    containerEl.appendChild(addTab);
  },
};
