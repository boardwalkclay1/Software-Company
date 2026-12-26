/* Go Time Connect
   Version 1: Local demo application
   No server, authentication, or WebRTC connected yet.
*/

(() => {
  "use strict";

  const STORAGE_KEY = "gotime_connect_demo_v1";

  const $ = id => document.getElementById(id);

  const initialData = () => ({
    profile: { name: "My Account" },
    contacts: [
      { id: "demo-1", name: "Demo Contact", handle: "demo" }
    ],
    messages: {
      "demo-1": [
        {
          id: "welcome",
          text: "Welcome to Go Time Connect! This is a demo conversation.",
          mine: false,
          time: Date.now()
        }
      ]
    }
  });

  function loadData() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (
          data &&
          data.profile &&
          Array.isArray(data.contacts) &&
          data.messages
        ) {
          return data;
        }
      }
    } catch (error) {
      console.warn("Could not load saved demo data:", error);
    }
    return initialData();
  }

  let data = loadData();
  let selectedContactId = null;

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.warn("Local storage unavailable:", error);
      showToast("Changes may not persist after closing this page.");
    }
  }

  function showToast(message) {
    const toast = $("toast");
    toast.textContent = message;
    toast.classList.add("show");
  }

  function hideToast() {
    $("toast").classList.remove("show");
  }

  function initials(name) {
    return name.trim().split(/\s+/).slice(0, 2)
      .map(word => word[0].toUpperCase()).join("");
  }

  function formatTime(timestamp) {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function getContact(id) {
    return data.contacts.find(contact => contact.id === id);
  }

  function getMessages(id) {
    return data.messages[id] || [];
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function makeButton(label, className, callback) {
    const button = makeElement("button", className, label);
    button.type = "button";
    button.addEventListener("click", callback);
    return button;
  }

  function setView(view) {
    document.querySelectorAll(".view").forEach(element => {
      element.classList.toggle("active", element.id === view + "View");
    });

    document.querySelectorAll(".nav-btn").forEach(button => {
      button.classList.toggle("active", button.dataset.view === view);
    });

    const titles = {
      chats: ["Messages", "Your conversations"],
      contacts: ["Contacts", "People in your demo contact list"],
      calls: ["Calls", "Voice and video preview"],
      settings: ["Settings", "Manage your local demo profile"]
    };

    const [title, subtitle] = titles[view];
    $("viewTitle").textContent = title;
    $("viewSubtitle").textContent = subtitle;
    $("newChatBtn").hidden = view !== "chats";

    if (view === "contacts") renderContacts();
    if (view === "calls") renderCalls();
    if (view === "chats") renderConversations();
    if (view === "settings") {
      $("settingsName").value = data.profile.name;
    }
  }

  function renderProfile() {
    $("profileName").textContent = data.profile.name;
  }

  function renderConversations() {
    const list = $("conversationList");
    const query = $("searchChats").value.toLowerCase().trim();
    list.replaceChildren();

    const contacts = data.contacts.filter(contact =>
      contact.name.toLowerCase().includes(query) ||
      contact.handle.toLowerCase().includes(query)
    );

    if (!contacts.length) {
      list.append(makeElement("p", "muted", "No conversations found."));
      return;
    }

    contacts.forEach(contact => {
      const messages = getMessages(contact.id);
      const latest = messages[messages.length - 1];

      const button = makeButton("", "conversation-item", () => {
        selectConversation(contact.id);
      });

      if (contact.id === selectedContactId) {
        button.classList.add("active");
      }

      button.append(makeElement("div", "avatar", initials(contact.name)));

      const details = makeElement("div", "conversation-details");
      details.append(makeElement("strong", "", contact.name));
      details.append(makeElement(
        "small", "",
        latest ? latest.text : "Start a conversation"
      ));

      button.append(details);
      list.append(button);
    });
  }

  function selectConversation(id) {
    const contact = getContact(id);
    if (!contact) return;

    selectedContactId = id;
    renderConversations();

    const header = $("chatHeader");
    header.replaceChildren();

    const user = makeElement("div", "chat-user");
    user.append(makeElement("div", "avatar", initials(contact.name)));

    const info = makeElement("div");
    info.append(makeElement("strong", "", contact.name));
    info.append(makeElement("small", "", "@" + contact.handle));
    user.append(info);

    header.append(user);
    header.append(makeButton("📞 Call", "secondary-btn", () => {
      openCall(contact.id);
    }));

    renderMessages();
    $("messageForm").hidden = false;
  }

  function renderMessages() {
    const list = $("messageList");
    list.replaceChildren();

    if (!selectedContactId) return;

    const messages = getMessages(selectedContactId);

    if (!messages.length) {
      list.append(makeElement(
        "div", "empty-state", "Send your first demo message."
      ));
    }

    messages.forEach(message => {
      const bubble = makeElement(
        "div", message.mine ? "message mine" : "message"
      );
      bubble.append(makeElement("p", "", message.text));
      bubble.append(makeElement("small", "", formatTime(message.time)));
      list.append(bubble);
    });

    list.scrollTop = list.scrollHeight;
  }

  function sendMessage(event) {
    event.preventDefault();

    if (!selectedContactId) return;

    const input = $("messageInput");
    const text = input.value.trim();
    if (!text) return;

    if (!data.messages[selectedContactId]) {
      data.messages[selectedContactId] = [];
    }

    data.messages[selectedContactId].push({
      id: crypto.randomUUID(),
      text,
      mine: true,
      time: Date.now()
    });

    saveData();
    input.value = "";
    renderMessages();
    renderConversations();
    showToast("Saved locally. Message not sent to another user.");
  }

  function renderContacts() {
    const list = $("contactsList");
    list.replaceChildren();

    if (!data.contacts.length) {
      list.append(makeElement("p", "muted", "No contacts added yet."));
      return;
    }

    data.contacts.forEach(contact => {
      const card = makeElement("article", "contact-card");
      card.append(makeElement("div", "avatar", initials(contact.name)));
      card.append(makeElement("h4", "", contact.name));
      card.append(makeElement("p", "", "@" + contact.handle));

      const actions = makeElement("div", "contact-actions");
      actions.append(makeButton("Message", "primary-btn", () => {
        setView("chats");
        selectConversation(contact.id);
      }));

      actions.append(makeButton("Call", "secondary-btn", () => {
        openCall(contact.id);
      }));

      card.append(actions);
      list.append(card);
    });
  }

  function renderCalls() {
    const list = $("callContacts");
    list.replaceChildren();

    if (!data.contacts.length) {
      list.append(makeElement("p", "muted", "Add contacts first."));
    }

    data.contacts.forEach(contact => {
      list.append(makeButton(
        "📞 " + contact.name + " (Preview)",
        "call-contact",
        () => openCall(contact.id)
      ));
    });
  }

  function openCall(id) {
    const contact = getContact(id);
    if (!contact) return;

    $("callName").textContent = contact.name;
    $("callAvatar").textContent = initials(contact.name);
    $("callStatus").textContent = "Call preview only • Not connected";
    $("callDialog").showModal();
  }

  function addContact(event) {
    event.preventDefault();

    const name = $("contactName").value.trim();
    const handle = $("contactHandle").value.trim()
      .replace(/^@/, "").toLowerCase();

    if (!name || !handle) return;

    if (!/^[a-z0-9_.-]{2,40}$/.test(handle)) {
      showToast("Use 2-40 letters, numbers, dots, underscores or hyphens.");
      return;
    }

    if (data.contacts.some(contact => contact.handle === handle)) {
      showToast("That username is already in your contacts.");
      return;
    }

    const contact = {
      id: crypto.randomUUID(),
      name,
      handle
    };

    data.contacts.push(contact);
    data.messages[contact.id] = [];
    saveData();

    $("contactForm").reset();
    $("contactDialog").close();
    renderContacts();
    renderConversations();
    showToast("Demo contact added.");
  }

  function saveProfile() {
    const name = $("settingsName").value.trim();
    if (!name) {
      showToast("Enter a display name.");
      return;
    }

    data.profile.name = name;
    saveData();
    renderProfile();
    showToast("Profile saved locally.");
  }

  function resetDemo() {
    if (!confirm("Clear all locally saved Go Time Connect demo data?")) {
      return;
    }

    data = initialData();
    selectedContactId = null;
    saveData();
    renderProfile();
    $("searchChats").value = "";
    $("messageForm").hidden = true;
    $("chatHeader").textContent = "Select a conversation";
    $("messageList").replaceChildren();
    renderConversations();
    setView("chats");
    showToast("Demo data reset.");
  }

  function init() {
    renderProfile();

    document.querySelectorAll(".nav-btn").forEach(button => {
      button.addEventListener("click", () => {
        setView(button.dataset.view);
      });
    });

    $("messageForm").addEventListener("submit", sendMessage);
    $("searchChats").addEventListener("input", renderConversations);

    $("newChatBtn").addEventListener("click", () => {
      $("contactDialog").showModal();
    });

    $("addContactBtn").addEventListener("click", () => {
      $("contactDialog").showModal();
    });

    $("contactForm").addEventListener("submit", addContact);

    $("cancelContactBtn").addEventListener("click", () => {
      $("contactDialog").close();
    });

    $("endCallBtn").addEventListener("click", () => {
      $("callDialog").close();
    });

    $("saveSettingsBtn").addEventListener("click", saveProfile);
    $("resetDemoBtn").addEventListener("click", resetDemo);

    $("editProfileBtn").addEventListener("click", () => {
      setView("settings");
      $("settingsName").focus();
    });

    document.addEventListener("click", event => {
      if (!event.target.closest("#toast")) hideToast();
    });

    renderConversations();
    setView("chats");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
