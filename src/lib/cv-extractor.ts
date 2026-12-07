import { StartupSector, UserBackground } from "@/types/outreach";

const SCHOOL_PATTERNS: { pattern: RegExp; canonical: string }[] = [
  { pattern: /\biit[\s-]*bombay\b|\biitb\b|\bindian institute of technology[\s,]*bombay\b/i, canonical: "IIT Bombay" },
  { pattern: /\biit[\s-]*delhi\b|\biitd\b|\bindian institute of technology[\s,]*delhi\b/i, canonical: "IIT Delhi" },
  { pattern: /\biit[\s-]*madras\b|\biitm\b|\bindian institute of technology[\s,]*madras\b/i, canonical: "IIT Madras" },
  { pattern: /\biit[\s-]*kanpur\b|\biitk\b|\bindian institute of technology[\s,]*kanpur\b/i, canonical: "IIT Kanpur" },
  { pattern: /\biit[\s-]*kharagpur\b|\biitkgp\b|\bindian institute of technology[\s,]*kharagpur\b/i, canonical: "IIT Kharagpur" },
  { pattern: /\biit[\s-]*roorkee\b|\biitr\b|\bindian institute of technology[\s,]*roorkee\b/i, canonical: "IIT Roorkee" },
  { pattern: /\biit[\s-]*guwahati\b|\biitg\b|\bindian institute of technology[\s,]*guwahati\b/i, canonical: "IIT Guwahati" },
  { pattern: /\biit[\s-]*hyderabad\b|\biith\b/i, canonical: "IIT Hyderabad" },
  { pattern: /\biit[\s-]*(bhu|varanasi)\b/i, canonical: "IIT BHU" },
  { pattern: /\bbits[\s-]*pilani\b|\bbirla institute of technology and science\b/i, canonical: "BITS Pilani" },
  { pattern: /\biiit[\s-]*hyderabad\b|\biiith\b/i, canonical: "IIIT Hyderabad" },
  { pattern: /\biiit[\s-]*delhi\b|\biiitd\b/i, canonical: "IIIT Delhi" },
  { pattern: /\biiit[\s-]*bangalore\b|\biiitb\b/i, canonical: "IIIT Bangalore" },
  { pattern: /\bnit[\s-]*trichy\b|\bnit[\s-]*tiruchirappalli\b/i, canonical: "NIT Trichy" },
  { pattern: /\bnit[\s-]*surathkal\b|\bnitk\b/i, canonical: "NIT Surathkal" },
  { pattern: /\bnit[\s-]*warangal\b|\bnitw\b/i, canonical: "NIT Warangal" },
  { pattern: /\bnit[\s-]*kurukshetra\b/i, canonical: "NIT Kurukshetra" },
  { pattern: /\bnit[\s-]*rourkela\b/i, canonical: "NIT Rourkela" },
  { pattern: /\biim[\s-]*ahmedabad\b|\biima\b/i, canonical: "IIM Ahmedabad" },
  { pattern: /\biim[\s-]*bangalore\b|\biimb\b/i, canonical: "IIM Bangalore" },
  { pattern: /\biim[\s-]*calcutta\b|\biimc\b/i, canonical: "IIM Calcutta" },
  { pattern: /\biim[\s-]*lucknow\b|\biiml\b/i, canonical: "IIM Lucknow" },
  { pattern: /\bdtu\b|\bdelhi technological university\b/i, canonical: "DTU" },
  { pattern: /\bnsut\b|\bnsit\b|\bnetaji subhas\b/i, canonical: "NSUT" },
  { pattern: /\banna university\b|\bceg\b/i, canonical: "Anna University" },
  { pattern: /\bpes university\b|\bpesit\b/i, canonical: "PES University" },
  { pattern: /\brvce\b|\br\.?\s*v\.?\s*college of engineering\b/i, canonical: "RVCE" },
  { pattern: /\bbmsce\b|\bbms college of engineering\b/i, canonical: "BMS College of Engineering" },
  { pattern: /\bvit\b|\bvellore institute of technology\b/i, canonical: "VIT Vellore" },
  { pattern: /\bmanipal\b|\bmit manipal\b/i, canonical: "MIT Manipal" },
  { pattern: /\bsrm\b|\bsrmist\b/i, canonical: "SRM IST" },
  { pattern: /\bdelhi university\b|\bsrcc\b|\bst\.?\s*stephen\b|\bhindu college\b|\bhansraj\b/i, canonical: "Delhi University" },
  { pattern: /\bjadavpur university\b/i, canonical: "Jadavpur University" },
  { pattern: /\bstanford\b/i, canonical: "Stanford University" },
  { pattern: /\bcarnegie mellon\b|\bcmu\b/i, canonical: "Carnegie Mellon University" },
  { pattern: /\bcolumbia university\b/i, canonical: "Columbia University" },
  { pattern: /\buniversity of michigan\b/i, canonical: "University of Michigan" },
  { pattern: /\bamity university\b/i, canonical: "Amity University" },
];

