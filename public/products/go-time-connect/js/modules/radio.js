// Go Time Connect - Radio Module
// Future RTG crew communication integration.

export const Radio = {
  channel: null,
  transmitting: false,

  join(channelName) {
    const name = String(channelName || "").trim();

    if (!name) {
      throw new Error("Channel name is required.");
    }

    this.channel = name;
    this.transmitting = false;

    return {
      channel: this.channel,
      connected: false,
      mode: "demo"
    };
  },

  leave() {
    this.channel = null;
    this.transmitting = false;
  },

  startTransmit() {
    if (!this.channel) {
      throw new Error("Join a channel first.");
    }

    // UI state only. No audio is transmitted.
    this.transmitting = true;
    return this.transmitting;
  },

  stopTransmit() {
    this.transmitting = false;
    return this.transmitting;
  },

  getStatus() {
    return {
      channel: this.channel,
      transmitting: this.transmitting,
      audioConnected: false
    };
  }
};
