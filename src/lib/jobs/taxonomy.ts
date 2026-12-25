import type { CareerPath, EducationLevel, ExperienceEntry } from '../types';

export type SkillCategory = 'technical' | 'professional' | 'transferable' | 'license' | 'domain';

export interface SkillDef {
  name: string;
  aliases: string[];
  category: SkillCategory;
}

function s(name: string, category: SkillCategory, ...aliases: string[]): SkillDef {
  return { name, category, aliases: [name.toLowerCase(), ...aliases.map((a) => a.toLowerCase())] };
}

/**
 * Curated skill dictionary. It is intentionally transparent: matching only ever
 * uses skills that are present in the resume text or job text.
 */
export const SKILLS: SkillDef[] = [
  // Software & data
  s('JavaScript', 'technical', 'js', 'es6', 'ecmascript'),
  s('TypeScript', 'technical', 'ts'),
  s('React', 'technical', 'react.js', 'reactjs'),
  s('Next.js', 'technical', 'nextjs', 'next js'),
  s('Node.js', 'technical', 'nodejs', 'node js', 'node'),
  s('Python', 'technical'),
  s('Java', 'technical'),
  s('Go', 'technical', 'golang'),
  s('C++', 'technical', 'cpp'),
  s('C#', 'technical', 'csharp'),
  s('PHP', 'technical'),
  s('Ruby', 'technical', 'ruby on rails', 'rails'),
  s('Swift', 'technical'),
  s('Kotlin', 'technical'),
  s('SQL', 'technical', 'mysql', 't-sql', 'pl/sql'),
  s('PostgreSQL', 'technical', 'postgres'),
  s('MongoDB', 'technical', 'mongo'),
  s('Redis', 'technical'),
  s('AWS', 'technical', 'amazon web services'),
  s('Azure', 'technical', 'microsoft azure'),
  s('Google Cloud', 'technical', 'gcp', 'google cloud platform'),
  s('Docker', 'technical', 'containerization', 'containers'),
  s('Kubernetes', 'technical', 'k8s'),
  s('Terraform', 'technical', 'infrastructure as code', 'iac'),
  s('CI/CD', 'technical', 'continuous integration', 'continuous delivery', 'continuous deployment'),
  s('Git', 'technical', 'github', 'gitlab', 'version control'),
  s('Linux', 'technical', 'unix'),
  s('REST APIs', 'technical', 'rest api', 'restful api', 'restful services', 'api development'),
  s('GraphQL', 'technical'),
  s('HTML', 'technical', 'html5'),
  s('CSS', 'technical', 'css3'),
  s('Tailwind CSS', 'technical', 'tailwind'),
  s('Vue.js', 'technical', 'vue', 'vuejs'),
  s('Angular', 'technical'),
  s('Django', 'technical'),
  s('Flask', 'technical'),
  s('Spring Boot', 'technical', 'spring'),
  s('.NET', 'technical', 'dotnet', 'asp.net'),
  s('React Native', 'technical'),
  s('Flutter', 'technical'),
  s('Machine Learning', 'technical', 'ml', 'deep learning', 'artificial intelligence', 'ai models'),
  s('Data Analysis', 'technical', 'data analytics', 'analytics', 'analyze data', 'data analysis'),
  s('Data Engineering', 'technical', 'data pipelines', 'etl', 'data pipeline'),
  s('Data Visualization', 'technical', 'dashboards', 'data visualisation'),
  s('Power BI', 'technical', 'powerbi'),
  s('Tableau', 'technical'),
  s('Snowflake', 'technical'),
  s('Databricks', 'technical'),
  s('Spark', 'technical', 'apache spark'),
  s('MATLAB', 'technical'),
  s('Test Automation', 'technical', 'automated testing', 'test automation', 'selenium', 'playwright', 'cypress'),
  s('Quality Assurance', 'technical', 'qa', 'quality control', 'software testing', 'test cases'),
  s('Cybersecurity', 'technical', 'information security', 'infosec', 'security operations', 'incident response'),
  s('Network Administration', 'technical', 'networking', 'tcp/ip', 'dns', 'routers', 'switches'),
  s('IT Support', 'technical', 'help desk', 'helpdesk', 'desktop support', 'technical support', 'it technician'),
  s('Active Directory', 'technical', 'azure ad', 'entra id'),
  s('Windows Server', 'technical', 'windows administration'),
  s('System Design', 'technical', 'software architecture', 'distributed systems', 'microservices'),
  s('DevOps', 'technical', 'site reliability', 'sre', 'platform engineering'),
  s('Technical Writing', 'technical', 'documentation'),
  s('Database Administration', 'technical', 'dba', 'database management'),
  s('Mobile Development', 'technical', 'ios development', 'android development', 'mobile apps'),
  s('Game Development', 'technical', 'unity', 'unreal engine'),
  s('Embedded Systems', 'technical', 'firmware', 'microcontrollers'),

  // Business & office tools
  s('Microsoft Excel', 'technical', 'excel', 'ms excel', 'spreadsheets', 'pivot tables', 'vlookup'),
  s('Google Sheets', 'technical'),
  s('Microsoft Office', 'technical', 'ms office', 'office suite'),
  s('Microsoft Word', 'technical', 'word', 'ms word'),
  s('Microsoft PowerPoint', 'technical', 'powerpoint', 'ms powerpoint', 'slide decks'),
  s('Outlook', 'technical', 'microsoft outlook'),
  s('Salesforce', 'technical', 'salesforce crm'),
  s('HubSpot', 'technical', 'hubspot crm'),
  s('Zendesk', 'technical', 'freshdesk', 'intercom', 'help desk software'),
  s('SAP', 'technical'),
  s('NetSuite', 'technical', 'oracle netsuite'),
  s('QuickBooks', 'technical', 'quickbooks online'),
  s('Xero', 'technical'),
  s('Jira', 'technical', 'confluence', 'atlassian'),
  s('Asana', 'technical', 'trello', 'monday.com', 'clickup'),
  s('Figma', 'technical'),
  s('Adobe Photoshop', 'technical', 'photoshop'),
  s('Adobe Illustrator', 'technical', 'illustrator'),
  s('Adobe Creative Suite', 'technical', 'adobe creative cloud', 'indesign', 'premiere pro', 'after effects'),
  s('Canva', 'technical'),
  s('WordPress', 'technical'),
  s('Shopify', 'technical'),
  s('Square', 'technical', 'toast pos', 'clover'),
  s('Epic', 'technical', 'epic systems', 'epic ehr'),
  s('Cerner', 'technical', 'oracle health'),

  // Marketing, product, design
  s('SEO', 'professional', 'search engine optimization', 'search engine optimisation'),
  s('Google Analytics', 'technical', 'ga4'),
  s('Digital Marketing', 'professional', 'online marketing', 'digital campaigns'),
  s('Content Marketing', 'professional', 'content strategy', 'content creation', 'blogging'),
  s('Social Media Marketing', 'professional', 'social media', 'social media management', 'instagram', 'tiktok', 'facebook ads', 'linkedin marketing'),
  s('Email Marketing', 'professional', 'mailchimp', 'klaviyo', 'email campaigns'),
  s('Copywriting', 'professional', 'copy writer', 'writing copy'),
  s('Paid Advertising', 'professional', 'google ads', 'ppc', 'paid media', 'meta ads', 'sem'),
  s('Brand Management', 'professional', 'brand strategy', 'branding'),
  s('Product Management', 'professional', 'product owner', 'product strategy', 'roadmap', 'product roadmap'),
  s('Product Design', 'professional', 'ui design', 'ux design', 'ui/ux', 'user experience', 'user interface', 'interaction design'),
  s('UX Research', 'professional', 'user research', 'usability testing', 'customer interviews'),
  s('Agile', 'professional', 'agile methodology', 'agile methodologies'),
  s('Scrum', 'professional', 'scrum master', 'sprint planning'),
  s('Project Management', 'professional', 'project planning', 'project coordination', 'program management', 'pmp'),
  s('Stakeholder Management', 'professional', 'stakeholder communication', 'stakeholder engagement'),
  s('Business Analysis', 'professional', 'business analyst', 'requirements gathering', 'process mapping'),
  s('Process Improvement', 'professional', 'continuous improvement', 'process optimization', 'process optimisation', 'lean'),
  s('Six Sigma', 'professional', 'lean six sigma', 'green belt'),

  // Sales, customer & operations
  s('Sales', 'professional', 'selling', 'revenue growth', 'quota', 'upselling', 'cross-selling'),
  s('B2B Sales', 'professional', 'enterprise sales', 'saas sales', 'business development'),
  s('Account Management', 'professional', 'account manager', 'key account', 'client relationships', 'client management'),
  s('Lead Generation', 'professional', 'prospecting', 'lead prospecting', 'pipeline generation', 'cold outreach'),
  s('Cold Calling', 'professional', 'cold calls'),
  s('Negotiation', 'professional', 'negotiating', 'contract negotiation'),
  s('Salesforce Administration', 'technical', 'salesforce admin'),
  s('Customer Service', 'transferable', 'customer care', 'customer support', 'customer experience', 'client service', 'customer service', 'customer support', 'customer success'),
  s('CRM', 'technical', 'customer relationship management', 'crm software', 'crm systems'),
  s('Call Center', 'professional', 'call centre', 'contact center', 'contact centre', 'inbound calls', 'outbound calls'),
  s('Troubleshooting', 'technical', 'problem resolution', 'issue resolution', 'root cause analysis'),
  s('Administrative Support', 'professional', 'administrative assistant', 'admin support', 'administrative duties', 'administrative tasks', 'office support'),
  s('Office Administration', 'professional', 'office management', 'office administrator', 'office coordinator', 'office manager'),
  s('Data Entry', 'technical', 'data entry', 'entering data', 'typing', '10-key', 'ten key'),
  s('Scheduling', 'transferable', 'appointment scheduling', 'calendar management', 'calendar scheduling', 'appointment setting'),
  s('Travel Arrangements', 'professional', 'travel coordination', 'travel booking'),
  s('Event Planning', 'professional', 'event coordination', 'event management', 'events'),
  s('Record Keeping', 'professional', 'records management', 'filing', 'document management', 'record management'),
  s('Front Desk', 'professional', 'receptionist', 'reception', 'front office'),
  s('Cash Handling', 'transferable', 'cash register', 'payments', 'cashier'),
  s('POS Systems', 'technical', 'point of sale', 'pos system', 'pos'),
  s('Retail Sales', 'professional', 'retail associate', 'retail', 'merchandising', 'stocking', 'visual merchandising'),
  s('Inventory Management', 'professional', 'inventory control', 'stock management', 'inventory'),
  s('Warehouse Operations', 'professional', 'warehouse', 'warehousing', 'order picking', 'picking and packing', 'shipping and receiving', 'shipping', 'receiving', 'pallet jack'),
  s('Forklift Operation', 'license', 'forklift', 'forklift certified', 'forklift operator'),
  s('CDL', 'license', 'commercial driver’s license', "commercial driver's license", 'class a cdl', 'class b cdl'),
  s('Logistics', 'professional', 'supply chain', 'supply chain management', 'transportation', 'dispatch', 'dispatching'),
  s('Procurement', 'professional', 'purchasing', 'vendor management', 'sourcing'),
  s('Operations Management', 'professional', 'operations', 'business operations', 'operations manager', 'team operations'),
  s('Facilities Management', 'professional', 'facilities', 'maintenance coordination', 'janitorial'),
  s('Housekeeping', 'professional', 'housekeeping', 'room attendant', 'cleaning', 'laundry'),

  // Finance, legal, HR
  s('Accounting', 'professional', 'general ledger', 'journal entries', 'month-end close', 'reconciliations', 'reconciliation'),
  s('Bookkeeping', 'professional', 'accounts reconciliation', 'invoice processing', 'invoicing'),
  s('Accounts Payable', 'professional', 'ap', 'vendor invoices'),
  s('Accounts Receivable', 'professional', 'ar', 'collections'),
  s('Payroll', 'professional', 'payroll processing', 'adp', 'gusto', 'paychex'),
  s('Financial Analysis', 'professional', 'financial analyst', 'financial modeling', 'financial modelling', 'variance analysis', 'financial reporting'),
  s('Budgeting', 'professional', 'budget management', 'budgeting and forecasting', 'forecasting'),
  s('Auditing', 'professional', 'audit', 'internal audit', 'external audit', 'sox'),
  s('Tax Preparation', 'professional', 'tax', 'tax filing', 'tax returns', 'cpa'),
  s('Human Resources', 'professional', 'hr', 'human resource', 'people operations', 'hr operations'),
  s('Recruiting', 'professional', 'recruitment', 'talent acquisition', 'sourcing candidates', 'applicant tracking', 'ats'),
  s('Onboarding', 'professional', 'employee onboarding', 'new hire orientation'),
  s('Employee Relations', 'professional', 'performance management', 'employee engagement', 'hr policies'),
  s('Training and Development', 'professional', 'training', 'learning and development', 'l&d', 'training delivery'),
  s('Compliance', 'professional', 'regulatory compliance', 'policy compliance', 'aml', 'kyc'),
  s('Risk Management', 'professional', 'risk assessment', 'risk analysis'),
  s('Contract Management', 'professional', 'contracts', 'contract review', 'contract administration'),
  s('Legal Research', 'professional', 'legal analysis', 'case law'),
  s('Paralegal', 'professional', 'legal assistant', 'litigation support', 'legal administrative'),
  s('Case Management', 'professional', 'case manager', 'client cases'),

  // Healthcare, education, care, hospitality, trades
  s('Patient Care', 'professional', 'direct patient care', 'patient support', 'patient assistance', 'vital signs', 'patient intake', 'bedside care'),
  s('Nursing', 'license', 'registered nurse', 'rn', 'lpn', 'lvn', 'nurse', 'nursing care', 'licensed practical nurse'),
  s('Medical Assisting', 'professional', 'medical assistant', 'clinical assistant', 'medical office', 'medical receptionist'),
  s('Phlebotomy', 'license', 'phlebotomist', 'blood draws', 'venipuncture'),
  s('Medical Billing', 'professional', 'medical billing and coding', 'medical coding', 'cpt coding', 'icd-10', 'claims processing'),
  s('EHR', 'technical', 'electronic health records', 'electronic medical records', 'emr', 'ehr systems', 'patient records'),
  s('HIPAA', 'professional', 'hipaa compliance', 'patient privacy'),
  s('CPR', 'license', 'cpr certified', 'bls', 'basic life support', 'acls'),
  s('First Aid', 'license', 'first aid certified'),
  s('Medication Administration', 'license', 'medication management', 'med pass', 'administering medication'),
  s('Caregiving', 'professional', 'caregiver', 'home health aide', 'home care', 'personal care', 'senior care', 'elderly care', 'direct support'),
  s('Childcare', 'professional', 'child development', 'daycare', 'preschool', 'babysitting', 'nanny'),
  s('Teaching', 'professional', 'teacher', 'instructor', 'lecturer', 'educator', 'instruction', 'lesson planning'),
  s('Curriculum Development', 'professional', 'curriculum design', 'curriculum planning', 'instructional design'),
  s('Classroom Management', 'professional', 'student engagement', 'classroom instruction'),
  s('Tutoring', 'professional', 'tutor', 'academic support', 'student support'),
  s('Food Service', 'professional', 'food preparation', 'food prep', 'kitchen', 'cook', 'line cook', 'prep cook', 'dishwashing'),
  s('Food Safety', 'license', 'food handling', 'servsafe', 'food safety certification', 'food hygiene', 'haccp'),
  s('Barista', 'professional', 'espresso', 'coffee', 'latte art'),
  s('Bartending', 'professional', 'bartender', 'mixology', 'cocktails'),
  s('Hospitality', 'professional', 'guest services', 'guest service', 'hotel', 'resort', 'guest relations', 'concierge'),
  s('Hotel Management', 'professional', 'hotel operations', 'front office management', 'revenue management'),
  s('Reservation Systems', 'technical', 'opera pms', 'micros', 'reservations', 'booking systems', 'amadeus'),
  s('Tour Guiding', 'professional', 'tour guide', 'tourism', 'travel guide'),
  s('HVAC', 'license', 'hvac technician', 'heating ventilation', 'air conditioning', 'refrigeration', 'epa 608'),
  s('Electrical', 'license', 'electrician', 'electrical work', 'wiring', 'electrical systems', 'journeyman electrician'),
  s('Plumbing', 'license', 'plumber', 'pipefitting', 'pipe fitting'),
  s('Construction', 'license', 'construction worker', 'carpentry', 'carpenter', 'drywall', 'masonry', 'roofing', 'general labor', 'osha 10', 'osha 30'),
  s('Welding', 'license', 'welder', 'mig welding', 'tig welding', 'stick welding'),
  s('Automotive Repair', 'license', 'automotive technician', 'mechanic', 'ase certified', 'auto repair', 'oil changes', 'brake repair'),
  s('Manufacturing', 'license', 'production associate', 'assembly', 'machine operation', 'cnc', 'production line', 'assembly line'),
  s('Forklift Certification', 'license', 'osha forklift'),

  // Professional / transferable skills
  s('Communication', 'transferable', 'verbal communication', 'written communication', 'strong communication', 'communicating'),
  s('Teamwork', 'transferable', 'team player', 'collaboration', 'collaborative', 'cross-functional collaboration', 'works well in a team'),
  s('Problem Solving', 'transferable', 'problem-solving', 'resolve problems', 'solution-oriented', 'critical thinking'),
  s('Time Management', 'transferable', 'prioritization', 'prioritizing', 'meeting deadlines', 'deadline management'),
  s('Adaptability', 'transferable', 'flexibility', 'flexible', 'fast-paced environment', 'fast paced environment', 'willingness to learn'),
  s('Leadership', 'transferable', 'team leadership', 'leading teams', 'supervisory', 'supervision', 'mentoring', 'coaching'),
  s('Attention to Detail', 'transferable', 'detail-oriented', 'detail oriented', 'detail orientated'),
  s('Organization', 'transferable', 'organizational', 'organisational', 'organized', 'organised', 'multitasking', 'multi-tasking'),
  s('Active Listening', 'transferable', 'listening'),
  s('Interpersonal Skills', 'transferable', 'interpersonal', 'relationship building', 'rapport building', 'empathy'),
  s('Presentation Skills', 'transferable', 'public speaking', 'presentations', 'presenting'),
  s('Creativity', 'transferable', 'creative thinking', 'innovation'),
  s('Analytical Thinking', 'transferable', 'analytical', 'analysis', 'data-driven', 'research', 'research skills'),
  s('Decision Making', 'transferable', 'decision-making', 'sound judgment'),
  s('Conflict Resolution', 'transferable', 'de-escalation', 'dispute resolution', 'complaint resolution'),
  s('Work Ethic', 'transferable', 'dependable', 'reliable', 'punctual', 'reliability', 'integrity'),
  s('Customer Focus', 'transferable', 'customer-centric', 'customer obsessed', 'client-focused'),
  s('Coaching', 'transferable', 'mentorship', 'mentoring others', 'developing people'),
  s('Multilingual', 'transferable', 'bilingual', 'multilingual'),
];

