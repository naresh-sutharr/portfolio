/* Runs before the stylesheet paints: applies a saved theme choice (light is the default). Classic script, no module. */
try { if (localStorage.getItem("ns-theme") === "midnight") document.documentElement.classList.add("midnight"); } catch (e) {}
