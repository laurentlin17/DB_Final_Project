import { FormEvent, useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Edit3,
  FilePlus2,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { api, extractApiError } from "../api/client";
import type { AppStatus, ApplicationItem, Classroom, Period } from "../types";
import { AppStatusBadge, AppTypeBadge } from "../components/StatusBadge";

interface MyApplicationsPageProps {
  mode: "applicant" | "advisor";
}

const STATUS_TABS: { label: string; value: "" | AppStatus }[] = [
  { label: "全部", value: "" },
  { label: "待審", value: "待審" },
  { label: "核准", value: "核准" },
  { label: "駁回", value: "駁回" },
  { label: "取消", value: "取消" },
];

function getModifyEligibility(app: ApplicationItem): {
  canModify: boolean;
  reason: "expired" | "within24h" | null;
} {
  if (app.status !== "待審" && app.status !== "核准") {
    return { canModify: false, reason: null };
  }
  if (!app.slots || app.slots.length === 0) {
    return { canModify: true, reason: null };
  }
  const nowMs = Date.now();
  const earliestMs = Math.min(
    ...app.slots.map((s) => new Date(`${s.use_date}T${s.start_time}:00`).getTime())
  );
  if (earliestMs <= nowMs) {
    return { canModify: false, reason: "expired" };
  }
  if (earliestMs - nowMs < 24 * 60 * 60 * 1000) {
    return { canModify: false, reason: "within24h" };
  }
  return { canModify: true, reason: null };
}

export function MyApplicationsPage({ mode }: MyApplicationsPageProps) {
  const location = useLocation();
  const [statusFilter, setStatusFilter] = useState<"" | AppStatus>("");
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(
    (location.state as { flash?: string } | null)?.flash || null
  );
  const [errorBanner, setErrorBanner] = useState<{
    code?: string;
    message: string;
    raw?: string;
  } | null>(null);

  // Edit modal state (C.3)
  const [editingApp, setEditingApp] = useState<ApplicationItem | null>(null);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [editEventName, setEditEventName] = useState("");
  const [editAttendees, setEditAttendees] = useState(1);
  const [editNote, setEditNote] = useState("");
  const [editSlots, setEditSlots] = useState<
    { slot_id: number; room_id: string; use_date: string; period_id: number }[]
  >([]);
  const [editError, setEditError] = useState<{
    code?: string;
    message: string;
    raw?: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);

  const fetchApps = () => {
    setLoading(true);
    const params: Record<string, string> = { role: mode };
    if (statusFilter) params.status = statusFilter;
    api
      .get<ApplicationItem[]>("/applications/my/", { params })
      .then((res) => setApps(res.data))
      .catch((err) => setErrorBanner(extractApiError(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchApps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, statusFilter]);

  const openEditModal = async (app: ApplicationItem) => {
    setEditError(null);
    setEditingApp(app);
    setEditEventName(app.event_name);
    setEditAttendees(app.attendees);
    setEditNote(app.note || "");
    setEditSlots(
      app.slots.map((s) => ({
        slot_id: s.slot_id,
        room_id: s.room_id,
        use_date: s.use_date,
        period_id: s.period_id,
      }))
    );
    if (classrooms.length === 0) {
      const [cRes, pRes] = await Promise.all([
        api.get<Classroom[]>("/classrooms/"),
        api.get<Period[]>("/periods/"),
      ]);
      setClassrooms(cRes.data);
      setPeriods(pRes.data);
    }
  };

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    setEditError(null);
    setSaving(true);
    try {
      const res = await api.patch<ApplicationItem>(`/applications/${editingApp.app_id}/`, {
        event_name: editEventName.trim(),
        attendees: Number(editAttendees),
        note: editNote.trim() || null,
        slot_updates: editSlots,
      });
      setEditingApp(null);
      setFlash(
        res.data.reverted_to_pending
          ? `申請單 #${res.data.app_id} 已更新。因修改教室或時段，依 BR15 規定狀態已自動退回「待審」重新審核。`
          : `申請單 #${res.data.app_id} 已成功更新。`
      );
      fetchApps();
    } catch (err) {
      setEditError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (app: ApplicationItem) => {
    if (!window.confirm(`確定要取消申請單 #${app.app_id}「${app.event_name}」嗎？`)) return;
    setErrorBanner(null);
    setFlash(null);
    try {
      await api.post(`/applications/${app.app_id}/cancel/`);
      setFlash(`申請單 #${app.app_id}「${app.event_name}」已取消，系統已產生取消通知紀錄（BR16）。`);
      fetchApps();
    } catch (err) {
      setErrorBanner(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {mode === "advisor" ? "我負責的申請清單（教師檢視）" : "我的借用申請紀錄"}
          </h1>
          <p className="text-sm text-nycu-silver mt-1">
            {mode === "advisor"
              ? "檢視以您為負責教授的所有學生教室借用申請狀態（BR12 / BR17）。"
              : "查詢個人申請進度、審核意見，並可於使用前 24 小時外修改或取消申請（BR10 / BR15）。"}
          </p>
        </div>
        {mode === "applicant" && (
          <Link
            to="/apply"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold transition-colors"
          >
            <FilePlus2 className="w-4 h-4" />
            新增借用申請
          </Link>
        )}
      </div>

      {flash && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-between gap-3 text-sm text-teal-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            <span>{flash}</span>
          </div>
          <button type="button" onClick={() => setFlash(null)} className="text-teal-600 hover:text-teal-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorBanner && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="flex items-center gap-2">
                {errorBanner.code && (
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-600 text-white">
                    {errorBanner.code}
                  </span>
                )}
                <span className="text-sm font-bold text-red-800">{errorBanner.message}</span>
              </div>
              {errorBanner.raw && (
                <div className="text-xs font-mono text-red-700/80 mt-0.5">
                  MySQL Error 1644: {errorBanner.raw}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="text-red-500 hover:text-red-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-3">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.label}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              statusFilter === tab.value
                ? "bg-nycu-blue text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:border-nycu-blue hover:text-nycu-blue"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Application Cards */}
      {loading ? (
        <div className="py-12 text-center text-sm text-nycu-silver">載入申請紀錄中...</div>
      ) : apps.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-sm text-nycu-silver">
          目前沒有符合條件的申請紀錄。
        </div>
      ) : (
        <div className="space-y-4">
          {apps.map((app) => {
            const eligibility =
              mode === "applicant"
                ? getModifyEligibility(app)
                : { canModify: false, reason: null };
            return (
              <div
                key={app.app_id}
                className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-nycu-silver">
                        #{app.app_id}
                      </span>
                      <AppTypeBadge appType={app.app_type} />
                      <AppStatusBadge status={app.status} />
                      <h2 className="text-base font-bold text-gray-900">{app.event_name}</h2>
                    </div>
                    <div className="text-xs text-nycu-silver flex flex-wrap gap-x-4 gap-y-1">
                      <span>申請人：{app.applicant} ({app.applicant_id})</span>
                      {app.advisor && <span>負責教授：{app.advisor}</span>}
                      <span>預計人數：{app.attendees} 人</span>
                      <span className="tabular-nums">
                        申請時間：{app.apply_time.replace("T", " ").slice(0, 16)}
                      </span>
                    </div>
                  </div>

                  {eligibility.canModify ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(app)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:border-nycu-blue hover:text-nycu-blue transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        修改申請
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCancel(app)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        取消申請
                      </button>
                    </div>
                  ) : eligibility.reason === "expired" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 text-nycu-silver border border-gray-200 text-xs font-semibold">
                      已過期
                    </span>
                  ) : eligibility.reason === "within24h" ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold">
                      24 小時內不可異動（BR10）
                    </span>
                  ) : null}
                </div>

                {/* Booked Slots */}
                <div className="flex flex-wrap gap-2">
                  {app.slots.map((s) => (
                    <span
                      key={s.slot_id}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-nycu-surface border border-gray-200 text-xs text-gray-800 tabular-nums"
                    >
                      <Clock className="w-3.5 h-3.5 text-nycu-blue" />
                      <strong className="font-mono text-nycu-blue">{s.room_id}</strong>
                      <span>{s.use_date}</span>
                      <span>
                        第 {s.period_id} 節 ({s.start_time}-{s.end_time})
                      </span>
                    </span>
                  ))}
                </div>

                {app.note && (
                  <div className="text-xs text-gray-600 bg-gray-50 px-3 py-2 rounded-lg">
                    備註：{app.note}
                  </div>
                )}

                {/* Review Result (D.2) */}
                {(app.reviewer || app.review_note) && (
                  <div
                    className={`text-xs px-3.5 py-2.5 rounded-lg border flex flex-wrap items-center justify-between gap-2 ${
                      app.status === "駁回"
                        ? "bg-red-50 border-red-200 text-red-800"
                        : "bg-teal-50/60 border-teal-200 text-teal-800"
                    }`}
                  >
                    <div>
                      <strong>審核人：{app.reviewer || "—"}</strong>
                      {app.review_note && <span className="ml-3">意見／原因：{app.review_note}</span>}
                    </div>
                    {app.review_time && (
                      <span className="tabular-nums opacity-75">
                        審核時間：{app.review_time.replace("T", " ").slice(0, 16)}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal (C.3 + BR15) */}
      {editingApp && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  修改申請單 #{editingApp.app_id}
                </h2>
                <p className="text-xs text-nycu-silver mt-0.5">
                  目前狀態：{editingApp.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              {editingApp.status === "核准" && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    此申請單已核准。若變更借用「教室、日期或節次」，依 <strong>BR15</strong>{" "}
                    規定將由 MySQL Trigger 自動退回「待審」狀態並重新審核；使用前 24 小時內不可異動（BR10）。
                  </span>
                </div>
              )}

              {editError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 space-y-0.5">
                  <div className="font-bold">
                    {editError.code ? `[${editError.code}] ` : ""}
                    {editError.message}
                  </div>
                  {editError.raw && <div className="font-mono opacity-80">{editError.raw}</div>}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">活動名稱</label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={editEventName}
                    onChange={(e) => setEditEventName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">預計人數</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={editAttendees}
                    onChange={(e) => setEditAttendees(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">備註</label>
                <input
                  type="text"
                  maxLength={200}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
                />
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100">
                <div className="text-xs font-bold text-gray-800">借用時段（BOOKING_SLOT）</div>
                {editSlots.map((slot, idx) => (
                  <div
                    key={slot.slot_id}
                    className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-lg bg-nycu-surface border border-gray-200"
                  >
                    <select
                      value={slot.room_id}
                      onChange={(e) =>
                        setEditSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, room_id: e.target.value } : s))
                        )
                      }
                      className="px-2.5 py-1.5 rounded border border-gray-300 text-xs bg-white"
                    >
                      {classrooms.map((c) => (
                        <option key={c.room_id} value={c.room_id}>
                          {c.room_id} ({c.capacity}人)
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={slot.use_date}
                      onChange={(e) =>
                        setEditSlots((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, use_date: e.target.value } : s))
                        )
                      }
                      className="px-2.5 py-1.5 rounded border border-gray-300 text-xs bg-white"
                    />
                    <select
                      value={slot.period_id}
                      onChange={(e) =>
                        setEditSlots((prev) =>
                          prev.map((s, i) =>
                            i === idx ? { ...s, period_id: Number(e.target.value) } : s
                          )
                        )
                      }
                      className="px-2.5 py-1.5 rounded border border-gray-300 text-xs bg-white"
                    >
                      {periods.map((p) => (
                        <option key={p.period_id} value={p.period_id}>
                          第 {p.period_id} 節 ({p.start_time}-{p.end_time})
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="pt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingApp(null)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-xs font-semibold disabled:opacity-60"
                >
                  {saving ? "儲存中..." : "儲存變更"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
