// Go Time Connect - Messaging Module

export const Messaging = {
  getMessages(data, contactId) {
    return data.messages[contactId] || [];
  },

  send(data, contactId, text) {
    const messageText = String(text || "").trim();

    if (!messageText) {
      throw new Error("Message cannot be empty.");
    }

    if (messageText.length > 2000) {
      throw new Error("Message is too long.");
    }

    if (!data.contacts.some(contact => contact.id === contactId)) {
      throw new Error("Contact not found.");
    }

    if (!data.messages[contactId]) {
      data.messages[contactId] = [];
    }

    const message = {
      id: crypto.randomUUID(),
      text: messageText,
      mine: true,
      time: Date.now(),
      status: "local-only"
    };

    data.messages[contactId].push(message);
    return message;
  },

  latest(data, contactId) {
    const messages = this.getMessages(data, contactId);
    return messages[messages.length - 1] || null;
  },

  formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  }
};
