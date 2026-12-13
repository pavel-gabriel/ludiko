import { lazy, Suspense, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import HomePage from '@/components/lobby/HomePage';
import RouteFallback from '@/components/ui/RouteFallback';

/*
 * Code-splitting: every route except the home page is lazy-loaded so the
 * initial bundle stays small (budget: docs/PLAN.md §10, checked by
 * `npm run check:size`). To add a route use:
 *   const MyPage = lazy(() => import('@/components/.../MyPage'));
 * (default export; import the file directly, not a barrel index).
 */
const ItemsPreviewPage = lazy(() => import('@/ui/items/ItemsPreviewPage'));
const FramesPreviewPage = lazy(() => import('@/ui/frames/FramesPreviewPage'));
const PracticeListPage = lazy(() => import('@/ui/session/PracticeListPage'));
const PracticePage = lazy(() => import('@/ui/session/PracticePage'));
const LearnHomePage = lazy(() => import('@/ui/learn/LearnHomePage'));
const PlacementPage = lazy(() => import('@/ui/learn/PlacementPage'));
const EvaluationReportPage = lazy(() => import('@/ui/learn/EvaluationReportPage'));
const StudyPlanPage = lazy(() => import('@/ui/studyPlan/StudyPlanPage'));
const StudyPlansPage = lazy(() => import('@/ui/studyPlan/StudyPlansPage'));
const MissionPage = lazy(() => import('@/ui/learn/MissionPage'));
const BitPage = lazy(() => import('@/ui/learn/BitPage'));
const SkillMapPage = lazy(() => import('@/ui/learn/SkillMapPage'));
const ExamPickerPage = lazy(() => import('@/ui/exam/ExamPickerPage'));
const ExamRunPage = lazy(() => import('@/ui/exam/ExamRunPage'));
const ExamGimRunPage = lazy(() => import('@/ui/exam/ExamGimRunPage'));
const ParentPage = lazy(() => import('@/ui/learn/ParentPage'));
const ProgressHistoryPage = lazy(() => import('@/ui/family/ProgressHistoryPage'));
const FamilyOverviewPage = lazy(() => import('@/ui/family/FamilyOverviewPage'));
const AlbumPage = lazy(() => import('@/ui/album/AlbumPage'));
const MascotPreviewPage = lazy(() => import('@/ui/mascot/MascotPreviewPage'));
const FamilyAccountPage = lazy(() => import('@/ui/learn/FamilyAccountPage'));
const LearnPreviewPage = lazy(() => import('@/ui/learn/LearnPreviewPage'));
const ProfilePickerPage = lazy(() => import('@/components/profiles/ProfilePickerPage'));
const SinglePlayerPage = lazy(() => import('@/components/lobby/SinglePlayerPage'));
const MultiplayerPage = lazy(() => import('@/components/lobby/MultiplayerPage'));
const SettingsPage = lazy(() => import('@/components/lobby/SettingsPage'));
const CreditsPage = lazy(() => import('@/components/lobby/CreditsPage'));
// Legal pages (DRAFT pending lawyer review): text in src/legal/*
const PrivacyPage = lazy(() => import('@/components/legal/PrivacyPage'));
const TermsPage = lazy(() => import('@/components/legal/TermsPage'));
const CreateRoom = lazy(() => import('@/components/lobby/CreateRoom'));
const JoinRoom = lazy(() => import('@/components/lobby/JoinRoom'));
const LobbyPage = lazy(() => import('@/components/lobby/LobbyPage'));
const ChallengePage = lazy(() => import('@/ui/older/ChallengePage'));
const GameRouter = lazy(() => import('@/components/games/GameRouter'));
const InteractiveSetupPage = lazy(() => import('@/components/lobby/InteractiveSetupPage'));
const InteractiveGamePage = lazy(
  () => import('@/components/games/InteractiveGame/InteractiveGamePage'),
);
const AdminDashboard = lazy(() => import('@/components/admin/AdminDashboard'));
const TeacherLogin = lazy(() => import('@/components/teacher/TeacherLogin'));
const TeacherDashboard = lazy(() => import('@/components/teacher/TeacherDashboard'));
const SessionConfig = lazy(() => import('@/components/teacher/SessionConfig'));
const SessionDetail = lazy(() => import('@/components/teacher/SessionDetail'));
const TeacherLiveDashboard = lazy(() => import('@/components/teacher/TeacherLiveDashboard'));
const SessionResults = lazy(() => import('@/components/teacher/SessionResults'));
// Classroom (docs/CLASSROOM.md): classes, heatmap, assignments; the child's class assignment page
const ClassesPage = lazy(() => import('@/components/teacher/classes/ClassesPage'));
const ClassPage = lazy(() => import('@/components/teacher/classes/ClassPage'));
const ClassCodesPage = lazy(() => import('@/components/teacher/classes/ClassCodesPage'));
const ClassAssignmentPage = lazy(() => import('@/ui/learn/ClassAssignmentPage'));
// "Cei mici" (3–6 ani, docs/LITTLE.md): the little-kids home and the game runner, each game its own lazy chunk
const LittleHomePage = lazy(() => import('@/little/LittleHomePage'));
const LittleGamePage = lazy(() => import('@/little/LittleGamePage'));
const NotFoundPage = lazy(() => import('@/components/lobby/NotFoundPage'));
/* Fixture pages that swap in fake APIs and REPLACE this device's local profiles: dev server only, never in the
   production build (a shared link to them would wipe a child's progress; docs/SECURITY.md S-08). */
const DevClassroomPage = import.meta.env.DEV ? lazy(() => import('@/classroom/dev/DevClassroomPage')) : null;
const DevFamilyPage = import.meta.env.DEV ? lazy(() => import('@/family/dev/DevFamilyPage')) : null;
/* Admin usage view on fixture data (no admin sign-in needed to look at it): dev server only */
const DevUsagePage = import.meta.env.DEV ? lazy(() => import('@/telemetry/dev/DevUsagePage')) : null;

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

/** All application routes — add new pages here */
export default function AppRoutes() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Player routes */}
          <Route path="/" element={<HomePage />} />
          <Route path="/profiles" element={<ProfilePickerPage />} />

          {/* Practice sessions (Phase 1A) */}
          <Route path="/practice" element={<PracticeListPage />} />
          <Route path="/practice/:skillId" element={<PracticePage />} />

          {/* Learner area (Phase 1A): check -> mission -> map, and the parent summary */}
          <Route path="/learn" element={<LearnHomePage />} />
          <Route path="/learn/check/:subject" element={<PlacementPage />} />
          <Route path="/learn/report/:subject" element={<EvaluationReportPage />} />
          <Route path="/learn/plan/:planId" element={<StudyPlanPage />} />
          <Route path="/learn/plans" element={<StudyPlansPage />} />
          <Route path="/learn/mission/:subject" element={<MissionPage />} />
          <Route path="/learn/bit/:subject/:index" element={<BitPage />} />
          <Route path="/learn/map/:subject" element={<SkillMapPage />} />
          <Route path="/learn/challenge" element={<ChallengePage />} />
          <Route path="/learn/parent" element={<ParentPage />} />
          <Route path="/learn/parent/history" element={<ProgressHistoryPage />} />
          <Route path="/learn/family" element={<FamilyOverviewPage />} />
          <Route path="/learn/exam" element={<ExamPickerPage />} />
          <Route path="/learn/exam/:exam/:test" element={<ExamRunPage />} />
          <Route path="/learn/exam/:exam/:test/:variant" element={<ExamGimRunPage />} />
          <Route path="/learn/album" element={<AlbumPage />} />
          <Route path="/learn/account" element={<FamilyAccountPage />} />
          <Route path="/learn/class/:assignmentId" element={<ClassAssignmentPage />} />

          {/* "Cei mici" (3–6 ani): solo games, voice first */}
          <Route path="/mici" element={<LittleHomePage />} />
          <Route path="/mici/:game" element={<LittleGamePage />} />

          {/* Dev previews (Phase 0) */}
          <Route path="/dev/learn" element={<LearnPreviewPage />} />
          <Route path="/dev/mascot" element={<MascotPreviewPage />} />
          {DevClassroomPage && <Route path="/dev/classroom" element={<DevClassroomPage />} />}
          {DevFamilyPage && <Route path="/dev/family" element={<DevFamilyPage />} />}
          {DevUsagePage && <Route path="/dev/usage" element={<DevUsagePage />} />}
          <Route path="/dev/frames" element={<FramesPreviewPage />} />
          <Route path="/dev/items" element={<ItemsPreviewPage />} />
          <Route path="/singleplayer" element={<SinglePlayerPage />} />
          <Route path="/multiplayer" element={<MultiplayerPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/credits" element={<CreditsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/create" element={<CreateRoom />} />
          <Route path="/join" element={<JoinRoom />} />
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/interactive" element={<InteractiveSetupPage />} />
          <Route path="/game" element={<GameRouter />} />
          <Route path="/game/interactive" element={<InteractiveGamePage />} />

          {/* Admin route — PIN-protected, owner only */}
          <Route path="/admin" element={<AdminDashboard />} />

          {/* Teacher routes */}
          <Route path="/teacher/login" element={<TeacherLogin />} />
          <Route path="/teacher" element={<TeacherDashboard />} />
          <Route path="/teacher/session/new" element={<SessionConfig />} />
          <Route path="/teacher/session/:sessionId/edit" element={<SessionConfig />} />
          <Route path="/teacher/session/:sessionId" element={<SessionDetail />} />
          <Route path="/teacher/live/:sessionId" element={<TeacherLiveDashboard />} />
          <Route path="/teacher/results/:sessionId" element={<SessionResults />} />
          <Route path="/teacher/classes" element={<ClassesPage />} />
          <Route path="/teacher/classes/:classId" element={<ClassPage />} />
          <Route path="/teacher/classes/:classId/codes" element={<ClassCodesPage />} />

          {/* Anything else: a friendly "page not found" (public/404.html restores deep links first) */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}
