import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { renderDocumentLines } from "./documentMarkdown";

describe("document Markdown rendering", () => {
  it("renders a pipe-delimited Markdown table as a table", () => {
    const content = `| Travel Information | Details |
|---|---|
| Pilgrimage type | [Hajj / Umrah / Other] |
| Departure destination | [Insert] |
| Departure date and time | [Insert] |
| Return date and time | [Insert] |
| Airline and flight details | [Insert] |
| Arrival destination | [Insert] |
| Group coordinator | [Insert] |
| Emergency contact | [Insert] |`;

    const markup = renderToStaticMarkup(<>{renderDocumentLines(content)}</>);

    expect(markup).toContain("<table");
    expect(markup).toContain("<th");
    expect(markup).toContain("<td");
    expect(markup).toContain("Travel Information");
    expect(markup).toContain("Emergency contact");
    expect(markup).not.toContain("---");
    expect(markup.match(/<tr/g)).toHaveLength(9);
  });

  it("applies adjusted line spacing to headings", () => {
    const markup = renderToStaticMarkup(<>{renderDocumentLines("## Heading", 1.2)}</>);
    const lineHeight = Number(markup.match(/style="line-height:([^"]+)"/)?.[1]);

    expect(lineHeight).toBeCloseTo(1.03125, 5);
  });
});
