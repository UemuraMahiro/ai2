import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ErrorMessageList } from "../src/components/ErrorMessageList";

describe("ErrorMessageList", () => {
  it("エラーが無い場合は何も表示しない", () => {
    const { container } = render(<ErrorMessageList errors={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("単一エラーをalertロールで表示する", () => {
    render(
      <ErrorMessageList
        errors={[{ field: "management_number", message: "管理番号を入力してください" }]}
      />
    );
    expect(screen.getByRole("alert")).toHaveTextContent("管理番号を入力してください");
  });

  it("複数エラーを同時に一覧表示する(FR-018)", () => {
    render(
      <ErrorMessageList
        errors={[
          { field: "management_number", message: "管理番号を入力してください" },
          { field: "name", message: "備品名を入力してください" },
          { field: "price", message: "金額は0より大きい数値を入力してください" },
        ]}
      />
    );
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("管理番号を入力してください");
    expect(alert).toHaveTextContent("備品名を入力してください");
    expect(alert).toHaveTextContent("金額は0より大きい数値を入力してください");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("フィールドがnullの業務/システムエラーも表示する", () => {
    render(<ErrorMessageList errors={[{ field: null, message: "システムエラーが発生しました" }]} />);
    expect(screen.getByRole("alert")).toHaveTextContent("システムエラーが発生しました");
  });
});
