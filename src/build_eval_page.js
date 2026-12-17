/* Turns results/eval.json into evaluation.html, a static page with no dependencies. */
(function () {
  "use strict";
  var fs = require("fs");
  var path = require("path");
  var root = path.join(__dirname, "..");
  var data = JSON.parse(fs.readFileSync(path.join(root, "results", "eval.json"), "utf8"));

  function bar(rate) {
    var pct = Math.round(rate * 100);
    return '<div class="bar"><i style="width:' + pct + '%"></i><span>' + pct + '%</span></div>';
  }

  var rows = data.results.map(function (r) {
    return "<tr><td>" + r.label + "</td><td>" + bar(r.win_rate) + "</td><td>" + r.wins + " / " + r.games +
      "</td><td>" + r.avg_seconds + "s</td><td>" + r.avg_tower_advantage + "</td><td>" + r.avg_deployments + "</td></tr>";
  }).join("\n");

  var cardRows = Object.keys(data.engine.cards).map(function (id) {
    var c = data.engine.cards[id];
    return "<tr><td>" + c.name + "</td><td>" + c.cost + "</td><td>" + c.hp + "</td><td>" + c.dmg +
      "</td><td>" + c.range + "</td><td>" + c.speed + "</td><td>" + c.count + "</td></tr>";
  }).join("\n");

  var counterRows = Object.keys(data.engine.counters).map(function (id) {
    var row = data.engine.counters[id];
    return "<tr><td>" + id + "</td>" + Object.keys(row).map(function (k) {
      return "<td class=\"c" + row[k] + "\">" + row[k] + "</td>";
    }).join("") + "</tr>";
  }).join("\n");

  var html = "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\">\n" +
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n" +
    "<title>Lane Rush, measured</title>\n<style>" +
    "body{margin:0;background:#0b141c;color:#e9f1f6;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;line-height:1.55}" +
    ".wrap{max-width:820px;margin:0 auto;padding:26px 18px 60px}" +
    "h1{font-size:21px;margin:0 0 6px;letter-spacing:-0.01em}h2{font-size:14px;margin:28px 0 6px}" +
    "p,li{font-size:13.5px;color:#c6d4de}.muted{color:#93a6b4;font-size:12.5px}" +
    "table{width:100%;border-collapse:collapse;font-size:12.5px;margin-top:8px}" +
    "th,td{text-align:left;padding:7px 8px;border-bottom:1px solid #22323f}" +
    "th{color:#93a6b4;font-weight:500;font-size:11px;text-transform:uppercase;letter-spacing:0.04em}" +
    ".bar{position:relative;height:16px;border-radius:8px;background:#16232e;overflow:hidden;min-width:90px}" +
    ".bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#2e9e86,#3ec9b0)}" +
    ".bar span{position:relative;font-size:11px;line-height:16px;padding-left:6px}" +
    "td.c2{color:#3ec9b0;font-weight:600}td.c1{color:#c6d4de}td.c0{color:#93a6b4}" +
    "a{color:#3ec9b0;text-decoration:none}.note{background:#132230;border:1px solid #22323f;border-radius:10px;padding:12px 14px;margin-top:14px}" +
    "</style>\n</head>\n<body>\n<div class=\"wrap\">\n" +
    "<h1>The opponent, measured</h1>\n" +
    "<p>Every number below comes from <code>src/evaluate.js</code>, which plays full matches with the same engine " +
    "the page runs, then writes <code>results/eval.json</code>. Nothing here is estimated by hand.</p>\n" +
    "<p class=\"muted\">Matches: " + data.engine.match_seconds + " seconds, tower " + data.engine.base_hp +
    " HP, elixir up to " + data.engine.elixir_max + " at " + data.engine.elixir_per_second + " per second, doubled after " +
    data.engine.double_elixir_after + " seconds. Generated " + data.generated.slice(0, 10) + ".</p>\n" +
    "<h2>The opponent against two baselines</h2>\n" +
    "<table><thead><tr><th>Match-up</th><th>Win rate</th><th>Wins</th><th>Average length</th>" +
    "<th>Tower advantage</th><th>Deploys per match</th></tr></thead><tbody>\n" + rows + "\n</tbody></table>\n" +
    "<div class=\"note\"><strong>Read this before quoting it.</strong> A win here means winning the match, and a match " +
    "can be won on the 90-second timer by having more tower health left, so the win rate is a match win rate rather " +
    "than a tower-destruction rate. Against the cheapest-available baseline every win came on the timer. The opponent " +
    "loses about one match in thirteen to random deploys: random play is genuinely noisy at this scale, and a policy " +
    "that saves elixir for a counter can be punished by a stream of cheap units before it has the elixir to answer.</div>\n" +
    "<h2>Units</h2>\n" +
    "<table><thead><tr><th>Unit</th><th>Cost</th><th>HP</th><th>Damage</th><th>Range</th><th>Speed</th><th>Per card</th></tr></thead><tbody>\n" +
    cardRows + "\n</tbody></table>\n" +
    "<h2>The counter table the opponent uses</h2>\n" +
    "<p class=\"muted\">Rows are the unit it is considering, columns are what is coming at it. 2 is a strong answer, " +
    "1 is playable, 0 is a bad idea. This table is why it does not simply spend the cheapest card it owns.</p>\n" +
    "<table><thead><tr><th>Answers</th><th>knight</th><th>archer</th><th>giant</th><th>goblins</th></tr></thead><tbody>\n" +
    counterRows + "\n</tbody></table>\n" +
    "<p style=\"margin-top:26px\"><a href=\"./index.html\">Back to the game</a></p>\n" +
    "</div>\n</body>\n</html>\n";

  fs.writeFileSync(path.join(root, "evaluation.html"), html);
  console.log("wrote evaluation.html");
})();
