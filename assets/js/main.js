/* Easy Homes · Kalpavruksha: small, dependency-free page behaviour. */
(function () {
  "use strict";

  var cfg = window.EH || {};
  var waNumber = String(cfg.whatsappNumber || "").replace(/\D/g, "");
  var PREVIEW_MSG = "Preview only — contact details are not connected yet.";
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // The design preview on claude.ai cannot embed other sites; there the video opens on YouTube instead.
  var noEmbeds = /claude|anthropic|usercontent/i.test(location.hostname);
  var isPreview = cfg.isPreview || noEmbeds; // no Zoho leads or Analytics; videos and booking still work on onrender.com

  /* Where the visitor came from: ad click IDs and campaign tags in the address, kept for this visit only */
  var AD_KEYS = ["gclid", "gbraid", "wbraid", "gad_campaignid", "fbclid", "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id"];
  var visit = (function () {
    var saved = null, found = {}, has = false;
    try { saved = JSON.parse(sessionStorage.getItem("eh_visit") || "null"); } catch (err) { saved = null; }
    try {
      var query = new URLSearchParams(location.search);
      AD_KEYS.forEach(function (k) { var v = query.get(k); if (v) { found[k] = v.slice(0, 255); has = true; } });
    } catch (err) { /* very old browser: no campaign details */ }
    if (saved && !has) return saved;
    found.landing = location.origin + location.pathname;
    found.referrer = document.referrer || "";
    try { sessionStorage.setItem("eh_visit", JSON.stringify(found)); } catch (err) { /* storage unavailable */ }
    return found;
  })();
  var clickIdType = visit.gclid ? "gclid" : visit.gbraid ? "gbraid" : visit.wbraid ? "wbraid" : "";

  /* Google Analytics: every event goes through Tag Manager (container in index.html).
     These names have a matching trigger there and reach Analytics:
       page_view, form_open, brochure_downloaded, master_layout_downloaded, book_site_visit_submitted,
       whatsapp_click, phone_click, directions_click
     book_site_visit_submitted also counts the Google Ads conversion.
     The others (video_play, reviews_click, site_visit_click, site_video_click, file_open) need a tag added in Tag Manager first.
     No name or phone number is ever put in an event. */
  function track(event, data) {
    window.dataLayer = window.dataLayer || [];
    var payload = {
      event: event,
      project: "Kalpavruksha",
      website_version: cfg.siteVersion,
      website_version_name: "Kalpavruksha site " + (cfg.siteVersion || ""),
      google_ads_attributed: clickIdType ? "yes" : "no",
      google_ads_click_id_type: clickIdType || undefined,
      google_ads_campaign_id: visit.gad_campaignid,
      // cleared on every event, because Tag Manager remembers the last value
      conversion_type: undefined, lead_type: undefined, asset_type: undefined, lead_status: undefined, placement: undefined, link_url: undefined
    };
    if (data) for (var k in data) payload[k] = data[k];
    window.dataLayer.push(payload);
  }
  function placementOf(el) {
    var box = el.closest("dialog[id], section[id], footer, header, .sticky, .wa-float");
    return box ? box.id || box.className.split(" ")[0] : "hero";
  }

  // The Analytics tag leaves page views to the site (send_page_view is off in Tag Manager), so send it here
  track("page_view", { page_location: location.href, page_path: location.pathname, page_title: document.title });

  /* Zoho CRM: send an enquiry to the "Kalpavruksha Website Enquiry" webform, which creates the Lead.
     A number already in the CRM is not lost: Zoho holds it under Leads > Actions > Approve Leads.
     The browser cannot read Zoho's reply; only a failed connection can be noticed. */
  function sendLead(lead) {
    var z = cfg.zohoForm;
    if (!z || !z.action || isPreview || !window.fetch) return;
    var key = [lead.request, lead.phone, lead.call ? "call" : ""].join("|");
    var sent = [];
    try { sent = JSON.parse(sessionStorage.getItem("eh_sent") || "[]"); } catch (err) { sent = []; }
    if (sent.indexOf(key) > -1) return; // same request, same number, same visit

    var words = (lead.name || "").trim().split(/\s+/);
    var last = words.pop() || "Website Visitor"; // the kit form asks only for a number; Zoho needs a name
    var fromMeta = /^(fb|ig|facebook|instagram|meta)/i.test(visit.utm_source || "");
    var notes = ["Project: Kalpavruksha", "Request: " + lead.request, "OK to call: " + (lead.call ? "Yes" : "No, WhatsApp only"), "Form: " + lead.form,
      "Website version: " + cfg.siteVersion, "Landing page: " + visit.landing];
    if (visit.referrer) notes.push("Came from: " + visit.referrer.slice(0, 300));
    AD_KEYS.forEach(function (k) { if (visit[k]) notes.push(k + ": " + visit[k]); });

    var body = new URLSearchParams();
    body.set("xnQsjsdp", z.xnQsjsdp);
    body.set("zc_gad", visit.gclid || "");
    body.set("xmIwtLD", z.xmIwtLD);
    body.set("actionType", z.actionType);
    body.set("returnURL", z.returnURL);
    body.set("First Name", words.join(" ").slice(0, 40));
    body.set("Last Name", last.slice(0, 80));
    body.set("Mobile", "+91" + lead.phone);
    body.set("LEADCF32", "Website");                                // Platform Source
    body.set("LEADCF38", visit.gclid || "");                        // GCL_ID
    body.set("LEADCF16", visit.utm_campaign || "");                 // Ad Campaign
    body.set("LEADCF124", fromMeta ? visit.utm_term || "" : "");    // Adset Name
    body.set("LEADCF125", fromMeta ? visit.utm_content || "" : ""); // Ad Name
    body.set("Description", notes.join("\n"));
    body.set("aG9uZXlwb3Q", ""); // Zoho's spam trap: must stay empty

    function post() { return fetch(z.action, { method: "POST", mode: "no-cors", credentials: "omit", keepalive: true, body: body }); }
    post()
      .catch(function () { return new Promise(function (r) { setTimeout(r, 3000); }).then(post); })
      .then(function () {
        sent.push(key);
        try { sessionStorage.setItem("eh_sent", JSON.stringify(sent)); } catch (err) { /* storage unavailable */ }
      })
      .catch(function () { toast("We could not send your request. Please message us on WhatsApp."); });
  }

  function waLink(text) {
    return "https://wa.me/" + waNumber + "?text=" + encodeURIComponent(text);
  }

  // Accept 10-digit Indian mobile numbers, with or without +91 / 0 in front
  function cleanPhone(value) {
    return String(value || "").replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
  }
  function validPhone(digits) { return /^[6-9]\d{9}$/.test(digits); }

  /* Toast */
  var toastEl = document.getElementById("toast");
  var toastTimer;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 3200);
  }

  /* Mobile menu */
  var menuBtn = document.querySelector(".menu");
  var mobileNav = document.getElementById("mobile-nav");
  function setMenu(open) {
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
    mobileNav.hidden = !open;
  }
  if (menuBtn && mobileNav) {
    menuBtn.addEventListener("click", function () {
      setMenu(menuBtn.getAttribute("aria-expanded") !== "true");
    });
    mobileNav.addEventListener("click", function (e) {
      if (e.target.closest("a")) setMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") {
        setMenu(false);
        menuBtn.focus();
      }
    });
  }

  /* Hero: rotating real photos */
  var slider = document.querySelector(".slider");
  if (slider) {
    var slides = Array.prototype.slice.call(slider.querySelectorAll(".slide"));
    var dots = Array.prototype.slice.call(slider.querySelectorAll(".dots button"));
    var caption = document.getElementById("slide-caption");
    var current = 0;
    var timer = null;

    function show(n) {
      slides[current].classList.remove("is-active");
      slides[current].setAttribute("aria-hidden", "true");
      dots[current].removeAttribute("aria-current");
      current = (n + slides.length) % slides.length;
      slides[current].classList.add("is-active");
      slides[current].removeAttribute("aria-hidden");
      dots[current].setAttribute("aria-current", "true");
      if (caption) caption.textContent = slides[current].querySelector("figcaption").textContent;
    }
    function stop() { clearInterval(timer); timer = null; }
    function start() {
      if (reduceMotion || slides.length < 2) return;
      stop();
      timer = setInterval(function () { show(current + 1); }, 3000);
    }

    dots.forEach(function (dot, k) {
      dot.addEventListener("click", function () { show(k); start(); });
    });
    slider.addEventListener("mouseenter", stop);
    slider.addEventListener("mouseleave", start);
    slider.addEventListener("focusin", stop);
    slider.addEventListener("focusout", start);
    document.addEventListener("visibilitychange", function () { document.hidden ? stop() : start(); });

    // Swipe on phones
    var startX = null;
    slider.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    slider.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 40) { show(current + (dx < 0 ? 1 : -1)); start(); }
    });
    start();
  }

  /* Videos: load YouTube only when played */
  document.querySelectorAll("[data-yt]").forEach(function (link) {
    link.addEventListener("click", function (e) {
      var id = link.dataset.yt;
      track("video_play", { video_id: id });
      if (!id || noEmbeds) return; // follow the link to YouTube
      e.preventDefault();
      var frame = document.createElement("div");
      frame.className = "video-frame";
      var iframe = document.createElement("iframe");
      iframe.src = "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(id) + "?autoplay=1&rel=0";
      iframe.title = link.getAttribute("aria-label").replace(/^Play the /, "");
      iframe.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen";
      iframe.allowFullscreen = true;
      frame.appendChild(iframe);
      link.replaceWith(frame);
    });
  });

  /* Actual photos: arrow buttons */
  var gallery = document.getElementById("gallery");
  document.querySelectorAll(".arrow").forEach(function (btn) {
    btn.addEventListener("click", function () {
      if (!gallery) return;
      gallery.scrollBy({ left: Number(btn.dataset.dir) * gallery.clientWidth * 0.9, behavior: reduceMotion ? "auto" : "smooth" });
    });
  });

  /* "View all" toggle for the FAQ */
  document.querySelectorAll(".toggle").forEach(function (btn) {
    var target = document.getElementById(btn.getAttribute("aria-controls"));
    if (!target) return;
    btn.addEventListener("click", function () {
      var open = target.classList.toggle("show-all");
      btn.setAttribute("aria-expanded", String(open));
      btn.textContent = open ? btn.dataset.less : btn.dataset.more;
    });
  });

  /* WhatsApp links: real chat links once a number is configured */
  document.querySelectorAll("[data-wa]").forEach(function (a) {
    if (waNumber) {
      a.href = waLink(a.dataset.wa);
      a.target = "_blank";
      a.rel = "noopener";
    }
    a.addEventListener("click", function () {
      track(a.dataset.event || "whatsapp_click", { link_text: a.textContent.trim() || a.getAttribute("aria-label"), placement: placementOf(a) });
      if (!waNumber) toast(PREVIEW_MSG);
    });
  });

  document.querySelectorAll("[data-track]").forEach(function (el) {
    el.addEventListener("click", function () {
      track(el.dataset.track, { link_text: el.textContent.trim(), placement: placementOf(el) });
    });
  });

  /* Project details on WhatsApp: one field, the WhatsApp number, plus an optional "call me" box.
     The request goes to Zoho CRM (sendLead) and is counted in Analytics; the WhatsApp message connects here later.
     After sending, the file the visitor clicked (brochure or master plan) can be opened straight away. */
  var ASSETS = {
    brochure: { open: "Open the brochure now", url: cfg.brochureUrl, request: "Investor kit (brochure)", event: "brochure_downloaded" },
    masterplan: { open: "Open the master plan now", url: cfg.masterplanUrl, request: "Investor kit (master plan)", event: "master_layout_downloaded" }
  };

  /* Live Google rating: once placesApiKey and placeId are set, the hero rating and the site-visit form
     show Google's current rating and review count. Until then, or if the request fails, the fixed text stays. */
  if (cfg.placesApiKey && cfg.placeId && window.fetch) {
    fetch("https://places.googleapis.com/v1/places/" + encodeURIComponent(cfg.placeId), {
      headers: { "X-Goog-Api-Key": cfg.placesApiKey, "X-Goog-FieldMask": "rating,userRatingCount" }
    })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        if (!data || typeof data.rating !== "number") return;
        var rating = data.rating.toFixed(1);
        var count = data.userRatingCount;
        var full = Math.round(data.rating);
        var stars = new Array(full + 1).join("★") + new Array(5 - full + 1).join("☆");
        document.querySelectorAll("[data-live-rating]").forEach(function (el) { el.textContent = rating; });
        document.querySelectorAll("[data-live-stars]").forEach(function (el) { el.textContent = stars; });
        if (count) {
          document.querySelectorAll("[data-live-number]").forEach(function (el) { el.textContent = count; });
          document.querySelectorAll("[data-live-count]").forEach(function (el) {
            el.textContent = (el.dataset.prefix ? el.dataset.prefix + " " : "") + count + " " + el.dataset.suffix;
          });
        }
        document.querySelectorAll(".live-credit").forEach(function (el) { el.hidden = false; });
        document.querySelectorAll("[data-live-label]").forEach(function (el) {
          el.setAttribute("aria-label", "Rated " + rating + " out of 5" + (count ? " from " + count + " reviews on Google Maps" : " on Google Maps"));
        });
      })
      .catch(function () { /* keep the fixed rating */ });
  }

  /* "Read all reviews" links: point at the Google listing, hidden until it is set */
  document.querySelectorAll("[data-reviews-link]").forEach(function (link) {
    if (!cfg.reviewsUrl) { link.hidden = true; return; }
    link.href = cfg.reviewsUrl;
    link.addEventListener("click", function () { track("reviews_click", { link_text: "read_all" }); });
  });

  /* Google rating: becomes a link once the listing address is set */
  var reviewsLink = document.getElementById("reviews-link");
  if (reviewsLink && cfg.reviewsUrl) {
    reviewsLink.href = cfg.reviewsUrl;
    reviewsLink.target = "_blank";
    reviewsLink.rel = "noopener";
    var ext = reviewsLink.querySelector(".ext");
    if (ext) ext.hidden = false;
    reviewsLink.addEventListener("click", function () { track("reviews_click"); });
  }
  /* Investor kit forms: the pop-up (every brochure / master plan button) and the section near the end.
     Both are the same form, share what the visitor has already sent, and never ask twice. */
  var savedLead = null; // name and number from any form, used to pre-fill the others
  var kitLead = null;   // set only once the investor kit itself has been requested
  try { savedLead = JSON.parse(sessionStorage.getItem("eh_lead") || "null"); } catch (err) { savedLead = null; }
  try { kitLead = JSON.parse(sessionStorage.getItem("eh_kit") || "null"); } catch (err) { kitLead = null; }
  function store(key, value) { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* storage unavailable */ } }
  function pretty(digits) { return "+91 " + digits.slice(0, 5) + " " + digits.slice(5); }

  var kits = [];
  function setupKit(form) {
    var fields = form.querySelector(".sheet-fields");
    var done = form.querySelector(".sheet-done");
    var phone = form.querySelector('input[name="phone"]');
    var call = form.querySelector('input[name="call"]');
    var err = form.querySelector(".field-error");
    var number = form.querySelector(".kit-number");
    var callNote = form.querySelector(".kit-call-note");
    var link = form.querySelector(".kit-link");
    var kit = { asset: "brochure" };

    function clearErr() { err.hidden = true; err.textContent = ""; phone.removeAttribute("aria-invalid"); }
    kit.clearErr = clearErr;
    kit.showFields = function (focus) {
      fields.hidden = false;
      done.hidden = true;
      var known = (kitLead && kitLead.phone) || (savedLead && savedLead.phone);
      if (known && !phone.value) phone.value = known;
      if (focus) phone.focus();
    };
    kit.showDone = function (focus) {
      var asset = ASSETS[kit.asset];
      fields.hidden = true;
      done.hidden = false;
      number.textContent = pretty(kitLead.phone);
      callNote.hidden = !kitLead.call;
      link.textContent = asset.open;
      link.href = asset.url || "#contact";
      link.hidden = !asset.url;
      if (focus) form.querySelector(".kit-wa").focus();
    };
    kit.refresh = function () { if (kitLead && kitLead.phone) kit.showDone(false); else kit.showFields(false); };

    phone.addEventListener("input", clearErr);
    link.addEventListener("click", function () { track("file_open", { asset_type: kit.asset, link_url: ASSETS[kit.asset].url }); });
    form.querySelector(".kit-change").addEventListener("click", function () { kit.showFields(true); });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      clearErr();
      var digits = cleanPhone(phone.value);
      if (!validPhone(digits)) {
        err.textContent = "Please enter a valid 10-digit mobile number.";
        err.hidden = false;
        phone.setAttribute("aria-invalid", "true");
        phone.focus();
        return;
      }
      kitLead = { phone: digits, call: call.checked };
      savedLead = { name: (savedLead && savedLead.name) || "", phone: digits };
      store("eh_kit", kitLead);
      store("eh_lead", savedLead);
      var formName = form.dataset.form || "investor_kit";
      track(ASSETS[kit.asset].event, {
        conversion_type: "lead", lead_type: "investor_kit", asset_type: kit.asset, lead_status: "submitted",
        placement: formName, wants_call: call.checked
      });
      sendLead({ request: ASSETS[kit.asset].request, name: savedLead.name, phone: digits, call: call.checked, form: formName });
      kits.forEach(function (k) { if (k !== kit) k.refresh(); });
      var vPhoneEl = document.getElementById("v-phone");
      if (vPhoneEl && !vPhoneEl.value) vPhoneEl.value = digits;
      kit.showDone(true);
      // Hand over to the WhatsApp bot: its reply carries the kit. The button above stays as a fallback.
      if (waNumber) window.open(waLink(form.querySelector(".kit-wa").dataset.wa), "_blank", "noopener");
    });

    kits.push(kit);
    return kit;
  }

  // The section near the end of the page
  var kitSection = document.getElementById("kit-form");
  if (kitSection) setupKit(kitSection).refresh();

  // The pop-up
  var sheet = document.getElementById("download-sheet");
  var dlForm = document.getElementById("download-form");
  if (sheet && dlForm) {
    var sheetKit = setupKit(dlForm);
    document.querySelectorAll("[data-download]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        sheetKit.asset = ASSETS[btn.dataset.download] ? btn.dataset.download : "brochure";
        track("form_open", { lead_type: "investor_kit", asset_type: sheetKit.asset, placement: placementOf(btn) });
        sheetKit.clearErr();
        if (typeof sheet.showModal !== "function") {
          location.hash = "#contact";
          return;
        }
        sheet.showModal();
        if (kitLead && kitLead.phone) sheetKit.showDone(true); else sheetKit.showFields(true);
      });
    });
    dlForm.querySelector(".sheet-close").addEventListener("click", function () { sheet.close(); });
    sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
  }

  /* Site visit booking: name and number go to Zoho CRM first, so the lead is kept even if no slot is chosen.
     Then the visitor picks a slot in Zoho Bookings, shown on the page. */
  var visitForm = document.getElementById("visit-form");
  if (visitForm) {
    var vName = document.getElementById("v-name");
    var vPhone = document.getElementById("v-phone");
    var vError = document.getElementById("v-error");
    var vDone = document.getElementById("visit-done");
    if (savedLead) { vName.value = savedLead.name || ""; vPhone.value = savedLead.phone || ""; }

    function clearVisitErrors() {
      vError.hidden = true;
      vError.textContent = "";
      vName.removeAttribute("aria-invalid");
      vPhone.removeAttribute("aria-invalid");
    }
    [vName, vPhone].forEach(function (el) { el.addEventListener("input", clearVisitErrors); });

    visitForm.addEventListener("submit", function (e) {
      e.preventDefault();
      clearVisitErrors();
      var name = vName.value.trim();
      var digits = cleanPhone(vPhone.value);
      function fail(el, msg) { vError.textContent = msg; vError.hidden = false; el.setAttribute("aria-invalid", "true"); el.focus(); }
      if (name.length < 2) return fail(vName, "Please enter your name.");
      if (!validPhone(digits)) return fail(vPhone, "Please enter a valid 10-digit mobile number.");

      track("book_site_visit_submitted", { conversion_type: "lead", lead_type: "site_visit", lead_status: "submitted", placement: "visit" });
      sendLead({ request: "Site visit booking", name: name, phone: digits, call: true, form: "site_visit" });
      savedLead = { name: name, phone: digits };
      store("eh_lead", savedLead);
      var kitPhoneEl = document.getElementById("kit-phone");
      if (kitPhoneEl && !kitPhoneEl.value) kitPhoneEl.value = digits;

      // Zoho Bookings, with the name and number already filled in. The part after # never leaves the browser's address.
      var slot = cfg.bookingsUrl + "?Name=" + encodeURIComponent(name) + "&Contact%20Number=" + encodeURIComponent("+91" + digits);
      document.getElementById("booking-link").href = slot;
      if (!noEmbeds) document.getElementById("booking-frame").src = slot;
      document.getElementById("v-done-name").textContent = name.split(" ")[0];
      visitForm.hidden = true;
      vDone.hidden = false;
      vDone.focus();
    });
  }

  /* Desktop: brochure and site-visit buttons appear once the visitor scrolls past the first screen */
  var sticky = document.querySelector(".sticky");
  var hero = document.querySelector(".hero");
  if (sticky && hero && "IntersectionObserver" in window) {
    var heroWatch = new IntersectionObserver(function (entries) {
      sticky.classList.toggle("at-top", entries[0].isIntersecting);
    }, { rootMargin: "0px 0px -35% 0px" });
    heroWatch.observe(hero);

    var formsInView = {};
    var formWatch = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { formsInView[en.target.id] = en.isIntersecting; });
      var near = formsInView["visit-form"] || formsInView["kit-form"] || false;
      sticky.classList.toggle("near-form", near);
      document.body.classList.toggle("form-in-view", near);
    }, { threshold: 0.15 });
    ["visit-form", "kit-form"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) formWatch.observe(el);
    });
  }

  var y = document.getElementById("year");
  if (y) y.textContent = new Date().getFullYear();
})();
