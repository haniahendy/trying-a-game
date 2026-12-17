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
  var tellEl = document.getElementById("ai-reason");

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
  var paused = true;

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

  if (!profile) { profile = { gems: 500, wins: 0, losses: 0 }; }
  if (!profile.difficulty || !AI.DIFFICULTIES[profile.difficulty]) profile.difficulty = AI.DEFAULT_DIFFICULTY;
  saveProfile();

  /* ---------- difficulty ---------- */
  var LEVELS = ["easy", "normal", "hard"];

  function levelButtons() {
    return LEVELS.map(function (k) {
      var p = AI.DIFFICULTIES[k];
      return "<button class='lvlbtn" + (profile.difficulty === k ? " on" : "") + "' data-level='" + k + "'>" +
        p.label + "<small>" + p.blurb + "</small></button>";
    }).join("");
  }

  function paintLevel() {
    var el = document.getElementById("lvl");
    if (el) el.textContent = AI.DIFFICULTIES[profile.difficulty].label;
  }

  function applyLevel(level) {
    profile.difficulty = level;
    saveProfile();
    paintLevel();
    if (ai) ai = AI.createPolicy(2, profile.difficulty);
  }

  function bindLevelButtons(rootEl) {
    Array.prototype.forEach.call(rootEl.querySelectorAll(".lvlbtn"), function (b) {
      b.addEventListener("click", function () {
        applyLevel(b.dataset.level);
        Array.prototype.forEach.call(rootEl.querySelectorAll(".lvlbtn"), function (x) {
          x.classList.toggle("on", x === b);
        });
      });
    });
  }

  var lvlEl = document.getElementById("lvl");
  if (lvlEl) {
    lvlEl.addEventListener("click", function () {
      var i = LEVELS.indexOf(profile.difficulty);
      applyLevel(LEVELS[(i + 1) % LEVELS.length]);
    });
  }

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
    if (id === "boody") return heroSvg(24);
    var a = ART[id] || { color: "#9db0bf", shape: "dot" };
    if (a.shape === "square") return "<svg viewBox='0 0 24 24'><rect x='4' y='4' width='16' height='16' rx='4' fill='" + a.color + "'/></svg>";
    if (a.shape === "triangle") return "<svg viewBox='0 0 24 24'><path d='M12 4l8 16H4z' fill='" + a.color + "'/></svg>";
    if (a.shape === "diamond") return "<svg viewBox='0 0 24 24'><path d='M12 3l8 9-8 9-8-9z' fill='" + a.color + "'/></svg>";
    if (a.shape === "shield") return "<svg viewBox='0 0 24 24'><path d='M12 3l8 3v7c0 5-4 8-8 8s-8-3-8-8V6z' fill='" + a.color + "'/></svg>";
    return "<svg viewBox='0 0 24 24'><circle cx='12' cy='12' r='7' fill='" + a.color + "'/></svg>";
  }

  /* Input. A tap on a card selects it, a tap on your half drops it. Dragging still
     works too: press a card, drag onto the field, let go. Taps must not depend on
     a click event, because the hand is rebuilt while the finger is still down. */
  var TAP_SLOP = 12;

  function paintSelection() {
    Array.prototype.forEach.call(handEl.children, function (el, idx) {
      if (el.classList.contains("next")) return;
      el.classList.toggle("picked", idx === selected);
    });
  }

  function selectCard(i) {
    selected = i;
    paintSelection();
  }

  function beginDrag(ev, i) {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    if (ev.cancelable) ev.preventDefault();
    selected = i;
    drag = { index: i, x: ev.clientX, y: ev.clientY, sx: ev.clientX, sy: ev.clientY, moved: false };
    paintSelection();
  }

  window.addEventListener("pointermove", function (ev) {
    if (!drag) return;
    drag.x = ev.clientX; drag.y = ev.clientY;
    if (Math.abs(ev.clientX - drag.sx) > TAP_SLOP || Math.abs(ev.clientY - drag.sy) > TAP_SLOP) drag.moved = true;
  });

  window.addEventListener("pointerup", function (ev) {
    if (!drag) return;
    var index = drag.index, moved = drag.moved;
    drag = null;
    if (!moved) { selected = index; paintSelection(); return; }
    var pt = screenToWorld(ev.clientX, ev.clientY);
    if (pt && hand[index]) deployHuman(index, pt.x, pt.y);
    else paintSelection();
  });

  window.addEventListener("pointercancel", function () { drag = null; paintSelection(); });

  canvas.addEventListener("pointerdown", function (ev) {
    if (selected < 0) return;
    if (ev.cancelable) ev.preventDefault();
    var pt = screenToWorld(ev.clientX, ev.clientY);
    if (pt) deployHuman(selected, pt.x, pt.y);
  });

  function deployHuman(index, x, y) {
    var id = hand[index];
    if (!id) return;
    if (state.elixir[0] < E.CARDS[id].cost) { hint(x, y, "needs " + E.CARDS[id].cost + " elixir"); return; }
    if (!E.canDeployAt(state, 1, x, y)) { hint(x, y, "your half only"); return; }
    if (E.deploy(state, 1, id, x, y)) {
      beep(320, 0.09, "square", 0.04);
      hand[index] = nextCard;
      nextCard = deckQueue.length ? deckQueue.shift() : shuffled(E.DECK)[0];
      selected = -1;
      paintHand();
      paintSelection();
    }
  }

  function hint(x, y, text) {
    floaters.push({ text: text, x: x, y: y, t0: performance.now(), color: "#f0c07a" });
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
  function shadow(x, y, rx, ry, alpha) {
    ctx.fillStyle = "rgba(0,0,0," + (alpha || 0.28) + ")";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawArena(now) {
    /* grass with a mown checker, the way an arena floor reads at a glance */
    ctx.fillStyle = "#2f6b47";
    ctx.fillRect(0, 0, E.W, E.H);
    var tile = 11;
    for (var ty = 0; ty < E.H; ty += tile) {
      for (var tx = 0; tx < E.W; tx += tile) {
        if (((tx / tile) + (ty / tile)) % 2 === 0) {
          ctx.fillStyle = "rgba(255,255,255,0.028)";
          ctx.fillRect(tx, ty, tile, tile);
        }
      }
    }
    /* worn dirt paths from each spawn to each bridge */
    ctx.fillStyle = "rgba(120,96,58,0.22)";
    E.BRIDGES.forEach(function (bx) {
      ctx.fillRect(bx - 9, E.RIVER_BOTTOM, 18, E.H - E.RIVER_BOTTOM - 6);
      ctx.fillRect(bx - 9, 6, 18, E.RIVER_TOP - 6);
    });

    /* arena border */
    ctx.fillStyle = "#20303a";
    ctx.fillRect(0, 0, E.W, 4);
    ctx.fillRect(0, E.H - 4, E.W, 4);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fillRect(0, 4, E.W, 1);
    ctx.fillRect(0, E.H - 5, E.W, 1);

    /* river with a moving shimmer */
    var rg = ctx.createLinearGradient(0, E.RIVER_TOP, 0, E.RIVER_BOTTOM);
    rg.addColorStop(0, "#155a86");
    rg.addColorStop(0.45, "#2f8fc4");
    rg.addColorStop(1, "#124b72");
    ctx.fillStyle = rg;
    ctx.fillRect(0, E.RIVER_TOP, E.W, E.RIVER_BOTTOM - E.RIVER_TOP);
    ctx.fillStyle = "rgba(255,255,255,0.20)";
    for (var i = 0; i < 9; i++) {
      var off = Math.sin((now / 900) + i) * 4;
      ctx.fillRect(6 + i * 11 + off, E.RIVER_TOP + 3 + (i % 3) * 3, 7, 0.9);
    }
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(0, E.RIVER_TOP - 1.5, E.W, 1.5);
    ctx.fillRect(0, E.RIVER_BOTTOM, E.W, 1.5);

    /* bridges */
    E.BRIDGES.forEach(function (bx) {
      ctx.fillStyle = "rgba(0,0,0,0.3)";
      ctx.fillRect(bx - 8.5, E.RIVER_TOP - 1, 17, E.RIVER_BOTTOM - E.RIVER_TOP + 3);
      ctx.fillStyle = "#8a5f33";
      ctx.fillRect(bx - 8, E.RIVER_TOP - 2, 16, E.RIVER_BOTTOM - E.RIVER_TOP + 4);
      ctx.fillStyle = "#a5763f";
      for (var k = 0; k < 8; k++) {
        ctx.fillRect(bx - 7.4, E.RIVER_TOP - 1.4 + k * 1.8, 14.8, 1.3);
      }
      /* rails */
      ctx.fillStyle = "#6b4623";
      ctx.fillRect(bx - 8.6, E.RIVER_TOP - 2, 1.4, E.RIVER_BOTTOM - E.RIVER_TOP + 4);
      ctx.fillRect(bx + 7.2, E.RIVER_TOP - 2, 1.4, E.RIVER_BOTTOM - E.RIVER_TOP + 4);
    });

    /* a few bushes for depth */
    ctx.fillStyle = "rgba(24,64,44,0.85)";
    [[10, 30], [90, 34], [12, 140], [88, 144], [50, 100]].forEach(function (b) {
      ctx.beginPath();
      ctx.ellipse(b[0], b[1], 6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function stoneBlocks(x, y, w, h, rows, cols, base) {
    var bw = w / cols, bh = h / rows;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var shade = ((r + c) % 2 === 0) ? 1 : 0.93;
        ctx.fillStyle = base;
        ctx.globalAlpha = shade;
        ctx.fillRect(x + c * bw + 0.4, y + r * bh + 0.4, bw - 0.8, bh - 0.8);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawTower(t, now) {
    var mine = t.side === 1;
    var body = mine ? "#3fa98f" : "#d08334";
    var stone = mine ? "#7fb3a6" : "#c9a072";
    var w = t.kind === "king" ? 22 : 15;
    var h = t.kind === "king" ? 20 : 15;
    var x = t.x - w / 2, y = t.y - h / 2;
    var shake = t.hp < t.max ? Math.sin(now / 70) * 0.5 : 0;
    var frac = Math.max(0, t.hp / t.max);

    shadow(t.x, t.y + h / 2 + 1.5, w * 0.62, 3.2, 0.32);

    if (!t.alive) {
      ctx.fillStyle = "#4a4a44";
      ctx.fillRect(x + 1, y + h * 0.55, w - 2, h * 0.4);
      ctx.fillStyle = "#3a3a35";
      ctx.fillRect(x + 3, y + h * 0.75, w * 0.4, h * 0.25);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.ellipse(t.x, t.y + h * 0.7, w * 0.7, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    ctx.save();
    ctx.translate(shake, 0);

    /* stone base */
    stoneBlocks(x, y, w, h, t.kind === "king" ? 5 : 4, 4, stone);
    /* team colour band */
    ctx.fillStyle = body;
    ctx.fillRect(x + 1, y + h * 0.42, w - 2, h * 0.22);
    /* battlement */
    ctx.fillStyle = stone;
    for (var i = 0; i < 4; i++) {
      ctx.fillRect(x + i * (w / 4), y - 2.4, w / 6, 2.6);
    }
    /* door / window */
    ctx.fillStyle = "rgba(15,26,34,0.75)";
    if (t.kind === "king") {
      ctx.beginPath();
      ctx.moveTo(t.x - 3.2, y + h);
      ctx.lineTo(t.x - 3.2, y + h * 0.5);
      ctx.arc(t.x, y + h * 0.5, 3.2, Math.PI, 0);
      ctx.lineTo(t.x + 3.2, y + h);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(t.x - 2.2, y + h * 0.18, 4.4, 4.4);
    }

    /* cannon for a princess tower, crown for the king */
    if (t.kind === "princess") {
      var target = null, bestD = 1e9;
      for (var q = 0; q < state.units.length; q++) {
        var u = state.units[q];
        if (u.side === t.side) continue;
        var d = E.distance(t, u);
        if (d < bestD) { bestD = d; target = u; }
      }
      var ang = target ? Math.atan2(target.y - t.y, target.x - t.x) : (mine ? -Math.PI / 2 : Math.PI / 2);
      ctx.save();
      ctx.translate(t.x, y - 0.5);
      ctx.rotate(ang);
      ctx.fillStyle = "#2b3742";
      ctx.fillRect(0, -1.6, 8, 3.2);
      ctx.fillStyle = "#46545f";
      ctx.fillRect(0, -1.6, 8, 1.4);
      ctx.restore();
    } else {
      ctx.fillStyle = "#f2c46a";
      ctx.beginPath();
      ctx.moveTo(t.x - 5, y - 4);
      ctx.lineTo(t.x - 2.5, y - 7.5);
      ctx.lineTo(t.x, y - 4.5);
      ctx.lineTo(t.x + 2.5, y - 7.5);
      ctx.lineTo(t.x + 5, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#8a5f1c";
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    /* damage cracks */
    if (frac < 0.66) {
      ctx.strokeStyle = "rgba(20,20,20,0.45)";
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.25, y + h * 0.2);
      ctx.lineTo(x + w * 0.45, y + h * 0.55);
      ctx.lineTo(x + w * 0.3, y + h * 0.8);
      ctx.stroke();
    }
    if (frac < 0.33) {
      ctx.beginPath();
      ctx.moveTo(x + w * 0.7, y + h * 0.15);
      ctx.lineTo(x + w * 0.55, y + h * 0.5);
      ctx.lineTo(x + w * 0.75, y + h * 0.85);
      ctx.stroke();
    }
    ctx.restore();

    /* health bar above the tower */
    var bw = w + 2;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x - 1, y - 5.5, bw, 2.4);
    ctx.fillStyle = mine ? "#5fe0c3" : "#f7a94b";
    ctx.fillRect(x - 1, y - 5.5, bw * frac, 2.4);
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.lineWidth = 0.4;
    ctx.strokeRect(x - 1, y - 5.5, bw, 2.4);
  }

  var LOOK = {
    boody:    { skin: "#e2a878", shirt: "#26313f", accent: "#c9d2da", size: 4.6, weapon: "fist" },
    bulwark:  { skin: "#cf9b6a", shirt: "#5f7fa8", accent: "#a8c0dd", size: 4.4, weapon: "shield" },
    warden:   { skin: "#d6a273", shirt: "#8a97a6", accent: "#cfd8e0", size: 3.8, weapon: "sword" },
    slinger:  { skin: "#d8a87c", shirt: "#9a6fbf", accent: "#d9c2ee", size: 3.4, weapon: "bow" },
    longbow:  { skin: "#e0b184", shirt: "#b0617f", accent: "#e9bfd0", size: 3.6, weapon: "bow" },
    trio:     { skin: "#8fc98a", shirt: "#3f7d4a", accent: "#bfe3b5", size: 2.7, weapon: "club" },
    sparks:   { skin: "#f0d97a", shirt: "#f2b64d", accent: "#fff0b8", size: 2.3, weapon: "orb" },
    colossus: { skin: "#b58fd6", shirt: "#5c4a86", accent: "#d6c6f0", size: 5.2, weapon: "club" },
    ram:      { skin: "#c9a072", shirt: "#8a5f33", accent: "#e0c39a", size: 4.2, weapon: "ram" }
  };

  function drawFighter(u, now) {
    var look = LOOK[u.card] || LOOK.warden;
    var r = look.size;
    var walking = (now - (u.attackT || -9) * 1000) > 160;
    var phase = (now / 150) + u.id * 1.7;
    var bob = walking ? Math.sin(phase) * 0.5 : 0;
    var lunge = (now - (u.attackT || -9) * 1000) < 130 ? 1.1 : 0;
    var x = u.x;
    var y = u.y + bob - lunge * 0.8;
    var flash = (now - (u.hitT || -9) * 1000) < 110;
    var facing = u.facing || -1;
    var mine = u.side === 1;

    shadow(u.x, u.y + r * 1.35, r * 0.85, r * 0.3, 0.3);

    /* legs */
    var legSwing = walking ? Math.sin(phase) * r * 0.35 : 0;
    ctx.strokeStyle = "#243039";
    ctx.lineWidth = Math.max(0.9, r * 0.32);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - r * 0.28, y + r * 0.55);
    ctx.lineTo(x - r * 0.28 + legSwing, y + r * 1.25);
    ctx.moveTo(x + r * 0.28, y + r * 0.55);
    ctx.lineTo(x + r * 0.28 - legSwing, y + r * 1.25);
    ctx.stroke();

    /* body */
    ctx.fillStyle = flash ? "#ffffff" : look.shirt;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(x - r * 0.62, y - r * 0.15, r * 1.24, r * 0.95, r * 0.3)
                  : ctx.rect(x - r * 0.62, y - r * 0.15, r * 1.24, r * 0.95);
    ctx.fill();

    /* team trim */
    ctx.fillStyle = mine ? "rgba(120,255,225,0.85)" : "rgba(255,190,120,0.9)";
    ctx.fillRect(x - r * 0.62, y + r * 0.55, r * 1.24, r * 0.16);

    /* arms */
    var armSwing = walking ? Math.sin(phase + Math.PI) * r * 0.3 : 0;
    ctx.strokeStyle = look.skin;
    ctx.lineWidth = Math.max(0.8, r * 0.26);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y + r * 0.1);
    ctx.lineTo(x - r * 0.75, y + r * 0.62 + armSwing);
    ctx.moveTo(x + r * 0.55, y + r * 0.1);
    ctx.lineTo(x + r * 0.75 + (lunge ? facing * r * 0.5 : 0), y + r * 0.62 - armSwing);
    ctx.stroke();

    /* head */
    ctx.beginPath();
    ctx.arc(x, y - r * 0.55, r * 0.52, 0, Math.PI * 2);
    ctx.fillStyle = flash ? "#ffffff" : look.skin;
    ctx.fill();

    /* hair or hood */
    ctx.beginPath();
    ctx.arc(x, y - r * 0.62, r * 0.53, Math.PI, 0);
    ctx.fillStyle = u.card === "boody" ? "#1d1713" : "#2b2b2b";
    ctx.fill();

    if (u.card === "boody") {
      /* beard and a smile, the same face as the card */
      ctx.beginPath();
      ctx.arc(x, y - r * 0.42, r * 0.42, 0.12, Math.PI - 0.12);
      ctx.fillStyle = "#241d18";
      ctx.fill();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(x, y - r * 0.46, r * 0.22, 0.5, Math.PI - 0.5);
      ctx.stroke();
    }

    /* weapon */
    ctx.strokeStyle = look.accent;
    ctx.lineWidth = Math.max(0.7, r * 0.2);
    if (look.weapon === "sword") {
      ctx.beginPath();
      ctx.moveTo(x + facing * r * 0.8, y + r * 0.55);
      ctx.lineTo(x + facing * r * 1.5, y - r * 0.5);
      ctx.stroke();
    } else if (look.weapon === "bow") {
      ctx.beginPath();
      ctx.arc(x + facing * r * 0.9, y + r * 0.2, r * 0.55, -1.1, 1.1);
      ctx.stroke();
    } else if (look.weapon === "club") {
      ctx.beginPath();
      ctx.moveTo(x + facing * r * 0.75, y + r * 0.5);
      ctx.lineTo(x + facing * r * 1.35, y - r * 0.2);
      ctx.stroke();
    } else if (look.weapon === "shield") {
      ctx.beginPath();
      ctx.ellipse(x + facing * r * 0.85, y + r * 0.25, r * 0.36, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = look.accent;
      ctx.fill();
    } else if (look.weapon === "orb") {
      ctx.beginPath();
      ctx.arc(x, y - r * 1.25, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = "#fff2b8";
      ctx.fill();
    }

    /* health bar */
    if (u.hp < u.maxHp) {
      var frac = Math.max(0, u.hp / u.maxHp);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(x - r * 0.7, y - r * 1.5, r * 1.4, 1.5);
      ctx.fillStyle = mine ? "#7fe3cd" : "#f0a04b";
      ctx.fillRect(x - r * 0.7, y - r * 1.5, r * 1.4 * frac, 1.5);
    }
  }

  function drawUnit(u, now) {
    drawFighter(u, now);
  }

  function draw(now) {
    drawArena(now);
    state.towers.forEach(function (t) { drawTower(t, now); });
    state.units.forEach(function (u) { drawUnit(u, now); });
    state.projectiles.forEach(function (p) {
      var k = p.t / p.dur;
      var px = p.x + (p.tx - p.x) * k, py = p.y + (p.ty - p.y) * k;
      ctx.strokeStyle = p.side === 1 ? "rgba(158,242,224,0.55)" : "rgba(255,211,155,0.55)";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - (p.tx - p.x) * 0.06, py - (p.ty - p.y) * 0.06);
      ctx.stroke();
      ctx.fillStyle = p.side === 1 ? "#d8fff5" : "#ffe3bd";
      ctx.beginPath();
      ctx.arc(px, py, 1.2, 0, Math.PI * 2);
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
        ctx.fillStyle = ok ? "rgba(62,201,176,0.22)" : "rgba(240,90,90,0.18)";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = ok ? "#3ec9b0" : "#f05a5a";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
    } else if (selected >= 0) {
      ctx.fillStyle = "rgba(62,201,176,0.07)";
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
    if (tellEl && ai) tellEl.textContent = ai.thought;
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
    ai = AI.createPolicy(2, profile.difficulty);
    dealHand();
    selected = -1;
    drag = null;
    paintHand();
    paintSelection();
    paintHud();
  }

  function showStart() {
    paused = true;
    sheet.innerHTML =
      "<h2>Trying a Game</h2>" +
      "<p>Tap a card under the field, then tap your own half. Your fighter walks to the bridge on its own and the towers shoot at each other.</p>" +
      "<div class='levels'>" + levelButtons() + "</div>" +
      "<button id='play'>Play</button>";
    bindLevelButtons(sheet);
    overlay.classList.add("show");
    document.getElementById("play").addEventListener("click", beginPlay);
  }

  function beginPlay() {
    startMatch();
    paused = false;
    overlay.classList.remove("show");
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
      "<button id='again'>Play again</button>" +
      "<div class='levels'>" + levelButtons() + "</div>";
    overlay.classList.add("show");
    bindLevelButtons(sheet);
    document.getElementById("again").addEventListener("click", beginPlay);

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
      if (!paused && !state.over) {
        ai.decide(state, 2, E.TICK);
        E.step(state, E.TICK);
      }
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
  /* A demo board, used for screenshots and for checking the art without playing. */
  function demoBoard() {
    if (new URLSearchParams(location.search).get("demo") !== "1") return;
    state.elixir[0] = 10; state.elixir[1] = 10;
    E.deploy(state, 1, "boody", 26, 108);
    E.deploy(state, 1, "slinger", 40, 120);
    E.deploy(state, 1, "trio", 70, 118);
    E.deploy(state, 2, "colossus", 74, 60);
    E.deploy(state, 2, "warden", 26, 66);
    E.deploy(state, 2, "sparks", 60, 52);
    state.units.forEach(function (u, i) { u.hp = u.maxHp * (0.55 + (i % 4) * 0.1); });
  }

  /* A small read-only window onto the match, used by the tests and by anyone
     poking at the page. It never changes the game. */
  window.__board = function () {
    return {
      units: state.units.map(function (u) { return { side: u.side, card: u.card, x: Math.round(u.x), y: Math.round(u.y) }; }),
      mine: state.units.filter(function (u) { return u.side === 1; }).length,
      theirs: state.units.filter(function (u) { return u.side === 2; }).length,
      elixir: Math.floor(state.elixir[0]),
      hand: hand.slice(),
      thought: ai.thought,
      difficulty: profile.difficulty,
      crowns: state.crowns.slice(),
      time: Math.round(state.time),
      over: state.over,
      paused: paused
    };
  };

  startMatch();
  demoBoard();
  paintLevel();
  if (new URLSearchParams(location.search).get("demo") === "1") paused = false;
  else showStart();
  requestAnimationFrame(frame);

})();
