import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldAlert,
  User,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { api, extractApiError } from "../api/client";
import { NYCULogo } from "../components/NYCULogo";
import { UserTypeBadge } from "../components/StatusBadge";

const FEATURED_DEMO_IDS = ["313510001", "T001", "A001"];
const DEFAULT_DEMO_PASSWORD = "nycu1234";

export function LoginPage() {
  const { demoUsers, login } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "reset">("login");

  // Login form state
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Reset password form state (A.2)
  const [resetUserId, setResetUserId] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const featuredUsers = FEATURED_DEMO_IDS.map((id) =>
    demoUsers.find((u) => u.user_id === id)
  ).filter((u): u is NonNullable<typeof u> => Boolean(u));

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await login(userId.trim(), password);
      navigate("/classrooms");
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (newPassword !== confirmPassword) {
      setError("兩次輸入的新密碼不一致。");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post<{ message: string }>("/auth/reset-password/", {
        user_id: resetUserId.trim(),
        email: resetEmail.trim(),
        new_password: newPassword,
      });
      setSuccessMsg(res.data.message);
      setUserId(resetUserId.trim());
      setPassword("");
      setResetUserId("");
      setResetEmail("");
      setNewPassword("");
      setConfirmPassword("");
      setMode("login");
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleFillDemo = (id: string) => {
    setMode("login");
    setError(null);
    setUserId(id);
    setPassword(DEFAULT_DEMO_PASSWORD);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white">
      {/* Left Brand Hero (NYCU Ultramarine #0033A0) */}
      <div className="lg:w-[46%] bg-nycu-blue text-white p-10 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <NYCULogo variant="inverse" showSubtitle={false} />

        <div className="my-12 lg:my-0 space-y-5 relative z-10">
          <div className="inline-block text-xs font-semibold tracking-widest uppercase px-3 py-1 rounded border border-white/30 bg-white/10">
            Kaohsiung Campus · Classroom Booking
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold leading-snug tracking-wide">
            國立陽明交通大學
            <br />
            高雄校區校屬教學館
            <br />
            教室場地借用管理系統
          </h1>
          <p className="text-white/80 text-sm leading-relaxed max-w-md">
            整合即時空檔查詢、週行事曆佔用分色、固定設備篩選與線上審核機制。所有商業規則（BR6–BR15）由 MySQL 資料庫層即時驗證把關。
          </p>
        </div>

        <div className="text-xs text-white/60 flex items-center justify-between relative z-10">
          <span>學士後電子與光子學士學位學程｜資料庫管理期末專題</span>
          <span>PBKDF2 密碼驗證 + JWT</span>
        </div>

        <div
          className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-white/5"
          aria-hidden="true"
        />
      </div>

      {/* Right Auth Panel */}
      <div className="flex-1 flex items-center justify-center p-8 lg:p-16 bg-nycu-surface">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-sm">
            {mode === "login" ? (
              <>
                <div className="mb-6">
                  <h2 className="text-xl font-bold text-gray-900">系統登入</h2>
                  <p className="text-xs text-nycu-silver mt-1">
                    請輸入學號／教職員工編號與密碼進行身分驗證（學生／教師／管理者）。
                  </p>
                </div>

                {successMsg && (
                  <div className="mb-4 flex items-start gap-2 p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-800">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-teal-600" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      學號 / 教職員工編號
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-nycu-silver absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userId}
                        onChange={(e) => setUserId(e.target.value)}
                        placeholder="例如：313510001、T001、A001"
                        className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-nycu-blue/20 focus:border-nycu-blue"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                      密碼
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-nycu-silver absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="請輸入密碼"
                        className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-nycu-blue/20 focus:border-nycu-blue"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-nycu-silver hover:text-gray-700"
                        tabIndex={-1}
                        title={showPassword ? "隱藏密碼" : "顯示密碼"}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    {submitting ? "驗證中..." : "登入系統"}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* A.2 Password Reset Switch */}
                <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("reset");
                      setError(null);
                      setSuccessMsg(null);
                      setResetUserId(userId);
                    }}
                    className="inline-flex items-center gap-1 text-nycu-blue hover:underline font-medium"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    忘記或重設密碼？
                  </button>
                  <span className="text-nycu-silver">
                    預設測試密碼：<code className="font-mono text-gray-700">{DEFAULT_DEMO_PASSWORD}</code>
                  </span>
                </div>
              </>
            ) : (
              <>
                <div className="mb-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-nycu-silver hover:text-nycu-blue mb-3"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    返回登入
                  </button>
                  <h2 className="text-xl font-bold text-gray-900">重設密碼（A.2）</h2>
                  <p className="text-xs text-nycu-silver mt-1">
                    請輸入帳號與系統內註冊的學校 Email 驗證身分後設定新密碼。
                  </p>
                </div>

                <form onSubmit={handleResetSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      學號 / 教職員工編號
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-nycu-silver absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={resetUserId}
                        onChange={(e) => setResetUserId(e.target.value)}
                        placeholder="例如：313510001"
                        className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      註冊 Email（核對 APP_USER.email）
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-nycu-silver absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="例如：xm.wang@nycu.edu.tw"
                        className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                      />
                    </div>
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
                      className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      確認新密碼
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                    />
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                      <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    {submitting ? "重設中..." : "確認重設密碼"}
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Demo Test Accounts (Click to auto-fill credentials into form) */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold text-gray-800">
                測試帳號一鍵填入（APP_USER）
              </span>
              <span className="text-[11px] text-nycu-silver">點擊帶入帳號與預設密碼</span>
            </div>
            <div className="space-y-2">
              {featuredUsers.map((u) => (
                <button
                  key={u.user_id}
                  type="button"
                  onClick={() => handleFillDemo(u.user_id)}
                  className="w-full p-3 rounded-xl border border-gray-200 hover:border-nycu-blue hover:bg-nycu-blue-light/40 flex items-center justify-between transition-all text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-gray-900">
                      {u.name}{" "}
                      <span className="font-mono text-xs text-nycu-silver font-normal">
                        {u.user_id}
                      </span>
                    </div>
                    <div className="text-xs text-nycu-silver">{u.email}</div>
                  </div>
                  <UserTypeBadge userType={u.user_type} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
