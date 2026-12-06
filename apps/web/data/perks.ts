/* Scholarships, student discounts and schemes shown under Opportunities.
   Moved from the old pages (pages/Scholarships.tsx etc.) so the new pages share one data file. */

export const scholarshipCategories: { id: string; label: string }[] = [
  { id: 'india', label: 'India' },
  { id: 'abroad', label: 'Abroad / International' },
];

export const allScholarships: any[] = [
  {
    id: 1,
    categoryId: 'india',
    name: 'Reliance Foundation Undergraduate Scholarships',
    explanation: 'Aims to support meritorious students from all corners of India to continue their education in any stream.',
    eligibility: 'First-year UG students with familial income < ₹15 LPA. Aptitude test score is considered.',
    benefit: 'Up to ₹2,00,000 over the duration of the degree course.',
    provider: 'Reliance Foundation',
    link: 'https://scholarships.reliancefoundation.org/'
  },
  {
    id: 2,
    categoryId: 'india',
    name: 'HDFC Bank Parivartan ECSS Scholarship',
    explanation: 'Supports meritorious and needy students belonging to underprivileged sections of society.',
    eligibility: 'School students (Class 6-12) and those pursuing UG/PG/Diploma courses facing financial hardship.',
    benefit: 'Up to ₹75,000 per year depending on the course of study.',
    provider: 'HDFC Bank',
    link: 'https://www.buddy4study.com/page/hdfc-bank-parivartan-ecss-scholarship'
  },
  {
    id: 3,
    categoryId: 'india',
    name: 'Aditya Birla Capital Scholarship Scheme',
    explanation: 'Provides financial support to meritorious students to ensure they do not drop out due to economic issues.',
    eligibility: 'Students of Class 9 to 12 and General Graduation/Professional Graduation in recognized institutions.',
    benefit: 'One-time scholarship grant of up to ₹60,000.',
    provider: 'Aditya Birla Capital Foundation',
    link: 'https://www.buddy4study.com/page/aditya-birla-capital-scholarship'
  },
  {
    id: 4,
    categoryId: 'india',
    name: 'Tata Trust Education Grants (UG/PG)',
    explanation: 'Need-based assistance for students pursuing higher studies in India.',
    eligibility: 'Indian students currently enrolled in recognized colleges or institutes in India.',
    benefit: 'Partial or full waiver of tuition and academic fees.',
    provider: 'Tata Trusts',
    link: 'https://www.tatatrusts.org/our-work/individual-grants-program/education-grants'
  },
  {
    id: 5,
    categoryId: 'india',
    name: 'INSPIRE Fellowship / Scholarship',
    explanation: 'Scholarship for Higher Education (SHE) to attract talent to the study of natural and basic sciences.',
    eligibility: 'Top 1% students in class 12 board exams pursuing B.Sc./M.Sc. in natural or physical sciences.',
    benefit: '₹80,000 per year (₹60,000 cash + ₹20,000 mentorship project grant).',
    provider: 'Department of Science and Technology, Govt of India',
    link: 'https://online-inspire.gov.in/'
  },
  {
    id: 6,
    categoryId: 'india',
    name: 'Kotak Kanya Scholarship',
    explanation: 'Empowers meritorious girl students from underprivileged families to pursue professional graduation courses.',
    eligibility: 'Female class 12 passed students who scored 85%+ and secured admission in professional courses (Engineering, Medical, Law, etc.).',
    benefit: '₹1,50,000 per year till completion of the professional degree.',
    provider: 'Kotak Education Foundation',
    link: 'https://kotakeducation.org/kotak-kanya-scholarship/'
  },
  {
    id: 7,
    categoryId: 'india',
    name: 'L\'Oréal India For Young Women in Science',
    explanation: 'A highly selective program assisting young women to pursue science education at university level.',
    eligibility: 'Female class 12 passed in Science stream with minimum 85% marks. Family income < ₹6 LPA.',
    benefit: 'Up to ₹2,50,000 for undergraduate studies in a science field.',
    provider: 'L\'Oréal India',
    link: 'https://www.buddy4study.com/page/loreal-india-for-young-women-in-science-scholarships'
  },
  {
    id: 8,
    categoryId: 'india',
    name: 'LIC Golden Jubilee Scholarship',
    explanation: 'Aims to provide scholarships to meritorious students from economically weaker sections.',
    eligibility: 'Passed Class 12 (or equivalent) with at least 60% marks and pursuing UG courses, vocational courses, or diplomas.',
    benefit: '₹20,000 per annum paid in regular installments.',
    provider: 'Life Insurance Corporation of India (LIC)',
    link: 'https://licindia.in/Bottom-Links/Golden-Jubilee-Foundation'
  },
  {
    id: 9,
    categoryId: 'india',
    name: 'Sitaram Jindal Foundation Scholarship',
    explanation: 'Merit-cum-means scholarship program supporting underprivileged students from high school to postgraduation.',
    eligibility: 'Students pursuing Class 11, Class 12, ITI, Diploma, UG, PG, Engineering, or Medical courses.',
    benefit: 'Monthly stipend of up to ₹3,200 depending on course and location.',
    provider: 'Sitaram Jindal Foundation',
    link: 'https://www.sitaramjindalfoundation.org/scholarships.php'
  },
  {
    id: 10,
    categoryId: 'india',
    name: 'Avasar Girls Scholarship Program',
    explanation: 'Supports underprivileged girl children with education, professional grooming, and computer skills training.',
    eligibility: 'Meritorious girl students from economically backward backgrounds in urban & semi-urban areas.',
    benefit: '100% funding for tuition, books, uniform, transportation, and soft-skills mentoring.',
    provider: 'Avasar Foundation',
    link: 'https://avasar.ngo/'
  },
  {
    id: 11,
    categoryId: 'abroad',
    name: 'Chevening Scholarships (United Kingdom)',
    explanation: 'The UK government’s international awards programme for developing global leaders.',
    eligibility: 'Graduates with 2+ years of work experience, applying for a 1-year Master’s degree at a UK university.',
    benefit: 'Full tuition fees, monthly living allowance, return economy flights, and visa application costs.',
    provider: 'UK Foreign, Commonwealth & Development Office',
    link: 'https://www.chevening.org/'
  },
  {
    id: 12,
    categoryId: 'abroad',
    name: 'Fulbright-Nehru Master\'s Fellowships (USA)',
    explanation: 'Enables outstanding Indian students to pursue master’s degree programs at selected US colleges and universities.',
    eligibility: 'Indian citizens with a completed Bachelor’s degree, 3+ years of professional experience, and leadership credentials.',
    benefit: 'Tuition fees, J-1 visa support, monthly living stipend, round-trip travel, and health coverage.',
    provider: 'US-India Educational Foundation (USIEF)',
    link: 'https://www.usief.org.in/'
  },
  {
    id: 13,
    categoryId: 'abroad',
    name: 'DAAD Scholarships (Germany)',
    explanation: 'Offers funding for graduates and postgraduates from developing countries to complete postgrad courses in Germany.',
    eligibility: 'Bachelor’s degree holders with at least two years of professional experience.',
    benefit: 'Monthly stipend (€934 to €1,200), travel subsidy, health insurance, and academic research allowance.',
    provider: 'German Academic Exchange Service (DAAD)',
    link: 'https://www.daad.de/en/'
  },
  {
    id: 14,
    categoryId: 'abroad',
    name: 'Eiffel Excellence Scholarship (France)',
    explanation: 'Designed to attract top international master’s and PhD students to French higher education institutions.',
    eligibility: 'Non-French citizens up to 25 (for Master’s) or 30 (for PhD) applying for eligible programs in France.',
    benefit: 'Monthly allowance of €1,181 (Master’s) or €1,800 (PhD), return travel, social security, and culture guide benefits.',
    provider: 'French Ministry for Europe and Foreign Affairs',
    link: 'https://www.campusfrance.org/en/eiffel-scholarship-program-of-excellence'
  },
  {
    id: 15,
    categoryId: 'abroad',
    name: 'Commonwealth Scholarship (United Kingdom)',
    explanation: 'Aims to contribute to the UK’s international development aims by supporting outstanding Commonwealth citizens.',
    eligibility: 'Citizens or permanent residents of developing Commonwealth countries pursuing Master\'s or PhD programs.',
    benefit: 'Fully funded tuition fees, return airfare, examination fees, personal allowance, and study travel grants.',
    provider: 'Commonwealth Scholarship Commission',
    link: 'https://cscuk.fcdo.gov.uk/'
  },
  {
    id: 16,
    categoryId: 'abroad',
    name: 'Gates Cambridge Scholarship (United Kingdom)',
    explanation: 'Awarded to outstanding applicants from countries outside the UK to pursue a full-time postgraduate degree at Cambridge.',
    eligibility: 'Academic excellence, leadership potential, and commitment to improving the lives of others.',
    benefit: 'Full cost of studying at Cambridge: University fees, maintenance allowance (approx. £20,000/year), airfare, and visa fees.',
    provider: 'Bill & Melinda Gates Foundation',
    link: 'https://www.gatescambridge.org/'
  },
  {
    id: 17,
    categoryId: 'abroad',
    name: 'Schwarzman Scholars Program (China)',
    explanation: 'Designed to prepare the next generation of global leaders with a fully-funded Master’s in Global Affairs at Tsinghua University.',
    eligibility: 'Applicants of any nationality aged 18 to 28 with a completed undergraduate degree.',
    benefit: 'Full tuition, room and board, travel, a study tour inside China, health insurance, and personal stipend ($4,000).',
    provider: 'Schwarzman Foundation',
    link: 'https://www.schwarzmanscholars.org/'
  },
  {
    id: 18,
    categoryId: 'abroad',
    name: 'Knight-Hennessy Scholars at Stanford (USA)',
    explanation: 'A multidisciplinary community of graduate students at Stanford University aiming to solve complex challenges.',
    eligibility: 'Applicants of any nationality applying to any graduate degree program at Stanford.',
    benefit: 'Funding for up to three years of graduate tuition, plus a stipend for living and academic expenses.',
    provider: 'Stanford University',
    link: 'https://knight-hennessy.stanford.edu/'
  },
  {
    id: 19,
    categoryId: 'abroad',
    name: 'Japanese Government MEXT Scholarships',
    explanation: 'Supports foreign students wishing to study at Japanese universities under the Ministry of Education, Culture, Sports, Science and Technology.',
    eligibility: 'International students seeking undergraduate or research-based postgraduate courses in Japan.',
    benefit: '100% tuition waiver, monthly living allowance, and round-trip economy class travel.',
    provider: 'Government of Japan (MEXT)',
    link: 'https://www.studyinjapan.go.jp/en/planning/scholarships/'
  },
  {
    id: 20,
    categoryId: 'abroad',
    name: 'Erasmus Mundus Joint Masters Scholarships (Europe)',
    explanation: 'Prestigious, integrated international study programmes, jointly delivered by an international consortium of HEIs.',
    eligibility: 'Bachelor’s degree holders from any country in the world who secure admission in an Erasmus Mundus joint master program.',
    benefit: 'Full tuition waiver, travel allowance, installation grant, and a monthly subsistence allowance of €1,00,000 / €1,000.',
    provider: 'European Union (EU)',
    link: 'https://erasmus-plus.ec.europa.eu/opportunities/opportunities-for-individuals/students/erasmus-mundus-joint-masters-scholarships'
  }
];
export const discountCategories: { id: string; label: string }[] = [
  { id: 'software', label: 'Software & Dev' },
  { id: 'ai', label: 'AI Tools' },
  { id: 'cloud', label: 'Cloud Credits' },
  { id: 'design', label: 'Design & Creator' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'learning', label: 'Learning' },
  { id: 'lifestyle', label: 'Lifestyle & Hardware' },
];

