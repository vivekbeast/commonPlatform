import { UserBackground } from "@/types/outreach";

export const EMPTY_USER_BACKGROUND: UserBackground = {
  fullName: "",
  email: "",
  currentRole: "",
  targetRole: "",
  preferredCity: "Any",
  preferredSectors: [],
  education: [],
  pastCompanies: [],
  skills: [],
  interests: [],
  projects: [],
  whyStartups: "",
  rawCvText: "",
};

export interface SamplePersona {
  id: string;
  label: string;
  tagline: string;
  background: UserBackground;
}

export const SAMPLE_PERSONAS: SamplePersona[] = [
  {
    id: "ai-fullstack-iitb",
    label: "AI & Full-Stack Builder (IIT Bombay)",
    tagline: "TypeScript, Python, AI Agents, ex-Flipkart Intern",
    background: {
      fullName: "Aarav Kulkarni",
      email: "aarav.test@example.com",
      currentRole: "Final-Year B.Tech CSE Student",
      targetRole: "Founding Full-Stack / AI Engineer",
      preferredCity: "Bengaluru",
      preferredSectors: ["AI & Agents", "DevTools & Infra"],
      education: ["IIT Bombay (B.Tech CSE, 2027)"],
      pastCompanies: ["Flipkart (SWE Intern)"],
      skills: ["TypeScript", "Next.js", "React", "Python", "FastAPI", "AI Agents", "Generative AI", "RAG / Embeddings"],
      interests: ["Applied AI & Agents", "Developer Tools"],
      projects: [
        "Built an open-source multi-agent PR reviewer in TypeScript + Python with deterministic tool-calling and automated test synthesis",
        "Engineered a low-latency WebRTC voice triage assistant using FastAPI and streaming speech pipelines",
      ],
      whyStartups:
        "Want to work directly with technical founders in Bengaluru on high-ownership AI developer tools and agent infrastructure.",
      rawCvText:
        "Aarav Kulkarni. IIT Bombay B.Tech Computer Science. Software Engineering Intern at Flipkart. Skills: TypeScript, React, Next.js, Python, FastAPI, AI Agents, Generative AI, RAG, WebRTC. Built an open-source multi-agent PR reviewer and real-time voice assistant.",
      extractionMethod: "Preset Demo Profile",
    },
  },
  {
    id: "fintech-systems-iitr",
    label: "Fintech & Backend Engineer (IIT Roorkee)",
    tagline: "Go, Node.js, UPI/Payments, ex-Razorpay Intern",
    background: {
      fullName: "Riya Deshmukh",
      email: "riya.test@example.com",
      currentRole: "Backend & Payments Developer",
      targetRole: "Founding Backend / Fintech Engineer",
      preferredCity: "Bengaluru",
      preferredSectors: ["Fintech", "B2B SaaS"],
      education: ["IIT Roorkee (B.Tech ECE)"],
      pastCompanies: ["Razorpay (Backend Intern)"],
      skills: ["Go", "Node.js", "TypeScript", "SQL / PostgreSQL", "Fintech", "Backend Systems", "Distributed Systems", "Cloud Infrastructure"],
      interests: ["Fintech & Payments", "B2B SaaS & Automation"],
      projects: [
        "Built an idempotent UPI webhook reconciliation ledger handling 5k simulated txns/sec in Go and PostgreSQL",
        "Created an automated GST & cross-border invoice compliance validator for SaaS founders",
      ],
      whyStartups:
        "Excited by small fintech teams shipping payments, cross-border billing, and embedded credit APIs at high reliability.",
      rawCvText:
        "Riya Deshmukh. IIT Roorkee. Backend Intern at Razorpay. Skills: Go, Node.js, TypeScript, PostgreSQL, Fintech, UPI, Payments, Distributed Systems, AWS. Built idempotent UPI webhook reconciliation ledger and cross-border SaaS invoice validator.",
      extractionMethod: "Preset Demo Profile",
    },
  },
  {
    id: "product-growth-chennai",
    label: "Product & Founding Generalist (NIT / Freshworks)",
    tagline: "React, Product Strategy, SaaS Workflows, Chennai/BLR",
    background: {
      fullName: "Karthik Subramanian",
      email: "karthik.test@example.com",
      currentRole: "Product Engineer & SaaS Generalist",
      targetRole: "Founder's Office / Product Engineer",
      preferredCity: "Chennai",
      preferredSectors: ["B2B SaaS", "Consumer & Health"],
      education: ["NIT Trichy (B.Tech)"],
      pastCompanies: ["Freshworks (Product Engineering Intern)"],
      skills: ["React", "TypeScript", "B2B SaaS", "Product Strategy", "Frontend Engineering", "Full-Stack", "AI Agents"],
      interests: ["B2B SaaS & Automation", "Consumer & HealthTech"],
      projects: [
        "Shipped a self-serve B2B customer onboarding checklist & workflow builder reducing setup time by 40% during Freshworks internship",
        "Built a Chrome extension + Next.js tracker for Indian startup founder outreach and follow-up cadence",
      ],
      whyStartups:
        "Love bridging customer discovery, sharp frontend UX, and rapid full-stack shipping alongside repeat SaaS founders.",
      rawCvText:
        "Karthik Subramanian. NIT Trichy. Product Engineering Intern at Freshworks. Skills: React, TypeScript, Next.js, B2B SaaS, Product Strategy, Frontend Engineering, Full-Stack. Built B2B customer onboarding workflow tool and outreach tracker.",
      extractionMethod: "Preset Demo Profile",
    },
  },
];
