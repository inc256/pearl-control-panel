export interface PageCapacities {
  first: number;
  middle: number;
  last: number;
  single: number;
}

export function resolveDocumentLineHeight(lineHeight: string, fontSize: number): number {
  const parsedLineHeight = Number.parseFloat(lineHeight);
  if (!Number.isFinite(parsedLineHeight) || parsedLineHeight <= 0) {
    return fontSize * 1.6;
  }

  return parsedLineHeight <= 3 ? parsedLineHeight * fontSize : parsedLineHeight;
}

export function calculatePageLineCapacity(availableHeight: number, lineHeight: number): number | null {
  if (!Number.isFinite(availableHeight) || !Number.isFinite(lineHeight) || availableHeight <= 0 || lineHeight <= 0) {
    return null;
  }

  return Math.max(1, Math.floor((availableHeight - lineHeight) / lineHeight));
}

export function paginateDocumentText(
  text: string,
  capacities: PageCapacities,
  availableWidth: number,
  measureText: (text: string) => number,
): string[] {
  const lines = text.split("\n").flatMap((paragraph) => {
    if (!paragraph) return [""];
    if (/^\s*\|.*\|\s*$/.test(paragraph)) return [paragraph];

    const heading = paragraph.match(/^(#{1,3})\s+/);
    const listIndent = paragraph.match(/^\s*/)?.[0].length ?? 0;
    const isListItem = /^\s*(?:[-*+]|\d+(?:\.\d+)*[.)]?)\s+/.test(paragraph);
    const paragraphWidth = Math.max(
      1,
      availableWidth - (isListItem ? 36 + Math.min(listIndent, 4) * 12 : 0),
    );
    const widthScale = heading
      ? heading[1].length === 1 ? 1.3 : heading[1].length === 2 ? 1.15 : 1.05
      : 1;
    const textWidth = (value: string) => measureText(value) * widthScale;
    const wrapped: string[] = [];
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      let remainingWord = word;
      while (remainingWord && textWidth(remainingWord) > paragraphWidth) {
        let splitAt = 1;
        while (splitAt < remainingWord.length && textWidth(remainingWord.slice(0, splitAt + 1)) <= paragraphWidth) {
          splitAt++;
        }
        if (line) {
          wrapped.push(line);
          line = "";
        }
        wrapped.push(remainingWord.slice(0, splitAt));
        remainingWord = remainingWord.slice(splitAt);
      }

      const nextLine = line ? `${line} ${remainingWord}` : remainingWord;
      if (line && textWidth(nextLine) > paragraphWidth) {
        wrapped.push(line);
        line = remainingWord;
      } else if (remainingWord) {
        line = nextLine;
      }
    }
    wrapped.push(line);
    return heading ? ["", ...wrapped, ""] : wrapped;
  });

  if (!text) return [""];
  if (lines.length <= capacities.single) return [lines.join("\n")];

  let pageCount = 2;
  while (
    capacities.first + capacities.last + (pageCount - 2) * capacities.middle < lines.length
  ) {
    pageCount++;
  }

  const pages: string[] = [];
  let lineOffset = 0;
  for (let pageIndex = 0; pageIndex < pageCount; pageIndex++) {
    const remaining = lines.length - lineOffset;
    const remainingPages = pageCount - pageIndex - 1;
    const pageCapacity = pageIndex === 0
      ? capacities.first
      : remainingPages === 0
        ? capacities.last
        : capacities.middle;
    const capacityAfterPage = remainingPages === 0
      ? 0
      : capacities.last + (remainingPages - 1) * capacities.middle;
    const minimumLines = Math.max(1, remaining - capacityAfterPage);
    const maximumLines = Math.min(pageCapacity, remaining - remainingPages);
    const balancedLines = Math.ceil(remaining / (remainingPages + 1));
    const pageLineCount = Math.min(maximumLines, Math.max(minimumLines, balancedLines));
    pages.push(lines.slice(lineOffset, lineOffset + pageLineCount).join("\n"));
    lineOffset += pageLineCount;
  }
  return pages;
}
