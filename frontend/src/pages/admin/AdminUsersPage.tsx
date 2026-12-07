import { FormEvent, useEffect, useState } from "react";
import { CheckCircle2, Edit3, KeyRound, Plus, Search, ShieldAlert, X } from "lucide-react";
import { api, extractApiError } from "../../api/client";
import type { AppUser, UserType } from "../../types";
import { UserTypeBadge } from "../../components/StatusBadge";

export function AdminUsersPage() {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [flash, setFlash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [isEdit, setIsEdit] = useState(false);
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [dept, setDept] = useState("電子與光子學士學位學程");
  const [userType, setUserType] = useState<UserType>("學生");
  const [saving, setSaving] = useState(false);

  // Admin reset password modal state
  const [resetTarget, setResetTarget] = useState<AppUser | null>(null);
  const [tempPassword, setTempPassword] = useState("nycu1234");
  const [resetting, setResetting] = useState(false);

  const fetchUsers = () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (q.trim()) params.q = q.trim();
    if (typeFilter) params.user_type = typeFilter;
    api
      .get<AppUser[]>("/admin/users/", { params })
      .then((res) => setUsers(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [typeFilter]);

  const openCreate = () => {
    setIsEdit(false);
    setUserId("");
    setName("");
    setEmail("");
    setPhone("");
    setDept("電子與光子學士學位學程");
    setUserType("學生");
    setModalOpen(true);
  };

  const openEdit = (u: AppUser) => {
    setIsEdit(true);
    setUserId(u.user_id);
    setName(u.name);
    setEmail(u.email);
    setPhone(u.phone || "");
    setDept(u.dept);
    setUserType(u.user_type);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (isEdit) {
        await api.patch(`/admin/users/${userId}/`, {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          dept: dept.trim(),
          user_type: userType,
        });
        setFlash(`已更新使用者 ${userId}（${name.trim()}）資料與身分權限。`);
      } else {
        await api.post("/admin/users/", {
          user_id: userId.trim(),
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim() || null,
          dept: dept.trim(),
          user_type: userType,
        });
        setFlash(`已新增使用者 ${userId.trim()}（${name.trim()}）。`);
      }
      setModalOpen(false);
      fetchUsers();
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const handleAdminResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetting(true);
    setError(null);
    setFlash(null);
    try {
      const res = await api.post<{ message: string }>(
        `/admin/users/${resetTarget.user_id}/reset-password/`,
        { new_password: tempPassword.trim() }
      );
      setFlash(res.data.message);
      setResetTarget(null);
      setTempPassword("nycu1234");
    } catch (err) {
      setError(extractApiError(err).message);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">使用者與權限管理</h1>
          <p className="text-sm text-nycu-silver mt-1">
            管理 <code className="font-mono text-nycu-blue">APP_USER</code> 使用者清單與身分角色（學生／教師／管理者）。
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-nycu-blue hover:bg-nycu-blue-dark text-white text-sm font-semibold"
        >
          <Plus className="w-4 h-4" />
          新增使用者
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

      <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-nycu-silver absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && fetchUsers()}
            placeholder="搜尋編號、姓名、Email 或系所"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 text-xs"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
        >
          <option value="">所有身分</option>
          <option value="學生">學生</option>
          <option value="教師">教師</option>
          <option value="管理者">管理者</option>
        </select>
        <button
          type="button"
          onClick={fetchUsers}
          className="px-4 py-2 rounded-lg bg-nycu-blue text-white text-xs font-semibold"
        >
          搜尋
        </button>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
        {loading ? (
          <div className="py-12 text-center text-sm text-nycu-silver">載入中...</div>
        ) : (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-nycu-surface border-b border-gray-200 text-gray-600">
                <th className="py-3 px-4 font-semibold">編號</th>
                <th className="py-3 px-4 font-semibold">姓名</th>
                <th className="py-3 px-4 font-semibold">身分</th>
                <th className="py-3 px-4 font-semibold">系所 / 單位</th>
                <th className="py-3 px-4 font-semibold">Email / 電話</th>
                <th className="py-3 px-4 font-semibold text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((u) => (
                <tr key={u.user_id} className="hover:bg-gray-50/60">
                  <td className="py-3 px-4 font-mono font-bold text-nycu-blue">{u.user_id}</td>
                  <td className="py-3 px-4 font-semibold text-gray-900">{u.name}</td>
                  <td className="py-3 px-4">
                    <UserTypeBadge userType={u.user_type} />
                  </td>
                  <td className="py-3 px-4 text-gray-700">{u.dept}</td>
                  <td className="py-3 px-4 text-gray-600">
                    <div>{u.email}</div>
                    {u.phone && <div className="text-nycu-silver tabular-nums">{u.phone}</div>}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 hover:border-nycu-blue hover:text-nycu-blue font-semibold"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        編輯
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(u);
                          setTempPassword("nycu1234");
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-700 hover:bg-amber-50 font-semibold"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        重設密碼
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">
                {isEdit ? `編輯使用者 ${userId}` : "新增使用者"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">學號 / 員編</label>
                  <input
                    type="text"
                    required
                    disabled={isEdit}
                    maxLength={10}
                    value={userId}
                    onChange={(e) => setUserId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm disabled:bg-gray-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">身分角色</label>
                  <select
                    value={userType}
                    onChange={(e) => setUserType(e.target.value as UserType)}
                    className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white"
                  >
                    <option value="學生">學生</option>
                    <option value="教師">教師</option>
                    <option value="管理者">管理者</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">姓名</label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">電子郵件</label>
                <input
                  type="email"
                  required
                  maxLength={60}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">聯絡電話</label>
                <input
                  type="text"
                  maxLength={15}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">系所 / 單位</label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={dept}
                  onChange={(e) => setDept(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 text-sm"
                />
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

      {/* Admin Force Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-gray-900">
                重設使用者密碼：{resetTarget.name}（{resetTarget.user_id}）
              </h2>
              <button type="button" onClick={() => setResetTarget(null)}>
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <p className="text-xs text-nycu-silver leading-relaxed">
              因系統採單向雜湊儲存密碼，無法查詢原密碼。請設定一組臨時密碼（預設{" "}
              <code className="font-mono text-gray-800">nycu1234</code>），並請使用者登入後儘速自行變更。
            </p>
            <form onSubmit={handleAdminResetPassword} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  臨時密碼（至少 6 碼）
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-gray-300 text-sm font-mono focus:outline-none focus:border-nycu-blue"
                  />
                  <button
                    type="button"
                    onClick={() => setTempPassword("nycu1234")}
                    className="px-3 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-50 shrink-0"
                  >
                    填入預設
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-5 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {resetting ? "重設中..." : "確認重設密碼"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
