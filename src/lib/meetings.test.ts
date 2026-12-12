import { describe, expect, it } from "vitest";
import { selectUpcomingMeetings } from "@/lib/meetings";

const TODAY = "2026-12-12"; // 土曜

type P = {
  id: number;
  status: "IN_PROGRESS" | "FINISHED";
  nextMeetingDate: string | null;
};

const ids = (projects: { id: number }[]) => projects.map((p) => p.id);

describe("selectUpcomingMeetings", () => {
  it.each([
    {
      no: "M1",
      note: "日付なしは出ない",
      projects: [{ id: 1, status: "IN_PROGRESS", nextMeetingDate: null }],
      expected: [],
    },
    {
      no: "M2",
      note: "今日は出る",
      projects: [
        { id: 1, status: "IN_PROGRESS", nextMeetingDate: "2026-12-12" },
      ],
      expected: [1],
    },
    {
      no: "M3",
      note: "7日後は出る",
      projects: [
        { id: 1, status: "IN_PROGRESS", nextMeetingDate: "2026-12-19" },
      ],
      expected: [1],
    },
    {
      no: "M4",
      note: "8日後は出ない",
      projects: [
        { id: 1, status: "IN_PROGRESS", nextMeetingDate: "2026-12-20" },
      ],
      expected: [],
    },
    {
      no: "M5",
      note: "過ぎた日は出ない",
      projects: [
        { id: 1, status: "IN_PROGRESS", nextMeetingDate: "2026-12-11" },
      ],
      expected: [],
    },
    {
      no: "M6",
      note: "終了したプロジェクトは出ない",
      projects: [{ id: 1, status: "FINISHED", nextMeetingDate: "2026-12-13" }],
      expected: [],
    },
    {
      no: "M7",
      note: "日付順、同じ日は id 順",
      projects: [
        { id: 2, status: "IN_PROGRESS", nextMeetingDate: "2026-12-15" },
        { id: 3, status: "IN_PROGRESS", nextMeetingDate: "2026-12-13" },
        { id: 1, status: "IN_PROGRESS", nextMeetingDate: "2026-12-15" },
      ],
      expected: [3, 1, 2],
    },
  ] as { no: string; note: string; projects: P[]; expected: number[] }[])(
    "$no $note",
    ({ projects, expected }) => {
      expect(ids(selectUpcomingMeetings(projects, TODAY, 7))).toEqual(expected);
    },
  );

  it("M8 年をまたぐ", () => {
    const projects: P[] = [
      { id: 1, status: "IN_PROGRESS", nextMeetingDate: "2027-01-04" },
      { id: 2, status: "IN_PROGRESS", nextMeetingDate: "2027-01-05" },
    ];
    // today は "2026-12-28"（月）。7日後は "2027-01-04"
    expect(ids(selectUpcomingMeetings(projects, "2026-12-28", 7))).toEqual([1]);
  });

  it("M9 受け取ったオブジェクトをそのまま返す", () => {
    const project = {
      id: 1,
      status: "IN_PROGRESS" as const,
      nextMeetingDate: "2026-12-12",
      name: "A",
    };
    const result = selectUpcomingMeetings([project], TODAY, 7);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(project);
  });
});
