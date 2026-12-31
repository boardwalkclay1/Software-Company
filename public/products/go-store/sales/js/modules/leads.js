"use strict";

const STATUSES = ["new", "contacted", "qualified", "won", "lost"];

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

export function initializeLeads(api, leads, refresh, status) {
  const list = document.getElementById("leadsList");
  list.replaceChildren();

  if (!leads.length) {
    list.append(element("p", "No leads assigned."));
    return;
  }

  leads.forEach(lead => {
    const form = element("form");
    form.className = "record";

    const contact = [lead.customer_email, lead.customer_phone]
      .filter(Boolean)
      .join(" | ");

    const select = element("select");
    STATUSES.forEach(value => select.add(new Option(value, value)));
    select.value = lead.status;

    const notes = element("textarea");
    notes.value = lead.notes || "";

    const followup = element("input");
    followup.type = "date";
    followup.value = lead.next_followup || "";

    form.append(
      element("p", `${lead.customer_name} | ${lead.product_interest || ""}`),
      element("p", contact),
      element("label", "Status"), select,
      element("label", "Notes"), notes,
      element("label", "Follow-up Date"), followup,
      element("button", "Update Lead")
    );

    form.onsubmit = async event => {
      event.preventDefault();

      try {
        await api.updateLead(lead.id, {
          status: select.value,
          notes: notes.value,
          next_followup: followup.value
        });
        status("Lead updated.");
        await refresh();
      } catch (error) {
        status(error.message);
      }
    };

    list.append(form);
  });
}
