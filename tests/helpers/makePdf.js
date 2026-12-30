import { deflateSync } from "node:zlib";

function pdfEscape(text) {
  return String(text).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildPdf({ lines, compress }) {
  const content = [
    "BT",
    "/F1 12 Tf",
    "50 740 Td",
    ...lines.flatMap((line, i) => (i === 0 ? [`(${pdfEscape(line)}) Tj`] : ["0 -16 Td", `(${pdfEscape(line)}) Tj`])),
    "ET",
  ].join("\n");

  const streamBytes = compress ? deflateSync(Buffer.from(content, "utf8")) : Buffer.from(content, "utf8");
  const filter = compress ? "/Filter /FlateDecode " : "";

  const objects = [];
  objects.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
  objects.push("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
  objects.push("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n");
  objects.push(`4 0 obj\n<< ${filter}/Length ${streamBytes.length} >>\nstream\n`);

  const encoder = new TextEncoder();
  const chunks = [encoder.encode("%PDF-1.4\n")];
  const offsets = [0];
  let offset = chunks[0].length;

  for (let i = 0; i < 3; i++) {
    offsets.push(offset);
    const buf = encoder.encode(objects[i]);
    chunks.push(buf);
    offset += buf.length;
  }

  offsets.push(offset);
  const streamHeader = encoder.encode(objects[3]);
  chunks.push(streamHeader);
  offset += streamHeader.length;
  chunks.push(streamBytes);
  offset += streamBytes.length;
  const streamFooter = encoder.encode("\nendstream\nendobj\n");
  chunks.push(streamFooter);
  offset += streamFooter.length;

  offsets.push(offset);
  const font = encoder.encode("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
  chunks.push(font);
  offset += font.length;

  const xrefStart = offset;
  let xref = "xref\n0 6\n0000000000 65535 f \n";
  for (let i = 1; i <= 5; i++) {
    xref += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  xref += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  chunks.push(encoder.encode(xref));

  const total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function makeUncompressedPdf(lines) {
  return buildPdf({ lines, compress: false });
}

export function makeCompressedPdf(lines) {
  return buildPdf({ lines, compress: true });
}

export function pdfFile(bytes, name = "proposal.pdf") {
  return new File([bytes], name, { type: "application/pdf" });
}
