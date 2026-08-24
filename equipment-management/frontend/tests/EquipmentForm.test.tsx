import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EquipmentForm } from "../src/components/EquipmentForm";

describe("EquipmentForm", () => {
  it("APIエラー応答の複数フィールドエラーを初期表示する", () => {
    render(
      <EquipmentForm
        errors={[
          { field: "management_number", message: "管理番号を入力してください" },
          { field: "name", message: "備品名を入力してください" },
        ]}
        onSubmit={vi.fn()}
      />
    );

    // エラー一覧(ErrorMessageList)とフィールド直下のspanの両方に表示されるため件数で確認する
    expect(screen.getAllByText("管理番号を入力してください")).toHaveLength(2);
    expect(screen.getAllByText("備品名を入力してください")).toHaveLength(2);
  });

  it("修正したフィールドのエラー表示のみが解除される(spec.md エッジケース#8)", async () => {
    render(
      <EquipmentForm
        errors={[
          { field: "management_number", message: "管理番号を入力してください" },
          { field: "name", message: "備品名を入力してください" },
        ]}
        onSubmit={vi.fn()}
      />
    );

    await userEvent.type(screen.getByLabelText("管理番号"), "PC-0001");

    expect(screen.queryAllByText("管理番号を入力してください")).toHaveLength(0);
    expect(screen.getAllByText("備品名を入力してください")).toHaveLength(2);
  });

  it("新しいerrorsが渡されるとeditedFieldsがリセットされ新エラーが表示される", async () => {
    const { rerender } = render(
      <EquipmentForm
        errors={[{ field: "management_number", message: "管理番号を入力してください" }]}
        onSubmit={vi.fn()}
      />
    );

    // 一度編集してエラー表示を解除しておく(この状態のままだとeditedFieldsに残り続けるはず)
    await userEvent.type(screen.getByLabelText("管理番号"), "PC-0001");
    expect(screen.queryAllByText("管理番号を入力してください")).toHaveLength(0);

    // 再検証結果として同じフィールドに別内容のエラーが返ってきたケース
    rerender(
      <EquipmentForm
        errors={[{ field: "management_number", message: "管理番号は既に使用されています" }]}
        onSubmit={vi.fn()}
      />
    );

    expect(screen.getAllByText("管理番号は既に使用されています")).toHaveLength(2);
  });
});
