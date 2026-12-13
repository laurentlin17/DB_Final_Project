import { useEffect, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Clock, ShieldAlert, X, XCircle } from "lucide-react";
import { api, extractApiError } from "../../api/client";
import type { PendingItem } from "../../types";

export function AdminReviewPage() {
  const [items, setItems] = useState<PendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<{ code?: string; message: string; raw?: string } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<PendingItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [approveNotes, setApproveNotes] = useState<Record<number, string>>({});

  const fetchPending = () => {
    setLoading(true);
    api
      .get<PendingItem[]>("/admin/pending/")
      .then((res) => setItems(res.data))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchPending();
  }, []);

  const handleApprove = async (item: PendingItem) => {
    setError(null);
    setFlash(null);
    setBusyId(item.app_id);
    try {
      await api.post(`/admin/applications/${item.app_id}/approve/`, {
        review_note: approveNotes[item.app_id] || "",
      });
      setFlash(
        `已透過 sp_approve（含 FOR UPDATE 行鎖）核准申請單 #${item.app_id}「${item.event_name}」，並發送 Email 通知（BR16）。`
      );
      fetchPending();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectSubmit = async () => {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setError({ code: "VALIDATION_ERROR", message: "駁回申請時必須填寫駁回理由。" });
      return;
    }
    setError(null);
    setFlash(null);
    setBusyId(rejectTarget.app_id);
    try {
      await api.post(`/admin/applications/${rejectTarget.app_id}/reject/`, {
        review_note: rejectReason.trim(),
      });
      setFlash(
        `已透過 sp_reject 駁回申請單 #${rejectTarget.app_id}「${rejectTarget.event_name}」，並發送 Email 通知（BR16）。`
      );
      setRejectTarget(null);
      setRejectReason("");
      fetchPending();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">申請審核管理（待審清單）</h1>
        <p className="text-sm text-nycu-silver mt-1">
          資料來源：MySQL <code className="font-mono text-nycu-blue">V_PENDING</code> 檢視表。核准呼叫{" "}
          <code className="font-mono text-nycu-blue">sp_approve</code>（交易行鎖防併發重複借用）、駁回呼叫{" "}
          <code className="font-mono text-nycu-blue">sp_reject</code> 並寫入 BR16 通知紀錄。
        </p>
      </div>

      {flash && (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-between text-sm text-teal-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            <span>{flash}</span>
          </div>
          <button type="button" onClick={() => setFlash(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-red-800">
                {error.code ? `[${error.code}] ` : ""}
                {error.message}
              </div>
              {error.raw && <div className="text-xs font-mono text-red-700/80">{error.raw}</div>}
            </div>
          </div>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-nycu-silver">載入待審清單中...</div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-sm text-nycu-silver">
          目前沒有待審核的申請單，全部皆已處理完成！
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <div
              key={item.app_id}
              className={`bg-white rounded-xl border p-5 shadow-sm space-y-4 ${
                item.is_overdue ? "border-red-200 bg-red-50/20" : "border-gray-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-300">
                      待審 #{item.app_id}
                    </span>
                    {item.is_overdue && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded bg-red-100 text-red-700 border border-red-300">
                        <AlertTriangle className="w-3 h-3" />
                        已逾期
                      </span>
                    )}
                    <h2 className="text-base font-bold text-gray-900">{item.event_name}</h2>
                  </div>
                  <div className="text-xs text-nycu-silver flex flex-wrap gap-x-4 gap-y-1">
                    <span>
                      申請人：<strong className="text-gray-800">{item.applicant}</strong> ({item.applicant_id} · {item.dept})
                    </span>
                    {item.advisor && (
                      <span>
                        負責教授：<strong className="text-gray-800">{item.advisor}</strong>
                      </span>
                    )}
                    <span>預計人數：{item.attendees} 人</span>
                    <span className="tabular-nums">
                      送出時間：{item.apply_time.replace("T", " ").slice(0, 16)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    placeholder="核准備註（選填）"
                    value={approveNotes[item.app_id] || ""}
                    onChange={(e) =>
                      setApproveNotes((prev) => ({ ...prev, [item.app_id]: e.target.value }))
                    }
                    className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs w-40 focus:outline-none focus:border-nycu-blue"
                  />
                  <button
                    type="button"
                    disabled={busyId === item.app_id}
                    onClick={() => handleApprove(item)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Check className="w-3.5 h-3.5" />
                    核准
                  </button>
                  <button
                    type="button"
                    disabled={busyId === item.app_id}
                    onClick={() => {
                      setRejectTarget(item);
                      setRejectReason("");
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    駁回
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {item.slots.map((s) => (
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

              {item.note && (
                <div className="text-xs text-gray-600 bg-gray-50 px-3 py-2 rounded-lg">
                  申請備註：{item.note}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">
                駁回申請單 #{rejectTarget.app_id}
              </h2>
              <button type="button" onClick={() => setRejectTarget(null)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <p className="text-xs text-nycu-silver">
              活動名稱：<strong className="text-gray-800">{rejectTarget.event_name}</strong>（申請人：{rejectTarget.applicant}）
            </p>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                駁回理由 <span className="text-red-500">* 資料庫 CHECK 必填</span>
              </label>
              <textarea
                rows={3}
                maxLength={200}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="例如：同時段系辦另有會議安排，請改借 KB301"
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleRejectSubmit}
                disabled={busyId === rejectTarget.app_id}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                確認駁回
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