const SKILL_BY_LOWER = new Map<string, SkillDef>();
const SKILL_REGEX = new Map<string, RegExp>();
const SKILL_LOOKUP = new Map<string, string>();

for (const def of SKILLS) {
  SKILL_BY_LOWER.set(def.name.toLowerCase(), def);
  SKILL_LOOKUP.set(def.name.toLowerCase(), def.name);
  for (const alias of def.aliases) {
    if (!SKILL_LOOKUP.has(alias)) SKILL_LOOKUP.set(alias, def.name);
  }
  const aliases = Array.from(new Set(def.aliases))
    .filter((a) => a.length >= 2 || (def.name === 'R' && a === 'r'))
    .sort((a, b) => b.length - a.length)
    .map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (aliases.length > 0) {
    SKILL_REGEX.set(def.name, new RegExp(`(^|[^a-z0-9+#])(${aliases.join('|')})(?=$|[^a-z0-9+#])`, 'i'));
  }
}

export function canonicalSkill(raw: string): string {
  const key = raw.trim().toLowerCase();
  return SKILL_LOOKUP.get(key) ?? raw.trim();
}

export function skillCategory(name: string): SkillCategory | null {
  return SKILL_BY_LOWER.get(name.toLowerCase())?.category ?? null;
}

/** Extract canonical skills mentioned in text. Only literal mentions are returned. */
export function extractSkills(text: string): string[] {
  if (!text) return [];
  const normalized = text.toLowerCase();
  const found: string[] = [];
  for (const def of SKILLS) {
    const re = SKILL_REGEX.get(def.name);
    if (re && re.test(normalized)) found.push(def.name);
  }
  return dedupe(found);
}

