import { useEffect, useState, type FormEvent } from "react";
import type { ApiFieldError } from "../services/apiClient";
import { ErrorMessageList } from "./ErrorMessageList";

export interface LendingFormValues {
  equipment_id: string;
  employee_number: string;
  lending_date: string;
  return_due_date: string;
}

interface LendingFormProps {
  errors: ApiFieldError[];
  onSubmit: (values: LendingFormValues) => void;
}

const initialValues: LendingFormValues = {
  equipment_id: "",
  employee_number: "",
  lending_date: "",
  return_due_date: "",
};

export function LendingForm({ errors, onSubmit }: LendingFormProps) {
  const [values, setValues] = useState<LendingFormValues>(initialValues);
  // 修正済み項目のエラー表示を解除するため、値が変更されたフィールド名を保持する(spec.md エッジケース#8)
  const [editedFields, setEditedFields] = useState<Set<string>>(new Set());

  // 新たなエラー応答が届いたら(=再検証結果)、これまでの解除状態をリセットする
  useEffect(() => {
    setEditedFields(new Set());
  }, [errors]);

  function handleChange(field: keyof LendingFormValues, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setEditedFields((prev) => new Set(prev).add(field));
  }

  function fieldError(field: keyof LendingFormValues): string | undefined {
    if (editedFields.has(field)) {
      return undefined;
    }
    return errors.find((e) => e.field === field)?.message;
  }

  const visibleErrors = errors.filter((e) => e.field === null || !editedFields.has(e.field));

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    onSubmit(values);
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErrorMessageList errors={visibleErrors} />
      <label>
        備品ID
        <input
          value={values.equipment_id}
          onChange={(e) => handleChange("equipment_id", e.target.value)}
        />
      </label>
      {fieldError("equipment_id") && (
        <span className="field-error">{fieldError("equipment_id")}</span>
      )}
      <label>
        貸与先(社員番号)
        <input
          value={values.employee_number}
          onChange={(e) => handleChange("employee_number", e.target.value)}
        />
      </label>
      {fieldError("employee_number") && (
        <span className="field-error">{fieldError("employee_number")}</span>
      )}
      <label>
        貸与日
        <input
          type="date"
          value={values.lending_date}
          onChange={(e) => handleChange("lending_date", e.target.value)}
        />
      </label>
      {fieldError("lending_date") && (
        <span className="field-error">{fieldError("lending_date")}</span>
      )}
      <label>
        返却予定日
        <input
          type="date"
          value={values.return_due_date}
          onChange={(e) => handleChange("return_due_date", e.target.value)}
        />
      </label>
      {fieldError("return_due_date") && (
        <span className="field-error">{fieldError("return_due_date")}</span>
      )}
      <button type="submit">貸出登録</button>
    </form>
  );
}
