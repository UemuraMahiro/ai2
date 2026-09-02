import { useEffect, useState } from "react";
import { useRole } from "../App";
import { EquipmentTable } from "../components/EquipmentTable";
import { ErrorMessageList } from "../components/ErrorMessageList";
import { ApiError, type ApiFieldError } from "../services/apiClient";
import { getEquipmentList, type EquipmentListItem } from "../services/equipmentService";

export function EquipmentListPage() {
  const role = useRole();
  const [items, setItems] = useState<EquipmentListItem[]>([]);
  const [errors, setErrors] = useState<ApiFieldError[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrors([]);
    getEquipmentList(role)
      .then((result) => {
        if (!cancelled) {
          setItems(result.items ?? []);
        }
      })
      .catch((e) => {
        if (cancelled) return;
        if (e instanceof ApiError) {
          setErrors(e.errors);
        } else {
          setErrors([{ field: null, message: "システムエラーが発生しました" }]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [role]);

  return (
    <div className="page">
      <h1 className="page-title">備品一覧</h1>
      <div className="page-body">
        <ErrorMessageList errors={errors} />
        {loading ? <p>読み込み中...</p> : <EquipmentTable items={items} />}
      </div>
    </div>
  );
}
