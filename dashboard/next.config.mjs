/** @type {import('next').NextConfig} */

// Gli header di sicurezza, su ogni risposta.
//
// - X-Frame-Options: nessuno incornicia Jarvis in un'altra pagina. Un pannello
//   con bottoni che spendono (genera, approva, cancella) dentro un iframe
//   altrui è il clickjacking da manuale.
// - nosniff: un file servito come testo resta testo, il browser non indovina.
// - Referrer-Policy: gli indirizzi interni dell'app (con id di progetti e
//   scene) non escono verso i siti che si aprono da qui.
// - HSTS: dopo la prima visita, solo https.
// - Permissions-Policy: il microfono serve (le registrazioni per la voce), la
//   camera e la posizione no.
//
// Niente Content-Security-Policy per ora: senza un inventario di script e
// sorgenti multimediali (fornitori, storage, font) spegnerebbe pezzi di app in
// silenzio — un controllo che rompe è un controllo che si toglie.
const SICUREZZA = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self), payment=()" },
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SICUREZZA }];
  },
};

export default nextConfig;
