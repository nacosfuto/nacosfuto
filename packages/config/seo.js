/**
 * ============================================================================
 * NACOS FUTO Ecosystem Centralized SEO & Search Identity Configuration
 * ============================================================================
 * Single source of truth for:
 * - Official domain & organization identity (NACOS FUTO)
 * - Individual platform search identities (Website, Electoral, Upskill, Portal)
 * - Page-level metadata, canonical URLs, robots directives & breadcrumbs
 * - Schema.org JSON-LD graph builders (Organization, WebSite, WebPage, etc.)
 * - Dynamic DOM metadata updater & static sitemap/robots generators
 */

export const SITE_ORIGIN = 'https://nacosfuto.com.ng';

export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;
export const MAIN_WEBSITE_ID = `${SITE_ORIGIN}/#website`;

export const CANONICAL_SITE_NAME = 'NACOS FUTO';

export const ORGANIZATION_IDENTITY = {
  '@id': ORGANIZATION_ID,
  name: 'NACOS FUTO',
  legalName: 'National Association of Computing Students, Federal University of Technology, Owerri',
  alternateName: [
    'National Association of Computing Students (NACOS FUTO)',
    'National Association of Computing Students, Federal University of Technology, Owerri',
    'Nigeria Association of Computing Students, FUTO Chapter',
    'NACOS FUTO Chapter',
    'Department of Computer Science, Federal University of Technology, Owerri'
  ],
  description:
    'NACOS FUTO (National Association of Computing Students, Federal University of Technology, Owerri) is the official student association uniting computing and technology students at FUTO for academic excellence, software engineering development, leadership, and community innovation.',
  url: `${SITE_ORIGIN}/`,
  logo: `${SITE_ORIGIN}/favicon.png`,
  email: 'hello@nacosfuto.com.ng',
  telephone: '+2348069514271',
  address: {
    streetAddress:
      'Department of Computer Science, School of Information and Communication Technology (SICT), FUTO',
    addressLocality: 'Owerri',
    addressRegion: 'Imo State',
    postalCode: '460114',
    addressCountry: 'NG'
  },
  sameAs: [
    'https://www.instagram.com/nacosfuto',
    'https://twitter.com/nacosfuto',
    'https://www.linkedin.com/company/nigeria-association-of-computing-students-futo-chapter/'
  ]
};

export const PLATFORM_IDENTITIES = {
  website: {
    key: 'website',
    siteName: CANONICAL_SITE_NAME,
    platformName: 'NACOS FUTO',
    shortName: 'NACOS FUTO',
    basePath: '',
    url: `${SITE_ORIGIN}/`,
    description:
      'Official digital home of NACOS FUTO — the National Association of Computing Students, Federal University of Technology, Owerri. Empowering computing and technology students through academic resources, technical skill development, leadership, and community initiatives.',
    defaultImage:
      'https://res.cloudinary.com/a2mmcttn/image/upload/b_rgb:041801,c_pad,w_1200,h_630/v1788569314/nacos/general/full-logo-dark.png',
    defaultImageAlt: 'NACOS FUTO - National Association of Computing Students, FUTO',
    twitterHandle: '@nacosfuto',
    locale: 'en_NG'
  },
  electra: {
    key: 'electra',
    siteName: CANONICAL_SITE_NAME,
    platformName: 'Electra',
    shortName: 'Electra',
    basePath: '/electra',
    url: `${SITE_ORIGIN}/electra`,
    description:
      'Electra is the official electoral platform of NACOS FUTO supporting the Independent Student Electoral Commission (ISEC) for voter accreditation, candidate manifestos, transparent e-voting, and live election results.',
    defaultImage: `${SITE_ORIGIN}/electra/electra-logo.png`,
    defaultImageAlt: 'Electra | NACOS FUTO Elections Platform',
    twitterHandle: '@nacosfuto',
    locale: 'en_NG'
  },
  upskill: {
    key: 'upskill',
    siteName: CANONICAL_SITE_NAME,
    platformName: 'Upskill Hub',
    shortName: 'Upskill Hub',
    basePath: '/upskill-hub',
    url: `${SITE_ORIGIN}/upskill-hub`,
    description:
      'Upskill Hub by NACOS FUTO is an open learning and resource platform helping computing students at FUTO access free tech courses, hands-on workshops, and software engineering curricula.',
    defaultImage: `${SITE_ORIGIN}/upskill-hub/full-logo.png`,
    defaultImageAlt: 'Upskill Hub | NACOS FUTO Learning Platform',
    twitterHandle: '@nacosfuto',
    locale: 'en_NG'
  },
  portal: {
    key: 'portal',
    siteName: CANONICAL_SITE_NAME,
    platformName: 'NACOS FUTO Student Portal',
    shortName: 'Student Portal',
    basePath: '/portal',
    url: `${SITE_ORIGIN}/portal`,
    description:
      'Official NACOS FUTO Student Portal for computing students at Federal University of Technology, Owerri. Access course registration, departmental dues clearance, digital student ID cards, and semester results.',
    defaultImage:
      'https://res.cloudinary.com/a2mmcttn/image/upload/b_rgb:041801,c_pad,w_1200,h_630/v1788569314/nacos/general/full-logo-dark.png',
    defaultImageAlt: 'Student Portal | NACOS FUTO',
    twitterHandle: '@nacosfuto',
    locale: 'en_NG'
  }
};

export const ROBOTS_INDEX =
  'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
export const ROBOTS_NOINDEX_FOLLOW = 'noindex, follow';
export const ROBOTS_NOINDEX_PRIVATE = 'noindex, nofollow, noarchive';

const HACKATHON_OG_IMAGE =
  'https://res.cloudinary.com/a2mmcttn/image/upload/b_rgb:041801,c_pad,w_1200,h_630/v1795114029/nacos/general/the-agentic-build-logo-dark.png';

/**
 * Normalize a pathname so canonicals never drift due to trailing slashes or empty values.
 */
