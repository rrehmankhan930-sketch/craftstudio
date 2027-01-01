/**
 * Canva-clone backend
 * ---------------------------------------------------------
 * - Serves the frontend (public/)
 * - REST API to create/list/load/save design "projects"
 *   (stored as plain JSON files, no DB setup required)
 * - Socket.io powers real-time collaboration: everyone
 *   viewing the same project id is put in a "room" and
 *   canvas changes are broadcast to everyone else in it.
 */

const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const { v4: uuidv4 } = require("uuid");

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const PORT = process.env.PORT || 4000;
const DATA_DIR = path.join(__dirname, "..", "data");
const PROJECTS_FILE = path.join(DATA_DIR, "projects.json");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const SESSIONS_FILE = path.join(DATA_DIR, "sessions.json");
const PUBLIC_DIR = path.join(__dirname, "..", "public");

// ---------- tiny JSON-file "database" ----------

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(PROJECTS_FILE)) {
    fs.writeFileSync(PROJECTS_FILE, JSON.stringify({ projects: {} }, null, 2));
  }
}

function readDB() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(PROJECTS_FILE, "utf-8"));
}

function writeDB(db) {
  fs.writeFileSync(PROJECTS_FILE, JSON.stringify(db, null, 2));
}

function blankPage() {
  return {
    id: uuidv4(),
    name: "Page 1",
    width: 1080,
    height: 1080,
    // Fabric.js canvas JSON representation. Empty canvas to start.
    canvasJSON: { version: "5.3.0", objects: [], background: "#ffffff" },
  };
}


// ---------- auth & per-user isolation helpers ----------

const USER_COOKIE = "cs_uid";
const SESSION_COOKIE = "cs_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function ensureAuthFiles() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(USERS_FILE)) {
    fs.writeFileSync(USERS_FILE, JSON.stringify({ users: {} }, null, 2));
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify({ sessions: {} }, null, 2));
  }
}

function readUsersDB() {
  ensureAuthFiles();
  return JSON.parse(fs.readFileSync(USERS_FILE, "utf-8"));
}

function writeUsersDB(db) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(db, null, 2));
}

function readSessionsDB() {
  ensureAuthFiles();
  return JSON.parse(fs.readFileSync(SESSIONS_FILE, "utf-8"));
}

function writeSessionsDB(db) {
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(db, null, 2));
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function getAuthenticatedUser(cookieHeader) {
  const cookies = parseCookies(cookieHeader);
  const token = cookies[SESSION_COOKIE];
  if (!token || typeof token !== "string") return null;
  const sessionsDB = readSessionsDB();
  const sess = sessionsDB.sessions[token];
  if (!sess || !sess.userId) return null;
  const usersDB = readUsersDB();
  const user = usersDB.users[sess.userId];
  return user || null;
}

