import type { EquipmentListItem, EquipmentStatus } from "../services/equipmentService";

const STATUS_LABELS: Record<EquipmentStatus, string> = {
  available: "貸与可能",
  lent: "貸与中",
  disposed: "廃棄",
};

interface EquipmentTableProps {
  items: EquipmentListItem[];
}

export function EquipmentTable({ items }: EquipmentTableProps) {
  if (items.length === 0) {
    return <p>登録されている備品はありません</p>;
  }

  return (
    <table>
      <thead>
        <tr>
          <th>備品ID</th>
          <th>管理番号</th>
          <th>備品名</th>
          <th>状態</th>
          <th>カテゴリ</th>
          <th>貸与先</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id}>
            <td>{item.id}</td>
            <td>{item.management_number}</td>
            <td>{item.name}</td>
            <td>{STATUS_LABELS[item.status]}</td>
            <td>{item.category_name ?? item.category_id}</td>
            <td>
              {item.lending
                ? `${item.lending.employee_name ?? "(氏名不明)"}(${item.lending.employee_number})`
                : "-"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
