import { describe, expect, it } from "vitest";
import { insertTextField } from "./documentFields";

describe("insertTextField", () => {
  it("inserts a labeled answer field at the caret and selects its blank", () => {
    const result = insertTextField("Signed by: today", 11, 11, "Date");

    expect(result).toEqual({
      content: "Signed by: Date: ____________________ today",
      selectionStart: 17,
      selectionEnd: 37,
    });
  });

  it("replaces selected text with the answer field", () => {
    const result = insertTextField("Party name", 0, 10, "Second party");

    expect(result?.content).toBe("Second party: ____________________");
  });

  it("rejects an empty field label", () => {
    expect(insertTextField("Body", 2, 2, "  ")).toBeNull();
  });
});
