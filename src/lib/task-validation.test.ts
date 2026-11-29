import { describe, expect, it } from "vitest";
import { isValidDelegatedTaskDates } from "@/lib/task-validation";

const ME = 1;
const OTHER = 2;

describe("isValidDelegatedTaskDates", () => {
  it.each([
    {
      note: "担当者が自分で、両方空",
      assigneeId: ME,
      dueDate: null,
      followUpDate: null,
      expected: true,
    },
    {
      note: "担当者が他人で、両方空",
      assigneeId: OTHER,
      dueDate: null,
      followUpDate: null,
      expected: false,
    },
    {
      note: "担当者が他人で、期日だけある",
      assigneeId: OTHER,
      dueDate: "2026-12-01",
      followUpDate: null,
      expected: true,
    },
    {
      note: "担当者が他人で、確認日だけある",
      assigneeId: OTHER,
      dueDate: null,
      followUpDate: "2026-12-01",
      expected: true,
    },
  ])("$note → $expected", ({ assigneeId, dueDate, followUpDate, expected }) => {
    expect(
      isValidDelegatedTaskDates({
        assigneeId,
        meId: ME,
        dueDate,
        followUpDate,
      }),
    ).toBe(expected);
  });
});
