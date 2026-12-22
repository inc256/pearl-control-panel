import { describe, expect, it } from "vitest";
import {
  calculatePageLineCapacity,
  paginateDocumentText,
  resolveDocumentLineHeight,
} from "./documentPagination";

describe("document pagination measurements", () => {
  it("resolves unitless and normal line heights to pixel values", () => {
    expect(resolveDocumentLineHeight("1.6", 15)).toBe(24);
    expect(resolveDocumentLineHeight("normal", 15)).toBe(24);
    expect(resolveDocumentLineHeight("24px", 15)).toBe(24);
  });

  it("calculates a finite page capacity from pixel measurements", () => {
    expect(calculatePageLineCapacity(720, 24)).toBe(28);
    expect(calculatePageLineCapacity(Number.NaN, 24)).toBeNull();
  });

  it("splits long formatted content into multiple pages without dropping text", () => {
    const body = Array.from({ length: 70 }, (_, index) => `${index + 1}. Clause ${index + 1} describes the agreement terms.`).join("\n");
    const content = `# DOCUMENT 3\n## SHAREHOLDER AND DIRECTOR MEMORANDUM\n\n${body}`;
    const pages = paginateDocumentText(
      content,
      { first: 25, middle: 29, last: 22, single: 22 },
      400,
      (text) => text.length * 6,
    );

    expect(pages.length).toBeGreaterThan(1);
    expect(pages.join("\n")).toContain("1. Clause 1");
    expect(pages.join("\n")).toContain("70. Clause 70");
  });

  it("fills each page before moving content to the next page", () => {
    const content = Array.from({ length: 12 }, (_, index) => `Line ${index + 1}`).join("\n");
    const pages = paginateDocumentText(
      content,
      { first: 5, middle: 5, last: 4, single: 4 },
      400,
      (text) => text.length * 6,
    );

    expect(pages.map((page) => page.split("\n").length)).toEqual([5, 5, 2]);
  });

  it("keeps Markdown table rows intact for document rendering", () => {
    const table = "| Travel Information | Details |\n|---|---|\n| Emergency contact | [Insert] |";
    const pages = paginateDocumentText(
      table,
      { first: 25, middle: 29, last: 22, single: 22 },
      400,
      (text) => text.length * 6,
    );

    expect(pages).toEqual([table]);
  });
});
