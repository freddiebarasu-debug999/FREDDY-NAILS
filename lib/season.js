// Festive dates for the logo and icon decorations (South African time).
// Change the dates below to make a season start or end earlier or later.
// To preview any time: freddynails.co.za/?season=easter  (or ?season=none)
export const seasonScript = `(function () {
  try {
    var now = new Date(Date.now() + 2 * 60 * 60 * 1000);
    var y = now.getUTCFullYear();
    var today = Date.UTC(y, now.getUTCMonth(), now.getUTCDate());
    function day(m, d) { return Date.UTC(y, m - 1, d); }
    function between(a, b) { return today >= a && today <= b; }
    var DAY = 86400000;

    var a = y % 19, b = Math.floor(y / 100), c = y % 100;
    var h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    var l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
    var n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
    var easter = day(Math.floor(n / 31), (n % 31) + 1);
    var mothers = day(5, 8 + ((7 - new Date(day(5, 1)).getUTCDay()) % 7));

    var season = "";
    if (between(day(12, 1), day(12, 26))) season = "christmas";
    else if (today >= day(12, 27) || today <= day(1, 3)) season = "newyear";
    else if (between(day(2, 7), day(2, 14))) season = "valentine";
    else if (between(easter - 7 * DAY, easter + DAY)) season = "easter";
    else if (between(mothers - 6 * DAY, mothers)) season = "mothers";
    else if (between(day(8, 1), day(8, 31))) season = "womens";
    else if (between(day(9, 18), day(9, 24))) season = "heritage";

    var test = new URLSearchParams(location.search).get("season");
    if (/^(christmas|newyear|valentine|easter|mothers|womens|heritage|none)$/.test(test || "")) {
      season = test === "none" ? "" : test;
    }
    if (!season) return;
    document.documentElement.setAttribute("data-season", season);
    document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(function (el) {
      el.href = el.href.replace(/\\/(icon-192|icon-512|apple-touch-icon)\\.png.*$/, "/season/$1-" + season + ".png");
    });
    var m = document.querySelector('link[rel="manifest"]');
    if (m) m.href = "/season/manifest-" + season + ".json";
  } catch (e) {}
})();`;