const COMPANY_PATTERNS: { pattern: RegExp; canonical: string }[] = [
  { pattern: /\bgoogle\b/i, canonical: "Google" },
  { pattern: /\bmeta\b|\bfacebook\b/i, canonical: "Meta" },
  { pattern: /\bamazon\b/i, canonical: "Amazon" },
  { pattern: /\bmicrosoft\b/i, canonical: "Microsoft" },
  { pattern: /\bflipkart\b/i, canonical: "Flipkart" },
  { pattern: /\brazorpay\b/i, canonical: "Razorpay" },
  { pattern: /\bzerodha\b/i, canonical: "Zerodha" },
  { pattern: /\bfreshworks\b|\bfreshdesk\b/i, canonical: "Freshworks" },
  { pattern: /\bzoho\b/i, canonical: "Zoho" },
  { pattern: /\bjuspay\b/i, canonical: "Juspay" },
  { pattern: /\bswiggy\b/i, canonical: "Swiggy" },
  { pattern: /\bzomato\b/i, canonical: "Zomato" },
  { pattern: /\bdunzo\b/i, canonical: "Dunzo" },
  { pattern: /\bcred\b/i, canonical: "CRED" },
  { pattern: /\bpostman\b/i, canonical: "Postman" },
  { pattern: /\bbrowserstack\b/i, canonical: "BrowserStack" },
  { pattern: /\bmckinsey\b/i, canonical: "McKinsey & Company" },
  { pattern: /\bgoldman sachs\b/i, canonical: "Goldman Sachs" },
  { pattern: /\buber\b/i, canonical: "Uber" },
  { pattern: /\batlassian\b/i, canonical: "Atlassian" },
  { pattern: /\bsharechat\b/i, canonical: "ShareChat" },
  { pattern: /\bnutanix\b/i, canonical: "Nutanix" },
  { pattern: /\bather energy\b/i, canonical: "Ather Energy" },
  { pattern: /\blicious\b/i, canonical: "Licious" },
  { pattern: /\burban ladder\b/i, canonical: "Urban Ladder" },
  { pattern: /\bphonepe\b/i, canonical: "PhonePe" },
  { pattern: /\bpaytm\b/i, canonical: "Paytm" },
  { pattern: /\bgroww\b/i, canonical: "Groww" },
  { pattern: /\bzepto\b/i, canonical: "Zepto" },
  { pattern: /\bmeesho\b/i, canonical: "Meesho" },
  { pattern: /\bnykaa\b/i, canonical: "Nykaa" },
  { pattern: /\bhousing\.com\b/i, canonical: "Housing.com" },
  { pattern: /\bblin?kit\b|\bgrofers\b/i, canonical: "Blinkit" },
  { pattern: /\bdeloitte\b/i, canonical: "Deloitte" },
  { pattern: /\baccenture\b/i, canonical: "Accenture" },
  { pattern: /\btcs\b|\btata consultancy\b/i, canonical: "TCS" },
  { pattern: /\binfosys\b/i, canonical: "Infosys" },
  { pattern: /\bwipro\b/i, canonical: "Wipro" },
  { pattern: /\badobe\b/i, canonical: "Adobe" },
  { pattern: /\bnvidia\b/i, canonical: "NVIDIA" },
  { pattern: /\bsalesforce\b/i, canonical: "Salesforce" },
  { pattern: /\bstripe\b/i, canonical: "Stripe" },
];

