import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Lo script first-party di Track'em.
//
// Viene servito dal dominio di Jarvis e non da un CDN di terze parti: è
// esattamente il motivo per cui gli adblock non lo tolgono di mezzo.
// Nessuna dipendenza, nessun cookie di terze parti, niente PII inviata se
// non quella che il negozio passa esplicitamente al checkout.

const SCRIPT = String.raw`(function () {
  "use strict";
  var s = document.currentScript;
  var ENDPOINT = (s && s.getAttribute("data-endpoint")) ||
    (s && s.src ? s.src.replace(/\/api\/trackem\/script.*$/, "") : "") + "/api/trackem/collect";
  var BRAND = (s && s.getAttribute("data-brand")) || "onyx";
  var AUTO = (s && s.getAttribute("data-auto")) !== "off";

  var LS_V = "trackem.vid", SS_S = "trackem.sid", SS_CTX = "trackem.ctx";

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = (Math.random() * 16) | 0;
      return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
  }
  function store(kind, key, value) {
    try { (kind === "l" ? localStorage : sessionStorage).setItem(key, value); } catch (e) {}
  }
  function read(kind, key) {
    try { return (kind === "l" ? localStorage : sessionStorage).getItem(key); } catch (e) { return null; }
  }
  function cookie(name) {
    var m = document.cookie.match("(^|;)\\s*" + name + "\\s*=\\s*([^;]+)");
    return m ? m.pop() : null;
  }
  function param(name) {
    try { return new URLSearchParams(location.search).get(name) || null; } catch (e) { return null; }
  }

  // Identità: il visitatore vive nel localStorage (dominio del negozio,
  // quindi first-party), la sessione nel sessionStorage.
  var vid = read("l", LS_V);
  if (!vid) { vid = uuid(); store("l", LS_V, vid); }
  var sid = read("s", SS_S);
  var nuova = !sid;
  if (!sid) { sid = uuid(); store("s", SS_S, sid); }

  // Contesto di sessione: catturato all'ingresso e congelato. Se l'utente
  // naviga, la sorgente non deve cambiare a metà visita.
  var ctx;
  try { ctx = JSON.parse(read("s", SS_CTX) || "null"); } catch (e) { ctx = null; }
  if (!ctx) {
    var fbclid = param("fbclid");
    ctx = {
      landing_url: location.href,
      referrer: document.referrer || null,
      utm_source: param("utm_source"),
      utm_medium: param("utm_medium"),
      utm_campaign: param("utm_campaign"),
      utm_content: param("utm_content"),
      utm_term: param("utm_term"),
      fbclid: fbclid,
      ttclid: param("ttclid"),
      gclid: param("gclid"),
      fbp: cookie("_fbp"),
      fbc: cookie("_fbc") || (fbclid ? "fb.1." + Date.now() + "." + fbclid : null),
      device: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop",
      started_at: new Date().toISOString()
    };
    store("s", SS_CTX, JSON.stringify(ctx));
  }

  function send(name, data) {
    data = data || {};
    var body = {
      brand: BRAND,
      event_id: data.event_id || uuid(),
      event_name: name,
      session_id: sid,
      visitor_id: vid,
      occurred_at: new Date().toISOString(),
      url: location.href,
      referrer: document.referrer || null,
      value: typeof data.value === "number" ? data.value : undefined,
      currency: data.currency || "EUR",
      order_ref: data.order_ref,
      props: data.props || {},
      email: data.email,
      phone: data.phone,
      first_name: data.first_name,
      last_name: data.last_name,
      city: data.city,
      zip: data.zip,
      country: data.country,
      session: ctx
    };
    var payload = JSON.stringify(body);
    // sendBeacon sopravvive al cambio pagina: senza, gli acquisti si perdono
    // proprio nel momento in cui contano.
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "application/json" }));
        return body.event_id;
      }
    } catch (e) {}
    try {
      fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true, mode: "cors" });
    } catch (e) {}
    return body.event_id;
  }

  var api = {
    track: send,
    pageView: function () { return send("page_view"); },
    viewContent: function (d) { return send("view_content", d); },
    addToCart: function (d) { return send("add_to_cart", d); },
    initiateCheckout: function (d) { return send("initiate_checkout", d); },
    purchase: function (d) { return send("purchase", d); },
    lead: function (d) { return send("lead", d); },
    visitorId: function () { return vid; },
    sessionId: function () { return sid; },
    isNewSession: nuova
  };
  window.trackem = api;

  // Coda: se il negozio chiama trackem() prima che lo script sia pronto,
  // le chiamate non vengono perse.
  var q = window.trackemQueue;
  if (q && q.length) { for (var i = 0; i < q.length; i++) { try { send(q[i][0], q[i][1]); } catch (e) {} } }
  window.trackemQueue = { push: function (a) { try { send(a[0], a[1]); } catch (e) {} } };

  if (AUTO) {
    api.pageView();
    // SPA (Shopify con temi moderni): il cambio pagina non ricarica lo script.
    var last = location.href;
    setInterval(function () {
      if (location.href !== last) { last = location.href; api.pageView(); }
    }, 800);
  }
})();`;

export async function GET() {
  return new NextResponse(SCRIPT, {
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=300",
      "access-control-allow-origin": "*",
    },
  });
}
