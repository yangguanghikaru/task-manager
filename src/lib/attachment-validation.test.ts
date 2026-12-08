import { describe, expect, it } from "vitest";
import {
  detectAttachmentType,
  MAX_ATTACHMENT_SIZE,
  validateAttachments,
} from "@/lib/attachment-validation";

// テスト用のバイト列を作る
const bytes = (...values: number[]) => new Uint8Array(values);
const ascii = (text: string) => new TextEncoder().encode(text);
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
};

const PNG_SIGNATURE = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const PNG = concat(PNG_SIGNATURE, bytes(0x00, 0x00, 0x00, 0x0d));
const SVG = ascii('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

const PDF_TYPE = { mimeType: "application/pdf", extension: "pdf" };
const PNG_TYPE = { mimeType: "image/png", extension: "png" };

// 先頭が "%PDF-" で、全体が size バイトのファイル
function pdfOfSize(size: number): Uint8Array {
  const out = new Uint8Array(size);
  out.set(ascii("%PDF-1.7"));
  return out;
}

describe("detectAttachmentType", () => {
  it.each([
    { no: "T1", note: "PDF", input: ascii("%PDF-1.7"), expected: PDF_TYPE },
    { no: "T2", note: "PNG", input: PNG, expected: PNG_TYPE },
    {
      no: "T3",
      note: "JPEG",
      input: bytes(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10),
      expected: { mimeType: "image/jpeg", extension: "jpg" },
    },
    {
      no: "T4",
      note: "GIF",
      input: ascii("GIF89a"),
      expected: { mimeType: "image/gif", extension: "gif" },
    },
    {
      no: "T5",
      note: "WebP",
      input: concat(
        ascii("RIFF"),
        bytes(0x24, 0x00, 0x00, 0x00),
        ascii("WEBP"),
      ),
      expected: { mimeType: "image/webp", extension: "webp" },
    },
    {
      no: "T6",
      note: "RIFF でも WEBP でない（WAVE）",
      input: concat(
        ascii("RIFF"),
        bytes(0x24, 0x00, 0x00, 0x00),
        ascii("WAVE"),
      ),
      expected: null,
    },
    { no: "T7", note: "SVG", input: SVG, expected: null },
    {
      no: "T8",
      note: "HTML",
      input: ascii("<!DOCTYPE html><html></html>"),
      expected: null,
    },
    { no: "T9", note: "空", input: new Uint8Array(0), expected: null },
    {
      no: "T10",
      note: "PNG の途中まで",
      input: bytes(0x89, 0x50, 0x4e, 0x47),
      expected: null,
    },
  ])("$no $note", ({ input, expected }) => {
    expect(detectAttachmentType(input)).toEqual(expected);
  });
});

describe("validateAttachments", () => {
  it.each([
    {
      no: "V1",
      note: "1件の成功",
      files: [{ name: "a.png", bytes: PNG }],
      expected: {
        ok: true,
        files: [{ name: "a.png", size: PNG.length, ...PNG_TYPE }],
      },
    },
    {
      no: "V2",
      note: "0件",
      files: [],
      expected: { ok: false, errors: ["ファイルを選んでください"] },
    },
    {
      no: "V3",
      note: "11件",
      files: Array.from({ length: 11 }, (_, i) => ({
        name: `p${i}.png`,
        bytes: PNG,
      })),
      expected: {
        ok: false,
        errors: ["一度に添付できるのは10ファイルまでです"],
      },
    },
    {
      no: "V4",
      note: "10件はよい",
      files: Array.from({ length: 10 }, (_, i) => ({
        name: `p${i}.png`,
        bytes: PNG,
      })),
      expected: {
        ok: true,
        files: Array.from({ length: 10 }, (_, i) => ({
          name: `p${i}.png`,
          size: PNG.length,
          ...PNG_TYPE,
        })),
      },
    },
    {
      no: "V5",
      note: "ちょうど10MB はよい",
      files: [{ name: "max.pdf", bytes: pdfOfSize(MAX_ATTACHMENT_SIZE) }],
      expected: {
        ok: true,
        files: [{ name: "max.pdf", size: 10 * 1024 * 1024, ...PDF_TYPE }],
      },
    },
    {
      no: "V6",
      note: "10MB を1バイト超える",
      files: [{ name: "big.pdf", bytes: pdfOfSize(MAX_ATTACHMENT_SIZE + 1) }],
      expected: { ok: false, errors: ["big.pdf：1ファイル10MBまでです"] },
    },
    {
      no: "V7",
      note: "空のファイル",
      files: [{ name: "empty.png", bytes: new Uint8Array(0) }],
      expected: {
        ok: false,
        errors: ["empty.png：空のファイルは添付できません"],
      },
    },
    {
      no: "V8",
      note: "名前は見ない（photo.pdf の中身が PNG）",
      files: [{ name: "photo.pdf", bytes: PNG }],
      expected: {
        ok: true,
        files: [{ name: "photo.pdf", size: PNG.length, ...PNG_TYPE }],
      },
    },
    {
      no: "V9",
      note: "だめなものを全部返す（選んだ順）",
      files: [
        { name: "ok.png", bytes: PNG },
        { name: "x.svg", bytes: SVG },
        { name: "empty.gif", bytes: new Uint8Array(0) },
      ],
      expected: {
        ok: false,
        errors: [
          "x.svg：PDF・PNG・JPEG・GIF・WebP だけ添付できます",
          "empty.gif：空のファイルは添付できません",
        ],
      },
    },
  ])("$no $note", ({ files, expected }) => {
    expect(validateAttachments(files)).toEqual(expected);
  });
});
