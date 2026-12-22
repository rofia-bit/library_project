# Library Management and Reading Tracker

A web-based library management application developed for the MCLDP lab using Python, Django, SQLite, HTML, CSS and JavaScript.

The application allows users to browse books, borrow and return them, rate books, join waiting lists, track reading history and receive notifications. Librarians can manage the book catalog.

## Design Patterns

The project implements three GoF design patterns:

- **Factory Method:** Creates different library item types (PrintedBook, EBook and AudioBook).
- **Observer:** Handles book-related events, waiting-list notifications and activity tracking.
- **Adapter:** Integrates a legacy PDF library to generate reading history reports.

## Project Structure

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