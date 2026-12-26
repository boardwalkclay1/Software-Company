// Go Time Connect - Calls Module
// WebRTC connection preparation, not a complete calling service.

export const Calls = {
  peer: null,
  stream: null,

  async prepareMicrophone() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(
        "Microphone access requires a supported secure browser context."
      );
    }

    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: false
    });

    return this.stream;
  },

  createPeerConnection(options = {}) {
    if (typeof RTCPeerConnection === "undefined") {
      throw new Error("WebRTC is not supported in this browser.");
    }

    this.peer = new RTCPeerConnection({
      iceServers: options.iceServers || []
    });

    if (this.stream) {
      this.stream.getAudioTracks().forEach(track => {
        this.peer.addTrack(track, this.stream);
      });
    }

    return this.peer;
  },

  setMuted(muted) {
    if (!this.stream) return;

    this.stream.getAudioTracks().forEach(track => {
      track.enabled = !muted;
    });
  },

  end() {
    if (this.peer) {
      this.peer.close();
      this.peer = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
  },

  getStatus() {
    return {
      connected: this.peer?.connectionState === "connected",
      microphoneReady: Boolean(this.stream),
      signalingConfigured: false
    };
  }
};
