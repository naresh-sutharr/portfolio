/***************************************************
  Certificate viewer
  - Cards are rendered at build time from data/certificates.json; each
    "View Certificate" link points at the original file, so everything still
    works without JavaScript (the file opens in a new tab).
  - With JavaScript, links with [data-cert-open] open a modal <dialog>:
    full-resolution image with zoom (buttons, wheel, double-click/tap, pinch)
    and drag-to-pan, or the browser's PDF viewer for PDFs; Download and
    Open-original actions; Escape / close button / backdrop click to close.
****************************************************/

(function () {
  "use strict";

  var dataEl = document.getElementById("certificate-data");
  if (!dataEl || typeof HTMLDialogElement === "undefined") return;

  var certs = {};
  try {
    JSON.parse(dataEl.textContent).forEach(function (c) {
      certs[c.id] = c;
    });
  } catch (err) {
    return;
  }

  var MIN = 1, MAX = 5, STEP = 0.5;
  var dialog, titleEl, metaEl, stage, img, frame, pdfFallback, zoomLabel, zoomControls, downloadLink, openLink, lastTrigger;
  var state = { scale: 1, x: 0, y: 0 };
  var pointers = new Map();
  var gesture = null;

  function el(tag, attrs, html) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      node.setAttribute(k, attrs[k]);
    });
    if (html) node.innerHTML = html;
    return node;
  }

  function build() {
    dialog = el("dialog", { class: "ns-viewer", "aria-labelledby": "ns-viewer-title" });
    dialog.innerHTML =
      '<div class="ns-viewer-inner">' +
      '  <header class="ns-viewer-bar">' +
      '    <div class="ns-viewer-heading">' +
      '      <h2 class="ns-viewer-title" id="ns-viewer-title"></h2>' +
      '      <p class="ns-viewer-meta"></p>' +
      "    </div>" +
      '    <div class="ns-viewer-tools">' +
      '      <div class="ns-viewer-zoom" role="group" aria-label="Zoom">' +
      '        <button type="button" class="ns-viewer-btn" data-zoom="out" aria-label="Zoom out"><i class="ph ph-magnifying-glass-minus" aria-hidden="true"></i></button>' +
      '        <output class="ns-viewer-zoom-label" aria-live="polite">100%</output>' +
      '        <button type="button" class="ns-viewer-btn" data-zoom="in" aria-label="Zoom in"><i class="ph ph-magnifying-glass-plus" aria-hidden="true"></i></button>' +
      '        <button type="button" class="ns-viewer-btn" data-zoom="reset" aria-label="Reset zoom"><i class="ph ph-arrows-in" aria-hidden="true"></i></button>' +
      "      </div>" +
      '      <a class="ns-viewer-btn ns-viewer-btn--text" data-action="open" target="_blank" rel="noopener noreferrer"><i class="ph ph-arrow-square-out" aria-hidden="true"></i><span>Open original</span></a>' +
      '      <a class="ns-viewer-btn ns-viewer-btn--text ns-viewer-btn--accent" data-action="download" download><i class="ph ph-download-simple" aria-hidden="true"></i><span>Download</span></a>' +
      '      <button type="button" class="ns-viewer-btn" data-action="close" aria-label="Close certificate viewer"><i class="ph ph-x" aria-hidden="true"></i></button>' +
      "    </div>" +
      "  </header>" +
      '  <div class="ns-viewer-stage">' +
      '    <img class="ns-viewer-img" alt="" draggable="false" />' +
      '    <iframe class="ns-viewer-pdf" title="Certificate PDF"></iframe>' +
      '    <div class="ns-viewer-pdf-fallback">' +
      "      <p>This browser can't show the PDF here.</p>" +
      '      <a class="ns-viewer-btn ns-viewer-btn--text ns-viewer-btn--accent" data-action="open-fallback" target="_blank" rel="noopener noreferrer"><i class="ph ph-arrow-square-out" aria-hidden="true"></i><span>Open the PDF</span></a>' +
      "    </div>" +
      "  </div>" +
      '  <p class="ns-viewer-hint">Double-click or pinch to zoom · drag to move · Esc to close</p>' +
      "</div>";
    document.body.appendChild(dialog);

    titleEl = dialog.querySelector(".ns-viewer-title");
    metaEl = dialog.querySelector(".ns-viewer-meta");
    stage = dialog.querySelector(".ns-viewer-stage");
    img = dialog.querySelector(".ns-viewer-img");
    frame = dialog.querySelector(".ns-viewer-pdf");
    pdfFallback = dialog.querySelector(".ns-viewer-pdf-fallback");
    zoomLabel = dialog.querySelector(".ns-viewer-zoom-label");
    zoomControls = dialog.querySelector(".ns-viewer-zoom");
    downloadLink = dialog.querySelector('[data-action="download"]');
    openLink = dialog.querySelector('[data-action="open"]');

    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close(); // backdrop
      var zoom = e.target.closest("[data-zoom]");
      if (zoom) {
        var z = zoom.getAttribute("data-zoom");
        if (z === "in") setScale(state.scale + STEP);
        else if (z === "out") setScale(state.scale - STEP);
        else reset();
      }
      if (e.target.closest('[data-action="close"]')) dialog.close();
    });
    dialog.addEventListener("close", function () {
      frame.removeAttribute("src");
      img.removeAttribute("src");
      document.documentElement.classList.remove("ns-viewer-open");
      if (lastTrigger) lastTrigger.focus();
    });
    dialog.addEventListener("keydown", function (e) {
      if (dialog.dataset.kind !== "image") return;
      if (e.key === "+" || e.key === "=") { setScale(state.scale + STEP); e.preventDefault(); }
      if (e.key === "-") { setScale(state.scale - STEP); e.preventDefault(); }
      if (e.key === "0") { reset(); e.preventDefault(); }
    });

    // Zoom & pan (image only)
    stage.addEventListener("wheel", function (e) {
      if (dialog.dataset.kind !== "image") return;
      e.preventDefault();
      setScale(state.scale * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e);
    }, { passive: false });
    stage.addEventListener("dblclick", function (e) {
      // Touch double-taps are handled in onPointerUp; browsers may also fire
      // dblclick for them, which would undo the zoom.
      if (dialog.dataset.kind !== "image" || lastPointerType === "touch") return;
      if (state.scale > 1) reset();
      else setScale(2.5, e);
    });
    stage.addEventListener("pointerdown", onPointerDown);
    stage.addEventListener("pointermove", onPointerMove);
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) {
      stage.addEventListener(t, onPointerUp);
    });
  }

  function apply() {
    // Keep the image within reach when zoomed.
    var rect = stage.getBoundingClientRect();
    var maxX = (rect.width * (state.scale - 1)) / 2;
    var maxY = (rect.height * (state.scale - 1)) / 2;
    state.x = Math.max(-maxX, Math.min(maxX, state.x));
    state.y = Math.max(-maxY, Math.min(maxY, state.y));
    img.style.transform = "translate(" + state.x + "px, " + state.y + "px) scale(" + state.scale + ")";
    zoomLabel.textContent = Math.round(state.scale * 100) + "%";
    stage.classList.toggle("is-zoomed", state.scale > 1);
  }

  function setScale(next, origin) {
    var prev = state.scale;
    next = Math.max(MIN, Math.min(MAX, next));
    if (origin && origin.clientX !== undefined) {
      // Zoom towards the pointer position.
      var rect = stage.getBoundingClientRect();
      var ox = origin.clientX - rect.left - rect.width / 2;
      var oy = origin.clientY - rect.top - rect.height / 2;
      state.x = ox - ((ox - state.x) * next) / prev;
      state.y = oy - ((oy - state.y) * next) / prev;
    }
    state.scale = next;
    if (next === 1) { state.x = 0; state.y = 0; }
    apply();
  }

  function reset() {
    state = { scale: 1, x: 0, y: 0 };
    apply();
  }

  var lastPointerType = "mouse";
  function onPointerDown(e) {
    lastPointerType = e.pointerType;
    if (dialog.dataset.kind !== "image") return;
    stage.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      var p = Array.from(pointers.values());
      gesture = { type: "pinch", dist: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), scale: state.scale };
    } else {
      gesture = { type: "pan", x: e.clientX, y: e.clientY, ox: state.x, oy: state.y, t: Date.now() };
    }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId) || !gesture) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.type === "pinch" && pointers.size === 2) {
      var p = Array.from(pointers.values());
      var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      setScale(gesture.scale * (dist / gesture.dist), { clientX: (p[0].x + p[1].x) / 2, clientY: (p[0].y + p[1].y) / 2 });
    } else if (gesture.type === "pan" && state.scale > 1) {
      state.x = gesture.ox + (e.clientX - gesture.x);
      state.y = gesture.oy + (e.clientY - gesture.y);
      apply();
    }
  }

  var lastTap = 0;
  function onPointerUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    // Double-tap to zoom on touch screens (dblclick is unreliable there).
    if (e.type === "pointerup" && e.pointerType === "touch" && gesture && gesture.type === "pan" && Math.abs(e.clientX - gesture.x) < 10 && Math.abs(e.clientY - gesture.y) < 10) {
      var now = Date.now();
      if (now - lastTap < 300) {
        if (state.scale > 1) reset();
        else setScale(2.5, e);
        lastTap = 0;
      } else lastTap = now;
    }
    gesture = pointers.size ? gesture : null;
  }

  function open(id, trigger) {
    var c = certs[id];
    if (!c) return false;
    if (!dialog) build();
    lastTrigger = trigger;
    titleEl.textContent = c.event;
    metaEl.textContent = [c.title, c.issuer, c.date].filter(Boolean).join(" · ");
    downloadLink.href = c.file;
    downloadLink.setAttribute("download", c.file.split("/").pop());
    downloadLink.setAttribute("aria-label", "Download certificate: " + c.event);
    openLink.href = c.file;
    openLink.setAttribute("aria-label", "Open original certificate in a new tab: " + c.event);
    dialog.dataset.kind = c.kind;
    reset();

    if (c.kind === "pdf") {
      // navigator.pdfViewerEnabled is false on most mobile browsers.
      var inline = navigator.pdfViewerEnabled !== false;
      zoomControls.hidden = true;
      img.hidden = true;
      frame.hidden = !inline;
      pdfFallback.hidden = inline;
      dialog.querySelector('[data-action="open-fallback"]').href = c.file;
      if (inline) frame.src = c.file + "#view=FitH";
    } else {
      zoomControls.hidden = false;
      frame.hidden = true;
      pdfFallback.hidden = true;
      img.hidden = false;
      img.alt = c.title + ": " + c.event + ", issued by " + c.issuer;
      img.src = c.file; // original file, full quality
    }
    document.documentElement.classList.add("ns-viewer-open");
    dialog.showModal();
    return true;
  }

  document.addEventListener("click", function (e) {
    var link = e.target.closest("[data-cert-open]");
    if (!link || e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
    if (open(link.getAttribute("data-cert-open"), link)) e.preventDefault();
  });
})();