export function extractSkillsByCategory(text: string): {
  skills: string[];
  technicalSkills: string[];
  professionalSkills: string[];
  transferableSkills: string[];
} {
  const skills = extractSkills(text);
  const technicalSkills: string[] = [];
  const professionalSkills: string[] = [];
  const transferableSkills: string[] = [];
  for (const name of skills) {
    const cat = skillCategory(name);
    if (cat === 'technical') technicalSkills.push(name);
    else if (cat === 'transferable') transferableSkills.push(name);
    else professionalSkills.push(name);
  }
  return { skills, technicalSkills, professionalSkills, transferableSkills };
}

export function dedupe<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

export function canonicalizeSkillList(values: string[]): string[] {
  return dedupe(values.map(canonicalSkill).filter(Boolean));
}

export const EDUCATION_RANK: Record<EducationLevel, number> = {
  NONE: 0,
  HIGH_SCHOOL: 1,
  ASSOCIATE: 2,
  BACHELOR: 3,
  MASTER: 4,
  DOCTORATE: 5,
  UNKNOWN: 0,
};

export const EDUCATION_LABELS_FULL: Record<EducationLevel, string> = {
  NONE: 'No degree required',
  HIGH_SCHOOL: 'High school diploma / GED',
  ASSOCIATE: 'Associate degree',
  BACHELOR: 'Bachelor’s degree',
  MASTER: 'Master’s degree',
  DOCTORATE: 'Doctorate / PhD',
  UNKNOWN: 'No degree requirement stated',
};

