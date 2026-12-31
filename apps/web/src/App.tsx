import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { lazy, useEffect } from 'react';
import { useLanguageStore } from '@/store/languageStore';
import { MainLayout } from '@/components/layout/MainLayout';
import { Login } from '@/pages/Login';
import { Dashboard } from '@/pages/Dashboard';
import { Assignments } from '@/pages/Assignments';
import { Submissions } from '@/pages/Submissions';
import { Chat } from '@/pages/Chat';
import { News } from '@/pages/News';

import { Groups } from '@/pages/Groups';
import { Profile } from '@/pages/Profile';
import { Settings } from '@/pages/Settings';
import { Tracks } from '@/pages/Tracks';
import { TrackDetail } from '@/pages/TrackDetail';
import { Achievements } from '@/pages/Achievements';



import { useAuthStore } from '@/store/authStore';
import type { UserRole } from '@/types';
import '@/store/schoolStore'; // starts class/account syncing
import '@/store/integrity'; // removes pay and tasks of deleted accounts
import { initCloud, useCloudStore } from '@/lib/cloud/ledgerSync';
import { MySchedule } from '@/pages/MySchedule';
import { Tasks } from '@/pages/Tasks';




import { Toaster } from '@/components/ui/sonner';

// Admin pages load when first opened (with a skeleton), so students and teachers download less.
const Users = lazy(() => import('@/pages/Users').then(m => ({ default: m.Users })));
const PointsAdmin = lazy(() => import('@/pages/PointsAdmin').then(m => ({ default: m.PointsAdmin })));
const CurriculumAdmin = lazy(() => import('@/pages/CurriculumAdmin').then(m => ({ default: m.CurriculumAdmin })));
const EmailBuilder = lazy(() => import('@/pages/EmailBuilder').then(m => ({ default: m.EmailBuilder })));
const Finance = lazy(() => import('@/pages/Finance').then(m => ({ default: m.Finance })));
const Backup = lazy(() => import('@/pages/Backup').then(m => ({ default: m.Backup })));
const LessonPlayer = lazy(() => import('@/pages/LessonPlayer').then(m => ({ default: m.LessonPlayer })));
const LessonEditor = lazy(() => import('@/pages/LessonEditor').then(m => ({ default: m.LessonEditor })));
const Schools = lazy(() => import('@/pages/Schools').then(m => ({ default: m.Schools })));
const SchoolDetail = lazy(() => import('@/pages/SchoolDetail').then(m => ({ default: m.SchoolDetail })));

// Protected Route component
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}

// Role-based route guard
function RoleRoute({ 
  children, 
  allowedRoles 
}: { 
  children: React.ReactNode; 
  allowedRoles: UserRole[];
}) {
  const { isAuthenticated, user } = useAuthStore();
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  if (user?.role && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return <>{children}</>;
}

function AppContent() {
  const { isRTL } = useLanguageStore();
  const role = useAuthStore(s => s.user?.role);

  // Everything lives in the database: connect for whoever is signed in. If the database says
  // there's no valid login any more (expired, removed, password changed), go back to the login page.
  const phase = useCloudStore(s => s.phase);
  const logout = useAuthStore(s => s.logout);
  useEffect(() => { if (role) void initCloud(); }, [role]);
  useEffect(() => { if (role && (phase === 'signed-out' || phase === 'no-access')) logout(); }, [role, phase, logout]);

  useEffect(() => {
    // Apply RTL direction
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';
    document.documentElement.setAttribute('dir', isRTL ? 'rtl' : 'ltr');
  }, [isRTL]);

  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/login" element={<Login />} />

      {/* Protected Routes */}
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="assignments" element={<Assignments />} />
        <Route path="submissions" element={<Submissions />} />
        <Route path="chat" element={<Chat />} />
        <Route path="news" element={<News />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="tracks" element={<Tracks />} />
        <Route path="tracks/:trackId" element={<TrackDetail />} />
        <Route path="lessons/:trackId/:lessonId" element={<LessonPlayer />} />
        <Route path="admin/lessons/:trackId/:lessonId" element={<RoleRoute allowedRoles={['admin']}><LessonEditor /></RoleRoute>} />
        <Route path="achievements" element={<Achievements />} />
        <Route path="admin/points" element={<RoleRoute allowedRoles={['admin']}><PointsAdmin /></RoleRoute>} />
        <Route path="admin/curriculum" element={<RoleRoute allowedRoles={['admin']}><CurriculumAdmin /></RoleRoute>} />
        <Route path="admin/finance" element={<RoleRoute allowedRoles={['admin']}><Finance /></RoleRoute>} />
        <Route path="admin/backup" element={<RoleRoute allowedRoles={['admin']}><Backup /></RoleRoute>} />
        <Route path="admin/email" element={<RoleRoute allowedRoles={['admin']}><EmailBuilder /></RoleRoute>} />
        
        {/* Admin only routes */}
        <Route
          path="users"
          element={
            <RoleRoute allowedRoles={['admin']}>
              <Users />
            </RoleRoute>
          }
        />
        <Route
          path="groups"
          element={
            <RoleRoute allowedRoles={['teacher', 'school_admin', 'admin']}>
              <Groups />
            </RoleRoute>
          }
        />
        <Route path="schedule" element={<RoleRoute allowedRoles={['teacher', 'student']}><MySchedule /></RoleRoute>} />
        <Route path="tasks" element={<RoleRoute allowedRoles={['teacher', 'student']}><Tasks /></RoleRoute>} />
        <Route path="schools" element={<RoleRoute allowedRoles={['admin', 'school_admin']}><Schools /></RoleRoute>} />
        <Route path="schools/:schoolId" element={<RoleRoute allowedRoles={['admin', 'school_admin']}><SchoolDetail /></RoleRoute>} />
        <Route
          path="notifications"
          element={
            <div className="p-8 text-center text-muted-foreground">
              <h2 className="text-2xl font-bold mb-4">Notifications</h2>
              <p>You have no new notifications.</p>
            </div>
          }
        />
      </Route>

      {/* Catch all */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

// When built with --base /lms/ (the demo on cmind.tech), routes live under /lms.
const ROUTER_BASE = import.meta.env.BASE_URL.startsWith('/') ? import.meta.env.BASE_URL.replace(/\/$/, '') : undefined;

function App() {
  return (
    <BrowserRouter basename={ROUTER_BASE}>
      <AppContent />
      <Toaster />
    </BrowserRouter>
  );
}

export default App;
