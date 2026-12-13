import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import {
  BookOpen,
  Building,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  ShieldAlert,
  Upload,
  UserPlus,
  X,
} from "lucide-react";
import { api, extractApiError } from "../../api/client";
import type { AppUser, Classroom, Period } from "../../types";

type TabKey = "internal" | "outside" | "schedule";
type ScheduleMode = "single" | "csv";

interface CsvPreviewRow {
  event_name: string;
  room_id: string;
  attendees: string;
  semester_start: string;
  day_of_week: string;
  first_period: string;
  last_period: string;
  weeks: string;
  note: string;
}

const DOW_OPTIONS = [
  { value: 0, label: "星期一" },
  { value: 1, label: "星期二" },
  { value: 2, label: "星期三" },
  { value: 3, label: "星期四" },
  { value: 4, label: "星期五" },
  { value: 5, label: "星期六" },
  { value: 6, label: "星期日" },
];

const SAMPLE_CSV_CONTENT = [
  "event_name,room_id,attendees,semester_start,day_of_week,first_period,last_period,weeks,note",
  "電路學(二),KB201,55,2027-02-22,星期一,3,4,18,115-2 必修課表匯入",
  "資料結構,KB202,45,2027-02-22,星期三,6,8,18,115-2 電腦教室實習",
].join("\n");

function parseSimpleCsv(text: string): CsvPreviewRow[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  const rows: CsvPreviewRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] || "";
    });
    rows.push({
      event_name: obj.event_name || "",
      room_id: obj.room_id || "",
      attendees: obj.attendees || "",
      semester_start: obj.semester_start || "",
      day_of_week: obj.day_of_week || "",
      first_period: obj.first_period || "",
      last_period: obj.last_period || "",
      weeks: obj.weeks || "18",
      note: obj.note || "",
    });
  }
  return rows;
}

