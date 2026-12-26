// GO TIME CONNECT - STATISTICS DISPLAY

const $ = id => document.getElementById(id);

function number(value) {
  return Number(value || 0).toLocaleString();
}

function setNumber(id, value) {
  const element = $(id);
  if (element) element.textContent = number(value);
}

export const ConnectStats = {
  render(stats) {
    setNumber("statRegisteredUsers", stats.registered_users);
    setNumber("statOnlineUsers", stats.recently_online);
    setNumber("statDailyUsers", stats.active_24h);
    setNumber("statWeeklyUsers", stats.active_7d);
    setNumber("statMonthlyUsers", stats.active_30d);
    setNumber("statMessages", stats.total_messages);
    setNumber("statMessagesToday", stats.messages_today);
    setNumber("statConversations", stats.conversations);
    setNumber("statCalls", stats.total_calls);
    setNumber("statActiveCalls", stats.active_calls);
    setNumber("statContacts", stats.saved_contacts);
    setNumber("statRadioChannels", stats.radio_channels);

    setNumber("messageTotal", stats.total_messages);
    setNumber("messageToday", stats.messages_today);
    setNumber("messageConversations", stats.conversations);

    setNumber("callTotal", stats.total_calls);
    setNumber("callActive", stats.active_calls);

    setNumber("radioTotal", stats.radio_channels);
  },

  renderActivity(rows) {
    const body = $("activityTableBody");
    body.replaceChildren();

    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.textContent = "No activity recorded yet.";
      tr.append(td);
      body.append(tr);
      return;
    }

    rows.forEach(row => {
      const tr = document.createElement("tr");

      [
        row.day,
        row.users,
        row.events,
        row.logins,
        row.message_events,
        row.call_events
      ].forEach(value => {
        const td = document.createElement("td");
        td.textContent = String(value ?? 0);
        tr.append(td);
      });

      body.append(tr);
    });
  },

  renderFeatureSummary(rows) {
    const container = $("activitySummary");
    container.replaceChildren();

    if (!rows.length) {
      container.textContent = "No feature usage recorded yet.";
      return;
    }

    rows.forEach(item => {
      const card = document.createElement("article");
      card.className = "stat-card";

      const label = document.createElement("span");
      label.className = "stat-label";
      label.textContent = item.event_type;

      const total = document.createElement("strong");
      total.textContent = number(item.total);

      const users = document.createElement("small");
      users.textContent =
        `${number(item.unique_users)} unique users`;

      card.append(label, total, users);
      container.append(card);
    });
  }
};
