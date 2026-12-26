// Go Time Connect - Contacts Module

export const Contacts = {
  all(data) {
    return data.contacts;
  },

  find(data, id) {
    return data.contacts.find(contact => contact.id === id) || null;
  },

  search(data, query) {
    const text = String(query || "").trim().toLowerCase();

    return data.contacts.filter(contact =>
      contact.name.toLowerCase().includes(text) ||
      contact.handle.toLowerCase().includes(text)
    );
  },

  add(data, name, username) {
    const cleanName = String(name || "").trim();
    const handle = String(username || "")
      .trim()
      .replace(/^@/, "")
      .toLowerCase();

    if (!cleanName || cleanName.length > 40) {
      throw new Error("Contact name must be 1-40 characters.");
    }

    if (!/^[a-z0-9_.-]{2,40}$/.test(handle)) {
      throw new Error("Invalid username.");
    }

    if (data.contacts.some(contact => contact.handle === handle)) {
      throw new Error("Username already exists in contacts.");
    }

    const contact = {
      id: crypto.randomUUID(),
      name: cleanName,
      handle
    };

    data.contacts.push(contact);
    data.messages[contact.id] = [];

    return contact;
  },

  remove(data, id) {
    const index = data.contacts.findIndex(contact => contact.id === id);

    if (index === -1) return false;

    data.contacts.splice(index, 1);
    delete data.messages[id];

    return true;
  }
};
