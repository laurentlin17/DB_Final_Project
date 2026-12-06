import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, HelpCircle, KeyRound, ShieldAlert } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { extractApiError } from "../api/client";
import { NYCULogo } from "../components/NYCULogo";
import { UserTypeBadge } from "../components/StatusBadge";

const FEATURED_DEMO_IDS = ["313510001", "T001", "A001"];

export function LoginPage() {
  const { demoUsers, login } = useAuth();
  const navigate = useNavigate();
  const [userId, setUserId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showResetInfo, setShowResetInfo] = useState(false);

  const featuredUsers = FEATURED_DEMO_IDS.map((id) =>
    demoUsers.find((u) => u.user_id === id)
  ).filter((u): u is NonNullable<typeof u> => Boolean(u));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(userId.trim());
      navigate("/classrooms");
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async (id: string) => {
    setError(null);
    setSubmitting(true);
    try {
      await login(id);
      navigate("/classrooms");
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white">
      {/* Left Brand Hero (NYCU Ultramarine #0033A0 per Brand Guidelines P.01 / P.12) */}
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
          <span>NYCU Portal SSO (Demo)</span>
        </div>

        {/* Subtle geometric "The Light" corner accent */}
        <div
          className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-white/5"
          aria-hidden="true"
        />
      </div>

      {/* Right Login Panel */}
      <div className="flex-1 flex items-center justify-center p-8 lg:p-16 bg-nycu-surface">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-gray-900">單一入口登入（模擬 SSO）</h2>
              <p className="text-xs text-nycu-silver mt-1">
                請輸入學號或教職員工編號，系統將自動辨識身分權限（學生／教師／管理者）。
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  學號 / 教職員工編號（user_id）
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-nycu-silver absolute left-3.5 top-1/2 -translate-y-1/2" />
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

            {/* A.2 Password Reset Info */}
            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => setShowResetInfo((v) => !v)}
                className="inline-flex items-center gap-1 text-nycu-silver hover:text-nycu-blue transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                忘記或重設密碼？
              </button>
              <span className="text-nycu-silver">免密碼 Demo 模式</span>
            </div>

            {showResetInfo && (
              <div className="mt-3 p-3 rounded-lg bg-nycu-blue-light/60 border border-nycu-blue/20 text-xs text-gray-700 leading-relaxed">
                正式上線後將串接<strong>陽明交大單一入口（NYCU Portal SSO）</strong>，本系統不儲存密碼。如需變更密碼，請前往校務單一入口網站辦理。
              </div>
            )}
          </div>

          {/* Quick Demo Role Login Cards */}
          <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
            <div className="text-xs font-bold text-gray-800 mb-3">
              Demo 快速切換登入（測試資料 `APP_USER`）
            </div>
            <div className="space-y-2">
              {featuredUsers.map((u) => (
                <button
                  key={u.user_id}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickLogin(u.user_id)}
                  className="w-full p-3 rounded-xl border border-gray-200 hover:border-nycu-blue hover:bg-nycu-blue-light/40 flex items-center justify-between transition-all text-left"
                >
                  <div>
                    <div className="text-sm font-semibold text-gray-900">
                      {u.name}{" "}
                      <span className="font-mono text-xs text-nycu-silver font-normal">
                        {u.user_id}
                      </span>
                    </div>
                    <div className="text-xs text-nycu-silver">{u.dept}</div>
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
