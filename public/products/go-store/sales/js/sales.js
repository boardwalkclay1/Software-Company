"use strict";

document.addEventListener("DOMContentLoaded", () => {
  initializeSalesDashboard();
});

function initializeSalesDashboard() {
  const copyPitchButton = document.getElementById("copyPitch");
  const copyReferralButton = document.getElementById("copyReferral");

  copyPitchButton.addEventListener("click", async () => {
    const pitch = document.getElementById("salesPitch").textContent.trim();

    try {
      await navigator.clipboard.writeText(pitch);
      showStatus("Sales pitch copied.");
    } catch (error) {
      showStatus("Unable to copy. Please select the text manually.");
    }
  });

  copyReferralButton.addEventListener("click", async () => {
    const input = document.getElementById("referralLink");
    const url = input.value.trim();

    if (!url) {
      showStatus("Your referral link has not been assigned yet.");
      return;
    }

    try {
      await navigator.clipboard.writeText(url);
      showStatus("Referral link copied.");
    } catch (error) {
      showStatus("Unable to copy the referral link.");
    }
  });

  // No seller identity or earnings are assumed.
  // The authenticated backend will supply these later.
}

function showStatus(message) {
  const status = document.getElementById("salesStatus");
  status.textContent = message;
}