export function degreeToLevel(text: string): EducationLevel {
  const t = text.toLowerCase();
  if (/\b(ph\.?d|doctorate|doctoral|md|doctor of medicine|ed\.?d|d\.?phil)\b/.test(t)) return 'DOCTORATE';
  if (/\b(master|m\.?s\.?|m\.?a\.?|mba|m\.?eng|m\.?sc|m\.?ed|mpa|mph)\b/.test(t)) return 'MASTER';
  if (/\b(bachelor|b\.?s\.?|b\.?a\.?|b\.?eng|b\.?sc|b\.?com|b\.?fa|undergraduate degree|four-year degree)\b/.test(t)) return 'BACHELOR';
  if (/\b(associate|a\.?a\.?s?\.?|a\.?a\.?|a\.?s\.?|2-year degree|two-year degree)\b/.test(t)) return 'ASSOCIATE';
  if (/\b(high school|ged|general equivalency|secondary school|diploma)\b/.test(t)) return 'HIGH_SCHOOL';
  return 'UNKNOWN';
}

export function highestEducationFromText(text: string): EducationLevel {
  const levels: EducationLevel[] = ['DOCTORATE', 'MASTER', 'BACHELOR', 'ASSOCIATE', 'HIGH_SCHOOL'];
  for (const level of levels) {
    if (degreeToLevelForLevel(text, level)) return level;
  }
  return 'UNKNOWN';
}

