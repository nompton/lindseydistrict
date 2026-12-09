/* GRID Websites measurement: one Meta pixel + one GA4 property shared by every
 * GRID neighborhood site (reports split by hostname).
 * Privacy: nothing that identifies a person goes to Meta or Google. No advanced
 * matching, no user_data, no names/emails/phones/addresses in event params;
 * autoConfig is off so the pixel doesn't scrape buttons or form fields. */
(function () {
  var PIXEL = "1665240617881550", GA4 = "G-BVRTBJTTBH";
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
  window.fbq("set", "autoConfig", false, PIXEL);
  window.fbq("init", PIXEL);
  window.fbq("track", "PageView");

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  var g = document.createElement("script");
  g.async = true; g.src = "https://www.googletagmanager.com/gtag/js?id=" + GA4;
  (document.head || document.documentElement).appendChild(g);
  window.gtag("js", new Date());
  window.gtag("config", GA4);

  /* A lead went through: which form, never who. */
  window.gridTrackLead = function (kind) {
    kind = kind || "contact";
    try { window.fbq("track", "Lead", { content_name: kind }); } catch (e) {}
    try { window.gtag("event", "generate_lead", { form_type: kind, site_name: location.hostname }); } catch (e) {}
  };
  window.gridTrackEstimate = function () {
    try { window.gtag("event", "home_value_estimate", { site_name: location.hostname }); } catch (e) {}
    try { window.fbq("trackCustom", "HomeValueEstimate"); } catch (e) {}
  };
  /* Call / text taps anywhere on the page count as a Contact. */
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="tel:"], a[href^="sms:"]');
    if (!a) return;
    var method = /^sms:/i.test(a.getAttribute("href") || "") ? "text" : "call";
    try { window.fbq("track", "Contact"); } catch (x) {}
    try { window.gtag("event", "contact", { method: method, site_name: location.hostname }); } catch (x) {}
  }, true);
})();
