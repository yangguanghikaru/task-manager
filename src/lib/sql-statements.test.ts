import { describe, expect, it } from "vitest";
import { splitSqlStatements } from "@/lib/sql-statements";

const TWO_STATEMENTS =
  "CREATE TABLE a (x INTEGER);\nCREATE TABLE b (y INTEGER);\n";

describe("splitSqlStatements", () => {
  it("Q1: 2つの文に分け、最後の ; は付けない", () => {
    expect(splitSqlStatements(TWO_STATEMENTS)).toEqual([
      "CREATE TABLE a (x INTEGER)",
      "CREATE TABLE b (y INTEGER)",
    ]);
  });

  it("Q2: コメントの行を捨てる", () => {
    expect(
      splitSqlStatements("-- CreateTable\nCREATE TABLE a (x INTEGER);"),
    ).toEqual(["CREATE TABLE a (x INTEGER)"]);
  });

  it("Q3: 複数行の文は1つの文にし、中の改行は残す", () => {
    expect(
      splitSqlStatements("CREATE TABLE a (\n    x INTEGER,\n    y TEXT\n);"),
    ).toEqual(["CREATE TABLE a (\n    x INTEGER,\n    y TEXT\n)"]);
  });

  it("Q4: CRLF でも、Q1 と同じ", () => {
    expect(splitSqlStatements(TWO_STATEMENTS.replaceAll("\n", "\r\n"))).toEqual(
      ["CREATE TABLE a (x INTEGER)", "CREATE TABLE b (y INTEGER)"],
    );
  });

  it("Q5: 行の途中の ; では区切らない", () => {
    expect(splitSqlStatements("INSERT INTO a VALUES ('x;y');")).toEqual([
      "INSERT INTO a VALUES ('x;y')",
    ]);
  });

  it("Q6: 空・コメントだけなら、空の配列", () => {
    expect(splitSqlStatements("")).toEqual([]);
    expect(splitSqlStatements("-- memo\n")).toEqual([]);
  });
});
