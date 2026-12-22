# Library Management and Reading Tracker

A web-based library management application developed for the MCLDP lab using **Python, Django, SQLite, HTML, CSS and JavaScript**.

The application allows users to browse books, borrow and return them, rate books, join waiting lists, track reading history and receive notifications. Librarians can manage the book catalog.

## Features

- User registration, login and logout.
- Book catalog with search and details.
- Support for printed books, e-books and audiobooks.
- Borrowing, returning and reviewing books.
- Waiting lists and automatic notifications.
- Reading history and activity tracking.
- PDF reading reports.
- Librarian access to add books.

## Design Patterns

The project implements three GoF design patterns:

**1. Factory Method** — `library/domain/catalog.py`

Creates different library item types through `CatalogCreator` and its concrete creators: `PrintedBookCreator`, `EBookCreator` and `AudioBookCreator`.

**2. Observer** — `library/domain/events.py`

Handles book-related events through `BookSubject` and its observers. `WaitingListObserver` notifies the next reader, while `ActivityLogObserver` records activities.

**3. Adapter** — `library/domain/reports.py`

Uses `PdfReportAdapter` to integrate the legacy `LegacyPdfLib` with the application's PDF report interface.

## Project Structure

```text
library_project/
├── config/              # Django configuration
├── library/
│   ├── domain/          # Design patterns
│   ├── management/      # Demo data command
│   ├── migrations/
│   ├── static/          # CSS, JavaScript and fonts
│   ├── templates/       # HTML frontend
│   ├── thirdparty/      # Legacy PDF library
│   ├── models.py
│   ├── services.py
│   ├── serializers.py
│   ├── views.py
│   ├── urls.py
│   └── tests.py
├── manage.py
├── requirements.txt
└── README.md
```

## Installation and Execution

**Requirements:** Python 3.10 and pip.

### 1. Create and activate a virtual environment

Windows (PowerShell):

```powershell
py -3.10 -m venv venv
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned
.\venv\Scripts\Activate.ps1
```

Linux/macOS:

```bash
python3 -m venv venv
source venv/bin/activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Initialize the database

```bash
python manage.py migrate
python manage.py seed_demo
```

The seed command creates four demo users and five sample books.

### 4. Run tests

```bash
python manage.py test
```

The project includes 13 automated tests.

### 5. Start the application

```bash
python manage.py runserver
```

Open **http://127.0.0.1:8000/** in your browser.

The frontend and backend run on the same Django server.

## Demo Accounts

All accounts use the password: `test1234`.

| Username | Role |
|---|---|
| alice | Reader |
| bob | Reader |
| carol | Reader |
| librarian | Librarian |

## API

The JSON API is available under `/api/` and includes endpoints for authentication, books, borrowing, returns, waiting lists, notifications, reading history and PDF reports.

## Known Limitations

- One copy per book.
- No overdue or fine management.
- CSRF protection is disabled on API endpoints for academic project simplicity.

---

**Project:** Library Management and Reading Tracker  
**Framework:** Django  
**Architecture:** MVC-inspired  
**Design Patterns:** Factory Method, Observer, Adapter
