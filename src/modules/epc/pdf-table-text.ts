// Reconstruct explicit column gaps from selectable PDF text. Do not infer
// missing cells, merge wrapped rows, or split multiple tables into records.
export type PdfTextCell = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export function pdfTableText(cells: PdfTextCell[]) {
  if (cells.length > 6000) return "";
  const valid = cells.filter(
    (c) =>
      c.text.trim() &&
      [c.x, c.y, c.width, c.height].every(Number.isFinite) &&
      c.width > 0 &&
      c.height > 0 &&
      !/[\r\n\t]/.test(c.text),
  );
  if (valid.length !== cells.length) return "";
  const lines: PdfTextCell[][] = [];
  for (const cell of valid.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.at(-1);
    const anchor = line?.[0];
    if (
      anchor &&
      Math.abs(anchor.y - cell.y) <= Math.min(anchor.height, cell.height) * 0.25
    )
      line.push(cell);
    else lines.push([cell]);
  }
  return lines
    .map((line) => {
      const ordered = line.sort((a, b) => a.x - b.x);
      let text = "";
      let previous: PdfTextCell | undefined;
      for (const cell of ordered) {
        if (previous) {
          const gap = cell.x - previous.x - previous.width;
          if (gap < -Math.min(cell.height, previous.height) * 0.2)
            return ordered
              .map((c) => c.text.trim().replace(/\s+/g, " "))
              .join(" ");
          // Only well separated cells are marked as columns. A word gap
          // remains a space within the original description.
          text +=
            gap >= Math.max(cell.height, previous.height) * 0.9
              ? "\t"
              : gap >= cell.height * 0.12 ||
                  /\s$/.test(previous.text) ||
                  /^\s/.test(cell.text)
                ? " "
                : "";
        }
        text += cell.text.trim();
        previous = cell;
      }
      return text;
    })
    .join("\n");
}
