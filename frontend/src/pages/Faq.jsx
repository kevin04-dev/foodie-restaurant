import { useState } from "react";
import { Link } from "react-router-dom";
import { HelpCircle, ChevronDown, MessageCircle } from "lucide-react";

// Answers describe how this application actually behaves (payments, delivery,
// cancellation) — no invented policy or contact details.
const FAQS = [
  {
    q: "How do I place an order?",
    a: "Browse the menu, add dishes to your cart, then go to checkout. You need to be signed in to complete an order.",
  },
  {
    q: "Which payment methods do you accept?",
    a: "M-Pesa and Cash on Delivery. An order is only marked paid after payment is confirmed — sending an M-Pesa request alone does not mark it paid.",
  },
  {
    q: "How is the delivery fee calculated?",
    a: "The delivery fee comes from your selected delivery zone, or the restaurant's default fee when no zone is chosen. It is shown at checkout before you confirm.",
  },
  {
    q: "Can I cancel an order?",
    a: "Yes — while it is still PENDING or CONFIRMED. Once preparation has started, cancellation is no longer available. Paid cancellations are recorded as refunds.",
  },
  {
    q: "How do I track my order?",
    a: "Open My Orders from your account menu and select the order. You will see live status updates from kitchen to delivery.",
  },
  {
    q: "How do I use a coupon code?",
    a: "Apply the code in your cart before checkout. Each coupon has a minimum order value, shown under Offers.",
  },
  {
    q: "Can I review a dish?",
    a: "Yes, after you have received it. Reviews are open only to customers with a delivered order containing that product.",
  },
];

export default function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <div className="container-x max-w-3xl py-10">
      <div className="text-center">
        <span className="badge bg-brand-500/15 text-brand-300">
          <HelpCircle size={12} /> Support
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
          Frequently Asked Questions
        </h1>
        <p className="mt-1 text-neutral-500">
          Clear answers about ordering, payment and delivery.
        </p>
      </div>

      <div className="mt-8 space-y-3">
        {FAQS.map((f, i) => {
          const isOpen = open === i;
          return (
            <div key={f.q} className="card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpen(isOpen ? -1 : i)}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
              >
                <span className="font-medium text-neutral-100">{f.q}</span>
                <ChevronDown
                  size={18}
                  className={`shrink-0 text-brand-400 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                />
              </button>
              <div
                className={`grid transition-all duration-300 ease-out ${
                  isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <p className="px-5 pb-4 text-sm text-neutral-400">{f.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-10 card p-6 text-center">
        <h2 className="font-display text-lg font-semibold">Still need help?</h2>
        <p className="mt-1 text-sm text-neutral-400">
          Send us a message and our support team will follow up.
        </p>
        <Link to="/contact#form" className="btn-primary mt-4 inline-flex">
          <MessageCircle size={15} /> Contact support
        </Link>
      </div>
    </div>
  );
}
