import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { api } from "../api/client";
import type { CalendarSlot, Period, WeeklyCalendarResponse } from "../types";

interface WeeklyCalendarGridProps {
  roomId: string;
  roomClosed?: boolean;
}

const WEEKDAY_LABELS = ["週一", "週二", "週三", "週四", "週五", "週六", "週日"];

function getMonday(d: Date): Date {
  const dt = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = dt.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diff);
  return dt;
}

function formatDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function getSlotStyle(slot: CalendarSlot): string {
  if (slot.app_type === "上課佔用") {
    return "bg-nycu-blue-light border-l-[3px] border-nycu-blue text-nycu-blue";
  }
  if (slot.app_type === "校外借用") {
    return "bg-indigo-50 border-l-[3px] border-indigo-600 text-indigo-800";
  }
  if (slot.status === "待審") {
    return "bg-amber-50 border border-dashed border-amber-400 text-amber-800";
  }
  return "bg-teal-50 border-l-[3px] border-teal-600 text-teal-800";
}

export function WeeklyCalendarGrid({ roomId, roomClosed = false }: WeeklyCalendarGridProps) {
  const navigate = useNavigate();
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()));
  const [periods, setPeriods] = useState<Period[]>([]);
  const [slots, setSlots] = useState<CalendarSlot[]>([]);
  const [loading, setLoading] = useState(false);

  const weekDates = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekStartStr = formatDateISO(weekStart);
  const weekEndStr = formatDateISO(addDays(weekStart, 6));

  useEffect(() => {
    api.get<Period[]>("/periods/").then((res) => setPeriods(res.data));
  }, []);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    api
      .get<WeeklyCalendarResponse>("/calendar/", {
        params: { room_id: roomId, week_start: weekStartStr, week_end: weekEndStr },
      })
      .then((res) => setSlots(res.data.slots))
      .finally(() => setLoading(false));
  }, [roomId, weekStartStr, weekEndStr]);

  const slotLookup = new Map<string, CalendarSlot>();
  for (const s of slots) {
    slotLookup.set(`${s.use_date}_${s.period_id}`, s);
  }

  const handleEmptyClick = (dateStr: string, periodId: number) => {
    if (roomClosed) return;
    navigate(
      `/apply?room_id=${encodeURIComponent(roomId)}&date=${dateStr}&start_period=${periodId}&end_period=${periodId}`
    );
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Toolbar & Legend */}
      <div className="p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setWeekStart((d) => addDays(d, -7))}
            className="p-2 rounded-lg border border-gray-200 hover:border-nycu-blue hover:text-nycu-blue transition-colors"
            title="上一週"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(getMonday(new Date()))}
            className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold hover:border-nycu-blue hover:text-nycu-blue transition-colors"
          >
            本週
          </button>
          <button
            type="button"
            onClick={() => setWeekStart((d) => addDays(d, 7))}
            className="p-2 rounded-lg border border-gray-200 hover:border-nycu-blue hover:text-nycu-blue transition-colors"
            title="下一週"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="ml-2 flex items-center gap-1.5 text-sm font-bold text-gray-900 tabular-nums">
            <CalendarDays className="w-4 h-4 text-nycu-blue" />
            {weekStartStr} ～ {weekEndStr}
          </div>
        </div>

        {/* FR3 Color Legend */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-nycu-blue-light border-l-[3px] border-nycu-blue" />
            上課佔用
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-indigo-50 border-l-[3px] border-indigo-600" />
            校外借用
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-teal-50 border-l-[3px] border-teal-600" />
            一般借用（核准）
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-amber-50 border border-dashed border-amber-400" />
            待審中
          </span>
        </div>
      </div>

      {roomClosed && (
        <div className="px-4 py-2.5 bg-gray-100 border-b border-gray-200 text-xs text-gray-700 font-medium">
          此教室目前為「停用」狀態（BR11），無法點擊空白時段建立借用申請。
        </div>
      )}

      {/* Calendar Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse min-w-[780px] text-xs">
          <thead>
            <tr className="bg-nycu-surface border-b border-gray-200">
              <th className="w-24 py-3 px-2 text-center font-semibold text-gray-700 border-r border-gray-200">
                節次 / 時間
              </th>
              {weekDates.map((d, idx) => {
                const iso = formatDateISO(d);
                const isToday = iso === formatDateISO(new Date());
                return (
                  <th
                    key={iso}
                    className={`py-2.5 px-2 text-center border-r border-gray-200 last:border-r-0 ${
                      isToday ? "bg-nycu-blue-light/60" : ""
                    }`}
                  >
                    <div className={`font-bold ${isToday ? "text-nycu-blue" : "text-gray-800"}`}>
                      {WEEKDAY_LABELS[idx]}
                    </div>
                    <div className="text-[11px] text-nycu-silver tabular-nums mt-0.5">
                      {iso.slice(5)}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p.period_id} className="border-b border-gray-100 last:border-b-0">
                <td className="py-2 px-2 text-center border-r border-gray-200 bg-gray-50/50">
                  <div className="font-bold text-gray-800">第 {p.period_id} 節</div>
                  <div className="text-[10px] text-nycu-silver tabular-nums">
                    {p.start_time}-{p.end_time}
                  </div>
                </td>
                {weekDates.map((d) => {
                  const iso = formatDateISO(d);
                  const occ = slotLookup.get(`${iso}_${p.period_id}`);
                  return (
                    <td
                      key={iso}
                      className="p-1 align-top border-r border-gray-100 last:border-r-0 h-14 w-[12.5%]"
                    >
                      {occ ? (
                        <div
                          className={`h-full rounded p-1.5 flex flex-col justify-between ${getSlotStyle(occ)}`}
                          title={`${occ.title}（${occ.app_type} · ${occ.status}）`}
                        >
                          <div className="font-semibold leading-tight line-clamp-2">
                            {occ.title}
                          </div>
                          <div className="text-[10px] opacity-80 flex items-center justify-between">
                            <span>{occ.app_type}</span>
                            {occ.status === "待審" && <span>待審</span>}
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={roomClosed || loading}
                          onClick={() => handleEmptyClick(iso, p.period_id)}
                          className="w-full h-full rounded flex items-center justify-center text-transparent hover:text-nycu-blue hover:bg-nycu-blue-light/50 transition-colors disabled:hover:bg-transparent disabled:hover:text-transparent group"
                          title={roomClosed ? "教室停用中" : `申請 ${roomId} ${iso} 第 ${p.period_id} 節`}
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
