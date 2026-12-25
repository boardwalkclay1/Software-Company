"use strict";

document.addEventListener("DOMContentLoaded", () => {
  initializeCalculator();
});

function initializeCalculator() {
  const ids = [
    "salePrice",
    "unitCost",
    "platformFee",
    "commissionRate",
    "salesQuantity"
  ];

  ids.forEach(id => {
    document.getElementById(id)
      .addEventListener("input", calculateCommission);
  });

  calculateCommission();
}

function calculateCommission() {
  const get = id => {
    const value = Number(document.getElementById(id).value);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  };

  const price = get("salePrice");
  const cost = get("unitCost");
  const fee = get("platformFee");
  const rate = Math.min(100, get("commissionRate")) / 100;
  const quantity = Math.floor(get("salesQuantity"));

  const revenue = price * quantity;
  const commission = revenue * rate;
  const costs = (cost + fee) * quantity;
  const remaining = revenue - commission - costs;

  setMoney("calcRevenue", revenue);
  setMoney("calcCommission", commission);
  setMoney("calcCosts", costs);
  setMoney("calcProfit", remaining);
}

function setMoney(id, value) {
  document.getElementById(id).textContent =
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD"
    }).format(value);
}
