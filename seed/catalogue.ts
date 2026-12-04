/**
 * Fictional building blocks for the synthetic demo dataset.
 * Every company and person generated from this file is invented. Websites use
 * the reserved ".example" domain so they can never point at a real business.
 */
import type { CompanySignalType, CompanySizeBand, Direction, Seniority } from '@/data/types';

export type Scenario = 'distress' | 'acquired' | 'growth' | 'stable' | 'mixed';

export const COMPANIES: Array<{
  name: string;
  industry: string;
  location: string;
  size: CompanySizeBand;
  employees: number;
  founded: number;
  scenario: Scenario;
  description: string;
}> = [
  { name: 'Halcyon Pay', industry: 'Fintech', location: 'London', size: '501-1000', employees: 780, founded: 2015, scenario: 'distress', description: 'Payments infrastructure for online marketplaces.' },
  { name: 'Brightmere Analytics', industry: 'Data & AI', location: 'Manchester', size: '201-500', employees: 340, founded: 2017, scenario: 'acquired', description: 'Customer analytics platform for retailers.' },
  { name: 'Kestrel Robotics', industry: 'Deep Tech', location: 'Cambridge', size: '51-200', employees: 160, founded: 2019, scenario: 'growth', description: 'Warehouse automation robotics.' },
  { name: 'Oakfield Health Tech', industry: 'HealthTech', location: 'Leeds', size: '201-500', employees: 410, founded: 2016, scenario: 'mixed', description: 'Digital patient-pathway software for clinics.' },
  { name: 'Lumen Freight', industry: 'Logistics Tech', location: 'Birmingham', size: '501-1000', employees: 650, founded: 2014, scenario: 'distress', description: 'Freight-matching marketplace for hauliers.' },
  { name: 'Quillstone Software', industry: 'SaaS', location: 'Edinburgh', size: '201-500', employees: 290, founded: 2013, scenario: 'stable', description: 'Contract management software for legal teams.' },
  { name: 'Vantor Cloud', industry: 'Developer Tools', location: 'London', size: '1001-5000', employees: 1400, founded: 2011, scenario: 'acquired', description: 'Managed cloud hosting for developers.' },
  { name: 'Ardent Bioinformatics', industry: 'HealthTech', location: 'Oxford', size: '51-200', employees: 120, founded: 2020, scenario: 'growth', description: 'Genomic data pipelines for research labs.' },
  { name: 'Fernhall Energy Systems', industry: 'Climate Tech', location: 'Bristol', size: '201-500', employees: 270, founded: 2018, scenario: 'mixed', description: 'Grid-balancing software for renewable operators.' },
  { name: 'Copperline Security', industry: 'Cybersecurity', location: 'London', size: '201-500', employees: 380, founded: 2016, scenario: 'distress', description: 'Managed detection and response services.' },
  { name: 'Saltmarsh Interactive', industry: 'Gaming', location: 'Glasgow', size: '51-200', employees: 140, founded: 2017, scenario: 'distress', description: 'Mobile strategy games studio.' },
  { name: 'Tidewell Insurance Tech', industry: 'InsurTech', location: 'London', size: '501-1000', employees: 560, founded: 2015, scenario: 'mixed', description: 'Embedded insurance APIs.' },
  { name: 'Greyfriars Data', industry: 'Data & AI', location: 'Edinburgh', size: '51-200', employees: 95, founded: 2021, scenario: 'growth', description: 'Data-quality monitoring for analytics teams.' },
  { name: 'Mossgate Commerce', industry: 'E-commerce', location: 'Manchester', size: '1001-5000', employees: 2100, founded: 2010, scenario: 'distress', description: 'Online home-goods retailer and marketplace.' },
  { name: 'Pellucid AI', industry: 'Data & AI', location: 'London', size: '51-200', employees: 110, founded: 2022, scenario: 'growth', description: 'Document-understanding models for finance.' },
  { name: 'Wrenfield Logistics', industry: 'Logistics Tech', location: 'Leeds', size: '201-500', employees: 320, founded: 2012, scenario: 'acquired', description: 'Last-mile delivery routing software.' },
  { name: 'Harbourline Fintech', industry: 'Fintech', location: 'Belfast', size: '201-500', employees: 230, founded: 2018, scenario: 'mixed', description: 'Lending decisioning platform for credit unions.' },
  { name: 'Thistledown Learning', industry: 'EdTech', location: 'Glasgow', size: '51-200', employees: 85, founded: 2019, scenario: 'stable', description: 'Workplace learning platform.' },
  { name: 'Corvane Labs', industry: 'Developer Tools', location: 'Bristol', size: '51-200', employees: 70, founded: 2021, scenario: 'stable', description: 'Testing infrastructure for mobile apps.' },
  { name: 'Brackenridge PropTech', industry: 'PropTech', location: 'Birmingham', size: '201-500', employees: 260, founded: 2016, scenario: 'mixed', description: 'Lettings and property-management software.' },
];