export function normalizePath(pathname = '/') {
  if (!pathname || pathname === '/') return '/';
  const clean = pathname.replace(/\/+$/, '');
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export function buildCanonicalUrl(path = '/') {
  const normalized = normalizePath(path);
  return normalized === '/' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${normalized}`;
}

// ----------------------------------------------------------------------------
// Route Inventories per Public Platform
// ----------------------------------------------------------------------------

export const WEBSITE_ROUTES = {
  '/': {
    title: 'NACOS FUTO | National Association of Computing Students',
    description:
      'Official digital home of NACOS FUTO — the National Association of Computing Students, Federal University of Technology, Owerri. Explore computing programs, student development, academic resources, events, news, Student Portal, Upskill Hub, and Electra.',
    keywords:
      'NACOS FUTO, National Association of Computing Students FUTO, Federal University of Technology Owerri, FUTO Computer Science, NACOS FUTO Student Portal, Upskill Hub NACOS FUTO, Electra NACOS FUTO',
    changefreq: 'daily',
    priority: '1.0',
    breadcrumbs: [{ name: 'NACOS FUTO', path: '/' }]
  },
  '/about': {
    title: 'About Us | NACOS FUTO',
    description:
      'Learn about the Nigeria Association of Computing Students, FUTO Chapter (NACOS FUTO) and the Department of Computer Science at the Federal University of Technology Owerri.',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' }
    ]
  },
  '/about/nacos-executives': {
    title: 'NACOS Executive Council | NACOS FUTO',
    description:
      'Meet the NACOS FUTO Executive Council driving student leadership, academic welfare, and technology innovation in the Department of Computer Science, FUTO.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
      { name: 'NACOS Executives', path: '/about/nacos-executives' }
    ]
  },
  '/about/administration': {
    title: 'Department Administration & Faculty | NACOS FUTO',
    description:
      'Meet the Head of Department, faculty professors, lecturers, and academic leaders guiding Computer Science education and research at FUTO.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
      { name: 'Administration', path: '/about/administration' }
    ]
  },
  '/about/anthems': {
    title: 'NACOS & FUTO Anthems | NACOS FUTO',
    description:
      'Official lyrics and heritage of the National Anthem, FUTO Anthem, and NACOS Anthem celebrated by computing students at FUTO.',
    changefreq: 'yearly',
    priority: '0.5',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
      { name: 'Anthems', path: '/about/anthems' }
    ]
  },
  '/about/calendar': {
    title: 'Academic Calendar & Schedule | NACOS FUTO',
    description:
      'View the official FUTO and Department of Computer Science academic calendar, semester resumption dates, lecture periods, and examination schedules.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
      { name: 'Academic Calendar', path: '/about/calendar' }
    ]
  },
  '/about/gallery': {
    title: 'Photo Gallery & Campus Memories | NACOS FUTO',
    description:
      'Explore the official photo gallery showcasing NACOS FUTO hackathons, tech conferences, SICT facilities, and student life at FUTO.',
    changefreq: 'weekly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
      { name: 'Gallery', path: '/about/gallery' }
    ]
  },
  '/about/alumni': {
    title: 'Alumni Network | NACOS FUTO',
    description:
      'Connect with FUTO Computer Science and NACOS FUTO alumni building technology products, research, and engineering leadership worldwide.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'About', path: '/about' },
      { name: 'Alumni Network', path: '/about/alumni' }
    ]
  },
  '/academics': {
    title: 'Academics & Curriculum | NACOS FUTO',
    description:
      'Explore the 5-year B.Tech Computer Science BMAS curriculum (100L–500L), 187 minimum credit units, 9-month SIWES scheme, 5.0 CGPA grading system, and course outlines at FUTO.',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Academics', path: '/academics' }
    ]
  },
  '/programs': {
    title: 'Academic Programs & Degree Tracks | NACOS FUTO',
    description:
      'B.Tech (5 years, 187 units), PGD, M.Sc, and Ph.D Computer Science tracks at FUTO covering AI, Cloud Computing, Cybersecurity, DBMS, IoT, Computer Networks, and Software Engineering.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Academic Programs', path: '/programs' }
    ]
  },
  '/admissions': {
    title: 'Admissions Gateway | NACOS FUTO',
    description:
      'Official admissions overview, UTME and Direct Entry requirements, and guidance for prospective Computer Science students at FUTO.',
    changefreq: 'weekly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Admissions', path: '/admissions' }
    ]
  },
  '/how-to-apply': {
    title: 'How to Apply for FUTO Computer Science | NACOS FUTO',
    description:
      'Step-by-step application instructions for UTME, Direct Entry, and postgraduate admission into FUTO Computer Science.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Admissions', path: '/admissions' },
      { name: 'How to Apply', path: '/how-to-apply' }
    ]
  },
  '/admission-requirements': {
    title: 'Admission Requirements | NACOS FUTO',
    description:
      'UTME (5 O-Level credits in Math, Physics, Chemistry/Computer Studies, Biology/Agric, and English in max 2 sittings) and Direct Entry (ND/HND Upper Credit, A-Level/JUPEB) requirements for FUTO Computer Science.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Admissions', path: '/admissions' },
      { name: 'Admission Requirements', path: '/admission-requirements' }
    ]
  },
  '/tuition-fees': {
    title: 'Tuition Fees & Departmental Dues Schedule | NACOS FUTO',
    description:
      'Guide to university tuition schedules, NACOS departmental dues, and student payment guidelines at FUTO Computer Science.',
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Admissions', path: '/admissions' },
      { name: 'Tuition & Fees', path: '/tuition-fees' }
    ]
  },
  '/news': {
    title: 'News, Announcements & Journal | NACOS FUTO',
    description:
      'Read official news, announcements, research updates, and student stories from NACOS FUTO and the Department of Computer Science.',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'News', path: '/news' }
    ]
  },
  '/events': {
    title: 'Events, Conferences & Tech Week | NACOS FUTO',
    description:
      'Discover upcoming NACOS FUTO events, coding bootcamps, annual tech week, seminars, and departmental conferences.',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Events', path: '/events' }
    ]
  },
  '/resources': {
    title: 'Academic Resources, Lecture Notes & Past Questions | NACOS FUTO',
    description:
      'Browse verified FUTO Computer Science lecture notes, course handouts, syllabi, and past examination questions from 100L to 500L.',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Resources', path: '/resources' }
    ]
  },
  '/research': {
    title: 'Computing Research & Innovation | NACOS FUTO',
    description:
      'Explore faculty and student research areas across Artificial Intelligence, Cybersecurity, Software Engineering, and Distributed Systems at FUTO.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Research', path: '/research' }
    ]
  },
  '/campus-clubs': {
    title: 'Campus Tech Clubs & Developer Communities | NACOS FUTO',
    description:
      'Join student tech clubs and developer communities at FUTO Computer Science, including engineering guilds and innovation circles.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Campus Clubs', path: '/campus-clubs' }
    ]
  },
  '/spiritual-life': {
    title: 'Spiritual Life & Campus Fellowships | NACOS FUTO',
    description:
      'Explore recognized campus fellowships and spiritual support communities connected with students at FUTO.',
    changefreq: 'monthly',
    priority: '0.6',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Spiritual Life', path: '/spiritual-life' }
    ]
  },
  '/yellow-pages': {
    title: 'NACOS Yellow Pages | Student Tech & Business Directory',
    description:
      'Official NACOS FUTO Yellow Pages directory of verified student-led tech startups, software developers, designers, and campus businesses.',
    changefreq: 'daily',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Yellow Pages', path: '/yellow-pages' }
    ]
  },
  '/students': {
    title: 'Student Life & Campus Experience | NACOS FUTO',
    description:
      'Discover student life, peer mentorship, campus clubs, wellness support, and community culture at NACOS FUTO.',
    changefreq: 'weekly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Student Life', path: '/students' }
    ]
  },
  '/campus-tour': {
    title: 'Campus Tour & SICT Facilities | NACOS FUTO',
    description:
      'Take a virtual tour of the Department of Computer Science, SICT Complex, laboratories, and lecture halls at FUTO.',
    changefreq: 'monthly',
    priority: '0.6',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Campus Tour', path: '/campus-tour' }
    ]
  },
  '/health-services': {
    title: 'Health Services & Student Wellness | NACOS FUTO',
    description:
      'University medical centre contacts, student wellness guidance, and campus health support resources at FUTO.',
    changefreq: 'monthly',
    priority: '0.6',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Health Services', path: '/health-services' }
    ]
  },
  '/contact': {
    title: 'Contact NACOS FUTO | Secretariat & Department Office',
    description:
      'Contact the NACOS FUTO Secretariat and Department of Computer Science office at SICT, FUTO Owerri via email, phone, or inquiry form.',
    changefreq: 'monthly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Contact', path: '/contact' }
    ]
  },
  '/faqs': {
    title: 'Frequently Asked Questions (FAQs) | NACOS FUTO',
    description:
      'Find answers to common questions about NACOS FUTO portal access, departmental dues, course registration, and student services.',
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'FAQs', path: '/faqs' }
    ]
  },
  '/report-emergency': {
    title: 'Report an Issue or Student Concern | NACOS FUTO',
    description:
      'Submit academic complaints, facility issues, or urgent student welfare reports directly to the NACOS FUTO Secretariat.',
    changefreq: 'monthly',
    priority: '0.5',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Report an Issue', path: '/report-emergency' }
    ]
  },
  '/hackathons/the-agentic-build': {
    title: 'The Agentic Build 2026 | NACOS FUTO Grand Hackathon',
    description:
      'Official Hackathon organized by the Department of Computer Science & Office of the Director of ICT, NACOS FUTO. Build any product idea using AI tools and standard SDLC.',
    keywords:
      'The Agentic Build, NACOS FUTO Hackathon, FUTO Hackathon 2026, AI Hackathon Nigeria, Department of Computer Science FUTO',
    image: HACKATHON_OG_IMAGE,
    imageAlt: 'The Agentic Build 2026 - NACOS FUTO Grand Hackathon',
    ogSiteName: 'NACOS FUTO',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Events', path: '/events' },
      { name: 'The Agentic Build', path: '/hackathons/the-agentic-build' }
    ]
  },
  '/hackathons/the-agentic-build/apply': {
    title: 'Register for The Agentic Build 2026 | NACOS FUTO',
    description:
      'Apply solo or as a team of up to 5 members for The Agentic Build 2026 Hackathon by NACOS FUTO.',
    image: HACKATHON_OG_IMAGE,
    imageAlt: 'Apply for The Agentic Build 2026 - NACOS FUTO Hackathon',
    changefreq: 'weekly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'The Agentic Build', path: '/hackathons/the-agentic-build' },
      { name: 'Apply', path: '/hackathons/the-agentic-build/apply' }
    ]
  },
  '/careers': {
    title: 'Careers & Departmental Opportunities | NACOS FUTO',
    description:
      'Explore departmental roles, academic openings, and university-wide career opportunities connected with FUTO Computer Science and NACOS FUTO.',
    changefreq: 'monthly',
    priority: '0.5',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Careers', path: '/careers' }
    ]
  },
  '/privacy-policy': {
    title: 'Privacy Policy (NDPA 2023) | NACOS FUTO',
    description:
      'Privacy Policy for the NACOS FUTO website, Student Portal, Upskill Hub, and Electra platform explaining how personal data is collected, used, and protected under the Nigeria Data Protection Act (NDPA) 2023.',
    changefreq: 'yearly',
    priority: '0.4',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Privacy Policy', path: '/privacy-policy' }
    ]
  },
  '/terms-of-service': {
    title: 'Terms of Service | NACOS FUTO',
    description:
      'Terms of Service governing access to the NACOS FUTO website, Student Portal, Upskill Hub, Electra e-voting platform, departmental dues, and academic resources.',
    changefreq: 'yearly',
    priority: '0.4',
    breadcrumbs: [
      { name: 'Home', path: '/' },
      { name: 'Terms of Service', path: '/terms-of-service' }
    ]
  }
};

export const WEBSITE_ALIAS_CANONICALS = {
  '/administration': '/about/administration',
  '/clubs': '/campus-clubs',
  '/medical-services': '/health-services',
  '/calendar': '/about/calendar',
  '/privacy': '/privacy-policy',
  '/terms': '/terms-of-service',
  '/hackathons': '/hackathons/the-agentic-build',
  '/hackathons/agentic-build': '/hackathons/the-agentic-build',
  '/hackathons/agentic-build/apply': '/hackathons/the-agentic-build/apply',
  '/hackathons/BuildXNACOS': '/hackathons/the-agentic-build',
  '/hackathons/BuildXNACOS/apply': '/hackathons/the-agentic-build/apply'
};

export const WEBSITE_PLACEHOLDER_PATHS = new Set([
  '/admission-portal',
  '/student-research',
  '/collaboration',
  '/research-facilities',
  '/research-grants',
  '/student-handbook',
  '/guidance-counselling',
  '/safety-alerts'
]);

export const ELECTRA_ROUTES = {
  '/electra': {
    title: 'Electra | NACOS FUTO Elections',
    description:
      'Electra is the official electoral platform of NACOS FUTO supporting the Independent Student Electoral Commission (ISEC). Complete voter accreditation, inspect certified candidates and manifestos, cast encrypted ballots, and view live election results.',
    keywords:
      'Electra NACOS FUTO, NACOS FUTO Elections, NACOS FUTO Electoral, NACOS ISEC, FUTO Computer Science Election, Online Student Voting',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'Electra', path: '/electra' }
    ]
  },
  '/electra/accreditation': {
    title: 'Voter Accreditation | NACOS FUTO Electoral',
    description:
      'Verify your FUTO Computer Science registration number and email to obtain your official voter accreditation for NACOS FUTO elections on Electra.',
    changefreq: 'daily',
    priority: '0.8',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'Accreditation', path: '/electra/accreditation' }
    ]
  },
  '/electra/contestants': {
    title: 'Certified Election Candidates | NACOS FUTO Electoral',
    description:
      'View all NACOS ISEC-certified candidates contesting for executive offices in the NACOS FUTO elections.',
    changefreq: 'daily',
    priority: '0.8',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'Candidates', path: '/electra/contestants' }
    ]
  },
  '/electra/manifestos': {
    title: 'Candidate Manifestos & Agendas | NACOS FUTO Electoral',
    description:
      'Read campaign manifestos, policy pillars, and official statements from certified NACOS FUTO election candidates.',
    changefreq: 'daily',
    priority: '0.8',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'Manifestos', path: '/electra/manifestos' }
    ]
  },
  '/electra/results': {
    title: 'Live Election Results & Turnout | NACOS FUTO Electoral',
    description:
      'Track real-time, authoritative vote tallies and voter turnout across all executive positions in NACOS FUTO elections.',
    changefreq: 'hourly',
    priority: '0.9',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'Live Results', path: '/electra/results' }
    ]
  },
  '/electra/guidelines': {
    title: 'How to Vote Online & Electoral Guidelines | NACOS FUTO Electoral',
    description:
      'Step-by-step online voting instructions, accreditation requirements, and NACOS ISEC electoral guidelines.',
    changefreq: 'weekly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'How to Vote', path: '/electra/guidelines' }
    ]
  },
  '/electra/where-to-vote': {
    title: 'In-Person Polling Stations & Voting Guide | NACOS FUTO Electoral',
    description:
      'Find physical polling desk locations, valid student ID requirements, and in-person voting procedures at FUTO Computer Science.',
    changefreq: 'weekly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'Where to Vote', path: '/electra/where-to-vote' }
    ]
  },
  '/electra/news-and-press': {
    title: 'Electoral News & Press Releases | NACOS FUTO Electoral',
    description:
      'Official press releases, polling notices, and announcements issued by the NACOS FUTO Independent Student Electoral Commission (ISEC).',
    changefreq: 'daily',
    priority: '0.8',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Electoral', path: '/electra' },
      { name: 'News & Press Releases', path: '/electra/news-and-press' }
    ]
  }
};

export const ELECTRA_ALIAS_CANONICALS = {
  '/electra/candidates': '/electra/contestants',
  '/electra/how-to-vote': '/electra/guidelines',
  '/electra/in-person-voting': '/electra/where-to-vote',
  '/electra/news': '/electra/news-and-press',
  '/electra/accredit': '/electra/accreditation',
  '/electra/ballot': '/electra/vote'
};

export const Electra_ROUTES = ELECTRA_ROUTES;
export const Electra_ALIAS_CANONICALS = ELECTRA_ALIAS_CANONICALS;

export const UPSKILL_ROUTES = {
  '/upskill-hub': {
    title: 'Upskill Hub | NACOS FUTO',
    description:
      'Learn, build, and develop practical software engineering, AI, cloud, and product design skills with free community-driven courses and workshops on Upskill Hub by NACOS FUTO.',
    keywords:
      'Upskill Hub NACOS FUTO, NACOS FUTO Upskill, Free Tech Courses FUTO, Software Engineering Courses Nigeria, Coding Workshops FUTO',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'Upskill Hub', path: '/upskill-hub' }
    ]
  },
  '/upskill-hub/courses': {
    title: 'Free Tech Courses & Learning Tracks | NACOS FUTO Upskill',
    description:
      'Browse free, self-paced courses and roadmaps in Web Development, Python, Artificial Intelligence, Backend Engineering, and Data Science on NACOS FUTO Upskill.',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Upskill', path: '/upskill-hub' },
      { name: 'Courses', path: '/upskill-hub/courses' }
    ]
  },
  '/upskill-hub/workshops': {
    title: 'Live Coding Workshops & Bootcamps | NACOS FUTO Upskill',
    description:
      'Join live engineering workshops, mentor office hours, and technical bootcamps hosted by NACOS FUTO Upskill.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Upskill', path: '/upskill-hub' },
      { name: 'Workshops', path: '/upskill-hub/workshops' }
    ]
  },
  '/upskill-hub/resources': {
    title: 'Tech Curricula & Academic Resources | NACOS FUTO Upskill',
    description:
      'Access curated lecture notes, developer guides, and Computer Science study materials on NACOS FUTO Upskill.',
    changefreq: 'weekly',
    priority: '0.8',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Upskill', path: '/upskill-hub' },
      { name: 'Resources', path: '/upskill-hub/resources' }
    ]
  }
};

export const PORTAL_ROUTES = {
  '/portal': {
    title: 'Student Portal | NACOS FUTO',
    description:
      'Official NACOS FUTO Student Portal for computing students at Federal University of Technology, Owerri. Sign in to register courses, pay departmental dues, generate digital student ID cards, and check semester results.',
    keywords:
      'Student Portal NACOS FUTO, NACOS FUTO Student Portal, FUTO Computer Science Portal, NACOS Dues Payment, Digital Student ID Card FUTO',
    changefreq: 'daily',
    priority: '0.9',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'Student Portal', path: '/portal' }
    ]
  },
  '/portal/register': {
    title: 'Student Account Registration | NACOS FUTO Student Portal',
    description:
      'Verify your FUTO registration number and create your official NACOS FUTO Student Portal account.',
    changefreq: 'monthly',
    priority: '0.7',
    breadcrumbs: [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Student Portal', path: '/portal' },
      { name: 'Register', path: '/portal/register' }
    ]
  }
};

// ----------------------------------------------------------------------------
// JSON-LD Structured Data Builders
// ----------------------------------------------------------------------------

export function buildOrganizationSchema() {
  return {
    '@type': ['Organization', 'EducationalOrganization'],
    '@id': ORGANIZATION_ID,
    name: ORGANIZATION_IDENTITY.name,
    legalName: ORGANIZATION_IDENTITY.legalName,
    alternateName: ORGANIZATION_IDENTITY.alternateName,
    description: ORGANIZATION_IDENTITY.description,
    url: ORGANIZATION_IDENTITY.url,
    logo: {
      '@type': 'ImageObject',
      url: ORGANIZATION_IDENTITY.logo,
      width: 512,
      height: 512
    },
    address: {
      '@type': 'PostalAddress',
      ...ORGANIZATION_IDENTITY.address
    },
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: ORGANIZATION_IDENTITY.telephone,
      contactType: 'Secretariat & Student Support',
      email: ORGANIZATION_IDENTITY.email,
      availableLanguage: ['English']
    },
    sameAs: ORGANIZATION_IDENTITY.sameAs
  };
}

export function buildMainWebsiteSchema() {
  return {
    '@type': 'WebSite',
    '@id': MAIN_WEBSITE_ID,
    url: `${SITE_ORIGIN}/`,
    name: 'NACOS FUTO',
    alternateName: [
      'National Association of Computing Students, Federal University of Technology, Owerri',
      'National Association of Computing Students (NACOS FUTO)',
      'Nigeria Association of Computing Students, FUTO Chapter'
    ],
    description: PLATFORM_IDENTITIES.website.description,
    publisher: {
      '@id': ORGANIZATION_ID
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${SITE_ORIGIN}/resources?search={search_term_string}`
      },
      'query-input': 'required name=search_term_string'
    },
    inLanguage: 'en-NG'
  };
}

