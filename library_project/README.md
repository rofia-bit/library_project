# Library management and reading tracker (Django, JSON API)

Backend of the MCLDP lab. Three GoF patterns, nothing else:
**Factory Method** (catalog), **Observer** (events + activity), **Adapter** (reports).

## Run it (Windows PowerShell)

```powershell
python -m venv venv
venv\Scripts\Activate.ps1          # if your venv has a "bin" folder instead: venv\bin\Activate.ps1
pip install --default-timeout=200 --retries 10 -r requirements.txt
python manage.py migrate
python manage.py seed_demo        # users alice/bob/carol/librarian (password test1234) + 10 books
python manage.py test             # 13 tests, one group per pattern
python manage.py runserver
```

Then open **http://127.0.0.1:8000/** : the website (frontend) is served by Django itself.
The JSON API is under `/api/` (for example `http://127.0.0.1:8000/api/books` once logged in).

Try the Observer in the browser: open two browser windows (one normal, one private).
1. Window 1: sign in as `alice`, click the cover of a book, **Borrow**.
2. Window 2: sign in as `bob`, open the same book, **Join the waiting list**.
3. Window 1: open **My readings**, **Return** the book.
4. Window 2: within 15 seconds (or after a refresh) the nav shows a notification and the book says
   "Reserved for you". That is the Observer notifying only the first reader in line.

The librarian account (`librarian`) gets an **Add a book** page: the format you pick selects the creator class (Factory Method).
The **My readings** page has the **PDF report** download (Adapter).

## MVC mapping (for the report)

| MVC | Where |
|---|---|
| Model | `library/models.py`, `library/services.py`, `library/domain/` (the 3 patterns). Imports nothing from views/serializers/HTTP. |
| Controller | `library/views.py` + `serializers.py` + `urls.py` (Django names it "views") |
| View | `library/static/library/` (app.js, app.css) and `templates/library/index.html`: vanilla JS, talks to the API only |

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

## The frontend (the View)
- Plain HTML + CSS + vanilla JavaScript, no npm and no build step, served by Django from `/` and `/static/library/`.
  Same origin as the API, so the session cookie works with no CORS setup.
- Hero: a curved shelf of tapes in CSS 3D, one `requestAnimationFrame` loop, Web Animations API for every reveal
  (mask slides, clip-path, no opacity fades). The cover and spine art is generated in code from each title,
  so books need no image files.
- Fonts are local files in `static/library/fonts/` (Inter Tight, Newsreader, Noto Sans JP subsets): no internet needed.
- The view never contains business rules: it only calls `/api/` and displays the result.
- CSRF is disabled on the API endpoints (`csrf_exempt` in `views.endpoint`) to keep the school project simple; mention it as a known simplification.

## Known simplifications (be ready to say them)
- One copy per book. A reader notified by the Observer has the book reserved; if they never borrow it, they must leave the waiting list (or the librarian removes the entry in `/admin`).
- No overdue handling.
