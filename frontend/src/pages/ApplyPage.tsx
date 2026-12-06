import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Send,
  ShieldAlert,
} from "lucide-react";
import { api, extractApiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import type { AppUser, Classroom, Period } from "../types";

function getTomorrowISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function ApplyPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [teachers, setTeachers] = useState<AppUser[]>([]);

  const [roomId, setRoomId] = useState(searchParams.get("room_id") || "");
  const [useDate, setUseDate] = useState(searchParams.get("date") || getTomorrowISO());
  const [firstPeriod, setFirstPeriod] = useState<number>(
    Number(searchParams.get("start_period")) || 3
  );
  const [lastPeriod, setLastPeriod] = useState<number>(
    Number(searchParams.get("end_period")) || Number(searchParams.get("start_period")) || 4
  );
  const [eventName, setEventName] = useState("");
  const [attendees, setAttendees] = useState<number>(10);
  const [advisorId, setAdvisorId] = useState("");
  const [note, setNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [apiError, setApiError] = useState<{ code?: string; message: string; raw?: string } | null>(
    null
  );

  useEffect(() => {
    Promise.all([
      api.get<Classroom[]>("/classrooms/"),
      api.get<Period[]>("/periods/"),
      api.get<AppUser[]>("/teachers/"),
    ]).then(([cRes, pRes, tRes]) => {
      setClassrooms(cRes.data);
      setPeriods(pRes.data);
      setTeachers(tRes.data);
      if (!roomId && cRes.data.length > 0) {
        setRoomId(cRes.data[0].room_id);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRoom = useMemo(
    () => classrooms.find((c) => c.room_id === roomId),
    [classrooms, roomId]
  );
  const selectedTeacher = useMemo(
    () => teachers.find((t) => t.user_id === advisorId),
    [teachers, advisorId]
  );
  const startP = periods.find((p) => p.period_id === firstPeriod);
  const endP = periods.find((p) => p.period_id === lastPeriod);

  const isStudent = user?.user_type === "學生";

  // Pre-flight soft warnings (MySQL Trigger remains the authoritative enforcer)
  const preflightChecks = useMemo(() => {
    const checks: { rule: string; ok: boolean; text: string }[] = [];
    if (selectedRoom) {
      checks.push({
        rule: "BR11",
        ok: selectedRoom.status === "可用",
        text:
          selectedRoom.status === "可用"
            ? `教室 ${selectedRoom.room_id} 狀態為「可用」`
            : `教室 ${selectedRoom.room_id} 目前「停用」，送出將由資料庫擋下`,
      });
      checks.push({
        rule: "BR7",
        ok: attendees <= selectedRoom.capacity,
        text:
          attendees <= selectedRoom.capacity
            ? `預計 ${attendees} 人 ≤ 教室容量 ${selectedRoom.capacity} 人`
            : `預計 ${attendees} 人超過教室容量 ${selectedRoom.capacity} 人`,
      });
    }
    if (useDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const target = new Date(useDate + "T00:00:00");
      const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
      const within30 = diffDays >= 0 && diffDays <= 30;
      checks.push({
        rule: "BR10",
        ok: within30,
        text: within30
          ? `日期距今 ${diffDays} 天（符合 30 天內規定）`
          : `日期超出 30 天申請範圍（距今 ${diffDays} 天）`,
      });
    }
    if (isStudent) {
      checks.push({
        rule: "BR12",
        ok: Boolean(advisorId),
        text: advisorId ? "已指定負責教授" : "學生申請必須指定一位負責教授",
      });
    }
    return checks;
  }, [selectedRoom, attendees, useDate, isStudent, advisorId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setApiError(null);
    setSubmitting(true);
    try {
      await api.post("/applications/", {
        room_id: roomId,
        use_date: useDate,
        first_period: firstPeriod,
        last_period: lastPeriod,
        event_name: eventName.trim(),
        attendees: Number(attendees),
        advisor_id: advisorId || null,
        note: note.trim() || null,
      });
      navigate("/my-applications", {
        state: { flash: `已成功送出「${eventName.trim()}」借用申請，目前狀態為「待審」。` },
      });
    } catch (err) {
      setApiError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">建立教室借用申請</h1>
        <p className="text-sm text-nycu-silver mt-1">
          透過 MySQL Stored Procedure <code className="font-mono text-nycu-blue">sp_apply</code>{" "}
          於單一交易內寫入申請與連續節次，並即時執行 BR6–BR12 商業規則檢查。
        </p>
      </div>

      {apiError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {apiError.code && (
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-red-600 text-white">
                  {apiError.code}
                </span>
              )}
              <span className="text-sm font-bold text-red-800">{apiError.message}</span>
            </div>
            {apiError.raw && (
              <div className="text-xs font-mono text-red-700/80">
                MySQL Error 1644: {apiError.raw}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left: Application Form (C.1) */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-2 bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                借用教室 <span className="text-red-500">*</span>
              </label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
              >
                {classrooms.map((c) => (
                  <option key={c.room_id} value={c.room_id}>
                    {c.room_id} — {c.room_name}（{c.capacity}人{c.status === "停用" ? " · 停用" : ""}）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                使用日期 <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={useDate}
                onChange={(e) => setUseDate(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                開始節次 <span className="text-red-500">*</span>
              </label>
              <select
                value={firstPeriod}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFirstPeriod(val);
                  if (lastPeriod < val) setLastPeriod(val);
                }}
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
              >
                {periods.map((p) => (
                  <option key={p.period_id} value={p.period_id}>
                    第 {p.period_id} 節（{p.start_time} - {p.end_time}）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                結束節次 <span className="text-red-500">*</span>
              </label>
              <select
                value={lastPeriod}
                onChange={(e) => setLastPeriod(Number(e.target.value))}
                className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
              >
                {periods
                  .filter((p) => p.period_id >= firstPeriod)
                  .map((p) => (
                    <option key={p.period_id} value={p.period_id}>
                      第 {p.period_id} 節（{p.start_time} - {p.end_time}）
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                借用用途 / 活動名稱 <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                maxLength={50}
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="例如：資料庫專題討論、電子學讀書會"
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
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
                value={attendees}
                onChange={(e) => setAttendees(Number(e.target.value))}
                required
                className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">
              負責教授（BR12）{isStudent && <span className="text-red-500">* 學生必填</span>}
            </label>
            <select
              value={advisorId}
              onChange={(e) => setAdvisorId(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
            >
              <option value="">{isStudent ? "請選擇負責教授..." : "不需指定（選填）"}</option>
              {teachers.map((t) => (
                <option key={t.user_id} value={t.user_id}>
                  {t.name}（{t.user_id} · {t.dept}）
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1.5">備註（選填）</label>
            <textarea
              rows={3}
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：需使用教室內單槍投影機與無線麥克風"
              className="w-full px-3.5 py-2.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
            />
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? "送出並驗證中..." : "確認送出借用申請"}
            </button>
          </div>
        </form>

        {/* Right: Live Preview & BR Checklist (C.2) */}
        <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 text-sm font-bold text-nycu-blue">
            <ClipboardCheck className="w-4 h-4" />
            送出前預覽與規則檢核
          </div>

          <dl className="space-y-2.5 text-xs border-b border-gray-100 pb-4">
            <div className="flex justify-between">
              <dt className="text-nycu-silver">申請人</dt>
              <dd className="font-semibold text-gray-900">
                {user?.name}（{user?.user_id}）
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-nycu-silver">負責教授</dt>
              <dd className="font-semibold text-gray-900">
                {selectedTeacher ? selectedTeacher.name : "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-nycu-silver">借用教室</dt>
              <dd className="font-semibold text-nycu-blue">
                {selectedRoom ? `${selectedRoom.room_id} ${selectedRoom.room_name}` : "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-nycu-silver">使用日期</dt>
              <dd className="font-semibold text-gray-900 tabular-nums flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-nycu-silver" />
                {useDate || "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-nycu-silver">借用節次</dt>
              <dd className="font-semibold text-gray-900 tabular-nums">
                第 {firstPeriod}
                {lastPeriod > firstPeriod ? `–${lastPeriod}` : ""} 節（共{" "}
                {lastPeriod - firstPeriod + 1} 節）
                {startP && endP && (
                  <div className="text-[11px] text-nycu-silver font-normal text-right">
                    {startP.start_time} – {endP.end_time}
                  </div>
                )}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-nycu-silver">活動名稱</dt>
              <dd className="font-semibold text-gray-900 truncate max-w-[160px]">
                {eventName || "（尚未填寫）"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-nycu-silver">預計人數</dt>
              <dd className="font-semibold text-gray-900 tabular-nums">{attendees} 人</dd>
            </div>
          </dl>

          <div className="space-y-2">
            <div className="text-[11px] font-bold text-nycu-silver uppercase tracking-wider">
              商業規則即時提示
            </div>
            {preflightChecks.map((c) => (
              <div
                key={c.rule}
                className={`p-2.5 rounded-lg text-xs flex items-start gap-2 ${
                  c.ok ? "bg-teal-50/70 text-teal-800" : "bg-amber-50 text-amber-800"
                }`}
              >
                {c.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-mono font-bold mr-1">{c.rule}</span>
                  {c.text}
                </div>
              </div>
            ))}
            <p className="text-[11px] text-nycu-silver pt-1 leading-relaxed">
              * 時段衝突（BR6）與所有規則均會於送出時由 MySQL Trigger 進行最終原子驗證。
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
