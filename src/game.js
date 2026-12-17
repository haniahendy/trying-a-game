/* Rendering, hand, drag and drop, profile and the match loop. */
(function () {
  "use strict";

  var E = window.Boodys, AI = window.BoodysAI;
  var canvas = document.getElementById("arena");
  var ctx = canvas.getContext("2d");
  var stage = document.getElementById("stage");
  var handEl = document.getElementById("hand");
  var overlay = document.getElementById("overlay");
  var sheet = document.getElementById("sheet");
  var clockEl = document.getElementById("clock");
  var phaseEl = document.getElementById("phase");
  var elixirEl = document.getElementById("elixir");
  var elixirNum = document.getElementById("elixir-num");

  var STORE_KEY = "boodys-profile-v1";
  var profile = loadProfile();
  var state = null;
  var ai = null;
  var hand = [];
  var nextCard = null;
  var deckQueue = [];
  var selected = -1;
  var drag = null;
  var last = 0, acc = 0;
  var scale = 1, offX = 0, offY = 0;
  var floaters = [];
  var muted = false;

  var ART = {
    bulwark:  { color: "#6f9bd1", shape: "square", label: "B" },
    slinger:  { color: "#c9a0e8", shape: "triangle", label: "S" },
    trio:     { color: "#8fd694", shape: "dot", label: "T" },
    ram:      { color: "#e8b27f", shape: "diamond", label: "R" },
    warden:   { color: "#7fb8e6", shape: "shield", label: "W" },
    longbow:  { color: "#e88fa8", shape: "triangle", label: "L" },
    sparks:   { color: "#f0d97a", shape: "dot", label: "s" },
    colossus: { color: "#b58fd6", shape: "square", label: "C" }
  };

  /* ---------- profile ---------- */
  function loadProfile() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }
  function saveProfile() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(profile)); } catch (e) {}
  }
  function paintProfile() {
    document.getElementById("gems").textContent = profile ? profile.gems : 0;
    document.getElementById("wins").textContent = profile ? profile.wins : 0;
  }

  if (!profile) { profile = { gems: 500, wins: 0, losses: 0 }; saveProfile(); }

  /* ---------- sound ---------- */
  var audio = null;
  function beep(freq, dur, type, gain) {
    if (muted) return;
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      var o = audio.createOscillator(), g = audio.createGain();
      o.type = type || "triangle";
      o.frequency.value = freq;
      g.gain.value = gain || 0.05;
      o.connect(g); g.connect(audio.destination);
      var t = audio.currentTime;
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.start(t); o.stop(t + dur);
    } catch (e) {}
  }
  document.getElementById("mute").addEventListener("click", function () {
    muted = !muted;
    this.innerHTML = muted ? "&#128263;" : "&#128266;";
  });

  /* ---------- hand ---------- */
  function shuffled(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function dealHand() {
    deckQueue = shuffled(E.DECK);
    hand = deckQueue.splice(0, 4);
    nextCard = deckQueue.shift();
  }

  function playCard(index) {
    var id = hand[index];
    if (!id) return;
    if (state.elixir[0] < E.CARDS[id].cost) return;
    hand[index] = nextCard;
    nextCard = deckQueue.length ? deckQueue.shift() : shuffled(E.DECK)[0];
    paintHand();
  }

  function paintHand() {
    handEl.innerHTML = "";
    hand.forEach(function (id, i) {
      var card = E.CARDS[id];
      var el = document.createElement("button");
      el.className = "card" + (state && state.elixir[0] < card.cost ? " off" : "");
      el.dataset.index = i;
      el.innerHTML = "<span class='cname'>" + card.name + "</span><span class='ccost'>" + card.cost + "</span>" +
        "<span class='art'>" + artSvg(id) + "</span>";
      el.addEventListener("pointerdown", function (ev) { beginDrag(ev, i); });
      el.addEventListener("click", function () { if (!drag) selectCard(i); });
      handEl.appendChild(el);
    });
    var nx = document.createElement("button");
    nx.className = "card next";
    nx.innerHTML = "<span class='cname'>Next</span><span class='art'>" + artSvg(nextCard) + "</span>";
    handEl.appendChild(nx);
  }


  /* The hero portrait: drawn here, in this file, from shapes. No photo is used or shipped. */
  function heroSvg(size) {
    var s = size || 26;
    return "<svg viewBox='0 0 120 120' width='" + s + "' height='" + s + "'>" +
      "<defs><clipPath id='hc" + s + "'><rect width='120' height='120' rx='14'/></clipPath></defs>" +
      "<g clip-path='url(#hc" + s + ")'>" +
      "<rect width='120' height='120' fill='#1b2a36'/>" +
      "<circle cx='60' cy='54' r='44' fill='#24384a'/>" +
      "<path d='M16 120 C16 98 34 88 60 88 C86 88 104 98 104 120 Z' fill='#26313f' stroke='#141b23' stroke-width='2.5'/>" +
      "<path d='M46 88 L60 104 L74 88' fill='#1d2734' stroke='#141b23' stroke-width='2'/>" +
      "<path d='M60 104 L60 120' stroke='#c9d2da' stroke-width='1.6'/>" +
      "<path d='M50 78 h20 v14 c0 4 -20 4 -20 0 z' fill='#c98f5f' stroke='#2a1e16' stroke-width='2'/>" +
      "<circle cx='33' cy='56' r='5.5' fill='#dda275' stroke='#2a1e16' stroke-width='2'/>" +
      "<circle cx='87' cy='56' r='5.5' fill='#dda275' stroke='#2a1e16' stroke-width='2'/>" +
      "<ellipse cx='60' cy='52' rx='27' ry='30' fill='#e2a878' stroke='#2a1e16' stroke-width='2.5'/>" +
      "<path d='M33 48 C33 24 47 18 60 18 C73 18 87 24 87 48 C87 40 80 33 60 33 C40 33 33 40 33 48 Z' fill='#1d1713' stroke='#120d0a' stroke-width='2'/>" +
      "<path d='M34 54 C34 82 46 93 60 93 C74 93 86 82 86 54 C86 72 80 78 74 78 C70 78 66 74 60 74 C54 74 50 78 46 78 C40 78 34 72 34 54 Z' fill='#241d18' stroke='#120d0a' stroke-width='2'/>" +
      "<path d='M47 62 C52 58 68 58 73 62 C68 66 52 66 47 62 Z' fill='#241d18'/>" +
      "<path d='M47 65 Q60 80 73 65 Q60 72 47 65 Z' fill='#ffffff' stroke='#3a1f16' stroke-width='1.8'/>" +
      "<ellipse cx='49' cy='49' rx='4.6' ry='5.2' fill='#241a12'/>" +
      "<ellipse cx='71' cy='49' rx='4.6' ry='5.2' fill='#241a12'/>" +
      "<circle cx='50.6' cy='47.4' r='1.5' fill='#fff'/>" +
      "<circle cx='72.6' cy='47.4' r='1.5' fill='#fff'/>" +
      "<path d='M42 41 Q49 37 56 41' stroke='#1d1713' stroke-width='2.6' fill='none' stroke-linecap='round'/>" +
      "<path d='M64 41 Q71 37 78 41' stroke='#1d1713' stroke-width='2.6' fill='none' stroke-linecap='round'/>" +
      "<path d='M60 52 q-3 7 1 9' stroke='#b87a4f' stroke-width='2' fill='none' stroke-linecap='round'/>" +
      "</g></svg>";
  }

  function artSvg(id) {
    if (id === "boody") return heroSvg(26);
    var a = ART[id] || { color: "#9db0bf", shape: "dot" };
    if (a.shape === "square") return "<svg viewBox='0 0 24 24'><rect x='4' y='4' width='16' height='16' rx='4' fill='" + a.color + "'/></svg>";
    if (a.shape === "triangle") return "<svg viewBox='0 0 24 24'><path d='M12 4l8 16H4z' fill='" + a.color + "'/></svg>";
    if (a.shape === "diamond") return "<svg viewBox='0 0 24 24'><path d='M12 3l8 9-8 9-8-9z' fill='" + a.color + "'/></svg>";
    if (a.shape === "shield") return "<svg viewBox='0 0 24 24'><path d='M12 3l8 3v7c0 5-4 8-8 8s-8-3-8-8V6z' fill='" + a.color + "'/></svg>";
    return "<svg viewBox='0 0 24 24'><circle cx='12' cy='12' r='7' fill='" + a.color + "'/></svg>";
  }

  function selectCard(i) {
    selected = selected === i ? -1 : i;
    Array.prototype.forEach.call(handEl.children, function (el, idx) {
      el.style.outline = idx === selected ? "2px solid #3ec9b0" : "none";
    });
  }

  function beginDrag(ev, i) {
    ev.preventDefault();
    selected = i;
    drag = { index: i, x: ev.clientX, y: ev.clientY };
    paintHand();
    Array.prototype.forEach.call(handEl.children, function (el, idx) {
      el.style.outline = idx === i ? "2px solid #3ec9b0" : "none";
    });
  }

  window.addEventListener("pointermove", function (ev) {
    if (!drag) return;
    drag.x = ev.clientX; drag.y = ev.clientY;
  });

  window.addEventListener("pointerup", function (ev) {
    if (!drag) return;
    var index = drag.index;
    var pt = screenToWorld(ev.clientX, ev.clientY);
    drag = null;
    if (pt && hand[index] && E.canDeployAt(state, 1, pt.x, pt.y) && state.elixir[0] >= E.CARDS[hand[index]].cost) {
      deployHuman(index, pt.x, pt.y);
    } else {
      selected = -1;
      paintHand();
    }
  });

  canvas.addEventListener("pointerdown", function (ev) {
    if (selected < 0) return;
    var pt = screenToWorld(ev.clientX, ev.clientY);
    if (pt) deployHuman(selected, pt.x, pt.y);
  });

  function deployHuman(index, x, y) {
    var id = hand[index];
    if (!id) return;
    if (state.elixir[0] < E.CARDS[id].cost) return;
    if (!E.canDeployAt(state, 1, x, y)) return;
    if (E.deploy(state, 1, id, x, y)) {
      beep(320, 0.09, "square", 0.04);
      hand[index] = nextCard;
      nextCard = deckQueue.length ? deckQueue.shift() : shuffled(E.DECK)[0];
      selected = -1;
      paintHand();
    }
  }

  /* ---------- coordinates ---------- */
  function layout() {
    var rect = stage.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    var scaleY = rect.height / E.H;
    var scaleX = rect.width / E.W;
    scale = Math.max(0.5, Math.min(scaleX, scaleY));
    var w = E.W * scale, h = E.H * scale;
    canvas.style.width = w + "px";
    canvas.style.height = h + "px";
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    offX = 0; offY = 0;
  }

  function screenToWorld(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var x = (clientX - rect.left) / rect.width * E.W;
    var y = (clientY - rect.top) / rect.height * E.H;
    if (x < 0 || x > E.W || y < 0 || y > E.H) return null;
    return { x: x, y: y };
  }

  /* ---------- drawing ---------- */
  function drawArena() {
    var g = ctx.createLinearGradient(0, 0, 0, E.H);
    g.addColorStop(0, "#16352f");
    g.addColorStop(0.5, "#1a4038");
    g.addColorStop(1, "#16352f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, E.W, E.H);

    /* lane texture */
    ctx.fillStyle = "rgba(255,255,255,0.03)";
    ctx.fillRect(6, 0, 2, E.H);
    ctx.fillRect(92, 0, 2, E.H);

    /* river */
    var rg = ctx.createLinearGradient(0, E.RIVER_TOP, 0, E.RIVER_BOTTOM);
    rg.addColorStop(0, "#1f5f8a");
    rg.addColorStop(0.5, "#2b7fb0");
    rg.addColorStop(1, "#1f5f8a");
    ctx.fillStyle = rg;
    ctx.fillRect(0, E.RIVER_TOP, E.W, E.RIVER_BOTTOM - E.RIVER_TOP);
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    for (var i = 0; i < 7; i++) {
      ctx.fillRect(8 + i * 13, E.RIVER_TOP + 4 + (i % 2) * 3, 8, 1);
    }

    /* bridges */
    E.BRIDGES.forEach(function (bx) {
      ctx.fillStyle = "#8a6a44";
      ctx.fillRect(bx - 7, E.RIVER_TOP - 2, 14, E.RIVER_BOTTOM - E.RIVER_TOP + 4);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillRect(bx - 7, E.RIVER_TOP - 2, 14, 1.5);
      ctx.fillRect(bx - 7, E.RIVER_BOTTOM + 0.5, 14, 1.5);
      ctx.strokeStyle = "rgba(0,0,0,0.25)";
      ctx.lineWidth = 0.6;
      for (var k = 1; k < 5; k++) {
        ctx.beginPath();
        ctx.moveTo(bx - 7, E.RIVER_TOP - 2 + k * 3);
        ctx.lineTo(bx + 7, E.RIVER_TOP - 2 + k * 3);
        ctx.stroke();
      }
    });
  }

  function drawTower(t, now) {
    var base = t.side === 1 ? "#2e9e86" : "#c9762a";
    var dark = t.side === 1 ? "#1b5f52" : "#8a4f1c";
    var w = t.kind === "king" ? 20 : 14, h = t.kind === "king" ? 18 : 14;
    var x = t.x - w / 2, y = t.y - h / 2;
    var shake = t.hp < t.max ? Math.sin(now / 90) * 0.4 : 0;

    if (!t.alive) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(x, y + h * 0.55, w, h * 0.45);
      return;
    }
    ctx.save();
    ctx.translate(shake, 0);
    ctx.fillStyle = dark;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = base;
    ctx.fillRect(x, y, w, h * 0.72);
    /* battlements */
    ctx.fillStyle = dark;
    for (var i = 0; i < 3; i++) ctx.fillRect(x + i * (w / 3), y - 2, w / 5, 3);
    /* flag */
    ctx.strokeStyle = "#d9e4ec";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(t.x, y - 2);
    ctx.lineTo(t.x, y - 9);
    ctx.stroke();
    ctx.fillStyle = t.side === 1 ? "#3ec9b0" : "#f0a04b";
    ctx.beginPath();
    ctx.moveTo(t.x, y - 9);
    ctx.lineTo(t.x + 5, y - 7.2);
    ctx.lineTo(t.x, y - 5.4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    /* health */
    var frac = Math.max(0, t.hp / t.max);
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(x, y + h + 2, w, 2);
    ctx.fillStyle = t.side === 1 ? "#3ec9b0" : "#f0a04b";
    ctx.fillRect(x, y + h + 2, w * frac, 2);
  }

  function drawHero(u, now) {
    var bob = Math.sin((now / 240) + u.id) * 0.5;
    var lunge = (now - (u.attackT || -9) * 1000) < 130 ? 1.1 : 0;
    var x = u.x, y = u.y + bob + lunge * (u.facing || 1) * -0.7;
    var flash = (now - (u.hitT || -9) * 1000) < 110;
    var r = 4.2;
    /* body */
    ctx.fillStyle = flash ? "#ffffff" : "#26313f";
    ctx.beginPath();
    ctx.moveTo(x - r, y + r * 1.5);
    ctx.lineTo(x - r * 0.8, y + r * 0.1);
    ctx.lineTo(x + r * 0.8, y + r * 0.1);
    ctx.lineTo(x + r, y + r * 1.5);
    ctx.closePath();
    ctx.fill();
    /* head */
    ctx.beginPath();
    ctx.arc(x, y - r * 0.5, r * 0.78, 0, Math.PI * 2);
    ctx.fillStyle = flash ? "#ffffff" : "#e2a878";
    ctx.fill();
    /* hair */
    ctx.beginPath();
    ctx.arc(x, y - r * 0.62, r * 0.8, Math.PI, 0);
    ctx.fillStyle = "#1d1713";
    ctx.fill();
    /* beard */
    ctx.beginPath();
    ctx.arc(x, y - r * 0.36, r * 0.62, 0.15, Math.PI - 0.15);
    ctx.fillStyle = "#241d18";
    ctx.fill();
    /* smile */
    ctx.strokeStyle = "#f4f7f9";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.arc(x, y - r * 0.42, r * 0.34, 0.5, Math.PI - 0.5);
    ctx.stroke();
    if (u.side === 2) {
      ctx.strokeStyle = "rgba(240,160,75,0.9)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.6, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (u.hp < u.maxHp) {
      var frac = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(x - r, y - r * 2.1, r * 2, 1.4);
      ctx.fillStyle = u.side === 1 ? "#7fe3cd" : "#f0a04b";
      ctx.fillRect(x - r, y - r * 2.1, r * 2 * frac, 1.4);
    }
  }

  function drawUnit(u, now) {
    if (u.card === "boody") { drawHero(u, now); return; }
    var a = ART[u.card] || { color: "#9db0bf", shape: "dot" };
    var r = u.card === "colossus" ? 5.4 : u.card === "bulwark" ? 4.6 : 3.4;
    var bob = Math.sin((now / 220) + u.id) * 0.5;
    var lunge = (now - (u.attackT || -9) * 1000) < 120 ? 1.2 : 0;
    var x = u.x, y = u.y + bob + lunge * (u.facing || 1) * -0.6;
    var flash = (now - (u.hitT || -9) * 1000) < 110;

    ctx.save();
    if (a.shape === "square") {
      ctx.fillStyle = flash ? "#ffffff" : a.color;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    } else if (a.shape === "triangle") {
      ctx.fillStyle = flash ? "#ffffff" : a.color;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.2);
      ctx.lineTo(x + r, y + r);
      ctx.lineTo(x - r, y + r);
      ctx.closePath();
      ctx.fill();
    } else if (a.shape === "diamond") {
      ctx.fillStyle = flash ? "#ffffff" : a.color;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 1.3);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r * 1.3);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fill();
    } else if (a.shape === "shield") {
      ctx.fillStyle = flash ? "#ffffff" : a.color;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y - r * 0.4);
      ctx.lineTo(x + r * 0.7, y + r);
      ctx.lineTo(x - r * 0.7, y + r);
      ctx.lineTo(x - r, y - r * 0.4);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = flash ? "#ffffff" : a.color;
      ctx.beginPath();
      ctx.arc(x, y, r * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (u.side === 2) {
      ctx.strokeStyle = "rgba(240,160,75,0.9)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.arc(x, y, r + 1.2, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    if (u.hp < u.maxHp) {
      var frac = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(x - r, y - r - 2.6, r * 2, 1.4);
      ctx.fillStyle = u.side === 1 ? "#7fe3cd" : "#f0a04b";
      ctx.fillRect(x - r, y - r - 2.6, r * 2 * frac, 1.4);
    }
  }

  function draw(now) {
    drawArena();
    state.towers.forEach(function (t) { drawTower(t, now); });
    state.units.forEach(function (u) { drawUnit(u, now); });
    state.projectiles.forEach(function (p) {
      var k = p.t / p.dur;
      ctx.fillStyle = p.side === 1 ? "#9ef2e0" : "#ffd39b";
      ctx.beginPath();
      ctx.arc(p.x + (p.tx - p.x) * k, p.y + (p.ty - p.y) * k, 1.1, 0, Math.PI * 2);
      ctx.fill();
    });
    floaters.forEach(function (f) {
      var age = (now - f.t0) / 900;
      if (age > 1) return;
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = f.color;
      ctx.font = "600 5px -apple-system,Segoe UI,Roboto,sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(f.text, f.x, f.y - age * 8);
      ctx.globalAlpha = 1;
    });
    floaters = floaters.filter(function (f) { return (now - f.t0) / 900 <= 1; });

    if (drag) {
      var pt = screenToWorld(drag.x, drag.y);
      if (pt) {
        var ok = E.canDeployAt(state, 1, pt.x, pt.y);
        ctx.fillStyle = ok ? "rgba(62,201,176,0.25)" : "rgba(240,90,90,0.2)";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ok ? "#3ec9b0" : "#f05a5a";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    } else if (selected >= 0) {
      ctx.fillStyle = "rgba(62,201,176,0.06)";
      ctx.fillRect(0, E.RIVER_BOTTOM, E.W, E.H - E.RIVER_BOTTOM);
    }
  }

  /* ---------- hud ---------- */
  function paintHud() {
    var e = state.elixir[0];
    elixirEl.style.width = (e / E.ELIXIR_MAX * 100).toFixed(1) + "%";
    elixirNum.textContent = Math.floor(e);
    var left = E.clock(state);
    clockEl.textContent = Math.floor(left / 60) + ":" + ("0" + Math.floor(left % 60)).slice(-2);
    phaseEl.textContent = state.phase === "overtime" ? "Overtime" : "Regulation";
    paintCrowns("crowns-you", state.crowns[0], true);
    paintCrowns("crowns-ai", state.crowns[1], false);
    Array.prototype.forEach.call(handEl.children, function (el, idx) {
      if (el.classList.contains("next")) return;
      var id = hand[idx];
      if (!id) return;
      el.classList.toggle("off", e < E.CARDS[id].cost);
    });
  }

  function paintCrowns(elId, n, mine) {
    var el = document.getElementById(elId);
    var html = "";
    for (var i = 0; i < 3; i++) {
      html += "<svg class='crown" + (i < n ? " on" : "") + "' viewBox='0 0 24 24' fill='" + (mine ? "#3ec9b0" : "#f0a04b") + "'><path d='M3 18h18l-2-9-4 3-3-6-3 6-4-3z'/></svg>";
    }
    el.innerHTML = html;
  }

  /* ---------- match ---------- */
  function startMatch() {
    state = E.createMatch();
    ai = AI.createPolicy(2);
    dealHand();
    selected = -1;
    overlay.classList.remove("show");
    paintHand();
    paintHud();
  }

  function endMatch() {
    var win = state.winner === 1, draw = state.winner === 0;
    var gained = win ? 40 : draw ? 10 : 5;
    if (profile) {
      profile.gems += gained;
      if (win) profile.wins++; else if (!draw) profile.losses++;
      saveProfile();
      paintProfile();
    }
    beep(win ? 660 : 220, 0.5, "sine", 0.06);
    setTimeout(function () { beep(win ? 880 : 180, 0.6, "sine", 0.05); }, 160);
    sheet.innerHTML =
      "<h2>" + (win ? "Victory" : draw ? "Draw" : "Defeat") + "</h2>" +
      "<div class='crownrow'>" + crownsRow(state.crowns[0], "#3ec9b0") + "</div>" +
      "<p>" + (win ? "You took " + state.crowns[0] + " crown" + (state.crowns[0] === 1 ? "" : "s") + "."
        : draw ? "Nobody broke through." : "The opponent took " + state.crowns[1] + " crown" + (state.crowns[1] === 1 ? "" : "s") + ".") + "</p>" +
      "<div class='rewards'>+" + gained + " gems</div>" +
      "<button id='again'>Play again</button>";
    overlay.classList.add("show");
    document.getElementById("again").addEventListener("click", startMatch);

  }

  function crownsRow(n, color) {
    var html = "";
    for (var i = 0; i < 3; i++) {
      html += "<svg class='" + (i < n ? "on" : "") + "' viewBox='0 0 24 24' fill='" + color + "'><path d='M3 18h18l-2-9-4 3-3-6-3 6-4-3z'/></svg>";
    }
    return html;
  }

  function frame(now) {
    if (!last) last = now;
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    var wasOver = state.over;
    while (acc >= E.TICK) {
      if (!state.over) ai.decide(state, 2, E.TICK);
      E.step(state, E.TICK);
      acc -= E.TICK;
    }
    paintHud();
    draw(now);
    if (state.over && !wasOver) endMatch();
    requestAnimationFrame(frame);
  }

  window.addEventListener("resize", layout);
  paintProfile();
  layout();
  startMatch();
  requestAnimationFrame(frame);

})();
