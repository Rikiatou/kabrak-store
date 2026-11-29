// Serves /storefront/<slug> with the shop's own name, icon and manifest already in the HTML,
// so "Add to Home Screen" saves the shop (not the KABRAK back office) and WhatsApp previews show the shop.
const apiBase = () => (process.env.VITE_API_URL || 'https://kabrak-store-production.up.railway.app').replace(/\/$/, '').replace(/\/api$/, '');

const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const setMeta = (html, attr, key, value) =>
  html.replace(new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`), `$1${esc(value)}$2`);

export default async function handler(req, res) {
  const slug = String(req.query.slug || '');
  const origin = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const api = apiBase();

  if (req.query.manifest) {
    try {
      const r = await fetch(`${api}/api/public/manifest/${encodeURIComponent(slug)}?origin=${encodeURIComponent(origin)}`);
      res.status(r.status);
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(await r.text());
    } catch {
      res.status(502).json({ success: false });
    }
    return;
  }

  let html;
  try {
    html = await (await fetch(`${origin}/index.html`)).text();
  } catch {
    res.status(502).send('Unavailable');
    return;
  }

  try {
    const r = await fetch(`${api}/api/public/tenant/${encodeURIComponent(slug)}`);
    const tenant = r.ok ? (await r.json()).data : null;
    if (tenant?.name) {
      const name = tenant.name;
      const en = tenant.language === 'en';
      const description = en ? `${name} online shop: see the products and order on WhatsApp.` : `Boutique en ligne ${name} : voir les produits et commander sur WhatsApp.`;
      const url = `${origin}/storefront/${encodeURIComponent(slug)}`;
      const icon = tenant.logo ? `${api}/api/public/icon/${encodeURIComponent(slug)}` : `${origin}/apple-touch-icon.png`;
      html = html
        .replace(/<title>[^<]*<\/title>/, `<title>${esc(name)}</title>`)
        .replace(/<link rel="manifest" href="[^"]*"/, `<link rel="manifest" href="/storefront/${esc(encodeURIComponent(slug))}/manifest.webmanifest"`)
        .replace(/<link rel="apple-touch-icon" sizes="180x180" href="[^"]*"/, `<link rel="apple-touch-icon" sizes="180x180" href="${esc(icon)}"`);
      html = setMeta(html, 'name', 'apple-mobile-web-app-title', name);
      html = setMeta(html, 'name', 'application-name', name);
      html = setMeta(html, 'name', 'theme-color', tenant.invoiceColor || '#2563eb');
      html = setMeta(html, 'name', 'description', description);
      for (const [k, v] of [['og:url', url], ['og:title', name], ['og:description', description], ['og:site_name', name]]) html = setMeta(html, 'property', k, v);
      for (const [k, v] of [['twitter:url', url], ['twitter:title', name], ['twitter:description', description]]) html = setMeta(html, 'name', k, v);
      if (tenant.logo) {
        html = setMeta(html, 'property', 'og:image', icon);
        html = setMeta(html, 'name', 'twitter:image', icon);
      }
    }
  } catch {
    // Fall back to the plain app shell; the page still loads the storefront.
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
  res.send(html);
}
