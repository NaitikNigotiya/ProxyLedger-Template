import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './hooks/useAuth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from './firebase';
import { ToastProvider } from './hooks/useToast';

// Layout and guard imports
import { ProtectedRoute } from './components/ProtectedRoute';
import { AppLayout } from './components/layout/AppLayout';

// Page component imports
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { FriendsPage } from './pages/FriendsPage';
import { FriendProfilePage } from './pages/FriendProfilePage';
import { SubjectsPage } from './pages/SubjectsPage';
import { SubjectDetailPage } from './pages/SubjectDetailPage';
import { SemestersPage } from './pages/SemestersPage';
import { SemesterDetailPage } from './pages/SemesterDetailPage';
import { AddProxyPage } from './pages/AddProxyPage';
import { BulkEntryPage } from './pages/BulkEntryPage';
import { HistoryPage } from './pages/HistoryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ArchivePage } from './pages/ArchivePage';
import { SettingsPage } from './pages/SettingsPage';

// Import CSS design system stylesheets
import './styles/globals.css';
import './styles/components.css';

function App() {
  const { user } = useAuth();

  // Dark mode: on app load, read user's profile darkMode field from Firestore
  // and apply/remove "dark" class on document.documentElement
  useEffect(() => {
    if (!user) return;

    const fetchThemePreference = async () => {
      try {
        const docRef = doc(db, 'users', user.uid, 'profile', 'data');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && data.darkMode === true) {
            document.documentElement.classList.add('dark');
            document.documentElement.setAttribute('data-theme', 'dark');
          } else {
            document.documentElement.classList.remove('dark');
            document.documentElement.removeAttribute('data-theme');
          }
        }
      } catch (error) {
        console.error('Error loading theme preference from Firestore:', error);
      }
    };

    fetchThemePreference();
  }, [user]);

  return (
    <ToastProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Login Route */}
          <Route path="/login" element={<LoginPage />} />

          {/* Redirect root "/" to "/dashboard" */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />

          {/* Protected layout route wrapping all internal application pages */}
          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/friends" element={<FriendsPage />} />
            <Route path="/friends/:id" element={<FriendProfilePage />} />
            <Route path="/subjects" element={<SubjectsPage />} />
            <Route path="/subjects/:id" element={<SubjectDetailPage />} />
            <Route path="/semesters" element={<SemestersPage />} />
            <Route path="/semesters/:id" element={<SemesterDetailPage />} />
            <Route path="/add-proxy" element={<AddProxyPage />} />
            <Route path="/bulk-entry" element={<BulkEntryPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/archive" element={<ArchivePage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>

          {/* Unmatched routes redirect back to dashboard */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