/** Signals per company by scenario: 5×8 + 3×6 + 4×4 + 3×2 + 5×4 = exactly 100 signals. */
export const SCENARIO_SIGNALS: Record<Scenario, { count: number; types: CompanySignalType[]; headcount: [number, number] }> = {
  distress: { count: 8, types: ['layoff', 'restructuring', 'leadership_change', 'team_contraction', 'performance_change', 'headcount_change', 'workforce_announcement', 'department_change'], headcount: [-24, -6] },
  acquired: { count: 6, types: ['acquisition', 'leadership_change', 'department_change', 'merger', 'workforce_announcement', 'restructuring'], headcount: [-8, 4] },
  growth: { count: 4, types: ['funding', 'team_expansion', 'industry_development'], headcount: [12, 40] },
  stable: { count: 2, types: ['industry_development', 'leadership_change', 'team_expansion'], headcount: [-2, 8] },
  mixed: { count: 4, types: ['leadership_change', 'department_change', 'funding', 'performance_change', 'industry_development'], headcount: [-6, 6] },
};

export const SIGNAL_TEMPLATES: Record<
  CompanySignalType,
  { category: 'company_event' | 'workforce'; direction: Direction; magnitude: [number, number]; titles: string[]; summary: string }
> = {
  layoff: { category: 'company_event', direction: 'negative', magnitude: [0.5, 1], titles: ['{c} announces reduction of around {n}% of staff', '{c} confirms redundancy programme'], summary: 'Synthetic announcement describing a reduction in workforce affecting several teams.' },
  restructuring: { category: 'company_event', direction: 'negative', magnitude: [0.5, 0.9], titles: ['{c} announces organisational restructuring', '{c} consolidates business units'], summary: 'Synthetic report of a restructuring programme changing reporting lines.' },
  acquisition: { category: 'company_event', direction: 'neutral', magnitude: [0.7, 1], titles: ['{c} agrees to be acquired by a larger competitor', '{c} acquisition completes'], summary: 'Synthetic report of a change of ownership; integration plans not yet public.' },
  merger: { category: 'company_event', direction: 'neutral', magnitude: [0.6, 0.9], titles: ['{c} announces merger of equals', '{c} merger integration begins'], summary: 'Synthetic report of a merger with overlapping functions.' },
  funding: { category: 'company_event', direction: 'positive', magnitude: [0.4, 1], titles: ['{c} raises Series {r} funding', '{c} closes growth funding round'], summary: 'Synthetic funding announcement with stated plans to expand hiring.' },
  leadership_change: { category: 'company_event', direction: 'neutral', magnitude: [0.4, 0.8], titles: ['{c} appoints new Chief Executive', '{c} Chief Technology Officer departs', '{c} names new Chief Product Officer'], summary: 'Synthetic report of a senior leadership transition.' },
  performance_change: { category: 'company_event', direction: 'negative', magnitude: [0.3, 0.7], titles: ['{c} reports slower revenue growth', '{c} revises annual targets'], summary: 'Synthetic report of weaker-than-expected business performance.' },
  headcount_change: { category: 'workforce', direction: 'negative', magnitude: [0.3, 0.7], titles: ['{c} headcount down quarter-on-quarter', 'Reduced hiring activity observed at {c}'], summary: 'Synthetic workforce data indicating a decline in headcount.' },
  department_change: { category: 'workforce', direction: 'neutral', magnitude: [0.3, 0.6], titles: ['{c} reorganises {f} department', '{c} merges {f} teams'], summary: 'Synthetic report of a departmental structure change.' },
  team_expansion: { category: 'workforce', direction: 'positive', magnitude: [0.3, 0.8], titles: ['{c} expands {f} team', '{c} opens new {f} hub'], summary: 'Synthetic report of team growth.' },
  team_contraction: { category: 'workforce', direction: 'negative', magnitude: [0.4, 0.8], titles: ['{c} scales back {f} team', '{c} pauses {f} hiring'], summary: 'Synthetic report of a team contraction.' },
  workforce_announcement: { category: 'workforce', direction: 'negative', magnitude: [0.3, 0.7], titles: ['{c} announces return-to-office policy change', '{c} announces relocation of operations'], summary: 'Synthetic public workforce announcement.' },
  industry_development: { category: 'company_event', direction: 'neutral', magnitude: [0.2, 0.5], titles: ['New regulation affects {i} sector', '{i} sector consolidation accelerates'], summary: 'Synthetic industry development relevant to the company.' },
};

