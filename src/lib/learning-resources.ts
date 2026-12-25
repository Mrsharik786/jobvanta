import { canonicalSkill } from './jobs/taxonomy';

export interface LearningResource {
  title: string;
  url: string;
  provider: string;
  note?: string;
}

/**
 * Curated free learning resources mapped to canonical skill names from the
 * taxonomy (lowercase). Links were checked to be live and free to use;
 * "free to audit" means the course content can be viewed for free on the
 * provider's site, even if a certificate costs money.
 */
const RESOURCES: Record<string, LearningResource[]> = {
  javascript: [
    { title: 'JavaScript Algorithms and Data Structures', url: 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures-v8/', provider: 'freeCodeCamp', note: 'Free interactive certification course.' },
    { title: 'Learn JavaScript', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting', provider: 'MDN Web Docs', note: 'Free written guide from the basics.' },
  ],
  typescript: [
    { title: 'TypeScript Handbook', url: 'https://www.typescriptlang.org/docs/handbook/intro.html', provider: 'TypeScript', note: 'Official free handbook.' },
  ],
  react: [
    { title: 'Learn React', url: 'https://react.dev/learn', provider: 'React', note: 'Official interactive tutorial and docs.' },
  ],
  'next.js': [
    { title: 'Next.js Learn', url: 'https://nextjs.org/learn', provider: 'Next.js', note: 'Free course that builds a full web app.' },
  ],
  'node.js': [
    { title: 'Learn Node.js', url: 'https://nodejs.org/en/learn', provider: 'Node.js', note: 'Official guides and tutorials.' },
  ],
  graphql: [
    { title: 'GraphQL Learn', url: 'https://graphql.org/learn/', provider: 'GraphQL Foundation', note: 'Free introduction to GraphQL concepts.' },
  ],
  python: [
    { title: 'Python for Everybody', url: 'https://www.py4e.com/', provider: 'PY4E', note: 'Free course and textbook.' },
    { title: 'Python', url: 'https://www.kaggle.com/learn/python', provider: 'Kaggle Learn', note: 'Free hands-on notebooks.' },
  ],
  java: [
    { title: 'Java Programming MOOC', url: 'https://java-programming.mooc.fi/', provider: 'University of Helsinki', note: 'Free full programming course with exercises.' },
  ],
  sql: [
    { title: 'SQLBolt', url: 'https://sqlbolt.com/', provider: 'SQLBolt', note: 'Free interactive SQL lessons.' },
    { title: 'Intro to SQL', url: 'https://www.kaggle.com/learn/intro-to-sql', provider: 'Kaggle Learn', note: 'Free hands-on course.' },
  ],
  postgresql: [
    { title: 'PostgreSQL Tutorial', url: 'https://www.postgresql.org/docs/current/tutorial.html', provider: 'PostgreSQL', note: 'Official free tutorial.' },
  ],
  mongodb: [
    { title: 'MongoDB University', url: 'https://learn.mongodb.com/', provider: 'MongoDB', note: 'Free self-paced courses.' },
  ],
  html: [
    { title: 'Structuring content with HTML', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content', provider: 'MDN Web Docs', note: 'Free written course.' },
    { title: 'Responsive Web Design', url: 'https://www.freecodecamp.org/learn/2022/responsive-web-design/', provider: 'freeCodeCamp', note: 'Free certification course covering HTML and CSS.' },
  ],
  css: [
    { title: 'Responsive Web Design', url: 'https://www.freecodecamp.org/learn/2022/responsive-web-design/', provider: 'freeCodeCamp', note: 'Free certification course covering HTML and CSS.' },
    { title: 'Learn CSS', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Styling_basics', provider: 'MDN Web Docs', note: 'Free written guide.' },
  ],
  git: [
    { title: 'Pro Git book', url: 'https://git-scm.com/book/en/v2', provider: 'Git', note: 'Free complete book.' },
    { title: 'GitHub Skills', url: 'https://skills.github.com/', provider: 'GitHub', note: 'Free hands-on exercises in real repositories.' },
  ],
  'ci/cd': [
    { title: 'GitHub Actions documentation', url: 'https://docs.github.com/en/actions', provider: 'GitHub', note: 'Free guides and quickstarts.' },
    { title: 'GitHub Skills', url: 'https://skills.github.com/', provider: 'GitHub', note: 'Free hands-on workflow exercises.' },
  ],
  linux: [
    { title: 'Linux courses', url: 'https://www.edx.org/learn/linux', provider: 'edX', note: 'Courses free to audit.' },
    { title: 'Ubuntu tutorials', url: 'https://ubuntu.com/tutorials', provider: 'Ubuntu', note: 'Free step-by-step desktop and server tutorials.' },
  ],
  docker: [
    { title: 'Get started with Docker', url: 'https://docs.docker.com/get-started/', provider: 'Docker', note: 'Official free getting-started guide.' },
  ],
  kubernetes: [
    { title: 'Kubernetes tutorials', url: 'https://kubernetes.io/docs/tutorials/', provider: 'Kubernetes', note: 'Official free tutorials.' },
  ],
  devops: [
    { title: 'Get started with Docker', url: 'https://docs.docker.com/get-started/', provider: 'Docker', note: 'Official free getting-started guide.' },
    { title: 'Kubernetes tutorials', url: 'https://kubernetes.io/docs/tutorials/', provider: 'Kubernetes', note: 'Official free tutorials.' },
  ],
  aws: [
    { title: 'AWS Skill Builder', url: 'https://skillbuilder.aws/', provider: 'AWS', note: 'Free digital courses and learning plans.' },
  ],
  azure: [
    { title: 'Azure fundamentals learning path', url: 'https://learn.microsoft.com/en-us/training/paths/microsoft-azure-fundamentals-describe-cloud-concepts/', provider: 'Microsoft Learn', note: 'Free self-paced path.' },
  ],
  'google cloud': [
    { title: 'Google Cloud Skills Boost', url: 'https://www.cloudskillsboost.google/', provider: 'Google Cloud', note: 'Free courses and labs are marked in the catalog.' },
  ],
  'machine learning': [
    { title: 'Intro to Machine Learning', url: 'https://www.kaggle.com/learn/intro-to-machine-learning', provider: 'Kaggle Learn', note: 'Free hands-on course.' },
    { title: 'Machine Learning Crash Course', url: 'https://developers.google.com/machine-learning/crash-course', provider: 'Google', note: 'Free lessons with exercises.' },
  ],
  'data analysis': [
    { title: 'Data Analysis with Python', url: 'https://www.freecodecamp.org/learn/data-analysis-with-python/', provider: 'freeCodeCamp', note: 'Free certification course.' },
    { title: 'Pandas', url: 'https://www.kaggle.com/learn/pandas', provider: 'Kaggle Learn', note: 'Free hands-on course.' },
  ],
  'data engineering': [
    { title: 'Relational Database', url: 'https://www.freecodecamp.org/learn/relational-database/', provider: 'freeCodeCamp', note: 'Free certification course on databases and SQL.' },
    { title: 'Intro to SQL', url: 'https://www.kaggle.com/learn/intro-to-sql', provider: 'Kaggle Learn', note: 'Free hands-on course.' },
  ],
  'data visualization': [
    { title: 'Data Visualization', url: 'https://www.freecodecamp.org/learn/data-visualization/', provider: 'freeCodeCamp', note: 'Free certification course.' },
  ],
  'power bi': [
    { title: 'Get started with Power BI', url: 'https://learn.microsoft.com/en-us/training/paths/get-started-power-bi/', provider: 'Microsoft Learn', note: 'Free self-paced learning path.' },
  ],
  'microsoft excel': [
    { title: 'Excel video training', url: 'https://support.microsoft.com/en-us/office/excel-video-training-9bc05390-e94c-46af-a5b3-d7c22f6990bb', provider: 'Microsoft Support', note: 'Free official video lessons.' },
  ],
  salesforce: [
    { title: 'Trailhead', url: 'https://trailhead.salesforce.com/', provider: 'Salesforce', note: 'Free guided learning modules.' },
  ],
  hubspot: [
    { title: 'HubSpot Academy', url: 'https://academy.hubspot.com/courses', provider: 'HubSpot', note: 'Free courses on marketing, sales, and CRM.' },
  ],
  'google analytics': [
    { title: 'Google Analytics Academy', url: 'https://analytics.google.com/analytics/academy/', provider: 'Google', note: 'Free analytics courses.' },
    { title: 'Google Skillshop', url: 'https://skillshop.withgoogle.com/', provider: 'Google', note: 'Free product courses and certifications.' },
  ],
  seo: [
    { title: 'SEO starter guide', url: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide', provider: 'Google Search Central', note: 'Free official guide.' },
    { title: "Beginner's Guide to SEO", url: 'https://moz.com/beginners-guide-to-seo', provider: 'Moz', note: 'Free in-depth guide.' },
  ],
  'digital marketing': [
    { title: 'Google Skillshop', url: 'https://skillshop.withgoogle.com/', provider: 'Google', note: 'Free courses on ads, analytics, and marketing.' },
    { title: 'HubSpot Academy', url: 'https://academy.hubspot.com/courses', provider: 'HubSpot', note: 'Free digital marketing courses.' },
  ],
  'content marketing': [
    { title: 'Content Marketing course', url: 'https://academy.hubspot.com/courses/content-marketing', provider: 'HubSpot Academy', note: 'Free course.' },
  ],
  'email marketing': [
    { title: 'Email Marketing course', url: 'https://academy.hubspot.com/courses/email-marketing', provider: 'HubSpot Academy', note: 'Free course.' },
  ],
  figma: [
    { title: 'Figma Learn', url: 'https://help.figma.com/hc/en-us', provider: 'Figma', note: 'Free guides and tutorials.' },
    { title: 'Figma resource library', url: 'https://www.figma.com/resource-library/', provider: 'Figma', note: 'Free articles and templates.' },
  ],
  'product design': [
    { title: 'Figma resource library', url: 'https://www.figma.com/resource-library/', provider: 'Figma', note: 'Free guides on design and UX.' },
    { title: 'Laws of UX', url: 'https://lawsofux.com/', provider: 'Laws of UX', note: 'Free reference for design principles.' },
  ],
  'project management': [
    { title: 'Project management guide', url: 'https://www.atlassian.com/agile/project-management', provider: 'Atlassian', note: 'Free guide to methods and workflows.' },
    { title: 'PMI Kickoff', url: 'https://www.pmi.org/kickoff', provider: 'Project Management Institute', note: 'Free short introductory course (account required).' },
  ],
  agile: [
    { title: 'Agile Coach', url: 'https://www.atlassian.com/agile', provider: 'Atlassian', note: 'Free guides on agile ways of working.' },
  ],
  scrum: [
    { title: 'The Scrum Guide', url: 'https://scrumguides.org/', provider: 'Scrum Guides', note: 'Free official guide.' },
    { title: 'Agile Coach', url: 'https://www.atlassian.com/agile', provider: 'Atlassian', note: 'Free guides on scrum and agile.' },
  ],
  'product management': [
    { title: 'Product management guide', url: 'https://www.atlassian.com/agile/product-management', provider: 'Atlassian', note: 'Free guide to product management practices.' },
  ],
  'technical writing': [
    { title: 'Technical Writing courses', url: 'https://developers.google.com/tech-writing', provider: 'Google', note: 'Free self-study courses.' },
  ],
  cybersecurity: [
    { title: 'Cybersecurity courses', url: 'https://www.netacad.com/courses/cybersecurity', provider: 'Cisco Networking Academy', note: 'Free introductory course.' },
    { title: 'Information Security', url: 'https://www.freecodecamp.org/learn/information-security/', provider: 'freeCodeCamp', note: 'Free certification course.' },
    { title: 'TryHackMe', url: 'https://tryhackme.com/', provider: 'TryHackMe', note: 'Free hands-on labs for many rooms.' },
  ],
  'network administration': [
    { title: 'Networking Basics', url: 'https://www.netacad.com/courses/networking-basics', provider: 'Cisco Networking Academy', note: 'Free introductory course.' },
  ],
  'it support': [
    { title: 'IT Essentials', url: 'https://www.netacad.com/courses/it-essentials', provider: 'Cisco Networking Academy', note: 'Free course on computer and network support.' },
    { title: 'Technical Support Fundamentals', url: 'https://www.coursera.org/learn/technical-support-fundamentals', provider: 'Google / Coursera', note: 'Free to audit.' },
  ],
  'test automation': [
    { title: 'Test Automation University', url: 'https://testautomationu.applitools.com/', provider: 'Test Automation University', note: 'Free courses on test automation.' },
  ],
  'quality assurance': [
    { title: 'Quality Assurance', url: 'https://www.freecodecamp.org/learn/quality-assurance/', provider: 'freeCodeCamp', note: 'Free certification course.' },
  ],
  bookkeeping: [
    { title: 'AccountingCoach', url: 'https://www.accountingcoach.com/', provider: 'AccountingCoach', note: 'Free lessons and explanations.' },
  ],
  'financial analysis': [
    { title: 'Free courses', url: 'https://corporatefinanceinstitute.com/collections/free-courses/', provider: 'Corporate Finance Institute', note: 'Free courses (account required).' },
  ],
};

/** Extra spellings that are not in the skill taxonomy but map to a resource key. */
const EXTRA_ALIASES: Record<string, string> = {
  js: 'javascript',
  ts: 'typescript',
  node: 'node.js',
  nodejs: 'node.js',
  postgres: 'postgresql',
  excel: 'microsoft excel',
  ml: 'machine learning',
  k8s: 'kubernetes',
  ui: 'product design',
  ux: 'product design',
  'ui/ux': 'product design',
  'ui/ux design': 'product design',
  'ux design': 'product design',
  'ui design': 'product design',
  'user experience': 'product design',
};

export function getLearningResources(skill: string): LearningResource[] {
  const raw = (skill || '').trim();
  if (!raw) return [];
  const canonical = canonicalSkill(raw).toLowerCase();
  const key = RESOURCES[canonical] ? canonical : (EXTRA_ALIASES[raw.toLowerCase()] ?? canonical);
  return RESOURCES[key] ?? [];
}

export const LEARNING_RESOURCE_SKILL_COUNT = Object.keys(RESOURCES).length;
