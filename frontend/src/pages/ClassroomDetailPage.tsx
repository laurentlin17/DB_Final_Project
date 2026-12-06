import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Building2, FilePlus2, Monitor, Users } from "lucide-react";
import { api } from "../api/client";
import type { Classroom } from "../types";
import { RoomStatusBadge } from "../components/StatusBadge";
import { WeeklyCalendarGrid } from "../components/WeeklyCalendarGrid";

export function ClassroomDetailPage() {
  const { roomId } = useParams<{ roomId: string }>();
  const [room, setRoom] = useState<Classroom | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!roomId) return;
    setLoading(true);
    api
      .get<Classroom>(`/classrooms/${roomId}/`)
      .then((res) => setRoom(res.data))
      .finally(() => setLoading(false));
  }, [roomId]);

  if (loading) {
    return <div className="py-12 text-center text-sm text-nycu-silver">載入教室資訊中...</div>;
  }

  if (!room) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
        <p className="text-sm text-gray-600 mb-4">找不到該教室資訊。</p>
        <Link to="/classrooms" className="text-sm font-semibold text-nycu-blue hover:underline">
          返回教室列表
        </Link>
      </div>
    );
  }

  const closed = room.status === "停用";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <Link
          to="/classrooms"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-nycu-silver hover:text-nycu-blue transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          返回教室列表
        </Link>

        {!closed && (
          <Link
            to={`/apply?room_id=${encodeURIComponent(room.room_id)}`}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold transition-colors"
          >
            <FilePlus2 className="w-4 h-4" />
            申請借用 {room.room_id}
          </Link>
        )}
      </div>

      {/* Classroom Header Card (B.4.1 / B.4.2 / B.4.3) */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-3">
        {/* Visual Room Banner (B.4.3) */}
        <div className="bg-nycu-blue text-white p-8 flex flex-col justify-between min-h-[180px]">
          <div className="flex items-center justify-between">
            <span className="font-mono text-sm font-bold px-2.5 py-1 rounded bg-white/15">
              {room.room_id}
            </span>
            <RoomStatusBadge status={room.status} />
          </div>
          <div className="mt-6">
            <div className="text-xs text-white/70">{room.building_name}</div>
            <h1 className="text-2xl font-bold mt-1">{room.room_name}</h1>
          </div>
        </div>

        {/* Basic Info + Fixed Equipments */}
        <div className="lg:col-span-2 p-6 space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div className="p-3.5 rounded-lg bg-nycu-surface">
              <div className="text-xs text-nycu-silver flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5" />
                教室類型
              </div>
              <div className="text-base font-bold text-gray-900 mt-1">{room.room_type}教室</div>
            </div>
            <div className="p-3.5 rounded-lg bg-nycu-surface">
              <div className="text-xs text-nycu-silver flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                可容納人數（BR7）
              </div>
              <div className="text-base font-bold text-nycu-blue tabular-nums mt-1">
                {room.capacity} 人
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-nycu-surface">
              <div className="text-xs text-nycu-silver flex items-center gap-1">
                <Monitor className="w-3.5 h-3.5" />
                固定設備項目
              </div>
              <div className="text-base font-bold text-gray-900 tabular-nums mt-1">
                {room.equipments.length} 項
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-xs font-bold text-gray-700 mb-2">教室固定設備清單（BR14 不可單獨外借）</h2>
            <div className="flex flex-wrap gap-2">
              {room.equipments.map((eq) => (
                <span
                  key={eq.equip_id}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-800"
                >
                  {eq.equip_name}
                  <span className="font-mono text-nycu-blue font-bold">×{eq.quantity}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Embedded Weekly Calendar */}
      <div>
        <h2 className="text-base font-bold text-gray-900 mb-3">
          {room.room_id} 週行事曆（點擊空白時段可直接申請）
        </h2>
        <WeeklyCalendarGrid roomId={room.room_id} roomClosed={closed} />
      </div>
    </div>
  );
}
