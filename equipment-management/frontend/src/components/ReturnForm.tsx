import { useEffect, useState, type FormEvent } from "react";
import type { ApiFieldError } from "../services/apiClient";
import { ErrorMessageList } from "./ErrorMessageList";

export interface ReturnFormValues {
  equipment_id: string;
  return_date: string;
}

interface ReturnFormProps {
  errors: ApiFieldError[];
  onSubmit: (values: ReturnFormValues) => void;
}

const initialValues: ReturnFormValues = {
  equipment_id: "",
  return_date: "",
};

export function ReturnForm({ errors, onSubmit }: ReturnFormProps) {
  const [values, setValues] = useState<ReturnFormValues>(initialValues);
  // 修正済み項目のエラー表示を解除するため、値が変更されたフィールド名を保持する(spec.md エッジケース#8)
  const [editedFields, setEditedFields] = useState<Set<string>>(new Set());

  // 新たなエラー応答が届いたら(=再検証結果)、これまでの解除状態をリセットする
  useEffect(() => {
    setEditedFields(new Set());
  }, [errors]);

  function handleChange(field: keyof ReturnFormValues, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setEditedFields((prev) => new Set(prev).add(field));
  }

  function fieldError(field: keyof ReturnFormValues): string | undefined {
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
        返却日
        <input
          type="date"
          value={values.return_date}
          onChange={(e) => handleChange("return_date", e.target.value)}
        />
      </label>
      {fieldError("return_date") && <span className="field-error">{fieldError("return_date")}</span>}
      <button type="submit">返却登録</button>
    </form>
  );
}
