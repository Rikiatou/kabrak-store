// Static, crawlable FR/EN pages for Google and AI assistants (the app itself is a JS SPA).
// Run: npm run seo  (writes into public/)
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = 'https://kabrak-store.kabrakeng.com';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TODAY = new Date().toISOString().slice(0, 10);
const WA = 'https://wa.me/237653561862';
const EMAIL = 'contact@kabrakeng.com';

const PLANS = [
  { name: 'Store', price: 4900, usd: 8, fr: '1 boutique, 1 utilisateur : caisse, stock, factures, clients, dettes, dépenses', en: '1 store, 1 user: POS, stock, invoices, clients, debts, expenses' },
  { name: 'Shop', price: 9900, usd: 16, fr: '1 boutique, 3 utilisateurs, boutique en ligne (vitrine), commandes, fidélité', en: '1 store, 3 users, online shop (storefront), orders, loyalty' },
  { name: 'Business', price: 14900, usd: 24, fr: 'boutiques et utilisateurs illimités, rapports IA, transfert de stock', en: 'unlimited stores and users, AI reports, stock transfer' },
];

const FEATURES_FR = [
  ['Caisse rapide, même sans internet', "Vente en quelques secondes au téléphone ou à l'ordinateur, lecteur de codes-barres, espèces, Orange Money, MTN, Wave, carte. Les ventes faites hors ligne se synchronisent au retour du réseau."],
  ['Stock juste', "Stock déduit à chaque vente, par taille et couleur si besoin, alertes de stock bas, achats et fournisseurs, inventaire, prix d'achat et prix de vente."],
  ['Factures et reçus WhatsApp', 'Facture PDF avec votre logo, reçu envoyé sur WhatsApp, ticket pour imprimante 80 mm.'],
  ['Dettes clients', 'Qui vous doit combien, depuis quand, avec rappel WhatsApp en un clic.'],
  ['Caisse et rapport du jour', "Fond de caisse le matin, comptage le soir, écart affiché, rapport Z, rapport du soir sur WhatsApp."],
  ['Vrai bénéfice', 'Marge calculée avec le prix d’achat de chaque article vendu, moins les dépenses : loyer, transport, salaires.'],
  ['Équipe', 'Chaque vendeur a son accès et ses droits ; le soir, vous voyez qui a vendu quoi. Le prix d’achat est caché aux caissiers.'],
  ['Boutique en ligne', 'Un lien à partager sur WhatsApp et Instagram : vos clients choisissent et commandent, la commande arrive dans l’app (offres Shop et Business).'],
  ['Plusieurs boutiques', 'Chaque boutique a son stock et ses ventes, transfert de stock entre boutiques, vue globale pour le propriétaire (offre Business).'],
];
const FEATURES_EN = [
  ['Fast POS, even offline', 'Sell in seconds on phone or computer, barcode scanner, cash, mobile money (MTN MoMo, M-Pesa, Airtel Money, Orange Money, Wave), card. Offline sales sync when the network is back.'],
  ['Accurate stock', 'Stock deducted at each sale, by size and colour if needed, low-stock alerts, purchases and suppliers, stock count, buy and sell prices.'],
  ['Invoices and WhatsApp receipts', 'PDF invoice with your logo, receipt sent on WhatsApp, 80 mm printer ticket.'],
  ['Client debts', 'Who owes you how much and since when, with a one-click WhatsApp reminder.'],
  ['Cash drawer and daily report', 'Opening float in the morning, count in the evening, difference shown, Z report, evening report on WhatsApp.'],
  ['Real profit', 'Margin computed from the buy price of every item sold, minus expenses: rent, transport, salaries.'],
  ['Team', 'Each seller has an account and permissions; in the evening you see who sold what. Buy prices are hidden from cashiers.'],
  ['Online shop', 'A link to share on WhatsApp and Instagram: customers pick and order, the order lands in the app (Shop and Business plans).'],
  ['Several stores', 'Each store has its stock and sales, stock transfer between stores, an overall view for the owner (Business plan).'],
];