export const allDiscounts: any[] = [
  // Software & Developer Tools
  {
    id: 1,
    categoryId: 'software',
    brand: 'GitHub Student Pack',
    discount: '100% OFF',
    benefit: 'Free access to premium dev tools.',
    eligibility: 'Verified university student',
    verification: '.edu email / GitHub Auth',
    link: 'https://education.github.com/pack'
  },
  {
    id: 2,
    categoryId: 'software',
    brand: 'JetBrains Student Pack',
    discount: '100% FREE',
    benefit: 'Free IntelliJ, PyCharm Pro, WebStorm.',
    eligibility: 'Verified university student',
    verification: '.edu email / Student ID',
    link: 'https://www.jetbrains.com/community/education/'
  },
  {
    id: 3,
    categoryId: 'software',
    brand: 'Termius Education',
    discount: 'FREE PRO',
    benefit: 'Free Pro SSH client for development.',
    eligibility: 'Student via GitHub Pack',
    verification: 'GitHub Auth',
    link: 'https://termius.com/education'
  },
  {
    id: 4,
    categoryId: 'software',
    brand: 'Namecheap Student',
    discount: 'FREE DOMAIN',
    benefit: 'Free .me domain and SSL for 1 year.',
    eligibility: 'Verified university student',
    verification: 'GitHub Auth',
    link: 'https://nc.me/'
  },
  {
    id: 5,
    categoryId: 'software',
    brand: 'Bootstrap Studio',
    discount: '100% FREE',
    benefit: 'Free license for web design app.',
    eligibility: 'Student via GitHub Pack',
    verification: 'GitHub Auth',
    link: 'https://bootstrapstudio.io/student'
  },

  // AI Tools
  {
    id: 6,
    categoryId: 'ai',
    brand: 'Cursor AI',
    discount: '1 YEAR FREE',
    benefit: 'Full year of Cursor Pro for free.',
    eligibility: 'Enrolled university student',
    verification: '.edu email / SheerID',
    link: 'https://cursor.com/students'
  },
  {
    id: 7,
    categoryId: 'ai',
    brand: 'Perplexity Education',
    discount: '50% OFF',
    benefit: 'Discounted student rate for Pro tier.',
    eligibility: 'University student or faculty',
    verification: '.edu email / SheerID',
    link: 'https://www.perplexity.ai/pro'
  },

  // Cloud Credits
  {
    id: 8,
    categoryId: 'cloud',
    brand: 'AWS Educate',
    discount: '$100 CREDITS',
    benefit: 'Free hands-on AWS lab environments.',
    eligibility: 'Students aged 13+',
    verification: 'Student email sign-up',
    link: 'https://aws.amazon.com/education/awseducate/'
  },
  {
    id: 9,
    categoryId: 'cloud',
    brand: 'Azure for Students',
    discount: '$100 CREDITS',
    benefit: '$100 in credits + free cloud services.',
    eligibility: 'Enrolled in a degree program',
    verification: '.edu email verification',
    link: 'https://azure.microsoft.com/en-us/free/students/'
  },
  {
    id: 10,
    categoryId: 'cloud',
    brand: 'DigitalOcean',
    discount: '$200 CREDITS',
    benefit: 'Free credits to deploy student apps.',
    eligibility: 'Student via GitHub Pack',
    verification: 'GitHub Auth',
    link: 'https://education.github.com/pack'
  },
  {
    id: 11,
    categoryId: 'cloud',
    brand: 'MongoDB Student',
    discount: '$50 CREDITS',
    benefit: 'Free Atlas credits for databases.',
    eligibility: 'Student via GitHub Pack',
    verification: 'GitHub Auth',
    link: 'https://education.github.com/pack'
  },
  {
    id: 12,
    categoryId: 'cloud',
    brand: 'Railway Student',
    discount: 'FREE TIER',
    benefit: 'Enhanced execution limits for apps.',
    eligibility: 'University student',
    verification: 'GitHub Auth',
    link: 'https://railway.app/'
  },

  // Design
  {
    id: 13,
    categoryId: 'design',
    brand: 'Figma Education',
    discount: 'FREE PRO',
    benefit: 'Design without limits using Figma Pro.',
    eligibility: 'Students at recognized orgs',
    verification: 'School affiliation verification',
    link: 'https://www.figma.com/education/'
  },
  {
    id: 14,
    categoryId: 'design',
    brand: 'Canva Pro Education',
    discount: 'FREE PRO',
    benefit: 'Access to premium design templates.',
    eligibility: 'University Student / K12',
    verification: '.edu email / GitHub',
    link: 'https://www.canva.com/education/students/'
  },
  {
    id: 15,
    categoryId: 'design',
    brand: 'Adobe Creative Cloud',
    discount: '60% OFF',
    benefit: 'Massive discount on entire CC suite.',
    eligibility: 'Verified student or educator',
    verification: '.edu email / ID upload',
    link: 'https://www.adobe.com/creativecloud/buy/students.html'
  },
  {
    id: 16,
    categoryId: 'design',
    brand: 'Framer Education',
    discount: '50% OFF',
    benefit: 'Build blazing-fast websites at half cost.',
    eligibility: 'Enrolled university student',
    verification: '.edu email / Student ID',
    link: 'https://www.framer.com/pricing/education/'
  },
  {
    id: 17,
    categoryId: 'design',
    brand: 'Miro Education',
    discount: 'FREE PREMIUM',
    benefit: 'Free premium workspace for mind-maps.',
    eligibility: 'Verified student or educator',
    verification: '.edu email verification',
    link: 'https://miro.com/education/'
  },

  // Productivity
  {
    id: 18,
    categoryId: 'productivity',
    brand: 'Notion Education Plus',
    discount: '100% FREE',
    benefit: 'Unlimited blocks and pages for life.',
    eligibility: 'Valid university email',
    verification: '.edu email address',
    link: 'https://www.notion.so/students'
  },
  {
    id: 19,
    categoryId: 'productivity',
    brand: 'Microsoft Office 365',
    discount: '100% FREE',
    benefit: 'Free access to Word, Excel, Teams.',
    eligibility: 'Students at eligible institutions',
    verification: 'Institution email address',
    link: 'https://www.microsoft.com/en-us/education/products/office'
  },
  {
    id: 20,
    categoryId: 'productivity',
    brand: 'Evernote Student',
    discount: '50% OFF',
    benefit: 'Discount on Professional note-taking.',
    eligibility: 'Verified college student',
    verification: 'UNiDAYS / Student Email',
    link: 'https://evernote.com/students'
  },
  {
    id: 21,
    categoryId: 'productivity',
    brand: 'TickTick Education',
    discount: '25% OFF',
    benefit: 'Discounted premium task management.',
    eligibility: 'Verified student',
    verification: '.edu email verification',
    link: 'https://ticktick.com/education'
  },

  // Learning Platforms
  {
    id: 22,
    categoryId: 'learning',
    brand: 'Coursera for Campus',
    discount: 'FREE ACCESS',
    benefit: 'Free access to select guided projects.',
    eligibility: 'Student at a partnered institution',
    verification: 'University email domain',
    link: 'https://www.coursera.org/for-university-and-college-students'
  },
  {
    id: 23,
    categoryId: 'learning',
    brand: 'Codecademy Student',
    discount: '50% OFF',
    benefit: 'Half off Codecademy Pro.',
    eligibility: 'Verified college student',
    verification: 'SheerID verification',
    link: 'https://www.codecademy.com/student-center'
  },
  {
    id: 24,
    categoryId: 'learning',
    brand: 'Skillshare Student',
    discount: '50% OFF',
    benefit: '50% off annual membership.',
    eligibility: 'Verified university student',
    verification: '.edu email verification',
    link: 'https://www.skillshare.com/en/scholarships'
  },
  {
    id: 25,
    categoryId: 'learning',
    brand: 'Frontend Masters',
    discount: '6 MONTHS FREE',
    benefit: 'Access top-tier frontend courses.',
    eligibility: 'Student via GitHub Pack',
    verification: 'GitHub Auth',
    link: 'https://frontendmasters.com/welcome/students/'
  },

  // Lifestyle & Hardware
  {
    id: 26,
    categoryId: 'lifestyle',
    brand: 'Spotify Premium',
    discount: '50% OFF',
    benefit: 'Half price premium + Hulu in select regions.',
    eligibility: 'Verified college student',
    verification: 'SheerID verification',
    link: 'https://www.spotify.com/us/student/'
  },
  {
    id: 27,
    categoryId: 'lifestyle',
    brand: 'Apple Education',
    discount: 'DISCOUNTED',
    benefit: 'Special pricing on Macs and iPads.',
    eligibility: 'Currently enrolled student',
    verification: 'UNiDAYS / Education Store',
    link: 'https://www.apple.com/us-hed/shop'
  },
  {
    id: 28,
    categoryId: 'lifestyle',
    brand: 'Amazon Prime Student',
    discount: '6 MO. FREE',
    benefit: '6 months free trial, then 50% off.',
    eligibility: 'Verified college student',
    verification: '.edu email verification',
    link: 'https://www.amazon.com/Amazon-Student/b?node=8875503011'
  }
];
export const schemeCategories: { id: string; label: string }[] = [
  { id: 'scholarships', label: 'Scholarships' },
  { id: 'internships', label: 'Internships' },
  { id: 'support', label: 'Education Support' },
  { id: 'skills', label: 'Skill Development' },
  { id: 'funding', label: 'Startup Funding' },
  { id: 'tech', label: 'Tech Programs' },
];