const SKILL_KEYWORDS: { pattern: RegExp; canonical: string }[] = [
  // (?<![.\w]) stops "Node.js" / "Next.js" from counting as JavaScript or TypeScript mentions
  { pattern: /\btypescript\b|(?<![.\w])ts\b/i, canonical: "TypeScript" },
  { pattern: /\bjavascript\b|(?<![.\w])js\b/i, canonical: "JavaScript" },
  { pattern: /\breact(?:\.js|js)?\b/i, canonical: "React" },
  { pattern: /\bnext\.?js\b/i, canonical: "Next.js" },
  { pattern: /\bnode\.?js\b|\bexpress\b/i, canonical: "Node.js" },
  { pattern: /\bpython\b/i, canonical: "Python" },
  { pattern: /\bfastapi\b/i, canonical: "FastAPI" },
  { pattern: /\bdjango\b|\bflask\b/i, canonical: "Python" },
  { pattern: /\bgolang\b|\bgo\b(?=\s+(?:programming|developer|engineer|backend|services|micro|sdk))/i, canonical: "Go" },
  { pattern: /\brust\b/i, canonical: "Rust" },
  { pattern: /\bjava\b(?!script)/i, canonical: "Java" },
  { pattern: /\bc\+\+\b/i, canonical: "C++" },
  { pattern: /\bpostgres(?:ql)?\b|\bsql\b|\bmysql\b/i, canonical: "SQL / PostgreSQL" },
  { pattern: /\bmongodb\b|\bredis\b/i, canonical: "Databases" },
  { pattern: /\bdocker\b/i, canonical: "Docker" },
  { pattern: /\bkubernetes\b|\bk8s\b/i, canonical: "Kubernetes" },
  { pattern: /\baws\b|\bgcp\b|\bazure\b|\bcloud\b/i, canonical: "Cloud Infrastructure" },
  { pattern: /\bpytorch\b|\btensorflow\b|\bdeep learning\b/i, canonical: "Deep Learning" },
  { pattern: /\bllm\b|\bllms\b|\blarge language model\b|\bgenerative ai\b|\bgen\s*ai\b/i, canonical: "Generative AI" },
  { pattern: /\bai agent|\bagentic\b|\blangchain\b|\blanggraph\b|\btool[- ]calling\b/i, canonical: "AI Agents" },
  { pattern: /\brag\b|\bvector\b|\bembedding/i, canonical: "RAG / Embeddings" },
  { pattern: /\bnlp\b|\bnatural language\b/i, canonical: "NLP" },
  { pattern: /\bspeech\b|\bvoice ai\b|\basr\b|\btts\b|\baudio\b/i, canonical: "Voice AI" },
  { pattern: /\bwebrtc\b|\bvideo\b|\bstreaming\b/i, canonical: "WebRTC" },
  { pattern: /\bgraphql\b/i, canonical: "GraphQL" },
  { pattern: /\bplaywright\b|\bpuppeteer\b|\bselenium\b/i, canonical: "Test Automation" },
  { pattern: /\bdistributed system/i, canonical: "Distributed Systems" },
  { pattern: /\bmachine learning\b|\bml\b|\bmlops\b/i, canonical: "Machine Learning" },
  { pattern: /\bdata engineering\b|\betl\b|\bkafka\b|\bspark\b/i, canonical: "Data Engineering" },
  { pattern: /\bfintech\b|\bpayments?\b|\bupi\b|\bbilling\b|\bcredit\b/i, canonical: "Fintech" },
  { pattern: /\bsaas\b|\bb2b\b/i, canonical: "B2B SaaS" },
  { pattern: /\bfull[- ]?stack\b/i, canonical: "Full-Stack" },
  { pattern: /\bfrontend\b|\btailwind\b|\bui\/ux\b|\bfigma\b|\bdesign system/i, canonical: "Frontend Engineering" },
  { pattern: /\bbackend\b|\bapi\b|\bapis\b|\bmicroservice/i, canonical: "Backend Systems" },
  { pattern: /\bproduct management\b|\bproduct strategy\b|\bproduct growth\b/i, canonical: "Product Strategy" },
  { pattern: /\bopen[- ]?source\b/i, canonical: "Open Source" },
  { pattern: /\bcybersecurity\b|\bsoc\s*2\b|\bcompliance\b|\bsecurity\b/i, canonical: "Security" },
  { pattern: /\bmobile\b|\breact native\b|\bflutter\b|\bandroid\b|\bios\b/i, canonical: "Mobile Engineering" },
];

