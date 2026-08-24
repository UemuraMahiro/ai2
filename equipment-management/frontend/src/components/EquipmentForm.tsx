import { useEffect, useState, type FormEvent } from "react";
import type { ApiFieldError } from "../services/apiClient";
import { ErrorMessageList } from "./ErrorMessageList";

// カテゴリ一覧取得APIはcontracts/equipment-lending-api.mdの対象外(参照専用シードデータ)のため、
// backend/data/categories.jsonのシード内容に合わせた暫定の固定リストを用いる。
const CATEGORIES = [
  { id: "cat-pc", name: "PC" },
  { id: "cat-monitor", name: "モニター" },
  { id: "cat-phone", name: "携帯電話" },
];

export interface EquipmentFormValues {
  management_number: string;
  name: string;
  purchase_date: string;
  price: string;
  category_id: string;
}

interface EquipmentFormProps {
  errors: ApiFieldError[];
  onSubmit: (values: EquipmentFormValues) => void;
}

const initialValues: EquipmentFormValues = {
  management_number: "",
  name: "",
  purchase_date: "",
  price: "",
  category_id: "",
};

export function EquipmentForm({ errors, onSubmit }: EquipmentFormProps) {
  const [values, setValues] = useState<EquipmentFormValues>(initialValues);
  // 修正済み項目のエラー表示を解除するため、値が変更されたフィールド名を保持する(spec.md エッジケース#8)
  const [editedFields, setEditedFields] = useState<Set<string>>(new Set());

  // 新たなエラー応答が届いたら(=再検証結果)、これまでの解除状態をリセットする
  useEffect(() => {
    setEditedFields(new Set());
  }, [errors]);

  function handleChange(field: keyof EquipmentFormValues, value: string) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setEditedFields((prev) => new Set(prev).add(field));
  }

  function fieldError(field: keyof EquipmentFormValues): string | undefined {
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
        管理番号
        <input
          value={values.management_number}
          onChange={(e) => handleChange("management_number", e.target.value)}
        />
      </label>
      {fieldError("management_number") && (
        <span className="field-error">{fieldError("management_number")}</span>
      )}
      <label>
        備品名
        <input value={values.name} onChange={(e) => handleChange("name", e.target.value)} />
      </label>
      {fieldError("name") && <span className="field-error">{fieldError("name")}</span>}
      <label>
        購入日
        <input
          type="date"
          value={values.purchase_date}
          onChange={(e) => handleChange("purchase_date", e.target.value)}
        />
      </label>
      {fieldError("purchase_date") && (
        <span className="field-error">{fieldError("purchase_date")}</span>
      )}
      <label>
        金額
        <input
          type="number"
          value={values.price}
          onChange={(e) => handleChange("price", e.target.value)}
        />
      </label>
      {fieldError("price") && <span className="field-error">{fieldError("price")}</span>}
      <label>
        カテゴリ
        <select
          value={values.category_id}
          onChange={(e) => handleChange("category_id", e.target.value)}
        >
          <option value="">選択してください</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {fieldError("category_id") && (
        <span className="field-error">{fieldError("category_id")}</span>
      )}
      <button type="submit">登録</button>
    </form>
  );
}
