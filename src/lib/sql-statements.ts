// Prisma が作った migration.sql を、文ごとに分ける（ADR-029）。
// SQL を読み解くのではなく、「コメントは1行ずつ、文は行の終わりの ; で終わる」という Prisma の出力の形に頼っている
export function splitSqlStatements(sql: string): string[] {
  return sql
    .replaceAll("\r\n", "\n")
    .split("\n")
    .filter((line) => !/^\s*--/.test(line))
    .join("\n")
    .split(/;[ \t]*(?:\n|$)/)
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");
}
