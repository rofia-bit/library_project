"""
PATTERN 3 - ADAPTER (structural, object adapter) - reports.

GoF participants -> classes
  Client           -> services.export_history_report()  (only knows ReportExporter)
  Target           -> ReportExporter                    (interface our app expects)
  Adaptee          -> thirdparty.LegacyPdfLib           (useful, but incompatible, unmodifiable)
  Adapter          -> PdfReportAdapter                  (implements Target, wraps the Adaptee)

One call export(title, rows) becomes several calls on the library, after converting our
data (list of dicts) into the lines the library expects.
"""
from abc import ABC, abstractmethod

from ..thirdparty.legacy_pdf_lib import LegacyPdfLib


# ------------------------------------------------------------------ Target
class ReportExporter(ABC):
    @abstractmethod
    def export(self, title: str, rows: list) -> bytes:
        """rows: dicts with title, author, borrowed, returned, rating (all strings)."""


# ----------------------------------------------------------------- Adapter
class PdfReportAdapter(ReportExporter):
    def __init__(self, pdf_lib: LegacyPdfLib):
        self._lib = pdf_lib                                   # the adaptee (composition)

    def export(self, title, rows):
        lib = self._lib
        lib.pdf_new_document(title)                           # 1. translate the call...
        if not rows:
            lib.pdf_write_line("No reading history yet.")
        for row in rows:                                      # 2. ...and the data format
            lib.pdf_write_line(f"{row['title']} - {row['author']}")
            lib.pdf_write_line(
                f"    borrowed {row['borrowed']} | returned {row['returned']} | rating {row['rating']}"
            )
            lib.pdf_write_blank()
        return lib.pdf_build()                                # 3. delegate to the adaptee
