// layers.js
// Renders the right-hand "Layers" panel from the Fabric canvas's
// current objects, and wires up select / show-hide / reorder / delete.

const Layers = {
  render(containerEl, canvas) {
    containerEl.innerHTML = "";
    const objects = canvas.getObjects();

    // Show topmost object first (how most design tools order layers)
    [...objects].reverse().forEach((obj, reversedIndex) => {
      const realIndex = objects.length - 1 - reversedIndex;
      const row = document.createElement("div");
      row.className = "layer-row" + (canvas.getActiveObject() === obj ? " selected" : "");

      const label = this._labelFor(obj);
      row.innerHTML = `
        <span class="layer-name">${label}</span>
        <button data-action="up" title="Bring forward">▲</button>
        <button data-action="down" title="Send backward">▼</button>
        <button data-action="toggle" title="Show/hide">${obj.visible === false ? "🚫" : "👁"}</button>
        <button data-action="delete" title="Delete">✕</button>
      `;

      row.querySelector(".layer-name").addEventListener("click", () => {
        canvas.setActiveObject(obj);
        canvas.renderAll();
        this.render(containerEl, canvas);
      });

      row.querySelector('[data-action="up"]').addEventListener("click", (e) => {
        e.stopPropagation();
        obj.bringForward();
        canvas.renderAll();
        this.render(containerEl, canvas);
      });

      row.querySelector('[data-action="down"]').addEventListener("click", (e) => {
        e.stopPropagation();
        obj.sendBackwards();
        canvas.renderAll();
        this.render(containerEl, canvas);
      });

      row.querySelector('[data-action="toggle"]').addEventListener("click", (e) => {
        e.stopPropagation();
        obj.visible = obj.visible === false ? true : false;
        canvas.renderAll();
        this.render(containerEl, canvas);
      });

      row.querySelector('[data-action="delete"]').addEventListener("click", (e) => {
        e.stopPropagation();
        canvas.remove(obj);
        canvas.renderAll();
        this.render(containerEl, canvas);
      });

      containerEl.appendChild(row);
    });

    if (objects.length === 0) {
      containerEl.innerHTML = `<p class="hint">No layers yet. Add text, a shape or an image from the toolbar.</p>`;
    }
  },

  _labelFor(obj) {
    if (obj.type === "textbox" || obj.type === "text") {
      return "Text: " + (obj.text || "").slice(0, 18);
    }
    if (obj.type === "image") return "Image";
    if (obj.type === "rect") return "Rectangle";
    if (obj.type === "circle") return "Circle";
    if (obj.type === "line") return "Line";
    return obj.type || "Object";
  },
};