export const FUNCTIONS = [
  'Engineering',
  'Data & Analytics',
  'Product',
  'Design',
  'Sales',
  'Marketing',
  'Finance',
  'People',
  'Operations',
  'Security',
] as const;

export const TITLES: Record<string, Partial<Record<Seniority, string>>> = {
  Engineering: { junior: 'Software Engineer', mid: 'Software Engineer II', senior: 'Senior Software Engineer', lead: 'Staff Engineer', head: 'Head of Engineering', director: 'Director of Engineering', vp: 'VP Engineering', c_level: 'Chief Technology Officer' },
  'Data & Analytics': { junior: 'Data Analyst', mid: 'Data Engineer', senior: 'Senior Data Scientist', lead: 'Lead Data Engineer', head: 'Head of Data', director: 'Director of Analytics', vp: 'VP Data' },
  Product: { mid: 'Product Manager', senior: 'Senior Product Manager', lead: 'Group Product Manager', head: 'Head of Product', director: 'Director of Product', vp: 'VP Product', c_level: 'Chief Product Officer' },
  Design: { junior: 'Product Designer', mid: 'Product Designer', senior: 'Senior Product Designer', lead: 'Lead Designer', head: 'Head of Design' },
  Sales: { junior: 'Sales Development Representative', mid: 'Account Executive', senior: 'Senior Account Executive', lead: 'Sales Team Lead', head: 'Head of Sales', director: 'Sales Director', vp: 'VP Sales' },
  Marketing: { mid: 'Marketing Manager', senior: 'Senior Growth Marketer', lead: 'Product Marketing Lead', head: 'Head of Marketing', director: 'Marketing Director' },
  Finance: { mid: 'Financial Analyst', senior: 'Senior Finance Manager', head: 'Head of FP&A', director: 'Finance Director', c_level: 'Chief Financial Officer' },
  People: { mid: 'Talent Partner', senior: 'Senior People Partner', head: 'Head of People', director: 'People Director' },
  Operations: { mid: 'Operations Manager', senior: 'Senior Operations Manager', head: 'Head of Operations', director: 'Operations Director', c_level: 'Chief Operating Officer' },
  Security: { mid: 'Security Engineer', senior: 'Senior Security Engineer', lead: 'Security Lead', head: 'Head of Security', director: 'Director of Information Security' },
};

export const SKILLS: Record<string, string[]> = {
  Engineering: ['TypeScript', 'React', 'Node.js', 'Go', 'Python', 'Java', 'Kotlin', 'AWS', 'Kubernetes', 'PostgreSQL', 'System design', 'Microservices', 'CI/CD', 'GraphQL'],
  'Data & Analytics': ['Python', 'SQL', 'dbt', 'Spark', 'Airflow', 'Snowflake', 'Machine learning', 'Statistics', 'Looker', 'Experimentation', 'BigQuery', 'MLOps'],
  Product: ['Product strategy', 'Roadmapping', 'User research', 'Experimentation', 'B2B SaaS', 'Payments', 'Pricing', 'Analytics', 'Stakeholder management'],
  Design: ['Figma', 'Design systems', 'User research', 'Prototyping', 'Interaction design', 'Accessibility', 'Service design'],
  Sales: ['Enterprise sales', 'SaaS sales', 'Salesforce', 'Negotiation', 'Pipeline management', 'MEDDICC', 'Partnerships', 'Account management'],
  Marketing: ['Demand generation', 'Product marketing', 'SEO', 'Content strategy', 'HubSpot', 'Brand', 'Lifecycle marketing', 'Paid acquisition'],
  Finance: ['Financial planning', 'FP&A', 'Fundraising', 'Excel modelling', 'SaaS metrics', 'Audit', 'Treasury'],
  People: ['Talent acquisition', 'Employee relations', 'Performance management', 'Workday', 'Compensation', 'Organisational design'],
  Operations: ['Process improvement', 'Supply chain', 'Vendor management', 'Lean', 'Business operations', 'Programme management'],
  Security: ['Threat detection', 'Incident response', 'Cloud security', 'ISO 27001', 'Penetration testing', 'SIEM', 'Zero trust'],
};