const TYPES = [
  { fr: 'supermarche', en: 'supermarket', frName: 'supermarché et alimentation générale', enName: 'supermarkets and grocery stores', frShort: 'Supermarché', enShort: 'Supermarket',
    frNeed: "Beaucoup d'articles, des codes-barres, plusieurs caissières, des achats fournisseurs chaque semaine et des produits qui périment.", enNeed: 'Many items, barcodes, several cashiers, weekly supplier purchases and products that expire.',
    frTip: "Scannez les codes-barres à la caisse, enregistrez les livraisons fournisseurs avec le prix d'achat, et suivez la caisse de chaque caissière. Pour un grand supermarché avec plusieurs caisses en réseau, KABRAK propose aussi KABRAK Retail.", enTip: 'Scan barcodes at the till, record supplier deliveries with the buy price and track each cashier’s drawer. For a large supermarket with networked tills, KABRAK also offers KABRAK Retail.' },
  { fr: 'boutique-vetements', en: 'clothing-store', frName: 'boutique de vêtements et chaussures', enName: 'clothing and shoe stores', frShort: 'Boutique de vêtements', enShort: 'Clothing store',
    frNeed: 'Le même modèle en plusieurs tailles et couleurs, des clientes qui achètent à crédit et des commandes sur WhatsApp et Instagram.', enNeed: 'The same item in several sizes and colours, customers who buy on credit and orders on WhatsApp and Instagram.',
    frTip: 'Stock par taille et couleur, dettes clientes avec rappel WhatsApp, et une vitrine en ligne à partager dans vos statuts.', enTip: 'Stock by size and colour, customer debts with WhatsApp reminders, and an online storefront to share in your status.' },
  { fr: 'quincaillerie', en: 'hardware-store', frName: 'quincaillerie et matériaux', enName: 'hardware and building materials stores', frShort: 'Quincaillerie', enShort: 'Hardware store',
    frNeed: 'Des centaines de références, des ventes au détail et en gros, des clients entrepreneurs qui paient plus tard.', enNeed: 'Hundreds of items, retail and bulk sales, contractor clients who pay later.',
    frTip: 'Import du catalogue, unités et cartons, factures et proformas au nom du client, suivi des dettes des entrepreneurs.', enTip: 'Catalogue import, units and cartons, invoices and pro formas in the client’s name, contractor debt tracking.' },
  { fr: 'cosmetiques', en: 'cosmetics-shop', frName: 'boutique de cosmétiques et parfumerie', enName: 'cosmetics and perfume shops', frShort: 'Cosmétiques', enShort: 'Cosmetics shop',
    frNeed: 'Beaucoup de petites références, des promotions, des clientes fidèles et des ventes sur les réseaux sociaux.', enNeed: 'Many small items, promotions, loyal customers and sales on social media.',
    frTip: 'Fidélité client, remises contrôlées, vitrine en ligne et alertes de stock bas.', enTip: 'Customer loyalty, controlled discounts, online storefront and low-stock alerts.' },
  { fr: 'telephonie-electronique', en: 'phone-electronics-shop', frName: 'téléphonie, électronique et accessoires', enName: 'phone, electronics and accessories shops', frShort: 'Téléphonie et électronique', enShort: 'Phone and electronics shop',
    frNeed: 'Des articles chers, des numéros de série, des garanties et des réparations.', enNeed: 'Expensive items, serial numbers, warranties and repairs.',
    frTip: "Facture avec le détail de l'article, suivi de la marge par produit, et mode Services pour les réparations.", enTip: 'Invoice with the item details, margin per product, and Services mode for repairs.' },
  { fr: 'depot-boissons', en: 'drinks-depot', frName: 'dépôt de boissons et grossiste', enName: 'drinks depots and wholesalers', frShort: 'Dépôt de boissons', enShort: 'Drinks depot',
    frNeed: 'Des casiers et cartons, des livraisons, des clients revendeurs à crédit.', enNeed: 'Crates and cartons, deliveries, reseller clients on credit.',
    frTip: 'Vente au carton ou à l’unité, livraisons, dettes des revendeurs et bénéfice réel après transport.', enTip: 'Sell by carton or unit, deliveries, reseller debts and real profit after transport.' },
  { fr: 'pieces-auto', en: 'auto-parts-store', frName: 'pièces auto et moto', enName: 'auto and motorbike parts stores', frShort: 'Pièces auto', enShort: 'Auto parts store',
    frNeed: 'Des milliers de références, des recherches rapides et des garagistes clients réguliers.', enNeed: 'Thousands of references, fast search and regular mechanic clients.',
    frTip: 'Recherche par nom ou code, import Excel du stock, dettes des garages et historique par client.', enTip: 'Search by name or code, Excel stock import, garage debts and history per client.' },
  { fr: 'prestataires-services', en: 'service-business', frName: 'prestataires de services (salon, atelier, agence)', enName: 'service businesses (salon, workshop, agency)', frShort: 'Prestataires de services', enShort: 'Service business',
    frNeed: 'Pas de stock, mais des prestations, des rendez-vous, des projets et des factures.', enNeed: 'No stock, but services, appointments, projects and invoices.',
    frTip: 'Le mode Services de KABRAK remplace les produits par vos prestations, avec agenda, projets, factures récurrentes et suivi des paiements.', enTip: 'KABRAK’s Services mode replaces products with your services, with calendar, projects, recurring invoices and payment tracking.' },
];

