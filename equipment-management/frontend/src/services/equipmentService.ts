import { apiClient, type UserRole } from "./apiClient";

export interface EquipmentRegisterInput {
  management_number: string;
  name: string;
  purchase_date: string;
  price: number;
  category_id: string;
}

export type EquipmentStatus = "available" | "lent" | "disposed";

export interface EquipmentResponse {
  id: string;
  management_number: string;
  name: string;
  purchase_date: string;
  price: number;
  category_id: string;
  status: EquipmentStatus;
}

export function registerEquipment(
  input: EquipmentRegisterInput,
  role: UserRole
): Promise<EquipmentResponse> {
  return apiClient.post<EquipmentResponse>("/equipment", role, input);
}

export interface EquipmentLendingSummary {
  employee_number: string;
  employee_name: string | null;
}

export interface EquipmentListItem {
  id: string;
  management_number: string;
  name: string;
  status: EquipmentStatus;
  category_id: string;
  category_name: string | null;
  lending: EquipmentLendingSummary | null;
}

export interface EquipmentListResponse {
  items: EquipmentListItem[];
  total: number;
}

export function getEquipmentList(
  role: UserRole,
  page = 1,
  pageSize = 50
): Promise<EquipmentListResponse> {
  return apiClient.get<EquipmentListResponse>(
    `/equipment?page=${page}&page_size=${pageSize}`,
    role
  );
}