export const FIRST_NAMES = ['Amara', 'Ben', 'Chloe', 'Daniel', 'Elif', 'Fraser', 'Grace', 'Hamza', 'Isla', 'Jack', 'Kiran', 'Laura', 'Mateo', 'Niamh', 'Oliver', 'Priya', 'Rhys', 'Sofia', 'Tom', 'Uma', 'Victor', 'Wren', 'Yusuf', 'Zara', 'Aidan', 'Bethan', 'Callum', 'Dev', 'Eleanor', 'Finn', 'Hannah', 'Ibrahim', 'Jess', 'Kofi', 'Leah', 'Marcus', 'Nadia', 'Owen', 'Poppy', 'Ravi'];
export const LAST_NAMES = ['Adeyemi', 'Barker', 'Campbell', 'Desai', 'Ellison', 'Fitzgerald', 'Gallagher', 'Hughes', 'Iqbal', 'Jennings', 'Kowalski', 'Lindqvist', 'MacLeod', 'Nakamura', "O'Connell", 'Pemberton', 'Quinn', 'Rahman', 'Sutherland', 'Thornton', 'Underwood', 'Varga', 'Whitfield', 'Yilmaz', 'Ashworth', 'Brennan', 'Chowdhury', 'Davies', 'Okafor', 'Morrison'];

export const UK_LOCATIONS = ['London', 'Manchester', 'Edinburgh', 'Bristol', 'Cambridge', 'Leeds', 'Birmingham', 'Oxford', 'Glasgow', 'Belfast', 'Cardiff'];

/** Former employers that are not in the monitored companies table. */
export const OTHER_EMPLOYERS = ['Northgate Consulting (fictional)', 'Ridgeway Bank (fictional)', 'Elmstead Retail Group (fictional)', 'Larkspur Media (fictional)', 'Blackthorn Telecom (fictional)', 'Ashcombe Agency (fictional)', 'Kingsmere Insurance (fictional)', 'Hollins University Spin-out (fictional)'];

export const JOB_TEMPLATES = [
  { title: 'Senior Backend Engineer (Payments)', fn: 'Engineering', seniority: 'senior', skills: ['Go', 'PostgreSQL', 'AWS', 'Microservices'], years: 5, location: 'London', remote: 'hybrid', industry: 'Fintech' },
  { title: 'Staff Platform Engineer', fn: 'Engineering', seniority: 'lead', skills: ['Kubernetes', 'AWS', 'Go', 'CI/CD'], years: 8, location: 'Manchester', remote: 'hybrid', industry: 'SaaS' },
  { title: 'Lead Data Engineer', fn: 'Data & Analytics', seniority: 'lead', skills: ['Python', 'Spark', 'Airflow', 'Snowflake'], years: 7, location: 'Edinburgh', remote: 'remote', industry: 'Data & AI' },
  { title: 'Senior Machine Learning Scientist', fn: 'Data & Analytics', seniority: 'senior', skills: ['Python', 'Machine learning', 'MLOps', 'Statistics'], years: 5, location: 'London', remote: 'hybrid', industry: 'Data & AI' },
  { title: 'Head of Product (B2B SaaS)', fn: 'Product', seniority: 'head', skills: ['Product strategy', 'B2B SaaS', 'Roadmapping', 'Stakeholder management'], years: 10, location: 'London', remote: 'hybrid', industry: 'SaaS' },
  { title: 'Senior Product Designer', fn: 'Design', seniority: 'senior', skills: ['Figma', 'Design systems', 'User research'], years: 5, location: 'Bristol', remote: 'remote', industry: 'HealthTech' },
  { title: 'Enterprise Account Executive', fn: 'Sales', seniority: 'senior', skills: ['Enterprise sales', 'SaaS sales', 'MEDDICC', 'Salesforce'], years: 6, location: 'London', remote: 'hybrid', industry: 'Cybersecurity' },
  { title: 'Head of Security Operations', fn: 'Security', seniority: 'head', skills: ['Incident response', 'Threat detection', 'SIEM', 'Cloud security'], years: 10, location: 'London', remote: 'onsite', industry: 'Cybersecurity' },
  { title: 'Product Marketing Lead', fn: 'Marketing', seniority: 'lead', skills: ['Product marketing', 'Demand generation', 'Content strategy'], years: 6, location: 'Manchester', remote: 'hybrid', industry: 'Fintech' },
  { title: 'Finance Director', fn: 'Finance', seniority: 'director', skills: ['FP&A', 'Fundraising', 'SaaS metrics', 'Financial planning'], years: 12, location: 'Leeds', remote: 'hybrid', industry: 'Logistics Tech' },
] as const;
