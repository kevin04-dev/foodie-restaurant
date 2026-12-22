import {
  Home,
  Info,
  BookOpen,
  Phone,
  UtensilsCrossed,
  Coffee,
  Sun,
  Moon,
  Pizza,
  Beef,
  Sandwich,
  CupSoda,
  IceCreamCone,
  BadgePercent,
  Sparkles,
  Gift,
  Layers,
  Timer,
  CalendarRange,
  Target,
  ShieldCheck,
  Leaf,
  Users,
  Store,
  MessageCircle,
  MapPin,
  Headphones,
  HelpCircle,
  Star,
  Award,
} from "lucide-react";

/**
 * Single source of truth for the storefront navigation.
 * Every `to` below resolves to a real route in App.jsx — no dead links.
 */
export const NAV_MENUS = [
  {
    label: "Home",
    to: "/",
    activeOn: ["/"],
    groups: [
      {
        items: [
          {
            label: "Home",
            to: "/",
            icon: Home,
            match: "exact",
            description: "Featured dishes & favourites",
          },
          {
            label: "About Us",
            to: "/about",
            icon: Info,
            description: "Who we are and what we serve",
          },
          {
            label: "Our Story",
            to: "/about#story",
            icon: BookOpen,
            match: "exact",
            description: "How Foodie Pro began",
          },
          {
            label: "Contact Us",
            to: "/contact",
            icon: Phone,
            description: "Talk to our team",
          },
        ],
      },
    ],
  },
  {
    label: "Menu",
    to: "/menu",
    activeOn: ["/menu"],
    groups: [
      {
        title: "Browse",
        items: [
          {
            label: "All Menu Items",
            to: "/menu",
            icon: UtensilsCrossed,
            match: "exact",
            description: "Every dish on offer",
          },
        ],
      },
      {
        title: "By time of day",
        items: [
          {
            label: "Breakfast",
            to: "/menu?meal=breakfast",
            icon: Coffee,
            match: "exact",
          },
          { label: "Lunch", to: "/menu?meal=lunch", icon: Sun, match: "exact" },
          {
            label: "Dinner",
            to: "/menu?meal=dinner",
            icon: Moon,
            match: "exact",
          },
        ],
      },
      {
        title: "Food categories",
        items: [
          {
            label: "Pizza",
            to: "/menu?category=Pizza",
            icon: Pizza,
            match: "exact",
          },
          {
            label: "Burgers",
            to: "/menu?category=Burgers",
            icon: Beef,
            match: "exact",
          },
          {
            label: "Fast Food",
            to: "/menu?category=Fast%20Food",
            icon: Sandwich,
            match: "exact",
          },
          {
            label: "Drinks",
            to: "/menu?category=Drinks",
            icon: CupSoda,
            match: "exact",
          },
          {
            label: "Desserts",
            to: "/menu?category=Desserts",
            icon: IceCreamCone,
            match: "exact",
          },
        ],
      },
      {
        items: [
          {
            label: "Special Offers",
            to: "/menu?discounted=true",
            icon: BadgePercent,
            match: "exact",
            description: "Dishes with a live discount",
            badge: "Deals",
          },
        ],
      },
    ],
  },
  {
    label: "Offers",
    to: "/offers",
    activeOn: ["/offers"],
    accent: true,
    groups: [
      {
        title: "Promotions",
        items: [
          {
            label: "All Offers",
            to: "/offers",
            icon: Sparkles,
            match: "exact",
            description: "Every active promotion",
          },
          {
            label: "Today's Special",
            to: "/offers?filter=percentage",
            icon: Gift,
            match: "exact",
          },
          {
            label: "Discount Deals",
            to: "/offers?filter=fixed",
            icon: BadgePercent,
            match: "exact",
          },
          {
            label: "Buy One Get One",
            to: "/offers#bundles",
            icon: Layers,
            description: "Bundle deals on the menu",
          },
        ],
      },
      {
        title: "More savings",
        items: [
          {
            label: "Combo Meals",
            to: "/offers?filter=combo",
            icon: UtensilsCrossed,
            match: "exact",
          },
          {
            label: "Limited-Time Offers",
            to: "/offers?filter=limited",
            icon: Timer,
            match: "exact",
          },
          {
            label: "Seasonal Promotions",
            to: "/offers?filter=seasonal",
            icon: CalendarRange,
            match: "exact",
          },
        ],
      },
    ],
  },
  {
    label: "About",
    to: "/about",
    activeOn: ["/about"],
    groups: [
      {
        items: [
          {
            label: "About Foodie Pro",
            to: "/about",
            icon: Store,
            match: "exact",
          },
          {
            label: "Our Story",
            to: "/about#story",
            icon: BookOpen,
            match: "exact",
          },
          {
            label: "Our Mission",
            to: "/about#mission",
            icon: Target,
            match: "exact",
          },
        ],
      },
      {
        title: "What sets us apart",
        items: [
          {
            label: "Why Choose Us",
            to: "/about#why",
            icon: ShieldCheck,
            match: "exact",
          },
          {
            label: "Our Food Quality",
            to: "/about#quality",
            icon: Leaf,
            match: "exact",
          },
          { label: "Our Team", to: "/about#team", icon: Users, match: "exact" },
        ],
      },
    ],
  },
  {
    label: "Rewards",
    to: "/account/loyalty",
    activeOn: ["/account/loyalty"],
    accent: true,
    groups: [
      {
        items: [
          {
            label: "My Loyalty & Rewards",
            to: "/account/loyalty",
            icon: Award,
            match: "exact",
            description: "Points, tier and rewards",
          },
          {
            label: "Redeem Points",
            to: "/account/loyalty#rewards",
            icon: Gift,
            description: "Turn points into rewards",
          },
        ],
      },
    ],
  },
  {
    label: "Contact",
    to: "/contact",
    activeOn: ["/contact", "/faq"],
    groups: [
      {
        items: [
          {
            label: "Contact Us",
            to: "/contact",
            icon: MessageCircle,
            match: "exact",
          },
          { label: "Get in Touch", to: "/contact#form", icon: Phone },
          {
            label: "Location & Directions",
            to: "/contact#location",
            icon: MapPin,
          },
        ],
      },
      {
        title: "Support",
        items: [
          {
            label: "Customer Support",
            to: "/contact#support",
            icon: Headphones,
          },
          { label: "Frequently Asked Questions", to: "/faq", icon: HelpCircle },
          {
            label: "Feedback & Reviews",
            to: "/reviews",
            icon: Star,
            description: "What our customers say",
          },
        ],
      },
    ],
  },
];

export function isNavActive(item, pathname) {
  return (item.activeOn || []).includes(pathname);
}