export function buildBreadcrumbSchema(breadcrumbs = [], pageUrl) {
  if (!Array.isArray(breadcrumbs) || breadcrumbs.length === 0) return null;
  return {
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl}#breadcrumb`,
    itemListElement: breadcrumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: buildCanonicalUrl(crumb.path)
    }))
  };
}

export function buildWebPageSchema({ title, description, canonicalUrl, siteName }) {
  return {
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: title,
    description,
    isPartOf: {
      '@id': MAIN_WEBSITE_ID
    },
    about: {
      '@id': ORGANIZATION_ID
    },
    inLanguage: 'en-NG',
    ...(siteName ? { headline: title } : {})
  };
}

export function buildPlatformAppSchema(platformKey, applicationCategory) {
  const platform = PLATFORM_IDENTITIES[platformKey];
  if (!platform) return null;
  const appName = platform.platformName || platform.siteName;
  return {
    '@type': 'WebApplication',
    '@id': `${platform.url}#application`,
    name: appName,
    alternateName: platform.shortName && platform.shortName !== appName ? [platform.shortName] : undefined,
    url: platform.url,
    applicationCategory,
    operatingSystem: 'All',
    browserRequirements: 'Requires JavaScript and a modern web browser.',
    description: platform.description,
    isPartOf: {
      '@id': MAIN_WEBSITE_ID
    },
    provider: {
      '@id': ORGANIZATION_ID
    }
  };
}