const COUNTRIES = [
  ['cameroun', 'cameroon', 'Cameroun', 'Cameroon', 'au Cameroun', 'CM', 'XAF', 'Douala, Yaoundé, Bafoussam'],
  ['cote-d-ivoire', 'cote-d-ivoire', "Côte d'Ivoire", "Côte d'Ivoire", "en Côte d'Ivoire", 'CI', 'XOF', 'Abidjan, Bouaké, Yamoussoukro'],
  ['senegal', 'senegal', 'Sénégal', 'Senegal', 'au Sénégal', 'SN', 'XOF', 'Dakar, Thiès, Touba'],
  ['gabon', 'gabon', 'Gabon', 'Gabon', 'au Gabon', 'GA', 'XAF', 'Libreville, Port-Gentil'],
  ['congo', 'congo', 'Congo', 'Congo', 'au Congo', 'CG', 'XAF', 'Brazzaville, Pointe-Noire'],
  ['benin', 'benin', 'Bénin', 'Benin', 'au Bénin', 'BJ', 'XOF', 'Cotonou, Porto-Novo'],
  ['togo', 'togo', 'Togo', 'Togo', 'au Togo', 'TG', 'XOF', 'Lomé, Kara'],
  ['burkina-faso', 'burkina-faso', 'Burkina Faso', 'Burkina Faso', 'au Burkina Faso', 'BF', 'XOF', 'Ouagadougou, Bobo-Dioulasso'],
  ['mali', 'mali', 'Mali', 'Mali', 'au Mali', 'ML', 'XOF', 'Bamako, Sikasso'],
  ['niger', 'niger', 'Niger', 'Niger', 'au Niger', 'NE', 'XOF', 'Niamey, Zinder'],
  ['tchad', 'chad', 'Tchad', 'Chad', 'au Tchad', 'TD', 'XAF', "N'Djamena, Moundou"],
  ['guinee', 'guinea', 'Guinée', 'Guinea', 'en Guinée', 'GN', 'USD', 'Conakry'],
  ['rdc', 'dr-congo', 'RD Congo', 'DR Congo', 'en RD Congo', 'CD', 'USD', 'Kinshasa, Lubumbashi'],
  ['nigeria', 'nigeria', 'Nigeria', 'Nigeria', 'au Nigeria', 'NG', 'NGN', 'Lagos, Abuja, Kano, Port Harcourt'],
  ['ghana', 'ghana', 'Ghana', 'Ghana', 'au Ghana', 'GH', 'GHS', 'Accra, Kumasi, Tamale'],
  ['kenya', 'kenya', 'Kenya', 'Kenya', 'au Kenya', 'KE', 'USD', 'Nairobi, Mombasa, Kisumu'],
  ['ouganda', 'uganda', 'Ouganda', 'Uganda', 'en Ouganda', 'UG', 'USD', 'Kampala'],
  ['tanzanie', 'tanzania', 'Tanzanie', 'Tanzania', 'en Tanzanie', 'TZ', 'USD', 'Dar es Salaam, Arusha'],
  ['rwanda', 'rwanda', 'Rwanda', 'Rwanda', 'au Rwanda', 'RW', 'USD', 'Kigali'],
  ['zambie', 'zambia', 'Zambie', 'Zambia', 'en Zambie', 'ZM', 'USD', 'Lusaka'],
  ['sierra-leone', 'sierra-leone', 'Sierra Leone', 'Sierra Leone', 'en Sierra Leone', 'SL', 'USD', 'Freetown'],
  ['liberia', 'liberia', 'Liberia', 'Liberia', 'au Liberia', 'LR', 'USD', 'Monrovia'],
  ['gambie', 'gambia', 'Gambie', 'Gambia', 'en Gambie', 'GM', 'USD', 'Banjul'],
].map(([fr, en, frName, enName, inFr, code, currency, cities]) => ({ fr, en, frName, enName, inFr, code, currency, cities, cfa: currency === 'XAF' || currency === 'XOF' }));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fcfa = (n) => `${n.toLocaleString('fr-FR').replace(/\u202f|\u00a0/g, ' ')} FCFA`;
const priceFr = (p) => fcfa(p.price);
const priceEn = (p, c) => (c && !c.cfa ? `${p.price.toLocaleString('en-US')} FCFA (about $${p.usd})` : `${p.price.toLocaleString('en-US')} FCFA`);
const curFr = (c) => (c.cfa ? `Franc CFA (${c.currency})` : c.currency === 'USD' ? 'Dollar US (USD)' : c.currency);
const curEn = (c) => (c.cfa ? `CFA franc (${c.currency})` : c.currency === 'NGN' ? 'Naira (NGN)' : c.currency === 'GHS' ? 'Cedi (GHS)' : 'US dollar (USD)');

const ORG = { '@type': 'Organization', name: 'KABRAK ENG', url: 'https://kabrakeng.com', email: EMAIL, telephone: '+237653561862', address: { '@type': 'PostalAddress', addressLocality: 'Douala', addressCountry: 'CM' } };
const softwareLd = (areas, en) => ({
  '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'KABRAK Store',
  applicationCategory: 'BusinessApplication', applicationSubCategory: en ? 'Point of sale and store management software' : 'Logiciel de caisse et de gestion commerciale', operatingSystem: 'Web, Android, iOS',
  url: SITE, inLanguage: ['fr', 'en'], publisher: ORG, areaServed: areas,
  offers: PLANS.map((p) => ({ '@type': 'Offer', name: p.name, price: p.price, priceCurrency: 'XAF', priceSpecification: { '@type': 'UnitPriceSpecification', price: p.price, priceCurrency: 'XAF', unitText: 'MONTH' } })),
});
const faqLd = (faq) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) });
const crumbsLd = (items) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) });

