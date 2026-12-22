// Linku i shkurtër i Rent a Car: /rent/emri-i-biznesit → /rent/?c=emri-i-biznesit
(function () { var m = location.pathname.match(/^\/rent\/([a-z0-9][a-z0-9-]{1,60})\/?$/); if (m && m[1] !== "admin" && !/\.github\.io$/.test(location.hostname)) location.replace("/rent/?c=" + m[1] + (location.search ? "&" + location.search.slice(1) : "")); })();
// Linku i shkurtër /emri-i-biznesit: skedarët relativë duhet të ngarkohen nga rrënja e faqes.
if (!/\.github\.io$/.test(location.hostname) && /^\/(?!rent\/?$)[a-z0-9][a-z0-9-]{1,60}\/?$/.test(location.pathname)) document.write('<base href="/">');
