import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import { ClassroomsPage } from "./pages/ClassroomsPage";
import { ClassroomDetailPage } from "./pages/ClassroomDetailPage";
import { CalendarPage } from "./pages/CalendarPage";
import { ApplyPage } from "./pages/ApplyPage";
import { MyApplicationsPage } from "./pages/MyApplicationsPage";
import { AdminReviewPage } from "./pages/admin/AdminReviewPage";
import { AdminApplicationsPage } from "./pages/admin/AdminApplicationsPage";
import { AdminRegisterPage } from "./pages/admin/AdminRegisterPage";
import { AdminClassroomsPage } from "./pages/admin/AdminClassroomsPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";
import { AdminNotificationsPage } from "./pages/admin/AdminNotificationsPage";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-nycu-surface flex items-center justify-center text-sm text-nycu-silver">
        載入系統中...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (user?.user_type !== "管理者") {
    return <Navigate to="/classrooms" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/classrooms" replace />} />
            <Route path="classrooms" element={<ClassroomsPage />} />
            <Route path="classrooms/:roomId" element={<ClassroomDetailPage />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="apply" element={<ApplyPage />} />
            <Route path="my-applications" element={<MyApplicationsPage mode="applicant" />} />
            <Route path="advised-applications" element={<MyApplicationsPage mode="advisor" />} />

            {/* Admin Portal (Modules E-J) */}
            <Route
              path="admin/review"
              element={
                <AdminRoute>
                  <AdminReviewPage />
                </AdminRoute>
              }
            />
            <Route
              path="admin/applications"
              element={
                <AdminRoute>
                  <AdminApplicationsPage />
                </AdminRoute>
              }
            />
            <Route
              path="admin/register"
              element={
                <AdminRoute>
                  <AdminRegisterPage />
                </AdminRoute>
              }
            />
            <Route
              path="admin/classrooms"
              element={
                <AdminRoute>
                  <AdminClassroomsPage />
                </AdminRoute>
              }
            />
            <Route
              path="admin/users"
              element={
                <AdminRoute>
                  <AdminUsersPage />
                </AdminRoute>
              }
            />
            <Route
              path="admin/notifications"
              element={
                <AdminRoute>
                  <AdminNotificationsPage />
                </AdminRoute>
              }
            />
          </Route>
          <Route path="*" element={<Navigate to="/classrooms" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
