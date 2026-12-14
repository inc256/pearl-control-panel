const ANSWER_PLACEHOLDER = "____________________";

export interface TextFieldInsertion {
  content: string;
  selectionStart: number;
  selectionEnd: number;
}

export function insertTextField(
  content: string,
  selectionStart: number,
  selectionEnd: number,
  label: string,
): TextFieldInsertion | null {
  const fieldLabel = label.trim();
  if (!fieldLabel) return null;

  const from = Math.max(0, Math.min(selectionStart, content.length));
  const to = Math.max(from, Math.min(selectionEnd, content.length));
  const prefixSpace = from > 0 && !/\s/.test(content[from - 1]) ? " " : "";
  const suffixSpace = to < content.length && !/\s/.test(content[to]) ? " " : "";
  const field = `${prefixSpace}${fieldLabel}: ${ANSWER_PLACEHOLDER}${suffixSpace}`;
  const answerStart = from + prefixSpace.length + field.indexOf(ANSWER_PLACEHOLDER);

  return {
    content: `${content.slice(0, from)}${field}${content.slice(to)}`,
    selectionStart: answerStart,
    selectionEnd: answerStart + ANSWER_PLACEHOLDER.length,
  };
}
