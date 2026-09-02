import { useState } from "react";
import { useRole } from "../App";
import { ReturnForm, type ReturnFormValues } from "../components/ReturnForm";
import { ApiError, type ApiFieldError } from "../services/apiClient";
import { returnEquipment } from "../services/lendingService";

export function ReturnPage() {
  const role = useRole();
  const [errors, setErrors] = useState<ApiFieldError[]>([]);
  const [completedEquipmentId, setCompletedEquipmentId] = useState<string | null>(null);

  async function handleSubmit(values: ReturnFormValues) {
    setErrors([]);
    setCompletedEquipmentId(null);
    try {
      const result = await returnEquipment(
        values.equipment_id,
        { return_date: values.return_date },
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
      <h1 className="page-title">返却</h1>
      <div className="page-body">
        {completedEquipmentId && <p>返却処理が完了しました（備品ID: {completedEquipmentId}）</p>}
        <ReturnForm errors={errors} onSubmit={handleSubmit} />
      </div>
    </div>
  );
}