export function buildEventSchema(eventData) {
  if (!eventData) return null;
  return {
    '@type': 'Event',
    name: eventData.name,
    description: eventData.description,
    image: eventData.image ? [eventData.image] : undefined,
    startDate: eventData.startDate,
    endDate: eventData.endDate,
    eventAttendanceMode: 'https://schema.org/MixedEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      '@type': 'Place',
      name: eventData.locationName || 'Department of Computer Science, Federal University of Technology Owerri (FUTO)',
      address: {
        '@type': 'PostalAddress',
        addressLocality: 'Owerri',
        addressRegion: 'Imo State',
        addressCountry: 'NG'
      }
    },
    organizer: {
      '@id': ORGANIZATION_ID
    }
  };
}

export function buildNewsArticleSchema(article, canonicalUrl) {
  if (!article) return null;
  return {
    '@type': 'NewsArticle',
    '@id': `${canonicalUrl}#article`,
    headline: article.title,
    description: article.summary || article.excerpt || article.description,
    image: article.cover_image_url || article.image ? [article.cover_image_url || article.image] : undefined,
    datePublished: article.published_at || article.date || article.created_at || undefined,
    dateModified: article.updated_at || article.published_at || article.date || undefined,
    author: {
      '@type': 'Person',
      name: article.author || 'NACOS FUTO Press'
    },
    publisher: {
      '@id': ORGANIZATION_ID
    },
    mainEntityOfPage: {
      '@id': `${canonicalUrl}#webpage`
    }
  };
}

