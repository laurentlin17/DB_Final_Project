import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Edit3, Plus, Power, ShieldAlert, X } from "lucide-react";
import { api, extractApiError } from "../../api/client";
import type { Building, Classroom, Equipment, RoomType } from "../../types";
import { RoomStatusBadge } from "../../components/StatusBadge";

export function AdminClassroomsPage() {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [equipments, setEquipments] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modal state (create or edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [roomId, setRoomId] = useState("");
  const [buildingId, setBuildingId] = useState("KB");
  const [roomName, setRoomName] = useState("");
  const [capacity, setCapacity] = useState(40);
  const [roomType, setRoomType] = useState<RoomType>("一般");
  const [roomStatus, setRoomStatus] = useState<"可用" | "停用">("可用");
  const [equipQuantities, setEquipQuantities] = useState<Record<number, number>>({});
  const [saving, setSaving] = useState(false);

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      api.get<Classroom[]>("/classrooms/"),
      api.get<Building[]>("/buildings/"),
      api.get<Equipment[]>("/equipment/"),
    ])
      .then(([cRes, bRes, eRes]) => {
        setClassrooms(cRes.data);
        setBuildings(bRes.data);
        setEquipments(eRes.data);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const openCreate = () => {
    setIsEdit(false);
    setRoomId("");
    setBuildingId(buildings[0]?.building_id || "KB");
    setRoomName("");
    setCapacity(40);
    setRoomType("一般");
    setRoomStatus("可用");
    setEquipQuantities({});
    setModalOpen(true);
  };

  const openEdit = (c: Classroom) => {
    setIsEdit(true);
    setRoomId(c.room_id);
    setBuildingId(c.building_id);
    setRoomName(c.room_name);
    setCapacity(c.capacity);
    setRoomType(c.room_type);
    setRoomStatus(c.status);
    const map: Record<number, number> = {};
    for (const eq of c.equipments) {
      map[eq.equip_id] = eq.quantity;
    }
    setEquipQuantities(map);
    setModalOpen(true);
  };

  const handleToggleStatus = async (c: Classroom) => {
    const nextStatus = c.status === "可用" ? "停用" : "可用";
    setError(null);
    try {
      await api.patch(`/admin/classrooms/${c.room_id}/`, { status: nextStatus });
      setFlash(
        `教室 ${c.room_id} 狀態已切換為「${nextStatus}」${
          nextStatus === "停用" ? "（BR11：停用期間將禁止新借用申請）" : ""
        }。`
      );
      loadAll();
    } catch (err) {
      setError(extractApiError(err).message);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const equipList = Object.entries(equipQuantities)
      .filter(([, qty]) => qty > 0)
      .map(([eid, qty]) => ({ equip_id: Number(eid), quantity: qty }));

    try {
      if (isEdit) {
        await api.patch(`/admin/classrooms/${roomId}/`, {
          building_id: buildingId,
          room_name: roomName.trim(),
          capacity: Number(capacity),
          room_type: roomType,
          status: roomStatus,
          equipments: equipList,
        });
        setFlash(`已更新教室 ${roomId} 資料與固定設備配置。`);
      } else {
        await api.post("/admin/classrooms/", {
          room_id: roomId.trim().toUpperCase(),
          building_id: buildingId,
          room_name: roomName.trim(),
          capacity: Number(capacity),
          room_type: roomType,
          status: roomStatus,
          equipments: equipList,
        });
        setFlash(`已新增教室 ${roomId.trim().toUpperCase()}。`);
      }
      setModalOpen(false);
      loadAll();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">教室與固定設備維護</h1>
          <p className="text-sm text-nycu-silver mt-1">
            管理教學館教室基本資料、容納人數、固定設備數量（CLASSROOM_EQUIPMENT）與停用狀態（BR11）。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          新增教室
        </button>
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
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-2 text-sm text-red-800">
          <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-sm text-nycu-silver">載入中...</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-nycu-surface border-b border-gray-200 text-gray-600">
                <th className="py-3 px-4 font-semibold">教室代碼 / 名稱</th>
                <th className="py-3 px-4 font-semibold">教學館 / 類型</th>
                <th className="py-3 px-4 font-semibold">容納人數</th>
                <th className="py-3 px-4 font-semibold">固定設備配置</th>
                <th className="py-3 px-4 font-semibold">狀態</th>
                <th className="py-3 px-4 font-semibold text-right">維護操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {classrooms.map((c) => (
                <tr key={c.room_id} className="hover:bg-gray-50/60">
                  <td className="py-3 px-4">
                    <span className="font-mono font-bold text-nycu-blue">{c.room_id}</span>
                    <div className="font-semibold text-gray-900 mt-0.5">{c.room_name}</div>
                  </td>
                  <td className="py-3 px-4 text-gray-700">
                    <div>{c.building_name}</div>
                    <div className="text-nycu-silver">{c.room_type}教室</div>
                  </td>
                  <td className="py-3 px-4 font-bold text-gray-900 tabular-nums">{c.capacity} 人</td>
                  <td className="py-3 px-4">
                    <div className="flex flex-wrap gap-1 max-w-md">
                      {c.equipments.map((eq) => (
                        <span
                          key={eq.equip_id}
                          className="px-2 py-0.5 rounded bg-nycu-surface border border-gray-200 text-[11px]"
                        >
                          {eq.equip_name} ×{eq.quantity}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <RoomStatusBadge status={c.status} />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-nycu-blue hover:text-nycu-blue font-semibold"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        編輯
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(c)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-semibold ${
                          c.status === "可用"
                            ? "border-amber-300 text-amber-700 hover:bg-amber-50"
                            : "border-teal-300 text-teal-700 hover:bg-teal-50"
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {c.status === "可用" ? "設為停用" : "恢復可用"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Create / Edit Classroom Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">
                {isEdit ? `編輯教室 ${roomId}` : "新增教室"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">教室代碼</label>
                  <input
                    type="text"
                    required
                    disabled={isEdit}
                    maxLength={10}
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    placeholder="例如：KA101"
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">所屬教學館</label>
                  <select
                    value={buildingId}
                    onChange={(e) => setBuildingId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  >
                    {buildings.map((b) => (
                      <option key={b.building_id} value={b.building_id}>
                        {b.building_id} {b.building_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-gray-700 mb-1">教室名稱</label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">容納人數</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">教室類型</label>
                  <select
                    value={roomType}
                    onChange={(e) => setRoomType(e.target.value as RoomType)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  >
                    <option value="一般">一般</option>
                    <option value="電腦">電腦</option>
                    <option value="實驗">實驗</option>
                    <option value="會議">會議</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">狀態</label>
                  <select
                    value={roomStatus}
                    onChange={(e) => setRoomStatus(e.target.value as "可用" | "停用")}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  >
                    <option value="可用">可用</option>
                    <option value="停用">停用</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 border-t border-gray-100">
                <div className="text-xs font-bold text-gray-800 mb-2">
                  固定設備數量（填 0 表示未配置）
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {equipments.map((eq) => (
                    <div
                      key={eq.equip_id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-nycu-surface border border-gray-200 text-xs"
                    >
                      <span className="truncate">{eq.equip_name}</span>
                      <input
                        type="number"
                        min={0}
                        max={99}
                        value={equipQuantities[eq.equip_id] || 0}
                        onChange={(e) =>
                          setEquipQuantities((prev) => ({
                            ...prev,
                            [eq.equip_id]: Number(e.target.value),
                          }))
                        }
                        className="w-16 px-2 py-1 rounded border border-gray-300 bg-white text-right tabular-nums"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-nycu-blue text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? "儲存中..." : "儲存"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