function createSession(userId, res) {
  const token = crypto.randomBytes(32).toString("hex");
  const sessionsDB = readSessionsDB();
  sessionsDB.sessions[token] = { userId, createdAt: new Date().toISOString() };
  writeSessionsDB(sessionsDB);
  res.setHeader("Set-Cookie", [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`,
    `${USER_COOKIE}=${encodeURIComponent(userId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`,
  ]);
  return token;
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  cookieHeader.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    if (key) out[key] = val;
  });
  return out;
}

function sanitizeUserId(val) {
  if (typeof val !== "string") return "";
  const cleaned = val.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned.length >= 6 && cleaned.length <= 128 ? cleaned : "";
}

function resolveUserIdFromReq(req) {
  const authUser = getAuthenticatedUser(req.headers.cookie);
  if (authUser) return { userId: authUser.id, authUser, isNew: false };
  const headerId = sanitizeUserId(req.headers["x-user-id"]);
  if (headerId) return { userId: headerId, authUser: null, isNew: false };
  const cookies = parseCookies(req.headers.cookie);
  const cookieId = sanitizeUserId(cookies[USER_COOKIE]);
  if (cookieId) return { userId: cookieId, authUser: null, isNew: false };
  return { userId: uuidv4(), authUser: null, isNew: true };
}

function resolveUserIdFromSocket(socket) {
  const authUser = getAuthenticatedUser(socket.handshake.headers.cookie);
  if (authUser) return authUser.id;
  const authId = sanitizeUserId(socket.handshake.auth && socket.handshake.auth.userId);
  if (authId) return authId;
  const headerId = sanitizeUserId(socket.handshake.headers["x-user-id"]);
  if (headerId) return headerId;
  const cookies = parseCookies(socket.handshake.headers.cookie);
  return sanitizeUserId(cookies[USER_COOKIE]);
}

// ---------- middleware ----------

app.use(cors());
app.use(express.json({ limit: "15mb" })); // designs can carry embedded images
app.use((req, res, next) => {
  const { userId, authUser, isNew } = resolveUserIdFromReq(req);
  req.userId = userId;
  req.authUser = authUser;
  if (isNew) {
    res.setHeader(
      "Set-Cookie",
      `${USER_COOKIE}=${encodeURIComponent(userId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`
    );
  }
  next();
});
app.use(express.static(PUBLIC_DIR));

// ---------- REST API ----------

// Current user identity (authenticated or isolated guest)
app.get("/api/me", (req, res) => {
  res.json({
    userId: req.userId,
    authenticated: Boolean(req.authUser),
    user: publicUser(req.authUser),
  });
});

// Sign up new account
app.post("/api/auth/signup", (req, res) => {
  const { name, email, password } = req.body || {};
  const cleanName = typeof name === "string" ? name.trim() : "";
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanPass = typeof password === "string" ? password : "";

  if (cleanName.length < 2) {
    return res.status(400).json({ error: "Please enter your full name (min 2 characters)." });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (cleanPass.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }

  const usersDB = readUsersDB();
  const exists = Object.values(usersDB.users).find((u) => u.email === cleanEmail);
  if (exists) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  const id = uuidv4();
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = hashPassword(cleanPass, salt);
  const user = {
    id,
    name: cleanName,
    email: cleanEmail,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  usersDB.users[id] = user;
  writeUsersDB(usersDB);

  createSession(id, res);
  res.status(201).json({ user: publicUser(user) });
});

// Login to existing account
app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const cleanPass = typeof password === "string" ? password : "";

  if (!cleanEmail || !cleanPass) {
    return res.status(400).json({ error: "Please enter both email and password." });
  }

  const usersDB = readUsersDB();
  const user = Object.values(usersDB.users).find((u) => u.email === cleanEmail);
  if (!user || !verifyPassword(cleanPass, user.salt, user.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  createSession(user.id, res);
  res.json({ user: publicUser(user) });
});

// Logout current session
app.post("/api/auth/logout", (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (token) {
    const sessionsDB = readSessionsDB();
    if (sessionsDB.sessions[token]) {
      delete sessionsDB.sessions[token];
      writeSessionsDB(sessionsDB);
    }
  }
  const newGuestId = uuidv4();
  res.setHeader("Set-Cookie", [
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
    `${USER_COOKIE}=${encodeURIComponent(newGuestId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000`,
  ]);
  res.json({ ok: true });
});

// List only the current user's projects (strict per-user isolation)
app.get("/api/projects", (req, res) => {
  const db = readDB();
  const list = Object.values(db.projects)
    .filter((p) => p.ownerId === req.userId)
    .map((p) => ({
      id: p.id,
      name: p.name,
      updatedAt: p.updatedAt,
      pageCount: p.pages.length,
    }));
  list.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  res.json(list);
});

// Create a new project owned by the current user, optionally from a template
app.post("/api/projects", (req, res) => {
  const db = readDB();
  const id = uuidv4();
  const { name, templateId } = req.body || {};

  let pages = [blankPage()];
  if (templateId) {
    const templates = loadTemplatesCached();
    const tpl = templates.find((t) => t.id === templateId);
    if (tpl) {
      pages = [
        {
          id: uuidv4(),
          name: "Page 1",
          width: tpl.width,
          height: tpl.height,
          canvasJSON: tpl.canvasJSON,
        },
      ];
    }
  }

  const project = {
    id,
    ownerId: req.userId,
    name: name || "Untitled Design",
    pages,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.projects[id] = project;
  writeDB(db);
  res.json(project);
});

// Get one project (only if owned by the current user)
app.get("/api/projects/:id", (req, res) => {
  const db = readDB();
  const project = db.projects[req.params.id];
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (project.ownerId !== req.userId) {
    return res.status(403).json({ error: "Access denied" });
  }
  res.json(project);
});

// Save/update a project (only if owned by the current user)
app.put("/api/projects/:id", (req, res) => {
  const db = readDB();
  const project = db.projects[req.params.id];
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (project.ownerId !== req.userId) {
    return res.status(403).json({ error: "Access denied" });
  }

  const { name, pages } = req.body || {};
  if (name) project.name = name;
  if (pages) project.pages = pages;
  project.updatedAt = new Date().toISOString();

  db.projects[req.params.id] = project;
  writeDB(db);
  res.json(project);
});

// Delete a project (only if owned by the current user)
app.delete("/api/projects/:id", (req, res) => {
  const db = readDB();
  const project = db.projects[req.params.id];
  if (!project) return res.status(404).json({ error: "Project not found" });
  if (project.ownerId !== req.userId) {
    return res.status(403).json({ error: "Access denied" });
  }
  delete db.projects[req.params.id];
  writeDB(db);
  res.json({ ok: true });
});

let _tplCache = { mtime: 0, list: [] };
function loadTemplatesCached() {
  const templatesPath = path.join(__dirname, "templates.json");
  if (!fs.existsSync(templatesPath)) return [];
  const stat = fs.statSync(templatesPath);
  if (_tplCache.mtime !== stat.mtimeMs) {
    _tplCache = {
      mtime: stat.mtimeMs,
      list: JSON.parse(fs.readFileSync(templatesPath, "utf-8")),
    };
  }
  return _tplCache.list;
}

// List available templates
app.get("/api/templates", (req, res) => {
  const templates = loadTemplatesCached();
  // Don't send full canvasJSON in the list view, just metadata + preview
  res.json(
    templates.map((t) => ({
      id: t.id,
      name: t.name,
      category: t.category || "social",
      width: t.width,
      height: t.height,
      preview: t.preview || null,
    }))
  );
});

// Search templates / design images from Google Custom Search (if configured) or Openverse Web API
app.get("/api/templates/web", async (req, res) => {
  const q = String(req.query.q || "").trim();
  if (!q) {
    return res.status(400).json({ error: "Please enter a search query." });
  }

  const gKey = process.env.GOOGLE_API_KEY;
  const gCx = process.env.GOOGLE_CSE_ID;

  // 1) Try Google Custom Search JSON API when credentials are provided
  if (gKey && gCx) {
    try {
      const url = new URL("https://www.googleapis.com/customsearch/v1");
      url.searchParams.set("key", gKey);
      url.searchParams.set("cx", gCx);
      url.searchParams.set("searchType", "image");
      url.searchParams.set("num", "10");
      url.searchParams.set("safe", "active");
      url.searchParams.set("q", q);
      const r = await fetch(url.toString());
      if (r.ok) {
        const data = await r.json();
        const items = (data.items || []).map((item, idx) => ({
          id: `google-${idx}-${Date.now()}`,
          title: item.title || q,
          thumbnail: (item.image && item.image.thumbnailLink) || item.link,
          url: item.link,
          width: (item.image && item.image.width) || 1080,
          height: (item.image && item.image.height) || 1080,
          source: "google",
        }));
        return res.json({ source: "google", query: q, results: items });
      }
    } catch (err) {
      console.error("Google CSE error:", err.message);
    }
  }

  // 2) Fallback: Openverse public image API (no key required)
  try {
    const url = new URL("https://api.openverse.org/v1/images/");
    url.searchParams.set("q", q);
    url.searchParams.set("page_size", "12");
    const r = await fetch(url.toString(), {
      headers: { "User-Agent": "CraftStudio/1.0" },
    });
    if (!r.ok) {
      return res.status(502).json({ error: "Web search service returned an error." });
    }
    const data = await r.json();
    const items = (data.results || []).map((item) => ({
      id: `web-${item.id}`,
      title: item.title || q,
      thumbnail: item.thumbnail || item.url,
      url: item.url,
      width: item.width || 1080,
      height: item.height || 1080,
      source: "web",
    }));
    return res.json({ source: "web", query: q, results: items });
  } catch (err) {
    console.error("Openverse search error:", err.message);
    return res.status(502).json({ error: "Could not reach web image search." });
  }
});

// Proxy external images so Fabric.js canvas can load & export without CORS errors
app.get("/api/templates/proxy-image", async (req, res) => {
  const rawUrl = String(req.query.url || "").trim();
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: "Invalid image URL." });
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return res.status(400).json({ error: "Only http/https URLs are allowed." });
  }
  try {
    const r = await fetch(parsed.toString(), {
      headers: { "User-Agent": "CraftStudio/1.0" },
    });
    if (!r.ok) return res.status(502).json({ error: "Failed to fetch image." });
    const ct = r.headers.get("content-type") || "image/jpeg";
    if (!ct.startsWith("image/")) {
      return res.status(400).json({ error: "URL did not return an image." });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", ct);
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.setHeader("Access-Control-Allow-Origin", "*");
    return res.send(buf);
  } catch (err) {
    console.error("Image proxy error:", err.message);
    return res.status(502).json({ error: "Could not load external image." });
  }
});

// Get one full template (including canvasJSON)
app.get("/api/templates/:id", (req, res) => {
  const templates = loadTemplatesCached();
  const tpl = templates.find((t) => t.id === req.params.id);
  if (!tpl) return res.status(404).json({ error: "Template not found" });
  res.json(tpl);
});

// ---------- Real-time collaboration (Socket.io) ----------
//
// Each connected client joins a room named after the project id.
// When one client edits the canvas, it emits "canvas:update" with
// the page id + new canvas JSON; we relay that to everyone else
// in the same room so their view stays in sync.

io.on("connection", (socket) => {
  let currentProjectId = null;
  const socketUserId = resolveUserIdFromSocket(socket);

  socket.on("project:join", ({ projectId, userName }) => {
    const db = readDB();
    const project = db.projects[projectId];
    if (!project || !socketUserId || project.ownerId !== socketUserId) {
      socket.emit("project:error", { error: "Access denied" });
      return;
    }
    currentProjectId = projectId;
    socket.join(projectId);
    socket.to(projectId).emit("presence:joined", {
      userName: userName || "Someone",
      socketId: socket.id,
    });

    // Tell the newly joined client who else is already here
    const room = io.sockets.adapter.rooms.get(projectId) || new Set();
    const others = [...room].filter((id) => id !== socket.id);
    socket.emit("presence:list", { count: others.length });
  });

  socket.on("canvas:update", ({ projectId, pageId, canvasJSON, userName }) => {
    if (!currentProjectId || currentProjectId !== projectId) return;
    socket.to(projectId).emit("canvas:update", { pageId, canvasJSON, userName });
  });

  socket.on("cursor:move", ({ projectId, x, y, userName, color }) => {
    if (!currentProjectId || currentProjectId !== projectId) return;
    socket.to(projectId).emit("cursor:move", {
      socketId: socket.id,
      x,
      y,
      userName,
      color,
    });
  });

  socket.on("disconnect", () => {
    if (currentProjectId) {
      socket.to(currentProjectId).emit("presence:left", { socketId: socket.id });
    }
  });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`CraftStudio server running at http://localhost:${PORT}`);
  });
}
module.exports = app;
