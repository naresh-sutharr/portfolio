/***************************************************
  NARESH.EXE: the interactive developer experience.
  A full-screen <dialog> with a rotating 3D technology constellation
  (projects <-> technologies <-> milestones) and a working terminal.
  All data is read from the page itself, so there is a single source of
  truth. Opened by any [data-exe-open] control, or Ctrl/Cmd + K.
***************************************************/
(function () {
  "use strict";

  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dlg = null, out, input, canvas, ctx, nodeCard, opener = null;
  var history = [], hIdx = -1, data = null, graph = null, animId = 0;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return [].slice.call((root || document).querySelectorAll(sel)); }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, " ").trim() : ""; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------------- Data from the page ---------------- */
  function canon(t) {
    var s = t.toLowerCase().replace(/\s*\(.*?\)/g, "").replace(/\breact(\.js)?( \d+)?\b.*/, "react").replace(/\.js$/, "").trim();
    if (s === "express") return "express";
    if (s === "jwt" || s === "jwt authentication") return "jwt auth";
    return s;
  }
  function collect() {
    var projects = $$(".ns-case").map(function (a, i) {
      var h = $(".ns-case-title", a);
      return {
        n: i + 1,
        id: h ? h.id : "",
        title: txt(h),
        cat: txt($(".ns-case-cat", a)),
        desc: txt($(".ns-case-desc", a)),
        contrib: txt($(".ns-case-contrib", a)).replace(/^My Contribution:\s*/, ""),
        tags: $$(".ns-tag", a).map(txt),
        links: $$(".ns-case-links a", a).map(function (l) { return { href: l.getAttribute("href"), label: txt(l) }; }),
        color: (getComputedStyle(a).getPropertyValue("--p") || "#ff6a1a").trim(),
      };
    });
    var hacks = $$(".ns-hack-item").map(function (li, i) {
      return { n: i + 1, id: li.id, title: txt($("h3", li)), status: txt($(".ns-status-pill", li)), meta: $$(".ns-hack-meta li", li).map(txt).join(" · ") };
    });
    var skills = $$(".ns-skill-group").map(function (g) { return { group: txt($("h3", g)), items: $$(".ns-skill-chip", g).map(txt) }; });
    var hi = $$(".ns-hi-stat").map(function (s) { return { label: txt($("dt", s)), value: txt($("dd", s)) }; });
    var founder = { org: txt($(".ns-founder-org")), role: txt($(".ns-founder-role")), copy: $$(".ns-founder-copy p").map(txt), url: ($(".ns-founder-actions a") || {}).href || "https://groww-it.com/" };
    return { projects: projects, hacks: hacks, skills: skills, hi: hi, founder: founder };
  }

  /* ---------------- Constellation graph ---------------- */
  function buildGraph(d) {
    var nodes = [], links = [], techIndex = {};
    var core = { id: "core", label: "NARESH", kind: "core", r: 0, x: 0, y: 0, z: 0 };
    nodes.push(core);
    var golden = Math.PI * (3 - Math.sqrt(5));
    d.projects.forEach(function (p, i) {
      var a = (i / d.projects.length) * Math.PI * 2;
      var n = { id: "p" + i, label: p.title.split(":").pop().replace(/—.*$/, "").trim(), kind: "project", ref: p, color: p.color, x: Math.cos(a) * 0.55, y: (i % 2 ? 0.12 : -0.12), z: Math.sin(a) * 0.55 };
      nodes.push(n);
      links.push([core, n]);
      p.tags.forEach(function (t) {
        var k = canon(t);
        if (!techIndex[k]) { techIndex[k] = { id: "t" + k, label: t.replace(/ \d+$/, ""), kind: "tech", projects: [] }; nodes.push(techIndex[k]); }
        techIndex[k].projects.push(p);
        links.push([n, techIndex[k]]);
      });
    });
    d.skills.forEach(function (g) {
      g.items.forEach(function (t) {
        var k = canon(t);
        if (!techIndex[k]) { techIndex[k] = { id: "t" + k, label: t, kind: "tech", projects: [] }; nodes.push(techIndex[k]); }
        techIndex[k].group = g.group;
      });
    });
    var techs = nodes.filter(function (n) { return n.kind === "tech"; });
    techs.forEach(function (n, i) {
      var y = 1 - (i / (techs.length - 1)) * 2, rad = Math.sqrt(1 - y * y), th = golden * i;
      n.x = Math.cos(th) * rad; n.y = y * 0.9; n.z = Math.sin(th) * rad;
    });
    [["Groww-IT", "founder", "#experience"], ["HackIndia", "hackindia", "#achievements"], ["6 Hackathons", "journey", "#hackathons"]].forEach(function (m, i) {
      var a = Math.PI / 2 + i * (Math.PI * 2 / 3);
      var n = { id: "m" + i, label: m[0], kind: "mile", cmd: m[1], href: m[2], x: Math.cos(a) * 0.28, y: 0.45 - i * 0.45, z: Math.sin(a) * 0.28 };
      nodes.push(n);
      links.push([core, n]);
    });
    return { nodes: nodes, links: links, techIndex: techIndex };
  }

  var rot = { y: 0.4, x: -0.25 }, vel = { y: 0.0025, x: 0 }, drag = null, hoverNode = null, selected = null, W = 0, H = 0, DPR = 1;

  function sizeCanvas() {
    var r = canvas.getBoundingClientRect();
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  }

  function project(n) {
    var cy = Math.cos(rot.y), sy = Math.sin(rot.y), cx = Math.cos(rot.x), sx = Math.sin(rot.x);
    var x = n.x * cy - n.z * sy, z = n.x * sy + n.z * cy;
    var y = n.y * cx - z * sx; z = n.y * sx + z * cx;
    var R = Math.min(W, H) * 0.38, f = 2.6 / (2.6 + z);
    n.sx = W / 2 + x * R * f; n.sy = H / 2 + y * R * f; n.depth = z; n.f = f;
  }

  function related(n) {
    if (!selected) return true;
    if (n === selected) return true;
    return graph.links.some(function (l) { return (l[0] === selected && l[1] === n) || (l[1] === selected && l[0] === n); });
  }

  function draw() {
    animId = requestAnimationFrame(draw);
    if (!drag) { rot.y += vel.y; rot.x += vel.x; vel.x *= 0.95; if (Math.abs(vel.y) > 0.0025) vel.y *= 0.96; }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    graph.nodes.forEach(project);

    graph.links.forEach(function (l) {
      var a = l[0], b = l[1];
      var on = selected && (a === selected || b === selected);
      var alpha = on ? 0.75 : selected ? 0.04 : 0.1 + 0.12 * (1 - (a.depth + b.depth) / 2);
      ctx.strokeStyle = on ? (selected.color || "rgba(255,139,77,1)") : "rgba(255,238,222," + alpha.toFixed(3) + ")";
      ctx.globalAlpha = on ? 0.8 : 1;
      ctx.lineWidth = on ? 1.4 : 1;
      ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
    });
    ctx.globalAlpha = 1;

    var order = graph.nodes.slice().sort(function (a, b) { return b.depth - a.depth; });
    order.forEach(function (n) {
      var dim = selected && !related(n);
      var base = n.kind === "core" ? 16 : n.kind === "project" ? 7 : n.kind === "mile" ? 6 : 3.2;
      var r = base * n.f * (n === hoverNode ? 1.5 : 1);
      var col = n.kind === "core" ? "#ff6a1a" : n.kind === "project" ? n.color : n.kind === "mile" ? "#6ee7b7" : "#d9d3cb";
      ctx.globalAlpha = dim ? 0.15 : Math.min(1, 0.45 + n.f * 0.4);
      if (n.kind !== "tech" || n === hoverNode) {
        var g = ctx.createRadialGradient(n.sx, n.sy, 0, n.sx, n.sy, r * 3.2);
        g.addColorStop(0, col); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(n.sx, n.sy, r * 3.2, 0, 6.283); ctx.fill();
      }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(n.sx, n.sy, r, 0, 6.283); ctx.fill();
      var showLabel = n.kind !== "tech" || n === hoverNode || (selected && related(n) && !dim) || n.f > 1.05;
      if (showLabel && !dim) {
        ctx.font = (n.kind === "core" ? "700 13px " : n.kind === "tech" ? "500 11px " : "600 12px ") + "ui-monospace, Consolas, monospace";
        ctx.fillStyle = n.kind === "tech" ? "rgba(217,211,203,.85)" : "#f5f0e9";
        ctx.textAlign = "center";
        ctx.fillText(n.label, n.sx, n.sy - r - 8);
      }
    });
    ctx.globalAlpha = 1;
  }

  function pick(x, y) {
    var best = null, bd = 22 * 22;
    graph.nodes.forEach(function (n) {
      var dx = n.sx - x, dy = n.sy - y, d = dx * dx + dy * dy;
      if (d < bd && n.depth < 0.9) { bd = d; best = n; }
    });
    return best;
  }

  function showNode(n) {
    if (!n) { nodeCard.classList.remove("is-on"); return; }
    var html = "";
    if (n.kind === "project") html = "<small>Project</small><b>" + esc(n.ref.title) + "</b>" + esc(n.ref.tags.join(" · "));
    else if (n.kind === "tech") html = "<small>Technology" + (n.group ? " · " + esc(n.group) : "") + "</small><b>" + esc(n.label) + "</b>" + (n.projects.length ? "Used in " + esc(n.projects.map(function (p) { return p.title.split(":").pop().trim(); }).join(", ")) : "Part of the verified stack");
    else if (n.kind === "mile") html = "<small>Milestone</small><b>" + esc(n.label) + "</b>Click to open in the terminal";
    else html = "<small>Identity</small><b>Naresh Suthar</b>Full-Stack Developer · Founder, Groww-IT";
    nodeCard.innerHTML = html;
    nodeCard.classList.add("is-on");
  }

  function bindMap() {
    var lastX = 0, lastY = 0, moved = 0;
    canvas.addEventListener("pointerdown", function (e) {
      drag = { x: e.clientX, y: e.clientY }; lastX = e.clientX; lastY = e.clientY; moved = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", function (e) {
      var r = canvas.getBoundingClientRect();
      if (drag) {
        var dx = e.clientX - lastX, dy = e.clientY - lastY;
        moved += Math.abs(dx) + Math.abs(dy);
        rot.y += dx * 0.008; rot.x = Math.max(-1.2, Math.min(1.2, rot.x + dy * 0.006));
        vel.y = dx * 0.0012; vel.x = dy * 0.0006;
        lastX = e.clientX; lastY = e.clientY;
        return;
      }
      var n = pick(e.clientX - r.left, e.clientY - r.top);
      if (n !== hoverNode) {
        hoverNode = n;
        showNode(n || selected);
        if (window.NSFX) window.NSFX.setCursorLabel(n ? "Interact" : null);
      }
    });
    canvas.addEventListener("pointerup", function (e) {
      var r = canvas.getBoundingClientRect();
      drag = null;
      if (moved > 6) return;
      var n = pick(e.clientX - r.left, e.clientY - r.top);
      selectNode(n);
    });
    canvas.addEventListener("pointerleave", function () {
      hoverNode = null;
      if (window.NSFX) window.NSFX.setCursorLabel(null);
      showNode(selected);
    });
  }

  function selectNode(n) {
    selected = n && n.kind !== "core" ? n : null;
    showNode(selected);
    if (!n) return;
    if (n.kind === "project") run("open " + n.ref.n, true);
    else if (n.kind === "tech") run("stack " + n.label, true);
    else if (n.kind === "mile") run(n.cmd, true);
    else run("whoami", true);
  }

  /* ---------------- Terminal ---------------- */
  function line(html, cls) {
    var d = document.createElement("div");
    d.className = "ns-exe-line" + (cls ? " " + cls : "");
    d.innerHTML = html;
    out.appendChild(d);
    out.scrollTop = out.scrollHeight;
    return d;
  }
  function gap() { var d = document.createElement("div"); d.className = "ns-exe-gap"; out.appendChild(d); }
  function btn(cmd, label) { return '<button type="button" class="t-btn" data-run="' + esc(cmd) + '">' + esc(label || cmd) + "</button>"; }
  function link(href, label) {
    var ext = /^https?:/.test(href);
    return '<a class="t-link" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : ' data-goto="' + esc(href) + '"') + ">" + esc(label) + "</a>";
  }
  function bar(n, total) { var s = ""; for (var i = 0; i < total; i++) s += i < n ? "█" : "░"; return '<span class="t-bar">' + s + "</span>"; }

  var COMMANDS = {
    help: function () {
      line('<span class="t-head">Available commands</span>');
      [["whoami", "who is Naresh Suthar"], ["projects", "list every project"], ["open <n>", "open a project case file"], ["founder", "Groww-IT, the company Naresh founded"], ["hackindia", "leaderboard stats"], ["journey", "the six hackathons"], ["stack [tech]", "technologies, or where one is used"], ["contact", "ways to reach Naresh"], ["goto <section>", "jump to a section of the site"], ["clear", "clear the screen"], ["exit", "close NARESH.EXE"]].forEach(function (c) {
        line("  " + btn(c[0].split(" ")[0]) + '<span class="t-dim">  ' + esc(c[1]) + "</span>");
      });
      line('<span class="t-dim">Tip: click stars in the constellation, use ↑/↓ for history and Tab to complete.</span>');
    },
    whoami: function () {
      line('<span class="t-big">Naresh Suthar</span>');
      line("Full-Stack Developer · <span class=\"t-acc\">Founder, Groww-IT</span> · CSE student at Parul University (2025–2029)");
      line('<span class="t-dim">Builds web systems from database schema to production deployment: React, Node.js, Express, PostgreSQL, MongoDB.</span>');
      line("Next: " + btn("projects") + btn("founder") + btn("hackindia"));
    },
    projects: function () {
      line('<span class="t-head">' + data.projects.length + " projects</span>");
      data.projects.forEach(function (p) {
        line("  " + btn("open " + p.n, String(p.n).padStart(2, "0")) + " " + esc(p.title) + ' <span class="t-dim">· ' + esc(p.cat) + "</span>");
      });
    },
    open: function (arg) {
      var q = (arg || "").toLowerCase().trim();
      var p = data.projects.filter(function (x) { return String(x.n) === q || x.title.toLowerCase().indexOf(q) > -1; })[0];
      if (!q || !p) { line('<span class="t-warn">usage: open &lt;number|name&gt;</span> try ' + btn("projects")); return; }
      selected = graph.nodes.filter(function (n) { return n.ref === p; })[0] || selected;
      showNode(selected);
      line('<span class="t-big" style="color:' + esc(p.color) + '">' + esc(p.title) + "</span>");
      line('<span class="t-dim">' + esc(p.cat) + "</span>");
      line(esc(p.desc));
      if (p.contrib) line('<span class="t-acc">my role</span> ' + esc(p.contrib));
      line('<span class="t-acc">stack</span> ' + p.tags.map(function (t) { return btn("stack " + t, t); }).join(""));
      var links = p.links.map(function (l) { return link(l.href, l.label + " ↗"); });
      links.push(link("#" + p.id, "view on the page ↓"));
      line('<span class="t-acc">links</span> ' + links.join("  "));
    },
    founder: function () {
      line('<span class="t-big">' + esc(data.founder.org || "Groww-IT") + "</span>");
      line('<span class="t-ok">● ' + esc(data.founder.role || "Founder") + "</span>");
      data.founder.copy.forEach(function (c) { line(esc(c)); });
      line(link(data.founder.url, "groww-it.com ↗") + "  " + link("#experience", "founder section ↓"));
    },
    hackindia: function () {
      line('<span class="t-head">HackIndia leaderboard</span> <span class="t-dim">(as shown on the profile at the time; positions change)</span>');
      data.hi.forEach(function (s) {
        var lvl = /Level (\d+)/.exec(s.value);
        line("  " + esc(s.label.padEnd(26, " ")) + ' <span class="t-acc">' + esc(s.value.replace(/\s+/g, " ")) + "</span>" + (lvl ? "  " + bar(+lvl[1], +lvl[1]) : ""));
      });
      line(link("https://lnkd.in/dytWGwn6", "HackIndia profile ↗") + "  " + link("#achievements", "achievement section ↓"));
    },
    journey: function () {
      line('<span class="t-head">Hackathon journey</span>');
      data.hacks.forEach(function (h) {
        line("  " + String(h.n).padStart(2, "0") + " " + link("#" + h.id, h.title) + ' <span class="t-dim">· ' + esc(h.status) + "</span>");
      });
    },
    stack: function (arg) {
      var q = (arg || "").trim();
      if (!q) {
        data.skills.forEach(function (g) { line('<span class="t-acc">' + esc(g.group) + "</span> " + g.items.map(function (t) { return btn("stack " + t, t); }).join("")); });
        return;
      }
      var t = graph.techIndex[canon(q)];
      if (!t) { line('<span class="t-warn">no match for "' + esc(q) + '"</span>. Try ' + btn("stack")); return; }
      selected = t; showNode(t);
      line('<span class="t-head">' + esc(t.label) + "</span>" + (t.group ? ' <span class="t-dim">· ' + esc(t.group) + "</span>" : ""));
      if (t.projects.length) line("used in " + t.projects.map(function (p) { return btn("open " + p.n, p.title.split(":").pop().trim()); }).join(""));
      else line('<span class="t-dim">listed in the verified stack; no project on this page tags it yet.</span>');
    },
    contact: function () {
      line(link("mailto:ns680578@gmail.com", "ns680578@gmail.com") + "  " + link("tel:+918764361145", "+91 87643 61145"));
      line(link("https://github.com/naresh-sutharr", "GitHub ↗") + "  " + link("https://www.linkedin.com/in/naresh-suthar-579b00365/", "LinkedIn ↗") + "  " + link("#contact", "contact form ↓"));
    },
    goto: function (arg) {
      var map = { about: "#about", work: "#projects", projects: "#projects", founder: "#experience", "groww-it": "#experience", hackindia: "#achievements", journey: "#hackathons", hackathons: "#hackathons", certificates: "#certificates", skills: "#skills", contact: "#contact", top: "#main-content" };
      var h = map[(arg || "").toLowerCase().trim()];
      if (!h) { line('<span class="t-warn">sections:</span> ' + Object.keys(map).map(function (k) { return btn("goto " + k, k); }).join("")); return; }
      jump(h);
    },
    clear: function () { out.innerHTML = ""; },
    exit: function () { close(); },
    sudo: function (arg) {
      if (/hire/.test(arg || "")) { line('<span class="t-ok">permission granted.</span> opening the contact channel…'); setTimeout(function () { jump("#contact"); }, 700); }
      else line('<span class="t-warn">nice try.</span> guests can run ' + btn("help"));
    },
  };
  COMMANDS.ls = COMMANDS.projects;
  COMMANDS.skills = COMMANDS.stack;
  COMMANDS.hackathons = COMMANDS.journey;
  COMMANDS["groww-it"] = COMMANDS.founder;

  function run(raw, fromMap) {
    var cmd = String(raw).trim();
    if (!cmd) return;
    history.unshift(cmd); hIdx = -1;
    gap();
    line(esc(cmd), "t-cmd");
    var parts = cmd.split(/\s+/), name = parts.shift().toLowerCase(), arg = parts.join(" ");
    var fn = COMMANDS[name];
    if (fn) fn(arg); else line('<span class="t-warn">command not found: ' + esc(name) + "</span>. Type " + btn("help"));
    if (!fromMap && name !== "open" && name !== "stack") { selected = null; showNode(null); }
  }

  function jump(hash) {
    close();
    var el = document.querySelector(hash);
    if (el) setTimeout(function () { el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); }, 80);
  }

  function boot() {
    var lines = [
      '<span class="t-dim">NARESH.EXE v2027.1 · interactive developer experience</span>',
      'mounting /projects <span class="t-ok">' + data.projects.length + " found</span>",
      'linking /hackathons <span class="t-ok">' + data.hacks.length + " sprints</span>",
      'loading /founder <span class="t-ok">groww-it</span>',
      'indexing /stack <span class="t-ok">' + Object.keys(graph.techIndex).length + " technologies</span>",
      '<span class="t-acc">ready.</span> Type a command, or try ' + btn("whoami") + btn("projects") + btn("help"),
    ];
    if (reduced) { lines.forEach(function (l) { line(l); }); return; }
    lines.forEach(function (l, i) { setTimeout(function () { line(l); }, 90 * i); });
  }

  /* ---------------- Dialog ---------------- */
  function build() {
    dlg = document.createElement("dialog");
    dlg.className = "ns-exe";
    dlg.setAttribute("aria-labelledby", "exe-title");
    dlg.innerHTML =
      '<div class="ns-exe-shell">' +
      '<div class="ns-exe-bar"><span class="ns-exe-dots" aria-hidden="true"><i></i><i></i><i></i></span>' +
      '<h2 class="ns-exe-title" id="exe-title">NARESH.EXE<span>the digital universe</span></h2>' +
      '<span class="ns-exe-sys" aria-hidden="true">v2027.1 · <b>online</b></span>' +
      '<button type="button" class="ns-exe-close" aria-label="Close NARESH.EXE"><i class="ph ph-x" aria-hidden="true"></i></button></div>' +
      '<div class="ns-exe-body">' +
      '<section class="ns-exe-map" aria-label="Technology constellation. Use the terminal commands for an accessible version.">' +
      '<canvas class="ns-exe-canvas" aria-hidden="true"></canvas>' +
      '<div class="ns-exe-map-head" aria-hidden="true"><p>// constellation</p><p class="ns-exe-legend"><span class="is-project">projects</span><span class="is-tech">technologies</span><span class="is-mile">milestones</span></p></div>' +
      '<div class="ns-exe-node" aria-live="polite"></div>' +
      '<p class="ns-exe-map-hint" aria-hidden="true">drag to rotate · click a star</p></section>' +
      '<section class="ns-exe-term" aria-label="Terminal">' +
      '<div class="ns-exe-out" role="log" aria-live="polite" tabindex="0"></div>' +
      '<div class="ns-exe-quick" role="group" aria-label="Quick commands"></div>' +
      '<form class="ns-exe-form" autocomplete="off"><label class="ns-exe-prompt" for="exe-input">guest@naresh.exe:~$</label>' +
      '<input id="exe-input" class="ns-exe-input" type="text" autocapitalize="off" spellcheck="false" enterkeyhint="send" aria-describedby="exe-title" /></form>' +
      "</section></div></div>";
    document.body.appendChild(dlg);

    out = $(".ns-exe-out", dlg);
    input = $(".ns-exe-input", dlg);
    canvas = $(".ns-exe-canvas", dlg);
    ctx = canvas.getContext("2d");
    nodeCard = $(".ns-exe-node", dlg);

    var quick = $(".ns-exe-quick", dlg);
    ["whoami", "projects", "founder", "hackindia", "journey", "stack", "contact", "help"].forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "ns-exe-cmd"; b.textContent = c; b.setAttribute("data-run", c);
      quick.appendChild(b);
    });

    $(".ns-exe-close", dlg).addEventListener("click", close);
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); });
    dlg.addEventListener("click", function (e) {
      if (e.target === dlg) return close();
      var r = e.target.closest("[data-run]");
      if (r) { run(r.getAttribute("data-run")); input.focus({ preventScroll: true }); return; }
      var g = e.target.closest("[data-goto]");
      if (g) { e.preventDefault(); jump(g.getAttribute("data-goto")); }
    });
    $(".ns-exe-form", dlg).addEventListener("submit", function (e) {
      e.preventDefault();
      run(input.value);
      input.value = "";
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowUp") { e.preventDefault(); hIdx = Math.min(hIdx + 1, history.length - 1); input.value = history[hIdx] || ""; }
      else if (e.key === "ArrowDown") { e.preventDefault(); hIdx = Math.max(hIdx - 1, -1); input.value = hIdx < 0 ? "" : history[hIdx]; }
      else if (e.key === "Tab") {
        var v = input.value.trim().toLowerCase();
        var m = Object.keys(COMMANDS).filter(function (k) { return v && k.indexOf(v) === 0; });
        if (m.length) { e.preventDefault(); input.value = m[0] + " "; }
      }
    });
    bindMap();
    window.addEventListener("resize", function () { if (dlg.open) sizeCanvas(); });
  }

  function open(initial) {
    if (!dlg) build();
    if (dlg.open) return;
    data = collect();
    graph = buildGraph(data);
    opener = document.activeElement;
    out.innerHTML = "";
    selected = null; showNode(null);
    dlg.showModal();
    document.documentElement.classList.add("ns-exe-open");
    if (window.NSFX) {
      window.NSFX.pauseAmbient();
      var c = window.NSFX.cursorEl();
      if (c) dlg.appendChild(c);
    }
    sizeCanvas();
    cancelAnimationFrame(animId);
    if (reduced) { vel.y = 0; draw(); cancelAnimationFrame(animId); } else draw();
    boot();
    if (initial) setTimeout(function () { run(initial); }, reduced ? 0 : 650);
    setTimeout(function () { input.focus({ preventScroll: true }); }, 60);
  }

  function close() {
    if (!dlg || !dlg.open) return;
    cancelAnimationFrame(animId);
    dlg.close();
    document.documentElement.classList.remove("ns-exe-open");
    if (window.NSFX) {
      var c = window.NSFX.cursorEl();
      if (c) document.body.appendChild(c);
      window.NSFX.setCursorLabel(null);
      window.NSFX.resumeAmbient();
    }
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-exe-open]");
    if (!t) return;
    e.preventDefault();
    var drawer = document.getElementById("mobile-drawer");
    if (drawer && drawer.classList.contains("is-open")) { var cb = drawer.querySelector(".ns-drawer-close"); if (cb) cb.click(); }
    open(t.getAttribute("data-exe-open") || "");
  });
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && (e.key === "k" || e.key === "K")) {
      e.preventDefault();
      if (dlg && dlg.open) close(); else open("");
    }
  });
})();