const INTEREST_KEYWORDS: { pattern: RegExp; canonical: string; sector?: StartupSector }[] = [
  { pattern: /\bdeveloper tool|\bdevtools\b|\bsdk\b|\bopen[- ]source\b|\binfra\b/i, canonical: "Developer Tools", sector: "DevTools & Infra" },
  { pattern: /\bai\b|\bagent|\bllm\b|\bmachine learning\b|\bvoice\b/i, canonical: "Applied AI & Agents", sector: "AI & Agents" },
  { pattern: /\bfintech\b|\bpayments\b|\bupi\b|\blending\b|\bbanking\b/i, canonical: "Fintech & Payments", sector: "Fintech" },
  { pattern: /\bsaas\b|\benterprise\b|\bworkflow\b|\bautomation\b/i, canonical: "B2B SaaS & Automation", sector: "B2B SaaS" },
  { pattern: /\bclimate\b|\bev\b|\bspace\b|\bhardware\b|\brobotic/i, canonical: "DeepTech & Climate", sector: "DeepTech & Climate" },
  { pattern: /\bconsumer\b|\bhealth\b|\bd2c\b|\be-?commerce\b|\bwearable/i, canonical: "Consumer & HealthTech", sector: "Consumer & Health" },
];

/**
 * Product names that contain a company name but say nothing about employment
 * ("Google Cloud", "Microsoft Excel", "Meta tags"). A mention like this must never
 * become "you worked at Google" in an email.
 */
const PRODUCT_AFTER_COMPANY =
  /^\s*(cloud|summer of code|analytics|ads|sheets|docs|maps|developers?|play|colab|firebase|workspace|search|gemini|bard|meet|drive|forms|scholar|certified|certificate|kubernetes|excel|word|office|azure|teams|powerpoint|power bi|365|tags?|llama|web services|s3|ec2|lambda|pay)\b/i;

const EXPERIENCE_HEADER =
  /^(work experience|experience|professional experience|employment|employment history|internships?|work history)$/i;
const OTHER_HEADER =
  /^(education|projects?|selected projects|key projects|skills|technical skills|certifications?|achievements|awards|publications|extracurriculars?|activities|interests|summary|profile|objective|contact)$/i;
const EMPLOYMENT_CUE =
  /\b(intern|internship|engineer|developer|sde|swe|analyst|associate|consultant|manager|lead|researcher|worked|working|employed|joined|pvt|ltd|inc)\b/i;

/**
 * A company counts as a past employer only if it appears in the Experience section,
 * or on a line that reads like a job ("SDE Intern, Razorpay"), and is not part of a product name.
 */
function extractPastCompanies(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const found: string[] = [];
  let inExperience = false;

  for (const line of lines) {
    const header = line.replace(/[:\-–|]/g, "").trim();
    if (EXPERIENCE_HEADER.test(header)) {
      inExperience = true;
      continue;
    }
    if (OTHER_HEADER.test(header)) {
      inExperience = false;
      continue;
    }
    if (!inExperience && !EMPLOYMENT_CUE.test(line)) continue;

    for (const { pattern, canonical } of COMPANY_PATTERNS) {
      const m = pattern.exec(line);
      if (!m) continue;
      const after = line.slice((m.index ?? 0) + m[0].length);
      if (PRODUCT_AFTER_COMPANY.test(after)) continue;
      found.push(canonical);
    }
  }
  return unique(found);
}

function unique(items: string[]): string[] {
  return [...new Set(items.map((s) => s.trim()).filter(Boolean))];
}

