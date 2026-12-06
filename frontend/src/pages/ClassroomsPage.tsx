import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  Filter,
  Monitor,
  RotateCcw,
  Search,
  Users,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import type { Building, Classroom, Equipment, Period } from "../types";
import { RoomStatusBadge } from "../components/StatusBadge";

export function ClassroomsPage() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [periods, setPeriods] = useState<Period[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter states
  const [q, setQ] = useState("");
  const [buildingId, setBuildingId] = useState("");
  const [roomType, setRoomType] = useState("");
  const [minCapacity, setMinCapacity] = useState("");
  const [selectedEquips, setSelectedEquips] = useState<number[]>([]);
  const [date, setDate] = useState("");
  const [startPeriod, setStartPeriod] = useState("");
  const [endPeriod, setEndPeriod] = useState("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  useEffect(() => {
    Promise.all([
      api.get<Building[]>("/buildings/"),
      api.get<Equipment[]>("/equipment/"),
      api.get<Period[]>("/periods/"),
    ]).then(([bRes, eRes, pRes]) => {
      setBuildings(bRes.data);
      setEquipments(eRes.data);
      setPeriods(pRes.data);
    });
  }, []);

  const fetchClassrooms = () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (q.trim()) params.q = q.trim();
    if (buildingId) params.building_id = buildingId;
    if (roomType) params.room_type = roomType;
    if (minCapacity) params.min_capacity = minCapacity;
    if (selectedEquips.length > 0) params.equipment = selectedEquips.join(",");
    if (date) params.date = date;
    if (startPeriod) params.start_period = startPeriod;
    if (endPeriod) params.end_period = endPeriod;
    if (onlyAvailable && date) params.only_available = "true";

    api
      .get<Classroom[]>("/classrooms/", { params })
      .then((res) => setClassrooms(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchClassrooms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buildingId, roomType, selectedEquips, date, startPeriod, endPeriod, onlyAvailable]);

  const toggleEquip = (id: number) => {
    setSelectedEquips((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const resetFilters = () => {
    setQ("");
    setBuildingId("");
    setRoomType("");
    setMinCapacity("");
    setSelectedEquips([]);
    setDate("");
    setStartPeriod("");
    setEndPeriod("");
    setOnlyAvailable(false);
  };

  const buildApplyLink = (roomId: string) => {
    const sp = new URLSearchParams({ room_id: roomId });
    if (date) sp.set("date", date);
    if (startPeriod) sp.set("start_period", startPeriod);
    if (endPeriod) sp.set("end_period", endPeriod);
    else if (startPeriod) sp.set("end_period", startPeriod);
    return `/apply?${sp.toString()}`;
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">教室列表與可用性查詢</h1>
          <p className="text-sm text-nycu-silver mt-1">
            依教學館、容納人數、固定設備（BR14）與使用日期節次即時篩選空教室。
          </p>
        </div>
        <Link
          to="/calendar"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold transition-colors"
        >
          <CalendarDays className="w-4 h-4" />
          切換週行事曆檢視
        </Link>
      </div>

      {/* Filter Panel */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-gray-800">
            <Filter className="w-4 h-4 text-nycu-blue" />
            篩選條件
          </div>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-xs text-nycu-silver hover:text-nycu-blue transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            重設條件
          </button>
        </div>

        {/* Row 1: Basic search */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-nycu-silver absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchClassrooms()}
              placeholder="搜尋教室代碼或名稱（如 KB302）"
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
            />
          </div>

          <select
            value={buildingId}
            onChange={(e) => setBuildingId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
          >
            <option value="">所有教學館</option>
            {buildings.map((b) => (
              <option key={b.building_id} value={b.building_id}>
                {b.building_id} {b.building_name}
              </option>
            ))}
          </select>

          <select
            value={roomType}
            onChange={(e) => setRoomType(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
          >
            <option value="">所有教室類型</option>
            <option value="一般">一般教室</option>
            <option value="電腦">電腦教室</option>
            <option value="實驗">實驗教室</option>
            <option value="會議">會議 / 研討室</option>
          </select>

          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={500}
              value={minCapacity}
              onChange={(e) => setMinCapacity(e.target.value)}
              placeholder="最少容納人數"
              className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
            />
            <button
              type="button"
              onClick={fetchClassrooms}
              className="px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold shrink-0 transition-colors"
            >
              查詢
            </button>
          </div>
        </div>

        {/* Row 2: Availability by Date & Period (B.5.1) */}
        <div className="pt-3 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
          <div>
            <label className="block text-[11px] font-semibold text-nycu-silver mb-1">
              查詢日期（檢查空檔）
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-sm focus:outline-none focus:border-nycu-blue"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-nycu-silver mb-1">
              開始節次
            </label>
            <select
              value={startPeriod}
              onChange={(e) => setStartPeriod(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
            >
              <option value="">不限</option>
              {periods.map((p) => (
                <option key={p.period_id} value={p.period_id}>
                  第 {p.period_id} 節 ({p.start_time}-{p.end_time})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-nycu-silver mb-1">
              結束節次
            </label>
            <select
              value={endPeriod}
              onChange={(e) => setEndPeriod(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:border-nycu-blue"
            >
              <option value="">不限</option>
              {periods.map((p) => (
                <option key={p.period_id} value={p.period_id}>
                  第 {p.period_id} 節 ({p.start_time}-{p.end_time})
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-700 pt-4 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyAvailable}
              disabled={!date}
              onChange={(e) => setOnlyAvailable(e.target.checked)}
              className="rounded border-gray-300 text-nycu-blue focus:ring-nycu-blue"
            />
            <span className={!date ? "text-nycu-silver" : ""}>僅顯示該時段可借教室</span>
          </label>
        </div>

        {/* Row 3: Fixed Equipment Multi-select (BR14) */}
        <div className="pt-3 border-t border-gray-100">
          <div className="text-[11px] font-semibold text-nycu-silver mb-2 flex items-center gap-1.5">
            <Monitor className="w-3.5 h-3.5" />
            固定設備篩選（可複選，教室須同時具備所選設備；固定設備不單獨外借）
          </div>
          <div className="flex flex-wrap gap-2">
            {equipments.map((eq) => {
              const active = selectedEquips.includes(eq.equip_id);
              return (
                <button
                  key={eq.equip_id}
                  type="button"
                  onClick={() => toggleEquip(eq.equip_id)}
                  className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                    active
                      ? "bg-nycu-blue text-white border-nycu-blue"
                      : "bg-white text-gray-700 border-gray-300 hover:border-nycu-blue hover:text-nycu-blue"
                  }`}
                >
                  {eq.equip_name}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="text-center py-12 text-sm text-nycu-silver">載入教室清單中...</div>
      ) : classrooms.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-sm text-nycu-silver">
          找不到符合篩選條件的教室，請嘗試放寬條件。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {classrooms.map((room) => {
            const closed = room.status === "停用";
            const unavailableOnDate = Boolean(date) && !room.is_available;
            return (
              <div
                key={room.room_id}
                className={`bg-white rounded-xl border transition-all flex flex-col justify-between overflow-hidden ${
                  closed
                    ? "border-gray-200 opacity-80"
                    : "border-gray-200 hover:border-nycu-blue/50 shadow-sm"
                }`}
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-nycu-blue-light text-nycu-blue">
                          {room.room_id}
                        </span>
                        <span className="text-xs text-nycu-silver">{room.room_type}教室</span>
                      </div>
                      <h2 className="text-lg font-bold text-gray-900 mt-1.5">{room.room_name}</h2>
                    </div>
                    <RoomStatusBadge status={room.status} />
                  </div>

                  <div className="flex items-center gap-4 text-xs text-gray-600">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-nycu-silver" />
                      {room.building_name}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3.5 h-3.5 text-nycu-silver" />
                      容納 {room.capacity} 人
                    </span>
                  </div>

                  {/* Date availability badge */}
                  {date && (
                    <div
                      className={`text-xs px-3 py-1.5 rounded-lg flex items-center gap-1.5 font-medium ${
                        room.is_available
                          ? "bg-teal-50 text-teal-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {room.is_available ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {date} 所選時段可借用
                        </>
                      ) : (
                        <>
                          <XCircle className="w-3.5 h-3.5" />
                          {closed ? "教室停用中" : `${date} 所選時段已有佔用`}
                        </>
                      )}
                    </div>
                  )}

                  {/* Fixed Equipments */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {room.equipments.map((eq) => (
                      <span
                        key={eq.equip_id}
                        className="text-[11px] px-2 py-0.5 rounded bg-nycu-surface text-gray-700 border border-gray-200"
                      >
                        {eq.equip_name}
                        {eq.quantity > 1 ? ` ×${eq.quantity}` : ""}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Card Footer Actions */}
                <div className="px-5 py-3 bg-gray-50/70 border-t border-gray-100 flex items-center justify-between gap-2">
                  <Link
                    to={`/classrooms/${room.room_id}`}
                    className="text-xs font-semibold text-nycu-blue hover:underline"
                  >
                    詳情與週行事曆 →
                  </Link>
                  {closed || unavailableOnDate ? (
                    <span className="text-xs px-3 py-1.5 rounded-lg bg-gray-200 text-gray-500 font-medium cursor-not-allowed">
                      {closed ? "停用不可借" : "時段已佔用"}
                    </span>
                  ) : (
                    <Link
                      to={buildApplyLink(room.room_id)}
                      className="text-xs px-3.5 py-1.5 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white font-semibold transition-colors"
                    >
                      立即申請
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
