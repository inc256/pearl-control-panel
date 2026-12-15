import type { ReactNode } from "react";

const renderInlineMarkdown = (text: string) => {
  const tokens = text.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|`[^`]+`)/g);

  return tokens.map((token, index) => {
    if ((token.startsWith("**") && token.endsWith("**")) || (token.startsWith("__") && token.endsWith("__"))) {
      return <strong key={index}>{token.slice(2, -2)}</strong>;
    }
    if (token.startsWith("`") && token.endsWith("`")) {
      return <code key={index} className="rounded bg-[#f7eef0] px-1 font-mono text-[0.9em]">{token.slice(1, -1)}</code>;
    }
    if ((token.startsWith("*") && token.endsWith("*")) || (token.startsWith("_") && token.endsWith("_"))) {
      return <em key={index}>{token.slice(1, -1)}</em>;
    }
    return <span key={index}>{token}</span>;
  });
};

const parseTableRow = (line: string) => {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return null;
  return trimmed
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
};

const isTableDivider = (line: string) => {
  const cells = parseTableRow(line);
  return cells !== null && cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
};

const isTableRow = (line: string) => parseTableRow(line) !== null;

const renderTable = (rows: string[], key: number): ReactNode => {
  const headerCells = parseTableRow(rows[0]) ?? [];
  const bodyRows = rows.slice(2).map((row) => parseTableRow(row) ?? []);

  return (
    <table key={key} className="my-2 w-full table-fixed border-collapse text-left text-[0.9em] leading-snug">
      <thead>
        <tr>
          {headerCells.map((cell, index) => (
            <th key={index} className="border border-[#b8925a]/60 bg-[#f9f2f4] px-2 py-1.5 font-bold text-[#4e1420]">
              {renderInlineMarkdown(cell)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {bodyRows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {headerCells.map((_, cellIndex) => (
              <td key={cellIndex} className="border border-[#b8925a]/60 px-2 py-1.5 align-top">
                {renderInlineMarkdown(row[cellIndex] ?? "")}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export const renderDocumentLines = (text: string, lineHeight = 1.6, letterSpacingPx = 0) => {
  const lines = text.split("\n");
  const rendered: ReactNode[] = [];

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];

    if (isTableRow(line) && lines[index + 1] && isTableDivider(lines[index + 1])) {
      const tableRows = [line, lines[index + 1]];
      index += 2;
      while (index < lines.length && isTableRow(lines[index])) {
        tableRows.push(lines[index]);
        index++;
      }
      index--;
      rendered.push(renderTable(tableRows, index));
      continue;
    }

    if (!line.trim()) {
      rendered.push(<div key={index} aria-hidden="true">&nbsp;</div>);
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const headingLineHeight = lineHeight * (heading[1].length === 1 ? 1.25 : 1.375) / 1.6;
      const headingClass = heading[1].length === 1
        ? "text-[18px] font-bold uppercase text-[#4e1420]"
        : heading[1].length === 2
          ? "text-[15px] font-bold text-[#6b1d2b]"
          : "text-[14px] font-semibold text-[#6b1d2b]";
      const headingStyle = {
        lineHeight: headingLineHeight,
        ...(heading[1].length === 1 ? { letterSpacing: `${18 * 0.025 + letterSpacingPx}px` } : {}),
      };
      rendered.push(<div key={index} className={headingClass} style={headingStyle}>{renderInlineMarkdown(heading[2])}</div>);
      continue;
    }

    if (/^(?:-{3,}|\*{3,})$/.test(line.trim())) {
      rendered.push(<hr key={index} className="my-1 border-[#d8c8cb]" />);
      continue;
    }

    const bullet = line.match(/^(\s*)[-*+]\s+(.*)$/);
    if (bullet) {
      const indent = Math.min(4, bullet[1].length);
      rendered.push(
        <div key={index} className="flex items-start gap-2" style={{ paddingLeft: indent * 12 }}>
          <span aria-hidden="true" className="shrink-0 text-[#6b1d2b]">•</span>
          <span>{renderInlineMarkdown(bullet[2])}</span>
        </div>,
      );
      continue;
    }

    const numbered = line.match(/^(\s*)(\d+(?:\.\d+)*[.)]?)\s+(.+)$/);
    if (numbered) {
      const indent = Math.min(4, numbered[1].length);
      rendered.push(
        <div key={index} className="flex items-start gap-2" style={{ paddingLeft: indent * 12 }}>
          <span className="min-w-7 shrink-0 font-semibold text-[#6b1d2b]">{numbered[2]}</span>
          <span>{renderInlineMarkdown(numbered[3])}</span>
        </div>,
      );
      continue;
    }

    rendered.push(<div key={index}>{renderInlineMarkdown(line)}</div>);
  }

  return rendered;
};
