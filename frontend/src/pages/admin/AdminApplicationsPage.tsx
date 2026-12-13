import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Clock, Edit3, Search, ShieldAlert, Trash2, X } from "lucide-react";
import { api, extractApiError } from "../../api/client";
import type { ApplicationItem, Classroom, Period } from "../../types";
import { AppStatusBadge, AppTypeBadge } from "../../components/StatusBadge";

export function AdminApplicationsPage() {
  const [apps, setApps] = useState<ApplicationItem[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<{ code?: string; message: string; raw?: string } | null>(null);

  // Filters
  const [q, setQ] = useState("");
  const [roomId, setRoomId] = useState("");
  const [appType, setAppType] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Admin Edit modal (E.4: exempts BR10 24h & BR15)
  const [editing, setEditing] = useState<ApplicationItem | null>(null);
  const [editEvent, setEditEvent] = useState("");
  const [editAttendees, setEditAttendees] = useState(1);
  const [editNote, setEditNote] = useState("");
  const [editSlots, setEditSlots] = useState<
    { slot_id: number; room_id: string; use_date: string; period_id: number }[]
  >([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<Classroom[]>("/classrooms/"),
      api.get<Period[]>("/periods/"),
    ]).then(([cRes, pRes]) => {
      setClassrooms(cRes.data);
      setPeriods(pRes.data);
    });
  }, []);

  const fetchApps = () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (q.trim()) params.q = q.trim();
    if (roomId) params.room_id = roomId;
    if (appType) params.app_type = appType;
    if (statusFilter) params.status = statusFilter;
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    api
      .get<ApplicationItem[]>("/admin/applications/", { params })
      .then((res) => setApps(res.data))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchApps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, appType, statusFilter, dateFrom, dateTo]);

  const openEdit = (app: ApplicationItem) => {
    setEditing(app);
    setEditEvent(app.event_name);
    setEditAttendees(app.attendees);
    setEditNote(app.note || "");
    setEditSlots(
      app.slots.slice(0, 12).map((s) => ({
        slot_id: s.slot_id,
        room_id: s.room_id,
        use_date: s.use_date,
        period_id: s.period_id,
      }))
    );
  };

  const handleAdminSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError(null);
    try {
      await api.patch(`/admin/applications/${editing.app_id}/`, {
        event_name: editEvent.trim(),
        attendees: Number(editAttendees),
        note: editNote.trim() || null,
        slot_updates: editSlots,
      });
      setEditing(null);
      setFlash(
        `已以 app_admin 權限異動申請單 #${editing.app_id}（維持原狀態，豁免 BR10/BR15），並發送異動通知。`
      );
      fetchApps();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAdminCancel = async (app: ApplicationItem) => {
    if (!window.confirm(`確定以管理者權限取消申請單 #${app.app_id}「${app.event_name}」嗎？`))
      return;
    setError(null);
    try {
      await api.post(`/admin/applications/${app.app_id}/cancel/`, {
        reason: "管理者後台操作取消",
      });
      setFlash(`已取消申請單 #${app.app_id}「${app.event_name}」（豁免 BR10 15 分鐘限制），並記錄通知。`);
      fetchApps();
    } catch (err) {
      setError(extractApiError(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">全部借用紀錄管理</h1>
        <p className="text-sm text-nycu-silver mt-1">
          查詢全校一般借用、上課佔用與校外借用紀錄，並可以{" "}
          <code className="font-mono text-nycu-blue">app_admin</code> 連線直接異動或取消（豁免 BR10／BR15）。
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
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-sm font-bold text-red-800">{error.message}</div>
          </div>
          <button type="button" onClick={() => setError(null)}>
            <X className="w-4 h-4 text-red-500" />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-nycu-silver absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchApps()}
            placeholder="搜尋活動、申請人或負責教授"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 text-xs focus:outline-none focus:border-nycu-blue"
          />
        </div>
        <select
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
        >
          <option value="">所有教室</option>
          {classrooms.map((c) => (
            <option key={c.room_id} value={c.room_id}>
              {c.room_id} {c.room_name}
            </option>
          ))}
        </select>
        <select
          value={appType}
          onChange={(e) => setAppType(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
        >
          <option value="">所有類型</option>
          <option value="一般借用">一般借用</option>
          <option value="上課佔用">上課佔用</option>
          <option value="校外借用">校外借用</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
        >
          <option value="">所有狀態</option>
          <option value="待審">待審</option>
          <option value="核准">核准</option>
          <option value="駁回">駁回</option>
          <option value="取消">取消</option>
        </select>
        <button
          type="button"
          onClick={fetchApps}
          className="px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-xs font-semibold"
        >
          搜尋
        </button>

        <div className="lg:col-span-3 flex items-center gap-2 text-xs text-nycu-silver">
          <span>使用日期區間：</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-gray-800"
          />
          <span>～</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-gray-800"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-sm text-nycu-silver">載入借用紀錄中...</div>
        ) : apps.length === 0 ? (
          <div className="py-12 text-center text-sm text-nycu-silver">無符合條件的借用紀錄。</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-nycu-surface border-b border-gray-200 text-gray-600">
                <th className="py-3 px-4 font-semibold">編號 / 類型</th>
                <th className="py-3 px-4 font-semibold">活動名稱 / 單位</th>
                <th className="py-3 px-4 font-semibold">申請人 / 教授</th>
                <th className="py-3 px-4 font-semibold">時段摘要</th>
                <th className="py-3 px-4 font-semibold">狀態 / 審核</th>
                <th className="py-3 px-4 font-semibold text-right">管理者操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {apps.map((app) => {
                const active = app.status === "待審" || app.status === "核准";
                return (
                  <tr key={app.app_id} className="hover:bg-gray-50/70">
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-mono font-bold text-gray-700 mb-1">#{app.app_id}</div>
                      <AppTypeBadge appType={app.app_type} />
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-bold text-gray-900">{app.event_name}</div>
                      {app.org_name && (
                        <div className="text-indigo-700 mt-0.5">校外單位：{app.org_name}</div>
                      )}
                      <div className="text-nycu-silver mt-0.5">預計 {app.attendees} 人</div>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <div className="font-medium text-gray-800">
                        {app.applicant} ({app.applicant_id})
                      </div>
                      {app.advisor && <div className="text-nycu-silver">教授：{app.advisor}</div>}
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {app.slots.slice(0, 3).map((s) => (
                          <span
                            key={s.slot_id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-nycu-surface border border-gray-200 tabular-nums"
                          >
                            <Clock className="w-3 h-3 text-nycu-blue" />
                            <strong>{s.room_id}</strong> {s.use_date} P{s.period_id}
                          </span>
                        ))}
                        {app.n_slots > 3 && (
                          <span className="text-nycu-silver px-1 py-0.5">
                            …共 {app.n_slots} 節（{app.first_date}～{app.last_date}）
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <AppStatusBadge status={app.status} />
                      {app.reviewer && (
                        <div className="text-[11px] text-nycu-silver mt-1">
                          審核：{app.reviewer}
                        </div>
                      )}
                      {app.review_note && (
                        <div className="text-[11px] text-gray-600 mt-0.5 max-w-[180px] truncate" title={app.review_note}>
                          {app.review_note}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      {active ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(app)}
                            className="p-1.5 rounded-lg border border-gray-200 hover:border-nycu-blue hover:text-nycu-blue"
                            title="管理者異動（豁免 BR10/BR15）"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdminCancel(app)}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                            title="管理者取消（豁免 BR10）"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <span className="text-nycu-silver">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Admin Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">
                管理者異動申請單 #{editing.app_id}（app_admin 連線）
              </h2>
              <button type="button" onClick={() => setEditing(null)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleAdminSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">活動名稱</label>
                  <input
                    type="text"
                    required
                    value={editEvent}
                    onChange={(e) => setEditEvent(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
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
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">備註</label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              {editing.slots.length <= 12 && (
                <div className="space-y-2 pt-2 border-t border-gray-100">
                  <div className="text-xs font-bold text-gray-800">時段異動（不退回待審）</div>
                  {editSlots.map((slot, idx) => (
                    <div
                      key={slot.slot_id}
                      className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-nycu-surface border border-gray-200"
                    >
                      <select
                        value={slot.room_id}
                        onChange={(e) =>
                          setEditSlots((prev) =>
                            prev.map((s, i) => (i === idx ? { ...s, room_id: e.target.value } : s))
                          )
                        }
                        className="px-2 py-1.5 rounded border border-gray-300 text-xs bg-white"
                      >
                        {classrooms.map((c) => (
                          <option key={c.room_id} value={c.room_id}>
                            {c.room_id}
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
                        className="px-2 py-1.5 rounded border border-gray-300 text-xs bg-white"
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
                        className="px-2 py-1.5 rounded border border-gray-300 text-xs bg-white"
                      >
                        {periods.map((p) => (
                          <option key={p.period_id} value={p.period_id}>
                            第 {p.period_id} 節
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-nycu-blue text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? "儲存中..." : "儲存異動"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
