
import { Accounts } from "./modules/accounts.js";
import { Contacts } from "./modules/contacts.js";
import { Messaging } from "./modules/messaging.js";
import { Calls } from "./modules/calls.js";
import { Radio } from "./modules/radio.js";

/*
  Go Time Connect
  Main frontend controller

  Accounts, contacts, messaging, calls, and radio
  are managed by separate modules.

  Current mode: Local demo
  Backend and real WebRTC signaling not yet connected.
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
        const parsed = JSON.parse(saved);

        if (
          parsed &&
          parsed.profile &&
          Array.isArray(parsed.contacts) &&
          parsed.messages &&
          typeof parsed.messages === "object"
        ) {
          return parsed;
        }
      }
    } catch (error) {
      console.warn("Could not load demo data:", error);
    }

    return initialData();
  }

  let data = loadData();
  let selectedContactId = null;

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (error) {
      console.error("Storage error:", error);
      showToast("Changes may not persist.");
    }
  }

  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;

    toast.textContent = message;
    toast.classList.add("show");
  }

  function hideToast() {
    $("toast")?.classList.remove("show");
  }

  function makeElement(tag, className = "", text) {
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

  function getContact(id) {
    return Contacts.find(data, id);
  }

  function getMessages(id) {
    return Messaging.getMessages(data, id);
  }

  function setView(view) {
    const titles = {
      chats: ["Messages", "Your conversations"],
      contacts: ["Contacts", "People in your contact list"],
      calls: ["Calls", "Voice and video preview"],
      settings: ["Settings", "Manage your profile"]
    };

    if (!titles[view]) return;

    document.querySelectorAll(".view").forEach(element => {
      element.classList.toggle(
        "active",
        element.id === view + "View"
      );
    });

    document.querySelectorAll(".nav-btn").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.view === view
      );
    });

    const [title, subtitle] = titles[view];

    $("viewTitle").textContent = title;
    $("viewSubtitle").textContent = subtitle;
    $("newChatBtn").hidden = view !== "chats";

    if (view === "chats") renderConversations();
    if (view === "contacts") renderContacts();
    if (view === "calls") renderCalls();

    if (view === "settings") {
      $("settingsName").value = Accounts.getProfile(data).name;
    }
  }

  function renderProfile() {
    const profile = Accounts.getProfile(data);
    $("profileName").textContent = profile.name;
  }

  function renderConversations() {
    const list = $("conversationList");
    const query = $("searchChats").value.trim();

    list.replaceChildren();

    const contacts = Contacts.search(data, query);

    if (!contacts.length) {
      list.append(
        makeElement("p", "muted", "No conversations found.")
      );
      return;
    }

    contacts.forEach(contact => {
      const latest = Messaging.latest(data, contact.id);

      const button = makeButton(
        "",
        "conversation-item",
        () => selectConversation(contact.id)
      );

      if (contact.id === selectedContactId) {
        button.classList.add("active");
      }

      button.append(
        makeElement(
          "div",
          "avatar",
          Accounts.initials(contact.name)
        )
      );

      const details = makeElement("div", "conversation-details");

      details.append(
        makeElement("strong", "", contact.name)
      );

      details.append(
        makeElement(
          "small",
          "",
          latest ? latest.text : "Start a conversation"
        )
      );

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

    user.append(
      makeElement(
        "div",
        "avatar",
        Accounts.initials(contact.name)
      )
    );

    const info = makeElement("div");

    info.append(makeElement("strong", "", contact.name));
    info.append(makeElement("small", "", "@" + contact.handle));

    user.append(info);
    header.append(user);

    header.append(
      makeButton("📞 Call", "secondary-btn", () => {
        openCall(contact.id);
      })
    );

    renderMessages();
    $("messageForm").hidden = false;
  }

  function renderMessages() {
    const list = $("messageList");
    list.replaceChildren();

    if (!selectedContactId) return;

    const messages = getMessages(selectedContactId);

    if (!messages.length) {
      list.append(
        makeElement(
          "div",
          "empty-state",
          "Send your first demo message."
        )
      );
    }

    messages.forEach(message => {
      const bubble = makeElement(
        "div",
        message.mine ? "message mine" : "message"
      );

      bubble.append(makeElement("p", "", message.text));

      bubble.append(
        makeElement(
          "small",
          "",
          Messaging.formatTime(message.time)
        )
      );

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

    try {
      Messaging.send(data, selectedContactId, text);

      saveData();

      input.value = "";

      renderMessages();
      renderConversations();

      showToast("Saved locally. Not delivered to another user.");
    } catch (error) {
      showToast(error.message);
    }
  }

  function renderContacts() {
    const list = $("contactsList");
    list.replaceChildren();

    const contacts = Contacts.all(data);

    if (!contacts.length) {
      list.append(
        makeElement("p", "muted", "No contacts added yet.")
      );
      return;
    }

    contacts.forEach(contact => {
      const card = makeElement("article", "contact-card");

      card.append(
        makeElement(
          "div",
          "avatar",
          Accounts.initials(contact.name)
        )
      );

      card.append(makeElement("h4", "", contact.name));
      card.append(makeElement("p", "", "@" + contact.handle));

      const actions = makeElement("div", "contact-actions");

      actions.append(
        makeButton("Message", "primary-btn", () => {
          setView("chats");
          selectConversation(contact.id);
        })
      );

      actions.append(
        makeButton("Call", "secondary-btn", () => {
          openCall(contact.id);
        })
      );

      card.append(actions);
      list.append(card);
    });
  }

  function renderCalls() {
    const list = $("callContacts");
    list.replaceChildren();

    const contacts = Contacts.all(data);

    if (!contacts.length) {
      list.append(
        makeElement("p", "muted", "Add contacts first.")
      );
      return;
    }

    contacts.forEach(contact => {
      list.append(
        makeButton(
          "📞 " + contact.name + " (Preview)",
          "call-contact",
          () => openCall(contact.id)
        )
      );
    });
  }

  function openCall(id) {
    const contact = getContact(id);
    if (!contact) return;

    $("callName").textContent = contact.name;
    $("callAvatar").textContent =
      Accounts.initials(contact.name);

    $("callStatus").textContent =
      "Call preview only • Not connected";

    $("callDialog").showModal();
  }

  function endCall() {
    Calls.end();
    $("callDialog").close();
  }

  function addContact(event) {
    event.preventDefault();

    const name = $("contactName").value.trim();
    const handle = $("contactHandle").value.trim();

    try {
      Contacts.add(data, name, handle);

      saveData();

      $("contactForm").reset();
      $("contactDialog").close();

      renderContacts();
      renderConversations();

      showToast("Demo contact added.");
    } catch (error) {
      showToast(error.message);
    }
  }

  function saveProfile() {
    try {
      Accounts.updateProfile(
        data,
        $("settingsName").value
      );

      saveData();
      renderProfile();

      showToast("Profile saved locally.");
    } catch (error) {
      showToast(error.message);
    }
  }

  function resetDemo() {
    if (!confirm("Clear all Go Time Connect demo data?")) {
      return;
    }

    Calls.end();
    Radio.leave();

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

    $("searchChats").addEventListener(
      "input",
      renderConversations
    );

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

    $("endCallBtn").addEventListener("click", endCall);

    $("callDialog").addEventListener("close", () => {
      Calls.end();
    });

    $("saveSettingsBtn").addEventListener(
      "click",
      saveProfile
    );

    $("resetDemoBtn").addEventListener(
      "click",
      resetDemo
    );

    $("editProfileBtn").addEventListener("click", () => {
      setView("settings");
      $("settingsName").focus();
    });

    document.addEventListener("click", event => {
      if (!event.target.closest("#toast")) {
        hideToast();
      }
    });

    setView("chats");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
