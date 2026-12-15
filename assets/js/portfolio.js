/***************************************************
  Naresh Suthar — 2027 Portfolio Runtime
  Zero-dependency, accessible, CSP-compliant (no inline scripts).
***************************************************/

(function () {
  "use strict";

  document.documentElement.classList.add("js-ready");

  var reducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* --------------------------------------------------
     1. Sticky Header & Active Section Scroll-Spy
  -------------------------------------------------- */
  var header = document.querySelector(".ns-header");
  var headerRaf = 0;
  function syncHeaderScroll() {
    headerRaf = 0;
    if (!header) return;
    header.classList.toggle("is-scrolled", window.scrollY > 24);
  }
  window.addEventListener("scroll", function () {
    if (!headerRaf) headerRaf = requestAnimationFrame(syncHeaderScroll);
  }, { passive: true });

  var navLinks = Array.prototype.slice.call(
    document.querySelectorAll('.ns-nav a[href^="#"], .ns-drawer-links a[href^="#"]')
  );
  var sectionIds = Array.from(
    new Set(
      navLinks
        .map(function (a) {
          return a.getAttribute("href").slice(1);
        })
        .filter(Boolean)
    )
  );
  var sections = sectionIds
    .map(function (id) {
      return document.getElementById(id);
    })
    .filter(Boolean);

  function setActiveNav(id) {
    navLinks.forEach(function (a) {
      var active = a.getAttribute("href") === "#" + id;
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
  }

  if (sections.length && "IntersectionObserver" in window) {
    var spyObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            setActiveNav(entry.target.id);
          }
        });
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: 0 }
    );
    sections.forEach(function (sec) {
      spyObserver.observe(sec);
    });
  }

  /* --------------------------------------------------
     2. Mobile Navigation Drawer
  -------------------------------------------------- */
  var drawer = document.getElementById("mobile-drawer");
  var openBtn = document.querySelector(".ns-menu-btn");
  var closeBtn = drawer ? drawer.querySelector(".ns-drawer-close") : null;

  function setDrawerOpen(open) {
    if (!drawer || !openBtn) return;
    drawer.classList.toggle("is-open", open);
    drawer.toggleAttribute("inert", !open);
    openBtn.setAttribute("aria-expanded", open ? "true" : "false");
    document.documentElement.style.overflow = open ? "hidden" : "";
    if (open && closeBtn) {
      setTimeout(function () {
        closeBtn.focus();
      }, 40);
    } else if (!open) {
      openBtn.focus();
    }
  }

  if (openBtn && drawer) {
    openBtn.addEventListener("click", function () {
      setDrawerOpen(true);
    });
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        setDrawerOpen(false);
      });
    }
    drawer.addEventListener("click", function (e) {
      if (e.target === drawer) setDrawerOpen(false);
      if (e.target.closest('a[href^="#"]')) setDrawerOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && drawer.classList.contains("is-open")) {
        setDrawerOpen(false);
      }
    });
  }

  /* --------------------------------------------------
     3. Reveal on Scroll & Number Counters
  -------------------------------------------------- */
  var revealEls = document.querySelectorAll("[data-reveal]");
  if (revealEls.length) {
    if (reducedMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach(function (el) {
        el.classList.add("is-visible");
      });
    } else {
      var revealObs = new IntersectionObserver(
        function (entries, obs) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          });
        },
        { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
      );
      revealEls.forEach(function (el) {
        revealObs.observe(el);
      });
    }
  }

  var countEls = document.querySelectorAll("[data-count]");
  function animateCount(el) {
    var target = parseFloat(el.getAttribute("data-count"));
    var suffix = el.getAttribute("data-suffix") || "";
    var decimals = parseInt(el.getAttribute("data-decimals") || "0", 10);
    var useLocale = el.hasAttribute("data-locale");
    if (isNaN(target)) return;

    function format(val) {
      var num = decimals > 0 ? val.toFixed(decimals) : Math.round(val);
      if (useLocale && decimals === 0) num = Number(num).toLocaleString("en-US");
      return num + suffix;
    }

    if (reducedMotion) {
      el.textContent = format(target);
      return;
    }

    var start = null;
    var duration = 900;
    function step(ts) {
      if (!start) start = ts;
      var progress = Math.min((ts - start) / duration, 1);
      var eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = format(target * eased);
      if (progress < 1) requestAnimationFrame(step);
      else el.textContent = format(target);
    }
    requestAnimationFrame(step);
  }

  if (countEls.length) {
    if (reducedMotion || !("IntersectionObserver" in window)) {
      countEls.forEach(animateCount);
    } else {
      var countObs = new IntersectionObserver(
        function (entries, obs) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;
            animateCount(entry.target);
            obs.unobserve(entry.target);
          });
        },
        { threshold: 0.25 }
      );
      countEls.forEach(function (el) {
        countObs.observe(el);
      });
    }
  }

  /* --------------------------------------------------
     4. Filter Tabs (Projects & Certificates)
  -------------------------------------------------- */
  function wireFilter(btnAttr, itemAttr) {
    var buttons = document.querySelectorAll("[" + btnAttr + "]");
    var items = document.querySelectorAll("[" + itemAttr + "]");
    if (!buttons.length || !items.length) return;

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var filter = btn.getAttribute(btnAttr);
        buttons.forEach(function (b) {
          var active = b === btn;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", active ? "true" : "false");
        });
        items.forEach(function (item) {
          var cat = item.getAttribute(itemAttr);
          var show = filter === "all" || cat === filter;
          item.hidden = !show;
        });
      });
    });
  }

  wireFilter("data-project-filter", "data-project-cat");
  wireFilter("data-cert-filter", "data-cert-cat");

  /* --------------------------------------------------
     5. Contact Form Validation & FormSubmit AJAX
  -------------------------------------------------- */
  var form = document.getElementById("contact-form");
  if (form) {
    var feedback = document.getElementById("contact-form-status");
    var submitBtn = form.querySelector('button[type="submit"]');
    var btnLabel = submitBtn ? submitBtn.querySelector(".btn-text") : null;
    var defaultLabel = btnLabel ? btnLabel.textContent : "Send Message";

    function setFeedback(msg, kind) {
      if (!feedback) return;
      feedback.textContent = msg;
      feedback.className = "ns-form-feedback" + (kind ? " is-" + kind : "");
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var nameVal = (form.elements.name.value || "").trim();
      var emailVal = (form.elements.email.value || "").trim();
      var msgVal = (form.elements.message.value || "").trim();

      if (nameVal.length < 2) {
        setFeedback("Please enter your name (at least 2 characters).", "err");
        form.elements.name.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
        setFeedback("Please enter a valid email address.", "err");
        form.elements.email.focus();
        return;
      }
      if (msgVal.length < 5) {
        setFeedback("Please enter a short message (at least 5 characters).", "err");
        form.elements.message.focus();
        return;
      }

      if (submitBtn) submitBtn.disabled = true;
      if (btnLabel) btnLabel.textContent = "Sending...";
      setFeedback("Sending your message...", "");

      fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
      })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.json();
        })
        .then(function () {
          setFeedback("Thanks! Your message has been sent.", "ok");
          if (btnLabel) btnLabel.textContent = "Message Sent";
          form.reset();
        })
        .catch(function () {
          setFeedback(
            "Unable to send right now. Please email ns680578@gmail.com directly.",
            "err"
          );
          if (btnLabel) btnLabel.textContent = defaultLabel;
        })
        .finally(function () {
          setTimeout(function () {
            if (submitBtn) submitBtn.disabled = false;
            if (btnLabel) btnLabel.textContent = defaultLabel;
          }, 3500);
        });
    });
  }
})();