const CSS = `*{box-sizing:border-box}body{margin:0;font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;line-height:1.65;background:#fff}
header,main,footer{max-width:960px;margin:0 auto;padding:0 20px}header{display:flex;justify-content:space-between;align-items:center;padding-top:18px;padding-bottom:18px;border-bottom:1px solid #e5e7eb}
.brand{font-weight:800;color:#1e40af;text-decoration:none;font-size:18px}.brand span{color:#111827}
h1{font-size:32px;line-height:1.2;margin:32px 0 12px;color:#111827}h2{font-size:22px;margin:36px 0 12px;color:#111827}h3{font-size:16px;margin:0 0 6px}
.lead{font-size:18px;color:#4b5563}.cta{display:inline-block;background:#1e40af;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600;margin:4px 8px 4px 0}.cta.alt{background:#fff;color:#1e40af;border:1px solid #1e40af}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}.card{border:1px solid #e5e7eb;border-radius:10px;padding:16px}.card p{margin:0;color:#4b5563;font-size:15px}
table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #e5e7eb;padding:10px;text-align:left;vertical-align:top;font-size:15px}th{background:#f9fafb}
details{border:1px solid #e5e7eb;border-radius:8px;padding:12px 14px;margin:8px 0}summary{font-weight:600;cursor:pointer}.crumbs{font-size:14px;color:#6b7280;margin-top:18px}.crumbs a{color:#6b7280}
footer{border-top:1px solid #e5e7eb;margin-top:48px;padding-top:20px;padding-bottom:40px;font-size:14px;color:#6b7280}footer a{color:#1e40af}.links{columns:2;margin-top:12px}@media(max-width:600px){h1{font-size:26px}.links{columns:1}}`;