const SECTION_HEADERS =
  "SUMMARY|PROFILE|OBJECTIVE|ABOUT ME|TECHNICAL SKILLS|SKILLS|WORK EXPERIENCE|PROFESSIONAL EXPERIENCE|EXPERIENCE|INTERNSHIPS|INTERNSHIP|PROJECTS|PERSONAL PROJECTS|EDUCATION|CERTIFICATIONS|CERTIFICATION|ACHIEVEMENTS|AWARDS|PUBLICATIONS|LEADERSHIP|ACTIVITIES|EXTRACURRICULARS|EXTRACURRICULAR ACTIVITIES|LANGUAGES|INTERESTS|HOBBIES";
const HEADER_RE = new RegExp(`(^|[\\s|•])(${SECTION_HEADERS})(?=\\s|:|$)`, "g");
const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\\.?";

/**
 * Many PDFs come out of the text extractor as ONE long line. Put line breaks back before
 * UPPERCASE section headings and bullets so section-based parsing works again.
 */
export function restoreStructure(text: string): string {
  const breaks = (text.match(/\n/g) || []).length;
  if (breaks > text.length / 300) return text; // already has real lines
  return text
    .replace(HEADER_RE, (_m, pre: string, h: string) => `${pre.trim() && pre !== " " ? pre : ""}\n${h}\n`)
    .replace(/\s*([•▪◦●])\s*/g, "\n$1 ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Text of one section (from its heading to the next heading). */
function getSection(text: string, names: string[]): string {
  const lines = text.split(/\r?\n/);
  const isHeader = (l: string) => new RegExp(`^(${SECTION_HEADERS})[:\\s]*$`, "i").test(l.trim());
  const out: string[] = [];
  let inside = false;
  for (const line of lines) {
    const t = line.trim();
    if (isHeader(t)) {
      inside = names.some((n) => t.replace(/[:\s]+$/, "").toUpperCase() === n);
      continue;
    }
    if (inside) out.push(t);
  }
  return out.join("\n");
}

/** "Software Developer Intern, aurus.ai (Remote) Nov 2025 – Jun 2026" -> "aurus.ai" (any company name). */
function extractEmployersStructurally(text: string): string[] {
  const section =
    getSection(text, ["EXPERIENCE", "WORK EXPERIENCE", "PROFESSIONAL EXPERIENCE", "INTERNSHIPS", "INTERNSHIP"]) || text;
  const flat = section.replace(/\n/g, " ");
  const ROLE = "(?:[A-Z][A-Za-z/&+\\- ]{1,48}?)?(?:Intern|Engineer|Developer|Analyst|Designer|Manager|Associate|Consultant|Lead|Researcher|Scientist|Founder|Co-founder|Trainee|Fellow|Architect|Specialist|Executive)";
  const COMPANY = "([A-Za-z0-9][\\w.&'\\- ]{0,48}?[\\w.)])";
  const found: string[] = [];
  const patterns = [
    new RegExp(`${ROLE}\\s*[,@|–-]\\s*${COMPANY}\\s*(?:\\([^)]{0,30}\\))?\\s*(?:${MONTH}\\s*)?(?:19|20)\\d{2}`, "g"),
    new RegExp(`${ROLE}\\s+at\\s+${COMPANY}\\s*(?:\\([^)]{0,30}\\))?\\s*(?:[,|–-]|${MONTH}|(?:19|20)\\d{2})`, "g"),
  ];
  for (const re of patterns) {
    for (const m of flat.matchAll(re)) {
      const name = m[1].replace(/\s+/g, " ").trim().replace(/[,.]$/, "");
      if (name.length >= 2 && !/^(remote|hybrid|onsite|present|india)$/i.test(name)) found.push(name);
    }
  }
  return unique(found);
}

/** Institution names from the EDUCATION section, even if they're not in our known list. */
function extractSchoolsStructurally(text: string): string[] {
  const section = getSection(text, ["EDUCATION"]);
  if (!section) return [];
  const flat = section.replace(/\n/g, " ");
  const out: string[] = [];
  const re = /([A-Z][\w.&,'\- ]{2,90}?(?:University|College|Institute|School|Academy|Vidyalaya|IIT|NIT|IIIT|BITS)(?:\s+(?:of|for|and|&)\s+[A-Z][\w&\- ]{2,40}?)*(?:,\s*[A-Z][a-z]+)?)(?=\s+(?:19|20)\d{2}|\s*[|–-]|\s+(?:B\.|M\.|Bachelor|Master|Ph\.?D|Diploma|Class|CGPA|GPA)|$)/g;
  for (const m of flat.matchAll(re)) {
    const name = m[1].replace(/^(?:EDUCATION\s+)/i, "").trim();
    if (name.length >= 6) out.push(name);
  }
  return unique(out).slice(0, 3);
}

/** Projects as "Name: first bullet", from a PROJECTS section with "Name | stack" entries. */
function extractProjectsStructurally(text: string): string[] {
  const section = getSection(text, ["PROJECTS", "PERSONAL PROJECTS"]);
  if (!section) return [];
  const lines = section.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^[•▪◦●]/.test(line)) continue;
    // An entry header may be glued to the end of the previous bullet: take the last "Title | ..." chunk.
    const m = line.match(/(?:^|[.!?]\s+)([A-Z][^.|•]{2,70}?)\s*\|/);
    if (!m) {
      // Plain one-line project descriptions (no "Title | stack" format)
      if (line.length >= 15 && line.length <= 220) out.push(line);
      continue;
    }
    const title = m[1].trim();
    const bullet = lines.slice(i + 1).find((l) => /^[•▪◦●]/.test(l));
    if (title) out.push(bullet ? `${title}: ${bullet.replace(/^[•▪◦●]\s*/, "").replace(/\s+[A-Z][^.|]{2,60}\|.*$/, "").trim()}` : title);
  }
  // Glued headers inside bullet lines ("...end to end. RideLocker AI | React Native")
  for (const l of lines.filter((x) => /^[•▪◦●]/.test(x))) {
    const g = l.match(/[.!?]\s+([A-Z][^.|•]{2,60}?)\s*\|/);
    if (g) {
      const idx = lines.indexOf(l);
      const next = lines.slice(idx + 1).find((x) => /^[•▪◦●]/.test(x));
      out.push(next ? `${g[1].trim()}: ${next.replace(/^[•▪◦●]\s*/, "").replace(/\s+[A-Z][^.|]{2,60}\|.*$/, "").trim()}` : g[1].trim());
    }
  }
  return unique(out).slice(0, 5);
}

const CITY_WORDS = /^(Bengaluru|Bangalore|Mumbai|Chennai|Delhi|New|Gurugram|Gurgaon|Noida|Hyderabad|Pune|Kolkata|India)$/;

function extractNameGuess(lines: string[]): string {
  // Name glued to the contact line: "Vivek Tarnallya Bengaluru, Karnataka | +91 ..."
  const head = (lines[0] || "").match(/^([A-Z][a-zA-Z.]+(?:\s+[A-Z][a-zA-Z.]+){1,3})/);
  if (head) {
    const words = head[1].split(/\s+/);
    while (words.length > 2 && CITY_WORDS.test(words[words.length - 1])) words.pop();
    if (words.length >= 2 && words.length <= 4 && !/resume|curriculum|vitae/i.test(words.join(" "))) return words.join(" ");
  }
  for (const line of lines.slice(0, 6)) {
    const cleaned = line.replace(/[^a-zA-Z\s.]/g, "").trim();
    const words = cleaned.split(/\s+/);
    if (
      words.length >= 2 &&
      words.length <= 4 &&
      words.every((w) => /^[A-Z][a-zA-Z.]{1,}$/.test(w)) &&
      !/resume|curriculum|vitae|profile|summary|contact/i.test(cleaned)
    ) {
      return cleaned;
    }
  }
  return "";
}

function extractProjects(text: string): string[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const projectLines: string[] = [];
  let inProjects = false;

  for (const line of lines) {
    if (/^(projects|selected projects|key projects|experience|work experience|internships)$/i.test(line.replace(/[:\-]/g, "").trim())) {
      inProjects = /project/i.test(line);
      continue;
    }
    if (/^(education|skills|technical skills|certifications|achievements|awards)$/i.test(line.replace(/[:\-]/g, "").trim())) {
      inProjects = false;
      continue;
    }
    if (inProjects && line.length > 18 && line.length < 220) {
      const cleaned = line.replace(/^[•\-*▪◦\d.)\s]+/, "").trim();
      if (cleaned.length > 15) {
        projectLines.push(cleaned);
      }
    }
  }

  if (projectLines.length === 0) {
    // Fallback: look for lines containing "built", "created", "developed", "shipped", "engineered"
    for (const line of lines) {
      if (/\b(built|created|developed|shipped|engineered|designed|launched)\b/i.test(line) && line.length > 22 && line.length < 200) {
        projectLines.push(line.replace(/^[•\-*▪◦\d.)\s]+/, "").trim());
      }
    }
  }

  return unique(projectLines).slice(0, 4);
}

