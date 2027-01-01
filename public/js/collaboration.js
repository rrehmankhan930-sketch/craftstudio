// collaboration.js
// Connects to the backend's Socket.io server and keeps everyone
// viewing the same project in sync. Each edit on this client's
// canvas is broadcast; edits from other clients are applied here
// with a guard flag so we don't bounce them straight back.

const Collaboration = {
  socket: null,
  applyingRemoteChange: false,
  peerCount: 0,
  userName: "Guest-" + Math.floor(Math.random() * 1000),

  connect(projectId, { onRemoteUpdate, onPresenceChange }) {
    this.socket = io();
    this.projectId = projectId;

    this.socket.on("connect", () => {
      this.socket.emit("project:join", { projectId, userName: this.userName });
    });

    this.socket.on("presence:list", ({ count }) => {
      this.peerCount = count;
      onPresenceChange(this.peerCount);
    });

    this.socket.on("presence:joined", () => {
      this.peerCount += 1;
      onPresenceChange(this.peerCount);
    });

    this.socket.on("presence:left", () => {
      this.peerCount = Math.max(0, this.peerCount - 1);
      onPresenceChange(this.peerCount);
    });

    this.socket.on("canvas:update", ({ pageId, canvasJSON }) => {
      onRemoteUpdate(pageId, canvasJSON);
    });
  },

  // Call this whenever the local canvas changes and should be shared.
  broadcastChange(pageId, canvasJSON) {
    if (!this.socket || this.applyingRemoteChange) return;
    this.socket.emit("canvas:update", {
      projectId: this.projectId,
      pageId,
      canvasJSON,
      userName: this.userName,
    });
  },
};
