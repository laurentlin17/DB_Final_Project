import type { AppStatus, AppType, RoomStatus, UserType } from "../types";

export function AppStatusBadge({ status }: { status: AppStatus }) {
  const styles: Record<AppStatus, string> = {
    待審: "bg-amber-50 text-amber-700 border-amber-300",
    核准: "bg-teal-50 text-teal-700 border-teal-300",
    駁回: "bg-red-50 text-red-700 border-red-300",
    取消: "bg-gray-100 text-gray-600 border-gray-300",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function RoomStatusBadge({ status }: { status: RoomStatus }) {
  return status === "可用" ? (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
      <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
      可用
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-nycu-silver border border-gray-300">
      <span className="w-1.5 h-1.5 rounded-full bg-nycu-silver" />
      停用
    </span>
  );
}

export function AppTypeBadge({ appType }: { appType: AppType }) {
  const styles: Record<AppType, string> = {
    上課佔用: "bg-nycu-blue-light text-nycu-blue border-nycu-blue/25",
    校外借用: "bg-indigo-50 text-indigo-700 border-indigo-200",
    一般借用: "bg-slate-100 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${styles[appType]}`}
    >
      {appType}
    </span>
  );
}

export function UserTypeBadge({ userType }: { userType: UserType }) {
  const styles: Record<UserType, string> = {
    學生: "bg-nycu-blue-light text-nycu-blue",
    教師: "bg-teal-50 text-teal-700",
    管理者: "bg-gray-900 text-white",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold ${styles[userType]}`}>
      {userType}
    </span>
  );
}