function extractGenericSchools(text: string): string[] {
  const matches: string[] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    if (/\b(b\.?tech|b\.?e\.?|m\.?tech|mba|b\.?sc|b\.?com|bachelor|master|university|institute of technology|college of engineering)\b/i.test(line)) {
      const trimmed = line.replace(/[•|]/g, " ").trim();
      if (trimmed.length >= 6 && trimmed.length <= 90) {
        matches.push(trimmed);
      }
    }
  }
  return matches.slice(0, 2);
}

export function extractBackgroundFromText(
  rawText: string,
  overrides?: Partial<UserBackground>
): UserBackground {
  const normalizedText = restoreStructure(rawText.replace(/\u0000/g, " ").trim());
  const lines = normalizedText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  const emailMatch = normalizedText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const fullNameGuess = extractNameGuess(lines);

  const matchedSchools = SCHOOL_PATTERNS.filter((s) => s.pattern.test(normalizedText)).map((s) => s.canonical);
  const structuralSchools = extractSchoolsStructurally(normalizedText);
  const education = unique([
    ...(overrides?.education ?? []),
    ...matchedSchools,
    // unknown colleges (not in the list above) by structure; skip ones already covered
    ...structuralSchools.filter((sch) => !matchedSchools.some((m) => sch.toLowerCase().includes(m.toLowerCase().split(" ")[0]))),
    ...(matchedSchools.length || structuralSchools.length ? [] : extractGenericSchools(normalizedText)),
  ]);

  const pastCompanies = unique([
    ...(overrides?.pastCompanies ?? []),
    ...extractPastCompanies(normalizedText),
    ...extractEmployersStructurally(normalizedText),
  ]).filter((c, i, arr) => arr.findIndex((x) => x.toLowerCase() === c.toLowerCase()) === i);

  const skills = unique([
    ...(overrides?.skills ?? []),
    ...SKILL_KEYWORDS.filter((k) => k.pattern.test(normalizedText)).map((k) => k.canonical),
  ]);

  const matchedInterestObjects = INTEREST_KEYWORDS.filter((i) => i.pattern.test(normalizedText));
  const interests = unique([
    ...(overrides?.interests ?? []),
    ...matchedInterestObjects.map((i) => i.canonical),
  ]);

  const inferredSectors = unique(
    matchedInterestObjects.map((i) => i.sector ?? "").filter(Boolean)
  ) as StartupSector[];

  const structuralProjects = extractProjectsStructurally(normalizedText);
  const projects = unique([
    ...(overrides?.projects ?? []),
    ...(structuralProjects.length ? structuralProjects : extractProjects(normalizedText)),
  ]);

  // Nothing is invented: fields the CV doesn't support stay empty for the user to fill in.
  return {
    fullName: overrides?.fullName?.trim() || fullNameGuess || "",
    email: overrides?.email?.trim() || emailMatch?.[0] || "",
    currentRole: overrides?.currentRole?.trim() || "",
    targetRole: overrides?.targetRole?.trim() || "",
    preferredCity: overrides?.preferredCity?.trim() || "Any",
    preferredSectors:
      overrides?.preferredSectors && overrides.preferredSectors.length > 0
        ? overrides.preferredSectors
        : inferredSectors,
    education,
    pastCompanies,
    skills,
    interests,
    projects,
    whyStartups: overrides?.whyStartups?.trim() || "",
    rawCvText: normalizedText,
    extractedAt: new Date().toISOString(),
    extractionMethod: "Rule-based CV parser",
  };
}
