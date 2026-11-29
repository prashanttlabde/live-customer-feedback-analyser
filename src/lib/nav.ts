export type NavItem = {
  href: string;
  label: string;
  title: string;
  badge?: string;
};

export const WORKSPACE_NAV: readonly NavItem[] = [
  { href: "/overview", label: "Overview", title: "Overview" },
  { href: "/insights", label: "Insights", title: "Insights" },
  { href: "/opportunities", label: "Opportunities", title: "Opportunities" },
  { href: "/answers", label: "Answers", title: "Answers to Q1-Q8", badge: "8" },
  {
    href: "/bias-and-limits",
    label: "Bias and limits",
    title: "Bias and limits",
  },
  { href: "/journey", label: "Journey", title: "Journey" },
  { href: "/evidence", label: "Evidence", title: "Evidence" },
  { href: "/data", label: "Data", title: "Data explorer" },
  { href: "/downloads", label: "Download data", title: "Download data" },
  { href: "/checks", label: "Checks", title: "Checks" },
  { href: "/how-it-works", label: "How it works", title: "How it works" },
];

export const ADMIN_NAV: readonly NavItem[] = [
  { href: "/admin/run", label: "Run", title: "Run pipeline" },
  { href: "/admin/import", label: "Import", title: "Import and stats" },
  { href: "/admin/golden-set", label: "Golden set", title: "Golden set" },
  {
    href: "/admin/approve",
    label: "Approve and Publish",
    title: "Approve and Publish",
  },
];

export const QUESTIONS: readonly string[] = [
  "What do customers expect once a booking is complete?",
  "How do they decide that a home service is needed, and when?",
  "Who or what do they turn to when they need the same kind of service again, or a different one?",
  "How do customers describe why they did or did not book again, in their own words?",
  "What do they do outside the app: local providers, neighbours, family, WhatsApp groups?",
  "What separates customers who return from customers who do not, in their own accounts?",
  "How do these patterns differ by service category, city, household type and how the customer first found Urban Company?",
  "What unmet needs emerge consistently across conversations?",
];
