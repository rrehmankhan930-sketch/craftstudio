# DesignStudio — a Canva-like Web Editor

Templates, layers, multi-page designs, aur **real-time collaboration** ke sath
ek web-based design editor (Node.js/Express + Socket.io backend, Fabric.js
canvas frontend).

## Features (MVP)

- 🎨 **Drag-drop canvas editor** — text, rectangles, circles, lines, images
- 📑 **Multi-page designs** — ek project mein kai pages/slides, tabs se switch
- 🗂 **Layers panel** — reorder (bring forward/send backward), show/hide, delete
- 🖼 **Templates** — Social Media Post, Event Poster, Presentation Slide, Blank
- 👥 **Real-time collaboration** — do ya zyada log same project khol kar saath
  edit kar sakte hain; changes live sync hoti hain (Socket.io ke zariye)
- 💾 **Save/Load projects** — JSON-file based storage (koi database install
  nahi karna padta)
- ⬇️ **Export to PNG** (2x resolution)
- ↩️ Undo / Redo

## Setup

1. Node.js 18+ install hona chahiye.
2. Project root mein dependencies install karein:
   ```bash
   npm install
   ```
3. Server start karein:
   ```bash
   npm start
   ```
4. Browser mein kholein: **http://localhost:4000**

Do alag browser tabs (ya do alag devices) mein same project kholein to
real-time collaboration test kar sakte hain — ek tab mein change karein,
doosre mein live dikhega.

## Project Structure

```
canva-clone/
├── package.json
├── backend/
│   ├── server.js          # Express + Socket.io server, REST API
│   └── templates.json     # Preset design templates (Fabric.js JSON)
├── data/
│   └── projects.json      # Saved projects (auto-created on first run)
└── public/                # Frontend (served statically)
    ├── index.html
    ├── css/style.css
    └── js/
        ├── app.js          # Main controller — ties everything together
        ├── templates.js    # Template grid rendering
        ├── pages.js        # Multi-page management
        ├── layers.js       # Layers panel
        ├── collaboration.js# Socket.io real-time sync
        └── export.js       # PNG export
```

## How it works (short version)

- Har design ek **project** hai, jisme ek ya zyada **pages** hain. Har page
  apna Fabric.js canvas JSON rakhta hai (shapes, text, images — sab kuch).
- **Save** button se poora project backend ko PUT request ke zariye bhej kar
  `data/projects.json` mein save ho jata hai.
- **Collaboration**: jab bhi koi object add/move/resize/delete hota hai,
  canvas ka poora JSON Socket.io se baaki connected clients ko bhej diya
  jata hai (jo same project room mein hain), aur wo apna canvas us JSON se
  reload kar lete hain.

## Aage kya improve ho sakta hai (roadmap)

Ye ek solid **foundation/MVP** hai. Asal Canva jitna feature-rich banane ke
liye ye add kiya ja sakta hai:

- **User accounts/login** (abhi koi auth nahi hai — har koi sab projects dekh
  sakta hai)
- **Granular collaboration** — poora canvas JSON bhejne ki bajaye sirf changed
  object bhejna (bandwidth kam hoga, bade designs ke liye zaroori)
- **Live cursors** — collaboration.js mein `cursor:move` event already backend
  mein hai, frontend pe cursor dikhana baaki hai
- **Stock images/icons library**, font library (Google Fonts), gradients
- **Proper database** (SQLite/MongoDB) instead of single JSON file — bohot
  saare projects ke sath JSON file slow ho sakti hai
- **Image filters/effects** (Fabric.js ke image filters use karke)
- **Export to PDF**, multiple formats
- **Mobile-responsive editor UI**
- **Drag-and-drop layer reordering** (abhi sirf up/down buttons hain)

Agar in mein se koi feature chahiye, bata dijiye ga — agle phase mein add kar
denge.
