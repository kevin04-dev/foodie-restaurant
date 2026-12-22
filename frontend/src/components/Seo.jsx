import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { usePublicStore } from "../services/store";

const DEFAULT_TITLE = "Foodie Pro – Premium Food Delivery";
const DEFAULT_DESC =
  "Foodie Pro – premium restaurant online ordering. Burgers, pizza, biriyani and more delivered hot.";

const ROUTE_META = {
  "/": {
    title: "Foodie Pro – Premium Food Delivery in Nairobi",
    desc: "Order burgers, pizza, biryani, Kenyan favourites and more. Fresh food delivered hot — pay with M-Pesa or Cash on Delivery.",
  },
  "/menu": {
    title: "Menu – Foodie Pro",
    desc: "Browse our full menu: burgers, pizza, Kenyan traditional foods, seafood, desserts, drinks and more.",
  },
  "/offers": {
    title: "Offers & Promotions – Foodie Pro",
    desc: "Live coupons and discounted dishes from Foodie Pro.",
  },
  "/about": {
    title: "About Us – Foodie Pro",
    desc: "Learn about Foodie Pro — our story, our food and why we cook with passion.",
  },
  "/contact": {
    title: "Contact Us – Foodie Pro",
    desc: "Get in touch with Foodie Pro for orders, support and location details.",
  },
  "/reviews": {
    title: "Customer Reviews – Foodie Pro",
    desc: "Read verified reviews from Foodie Pro customers.",
  },
  "/faq": { title: "FAQ – Foodie Pro", desc: "Answers to common questions about ordering and delivery." },
  "/track": { title: "Track Order – Foodie Pro", desc: "Track your Foodie Pro order in real time." },
  "/terms": { title: "Terms & Conditions – Foodie Pro", desc: "Foodie Pro terms and conditions." },
  "/privacy": { title: "Privacy Policy – Foodie Pro", desc: "How Foodie Pro handles your data." },
};

function setMeta(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", value);
}

function setCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/**
 * Central SEO hook: per-route title / description / Open Graph tags, a canonical
 * URL, and Restaurant JSON-LD built from the live tenant record. Mounted once in
 * StoreLayout so every storefront route stays consistent.
 */
export function Seo() {
  const { pathname } = useLocation();
  const { restaurant } = usePublicStore();

  useEffect(() => {
    const meta = ROUTE_META[pathname] || { title: DEFAULT_TITLE, desc: DEFAULT_DESC };
    const brand = restaurant?.name || "Foodie Pro";
    const title = pathname === "/" ? meta.title : meta.title.replace("Foodie Pro", brand);
    document.title = title;
    setMeta("name", "description", meta.desc);
    setMeta("property", "og:title", title);
    setMeta("property", "og:description", meta.desc);
    setMeta("property", "og:type", "website");
    setMeta("property", "og:site_name", brand);
    setMeta("name", "twitter:card", "summary_large_image");
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", meta.desc);
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    setCanonical(`${origin}${pathname}`);

    // Structured data for the restaurant (rich results / search engines).
    const ld = {
      "@context": "https://schema.org",
      "@type": "Restaurant",
      name: brand,
      description: restaurant?.description || DEFAULT_DESC,
      servesCuisine: "Restaurant",
      priceRange: "$$",
      currenciesAccepted: restaurant?.currency || "KES",
      paymentAccepted: "M-Pesa, Cash on Delivery",
      ...(restaurant?.phone ? { telephone: restaurant.phone } : {}),
      ...(restaurant?.email ? { email: restaurant.email } : {}),
      ...(restaurant?.address
        ? { address: { "@type": "PostalAddress", streetAddress: restaurant.address } }
        : {}),
      ...(origin ? { url: origin } : {}),
    };
    let script = document.getElementById("fp-jsonld");
    if (!script) {
      script = document.createElement("script");
      script.id = "fp-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(ld);
  }, [pathname, restaurant]);

  return null;
}

export default Seo;
