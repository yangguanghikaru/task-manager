import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaBetterSqlite3({
  url: process.env.DATABASE_URL ?? "file:./dev.db",
});
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.person.upsert({
    where: { name: "陽光" },
    update: { isMe: true },
    create: { name: "陽光", isMe: true },
  });

  await prisma.person.upsert({
    where: { name: "サンプル1" },
    update: {},
    create: { name: "サンプル1" },
  });

  await prisma.person.upsert({
    where: { name: "サンプル2" },
    update: {},
    create: { name: "サンプル2" },
  });

  await prisma.person.upsert({
    where: { name: "サンプル3" },
    update: {},
    create: { name: "サンプル3" },
  });

  await prisma.project.upsert({
    where: { name: "プロジェクト1" },
    update: { plName: "サンプル1" },
    create: { name: "プロジェクト1", plName: "サンプル1" },
  });

  await prisma.project.upsert({
    where: { name: "プロジェクト2" },
    update: { phase: "ENHANCEMENT", plName: "サンプル2" },
    create: {
      name: "プロジェクト2",
      phase: "ENHANCEMENT",
      plName: "サンプル2",
    },
  });

  await prisma.project.upsert({
    where: { name: "プロジェクト3" },
    update: { phase: "MAINTENANCE", status: "FINISHED" },
    create: { name: "プロジェクト3", phase: "MAINTENANCE", status: "FINISHED" },
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
