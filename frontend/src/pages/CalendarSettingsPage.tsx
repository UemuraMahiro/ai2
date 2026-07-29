import { useEffect, useState } from "react";
import { apiClient } from "../services/apiClient";
import type { CalendarSetting } from "../services/types";

const DEFAULT_SETTING: CalendarSetting = {
  weekends_enabled: false,
  national_holidays_enabled: false,
  paid_leave_dates: [],
};

export default function CalendarSettingsPage() {
  const [setting, setSetting] = useState<CalendarSetting>(DEFAULT_SETTING);
  const [newLeaveDate, setNewLeaveDate] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiClient.get<CalendarSetting>("/api/users/me/calendar-settings").then(setSetting);
  }, []);

  async function handleSave() {
    const updated = await apiClient.put<CalendarSetting>(
      "/api/users/me/calendar-settings",
      setting
    );
    setSetting(updated);
    setSaved(true);
  }

  function addLeaveDate() {
    if (!newLeaveDate) return;
    setSetting({
      ...setting,
      paid_leave_dates: [...setting.paid_leave_dates, newLeaveDate],
    });
    setNewLeaveDate("");
  }

  function removeLeaveDate(date: string) {
    setSetting({
      ...setting,
      paid_leave_dates: setting.paid_leave_dates.filter((d) => d !== date),
    });
  }

  return (
    <div className="page">
      <h1>稼働日設定</h1>
      <label>
        <input
          type="checkbox"
          checked={setting.weekends_enabled}
          onChange={(e) => setSetting({ ...setting, weekends_enabled: e.target.checked })}
        />
        土日を稼働日にする
      </label>
      <label>
        <input
          type="checkbox"
          checked={setting.national_holidays_enabled}
          onChange={(e) =>
            setSetting({ ...setting, national_holidays_enabled: e.target.checked })
          }
        />
        国民の祝日を稼働日にする
      </label>

      <div>
        <label htmlFor="leave-date">有給日を追加</label>
        <input
          id="leave-date"
          type="date"
          value={newLeaveDate}
          onChange={(e) => setNewLeaveDate(e.target.value)}
        />
        <button type="button" onClick={addLeaveDate}>
          追加
        </button>
        <ul className="leave-date-list">
          {setting.paid_leave_dates.map((d) => (
            <li key={d}>
              <span>{d}</span>
              <button type="button" className="btn-danger" onClick={() => removeLeaveDate(d)}>
                削除
              </button>
            </li>
          ))}
        </ul>
      </div>

      <button className="btn-primary" onClick={handleSave}>
        保存
      </button>
      {saved && <p role="status">保存しました</p>}
    </div>
  );
}
