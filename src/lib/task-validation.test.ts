import { describe, expect, it } from "vitest";
import {
  isFollowUpDateAllowed,
  isValidDelegatedTaskDates,
  parseIncludeFinished,
} from "@/lib/task-validation";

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

describe("isFollowUpDateAllowed", () => {
  it.each([
    {
      no: 1,
      note: "自分のタスク、確認日なし",
      assigneeId: ME,
      followUpDate: null,
      expected: true,
    },
    {
      no: 2,
      note: "自分のタスク、確認日あり",
      assigneeId: ME,
      followUpDate: "2026-12-10",
      expected: false,
    },
    {
      no: 3,
      note: "他人のタスク、確認日あり",
      assigneeId: OTHER,
      followUpDate: "2026-12-10",
      expected: true,
    },
    {
      no: 4,
      note: "他人のタスク、確認日なし",
      assigneeId: OTHER,
      followUpDate: null,
      expected: true,
    },
  ])("#$no $note → $expected", ({ assigneeId, followUpDate, expected }) => {
    expect(isFollowUpDateAllowed({ assigneeId, meId: ME, followUpDate })).toBe(
      expected,
    );
  });
});

describe("parseIncludeFinished", () => {
  it.each([
    { no: 1, note: "パラメーターなし", param: null, expected: false },
    { no: 2, note: "含める", param: "true", expected: true },
    { no: 3, note: "明示して含めない", param: "false", expected: false },
    { no: 4, note: "正しくない値", param: "yes", expected: null },
  ])("#$no $note（$param）→ $expected", ({ param, expected }) => {
    expect(parseIncludeFinished(param)).toBe(expected);
  });
});
