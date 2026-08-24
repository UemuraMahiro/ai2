"""備品サービス(登録・一覧の業務ロジック+入力チェック、FR-001〜004,011〜013,019,020)。"""
from __future__ import annotations

import threading

from src.models.equipment import Equipment, EquipmentStatus
from src.services.validation import (
    FieldError,
    ValidationException,
    check_max_length,
    check_positive_number,
    parse_date,
    require,
)
from src.storage.category_repository import CategoryRepository
from src.storage.employee_repository import EmployeeRepository
from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository

NAME_MAX_LENGTH = 50

# 「管理番号重複確認→書き込み」区間を保護し、同時登録リクエスト間のTOCTOUレースを防ぐ(decision-log.md参照)
_LOCK = threading.Lock()


class EquipmentService:
    def __init__(
        self,
        repository: EquipmentRepository | None = None,
        category_repository: CategoryRepository | None = None,
        employee_repository: EmployeeRepository | None = None,
        lending_repository: LendingRepository | None = None,
    ) -> None:
        self._repository = repository or EquipmentRepository()
        self._category_repository = category_repository or CategoryRepository()
        self._employee_repository = employee_repository or EmployeeRepository()
        self._lending_repository = lending_repository or LendingRepository()

    def register(
        self,
        management_number: str | None,
        name: str | None,
        purchase_date: str | None,
        price: float | None,
        category_id: str | None,
    ) -> Equipment:
        errors: list[FieldError] = []

        require(management_number, "management_number", "管理番号を入力してください", errors)
        if require(name, "name", "備品名を入力してください", errors):
            check_max_length(name, NAME_MAX_LENGTH, "name", "備品名は50文字以内で入力してください", errors)
        # 必須チェック(未入力)と形式チェック(未登録カテゴリ)のメッセージを分離する
        if require(category_id, "category_id", "カテゴリを選択してください", errors):
            if self._category_repository.get_by_id(category_id) is None:
                errors.append(FieldError("category_id", "指定されたカテゴリが見つかりません"))
        # 必須チェック(未入力)と形式チェック(0以下)のメッセージを分離する(T046)
        if require(price, "price", "金額を入力してください", errors):
            check_positive_number(price, "price", "金額は0より大きい数値を入力してください", errors)
        # 必須チェック(未入力)と形式チェック(日付形式不正)のメッセージを分離する(T046)
        if require(purchase_date, "purchase_date", "購入日を入力してください", errors):
            parse_date(
                purchase_date,
                "purchase_date",
                "購入日は正しい日付形式(YYYY-MM-DD)で入力してください",
                errors,
            )

        if errors:
            raise ValidationException(errors)

        # 上記チェックを全て通過した時点で必須項目はNoneではないことが保証される
        assert management_number is not None
        assert name is not None
        assert purchase_date is not None
        assert price is not None
        assert category_id is not None

        with _LOCK:
            if self._repository.find_by_management_number(management_number) is not None:
                raise ValidationException(
                    [FieldError("management_number", "この管理番号は既に使用されています")]
                )

            now = Equipment.now()
            equipment = Equipment(
                id=Equipment.new_id(),
                management_number=management_number,
                name=name,
                purchase_date=purchase_date,
                price=price,
                category_id=category_id,
                status=EquipmentStatus.AVAILABLE,
                created_at=now,
                updated_at=now,
            )
            return self._repository.create(equipment)

    def list_equipment(self, page: int = 1, page_size: int = 50) -> tuple[list[dict], int]:
        """一覧をページングして返す(FR-003)。カテゴリ名・貸与中の場合は貸与先(社員番号・氏名)を解決する。"""
        all_items = self._repository.list_all()
        total = len(all_items)

        start = (page - 1) * page_size
        end = start + page_size
        page_items = all_items[start:end]

        category_names = {c.id: c.name for c in self._category_repository.list_all()}
        employee_names = {e.employee_number: e.name for e in self._employee_repository.list_all()}

        results: list[dict] = []
        for equipment in page_items:
            lending_info = None
            if equipment.status == EquipmentStatus.LENT:
                record = self._lending_repository.find_unreturned_by_equipment_id(equipment.id)
                if record is not None:
                    lending_info = {
                        "employee_number": record.employee_number,
                        "employee_name": employee_names.get(record.employee_number),
                    }
            results.append(
                {
                    "id": equipment.id,
                    "management_number": equipment.management_number,
                    "name": equipment.name,
                    "status": equipment.status,
                    "category_id": equipment.category_id,
                    "category_name": category_names.get(equipment.category_id),
                    "lending": lending_info,
                }
            )
        return results, total