function degreeToLevelForLevel(text: string, level: EducationLevel): boolean {
  const t = text.toLowerCase();
  switch (level) {
    case 'DOCTORATE':
      return /\b(ph\.?d|doctorate|doctoral|doctor of medicine|ed\.?d|d\.?phil)\b/.test(t);
    case 'MASTER':
      return /\b(master|mba|m\.eng|m\.sc|m\.ed|mpa|mph)\b/.test(t) || /\bm\.s\.?\b/.test(t) || /\bm\.a\.?\b/.test(t);
    case 'BACHELOR':
      return /\b(bachelor|b\.eng|b\.sc|b\.com|b\.fa)\b/.test(t) || /\bb\.s\.?\b/.test(t) || /\bb\.a\.?\b/.test(t) || /bachelor/.test(t);
    case 'ASSOCIATE':
      return /\bassociate('s)? degree\b/.test(t) || /\ba\.a\.?s?\.?\b/.test(t);
    case 'HIGH_SCHOOL':
      return /\b(high school|ged|general equivalency|secondary school)\b/.test(t);
    default:
      return false;
  }
}

interface Archetype {
  title: string;
  skills: string[];
  titles: RegExp;
  reason: string;
  minSignals?: number;
}

const ARCHETYPES: Archetype[] = [
  {
    title: 'Software Developer',
    skills: ['JavaScript', 'TypeScript', 'React', 'Next.js', 'Node.js', 'Python', 'Java', 'Go', 'C++', 'C#', 'PHP', 'Ruby', 'Swift', 'Kotlin', 'SQL', 'PostgreSQL', 'MongoDB', 'AWS', 'Docker', 'Kubernetes', 'Git', 'REST APIs', 'GraphQL', 'Django', 'Flask', 'Spring Boot', '.NET', 'React Native', 'Flutter', 'Vue.js', 'Angular'],
    titles: /\b(software|developer|engineer|programmer|full.?stack|frontend|front-end|backend|back-end|mobile|ios|android|web developer)\b/i,
    reason: 'Built from your programming languages, frameworks and software delivery tools.',
    minSignals: 2,
  },
  {
    title: 'Data Analyst',
    skills: ['SQL', 'Data Analysis', 'Microsoft Excel', 'Power BI', 'Tableau', 'Data Visualization', 'Python', 'R', 'Google Analytics', 'Statistics', 'Snowflake', 'Databricks', 'ETL', 'Data Engineering'],
    titles: /\b(data analyst|business intelligence|analytics|data scientist|bi analyst)\b/i,
    reason: 'Based on your data analysis, spreadsheet, SQL or visualization skills.',
    minSignals: 2,
  },
  {
    title: 'IT Support Technician',
    skills: ['IT Support', 'Active Directory', 'Windows Server', 'Network Administration', 'Troubleshooting', 'Cybersecurity', 'Linux', 'Microsoft Office', 'AWS', 'Azure', 'Google Cloud', 'Docker', 'Kubernetes', 'Terraform', 'CI/CD', 'DevOps', 'System Design'],
    titles: /\b(it support|help desk|helpdesk|it technician|system administrator|sysadmin|network administrator|devops|cloud|security analyst|cybersecurity)\b/i,
    reason: 'Based on your troubleshooting, systems, networking or cloud skills.',
    minSignals: 2,
  },
  {
    title: 'Customer Support Representative',
    skills: ['Customer Service', 'CRM', 'Zendesk', 'Call Center', 'Troubleshooting', 'Communication', 'Active Listening', 'Conflict Resolution', 'Salesforce', 'HubSpot', 'Customer Focus'],
    titles: /\b(customer service|customer support|customer success|call center|call centre|client support|support representative|help desk)\b/i,
    reason: 'Supported by your customer service, communication and CRM experience.',
    minSignals: 2,
  },
  {
    title: 'Administrative Assistant',
    skills: ['Administrative Support', 'Office Administration', 'Microsoft Office', 'Microsoft Excel', 'Microsoft Word', 'Outlook', 'Scheduling', 'Data Entry', 'Record Keeping', 'Event Planning', 'Travel Arrangements', 'Front Desk', 'Communication', 'Organization'],
    titles: /\b(administrative|admin assistant|executive assistant|office coordinator|office administrator|receptionist|secretary|data entry)\b/i,
    reason: 'Based on your office administration, scheduling and organization skills.',
    minSignals: 2,
  },
  {
    title: 'Sales & Account Management',
    skills: ['Sales', 'B2B Sales', 'Account Management', 'Lead Generation', 'Cold Calling', 'Negotiation', 'CRM', 'Salesforce', 'HubSpot', 'Communication', 'Customer Service'],
    titles: /\b(sales|account executive|account manager|business development|account representative|territory manager)\b/i,
    reason: 'Supported by your selling, negotiation and relationship management skills.',
    minSignals: 2,
  },
  {
    title: 'Digital Marketing Specialist',
    skills: ['Digital Marketing', 'SEO', 'Google Analytics', 'Content Marketing', 'Social Media Marketing', 'Email Marketing', 'Copywriting', 'Paid Advertising', 'Brand Management', 'Canva', 'Adobe Creative Suite'],
    titles: /\b(marketing|seo|content|social media|growth|copywriter|communications)\b/i,
    reason: 'Based on your marketing, content and campaign skills.',
    minSignals: 2,
  },
  {
    title: 'Accountant / Bookkeeper',
    skills: ['Accounting', 'Bookkeeping', 'QuickBooks', 'Accounts Payable', 'Accounts Receivable', 'Payroll', 'Financial Analysis', 'Microsoft Excel', 'Budgeting', 'Auditing', 'Tax Preparation', 'Xero'],
    titles: /\b(accountant|accounting|bookkeeper|finance|financial analyst|payroll|auditor|tax)\b/i,
    reason: 'Based on your accounting, bookkeeping and financial skills.',
    minSignals: 2,
  },
  {
    title: 'Project Manager',
    skills: ['Project Management', 'Agile', 'Scrum', 'Jira', 'Stakeholder Management', 'Leadership', 'Communication', 'Organization', 'Budgeting', 'Risk Management', 'Asana', 'Process Improvement'],
    titles: /\b(project manager|program manager|project coordinator|scrum master|operations manager)\b/i,
    reason: 'Supported by your planning, agile delivery and coordination skills.',
    minSignals: 2,
  },
  {
    title: 'Product Manager',
    skills: ['Product Management', 'Agile', 'UX Research', 'Data Analysis', 'Stakeholder Management', 'Project Management', 'Jira', 'Communication', 'Analytical Thinking'],
    titles: /\b(product manager|product owner|product lead)\b/i,
    reason: 'Based on your product, planning and cross-functional skills.',
    minSignals: 2,
  },
  {
    title: 'Designer (UI/UX or Graphic)',
    skills: ['Product Design', 'UX Research', 'Figma', 'Adobe Creative Suite', 'Adobe Photoshop', 'Adobe Illustrator', 'Canva', 'Creativity', 'Communication', 'Typography'],
    titles: /\b(designer|design|ux|ui|creative|graphic)\b/i,
    reason: 'Supported by your design tools and user-experience skills.',
    minSignals: 2,
  },
  {
    title: 'Human Resources / Recruiting',
    skills: ['Human Resources', 'Recruiting', 'Onboarding', 'Employee Relations', 'Training and Development', 'Payroll', 'Communication', 'Conflict Resolution', 'Compliance'],
    titles: /\b(human resources|hr|recruiter|recruiting|talent acquisition|people operations)\b/i,
    reason: 'Based on your people, hiring and HR operations skills.',
    minSignals: 2,
  },
  {
    title: 'Registered Nurse / Healthcare Professional',
    skills: ['Nursing', 'Patient Care', 'EHR', 'HIPAA', 'CPR', 'First Aid', 'Medication Administration', 'Phlebotomy', 'Medical Billing', 'Medical Assisting', 'Epic', 'Cerner', 'Case Management'],
    titles: /\b(nurse|nursing|registered nurse|rn|lpn|medical assistant|healthcare|clinical|patient care|phlebotom)\b/i,
    reason: 'Based on your clinical, patient care and healthcare qualifications.',
    minSignals: 2,
  },
  {
    title: 'Caregiver / Home Health Aide',
    skills: ['Caregiving', 'Patient Care', 'CPR', 'First Aid', 'Medication Administration', 'Communication', 'Active Listening', 'Interpersonal Skills'],
    titles: /\b(caregiver|home health|home care|personal care|direct support|patient care technician|nursing assistant|cna)\b/i,
    reason: 'Supported by your caregiving, patient support and safety skills.',
    minSignals: 2,
  },
  {
    title: 'Teacher / Tutor',
    skills: ['Teaching', 'Curriculum Development', 'Classroom Management', 'Tutoring', 'Childcare', 'Communication', 'Presentation Skills', 'Adaptability', 'Creativity', 'Training and Development'],
    titles: /\b(teacher|teaching|tutor|instructor|educator|lecturer|childcare|preschool)\b/i,
    reason: 'Based on your teaching, instruction and student support experience.',
    minSignals: 2,
  },
  {
    title: 'Retail & Hospitality Professional',
    skills: ['Retail Sales', 'Customer Service', 'Cash Handling', 'POS Systems', 'Hospitality', 'Food Service', 'Food Safety', 'Barista', 'Bartending', 'Hotel Management', 'Reservation Systems', 'Housekeeping', 'Inventory Management', 'Communication'],
    titles: /\b(retail|store|sales associate|cashier|barista|server|waiter|waitress|restaurant|hotel|hospitality|front desk|cook|kitchen|housekeeper|guest services|host)\b/i,
    reason: 'Supported by your customer-facing, food service or hospitality skills.',
    minSignals: 2,
  },
  {
    title: 'Warehouse & Logistics Associate',
    skills: ['Warehouse Operations', 'Forklift Operation', 'Forklift Certification', 'CDL', 'Inventory Management', 'Logistics', 'Procurement', 'Operations Management', 'Manufacturing', 'Time Management'],
    titles: /\b(warehouse|logistics|shipping|receiving|forklift|delivery driver|truck driver|supply chain|inventory|order picker|material handler)\b/i,
    reason: 'Based on your inventory, warehouse or logistics skills.',
    minSignals: 2,
  },
  {
    title: 'Skilled Trades Professional',
    skills: ['HVAC', 'Electrical', 'Plumbing', 'Construction', 'Welding', 'Automotive Repair', 'Manufacturing', 'Facilities Management', 'Troubleshooting'],
    titles: /\b(electrician|plumber|hvac|welder|welding|mechanic|automotive|technician|construction|carpenter|maintenance technician|facilities)\b/i,
    reason: 'Supported by your trade, repair or construction skills.',
    minSignals: 2,
  },
  {
    title: 'General Operations & Office Roles',
    skills: ['Operations Management', 'Process Improvement', 'Six Sigma', 'Data Entry', 'Customer Service', 'Communication', 'Teamwork', 'Time Management', 'Problem Solving', 'Organization'],
    titles: /\b(operations|coordinator|specialist|associate|assistant|clerk|representative)\b/i,
    reason: 'Based on your organizational and operational skills.',
    minSignals: 3,
  },
];

export function deriveCareerPaths(input: {
  skills: string[];
  technicalSkills?: string[];
  professionalSkills?: string[];
  transferableSkills?: string[];
  experience?: ExperienceEntry[];
  summary?: string;
  desiredTitle?: string;
}): CareerPath[] {
  const all = dedupe([...input.skills, ...(input.technicalSkills ?? []), ...(input.professionalSkills ?? []), ...(input.transferableSkills ?? [])]);
  const skillSet = new Set(all.map((x) => x.toLowerCase()));
  const expText = (input.experience ?? []).map((e) => `${e.title} ${e.company} ${e.description ?? ''}`).join(' ');
  const context = `${expText} ${input.summary ?? ''} ${input.desiredTitle ?? ''}`;
  const scored: CareerPath[] = [];

  for (const arch of ARCHETYPES) {
    const matched = arch.skills.filter((name) => skillSet.has(name.toLowerCase()));
    const titleMatch = arch.titles.test(context);
    if (matched.length < (arch.minSignals ?? 2) && !(titleMatch && matched.length >= 1)) continue;
    let fit = 38 + matched.length * 11 + (titleMatch ? 14 : 0);
    fit = Math.min(96, fit);
    const top = matched.slice(0, 5).join(', ');
    scored.push({
      title: arch.title,
      reason: `${arch.reason} Evidence: ${top || 'your stated job titles'}.`,
      fit,
    });
  }

  scored.sort((a, b) => b.fit - a.fit);
  return scored.slice(0, 5);
}
