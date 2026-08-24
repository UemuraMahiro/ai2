import { apiClient, type UserRole } from "./apiClient";

export interface LendingCreateInput {
  employee_number: string;
  lending_date: string;
  return_due_date: string;
}

export interface LendingRecordResponse {
  id: string;
  equipment_id: string;
  employee_number: string;
  lending_date: string;
  return_due_date: string;
  return_date: string | null;
}

export function lendEquipment(
  equipmentId: string,
  input: LendingCreateInput,
  role: UserRole
): Promise<LendingRecordResponse> {
  return apiClient.post<LendingRecordResponse>(`/equipment/${equipmentId}/lending`, role, input);
}

export interface ReturnInput {
  return_date: string;
}

export function returnEquipment(
  equipmentId: string,
  input: ReturnInput,
  role: UserRole
): Promise<LendingRecordResponse> {
  return apiClient.post<LendingRecordResponse>(`/equipment/${equipmentId}/return`, role, input);
}
