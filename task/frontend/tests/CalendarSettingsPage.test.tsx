import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CalendarSettingsPage from "../src/pages/CalendarSettingsPage";

describe("CalendarSettingsPage", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("設定を読み込みトグル操作・保存ができる", async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        json: async () => ({
          weekends_enabled: false,
          national_holidays_enabled: false,
          paid_leave_dates: [],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        headers: { get: () => "application/json" },
        json: async () => ({
          weekends_enabled: true,
          national_holidays_enabled: false,
          paid_leave_dates: [],
        }),
      });

    render(<CalendarSettingsPage />);

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

    await userEvent.click(screen.getByLabelText("土日を稼働日にする"));
    await userEvent.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent("保存しました");
  });
});