const paths = [];
function page({ path, lang = 'fr', title, description, h1, lead, body, ld = [], crumbs = [], alternates = [] }) {
  const fr = lang === 'fr';
  const url = SITE + path;
  const signup = fr ? '/register' : '/register?lang=en';
  const links = fr
    ? TYPES.map((t) => `<a href="/logiciel-gestion-commerce/${t.fr}/">Logiciel ${esc(t.frShort.toLowerCase())}</a>`).concat(COUNTRIES.filter((c) => c.cfa).map((c) => `<a href="/logiciel-gestion-commerce/pays/${c.fr}/">Logiciel de gestion ${esc(c.frName)}</a>`)).join('<br>')
    : TYPES.map((t) => `<a href="/en/business-management-software/${t.en}/">${esc(t.enShort)} software</a>`).concat(COUNTRIES.filter((c) => !c.cfa).map((c) => `<a href="/en/business-management-software/country/${c.en}/">Business software ${esc(c.enName)}</a>`)).join('<br>');
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
${alternates.map(([l, p]) => `<link rel="alternate" hreflang="${l}" href="${SITE + p}">`).join('\n')}
<meta name="robots" content="index, follow">
<link rel="icon" type="image/png" href="/favicon.png">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta property="og:locale" content="${fr ? 'fr_FR' : 'en_US'}">
<meta property="og:site_name" content="KABRAK Store">
${ld.map((x) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`).join('\n')}
<style>${CSS}</style>
</head>
<body>
<header><a class="brand" href="${fr ? '/' : '/en/'}">KABRAK <span>Store</span></a><a class="cta" href="${signup}">${fr ? 'Essai gratuit 7 jours' : '7-day free trial'}</a></header>
<main>
${crumbs.length ? `<nav class="crumbs">${crumbs.map(([n, p], i) => (i < crumbs.length - 1 ? `<a href="${p}">${esc(n)}</a> › ` : esc(n))).join('')}</nav>` : ''}
<h1>${esc(h1)}</h1>
<p class="lead">${lead}</p>
<div><a class="cta" href="${signup}">${fr ? "Commencer l'essai gratuit" : 'Start the free trial'}</a><a class="cta alt" href="${WA}">${fr ? 'Parler sur WhatsApp' : 'Chat on WhatsApp'}</a></div>
${body}
</main>
<footer>
<p><strong>KABRAK Store</strong> — ${fr ? 'logiciel de caisse et de gestion pour les commerces, édité par <a href="https://kabrakeng.com/">KABRAK ENG</a>, Douala, Cameroun.' : 'POS and management software for businesses, by <a href="https://kabrakeng.com/en/">KABRAK ENG</a>, Douala, Cameroon.'} WhatsApp <a href="${WA}">+237 653 56 18 62</a> · <a href="mailto:${EMAIL}">${EMAIL}</a></p>
<p>${fr
    ? '<a href="/">Accueil</a> · <a href="/logiciel-gestion-commerce/">Logiciel de gestion commerciale</a> · <a href="/faq/">FAQ</a> · <a href="/en/">English</a>'
    : '<a href="/en/">Home</a> · <a href="/en/business-management-software/">Business management software</a> · <a href="/en/faq/">FAQ</a> · <a href="/">Français</a>'}</p>
<div class="links">${links}</div>
</footer>
</body>
</html>
`;
  const file = join(OUT, path, 'index.html');
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
  paths.push(path);
}

const cards = (list) => `<div class="grid">${list.map(([t, d]) => `<div class="card"><h3>${esc(t)}</h3><p>${esc(d)}</p></div>`).join('')}</div>`;
const pricingFr = () => `<h2>Tarifs</h2><table><tr><th>Offre</th><th>Prix</th><th>Inclus</th></tr>${PLANS.map((p) => `<tr><td><strong>${p.name}</strong></td><td>${priceFr(p)} / mois</td><td>${esc(p.fr)}</td></tr>`).join('')}</table><p>Essai gratuit de 7 jours avec toutes les fonctions, sans carte bancaire. Paiement par Orange Money ou MTN Mobile Money.</p>`;
const pricingEn = (c) => `<h2>Pricing</h2><table><tr><th>Plan</th><th>Price</th><th>Included</th></tr>${PLANS.map((p) => `<tr><td><strong>${p.name}</strong></td><td>${priceEn(p, c || { cfa: false })} / month</td><td>${esc(p.en)}</td></tr>`).join('')}</table><p>7-day free trial with every feature, no card needed.</p>`;
const faqHtml = (faq, en) => `<h2>${en ? 'Frequently asked questions' : 'Questions fréquentes'}</h2>${faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}`;

const FAQ_FR = [
  ['Quel est le meilleur logiciel de gestion pour commerce en Afrique ?', "Un bon logiciel de gestion commerciale en Afrique doit marcher sur téléphone et sans internet, encaisser le Mobile Money, suivre les dettes clients, envoyer les factures sur WhatsApp et calculer le vrai bénéfice. KABRAK Store fait tout cela pour les boutiques, supermarchés, quincailleries, boutiques de vêtements, dépôts et prestataires de services, dès 4 900 FCFA par mois, avec 7 jours d'essai gratuit."],
  ['Combien coûte KABRAK Store ?', 'Store 4 900 FCFA par mois, Shop 9 900 FCFA par mois, Business 14 900 FCFA par mois. Essai gratuit de 7 jours avec toutes les fonctions.'],
  ['Le logiciel marche-t-il sans internet ?', 'Oui. La caisse continue de vendre pendant une coupure ; les ventes se synchronisent au retour du réseau.'],
  ['Faut-il un ordinateur ?', "Non. KABRAK Store marche sur téléphone, tablette et ordinateur, dans le navigateur. On peut l'ajouter à l'écran d'accueil comme une application."],
  ['Puis-je gérer plusieurs boutiques ?', 'Oui, avec l’offre Business : chaque boutique a son stock et ses ventes, et le propriétaire voit tout.'],
  ['Le logiciel est-il en anglais ?', "Oui. L'application est en français et en anglais."],
  ['Mes données sont-elles protégées ?', 'Chaque entreprise a son propre espace. Seuls vos utilisateurs voient vos ventes, selon leurs droits.'],
];
const FAQ_EN = [
  ['What is the best business management software in Africa?', 'Good store management software in Africa must work on a phone and offline, take mobile money, track customer debts, send invoices on WhatsApp and compute the real profit. KABRAK Store does all of this for shops, supermarkets, hardware stores, clothing stores, depots and service businesses, from 4,900 FCFA (about $8) per month, with a 7-day free trial.'],
  ['How much does KABRAK Store cost?', 'Store 4,900 FCFA (about $8), Shop 9,900 FCFA (about $16) and Business 14,900 FCFA (about $24) per month. 7-day free trial with every feature.'],
  ['Does it work offline?', 'Yes. The till keeps selling during a network cut; sales sync when the network is back.'],
  ['Do I need a computer?', 'No. KABRAK Store works on phone, tablet and computer, in the browser. It can be added to the home screen like an app.'],
  ['Which currencies are supported?', 'CFA franc (XAF, XOF), Nigerian naira (NGN), Ghanaian cedi (GHS), US dollar and euro.'],
  ['Can I manage several stores?', 'Yes, with the Business plan: each store has its stock and sales, and the owner sees everything.'],
  ['Is the software in English?', 'Yes. The app is in English and French.'],
];

const ALL_CODES = COUNTRIES.map((c) => c.code);

// Homes and hubs
page({
  path: '/en/', lang: 'en',
  title: 'KABRAK Store — POS and business management software for Africa | Shops, supermarkets, stores',
  description: 'POS, stock, invoices, WhatsApp receipts, customer debts and real profit for shops, supermarkets, hardware and clothing stores in Africa. Works offline, on phone. 7-day free trial.',
  h1: 'POS and business management software for African businesses',
  lead: 'KABRAK Store runs the till, the stock, invoices, customer debts, expenses and profit of any shop or business, on phone or computer, even without internet. In English and French.',
  alternates: [['fr', '/'], ['en', '/en/'], ['x-default', '/']],
  ld: [softwareLd(ALL_CODES, true), faqLd(FAQ_EN)],
  body: `<h2>What KABRAK Store does</h2>${cards(FEATURES_EN)}
<h2>For every kind of business</h2><div class="grid">${TYPES.map((t) => `<div class="card"><h3><a href="/en/business-management-software/${t.en}/">${esc(t.enShort)}</a></h3><p>${esc(t.enNeed)}</p></div>`).join('')}</div>
${pricingEn()}
<h2>Countries</h2><p>${COUNTRIES.map((c) => `<a href="/en/business-management-software/country/${c.en}/">${esc(c.enName)}</a>`).join(' · ')}</p>
${faqHtml(FAQ_EN, true)}`,
});
page({
  path: '/en/business-management-software/', lang: 'en',
  title: 'Business management software for Africa: POS, stock, invoices | KABRAK Store',
  description: 'Choose KABRAK Store for your shop, supermarket, hardware store, clothing store, drinks depot or service business in Africa. Offline POS, mobile money, WhatsApp invoices.',
  h1: 'Business management software for every kind of shop in Africa',
  lead: 'One app for the till, stock, invoices, debts and profit, set up for the way businesses work in Africa.',
  crumbs: [['Home', '/en/'], ['Business management software', '/en/business-management-software/']],
  alternates: [['fr', '/logiciel-gestion-commerce/'], ['en', '/en/business-management-software/'], ['x-default', '/logiciel-gestion-commerce/']],
  ld: [softwareLd(ALL_CODES, true), crumbsLd([['Home', '/en/'], ['Business management software', '/en/business-management-software/']])],
  body: `<div class="grid">${TYPES.map((t) => `<div class="card"><h3><a href="/en/business-management-software/${t.en}/">${esc(t.enShort)} software</a></h3><p>${esc(t.enTip)}</p></div>`).join('')}</div>
<h2>Features</h2>${cards(FEATURES_EN)}${pricingEn()}`,
});
page({
  path: '/logiciel-gestion-commerce/',
  title: 'Logiciel de gestion commerciale et de caisse pour l’Afrique | KABRAK Store',
  description: 'Logiciel de caisse et de gestion pour boutique, supermarché, quincaillerie, boutique de vêtements, dépôt de boissons et prestataires en Afrique. Marche sans internet, Mobile Money, factures WhatsApp. Dès 4 900 FCFA/mois.',
  h1: 'Logiciel de gestion pour tous les commerces en Afrique',
  lead: 'Une seule application pour la caisse, le stock, les factures, les dettes clients et le bénéfice, pensée pour la façon dont les commerces travaillent en Afrique.',
  crumbs: [['Accueil', '/'], ['Logiciel de gestion commerciale', '/logiciel-gestion-commerce/']],
  alternates: [['fr', '/logiciel-gestion-commerce/'], ['en', '/en/business-management-software/'], ['x-default', '/logiciel-gestion-commerce/']],
  ld: [softwareLd(ALL_CODES), faqLd(FAQ_FR), crumbsLd([['Accueil', '/'], ['Logiciel de gestion commerciale', '/logiciel-gestion-commerce/']])],
  body: `<div class="grid">${TYPES.map((t) => `<div class="card"><h3><a href="/logiciel-gestion-commerce/${t.fr}/">Logiciel ${esc(t.frShort.toLowerCase())}</a></h3><p>${esc(t.frTip)}</p></div>`).join('')}</div>
<h2>Fonctions</h2>${cards(FEATURES_FR)}${pricingFr()}
<h2>Pays</h2><p>${COUNTRIES.filter((c) => c.cfa).map((c) => `<a href="/logiciel-gestion-commerce/pays/${c.fr}/">${esc(c.frName)}</a>`).join(' · ')}</p>
${faqHtml(FAQ_FR)}`,
});

// Business types
for (const t of TYPES) {
  const frPath = `/logiciel-gestion-commerce/${t.fr}/`;
  const enPath = `/en/business-management-software/${t.en}/`;
  const alternates = [['fr', frPath], ['en', enPath], ['x-default', frPath]];
  const faqFr = [
    [`Quel logiciel pour gérer un ${t.frShort.toLowerCase()} ?`, `KABRAK Store est un logiciel de caisse et de gestion adapté aux ${t.frName} : ${t.frTip} Essai gratuit de 7 jours.`],
    FAQ_FR[1], FAQ_FR[2], FAQ_FR[3],
  ];
  const faqEn = [
    [`What software should I use to run a ${t.enShort.toLowerCase()}?`, `KABRAK Store is POS and management software suited to ${t.enName}: ${t.enTip} 7-day free trial.`],
    FAQ_EN[1], FAQ_EN[2], FAQ_EN[3],
  ];
  page({
    path: frPath,
    title: `Logiciel de gestion ${t.frShort.toLowerCase()} — caisse, stock, factures | KABRAK Store`,
    description: `Logiciel de caisse et de gestion pour ${t.frName} en Afrique : ventes, stock, factures WhatsApp, dettes clients, bénéfice réel. Marche sans internet. Dès 4 900 FCFA/mois.`,
    h1: `Logiciel de gestion pour ${t.frName}`,
    lead: esc(t.frNeed) + ' ' + esc(t.frTip),
    crumbs: [['Accueil', '/'], ['Logiciel de gestion commerciale', '/logiciel-gestion-commerce/'], [t.frShort, frPath]],
    alternates,
    ld: [softwareLd(ALL_CODES), faqLd(faqFr), crumbsLd([['Accueil', '/'], ['Logiciel de gestion commerciale', '/logiciel-gestion-commerce/'], [t.frShort, frPath]])],
    body: `<h2>Fonctions utiles pour un ${esc(t.frShort.toLowerCase())}</h2>${cards(FEATURES_FR)}${pricingFr()}${faqHtml(faqFr)}<p><a href="${enPath}">English</a></p>`,
  });
  page({
    path: enPath, lang: 'en',
    title: `${t.enShort} management software — POS, stock, invoices | KABRAK Store`,
    description: `POS and management software for ${t.enName} in Africa: sales, stock, WhatsApp invoices, customer debts, real profit. Works offline. From 4,900 FCFA (about $8) per month.`,
    h1: `Management software for ${t.enName}`,
    lead: esc(t.enNeed) + ' ' + esc(t.enTip),
    crumbs: [['Home', '/en/'], ['Business management software', '/en/business-management-software/'], [t.enShort, enPath]],
    alternates,
    ld: [softwareLd(ALL_CODES, true), faqLd(faqEn), crumbsLd([['Home', '/en/'], ['Business management software', '/en/business-management-software/'], [t.enShort, enPath]])],
    body: `<h2>Features for a ${esc(t.enShort.toLowerCase())}</h2>${cards(FEATURES_EN)}${pricingEn()}${faqHtml(faqEn, true)}<p><a href="${frPath}">Français</a></p>`,
  });
}

// Countries
for (const c of COUNTRIES) {
  const frPath = `/logiciel-gestion-commerce/pays/${c.fr}/`;
  const enPath = `/en/business-management-software/country/${c.en}/`;
  const alternates = [['fr', frPath], ['en', enPath], ['x-default', c.cfa || ['GN', 'CD'].includes(c.code) ? frPath : enPath]];
  const typesFr = TYPES.map((t) => `<a href="/logiciel-gestion-commerce/${t.fr}/">${esc(t.frShort)}</a>`).join(' · ');
  const typesEn = TYPES.map((t) => `<a href="/en/business-management-software/${t.en}/">${esc(t.enShort)}</a>`).join(' · ');
  page({
    path: frPath,
    title: `Logiciel de gestion de boutique ${c.inFr} — caisse et stock | KABRAK Store`,
    description: `Logiciel de caisse et de gestion pour commerces ${c.inFr} (${c.cities}) : ventes, stock, factures WhatsApp, Mobile Money, dettes clients. En ${c.cfa ? 'FCFA' : c.currency}. Essai gratuit 7 jours.`,
    h1: `Logiciel de gestion pour commerce ${c.inFr}`,
    lead: `KABRAK Store aide les boutiques, supermarchés et prestataires ${c.inFr} (${esc(c.cities)}…) à gérer la caisse, le stock, les factures et les dettes clients, sur téléphone ou ordinateur, même sans internet.`,
    crumbs: [['Accueil', '/'], ['Logiciel de gestion commerciale', '/logiciel-gestion-commerce/'], [c.frName, frPath]],
    alternates,
    ld: [softwareLd([c.code]), crumbsLd([['Accueil', '/'], ['Logiciel de gestion commerciale', '/logiciel-gestion-commerce/'], [c.frName, frPath]])],
    body: `<table><tr><th>Monnaie</th><td>${curFr(c)}</td></tr><tr><th>Paiements en caisse</th><td>Espèces, Mobile Money, carte</td></tr><tr><th>Langues</th><td>Français et anglais</td></tr></table>
<h2>Fonctions</h2>${cards(FEATURES_FR)}${pricingFr()}<h2>Par type de commerce</h2><p>${typesFr}</p><p><a href="${enPath}">English</a></p>`,
  });
  page({
    path: enPath, lang: 'en',
    title: `Store management and POS software in ${c.enName} | KABRAK Store`,
    description: `POS and management software for businesses in ${c.enName} (${c.cities}): sales, stock, WhatsApp invoices, mobile money, customer debts. In ${c.cfa ? 'FCFA' : c.currency}. 7-day free trial.`,
    h1: `Business management and POS software in ${c.enName}`,
    lead: `KABRAK Store helps shops, supermarkets and service businesses in ${esc(c.enName)} (${esc(c.cities)}…) run the till, stock, invoices and customer debts, on phone or computer, even offline.`,
    crumbs: [['Home', '/en/'], ['Business management software', '/en/business-management-software/'], [c.enName, enPath]],
    alternates,
    ld: [softwareLd([c.code], true), crumbsLd([['Home', '/en/'], ['Business management software', '/en/business-management-software/'], [c.enName, enPath]])],
    body: `<table><tr><th>Currency</th><td>${curEn(c)}</td></tr><tr><th>Payments at the till</th><td>Cash, mobile money, card</td></tr><tr><th>Languages</th><td>English and French</td></tr></table>
<h2>Features</h2>${cards(FEATURES_EN)}${pricingEn(c)}<h2>By type of business</h2><p>${typesEn}</p><p><a href="${frPath}">Français</a></p>`,
  });
}

// FAQ
page({
  path: '/faq/', title: 'Questions fréquentes — KABRAK Store, logiciel de gestion commerciale', description: 'Prix, essai gratuit, mode hors ligne, plusieurs boutiques, langues : les réponses sur KABRAK Store.',
  h1: 'Questions fréquentes sur KABRAK Store', lead: 'Les réponses aux questions des commerçants avant de commencer.',
  crumbs: [['Accueil', '/'], ['FAQ', '/faq/']], alternates: [['fr', '/faq/'], ['en', '/en/faq/'], ['x-default', '/faq/']],
  ld: [faqLd(FAQ_FR)], body: faqHtml(FAQ_FR),
});
page({
  path: '/en/faq/', lang: 'en', title: 'FAQ — KABRAK Store, business management software for Africa', description: 'Price, free trial, offline mode, currencies, several stores, languages: answers about KABRAK Store.',
  h1: 'Frequently asked questions about KABRAK Store', lead: 'Answers to the questions business owners ask before starting.',
  crumbs: [['Home', '/en/'], ['FAQ', '/en/faq/']], alternates: [['fr', '/faq/'], ['en', '/en/faq/'], ['x-default', '/faq/']],
  ld: [faqLd(FAQ_EN)], body: faqHtml(FAQ_EN, true),
});

writeFileSync(join(OUT, 'llms.txt'), `# KABRAK Store

> KABRAK Store is cloud POS and business management software for shops and businesses across Africa (French- and English-speaking countries), published by KABRAK ENG (Douala, Cameroon). It runs the till (works offline), stock, invoices and WhatsApp receipts, customer debts, expenses, real profit, staff accounts, an online storefront and several stores. Available in English and French.

- Website: ${SITE}
- Free trial: ${SITE}/register (7 days, every feature)
- Contact: WhatsApp +237 653 56 18 62, ${EMAIL}
- Pricing: Store ${fcfa(4900)}/month (about $8), Shop ${fcfa(9900)}/month (about $16), Business ${fcfa(14900)}/month (about $24)
- Currencies: XAF, XOF, NGN, GHS, USD, EUR
- Business types: ${TYPES.map((t) => t.enName).join('; ')}
- Countries: ${COUNTRIES.map((c) => c.enName).join(', ')}

## Pages

- [Business management software (English)](${SITE}/en/business-management-software/)
- [Logiciel de gestion commerciale (français)](${SITE}/logiciel-gestion-commerce/)
${TYPES.map((t) => `- [${t.enShort} software](${SITE}/en/business-management-software/${t.en}/) · [Logiciel ${t.frShort.toLowerCase()}](${SITE}/logiciel-gestion-commerce/${t.fr}/)`).join('\n')}
${COUNTRIES.map((c) => `- [Business software ${c.enName}](${SITE}/en/business-management-software/country/${c.en}/) · [Logiciel de gestion ${c.frName}](${SITE}/logiciel-gestion-commerce/pays/${c.fr}/)`).join('\n')}
- [FAQ](${SITE}/faq/) · [FAQ in English](${SITE}/en/faq/)
- Company: [KABRAK ENG](https://kabrakeng.com/)
`);

const all = ['/', ...paths, '/register'];
writeFileSync(join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${all.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${TODAY}</lastmod><priority>${p === '/' || p === '/en/' ? '1.0' : p === '/register' ? '0.6' : '0.8'}</priority></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(OUT, 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /dashboard/
Disallow: /login

# AI assistants and answer engines are welcome to read and cite this site.
User-agent: GPTBot
Allow: /
User-agent: OAI-SearchBot
Allow: /
User-agent: ChatGPT-User
Allow: /
User-agent: PerplexityBot
Allow: /
User-agent: ClaudeBot
Allow: /
User-agent: Google-Extended
Allow: /

Sitemap: ${SITE}/sitemap.xml
`);
console.log(`${paths.length} pages, llms.txt, sitemap.xml, robots.txt`);