export function AdminRegisterPage() {
  const [tab, setTab] = useState<TabKey>("internal");
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>("csv");
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [teachers, setTeachers] = useState<AppUser[]>([]);

  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<{ code?: string; message: string; raw?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Common booking fields
  const [roomId, setRoomId] = useState("");
  const [useDate, setUseDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 3);
    return d.toISOString().slice(0, 10);
  });
  const [firstPeriod, setFirstPeriod] = useState(3);
  const [lastPeriod, setLastPeriod] = useState(4);
  const [eventName, setEventName] = useState("");
  const [attendees, setAttendees] = useState(30);
  const [note, setNote] = useState("");

  // Internal proxy fields
  const [applicantId, setApplicantId] = useState("");
  const [advisorId, setAdvisorId] = useState("");
  const [autoApprove, setAutoApprove] = useState(true);

  // Outside booking field
  const [orgName, setOrgName] = useState("");

  // Schedule import (single form) fields
  const [semesterStart, setSemesterStart] = useState("2027-02-22");
  const [weeks, setWeeks] = useState(18);
  const [dayOfWeek, setDayOfWeek] = useState(0);

  // Schedule import (CSV upload) state
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [csvPreview, setCsvPreview] = useState<CsvPreviewRow[]>([]);

  useEffect(() => {
    Promise.all([
      api.get<Classroom[]>("/classrooms/"),
      api.get<Period[]>("/periods/"),
      api.get<AppUser[]>("/admin/users/"),
      api.get<AppUser[]>("/teachers/"),
    ]).then(([cRes, pRes, uRes, tRes]) => {
      setClassrooms(cRes.data);
      setPeriods(pRes.data);
      setUsers(uRes.data);
      setTeachers(tRes.data);
      if (cRes.data.length > 0) setRoomId(cRes.data[0].room_id);
    });
  }, []);

  const handleDownloadSampleCsv = () => {
    const blob = new Blob(["\uFEFF" + SAMPLE_CSV_CONTENT], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nycu_schedule_template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setFlash(null);
    const file = e.target.files?.[0] || null;
    setCsvFile(file);
    if (!file) {
      setCsvPreview([]);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setCsvPreview(parseSimpleCsv(text));
    };
    reader.readAsText(file, "utf-8");
  };

  const handleCsvSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!csvFile) {
      setError({ code: "VALIDATION_ERROR", message: "請先選擇要上傳的 CSV 檔案。" });
      return;
    }
    setError(null);
    setFlash(null);
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", csvFile);
      const res = await api.post<{
        imported_courses: number;
        total_slots: number;
      }>("/admin/bookings/import-schedule-csv/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFlash(
        `CSV 課表批次匯入成功！共建立 ${res.data.imported_courses} 門課程、${res.data.total_slots} 筆「上課佔用」時段（全部已依 BR13 自動核准）。`
      );
      setCsvFile(null);
      setCsvPreview([]);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFlash(null);
    setSubmitting(true);
    try {
      if (tab === "internal") {
        const res = await api.post("/admin/bookings/internal/", {
          applicant_id: applicantId || undefined,
          advisor_id: advisorId || null,
          event_name: eventName.trim(),
          attendees: Number(attendees),
          note: note.trim() || null,
          room_id: roomId,
          use_date: useDate,
          first_period: firstPeriod,
          last_period: lastPeriod,
          auto_approve: autoApprove,
        });
        setFlash(
          `已完成管理者代借 #${res.data.app_id}「${res.data.event_name}」（狀態：${res.data.status}，app_admin 豁免 30 天限制）。`
        );
      } else if (tab === "outside") {
        const res = await api.post("/admin/bookings/outside/", {
          org_name: orgName.trim(),
          event_name: eventName.trim(),
          attendees: Number(attendees),
          note: note.trim() || null,
          room_id: roomId,
          use_date: useDate,
          first_period: firstPeriod,
          last_period: lastPeriod,
        });
        setFlash(
          `已登錄校外借用 #${res.data.app_id}「${orgName.trim()} — ${eventName.trim()}」，依 BR13 由資料庫 Trigger 自動核准！`
        );
      } else {
        const res = await api.post("/admin/bookings/import-schedule/", {
          event_name: eventName.trim(),
          attendees: Number(attendees),
          room_id: roomId,
          semester_start: semesterStart,
          weeks: Number(weeks),
          day_of_week: Number(dayOfWeek),
          first_period: firstPeriod,
          last_period: lastPeriod,
          note: note.trim() || null,
        });
        setFlash(
          `已匯入課表 #${res.data.app_id}「${res.data.event_name}」（${res.data.room_id}，共 ${res.data.weeks} 週、${res.data.created_slots} 筆上課佔用時段，自動核准）！`
        );
      }
      setEventName("");
      setOrgName("");
      setNote("");
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">管理者借用登記與課表匯入</h1>
        <p className="text-sm text-nycu-silver mt-1">
          透過 <code className="font-mono text-nycu-blue">app_admin</code> 連線辦理代為借用、登錄校外借用（BR13 自動核准）或上傳 CSV／單筆匯入學期課表（FR12）。
        </p>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { key: "internal" as TabKey, label: "G.1 管理者代借（校內）", icon: UserPlus },
          { key: "outside" as TabKey, label: "G.2 登錄校外借用", icon: Building },
          { key: "schedule" as TabKey, label: "FR12 學期課表匯入", icon: BookOpen },
        ].map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setTab(key);
              setError(null);
              setFlash(null);
            }}
            className={`p-3.5 rounded-xl border text-left flex items-center gap-2.5 text-sm font-semibold transition-all ${
              tab === key
                ? "bg-nycu-blue text-white border-nycu-blue shadow-sm"
                : "bg-white text-gray-700 border-gray-200 hover:border-nycu-blue hover:text-nycu-blue"
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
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
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-2.5">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold text-red-800">
              {error.code ? `[${error.code}] ` : ""}
              {error.message}
            </div>
            {error.raw && <div className="text-xs font-mono text-red-700/80">{error.raw}</div>}
          </div>
        </div>
      )}

      {/* FR12 Sub-mode switcher: CSV Batch Upload vs Single Course Form */}
      {tab === "schedule" && (
        <div className="inline-flex rounded-lg border border-gray-200 bg-white p-1">
          <button
            type="button"
            onClick={() => {
              setScheduleMode("csv");
              setError(null);
            }}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              scheduleMode === "csv"
                ? "bg-nycu-blue text-white"
                : "text-gray-700 hover:text-nycu-blue"
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            CSV 批次上傳
          </button>
          <button
            type="button"
            onClick={() => {
              setScheduleMode("single");
              setError(null);
            }}
            className={`px-3.5 py-1.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              scheduleMode === "single"
                ? "bg-nycu-blue text-white"
                : "text-gray-700 hover:text-nycu-blue"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            單筆課程表單
          </button>
        </div>
      )}

      {tab === "schedule" && scheduleMode === "csv" ? (
        <form
          onSubmit={handleCsvSubmit}
          className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-100">
            <div>
              <h2 className="text-sm font-bold text-gray-900">上傳學期課表 CSV（整批原子寫入）</h2>
              <p className="text-xs text-nycu-silver mt-0.5">
                任一列若有格式錯誤或違反 BR6／BR7／BR11，整批交易將自動回滾，不留殘留資料。
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-nycu-blue text-nycu-blue hover:bg-nycu-blue-light text-xs font-semibold transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              下載範例 CSV 範本
            </button>
          </div>

          <div className="p-5 rounded-xl border-2 border-dashed border-gray-300 bg-nycu-surface/60 text-center space-y-3">
            <Upload className="w-7 h-7 text-nycu-blue mx-auto" />
            <div className="text-xs text-gray-700">
              <label className="cursor-pointer font-semibold text-nycu-blue hover:underline">
                選擇 CSV 檔案
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
              </label>
              <span className="text-nycu-silver ml-1">（UTF-8 編碼）</span>
            </div>
            {csvFile && (
              <div className="text-xs font-mono text-gray-800">
                已選擇：{csvFile.name}（{csvPreview.length} 筆課程）
              </div>
            )}
            <div className="text-[11px] text-nycu-silver font-mono">
              欄位：event_name, room_id, attendees, semester_start, day_of_week, first_period, last_period, weeks, note
            </div>
          </div>

          {/* Preview Table */}
          {csvPreview.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-gray-800">
                上傳前預覽（共 {csvPreview.length} 門課程）
              </div>
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-nycu-surface border-b border-gray-200 text-gray-600">
                      <th className="py-2 px-3">課程名稱</th>
                      <th className="py-2 px-3">教室</th>
                      <th className="py-2 px-3">人數</th>
                      <th className="py-2 px-3">開學週一</th>
                      <th className="py-2 px-3">星期</th>
                      <th className="py-2 px-3">節次</th>
                      <th className="py-2 px-3">週數</th>
                      <th className="py-2 px-3">預計時段數</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {csvPreview.map((r, i) => {
                      const pCount =
                        Math.max(0, Number(r.last_period) - Number(r.first_period) + 1) || 0;
                      const total = pCount * (Number(r.weeks) || 0);
                      return (
                        <tr key={i}>
                          <td className="py-2 px-3 font-semibold text-gray-900">{r.event_name}</td>
                          <td className="py-2 px-3 font-mono text-nycu-blue">{r.room_id}</td>
                          <td className="py-2 px-3 tabular-nums">{r.attendees}</td>
                          <td className="py-2 px-3 tabular-nums">{r.semester_start}</td>
                          <td className="py-2 px-3">{r.day_of_week}</td>
                          <td className="py-2 px-3 tabular-nums">
                            第 {r.first_period}–{r.last_period} 節
                          </td>
                          <td className="py-2 px-3 tabular-nums">{r.weeks} 週</td>
                          <td className="py-2 px-3 font-semibold tabular-nums text-nycu-blue">
                            {total} 節
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting || !csvFile}
              className="px-6 py-2.5 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold disabled:opacity-50"
            >
              {submitting ? "整批驗證與匯入中..." : "確認整批匯入課表"}
            </button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-5"
        >
          {tab === "internal" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  代借對象（留空則以目前管理者登記）
                </label>
                <select
                  value={applicantId}
                  onChange={(e) => setApplicantId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  <option value="">以目前管理者本人登記</option>
                  {users.map((u) => (
                    <option key={u.user_id} value={u.user_id}>
                      {u.name} ({u.user_id} · {u.user_type})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  負責教授（若代借對象為學生則必填）
                </label>
                <select
                  value={advisorId}
                  onChange={(e) => setAdvisorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  <option value="">無 / 不需指定</option>
                  {teachers.map((t) => (
                    <option key={t.user_id} value={t.user_id}>
                      {t.name} ({t.user_id})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {tab === "outside" && (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                校外借用單位名稱（BR13 必填）<span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={50}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="例如：高雄市政府經濟發展局、台積電校園招募團隊"
                className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                {tab === "schedule" ? "課程名稱" : "活動名稱 / 借用用途"}{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={50}
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder={
                  tab === "schedule" ? "例如：電路學(二)" : "例如：系務會議、半導體產業講座"
                }
                className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                預計人數 <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={500}
                required
                value={attendees}
                onChange={(e) => setAttendees(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">教室</label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
              >
                {classrooms.map((c) => (
                  <option key={c.room_id} value={c.room_id}>
                    {c.room_id} — {c.room_name} ({c.capacity}人)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">開始節次</label>
              <select
                value={firstPeriod}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFirstPeriod(v);
                  if (lastPeriod < v) setLastPeriod(v);
                }}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
              >
                {periods.map((p) => (
                  <option key={p.period_id} value={p.period_id}>
                    第 {p.period_id} 節 ({p.start_time}-{p.end_time})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">結束節次</label>
              <select
                value={lastPeriod}
                onChange={(e) => setLastPeriod(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
              >
                {periods
                  .filter((p) => p.period_id >= firstPeriod)
                  .map((p) => (
                    <option key={p.period_id} value={p.period_id}>
                      第 {p.period_id} 節 ({p.start_time}-{p.end_time})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {tab !== "schedule" ? (
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">使用日期</label>
              <input
                type="date"
                required
                value={useDate}
                onChange={(e) => setUseDate(e.target.value)}
                className="w-full sm:w-64 px-3 py-2 rounded-lg border border-gray-300 text-sm"
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-nycu-surface border border-gray-200">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  學期第 1 週（星期一日期）
                </label>
                <input
                  type="date"
                  required
                  value={semesterStart}
                  onChange={(e) => setSemesterStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">每週上課星期</label>
                <select
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                >
                  {DOW_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  匯入週數（1–20 週）
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  required
                  value={weeks}
                  onChange={(e) => setWeeks(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">備註（選填）</label>
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg border border-gray-300 text-sm"
            />
          </div>

          {tab === "internal" && (
            <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="rounded border-gray-300 text-nycu-blue"
              />
              登記後同時自動核准（呼叫 sp_approve 並寄發通知）
            </label>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold disabled:opacity-60"
            >
              {submitting ? "處理中..." : "確認送出登記"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
