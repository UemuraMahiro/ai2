import { useState } from "react";
import { useRole } from "../App";
import { EquipmentForm, type EquipmentFormValues } from "../components/EquipmentForm";
import { ApiError, type ApiFieldError } from "../services/apiClient";
import { registerEquipment } from "../services/equipmentService";

export function EquipmentRegisterPage() {
  const role = useRole();
  const [errors, setErrors] = useState<ApiFieldError[]>([]);
  const [registeredId, setRegisteredId] = useState<string | null>(null);

  async function handleSubmit(values: EquipmentFormValues) {
    setErrors([]);
    setRegisteredId(null);
    try {
      const result = await registerEquipment(
        {
          management_number: values.management_number,
          name: values.name,
          purchase_date: values.purchase_date,
          price: Number(values.price),
          category_id: values.category_id,
        },
        role
      );
      setRegisteredId(result.id);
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
      <h1 className="page-title">備品登録</h1>
      <div className="page-body">
        {registeredId && <p>登録が完了しました（備品ID: {registeredId}）</p>}
        <EquipmentForm errors={errors} onSubmit={handleSubmit} />
      </div>
    </div>
  );
}
