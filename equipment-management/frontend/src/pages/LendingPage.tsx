import { useState } from "react";
import { useRole } from "../App";
import { LendingForm, type LendingFormValues } from "../components/LendingForm";
import { ApiError, type ApiFieldError } from "../services/apiClient";
import { lendEquipment } from "../services/lendingService";

export function LendingPage() {
  const role = useRole();
  const [errors, setErrors] = useState<ApiFieldError[]>([]);
  const [completedEquipmentId, setCompletedEquipmentId] = useState<string | null>(null);

  async function handleSubmit(values: LendingFormValues) {
    setErrors([]);
    setCompletedEquipmentId(null);
    try {
      const result = await lendEquipment(
        values.equipment_id,
        {
          employee_number: values.employee_number,
          lending_date: values.lending_date,
          return_due_date: values.return_due_date,
        },
        role
      );
      setCompletedEquipmentId(result.equipment_id);
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.errors);
      } else {
        setErrors([{ field: null, message: "システムエラーが発生しました" }]);
      }
    }
  }

  return (
    <div className="page">
      <h1 className="page-title">貸出</h1>
      <div className="page-body">
        {completedEquipmentId && <p>貸出登録が完了しました（備品ID: {completedEquipmentId}）</p>}
        <LendingForm errors={errors} onSubmit={handleSubmit} />
      </div>
    </div>
  );
}
