import { FormEvent, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bell,
  Building2,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  Database,
  FilePlus2,
  KeyRound,
  LogOut,
  Settings2,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, extractApiError } from "../api/client";
import { NYCULogo } from "./NYCULogo";
import { UserTypeBadge } from "./StatusBadge";

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Change password modal state
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdSuccess, setPwdSuccess] = useState<string | null>(null);
  const [pwdSaving, setPwdSaving] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdSuccess(null);
    if (newPassword !== confirmPassword) {
      setPwdError("兩次輸入的新密碼不一致。");
      return;
    }
    setPwdSaving(true);
    try {
      const res = await api.post<{ message: string }>("/auth/change-password/", {
        old_password: oldPassword,
        new_password: newPassword,
      });
      setPwdSuccess(res.data.message);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwdError(extractApiError(err).message);
    } finally {
      setPwdSaving(false);
    }
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? "bg-nycu-blue text-white"
        : "text-gray-700 hover:bg-nycu-blue-light hover:text-nycu-blue"
    }`;

  return (
    <div className="min-h-screen bg-nycu-surface flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-gray-200 px-6 h-16 flex items-center justify-between">
        <NYCULogo variant="color" />

        {user && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setPwdModalOpen(true);
                setPwdError(null);
                setPwdSuccess(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 text-gray-700 hover:border-nycu-blue hover:text-nycu-blue bg-white transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" />
              變更密碼
            </button>

            <div className="h-6 w-px bg-gray-200" />

            <div className="flex items-center gap-2.5">
              <div className="text-right hidden sm:block">
                <div className="text-sm font-semibold text-gray-900 leading-tight">
                  {user.name}
                </div>
                <div className="text-xs text-nycu-silver font-mono">{user.user_id}</div>
              </div>
              <UserTypeBadge userType={user.user_type} />
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-lg text-nycu-silver hover:text-red-600 hover:bg-red-50 transition-colors"
              title="登出"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      <div className="flex flex-1 max-w-[1440px] w-full mx-auto">
        {/* Left Sidebar */}
        <aside className="w-60 shrink-0 bg-white border-r border-gray-200 p-4 hidden md:flex flex-col justify-between">
          <nav className="space-y-1">
            <div className="px-3 pb-2 text-[11px] font-semibold text-nycu-silver uppercase tracking-wider">
              教室查詢與借用
            </div>
            <NavLink to="/classrooms" className={navLinkClass}>
              <Building2 className="w-4 h-4" />
              教室列表與篩選
            </NavLink>
            <NavLink to="/calendar" className={navLinkClass}>
              <CalendarDays className="w-4 h-4" />
              週行事曆檢視
            </NavLink>
            <NavLink to="/apply" className={navLinkClass}>
              <FilePlus2 className="w-4 h-4" />
              建立借用申請
            </NavLink>
            <NavLink to="/my-applications" className={navLinkClass}>
              <ClipboardList className="w-4 h-4" />
              我的申請紀錄
            </NavLink>
            {user?.user_type === "教師" && (
              <NavLink to="/advised-applications" className={navLinkClass}>
                <UserCheck className="w-4 h-4" />
                我負責的申請
              </NavLink>
            )}

            {user?.user_type === "管理者" && (
              <div className="pt-5 mt-5 border-t border-gray-100 space-y-1">
                <div className="px-3 pb-2 text-[11px] font-semibold text-nycu-blue uppercase tracking-wider">
                  管理者後台（app_admin）
                </div>
                <NavLink to="/admin/review" className={navLinkClass}>
                  <CheckSquare className="w-4 h-4" />
                  申請審核管理
                </NavLink>
                <NavLink to="/admin/applications" className={navLinkClass}>
                  <Database className="w-4 h-4" />
                  全部借用紀錄
                </NavLink>
                <NavLink to="/admin/register" className={navLinkClass}>
                  <CalendarPlus className="w-4 h-4" />
                  代借與課表匯入
                </NavLink>
                <NavLink to="/admin/classrooms" className={navLinkClass}>
                  <Settings2 className="w-4 h-4" />
                  教室與設備維護
                </NavLink>
                <NavLink to="/admin/users" className={navLinkClass}>
                  <Users className="w-4 h-4" />
                  使用者與權限
                </NavLink>
                <NavLink to="/admin/notifications" className={navLinkClass}>
                  <Bell className="w-4 h-4" />
                  系統通知紀錄
                </NavLink>
              </div>
            )}
          </nav>

          <div className="pt-4 border-t border-gray-100 text-[11px] text-nycu-silver px-2 leading-relaxed">
            <div>NYCU 高雄校區校屬教學館</div>
            <div>
              資料庫連線：
              <span className="font-mono text-nycu-blue font-semibold">
                {user?.user_type === "管理者" ? "app_admin" : "app_applicant"}
              </span>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-6 md:p-8 min-w-0">
          <Outlet />
        </main>
      </div>

      {/* Change Password Modal */}
      {pwdModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">變更登入密碼</h2>
              <button type="button" onClick={() => setPwdModalOpen(false)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>

            {pwdSuccess && (
              <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                <span>{pwdSuccess}</span>
              </div>
            )}
            {pwdError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
                <span>{pwdError}</span>
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">目前密碼</label>
                <input
                  type="password"
                  required
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  新密碼（至少 6 碼）
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">確認新密碼</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwdModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700"
                >
                  關閉
                </button>
                <button
                  type="submit"
                  disabled={pwdSaving}
                  className="px-5 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-xs font-semibold disabled:opacity-50"
                >
                  {pwdSaving ? "更新中..." : "更新密碼"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
