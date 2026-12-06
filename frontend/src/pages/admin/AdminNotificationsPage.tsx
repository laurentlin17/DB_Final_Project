import { useEffect, useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { api } from "../../api/client";
import type { NotificationLogItem } from "../../types";

const EVENT_COLORS: Record<NotificationLogItem["event_type"], string> = {
  核准通知: "bg-teal-50 text-teal-700 border-teal-200",
  駁回通知: "bg-red-50 text-red-700 border-red-200",
  取消通知: "bg-gray-100 text-gray-700 border-gray-300",
  異動通知: "bg-amber-50 text-amber-700 border-amber-200",
};

export function AdminNotificationsPage() {
  const [logs, setLogs] = useState<NotificationLogItem[]>([]);
  const [eventType, setEventType] = useState("");
  const [loading, setLoading] = useState(true);

  const fetchLogs = () => {
    setLoading(true);
    const params: Record<string, string> = {};
    if (eventType) params.event_type = eventType;
    api
      .get<NotificationLogItem[]>("/admin/notifications/", { params })
      .then((res) => setLogs(res.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventType]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">系統通知管理（BR16 模擬 Email 紀錄）</h1>
          <p className="text-sm text-nycu-silver mt-1">
            當申請單核准、駁回、取消或異動時，後端查詢 MySQL{" "}
            <code className="font-mono text-nycu-blue">V_NOTIFY_CONTACTS</code> 取得申請人與負責教授 Email 並寫入寄信紀錄。
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-xs bg-white"
          >
            <option value="">所有通知類型</option>
            <option value="核准通知">核准通知</option>
            <option value="駁回通知">駁回通知</option>
            <option value="取消通知">取消通知</option>
            <option value="異動通知">異動通知</option>
          </select>
          <button
            type="button"
            onClick={fetchLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:border-nycu-blue hover:text-nycu-blue bg-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新整理
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-12 text-center text-sm text-nycu-silver">載入通知紀錄中...</div>
      ) : logs.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-200 p-12 text-center text-sm text-nycu-silver">
          尚無 Email 通知紀錄。於審核核准／駁回或申請人取消／異動後，將自動顯示於此。
        </div>
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <div
              key={log.id}
              className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-nycu-blue" />
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-semibold border ${EVENT_COLORS[log.event_type]}`}
                  >
                    {log.event_type}
                  </span>
                  <span className="font-bold text-sm text-gray-900">{log.subject}</span>
                </div>
                <span className="text-xs text-nycu-silver tabular-nums">
                  {log.created_at.replace("T", " ").slice(0, 19)}
                </span>
              </div>
              <div className="text-xs text-gray-600">
                <strong>收件人（V_NOTIFY_CONTACTS）：</strong>
                <span className="font-mono text-nycu-blue">{log.recipients}</span>
              </div>
              <pre className="text-xs text-gray-700 bg-nycu-surface p-3 rounded-lg whitespace-pre-wrap font-sans leading-relaxed border border-gray-100">
                {log.body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
