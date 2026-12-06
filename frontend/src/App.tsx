import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import { ClassroomsPage } from "./pages/ClassroomsPage";
import { ClassroomDetailPage } from "./pages/ClassroomDetailPage";
import { CalendarPage } from "./pages/CalendarPage";
import { ApplyPage } from "./pages/ApplyPage";
import { MyApplicationsPage } from "./pages/MyApplicationsPage";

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
          </Route>
          <Route path="*" element={<Navigate to="/classrooms" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
