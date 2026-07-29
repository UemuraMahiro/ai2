/**
 * バックエンド API と共有する型定義。
 */
export type Priority = "high" | "medium" | "low";

export interface ProgressDisplay {
  label: string;
  color: "red" | "normal" | "green";
}

export interface Task {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  priority: Priority;
  start_date_planned: string | null;
  end_date_planned: string | null;
  start_date_actual: string | null;
  end_date_actual: string | null;
  completed: boolean;
  parent_id: string | null;
  man_days: number | null;
  deadline_color: "yellow" | "red" | "normal";
  progress_display: ProgressDisplay | null;
  created_at: string;
  updated_at: string;
}

export interface TaskInput {
  title: string;
  description?: string | null;
  priority?: Priority;
  start_date_planned?: string | null;
  end_date_planned?: string | null;
  start_date_actual?: string | null;
  end_date_actual?: string | null;
  parent_id?: string | null;
}

export interface CalendarSetting {
  weekends_enabled: boolean;
  national_holidays_enabled: boolean;
  paid_leave_dates: string[];
}

export interface UserPublic {
  id: string;
  username: string;
  created_at: string;
}
