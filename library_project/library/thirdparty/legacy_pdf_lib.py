"""
Simulates an EXTERNAL PDF library we are not allowed to modify (like PdfTool in the course).
Its interface (pdf_new_document / pdf_write_line / ...) does NOT match our ReportExporter,
which is exactly the situation the Adapter pattern solves. Do not edit it "to fit".
"""


def _esc(text: str) -> bytes:
    raw = text.encode("cp1252", "replace")
    return raw.replace(b"\\", b"\\\\").replace(b"(", b"\\(").replace(b")", b"\\)")


class LegacyPdfLib:
    LINES_PER_PAGE = 48

    def __init__(self):
        self._title = "Untitled"
        self._lines = []

    def pdf_new_document(self, title):
        self._title = title
        self._lines = []

    def pdf_write_line(self, text):
        self._lines.append(text)

    def pdf_write_blank(self):
        self._lines.append("")

    def pdf_build(self) -> bytes:
        n = self.LINES_PER_PAGE
        pages = [self._lines[i:i + n] for i in range(0, len(self._lines), n)] or [[]]
        page_ids = [4 + 2 * i for i in range(len(pages))]
        objs = {
            1: b"<< /Type /Catalog /Pages 2 0 R >>",
            2: ("<< /Type /Pages /Kids [%s] /Count %d >>"
                % (" ".join(f"{p} 0 R" for p in page_ids), len(pages))).encode(),
            3: b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        }
        for i, page_lines in enumerate(pages):
            parts = [b"BT", b"50 800 Td"]
            if i == 0:
                parts += [b"/F1 16 Tf", b"(" + _esc(self._title) + b") Tj"]
            parts += [b"/F1 10 Tf", b"14 TL"]
            if i == 0:
                parts += [b"T*"]
            for line in page_lines:
                parts += [b"T*", b"(" + _esc(line) + b") Tj"]
            parts.append(b"ET")
            stream = b" ".join(parts)
            objs[page_ids[i]] = (
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents %d 0 R "
                "/Resources << /Font << /F1 3 0 R >> >> >>" % (page_ids[i] + 1)
            ).encode()
            objs[page_ids[i] + 1] = (
                b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream"
            )

        out = bytearray(b"%PDF-1.4\n")
        offsets = {}
        for num in sorted(objs):
            offsets[num] = len(out)
            out += b"%d 0 obj\n" % num + objs[num] + b"\nendobj\n"
        xref = len(out)
        size = max(objs) + 1
        out += b"xref\n0 %d\n0000000000 65535 f \n" % size
        for num in range(1, size):
            out += b"%010d 00000 n \n" % offsets[num]
        out += b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (size, xref)
        return bytes(out)
