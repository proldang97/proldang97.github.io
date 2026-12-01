// P-Recetas: cookie consent, GA4 and custom events.
// GA4 only loads after the visitor accepts cookies. Until a real Measurement ID
// is set in config.json, events are printed to the browser console instead.
(function () {
  var PC = window.PC || {};
  // Add ?debug to any page address to see its events live in GA4's DebugView.
  PC.debug = /[?&]debug\b/.test(location.search);
  var GA_READY_ID = /^G-[A-Z0-9]+$/.test(PC.gaId || "") && PC.gaId !== "G-XXXXXXXXXX";
  var CONSENT_KEY = "pc_consent";
  var LANG_KEY = "pc_lang";

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { return null; }
  }

  // --- GA4 -----------------------------------------------------------------
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = gtag;
  gtag("consent", "default", { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });

  var gaLoaded = false;
  function loadGA() {
    if (gaLoaded || !GA_READY_ID) return;
    gaLoaded = true;
    gtag("consent", "update", { analytics_storage: "granted" });
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(PC.gaId);
    document.head.appendChild(s);
    gtag("js", new Date());
    var settings = { site_language: PC.lang, content_group: PC.page };
    if (PC.debug) settings.debug_mode = true;
    gtag("config", PC.gaId, settings);
  }

  function track(name, params) {
    params = Object.assign({ site_language: PC.lang }, params || {});
    if (gaLoaded) gtag("event", name, params);
    if (!GA_READY_ID || PC.debug) console.info("[GA4 event]", name, params);
  }
  window.pcTrack = track;

  // --- Cookie banner -------------------------------------------------------
  var banner = document.getElementById("consent");
  function setConsent(value) {
    store(CONSENT_KEY, value);
    if (banner) banner.hidden = true;
    if (value === "granted") loadGA();
  }
  if (banner) {
    var saved = store(CONSENT_KEY);
    if (saved === "granted") loadGA();
    else if (saved !== "denied") banner.hidden = false;
    document.getElementById("consent-accept").addEventListener("click", function () { setConsent("granted"); });
    document.getElementById("consent-reject").addEventListener("click", function () { setConsent("denied"); });
  }
  var settings = document.getElementById("cookie-settings");
  if (settings && banner) settings.addEventListener("click", function () { banner.hidden = false; });

  // --- Remember language ---------------------------------------------------
  store(LANG_KEY, PC.lang);

  // --- Click tracking via data attributes ----------------------------------
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-track]");
    if (!el) return;
    var name = el.getAttribute("data-track");
    var params = {};
    Array.prototype.forEach.call(el.attributes, function (a) {
      if (a.name.indexOf("data-p-") === 0) params[a.name.slice(7).replace(/-/g, "_")] = a.value;
    });
    if (name === "language_switch") store(LANG_KEY, params.to_language);
    track(name, params);
  });

  // --- Home: category filter buttons ---------------------------------------
  // Shareable links: index.html?cat=salsas opens with that filter on.
  var filterBar = document.querySelector(".filters");
  if (filterBar) {
    var chips = filterBar.querySelectorAll(".chip");
    var cards = document.querySelectorAll(".grid .card");
    var empty = document.querySelector(".no-results");
    var validIds = Array.prototype.map.call(chips, function (c) { return c.getAttribute("data-filter"); });

    function applyFilter(id) {
      var shown = 0;
      Array.prototype.forEach.call(cards, function (card) {
        var tags = (card.getAttribute("data-filters") || "").split(" ");
        var show = id === "all" || tags.indexOf(id) !== -1;
        card.hidden = !show;
        if (show) shown++;
      });
      Array.prototype.forEach.call(chips, function (c) {
        var on = c.getAttribute("data-filter") === id;
        c.setAttribute("aria-pressed", on ? "true" : "false");
        // On phones the button row scrolls sideways: keep the active one visible.
        if (on && filterBar.scrollWidth > filterBar.clientWidth) {
          filterBar.scrollLeft = Math.max(0, c.offsetLeft - filterBar.offsetLeft - 16);
        }
      });
      if (empty) empty.hidden = shown > 0;
      try {
        var url = new URL(location.href);
        if (id === "all") url.searchParams.delete("cat"); else url.searchParams.set("cat", id);
        history.replaceState(null, "", url.pathname + url.search + url.hash);
      } catch (e) {}
    }

    filterBar.hidden = false;
    filterBar.addEventListener("click", function (e) {
      var chip = e.target.closest(".chip");
      if (!chip) return;
      var id = chip.getAttribute("data-filter");
      applyFilter(id);
      track("filter_recipes", { category: id });
    });

    var start = new URLSearchParams(location.search).get("cat");
    if (start && validIds.indexOf(start) !== -1) {
      applyFilter(start);
      var section = document.getElementById("recetas");
      if (section) section.scrollIntoView();
    }
  }

  // --- Recipe page buttons -------------------------------------------------
  var copyBtn = document.getElementById("copy-ingredients");
  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      var title = document.querySelector("h1").textContent.trim();
      var lines = Array.prototype.map.call(document.querySelectorAll(".ingredients .item"), function (el) {
        return "- " + el.textContent.trim();
      });
      var text = title + "\n" + lines.join("\n");
      var label = copyBtn.textContent;
      function done() {
        copyBtn.textContent = copyBtn.getAttribute("data-done");
        setTimeout(function () { copyBtn.textContent = label; }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, function () { selectList(); });
      } else { selectList(); }
      track("copy_ingredients", { recipe_name: PC.recipe });
    });
  }
  function selectList() {
    var list = document.querySelector(".ingredients");
    var range = document.createRange();
    range.selectNodeContents(list);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  var printBtn = document.getElementById("print-recipe");
  if (printBtn) {
    printBtn.addEventListener("click", function () {
      track("print_recipe", { recipe_name: PC.recipe });
      window.print();
    });
  }

  // Ticking ingredients shows how people use the page while cooking.
  var ticked = false;
  document.addEventListener("change", function (e) {
    if (!ticked && e.target.matches(".ingredients input")) {
      ticked = true;
      track("ingredient_check", { recipe_name: PC.recipe });
    }
  });
})();
