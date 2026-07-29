import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ProgressDisplay from "../src/components/ProgressDisplay";

describe("ProgressDisplay", () => {
  it("遅れの場合は赤色で表示する", () => {
    render(<ProgressDisplay progress={{ label: "3日遅れ", color: "red" }} />);
    const el = screen.getByTestId("progress-display");
    expect(el).toHaveTextContent("3日遅れ");
    expect(el).toHaveStyle({ color: "rgb(255, 0, 0)" });
  });

  it("計画通りの場合は通常色で表示する", () => {
    render(<ProgressDisplay progress={{ label: "計画通り", color: "normal" }} />);
    const el = screen.getByTestId("progress-display");
    expect(el).toHaveTextContent("計画通り");
  });

  it("巻きの場合は緑色で表示する", () => {
    render(<ProgressDisplay progress={{ label: "2日巻き", color: "green" }} />);
    const el = screen.getByTestId("progress-display");
    expect(el).toHaveTextContent("2日巻き");
    expect(el).toHaveStyle({ color: "rgb(0, 128, 0)" });
  });

  it("progress が null の場合は何も表示しない", () => {
    render(<ProgressDisplay progress={null} />);
    expect(screen.queryByTestId("progress-display")).not.toBeInTheDocument();
  });
});
