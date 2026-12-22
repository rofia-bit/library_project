# Library Management and Reading Tracker

A web-based library management application developed for the MCLDP lab using Python, Django, SQLite, HTML, CSS and JavaScript.

The application allows users to browse books, borrow and return them, rate books, join waiting lists, track reading history and receive notifications. Librarians can manage the book catalog.

## Design Patterns

The project implements three GoF design patterns:

- **Factory Method:** Creates different library item types (PrintedBook, EBook and AudioBook).
- **Observer:** Handles book-related events, waiting-list notifications and activity tracking.
- **Adapter:** Integrates a legacy PDF library to generate reading history reports.

## Project Structure

<<<<<<< HEAD
```text
library_project/
├── config/             # Django configuration
├── library/
│   ├── domain/         # Design pattern implementations
│   ├── templates/      # HTML frontend
│   ├── static/         # CSS, JavaScript and fonts
│   ├── thirdparty/     # Legacy PDF library
│   ├── models.py
│   ├── views.py
│   ├── services.py
│   └── tests.py
├── manage.py
├── requirements.txt
└── README.md
=======
| MVC | Where |
|---|---|
| Model | `library/models.py`, `library/services.py`, `library/domain/` (the 3 patterns). Imports nothing from views/serializers/HTTP. |
| Controller | `library/views.py` + `serializers.py` + `urls.py` (Django names it "views") |
| View | React frontend (later) |

## The three patterns

### 1. Factory Method: `domain/catalog.py`
| GoF | Class |
|---|---|
| Product | `LibraryItem` |
| ConcreteProduct | `PrintedBook`, `EBook`, `AudioBook` (each has its own loan period and description) |
| Creator | `CatalogCreator`: abstract `create_item()` (the factory method) + `add_to_catalog()` (business logic) |
| ConcreteCreator | `PrintedBookCreator`, `EBookCreator`, `AudioBookCreator` |

`add_to_catalog()` never writes `PrintedBook(...)`: it calls `self.create_item()`.
The controller (`views.CREATORS`) is the only place choosing a creator, like `Demo.main` in the course.
*Rejected alternative:* `if format == "ebook": ... elif ...` in the catalog: every new format would force editing existing code (violates Open/Closed).

### 2. Observer: `domain/events.py`
| GoF | Class |
|---|---|
| Subject | `Subject` (`attach`, `detach`, `notify_observers`) |
| ConcreteSubject | `BookSubject` (state: book + last event) |
| Observer | `Observer.update(subject)` |
| ConcreteObserver | `WaitingListObserver` (notifies the first in line), `ActivityLogObserver` |

Pull model (`update(self)`). Observers are rebuilt from the database at each event by `build_book_subject()`
because a web request is stateless. Triggered from `services.py` (`borrow_book`, `return_book`, `rate_book`, ...).
*Rejected alternatives:* the user polling the book (wasteful), `book.notify_waiting_user()` hard-coded
in `return_book` (the service would know every consumer), Django signals (hide the pattern).

### 3. Adapter (object adapter): `domain/reports.py`
| GoF | Class |
|---|---|
| Client | `services.export_history_report()` |
| Target | `ReportExporter.export(title, rows)` |
| Adaptee | `thirdparty/legacy_pdf_lib.py::LegacyPdfLib` (`pdf_new_document`, `pdf_write_line`, `pdf_build`...) |
| Adapter | `PdfReportAdapter` (implements Target, holds the adaptee) |

One `export()` call becomes several library calls, and our list of dicts becomes text lines.
*Rejected alternative:* editing the library to fit us (we are supposed not to own its code).

## API

| Method + URL | Purpose |
|---|---|
| POST `/api/auth/register`, `/login`, `/logout`; GET `/auth/me` | session authentication |
| GET `/api/books?q=` | catalog (flags: `available`, `my_status`, `my_position`) |
| POST `/api/books` | add a book (staff only) `{title, author, format: printed/ebook/audio, details:{...}}` |
| GET `/api/books/<id>` | detail + reviews |
| POST `/api/books/<id>/borrow` | borrow |
| POST `/api/loans/<id>/return` | return (triggers the Observer) |
| POST `/api/books/<id>/rate` | `{score: 1-5, comment}` (only if you borrowed it) |
| POST / DELETE `/api/books/<id>/waitlist` | join / leave the waiting list |
| GET `/api/me/history` | `{current: [...], past: [...]}` |
| GET `/api/me/notifications`; POST `/api/notifications/<id>/read` | notifications |
| GET `/api/me/activity` | activity feed |
| GET `/api/me/report` | PDF reading report |


>>>>>>> 68af8b8adbdcf55e27483efbd65be7b2e5b558e4