export const allSchemes: any[] = [
  {
    id: 1,
    categoryId: 'scholarships',
    name: 'AICTE Pragati Scholarship',
    explanation: 'Scholarship for girl students pursuing technical education in India.',
    eligibility: 'Female students in AICTE-approved institutions.',
    benefit: 'Financial support of ₹50,000/year for education expenses.',
    provider: 'AICTE / Govt. of India',
    link: 'https://scholarships.gov.in/'
  },
  {
    id: 2,
    categoryId: 'scholarships',
    name: 'National Scholarship Portal (NSP)',
    explanation: 'Centralized portal for all state and national government scholarships.',
    eligibility: 'Indian students meeting specific merit & income criteria.',
    benefit: 'Direct access to dozens of state and central scholarship funds.',
    provider: 'Govt. of India',
    link: 'https://scholarships.gov.in/'
  },
  {
    id: 3,
    categoryId: 'scholarships',
    name: 'INSPIRE Scholarship',
    explanation: 'Scholarship for Higher Education (SHE) for science students.',
    eligibility: 'Top 1% students in 12th board pursuing Basic & Natural Sciences.',
    benefit: '₹80,000 per year for B.Sc/M.Sc programs.',
    provider: 'Dept. of Science & Technology',
    link: 'https://online-inspire.gov.in/'
  },
  {
    id: 4,
    categoryId: 'support',
    name: 'Vidya Lakshmi Portal',
    explanation: 'Single window portal for students to apply for educational loans.',
    eligibility: 'Any Indian student seeking educational loans for higher studies.',
    benefit: 'Apply to multiple banks through a single centralized application.',
    provider: 'NSDL e-Gov',
    link: 'https://www.vidyalakshmi.co.in/'
  },
  {
    id: 5,
    categoryId: 'funding',
    name: 'Startup India Seed Fund',
    explanation: 'Financial assistance for early-stage student startups.',
    eligibility: 'DPIIT-recognized startups with a viable product prototype.',
    benefit: 'Funding up to ₹20 Lakhs for proof of concept & prototype.',
    provider: 'Startup India',
    link: 'https://seedfund.startupindia.gov.in/'
  },
  {
    id: 6,
    categoryId: 'internships',
    name: 'NITI Aayog Internship',
    explanation: 'Prestigious government internship for policy and strategy.',
    eligibility: 'Undergrad/Postgrad students from recognized universities.',
    benefit: 'Hands-on experience with Government policy-making & networking.',
    provider: 'NITI Aayog',
    link: 'https://niti.gov.in/internship'
  },
  {
    id: 7,
    categoryId: 'internships',
    name: 'Digital India Internship',
    explanation: 'Technical internship under the Ministry of Electronics & IT.',
    eligibility: 'B.E/B.Tech/M.E/M.Tech/MCA/M.Sc students.',
    benefit: '₹10,000 per month stipend and an official government certificate.',
    provider: 'MeitY',
    link: 'https://meity.gov.in/internship-scheme'
  },
  {
    id: 8,
    categoryId: 'skills',
    name: 'SWAYAM Learning Platform',
    explanation: 'Free online courses created by top professors from IITs and IIMs.',
    eligibility: 'Open to all Indian students looking to upgrade their skills.',
    benefit: 'Free high-quality education with optional paid certification.',
    provider: 'Ministry of Education',
    link: 'https://swayam.gov.in/'
  },
  {
    id: 9,
    categoryId: 'tech',
    name: 'AWS Educate',
    explanation: 'Comprehensive resources for building cloud computing skills.',
    eligibility: 'Students aged 13+ enrolled in a recognized institution.',
    benefit: 'Free cloud computing curriculum and hands-on AWS lab environments.',
    provider: 'Amazon Web Services',
    link: 'https://aws.amazon.com/education/awseducate/'
  },
  {
    id: 10,
    categoryId: 'tech',
    name: 'GitHub Student Developer Pack',
    explanation: 'The best developer tools, free for students.',
    eligibility: 'Must have a valid university email (.edu or equivalent).',
    benefit: 'Free access to premium developer tools, cloud credits, and domains.',
    provider: 'GitHub',
    link: 'https://education.github.com/pack'
  },
  {
    id: 11,
    categoryId: 'internships',
    name: 'Google Student Careers',
    explanation: 'Internships and development programs at Google.',
    eligibility: 'University students in tech, business, and design.',
    benefit: 'Access to Google internships, STEP programs, and scholarships.',
    provider: 'Google',
    link: 'https://buildyourfuture.withgoogle.com/'
  }
];