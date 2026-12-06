import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { Classroom } from "../types";
import { WeeklyCalendarGrid } from "../components/WeeklyCalendarGrid";
import { RoomStatusBadge } from "../components/StatusBadge";

export function CalendarPage() {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");

  useEffect(() => {
    api.get<Classroom[]>("/classrooms/").then((res) => {
      setClassrooms(res.data);
      if (res.data.length > 0) {
        setSelectedRoomId(res.data[0].room_id);
      }
    });
  }, []);

  const selectedRoom = classrooms.find((c) => c.room_id === selectedRoomId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">週行事曆時段檢視</h1>
          <p className="text-sm text-nycu-silver mt-1">
            資料來源：MySQL `V_OCCUPIED` 檢視表。點擊任意空白時段即可快速跳轉建立借用申請。
          </p>
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs font-semibold text-gray-700">選擇教室：</label>
          <select
            value={selectedRoomId}
            onChange={(e) => setSelectedRoomId(e.target.value)}
            className="px-3.5 py-2 rounded-lg border border-gray-300 text-sm font-medium bg-white focus:outline-none focus:border-nycu-blue"
          >
            {classrooms.map((c) => (
              <option key={c.room_id} value={c.room_id}>
                {c.room_id} — {c.room_name}（{c.capacity}人{c.status === "停用" ? " · 停用" : ""}）
              </option>
            ))}
          </select>
          {selectedRoom && <RoomStatusBadge status={selectedRoom.status} />}
        </div>
      </div>

      {selectedRoomId && (
        <WeeklyCalendarGrid
          roomId={selectedRoomId}
          roomClosed={selectedRoom?.status === "停用"}
        />
      )}
    </div>
  );
}