export function buildCourseSchema(course, canonicalUrl) {
  if (!course) return null;
  return {
    '@type': 'Course',
    '@id': `${canonicalUrl}#course`,
    name: course.title,
    description: course.description,
    provider: {
      '@type': 'EducationalOrganization',
      name: PLATFORM_IDENTITIES.upskill.platformName,
      url: PLATFORM_IDENTITIES.upskill.url,
      parentOrganization: {
        '@id': ORGANIZATION_ID
      }
    },
    isAccessibleForFree: true,
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'NGN',
      category: 'Free'
    }
  };
}

function wrapGraph(nodes) {
  const cleanNodes = nodes.filter(Boolean);
  if (cleanNodes.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@graph': cleanNodes
  };
}

// ----------------------------------------------------------------------------
// Per-Platform SEO Resolution
// ----------------------------------------------------------------------------

export function resolveWebsiteSeo(rawPath = '/', dynamic = {}) {
  const path = normalizePath(rawPath);
  const platform = PLATFORM_IDENTITIES.website;

  // Private / Admin gateway / Verification routes
  if (
    path.startsWith('/verify/id') ||
    path.startsWith('/admin-hub') ||
    path.startsWith('/admin-portal') ||
    path.startsWith('/admin-gateway')
  ) {
    const isVerify = path.startsWith('/verify/id');
    return {
      title: isVerify
        ? 'Student ID Verification | NACOS FUTO'
        : 'Administrative Control Center | NACOS FUTO',
      description: isVerify
        ? 'Official NACOS FUTO student credential verification portal.'
        : 'Restricted administrative gateway for NACOS FUTO platforms.',
      canonicalUrl: buildCanonicalUrl(path),
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_NOINDEX_PRIVATE,
      structuredData: null
    };
  }

  // Thin placeholder pages -> noindex, follow
  if (WEBSITE_PLACEHOLDER_PATHS.has(path)) {
    const label = path
      .replace(/^\//, '')
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
    const canonicalUrl = buildCanonicalUrl(path);
    return {
      title: `${label} | NACOS FUTO`,
      description: `${label} information page on the official NACOS FUTO website.`,
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_NOINDEX_FOLLOW,
      structuredData: null
    };
  }

  // Dynamic News Article Route
  if (path.startsWith('/news/')) {
    const canonicalSlug = path.replace(/^\/news\/article\//, '/news/');
    const canonicalUrl = buildCanonicalUrl(canonicalSlug);
    const article = dynamic.article;
    const title = article?.title
      ? `${article.title} | News - NACOS FUTO`
      : 'News Article | NACOS FUTO';
    const description =
      article?.summary ||
      article?.excerpt ||
      'Read official news, research updates, and departmental announcements from NACOS FUTO.';
    const image = article?.cover_image_url || article?.image || platform.defaultImage;
    const breadcrumbs = [
      { name: 'Home', path: '/' },
      { name: 'News', path: '/news' },
      { name: article?.title || 'Article', path: canonicalSlug }
    ];

    return {
      title,
      description,
      canonicalUrl,
      ogType: 'article',
      ogSiteName: platform.siteName,
      image,
      imageAlt: article?.title || platform.defaultImageAlt,
      robots: dynamic.notFound ? ROBOTS_NOINDEX_FOLLOW : ROBOTS_INDEX,
      structuredData: wrapGraph([
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(breadcrumbs, canonicalUrl),
        article ? buildNewsArticleSchema(article, canonicalUrl) : null
      ])
    };
  }

  // Dynamic Resource Preview Route
  if (path.startsWith('/resources/preview/') || /^\/resources\/[^/]+\/preview$/.test(path)) {
    const idMatch =
      path.match(/^\/resources\/preview\/([^/]+)$/) ||
      path.match(/^\/resources\/([^/]+)\/preview$/);
    const canonicalPath = idMatch ? `/resources/preview/${idMatch[1]}` : path;
    const canonicalUrl = buildCanonicalUrl(canonicalPath);
    const resource = dynamic.resource;
    const resLabel = resource
      ? [resource.course_code, resource.title].filter(Boolean).join(' - ')
      : 'Academic Resource Preview';
    const title = `${resLabel} | Resources - NACOS FUTO`;
    const description =
      resource?.description ||
      'Preview verified Computer Science lecture notes, handouts, and past examination questions from NACOS FUTO.';
    const breadcrumbs = [
      { name: 'Home', path: '/' },
      { name: 'Resources', path: '/resources' },
      { name: resource?.title || 'Preview', path: canonicalPath }
    ];

    return {
      title,
      description,
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: dynamic.notFound ? ROBOTS_NOINDEX_FOLLOW : ROBOTS_INDEX,
      structuredData: wrapGraph([
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(breadcrumbs, canonicalUrl)
      ])
    };
  }

  // Dynamic Resource Level / Semester Folder Routes: /resources/:levelSlug(/:semesterSlug)
  const resourceFolderMatch = path.match(/^\/resources\/([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/i);
  if (resourceFolderMatch && resourceFolderMatch[1].toLowerCase() !== 'preview') {
    const [, rawLevel, rawSemester] = resourceFolderMatch;
    const formatSlugLabel = (slug) =>
      decodeURIComponent(slug)
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (char) => char.toUpperCase());
    const levelLabel = formatSlugLabel(rawLevel);
    const semesterLabel = rawSemester ? formatSlugLabel(rawSemester) : null;
    const canonicalUrl = buildCanonicalUrl(path);
    const title = semesterLabel
      ? `${levelLabel} ${semesterLabel} Resources | NACOS FUTO`
      : `${levelLabel} Academic Resources | NACOS FUTO`;
    const description = semesterLabel
      ? `Browse verified FUTO Computer Science ${levelLabel} ${semesterLabel} lecture notes, course handouts, and past examination questions on NACOS FUTO.`
      : `Browse verified FUTO Computer Science ${levelLabel} lecture notes, course handouts, syllabi, and past examination questions on NACOS FUTO.`;
    const breadcrumbs = [
      { name: 'Home', path: '/' },
      { name: 'Resources', path: '/resources' },
      { name: levelLabel, path: `/resources/${rawLevel}` },
      ...(semesterLabel ? [{ name: semesterLabel, path }] : [])
    ];

    return {
      title,
      description,
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_INDEX,
      structuredData: wrapGraph([
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(breadcrumbs, canonicalUrl)
      ])
    };
  }

  // Canonical alias resolution
  const canonicalPath = WEBSITE_ALIAS_CANONICALS[path] || path;
  const entry = WEBSITE_ROUTES[canonicalPath];

  if (!entry) {
    // 404 or unmapped path
    return {
      title: 'Page Not Found | NACOS FUTO',
      description:
        'The requested page could not be found on the official NACOS FUTO website.',
      canonicalUrl: buildCanonicalUrl(path),
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_NOINDEX_FOLLOW,
      structuredData: null
    };
  }

  const canonicalUrl = buildCanonicalUrl(canonicalPath);
  const title = entry.title;
  const description = entry.description;
  const image = entry.image || platform.defaultImage;
  const imageAlt = entry.imageAlt || platform.defaultImageAlt;

  const nodes = [
    canonicalPath === '/' ? buildOrganizationSchema() : null,
    canonicalPath === '/' ? buildMainWebsiteSchema() : null,
    buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
    buildBreadcrumbSchema(entry.breadcrumbs, canonicalUrl)
  ];

  if (canonicalPath === '/hackathons/the-agentic-build') {
    nodes.push(
      buildEventSchema({
        name: 'The Agentic Build 2026 | NACOS FUTO Grand Hackathon',
        description,
        image,
        startDate: '2026-12-11T09:00:00+01:00',
        endDate: '2026-12-11T23:59:59+01:00'
      })
    );
  }

  return {
    title,
    description,
    keywords: entry.keywords,
    canonicalUrl,
    ogType: 'website',
    ogSiteName: entry.ogSiteName || platform.siteName,
    image,
    imageAlt,
    robots: ROBOTS_INDEX,
    structuredData: wrapGraph(nodes)
  };
}

export function resolveElectraSeo(rawPath = '/electra', dynamic = {}) {
  const normalized = normalizePath(rawPath);
  const fullPath =
    normalized === '/' || !normalized.startsWith('/electra')
      ? normalized === '/'
        ? '/electra'
        : `/electra${normalized}`
      : normalized;

  const platform = PLATFORM_IDENTITIES.electra;

  // Handle /electra/accreditation/:stepId -> canonical /electra/accreditation
  let canonicalPath = ELECTRA_ALIAS_CANONICALS[fullPath] || fullPath;
  if (canonicalPath.startsWith('/electra/accreditation/')) {
    canonicalPath = '/electra/accreditation';
  }
  if (canonicalPath.startsWith('/electra/accredit/')) {
    canonicalPath = '/electra/accreditation';
  }

  // Voting ballot terminal requires voter accreditation session -> noindex, follow
  if (canonicalPath === '/electra/vote') {
    const canonicalUrl = buildCanonicalUrl('/electra/vote');
    const title = dynamic.election?.title
      ? `Cast Ballot - ${dynamic.election.title} | NACOS FUTO Electoral`
      : 'Cast Your Ballot | NACOS FUTO Electoral';
    const description =
      'Secure electronic ballot terminal for accredited NACOS FUTO voters on Electra.';
    return {
      title,
      description,
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_NOINDEX_FOLLOW,
      structuredData: wrapGraph([
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(
          [
            { name: 'NACOS FUTO', path: '/' },
            { name: 'NACOS FUTO Electoral', path: '/electra' },
            { name: 'Vote', path: '/electra/vote' }
          ],
          canonicalUrl
        )
      ])
    };
  }

  const entry = Electra_ROUTES[canonicalPath] || Electra_ROUTES['/electra'];
  const canonicalUrl = buildCanonicalUrl(
    Electra_ROUTES[canonicalPath] ? canonicalPath : '/electra'
  );

  // Enrich title dynamically if active election exists
  let title = entry.title;
  let description = entry.description;
  if (dynamic.election?.title && canonicalPath === '/electra') {
    title = `Electra | ${dynamic.election.title} - NACOS FUTO`;
  } else if (dynamic.election?.title && canonicalPath === '/electra/results') {
    title = `Live Results - ${dynamic.election.title} | NACOS FUTO Electoral`;
  } else if (dynamic.election?.title && canonicalPath === '/electra/contestants') {
    title = `Certified Candidates - ${dynamic.election.title} | NACOS FUTO Electoral`;
  }

  const nodes = [
    canonicalPath === '/electra' ? buildPlatformAppSchema('electra', 'GovernmentApplication') : null,
    buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
    buildBreadcrumbSchema(entry.breadcrumbs, canonicalUrl)
  ];

  return {
    title,
    description,
    keywords: entry.keywords,
    canonicalUrl,
    ogType: 'website',
    ogSiteName: platform.siteName,
    image: platform.defaultImage,
    imageAlt: platform.defaultImageAlt,
    robots: ROBOTS_INDEX,
    structuredData: wrapGraph(nodes)
  };
}

export function resolveUpskillSeo(rawPath = '/upskill-hub', dynamic = {}) {
  const normalized = normalizePath(rawPath);
  const fullPath =
    normalized === '/' || !normalized.startsWith('/upskill-hub')
      ? normalized === '/'
        ? '/upskill-hub'
        : `/upskill-hub${normalized}`
      : normalized;

  const platform = PLATFORM_IDENTITIES.upskill;

  // Private / Authenticated / Admin routes inside Upskill Hub
  const privatePrefixes = [
    '/upskill-hub/my-learning',
    '/upskill-hub/my-courses',
    '/upskill-hub/my-workshops',
    '/upskill-hub/profile',
    '/upskill-hub/create-course',
    '/upskill-hub/forgot-password',
    '/upskill-hub/instructor',
    '/upskill-hub/admin'
  ];

  const isLearnRoute = /^\/upskill-hub\/courses\/[^/]+\/learn$/.test(fullPath);
  if (isLearnRoute || privatePrefixes.some((p) => fullPath === p || fullPath.startsWith(`${p}/`))) {
    return {
      title: fullPath.startsWith('/upskill-hub/admin')
        ? 'Upskill Hub Admin | NACOS FUTO Upskill'
        : 'Learning Workspace | NACOS FUTO Upskill',
      description: 'Private learning and administration workspace on NACOS FUTO Upskill.',
      canonicalUrl: buildCanonicalUrl(fullPath),
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_NOINDEX_PRIVATE,
      structuredData: null
    };
  }

  // Auth entry routes (noindex, follow so search prioritizes public catalog/landing)
  if (fullPath === '/upskill-hub/login' || fullPath === '/upskill-hub/sign-up') {
    const isLogin = fullPath.endsWith('/login');
    const canonicalUrl = buildCanonicalUrl(fullPath);
    return {
      title: isLogin
        ? 'Sign In | NACOS FUTO Upskill'
        : 'Create Learner Account | NACOS FUTO Upskill',
      description: isLogin
        ? 'Sign in to NACOS FUTO Upskill to continue your courses and workshops.'
        : 'Create a free account on NACOS FUTO Upskill to enroll in tech courses and workshops.',
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_NOINDEX_FOLLOW,
      structuredData: null
    };
  }

  // Dynamic Course Preview Route: /upskill-hub/courses/:id or /upskill-hub/courses/:id/preview
  const courseMatch = fullPath.match(/^\/upskill-hub\/courses\/([^/]+)(?:\/preview)?$/);
  if (courseMatch) {
    const canonicalPath = `/upskill-hub/courses/${courseMatch[1]}`;
    const canonicalUrl = buildCanonicalUrl(canonicalPath);
    const course = dynamic.course;
    const title = course?.title
      ? `${course.title} | NACOS FUTO Upskill`
      : 'Course Overview | NACOS FUTO Upskill';
    const description =
      course?.description ||
      'Explore curriculum modules, prerequisites, and hands-on projects for this free course on NACOS FUTO Upskill.';
    const image = course?.thumbnail || platform.defaultImage;
    const breadcrumbs = [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Upskill', path: '/upskill-hub' },
      { name: 'Courses', path: '/upskill-hub/courses' },
      { name: course?.title || 'Course', path: canonicalPath }
    ];

    return {
      title,
      description,
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image,
      imageAlt: course?.title || platform.defaultImageAlt,
      robots: ROBOTS_INDEX,
      structuredData: wrapGraph([
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(breadcrumbs, canonicalUrl),
        course ? buildCourseSchema(course, canonicalUrl) : null
      ])
    };
  }

  // Dynamic Instructor Profile Route: /upskill-hub/instructors/:id
  const instMatch = fullPath.match(/^\/upskill-hub\/instructors\/([^/]+)$/);
  if (instMatch) {
    const canonicalUrl = buildCanonicalUrl(fullPath);
    const instructor = dynamic.instructor;
    const fallbackName = decodeURIComponent(instMatch[1])
      .replace(/-/g, ' ')
      .replace(/\b\w/g, (l) => l.toUpperCase());
    const name = instructor?.name || fallbackName;
    const title = `${name} - Instructor | NACOS FUTO Upskill`;
    const description =
      instructor?.bio ||
      `Explore courses and technical curricula taught by ${name} on NACOS FUTO Upskill.`;
    const breadcrumbs = [
      { name: 'NACOS FUTO', path: '/' },
      { name: 'NACOS FUTO Upskill', path: '/upskill-hub' },
      { name: name, path: fullPath }
    ];

    return {
      title,
      description,
      canonicalUrl,
      ogType: 'profile',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: `${name} - NACOS FUTO Upskill Instructor`,
      robots: ROBOTS_INDEX,
      structuredData: wrapGraph([
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(breadcrumbs, canonicalUrl),
        {
          '@type': 'Person',
          name,
          description,
          url: canonicalUrl
        }
      ])
    };
  }

  const entry = UPSKILL_ROUTES[fullPath] || UPSKILL_ROUTES['/upskill-hub'];
  const canonicalUrl = buildCanonicalUrl(UPSKILL_ROUTES[fullPath] ? fullPath : '/upskill-hub');
  const title = entry.title;
  const description = entry.description;

  const nodes = [
    fullPath === '/upskill-hub'
      ? {
          '@type': 'EducationalOccupationalProgram',
          '@id': `${platform.url}#program`,
          name: platform.platformName,
          alternateName: ['NACOS FUTO Upskill', 'NACOS FUTO Upskill Hub'],
          url: platform.url,
          description: platform.description,
          educationalProgramMode: 'online',
          provider: {
            '@id': ORGANIZATION_ID
          },
          isPartOf: {
            '@id': MAIN_WEBSITE_ID
          },
          offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'NGN'
          }
        }
      : null,
    buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
    buildBreadcrumbSchema(entry.breadcrumbs, canonicalUrl)
  ];

  return {
    title,
    description,
    keywords: entry.keywords,
    canonicalUrl,
    ogType: 'website',
    ogSiteName: platform.siteName,
    image: platform.defaultImage,
    imageAlt: platform.defaultImageAlt,
    robots: ROBOTS_INDEX,
    structuredData: wrapGraph(nodes)
  };
}

export function resolvePortalSeo(rawPath = '/portal') {
  const normalized = normalizePath(rawPath);
  const fullPath =
    normalized === '/' || !normalized.startsWith('/portal')
      ? normalized === '/'
        ? '/portal'
        : `/portal${normalized}`
      : normalized;

  const platform = PLATFORM_IDENTITIES.portal;

  // Canonicalize /portal/login to /portal
  const canonicalPath = fullPath === '/portal/login' ? '/portal' : fullPath;

  if (canonicalPath === '/portal' || canonicalPath === '/portal/register') {
    const entry = PORTAL_ROUTES[canonicalPath];
    const canonicalUrl = buildCanonicalUrl(canonicalPath);
    const title = entry.title;
    const description = entry.description;

    return {
      title,
      description,
      keywords: entry.keywords,
      canonicalUrl,
      ogType: 'website',
      ogSiteName: platform.siteName,
      image: platform.defaultImage,
      imageAlt: platform.defaultImageAlt,
      robots: ROBOTS_INDEX,
      structuredData: wrapGraph([
        canonicalPath === '/portal'
          ? buildPlatformAppSchema('portal', 'EducationalApplication')
          : null,
        buildWebPageSchema({ title, description, canonicalUrl, siteName: platform.siteName }),
        buildBreadcrumbSchema(entry.breadcrumbs, canonicalUrl)
      ])
    };
  }

  // All authenticated, payment, verification, receipt, and admin-hub routes in Portal MUST NOT be indexed
  const privateTitles = {
    '/portal/forgot-password': 'Reset Password | NACOS FUTO Student Portal',
    '/portal/dashboard': 'Student Dashboard | NACOS FUTO Student Portal',
    '/portal/events': 'Portal Events | NACOS FUTO Student Portal',
    '/portal/notices': 'Departmental Bulletins | NACOS FUTO Student Portal',
    '/portal/bulletin': 'Departmental Bulletins | NACOS FUTO Student Portal',
    '/portal/results': 'Academic Results & CGPA | NACOS FUTO Student Portal',
    '/portal/dues': 'Departmental Dues & Clearance | NACOS FUTO Student Portal',
    '/portal/courses': 'Course Registration | NACOS FUTO Student Portal',
    '/portal/resources': 'Portal Resource Hub | NACOS FUTO Student Portal',
    '/portal/resource-hub': 'Portal Resource Hub | NACOS FUTO Student Portal',
    '/portal/profile': 'Student Profile | NACOS FUTO Student Portal',
    '/portal/id-card': 'Digital Student ID Card | NACOS FUTO Student Portal',
    '/portal/id-card/view': 'Student ID Card | NACOS FUTO Student Portal',
    '/portal/id/view': 'Student ID Card | NACOS FUTO Student Portal',
    '/portal/receipt': 'Official Payment Receipt | NACOS FUTO Student Portal',
    '/portal/payment/success': 'Payment Confirmation | NACOS FUTO Student Portal',
    '/portal/payment/verify': 'Payment Verification | NACOS FUTO Student Portal',
    '/portal/admin-hub': 'Administrative Gateway | NACOS FUTO'
  };

  let title = privateTitles[fullPath] || 'NACOS FUTO Student Portal';
  if (fullPath.startsWith('/portal/verify/id')) {
    title = 'Student ID Verification | NACOS FUTO Student Portal';
  } else if (fullPath.startsWith('/portal/receipt/')) {
    title = 'Official Payment Receipt | NACOS FUTO Student Portal';
  } else if (fullPath.startsWith('/portal/courses/') || fullPath.startsWith('/portal/resources/')) {
    const levelPart = fullPath.split('/')[3] || '';
    const levelMatch = levelPart.match(/(\d{3})/);
    title = levelMatch
      ? `${levelMatch[1]} Level Courses | NACOS FUTO Student Portal`
      : 'Registered Courses | NACOS FUTO Student Portal';
  } else if (fullPath.startsWith('/portal/results/')) {
    const levelPart = fullPath.split('/')[3] || '';
    const levelMatch = levelPart.match(/(\d{3})/);
    title = levelMatch
      ? `${levelMatch[1]} Level Results | NACOS FUTO Student Portal`
      : 'Academic Results & CGPA | NACOS FUTO Student Portal';
  }

  return {
    title,
    description:
      'Authenticated student workspace on the official NACOS FUTO Student Portal.',
    canonicalUrl: buildCanonicalUrl(fullPath),
    ogType: 'website',
    ogSiteName: platform.siteName,
    image: platform.defaultImage,
    imageAlt: platform.defaultImageAlt,
    robots: ROBOTS_NOINDEX_PRIVATE,
    structuredData: null
  };
}

// ----------------------------------------------------------------------------
// Browser DOM Head Updater
// ----------------------------------------------------------------------------

function upsertMeta(attrName, attrValue, content) {
  if (typeof document === 'undefined' || !content) return;
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel, href) {
  if (typeof document === 'undefined' || !href) return;
  let el = document.head.querySelector(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Applies resolved SEO metadata and JSON-LD structured data to document.head.
 * Ensures zero duplicate JSON-LD scripts or conflicting schema graphs.
 */
export function applySeoMetadata(seo) {
  if (typeof document === 'undefined' || !seo) return;

  document.title = seo.title;

  upsertMeta('name', 'title', seo.title);
  upsertMeta('name', 'description', seo.description);
  if (seo.keywords) {
    upsertMeta('name', 'keywords', seo.keywords);
  }
  upsertMeta('name', 'robots', seo.robots || ROBOTS_INDEX);
  upsertMeta('name', 'googlebot', seo.robots || ROBOTS_INDEX);

  upsertLink('canonical', seo.canonicalUrl);

  // Open Graph
  upsertMeta('property', 'og:type', seo.ogType || 'website');
  upsertMeta('property', 'og:site_name', seo.ogSiteName);
  upsertMeta('property', 'og:title', seo.title);
  upsertMeta('property', 'og:description', seo.description);
  upsertMeta('property', 'og:url', seo.canonicalUrl);
  upsertMeta('property', 'og:image', seo.image);
  if (seo.imageAlt) {
    upsertMeta('property', 'og:image:alt', seo.imageAlt);
  }
  upsertMeta('property', 'og:locale', 'en_NG');

  // Twitter / X
  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:site', '@nacosfuto');
  upsertMeta('name', 'twitter:url', seo.canonicalUrl);
  upsertMeta('name', 'twitter:title', seo.title);
  upsertMeta('name', 'twitter:description', seo.description);
  upsertMeta('name', 'twitter:image', seo.image);
  if (seo.imageAlt) {
    upsertMeta('name', 'twitter:image:alt', seo.imageAlt);
  }

  // Structured Data (Single authoritative script node; clean up any stale static scripts)
  const existingScripts = document.head.querySelectorAll('script[type="application/ld+json"]');
  existingScripts.forEach((node) => {
    if (!node.hasAttribute('data-nacos-seo')) {
      node.remove();
    }
  });

  let ldScript = document.head.querySelector('script[type="application/ld+json"][data-nacos-seo="true"]');
  if (seo.structuredData) {
    if (!ldScript) {
      ldScript = document.createElement('script');
      ldScript.type = 'application/ld+json';
      ldScript.setAttribute('data-nacos-seo', 'true');
      document.head.appendChild(ldScript);
    }
    ldScript.textContent = JSON.stringify(seo.structuredData);
  } else if (ldScript) {
    ldScript.remove();
  }
}

// ----------------------------------------------------------------------------
// Authoritative Sitemap & Robots Generators
// ----------------------------------------------------------------------------

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function formatSitemapDate(value) {
  if (!value) return null;
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

export function getAllIndexableSitemapEntries(options = {}) {
  const opts =
    typeof options === 'string'
      ? { defaultLastmod: options }
      : (options && typeof options === 'object' ? options : {});
  const lastmodByPath = opts.lastmodByPath || {};
  const defaultLastmod = formatSitemapDate(opts.defaultLastmod);

  const entries = [];
  const pushMap = (routeMap) => {
    for (const [path, meta] of Object.entries(routeMap)) {
      const normalized = normalizePath(path);
      const resolvedLastmod =
        formatSitemapDate(meta.lastmod) ||
        formatSitemapDate(lastmodByPath[normalized]) ||
        defaultLastmod;
      entries.push({
        loc: buildCanonicalUrl(normalized),
        ...(resolvedLastmod ? { lastmod: resolvedLastmod } : {}),
        changefreq: meta.changefreq || 'weekly',
        priority: meta.priority || '0.7'
      });
    }
  };
  pushMap(WEBSITE_ROUTES);
  pushMap(Electra_ROUTES);
  pushMap(UPSKILL_ROUTES);
  pushMap(PORTAL_ROUTES);
  return entries;
}

export function generateSitemapXml(options = {}) {
  const opts =
    typeof options === 'string'
      ? { defaultLastmod: options }
      : (options && typeof options === 'object' ? options : {});
  const staticEntries = getAllIndexableSitemapEntries(opts);
  const extraEntries = Array.isArray(opts.extraEntries) ? opts.extraEntries : [];

  const seen = new Set();
  const merged = [];
  for (const entry of [...staticEntries, ...extraEntries]) {
    if (!entry?.loc || seen.has(entry.loc)) continue;
    seen.add(entry.loc);
    const formattedLastmod = formatSitemapDate(entry.lastmod);
    merged.push({
      loc: entry.loc,
      ...(formattedLastmod ? { lastmod: formattedLastmod } : {}),
      changefreq: entry.changefreq || 'weekly',
      priority: entry.priority || '0.7'
    });
  }

  const urlNodes = merged
    .map((entry) => {
      const lines = [`  <url>`, `    <loc>${escapeXml(entry.loc)}</loc>`];
      if (entry.lastmod) {
        lines.push(`    <lastmod>${escapeXml(entry.lastmod)}</lastmod>`);
      }
      if (entry.changefreq) {
        lines.push(`    <changefreq>${escapeXml(entry.changefreq)}</changefreq>`);
      }
      if (entry.priority) {
        lines.push(`    <priority>${escapeXml(entry.priority)}</priority>`);
      }
      lines.push(`  </url>`);
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlNodes}
</urlset>
`;
}

export function generateRobotsTxt() {
  return `# NACOS FUTO Ecosystem Robots Configuration
# ${SITE_ORIGIN}/

User-agent: *
Allow: /
Allow: /about
Allow: /academics
Allow: /admissions
Allow: /news
Allow: /events
Allow: /resources
Allow: /research
Allow: /campus-clubs
Allow: /yellow-pages
Allow: /contact
Allow: /faqs
Allow: /hackathons
Allow: /portal
Allow: /portal/register
Allow: /upskill-hub
Allow: /upskill-hub/courses
Allow: /upskill-hub/workshops
Allow: /upskill-hub/resources
Allow: /electra
Allow: /electra/accreditation
Allow: /electra/contestants
Allow: /electra/manifestos
Allow: /electra/results
Allow: /electra/guidelines
Allow: /electra/where-to-vote
Allow: /electra/news-and-press

# Administrative, Authenticated & Private Gateways
Disallow: /admin
Disallow: /admin/
Disallow: /admin-hub
Disallow: /admin-hub/
Disallow: /admin-portal
Disallow: /admin-gateway
Disallow: /portal-admin
Disallow: /portal-admin/
Disallow: /upskill-admin
Disallow: /upskill-admin/
Disallow: /electra-admin
Disallow: /electra-admin/
Disallow: /portal/admin-hub
Disallow: /portal/admin-portal
Disallow: /portal/admin-access
Disallow: /portal/admin-login
Disallow: /portal/dashboard
Disallow: /portal/results
Disallow: /portal/dues
Disallow: /portal/courses
Disallow: /portal/profile
Disallow: /portal/id-card
Disallow: /portal/id/
Disallow: /portal/receipt
Disallow: /portal/payment/
Disallow: /portal/notices
Disallow: /portal/bulletin
Disallow: /portal/events
Disallow: /portal/forgot-password
Disallow: /portal/verify/
Disallow: /verify/
Disallow: /upskill-hub/admin
Disallow: /upskill-hub/my-learning
Disallow: /upskill-hub/my-courses
Disallow: /upskill-hub/my-workshops
Disallow: /upskill-hub/profile
Disallow: /upskill-hub/create-course
Disallow: /upskill-hub/forgot-password
Disallow: /upskill-hub/instructor
Disallow: /upskill-hub/instructor/
Disallow: /electra/vote
Disallow: /electra/ballot
Disallow: /api/

Sitemap: ${SITE_ORIGIN}/sitemap.xml
`;
}
