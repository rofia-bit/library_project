"""
PATTERN 1 - FACTORY METHOD (creational, class scope) - the catalog.

GoF participants -> classes
  Product          -> LibraryItem            (common interface)
  ConcreteProduct  -> PrintedBook, EBook, AudioBook
  Creator          -> CatalogCreator         (declares the factory method create_item()
                                              and holds business logic add_to_catalog())
  ConcreteCreator  -> PrintedBookCreator, EBookCreator, AudioBookCreator

The Creator's business logic (add_to_catalog) never says `PrintedBook(...)`:
it calls self.create_item() and works with the LibraryItem interface.
"""
from abc import ABC, abstractmethod

from ..models import Book
from .errors import LibraryError


def _as_int(value, default=0):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


# ---------------------------------------------------------------- Product
class LibraryItem(ABC):
    format_code = ""   # matches Book.FORMATS

    def __init__(self, title, author):
        self.title = title
        self.author = author

    @abstractmethod
    def loan_period_days(self) -> int: ...

    @abstractmethod
    def describe(self) -> str: ...


# --------------------------------------------------------- ConcreteProducts
class PrintedBook(LibraryItem):
    format_code = "printed"

    def __init__(self, title, author, pages=0):
        super().__init__(title, author)
        self.pages = pages

    def loan_period_days(self):
        return 21

    def describe(self):
        return f"Printed, {self.pages} pages" if self.pages else "Printed"


class EBook(LibraryItem):
    format_code = "ebook"

    def __init__(self, title, author, file_size_mb=0):
        super().__init__(title, author)
        self.file_size_mb = file_size_mb

    def loan_period_days(self):
        return 14

    def describe(self):
        return f"E-book, {self.file_size_mb} MB" if self.file_size_mb else "E-book"


class AudioBook(LibraryItem):
    format_code = "audio"

    def __init__(self, title, author, duration_minutes=0):
        super().__init__(title, author)
        self.duration_minutes = duration_minutes

    def loan_period_days(self):
        return 10

    def describe(self):
        h, m = divmod(self.duration_minutes, 60)
        return f"Audiobook, {h}h{m:02d}" if self.duration_minutes else "Audiobook"


# ---------------------------------------------------------------- Creator
class CatalogCreator(ABC):
    @abstractmethod
    def create_item(self, title, author, **details) -> LibraryItem:
        """THE FACTORY METHOD: subclasses decide which product to instantiate."""

    def add_to_catalog(self, title, author, **details) -> Book:
        """Business logic that uses the product without knowing its concrete class."""
        title, author = (title or "").strip(), (author or "").strip()
        if not title or not author:
            raise LibraryError("Title and author are required.")
        item = self.create_item(title, author, **details)      # <- factory method call
        return Book.objects.create(
            title=item.title,
            author=item.author,
            format=item.format_code,
            loan_days=item.loan_period_days(),
            details=item.describe(),
        )


# -------------------------------------------------------- ConcreteCreators
class PrintedBookCreator(CatalogCreator):
    def create_item(self, title, author, **details):
        return PrintedBook(title, author, pages=_as_int(details.get("pages")))


class EBookCreator(CatalogCreator):
    def create_item(self, title, author, **details):
        return EBook(title, author, file_size_mb=_as_int(details.get("file_size_mb")))


class AudioBookCreator(CatalogCreator):
    def create_item(self, title, author, **details):
        return AudioBook(title, author, duration_minutes=_as_int(details.get("duration_minutes")))
