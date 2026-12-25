"use strict";

export function initializeClipboard(showStatus) {
  const copyPitchButton = document.getElementById("copyPitch");
  const copyReferralButton = document.getElementById("copyReferral");

  if (copyPitchButton) {
    copyPitchButton.addEventListener("click", async () => {
      const pitchElement = document.getElementById("salesPitch");

      if (!pitchElement) {
        showStatus("Sales pitch unavailable.");
        return;
      }

      const pitch = pitchElement.textContent.trim();

      if (!pitch) {
        showStatus("No sales pitch to copy.");
        return;
      }

      try {
        await navigator.clipboard.writeText(pitch);
        showStatus("Sales pitch copied.");
      } catch {
        showStatus("Unable to copy. Please select the text manually.");
      }
    });
  }

  if (copyReferralButton) {
    copyReferralButton.addEventListener("click", async () => {
      const input = document.getElementById("referralLink");

      const url = input ? input.value.trim() : "";

      if (!url) {
        showStatus("Your referral link has not been assigned yet.");
        return;
      }

      try {
        await navigator.clipboard.writeText(url);
        showStatus("Referral link copied.");
      } catch {
        showStatus("Unable to copy the referral link.");
      }
    });
  }
}
