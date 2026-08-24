"""貸与記録サービス(貸出・返却の業務ロジック+入力チェック、FR-005〜010,014,021)。

二重貸出・二重返却防止は、EqStore(equipment.json)の状態確認のみに頼らず、
LendStore(lending_records.json)側の「対象備品IDに対する未返却(返却日未設定)の
貸与記録の有無」を追加ガードとして併用する(plan.md 制約、decision-log.md 2026-08-20参照)。
"""
from __future__ import annotations

import threading
from datetime import date

from src.api.error_handlers import ConflictError, NotFoundError
from src.models.equipment import EquipmentStatus
from src.models.lending_record import LendingRecord
from src.services.validation import (
    FieldError,
    ValidationException,
    check_date_order,
    parse_date,
    require,
)
from src.storage.equipment_repository import EquipmentRepository
from src.storage.lending_repository import LendingRepository

ALREADY_LENT_MESSAGE = "この備品は既に貸与中です"
NOT_LENT_MESSAGE = "この備品は貸与中ではありません"

# 「備品取得→二重ガード確認→書き込み」区間を保護し、同時リクエスト間のTOCTOUレースを防ぐ(decision-log.md参照)
_LOCK = threading.Lock()



class LendingService:
    def __init__(
        self,
        lending_repository: LendingRepository | None = None,
        equipment_repository: EquipmentRepository | None = None,
    ) -> None:
        self._lending_repository = lending_repository or LendingRepository()
        self._equipment_repository = equipment_repository or EquipmentRepository()

    def lend(
        self,
        equipment_id: str,
        employee_number: str | None,
        lending_date: str | None,
        return_due_date: str | None,
    ) -> LendingRecord:
        errors: list[FieldError] = []

        require(employee_number, "employee_number", "貸与先(社員番号)を入力してください", errors)
        lending_d = parse_date(
            lending_date, "lending_date", "貸与日は正しい日付形式(YYYY-MM-DD)で入力してください", errors
        )
        due_d = parse_date(
            return_due_date,
            "return_due_date",
            "返却予定日は正しい日付形式(YYYY-MM-DD)で入力してください",
            errors,
        )
        check_date_order(
            lending_d, due_d, "return_due_date", "返却予定日は貸与日以降の日付を入力してください", errors
        )

        if errors:
            raise ValidationException(errors)

        assert employee_number is not None
        assert lending_date is not None
        assert return_due_date is not None

        with _LOCK:
            equipment = self._equipment_repository.get_by_id(equipment_id)
            if equipment is None:
                raise NotFoundError("指定された備品が見つかりません")

            if equipment.status == EquipmentStatus.LENT:
                raise ConflictError(ALREADY_LENT_MESSAGE)

            # 二重ガード: EqStore状態確認に加え、LendStore側の未返却記録有無も確認する
            if self._lending_repository.find_unreturned_by_equipment_id(equipment_id) is not None:
                raise ConflictError(ALREADY_LENT_MESSAGE)

            now = LendingRecord.now()
            equipment.status = EquipmentStatus.LENT
            equipment.updated_at = now
            self._equipment_repository.update(equipment)

            record = LendingRecord(
                id=LendingRecord.new_id(),
                equipment_id=equipment_id,
                employee_number=employee_number,
                lending_date=lending_date,
                return_due_date=return_due_date,
                return_date=None,
                created_at=now,
                updated_at=now,
            )
            return self._lending_repository.create(record)

    def return_equipment(self, equipment_id: str, return_date: str | None) -> LendingRecord:
        errors: list[FieldError] = []
        return_d = parse_date(
            return_date, "return_date", "返却日は正しい日付形式(YYYY-MM-DD)で入力してください", errors
        )
        if errors:
            raise ValidationException(errors)

        assert return_date is not None

        with _LOCK:
            equipment = self._equipment_repository.get_by_id(equipment_id)
            if equipment is None:
                raise NotFoundError("指定された備品が見つかりません")

            if equipment.status != EquipmentStatus.LENT:
                raise ConflictError(NOT_LENT_MESSAGE)

            # 返却側の整合性確認(貸出側の二重ガードと対称): EqStoreがlentでも
            # LendStore側に対応する未返却記録が見つからない場合は不整合として409にする
            record = self._lending_repository.find_unreturned_by_equipment_id(equipment_id)
            if record is None:
                raise ConflictError(NOT_LENT_MESSAGE)

            lending_d = date.fromisoformat(record.lending_date)
            date_errors: list[FieldError] = []
            check_date_order(
                lending_d, return_d, "return_date", "返却日は貸与日以降の日付を入力してください", date_errors
            )
            if date_errors:
                raise ValidationException(date_errors)

            now = LendingRecord.now()
            equipment.status = EquipmentStatus.AVAILABLE
            equipment.updated_at = now
            self._equipment_repository.update(equipment)

            record.return_date = return_date
            record.updated_at = now
            return self._lending_repository.update(record)
