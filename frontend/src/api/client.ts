import axios, { AxiosError } from "axios";
import type { ApiErrorPayload } from "../types";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

export const api = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nycu_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractApiError(err: unknown): { code?: string; message: string; raw?: string } {
  if (axios.isAxiosError(err)) {
    const axErr = err as AxiosError<ApiErrorPayload & Record<string, unknown>>;
    const data = axErr.response?.data;
    if (data) {
      if (typeof data.message === "string") {
        return { code: data.code, message: data.message, raw: data.raw_message };
      }
      if (typeof data.detail === "string") {
        return { code: data.code, message: data.detail };
      }
      // DRF field validation errors
      const firstKey = Object.keys(data)[0];
      if (firstKey && Array.isArray(data[firstKey])) {
        return { message: `${firstKey}: ${(data[firstKey] as string[]).join(" ")}` };
      }
    }
    return { message: axErr.message || "網路連線錯誤，請稍後再試。" };
  }
  return { message: "發生未知錯誤，請稍後再試。" };
}
