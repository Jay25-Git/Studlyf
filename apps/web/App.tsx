// Studlyf Engineering Protocol - Core Routing Engine
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { PageLoader } from './components/PageLoader';
import { HashRouter as Router, Routes, Route, useLocation, Navigate, useNavigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

// Core components
import { TopBar, ReceiptFooter, SmoothScroll } from './components/receipt';
import ErrorBoundary from './components/ErrorBoundary';

// Lazy-loaded components (code-split)
const RightHoverPanel = lazy(() => import('./components/RightHoverPanel'));
const HelloSplash = lazy(() => import('./components/hello/HelloSplash'));
const WelcomeGate = lazy(() => import('./components/hello/WelcomeOverlay'));
const RoleFixer = lazy(() => import('./RoleFixer'));

import { AuthProvider, useAuth } from './AuthContext';
import { DashboardDataProvider } from './contexts/DashboardDataContext';
import ProtectedRoute from './ProtectedRoute';
import PublicRoute from './PublicRoute';
import { HeroUIProvider } from "@heroui/react";

// Lazy-loaded pages (code-split per route)
const Home = lazy(() => import('./pages/Home'));
const loadFront = () => import('./pages/Front');
const Front = lazy(loadFront);
const CourseDetail = lazy(() => import('./pages/CourseDetail'));
const CareerFit = lazy(() => import('./pages/CareerFit'));
const Assessment = lazy(() => import('./pages/Assessment'));
const AssessmentIntro = lazy(() => import('./pages/AssessmentIntro'));
const JobSimulation = lazy(() => import('./pages/JobSimulation'));
const PortfolioBuilder = lazy(() => import('./pages/PortfolioBuilder'));
const SystemDeconstructionLab = lazy(() => import('./pages/SystemDeconstructionLab'));
const SDLProjectCreate = lazy(() => import('./pages/SDLProjectCreate'));
const SDLProjectDetail = lazy(() => import('./pages/SDLProjectDetail'));
const MockInterview = lazy(() => import('./pages/MockInterview'));
const SkillAssessment = lazy(() => import('./pages/SkillAssessment'));
const SkillAssessmentHistory = lazy(() => import('./pages/SkillAssessmentHistory'));
const GroupDiscussion = lazy(() => import('./pages/GroupDiscussion'));
const PlayLearnEarn = lazy(() => import('./pages/PlayLearnEarn'));
const GoalSelector = lazy(() => import('./pages/GoalSelector'));
const About = lazy(() => import('./pages/About'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsAndConditions = lazy(() => import('./pages/TermsAndConditions'));
const loadUnifiedAuth = () => import('./pages/UnifiedAuth');
const UnifiedAuth = lazy(loadUnifiedAuth);
// On the front door (/) start downloading the right page straight away, alongside the login check,
// instead of waiting for it: the home page for a saved login, the story page for visitors.
try {
  const h = window.location.hash;
  if (!h || h === '#/' || h.startsWith('#/?')) (localStorage.getItem('auth_token') ? loadFront : loadUnifiedAuth)().catch(() => {});
} catch { /* storage blocked */ }
const JudgeInvitation = lazy(() => import('./pages/JudgeInvitation'));
const LearnerDashboard = lazy(() => import('./pages/LearnerDashboard'));
const JoinTeamPage = lazy(() => import('./pages/events/JoinTeam'));
const PartnerDashboard = lazy(() => import('./pages/PartnerDashboard'));
const DashboardHome = lazy(() => import('./pages/DashboardHome'));
const Blog = lazy(() => import('./pages/Blog'));
const CompanyModules = lazy(() => import('./pages/CompanyModules'));
const ResumeBuilder = lazy(() => import('./pages/ResumeBuilder'));
const PublicResume = lazy(() => import('./pages/PublicResumeView'));
const PublicResumeView = lazy(() => import('./pages/PublicResumeView'));
const CoursePlayer = lazy(() => import('./pages/CoursePlayer'));
const Cart = lazy(() => import('./pages/Cart'));
const Checkout = lazy(() => import('./pages/Checkout'));
const MyCourses = lazy(() => import('./pages/MyCourses'));
const CareerOnboarding = lazy(() => import('./pages/CareerOnboarding'));
const CoursesOverview = lazy(() => import('./pages/CoursesOverview'));
const PublicProfile = lazy(() => import('./pages/PublicProfile'));
const TrackDetail = lazy(() => import('./pages/TrackDetail'));
const EnrollmentFlow = lazy(() => import('./pages/EnrollmentFlow'));
const StackPage = lazy(() => import('./pages/StackPage'));
const QueuePage = lazy(() => import('./pages/QueuePage'));
const LinkedListPage = lazy(() => import('./pages/LinkedListPage'));
const BSTPage = lazy(() => import('./pages/BSTPage'));
const HashTablePage = lazy(() => import('./pages/HashTablePage'));
const AITools = lazy(() => import('./pages/AITools'));
const StudOTT = lazy(() => import('./pages/StudOTT'));
const StudHub = lazy(() => import('./pages/StudHub'));
const StudentDiscounts = lazy(() => import('./pages/StudentDiscounts'));
const StudentSchemes = lazy(() => import('./pages/StudentSchemes'));
const Scholarships = lazy(() => import('./pages/Scholarships'));
const FeaturePreview = lazy(() => import('./pages/FeaturePreview'));
const InstitutionDashboard = lazy(() => import('./pages/institution-dashboard/InstitutionDashboard'));
const AchievementRegistry = lazy(() => import('./pages/institution-dashboard/AchievementRegistry'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/ResetPassword'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'));
const RoadmapClone = lazy(() => import('./pages/RoadmapClone'));
const RoadmapPage = lazy(() => import('./pages/RoadmapPage'));
const OpportunitiesList = lazy(() => import('./pages/opportunities/OpportunitiesList'));
const OpportunityDetails = lazy(() => import('./pages/opportunities/OpportunityDetails'));
const ResultsPage = lazy(() => import('./pages/opportunities/ResultsPage'));
const MyApplications = lazy(() => import('./pages/opportunities/MyApplications'));
const HrInvitations = lazy(() => import('./pages/HrInvitations'));
const EventHub = lazy(() => import('./pages/events/EventHub'));
// Hackathon area in the STUDLYF design (apps/web/hack, docs/design/THEME.md)
const HackIndex = lazy(() => import('./hack/Public').then((m) => ({ default: m.HackIndex })));
const HackResults = lazy(() => import('./hack/Public').then((m) => ({ default: m.PublicResults })));
const HackVerify = lazy(() => import('./hack/Public').then((m) => ({ default: m.VerifyCertificate })));
const HackBuilder = lazy(() => import('./hack/BuilderHack'));
const HackHostHome = lazy(() => import('./hack/Host').then((m) => ({ default: m.HostHome })));
const HackHostNew = lazy(() => import('./hack/Host').then((m) => ({ default: m.HostNew })));
const HackHostManage = lazy(() => import('./hack/Host').then((m) => ({ default: m.HostManage })));
const HackEndorse = lazy(() => import('./hack/trust').then((m) => ({ default: m.EndorsePage })));
const HackAdminReviews = lazy(() => import('./hack/trust').then((m) => ({ default: m.AdminReviews })));
const HackJudge = lazy(() => import('./hack/Judge'));
// Proof profiles, proof cards and the jobs board (builder side)
const ProofPage = lazy(() => import('./proof/Proof').then((m) => ({ default: m.ProofPage })));
const ProofCardPage = lazy(() => import('./proof/Proof').then((m) => ({ default: m.CardPage })));
const JobsPage = lazy(() => import('./proof/Jobs').then((m) => ({ default: m.JobsPage })));
const JobDetailPage = lazy(() => import('./proof/Jobs').then((m) => ({ default: m.JobDetailPage })));
// STUDLYF Hire (recruiter side)
const HireLanding = lazy(() => import('./hire/HireMore').then((m) => ({ default: m.HireLanding })));
const HireHome = lazy(() => import('./hire/Hire').then((m) => ({ default: m.HireHome })));
const HireJobs = lazy(() => import('./hire/Hire').then((m) => ({ default: m.HireJobs })));
const HireJobForm = lazy(() => import('./hire/Hire').then((m) => ({ default: m.HireJobForm })));
const HireJob = lazy(() => import('./hire/Hire').then((m) => ({ default: m.HireJob })));
const HireTalent = lazy(() => import('./hire/HireMore').then((m) => ({ default: m.HireTalent })));
const HireInbox = lazy(() => import('./hire/HireMore').then((m) => ({ default: m.HireInbox })));
const HireBilling = lazy(() => import('./hire/HireMore').then((m) => ({ default: m.HireBilling })));
const HireSettings = lazy(() => import('./hire/HireMore').then((m) => ({ default: m.HireSettings })));
const EventPackagePage = lazy(() => import('./pages/events/EventPackagePage'));
const EventQuizPage = lazy(() => import('./pages/events/EventQuizPage'));
const ParticipantCardPage = lazy(() => import('./pages/events/ParticipantCardPage'));
const ParticipantPortal = lazy(() => import('./pages/events/ParticipantPortal'));
const JudgePortalLayout = lazy(() => import('./pages/judge/JudgePortalLayout'));
const EvaluationPage = lazy(() => import('./pages/EvaluationPage'));
// Areas with their own layout and sidebar; see the ErrorBoundary key below
const PORTAL_AREAS = ['/admin', '/judge-portal', '/institution-dashboard'];
const AdminLayout = lazy(() => import('./pages/admin/layout/AdminLayout'));
const AdminDashboardOverview = lazy(() => import('./pages/admin/dashboard/Overview'));
const AdminStudentManagement = lazy(() => import('./pages/admin/students/StudentManagement'));
const AdminCourseManagement = lazy(() => import('./pages/admin/courses/CourseManagement'));
const AdminAssessmentManagement = lazy(() => import('./pages/admin/assessments/AssessmentManagement'));
const AdminAnalytics = lazy(() => import('./pages/admin/analytics/Analytics'));
const AdminSDLManagement = lazy(() => import('./pages/admin/sdl/SDLManagement'));
const AdminOpportunitiesApproval = lazy(() => import('./pages/admin/opportunities/AdminOpportunitiesApproval'));
const AdminProtectedRoute = lazy(() => import('./AdminProtectedRoute'));
const AdsManagement = lazy(() => import('./pages/admin/ads/AdsManagement'));
const AdminMentorManagement = lazy(() => import('./pages/admin/mentors/MentorManagement'));
const AdminCompanyManagement = lazy(() => import('./pages/admin/companies/CompanyManagement'));
const AdminPaymentManagement = lazy(() => import('./pages/admin/payments/PaymentManagement'));
const AdminResumeManagement = lazy(() => import('./pages/admin/resumes/ResumeManagement'));
const AdminAuditLogs = lazy(() => import('./pages/admin/audit/AuditLogs'));
const AdminOrganizerApprovals = lazy(() => import('./pages/admin/organizers/OrganizerApprovals'));
const AdminPublishedResults = lazy(() => import('./pages/admin/organizers/PublishedResults'));
const CommunityFeed = lazy(() => import('./pages/community/CommunityFeed'));
const CommunityProjectDetail = lazy(() => import('./pages/community/ProjectDetail'));
const CommunitySubmitProject = lazy(() => import('./pages/community/SubmitProject'));
const CommunityTopBuilders = lazy(() => import('./pages/community/TopBuilders'));

const SubmitCourseProject = lazy(() => import('./pages/courses/SubmitCourseProject'));
const MyCourseProjects = lazy(() => import('./pages/courses/MyCourseProjects'));
const CourseProjectsReview = lazy(() => import('./pages/courses/CourseProjectsReview'));
const EvaluateProject = lazy(() => import('./pages/courses/EvaluateProject'));

const ScrollToTop = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
};

const CertificateVerification = lazy(
  () => import('./pages/CertificateVerification')
);

const App: React.FC = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const { user, role, loading } = useAuth();



  // Visitors who are not signed in get the product story (login/signup page) at the root
  const isLandingGate = pathname === '/' && !user;
  const isLoginPage =
    isLandingGate ||
    pathname === '/login' ||
    pathname === '/signup' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/verify-email';

  const isDashboard = pathname.startsWith('/dashboard');
  const isAdmin = pathname.startsWith('/admin');
  const isPlayer = pathname.startsWith('/learn/course-player');
  const isCheckout = pathname === '/learn/checkout';
  // The old landing page (now at /classic) brings its own navbar
  const isHome = pathname === '/classic';
  // The hackathon area (apps/web/hack) brings its own header and footer
  const isHackArea = pathname === '/h' || pathname.startsWith('/h/') || pathname.startsWith('/verify');
  // STUDLYF Hire has its own app chrome (apps/web/hire)
  const isHire = pathname === '/hire' || pathname.startsWith('/hire/');
  const isResume = pathname.startsWith('/job-prep/resume-builder') || pathname.startsWith('/resume-builder') || pathname.startsWith('/resume');

  const isVisualizer =
    pathname.startsWith('/learn/visualizer') ||
    ['/stack', '/queue', '/linked-list', '/bst', '/hash-table'].includes(
      pathname
    );

  const isCareerOnboarding =
    pathname === '/learn/career-onboarding';

  const isCompanyModules =
    pathname === '/learn/company-modules';

  // Global Redirect Logic
  useEffect(() => {
    if (loading) return;
    if (!pathname) return;

    // Public evaluation + judge invitation + the hackathon area handle their own access (no role redirect)
    if (pathname.startsWith('/evaluate/') || pathname.startsWith('/judge-invitation') || pathname === '/h' || pathname.startsWith('/h/') || pathname.startsWith('/verify')
      || pathname.startsWith('/hire') || pathname.startsWith('/card/') || pathname.startsWith('/jobs')) {
      return;
    }
    // Hiring teams live in STUDLYF Hire
    if (user && role === 'recruiter' && pathname.startsWith('/dashboard')) {
      navigate('/hire/app', { replace: true });
      return;
    }

    // Legacy broken invite link → correct judge invitation flow
    if (pathname === '/institution/judge' || pathname.startsWith('/institution/judge')) {
      const token = new URLSearchParams(window.location.hash.split('?')[1] || '').get('token')
        || new URLSearchParams(window.location.search).get('token');
      if (token) {
        navigate(`/judge-invitation?token=${encodeURIComponent(token)}`, { replace: true });
        return;
      }
      if (user && role === 'judge') {
        navigate('/judge-portal', { replace: true });
        return;
      }
      if (user && role === 'institution') {
        navigate('/institution-dashboard/judges', { replace: true });
        return;
      }
      navigate('/login?next=' + encodeURIComponent('/judge-portal'), { replace: true });
      return;
    }

    // Admin Redirect
    if (
      user?.email?.toLowerCase() ===
      (import.meta.env.VITE_ADMIN_EMAIL || 'admin@studlyf.com')
    ) {
      if (!pathname.startsWith('/admin')) {
        navigate('/admin', { replace: true });
      }
      return;
    }

    if (user && role) {
      // Institution Redirect
      if (role === 'institution') {
        if (
          !pathname.startsWith('/institution-dashboard') &&
          pathname.startsWith('/dashboard')
        ) {
          navigate('/institution-dashboard', { replace: true });
        }
      }

      // Judge Redirect
      else if (role === 'judge') {
        const isAllowedPath =
          pathname.startsWith('/judge-portal') ||
          pathname.startsWith('/institution-dashboard') ||
          pathname.startsWith('/evaluate/');

        if (!isAllowedPath || pathname.startsWith('/dashboard')) {
          navigate('/judge-portal', { replace: true });
          return;
        }
      }

      // Student Redirects
      if (role === 'student') {

        if (
          pathname.startsWith('/institution-dashboard') ||
          pathname.startsWith('/judge-portal')
        ) {
          navigate('/dashboard/learner', {
            replace: true,
          });
          return;
        }

        if (pathname === '/dashboard') {
          navigate('/dashboard/learner', {
            replace: true,
          });
          return;
        }
      }

      // Judge Access
      if (
        user?.email &&
        (
          localStorage.getItem('wasJudgeInvited') === 'true' ||
          localStorage.getItem('pendingJudgeRole') === 'true' ||
          pathname.startsWith('/judge-portal')
        )
      ) {
        return;
      }
    }
  }, [user, role, pathname, loading, navigate]);

  return (
    <div
      className={`relative min-h-screen flex flex-col selection:bg-[#1F8A4C] selection:text-white ${
        isDashboard || isAdmin || isCompanyModules
          ? 'bg-transparent'
          : 'bg-transparent'
      }`}
    >

      {(() => {
        const isOpportunityDetail =
          pathname.startsWith('/opportunities/') &&
          pathname !== '/opportunities' &&
          pathname !== '/opportunities/my-applications';

        const showNav =
          !isLoginPage &&
          !isPlayer &&
          !isCheckout &&
          !isAdmin &&
          !isHome &&
          !isResume &&
          !isVisualizer &&
          !isCareerOnboarding &&
          !isOpportunityDetail &&
          !pathname.startsWith('/evaluate/') &&
          !pathname.startsWith('/institution-dashboard') &&
          !pathname.startsWith('/judge-portal') &&
          !isHire;

        return showNav && <TopBar />;
      })()}

      {/* at least a screen tall, so the footer never starts on screen and jumps down as a page loads */}
      <main className="flex-grow min-h-[100svh]">
        <Suspense fallback={<PageLoader />}>
          {/* A new key resets the boundary after a crash. Portal areas share one key so their layout
              (sidebar) stays mounted while moving between their pages. */}
          <ErrorBoundary key={PORTAL_AREAS.find((a) => pathname === a || pathname.startsWith(`${a}/`)) || pathname}>
            <Routes>
              {/* The home page is the new STUDLYF hackathon home; the previous landing page lives at /classic */}
              {/* Signed out: the story page with Sign up / Log in. Signed in: the home page. */}
              <Route path="/" element={loading ? <PageLoader /> : user ? <div className="r-under-bar"><Front /></div> : <UnifiedAuth />} />
              <Route
                path="/classic"
                element={
                  <PublicRoute>
                    <Home />
                  </PublicRoute>
                }
              />

            <Route path="/events/join-team" element={<PublicRoute><JoinTeamPage /></PublicRoute>} />

            {/* Learning */}
            <Route
              path="/learn/courses-overview"
              element={
                <ProtectedRoute>
                  <CoursesOverview />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learn/track/:trackId"
              element={
                <ProtectedRoute>
                  <TrackDetail />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learn/enroll/:trackId"
              element={
                <ProtectedRoute>
                  <EnrollmentFlow />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learn/courses"
              element={
                <Navigate
                  to="/learn/courses-overview"
                  replace
                />
              }
            />

            <Route
              path="/learn/courses/:courseId"
              element={
                <ProtectedRoute>
                  <CourseDetail />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learn/course-player/:courseId"
              element={
                <ProtectedRoute>
                  <CoursePlayer />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learn/career-fit"
              element={
                <ProtectedRoute>
                  <CareerFit />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learn/assessment-intro"
              element={
                <Navigate to="/dashboard" replace />
              }
            />

            <Route
              path="/learn/assessment"
              element={
                <Navigate to="/dashboard" replace />
              }
            />

            <Route
              path="/learn/company-modules"
              element={
                <ProtectedRoute>
                  <CompanyModules />
                </ProtectedRoute>
              }
            />

            {/* Visualizers */}
            <Route path="/stack" element={<ProtectedRoute><StackPage /></ProtectedRoute>} />
            <Route path="/queue" element={<ProtectedRoute><QueuePage /></ProtectedRoute>} />
            <Route path="/linked-list" element={<ProtectedRoute><LinkedListPage /></ProtectedRoute>} />
            <Route path="/bst" element={<ProtectedRoute><BSTPage /></ProtectedRoute>} />
            <Route path="/hash-table" element={<ProtectedRoute><HashTablePage /></ProtectedRoute>} />

            {/* Resume + Job Prep */}
            <Route path="/resume/public/:shareId" element={<PublicResume />} />
            <Route path="/resume/public" element={<PublicResume />} />
            <Route path="/job-prep/resume-builder" element={<ProtectedRoute><ResumeBuilder /></ProtectedRoute>} />
            <Route path="/resume-builder" element={<ProtectedRoute><ResumeBuilder /></ProtectedRoute>} />
            <Route path="/resume" element={<ProtectedRoute><ResumeBuilder /></ProtectedRoute>} />
            <Route path="/job-prep/job-simulation" element={<ProtectedRoute><JobSimulation /></ProtectedRoute>} />
            <Route path="/job-prep/portfolio" element={<ProtectedRoute><PortfolioBuilder /></ProtectedRoute>} />
            <Route path="/job-prep/projects" element={<ProtectedRoute><SystemDeconstructionLab /></ProtectedRoute>} />
            <Route path="/job-prep/projects/create" element={<ProtectedRoute><SDLProjectCreate /></ProtectedRoute>} />
            <Route path="/job-prep/projects/:projectId" element={<ProtectedRoute><SDLProjectDetail /></ProtectedRoute>} />
            <Route path="/job-prep/mock-interview" element={<ProtectedRoute><MockInterview /></ProtectedRoute>} />
            <Route path="/skill-assessment" element={<Navigate to="/dashboard" replace />} />
            <Route path="/skill-assessment/history" element={<Navigate to="/dashboard" replace />} />
            <Route path="/job-prep/group-discussion" element={<ProtectedRoute><GroupDiscussion /></ProtectedRoute>} />
            <Route path="/job-prep/play-learn-earn" element={<ProtectedRoute><PlayLearnEarn /></ProtectedRoute>} />

            {/* Dashboard */}
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  {role === 'institution' ? (
                    <Navigate
                      to="/institution-dashboard"
                      replace
                    />
                  ) : (
                    <Navigate
                      to="/dashboard/learner"
                      replace
                    />
                  )}
                </ProtectedRoute>
              }
            />


            <Route path="/about" element={<About />} />
            {/* Legal pages: public for everyone, signed in or not (PublicRoute would redirect signed-in users) */}
            <Route path="/privacy" element={<PrivacyPolicy />} />
            <Route path="/privacy-policy" element={<Navigate to="/privacy" replace />} />
            <Route path="/terms" element={<TermsAndConditions />} />
            <Route path="/blog" element={<Blog />} />
            <Route path="/feature-preview/:id" element={<PublicRoute><FeaturePreview /></PublicRoute>} />
            <Route path="/login" element={<PublicRoute><UnifiedAuth /></PublicRoute>} />
            <Route path="/signup" element={<PublicRoute><UnifiedAuth /></PublicRoute>} />
            <Route path="/judge-invitation" element={<JudgeInvitation />} />
            <Route path="/institution/judge" element={<JudgeInvitation />} />
            <Route path="/ai-tools" element={<AITools />} />
            <Route path="/studott" element={<StudOTT />} />
            <Route path="/studhub" element={<StudHub />} />
            <Route path="/student-discounts" element={<StudentDiscounts />} />
            <Route path="/student-schemes" element={<StudentSchemes />} />
            <Route path="/scholarships" element={<Scholarships />} />
            <Route path="/h" element={<HackIndex />} />
            <Route path="/h/host" element={<HackHostHome />} />
            <Route path="/h/host/new" element={<HackHostNew />} />
            <Route path="/h/host/:id" element={<HackHostManage />} />
            <Route path="/h/judge" element={<HackJudge />} />
            <Route path="/h/endorse/:token" element={<HackEndorse />} />
            <Route path="/h/admin/reviews" element={<HackAdminReviews />} />
            <Route path="/h/results/:id" element={<HackResults />} />
            <Route path="/h/:id" element={<HackBuilder />} />
            <Route path="/proof" element={<ProofPage />} />
            <Route path="/card/:id" element={<ProofCardPage />} />
            <Route path="/jobs" element={<JobsPage />} />
            <Route path="/jobs/:id" element={<JobDetailPage />} />
            <Route path="/hire" element={<HireLanding />} />
            <Route path="/hire/app" element={<HireHome />} />
            <Route path="/hire/app/jobs" element={<HireJobs />} />
            <Route path="/hire/app/jobs/new" element={<HireJobForm />} />
            <Route path="/hire/app/jobs/:id" element={<HireJob />} />
            <Route path="/hire/app/jobs/:id/edit" element={<HireJobForm />} />
            <Route path="/hire/app/talent" element={<HireTalent />} />
            <Route path="/hire/app/inbox" element={<HireInbox />} />
            <Route path="/hire/app/inbox/:id" element={<HireInbox />} />
            <Route path="/hire/app/billing" element={<HireBilling />} />
            <Route path="/hire/app/settings" element={<HireSettings />} />
            <Route path="/verify" element={<HackVerify />} />
            <Route path="/verify/:id" element={<HackVerify />} />
            <Route path="/resume/:shareId" element={<PublicResumeView />} />
            <Route path="/fix-role" element={<RoleFixer />} />
            <Route path="/forgot-password" element={<PublicRoute><ForgotPassword /></PublicRoute>} />
            <Route path="/reset-password" element={<PublicRoute><ResetPassword /></PublicRoute>} />
            <Route path="/verify-email" element={<PublicRoute><VerifyEmail /></PublicRoute>} />
            <Route path="/dashboard/learner" element={<ProtectedRoute><DashboardHome /></ProtectedRoute>} />
            <Route path="/dashboard/profile" element={<ProtectedRoute><LearnerDashboard /></ProtectedRoute>} />
            <Route path="/profile/:userId" element={<PublicProfile />} />
            <Route path="/dashboard/partner" element={<ProtectedRoute><PartnerDashboard /></ProtectedRoute>} />
            <Route path="/dashboard/my-courses" element={<ProtectedRoute><MyCourses /></ProtectedRoute>} />

            {/* Opportunities */}
            <Route path="/opportunities" element={<ProtectedRoute><OpportunitiesList /></ProtectedRoute>} />
            <Route path="/opportunities/my-applications" element={<ProtectedRoute><MyApplications /></ProtectedRoute>} />
            <Route path="/opportunities/invitations" element={<ProtectedRoute><HrInvitations /></ProtectedRoute>} />
            <Route path="/notifications" element={<Navigate to="/opportunities/my-applications" replace />} />
            <Route path="/opportunities/:id" element={<ProtectedRoute><OpportunityDetails /></ProtectedRoute>} />
            <Route path="/opportunities/:id/results" element={<ResultsPage />} />

            {/* Community */}
            <Route path="/community" element={<ProtectedRoute><CommunityFeed /></ProtectedRoute>} />
            <Route path="/community/submit" element={<ProtectedRoute><CommunitySubmitProject /></ProtectedRoute>} />
            <Route path="/community/top-builders" element={<ProtectedRoute><CommunityTopBuilders /></ProtectedRoute>} />
            <Route path="/community/:postId" element={<ProtectedRoute><CommunityProjectDetail /></ProtectedRoute>} />

            {/* Course Projects - Student */}
            <Route path="/courses/:courseId/submit-project" element={<ProtectedRoute><SubmitCourseProject /></ProtectedRoute>} />
            <Route path="/courses/:courseId/my-projects" element={<ProtectedRoute><MyCourseProjects /></ProtectedRoute>} />

            {/* Events */}
            <Route path="/events/:eventId" element={<ProtectedRoute><EventHub /></ProtectedRoute>} />
            <Route path="/events/:eventId/hub" element={<ProtectedRoute><EventHub /></ProtectedRoute>} />
            <Route path="/events/:eventId/package" element={<ProtectedRoute><EventPackagePage /></ProtectedRoute>} />
            <Route path="/events/:eventId/package/card" element={<ProtectedRoute><ParticipantCardPage /></ProtectedRoute>} />
            <Route path="/events/:eventId/portal" element={<ProtectedRoute><ParticipantPortal /></ProtectedRoute>} />
            <Route path="/events/:eventId/card" element={<ProtectedRoute><ParticipantCardPage /></ProtectedRoute>} />
            <Route path="/events/:eventId/quiz/:quizId" element={<ProtectedRoute><EventQuizPage /></ProtectedRoute>} />

            {/* Institution */}
            <Route path="/institution-dashboard/*" element={<ProtectedRoute><InstitutionDashboard /></ProtectedRoute>} />

            {/* Judge */}
            <Route path="/judge-portal/*" element={<ProtectedRoute><JudgePortalLayout /></ProtectedRoute>} />

            {/* Evaluation */}
            <Route path="/evaluate/:token" element={<EvaluationPage />} />

            {/* Misc */}
            <Route path="/roadmaps" element={<RoadmapClone />} />
            <Route path="/roadmaps/:roleId" element={<RoadmapClone />} />
            <Route path="/roadmap/:skillId" element={<ProtectedRoute><RoadmapPage /></ProtectedRoute>} />
            <Route path="/goal-selector" element={<ProtectedRoute><GoalSelector /></ProtectedRoute>} />
            <Route path="/learn/cart" element={<ProtectedRoute><Cart /></ProtectedRoute>} />
            <Route path="/learn/checkout" element={<ProtectedRoute><Checkout /></ProtectedRoute>} />
            <Route path="/learn/career-onboarding" element={<ProtectedRoute><CareerOnboarding /></ProtectedRoute>} />

            {/* Lazy */}
            <Route path="/verify/:id" element={<HackVerify />} />

            {/* Admin */}
            <Route
              path="/admin"
              element={
                <AdminProtectedRoute allowedRoles={['super_admin', 'admin', 'institution']}>
                  <AdminLayout />
                </AdminProtectedRoute>
              }
            >
              <Route
                index
                element={
                  <Navigate
                    to="/admin/dashboard"
                    replace
                  />
                }
              />

              <Route path="dashboard" element={<AdminDashboardOverview />} />
              <Route path="students" element={<AdminStudentManagement />} />
              <Route path="courses" element={<AdminCourseManagement />} />
              <Route path="assessments" element={<AdminAssessmentManagement />} />
              <Route path="sdl-projects" element={<AdminSDLManagement />} />
              <Route path="analytics" element={<AdminAnalytics />} />
              <Route path="mentors" element={<AdminMentorManagement />} />
              <Route path="companies" element={<AdminCompanyManagement />} />
              <Route path="opportunities" element={<AdminOpportunitiesApproval />} />
              <Route path="payments" element={<AdminPaymentManagement />} />
              <Route path="resumes" element={<AdminResumeManagement />} />
              <Route path="ads" element={<AdsManagement />} />
              <Route path="course-projects" element={<CourseProjectsReview />} />
              <Route path="course-projects/:submissionId/evaluate" element={<EvaluateProject />} />
              <Route path="audit-logs" element={<AdminAuditLogs />} />
              <Route path="organizers" element={<AdminOrganizerApprovals />} />
              <Route path="published-results" element={<AdminPublishedResults />} />

              <Route
                path="settings"
                element={
                  <div className="p-8">
                    <h1>System Settings Coming Soon</h1>
                  </div>
                }
              />
            </Route>
          </Routes>
        </ErrorBoundary>
        </Suspense>
      </main>

      <SmoothScroll />
      {!isHackArea && !isHire && pathname !== '/' && <RightHoverPanel />}

      {(() => {
        const isOpportunityDetail =
          pathname.startsWith('/opportunities/') &&
          pathname !== '/opportunities' &&
          pathname !== '/opportunities/my-applications';

        const hideFooter =
          isLoginPage ||
          isPlayer ||
          isCheckout ||
          isAdmin ||
          pathname.startsWith('/evaluate/') ||
          pathname.startsWith('/institution-dashboard') ||
          pathname.startsWith('/judge-portal') ||
          isHire;

        return !hideFooter && <ReceiptFooter />;
      })()}
    </div>
  );
};

const AppWrapper: React.FC = () => {
  // "hello" greets the first open of each browser session (any click or key skips it)
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    try {
      // The hackathon area (/h, /verify) opens straight away: people arrive from shared links
      const hash = window.location.hash || '';
      if (/^#\/(h(\/|$|\?)|verify)/.test(hash)) return false;
      return sessionStorage.getItem('studlyf_splash_shown') !== '1';
    } catch (e) {
      return true;
    }
  });

  const handleSplashFinish = () => {
    try { sessionStorage.setItem('studlyf_splash_shown', '1'); } catch (e) {}
    setShowSplash(false);
  };

  return (
    <HeroUIProvider>
      <HelmetProvider>
        <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <AuthProvider>
            <DashboardDataProvider>
              <ScrollToTop />
              <Suspense fallback={null}>
                {showSplash ? (
                  <HelloSplash onFinish={handleSplashFinish} />
                ) : (
                  <>
                    <App />
                    <Suspense fallback={null}><WelcomeGate /></Suspense>
                  </>
                )}
              </Suspense>
            </DashboardDataProvider>
          </AuthProvider>
        </Router>
      </HelmetProvider>
    </HeroUIProvider>
  );
};

export default AppWrapper;
