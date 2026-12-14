/***************************************************
  Site scripts (moved out of inline <script> tags in index.html so the
  Content Security Policy can forbid inline scripts).

  01. Contact form (FormSubmit AJAX)
  02. Source-view deterrents
****************************************************/

(function () {
  "use strict";

  ////////////////////////////////////////////////////
  // 01. Contact form
  var form = document.getElementById("contact-form");
  if (form) {
    var status = document.getElementById("contact-form-status");

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      var btnText = btn.querySelector(".btn-text");
      var originalText = btnText.textContent;

      function reset() {
        setTimeout(function () {
          btnText.textContent = originalText;
          btn.style.backgroundColor = "";
          btn.style.pointerEvents = "auto";
          btn.disabled = false;
        }, 4000);
      }

      btnText.textContent = "Sending...";
      btn.style.pointerEvents = "none";
      btn.disabled = true;

      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
      })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function () {
          btnText.textContent = "Thanks, Message Sent!";
          btn.style.backgroundColor = "#1e7e34"; // success green (AA contrast with white)
          if (status) status.textContent = "Thanks, your message was sent.";
          form.reset();
          reset();
        })
        .catch(function () {
          btnText.textContent = "Error! Try Again";
          btn.style.backgroundColor = "#c82333"; // error red (AA contrast with white)
          if (status) status.textContent = "Sorry, the message could not be sent. Please try again or email me directly.";
          reset();
        });
    });
  }

  ////////////////////////////////////////////////////
  // 02. Source-view deterrents
  // These only deter casual copying: page source is always available to
  // anyone who wants it. Form fields are left alone so visitors can still
  // paste into the contact form, and text selection is no longer disabled
  // (visitors need to copy the email address and phone number).
  function isFormField(el) {
    return el && el.closest && el.closest("input, textarea, select, [contenteditable]");
  }

  document.addEventListener("contextmenu", function (e) {
    if (!isFormField(e.target)) e.preventDefault();
  });

  document.addEventListener("keydown", function (e) {
    var key = (e.key || "").toLowerCase();
    if (
      e.key === "F12" ||
      (e.ctrlKey && e.shiftKey && (key === "i" || key === "j" || key === "c")) ||
      (e.ctrlKey && key === "u")
    ) {
      e.preventDefault();
    }
  });
})();
