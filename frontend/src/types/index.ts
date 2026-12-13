export type UserType = "學生" | "教師" | "管理者";
export type RoomType = "一般" | "電腦" | "實驗" | "會議";
export type RoomStatus = "可用" | "停用";
export type AppType = "一般借用" | "上課佔用" | "校外借用";
export type AppStatus = "待審" | "核准" | "駁回" | "取消";

export interface AppUser {
  user_id: string;
  name: string;
  email: string;
  phone: string | null;
  dept: string;
  user_type: UserType;
}

export interface Building {
  building_id: string;
  building_name: string;
  address: string | null;
}

export interface Equipment {
  equip_id: number;
  equip_name: string;
}

export interface ClassroomEquipmentItem {
  equip_id: number;
  equip_name: string;
  quantity: number;
}

export interface Period {
  period_id: number;
  start_time: string;
  end_time: string;
}

export interface Classroom {
  room_id: string;
  building_id: string;
  building_name: string;
  room_name: string;
  capacity: number;
  room_type: RoomType;
  status: RoomStatus;
  equipments: ClassroomEquipmentItem[];
  is_available: boolean;
}

export interface CalendarSlot {
  room_id: string;
  room_name: string;
  use_date: string;
  period_id: number;
  start_time: string;
  end_time: string;
  app_type: AppType;
  status: AppStatus;
  app_id: number;
  title: string;
}

export interface WeeklyCalendarResponse {
  week_start: string;
  week_end: string;
  room_id: string | null;
  slots: CalendarSlot[];
}

export interface BookingSlotDetail {
  slot_id: number;
  room_id: string;
  room_name: string;
  use_date: string;
  period_id: number;
  start_time: string;
  end_time: string;
}

export interface ApplicationItem {
  app_id: number;
  applicant_id: string;
  applicant: string;
  advisor_id: string | null;
  advisor: string | null;
  app_type: AppType;
  event_name: string;
  attendees: number;
  note: string | null;
  status: AppStatus;
  apply_time: string;
  review_time: string | null;
  review_note: string | null;
  reviewer: string | null;
  first_date: string | null;
  last_date: string | null;
  n_slots: number;
  slots: BookingSlotDetail[];
  org_name?: string | null;
  reverted_to_pending?: boolean;
}

export interface PendingItem {
  app_id: number;
  apply_time: string;
  event_name: string;
  attendees: number;
  note: string | null;
  applicant_id: string;
  applicant: string;
  dept: string;
  advisor: string | null;
  first_date: string | null;
  n_slots: number;
  rooms: string | null;
  slots: BookingSlotDetail[];
  is_overdue?: boolean;
}

export interface NotificationLogItem {
  id: number;
  app_id: number;
  event_type: "核准通知" | "駁回通知" | "取消通知" | "異動通知";
  recipients: string;
  subject: string;
  body: string;
  created_at: string;
}

export interface ApiErrorPayload {
  code?: string;
  mysql_errno?: number;
  raw_message?: string;
  message?: string;
  detail?: string;
}
