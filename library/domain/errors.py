class LibraryError(Exception):
    """A business rule was violated (the controller turns it into an HTTP 400)."""
