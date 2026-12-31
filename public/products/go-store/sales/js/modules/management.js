"use strict";

const $ = id => document.getElementById(id);

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function dollarsToCents(value) {
  return Math.round(Number(value) * 100);
}

function addOption(select, value, label) {
  select.add(new Option(label, value));
}

export function initializeManagement(
  api, reps, commissions, refresh, status
) {
  document.querySelectorAll(".rep-select").forEach(select => {
    const previous = select.value;
    select.replaceChildren();

    addOption(select, "", "Select representative");

    reps.filter(r => r.status === "active").forEach(rep => {
      addOption(select, rep.id, rep.name + " (" + rep.email + ")");
    });

    select.value = previous;
  });

  const repForm = $("repForm");
  const leadForm = $("leadForm");
  const saleForm = $("saleForm");
  const payoutForm = $("payoutForm");

  repForm.onsubmit = async event => {
    event.preventDefault();

    const data = formData(repForm);
    const rate = Math.round(Number(data.commission) * 100);

    try {
      const result = await api.createRepresentative({
        name: data.name,
        email: data.email,
        commission_bps: rate
      });

      const output = $("newRepResult");
      output.replaceChildren();

      const message = document.createElement("p");
      message.textContent = "Representative created. Save this access token now.";

      const token = document.createElement("input");
      token.readOnly = true;
      token.value = result.access_token;

      output.append(message, token);

      status("Representative created.");
      await refresh();
    } catch (error) {
      status(error.message);
    }
  };

  leadForm.onsubmit = async event => {
    event.preventDefault();

    try {
      await api.createLead(formData(leadForm));
      status("Lead assigned.");
      leadForm.reset();
      await refresh();
    } catch (error) {
      status(error.message);
    }
  };

  saleForm.onsubmit = async event => {
    event.preventDefault();

    const data = formData(saleForm);
    const amount = dollarsToCents(data.amount);

    if (!Number.isSafeInteger(amount) || amount < 0) {
      status("Invalid sale amount.");
      return;
    }

    try {
      await api.createTransaction({
        rep_id: data.rep_id,
        customer_name: data.customer_name,
        customer_email: data.customer_email,
        product_name: data.product_name,
        amount_cents: amount,
        external_payment_id: data.external_payment_id || null
      });

      status("Pending sale recorded.");
      saleForm.reset();
      await refresh();
    } catch (error) {
      status(error.message);
    }
  };

  const choices = $("payoutChoices");
  choices.replaceChildren();

  commissions.filter(c => c.status === "approved").forEach(c => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.name = "commission_ids";
    checkbox.value = c.id;
    checkbox.dataset.repId = c.rep_id;

    label.append(
      checkbox,
      document.createTextNode(
        " $" + (c.amount_cents / 100).toFixed(2) +
        " | " + c.id
      )
    );

    choices.appendChild(label);
  });

  payoutForm.onsubmit = async event => {
    event.preventDefault();

    const data = formData(payoutForm);

    const selected = Array.from(
      choices.querySelectorAll("input:checked")
    );

    if (!selected.length ||
        selected.some(c => c.dataset.repId !== data.rep_id)) {
      status("Select approved commissions for the chosen representative.");
      return;
    }

    try {
      await api.recordPayout({
        rep_id: data.rep_id,
        commission_ids: selected.map(c => c.value),
        payment_reference: data.payment_reference
      });

      status("Payout recorded.");
      payoutForm.reset();
      await refresh();
    } catch (error) {
      status(error.message);
    }
  };

  // Administrative sale confirmation and commission approval
  // controls are attached to existing record lists.

  const salesList = $("salesList");

  salesList.querySelectorAll(".record").forEach(() => {});

  // Load the live data again to build admin action buttons.
  attachAdminActions(api, refresh, status);
}

async function attachAdminActions(api, refresh, status) {
  try {
    const [salesData, commissionData] = await Promise.all([
      api.getTransactions(),
      api.getCommissions()
    ]);

    const salesList = $("salesList");

    salesList.replaceChildren();

    (salesData.transactions || []).forEach(sale => {
      const card = document.createElement("div");
      card.className = "record";

      const title = document.createElement("p");
      title.textContent =
        sale.customer_name + " | " +
        sale.product_name + " | $" +
        (sale.amount_cents / 100).toFixed(2) +
        " | " + sale.status;

      card.appendChild(title);

      if (sale.status === "pending") {
        const button = document.createElement("button");
        button.textContent = "Confirm Verified Sale";

        button.onclick = async () => {
          try {
            await api.updateTransactionStatus(sale.id, "confirmed");
            status("Sale confirmed.");
            await refresh();
          } catch (error) {
            status(error.message);
          }
        };

        card.appendChild(button);
      }

      if (sale.status === "confirmed") {
        const button = document.createElement("button");
        button.textContent = "Record Refund";

        button.onclick = async () => {
          if (!confirm("Has this sale actually been refunded?")) return;

          try {
            await api.updateTransactionStatus(sale.id, "refunded");
            status("Refund recorded.");
            await refresh();
          } catch (error) {
            status(error.message);
          }
        };

        card.appendChild(button);
      }

      salesList.appendChild(card);
    });

    const commissionList = $("commissionsList");
    commissionList.replaceChildren();

    (commissionData.commissions || []).forEach(c => {
      const card = document.createElement("div");
      card.className = "record";

      const title = document.createElement("p");
      title.textContent =
        "$" + (c.amount_cents / 100).toFixed(2) +
        " | " + c.status;

      card.appendChild(title);

      if (c.status === "pending") {
        const button = document.createElement("button");
        button.textContent = "Approve Commission";

        button.onclick = async () => {
          try {
            await api.approveCommission(c.id);
            status("Commission approved.");
            await refresh();
          } catch (error) {
            status(error.message);
          }
        };

        card.appendChild(button);
      }

      commissionList.appendChild(card);
    });

  } catch (error) {
    status(error.message);
  }
}
