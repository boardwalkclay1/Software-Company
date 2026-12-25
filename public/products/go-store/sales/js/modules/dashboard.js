"use strict";

const $ = id => document.getElementById(id);

const money = cents =>
  "$" + (Number(cents || 0) / 100).toFixed(2);

function line(parent, value) {
  const p = document.createElement("p");
  p.textContent = value;
  parent.appendChild(p);
}

export function initializeDashboard(data) {
  const { leads, sales, commissions, payouts } = data;

  $("leadsCount").textContent = leads.length;

  $("salesCount").textContent = sales.filter(
    sale => sale.status === "confirmed"
  ).length;

  const approved = commissions
    .filter(c => c.status === "approved")
    .reduce((sum, c) => sum + c.amount_cents, 0);

  $("commissionTotal").textContent = money(approved);

  const paid = payouts.reduce(
    (sum, p) => sum + p.amount_cents, 0
  );

  $("payoutTotal").textContent = money(paid);

  const salesList = $("salesList");
  salesList.replaceChildren();

  sales.forEach(sale => {
    const box = document.createElement("div");
    box.className = "record";
    line(box, sale.product_name + " | " + money(sale.amount_cents));
    line(box, sale.customer_name + " | " + sale.status);
    line(box, "Sale ID: " + sale.id);
    salesList.appendChild(box);
  });

  if (!sales.length) line(salesList, "No sales recorded.");

  const commissionsList = $("commissionsList");
  commissionsList.replaceChildren();

  commissions.forEach(c => {
    const box = document.createElement("div");
    box.className = "record";
    line(box, money(c.amount_cents) + " | " + c.status);
    line(box, "Commission ID: " + c.id);
    commissionsList.appendChild(box);
  });

  if (!commissions.length) {
    line(commissionsList, "No commissions recorded.");
  }

  const payoutsList = $("payoutsList");
  payoutsList.replaceChildren();

  payouts.forEach(p => {
    const box = document.createElement("div");
    box.className = "record";
    line(box, money(p.amount_cents) + " | " + p.paid_at);
    line(box, "Reference: " + p.payment_reference);
    payoutsList.appendChild(box);
  });

  if (!payouts.length) line(payoutsList, "No payouts recorded.");
}
