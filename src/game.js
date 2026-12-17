/* Rendering, input and the match loop. All rules live in engine.js. */
(function () {
  "use strict";

  var E = window.LaneRush, AI = window.LaneRushAI;
  var canvas = document.getElementById("arena");
  var ctx = canvas.getContext("2d");
  var elixirEl = document.getElementById("elixir");
  var timerEl = document.getElementById("timer");
  var hpYou = document.getElementById("hp-you");
  var hpAi = document.getElementById("hp-ai");
  var logEl = document.getElementById("ai-log");
  var cardsEl = document.getElementById("cards");
  var overlay = document.getElementById("overlay");
  var overlayText = document.getElementById("overlay-text");
  var again = document.getElementById("again");

  var CARD_ORDER = ["knight", "archer", "giant", "goblins"];
  var selected = null;
  var state = null;
  var ai = null;
  var last = 0;
  var acc = 0;

  function newMatch() {
    state = E.createMatch();
    ai = AI.createPolicy(2);
    selected = null;
    overlay.classList.remove("show");
    logEl.textContent = "The engine watches the board and answers what it sees.";
    paintCards();
  }

  /* ---------- layout ---------- */
  function resize() {
    var rect = canvas.getBoundingClientRect();
    var dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function box() {
    var r = canvas.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }
  function px(x, b) { return (x / E.W) * b.w; }
  function py(y, b) { return (y / E.H) * b.h; }

  /* ---------- drawing ---------- */
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  var UNIT_STYLE = {
    knight:  { color: "#7fb8e6", label: "K" },
    archer:  { color: "#c9a0e8", label: "A" },
    giant:   { color: "#e8b27f", label: "G" },
    goblins: { color: "#8fd694", label: "g" }
  };

  function drawBase(b, side, b2) {
    var y = py(E.BASE_Y[side - 1], b2);
    var w = px(46, b2), h = py(6, b2);
    var x = px(50, b2) - w / 2;
    var st = state.base[side - 1];
    var frac = Math.max(0, st.hp / st.max);
    ctx.fillStyle = "#1b2836";
    roundRect(x, y - h / 2, w, h, 6);
    ctx.fill();
    ctx.fillStyle = side === 1 ? "#2e9e86" : "#c9762a";
    roundRect(x + 2, y - h / 2 + 2, (w - 4) * frac, h - 4, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 1;
    roundRect(x, y - h / 2, w, h, 6);
    ctx.stroke();
  }

  function draw() {
    var b = box();
    ctx.clearRect(0, 0, b.w, b.h);

    var g = ctx.createLinearGradient(0, 0, 0, b.h);
    g.addColorStop(0, "#101c26");
    g.addColorStop(0.5, "#132230");
    g.addColorStop(1, "#101c26");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, b.w, b.h);

    /* lanes */
    E.LANES.forEach(function (lane) {
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(px(lane, b), 0);
      ctx.lineTo(px(lane, b), b.h);
      ctx.stroke();
    });
    /* halfway line */
    ctx.strokeStyle = "rgba(255,255,255,0.07)";
    ctx.setLineDash([6, 8]);
    ctx.beginPath();
    ctx.moveTo(0, b.h / 2);
    ctx.lineTo(b.w, b.h / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (selected !== null && !state.over) {
      ctx.fillStyle = "rgba(62,201,176,0.07)";
      ctx.fillRect(0, b.h / 2, b.w, b.h / 2);
    }

    drawBase(1, 1, b);
    drawBase(2, 2, b);

    for (var i = 0; i < state.units.length; i++) {
      var u = state.units[i];
      var st = UNIT_STYLE[u.card];
      var x = px(u.x, b), y = py(u.y, b);
      var r = Math.max(7, px(u.card === "giant" ? 5.2 : 3.4, b));
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = u.side === 1 ? st.color : "#e0a26a";
      ctx.globalAlpha = u.side === 1 ? 0.95 : 0.95;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "rgba(12,20,28,0.85)";
      ctx.font = "600 " + Math.round(r * 1.05) + "px -apple-system,Segoe UI,Roboto,sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(st.label, x, y + 0.5);
      /* health ring */
      var frac = Math.max(0, u.hp / u.maxHp);
      if (frac < 1) {
        ctx.beginPath();
        ctx.arc(x, y, r + 2.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
        ctx.strokeStyle = "rgba(255,255,255,0.5)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  /* ---------- hud ---------- */
  function paintCards() {
    cardsEl.innerHTML = "";
    CARD_ORDER.forEach(function (id) {
      var card = E.CARDS[id];
      var el = document.createElement("button");
      el.className = "card" + (selected === id ? " sel" : "");
      el.dataset.card = id;
      el.innerHTML = "<span class=\"cname\">" + card.name + "</span><span class=\"ccost\">" + card.cost + "</span>";
      el.disabled = state.elixir[0] < card.cost;
      el.addEventListener("click", function () {
        selected = selected === id ? null : id;
        paintCards();
      });
      cardsEl.appendChild(el);
    });
  }

  function paintHud() {
    var e = state.elixir[0];
    elixirEl.style.width = (e / E.ELIXIR_MAX * 100).toFixed(1) + "%";
    timerEl.textContent = Math.max(0, Math.ceil(state.seconds - state.time)) + "s";
    var you = Math.max(0, Math.round(state.base[0].hp));
    var them = Math.max(0, Math.round(state.base[1].hp));
    hpYou.textContent = you;
    hpAi.textContent = them;
    var youBar = document.getElementById("hp-you-bar");
    var aiBar = document.getElementById("hp-ai-bar");
    if (youBar) youBar.style.width = (you / state.base[0].max * 100) + "%";
    if (aiBar) aiBar.style.width = (them / state.base[1].max * 100) + "%";
    var needsPaint = false;
    for (var i = 0; i < cardsEl.children.length; i++) {
      var id = cardsEl.children[i].dataset.card;
      var shouldDisable = e < E.CARDS[id].cost;
      if (cardsEl.children[i].disabled !== shouldDisable) { cardsEl.children[i].disabled = shouldDisable; needsPaint = true; }
    }
    if (needsPaint) paintCards();
  }

  function updateLog() {
    if (ai && ai.last) {
      logEl.textContent = "Engine: " + ai.last.reason + " \u2014 " + E.CARDS[ai.last.card].name +
        " in lane " + (ai.last.lane + 1) + ".";
    }
  }

  /* ---------- input ---------- */
  function deployAt(clientX, clientY) {
    if (!state || state.over || !selected) return;
    var rect = canvas.getBoundingClientRect();
    var y = (clientY - rect.top) / rect.height * E.H;
    if (y < E.H / 2) return;                       /* only your half */
    var lane = (clientX - rect.left) / rect.width * E.W < E.W / 2 ? 0 : 1;
    if (E.deploy(state, 1, selected, lane)) {
      selected = null;
      paintCards();
    }
  }

  canvas.addEventListener("pointerdown", function (ev) {
    ev.preventDefault();
    deployAt(ev.clientX, ev.clientY);
  });
  again.addEventListener("click", newMatch);
  window.addEventListener("resize", resize);

  /* ---------- loop ---------- */
  function frame(now) {
    if (!last) last = now;
    var dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += dt;
    var stepSize = 1 / 60;
    while (acc >= stepSize) {
      if (!state.over) ai.decide(state, 2, stepSize);
      E.step(state, stepSize);
      acc -= stepSize;
    }
    paintHud();
    updateLog();
    draw();
    if (state.over && !overlay.classList.contains("show")) {
      overlayText.textContent = state.winner === 1 ? "You broke the tower."
        : state.winner === 2 ? "The engine broke yours." : "Time. Dead even.";
      overlay.classList.add("show");
    }
    requestAnimationFrame(frame);
  }

  newMatch();
  resize();
  requestAnimationFrame(frame);
})();
