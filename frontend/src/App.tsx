import { useEffect, useState } from "react";
import axios from "axios";

interface HealthData {
  status: string;
  database: string;
  connections: {
    default: { mysql_user: string; fn_is_admin_session: boolean };
    admin_db: { mysql_user: string; fn_is_admin_session: boolean };
  };
  table_counts: Record<string, number>;
}

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

export default function App() {
  const [health, setHealth] = useState<HealthData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    axios
      .get<HealthData>(`${API_BASE}/health/`)
      .then((res) => setHealth(res.data))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen bg-nycu-surface flex flex-col">
      {/* Top NYCU Brand Header (Color mode on white per NYCU Brand Guidelines P.14) */}
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-4">
            <span className="text-2xl font-black tracking-wider text-nycu-blue select-none">
              NYCU
            </span>
            <div className="h-6 w-px bg-gray-300" />
            <div>
              <div className="text-sm font-bold text-black tracking-wide">
                國立陽明交通大學
              </div>
              <div className="text-xs text-nycu-silver">
                高雄校區校屬教學館｜教室場地借用管理系統
              </div>
            </div>
          </div>
          <span className="text-xs font-medium px-3 py-1 rounded-full bg-nycu-blue-light text-nycu-blue">
            Phase 1 基礎串通完成
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10">
        <div className="bg-white rounded-xl border border-gray-200 p-8 shadow-sm">
          <h1 className="text-xl font-bold text-nycu-blue mb-2">
            系統環境與資料庫連線狀態
          </h1>
          <p className="text-sm text-nycu-silver mb-6">
            驗證 React (Vite + Tailwind) → Django DRF → MySQL 8.0 (`CLASSROOM_DB`) 雙連線架構
          </p>

          {error && (
            <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              無法連線至後端 API：{error}
            </div>
          )}

          {!health && !error && (
            <div className="text-sm text-nycu-silver">正在檢查後端與資料庫連線...</div>
          )}

          {health && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-lg bg-nycu-surface border border-gray-200">
                  <div className="text-xs font-medium text-nycu-silver mb-1">
                    師生前台連線 (default)
                  </div>
                  <div className="font-mono text-sm font-semibold text-gray-900">
                    {health.connections.default.mysql_user}
                  </div>
                  <div className="text-xs text-gray-600 mt-1">
                    fn_is_admin_session():{" "}
                    <span className="font-mono font-semibold">
                      {String(health.connections.default.fn_is_admin_session)}
                    </span>
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-nycu-blue-light border border-nycu-blue/20">
                  <div className="text-xs font-medium text-nycu-blue mb-1">
                    管理者後台連線 (admin_db)
                  </div>
                  <div className="font-mono text-sm font-semibold text-nycu-blue">
                    {health.connections.admin_db.mysql_user}
                  </div>
                  <div className="text-xs text-nycu-blue/80 mt-1">
                    fn_is_admin_session():{" "}
                    <span className="font-mono font-semibold">
                      {String(health.connections.admin_db.fn_is_admin_session)}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <h2 className="text-sm font-bold text-gray-800 mb-3">
                  CLASSROOM_DB 資料表筆數（8 張 3NF 核心表）
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(health.table_counts).map(([tbl, count]) => (
                    <div
                      key={tbl}
                      className="p-3 rounded-lg border border-gray-200 bg-white"
                    >
                      <div className="text-xs font-mono text-nycu-silver truncate">
                        {tbl}
                      </div>
                      <div className="text-2xl font-bold text-nycu-blue tabular-nums mt-1">
                        {count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
