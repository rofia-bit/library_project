"""
MODEL layer - application services (business use cases).
They orchestrate the models and the patterns. No HTTP here: the controller (views.py)
calls these functions and translates the result into JSON.
"""
from datetime import timedelta

from django.db import transaction
from django.utils import timezone

from .domain.errors import LibraryError
from .domain.events import (BORROWED, LEFT_WAITLIST, RATED, RETURNED, WAITLISTED,
                            build_book_subject)
from .domain.reports import ReportExporter
from .models import Book, Loan, Rating, WaitingListEntry


@transaction.atomic
def borrow_book(user, book_id):
    book = Book.objects.select_for_update().get(pk=book_id)
    if not book.is_available:
        raise LibraryError("This book is currently borrowed. Join its waiting list to be notified.")
    head = book.next_in_line()
    if head and head.user_id != user.id:
        raise LibraryError("This book is reserved for the next person in the waiting list.")
    now = timezone.now()
    loan = Loan.objects.create(user=user, book=book, borrowed_at=now,
                               due_at=now + timedelta(days=book.loan_days))
    if head:                                   # the reader we notified has now borrowed it
        head.active = False
        head.save(update_fields=["active"])
    build_book_subject(book).set_event(BORROWED, user)
    return loan


@transaction.atomic
def return_book(user, loan_id):
    loan = Loan.objects.select_related("book").select_for_update().get(pk=loan_id, user=user)
    if loan.returned_at:
        raise LibraryError("This loan was already returned.")
    loan.returned_at = timezone.now()
    loan.save(update_fields=["returned_at"])
    # the book is back: the Observer pattern notifies the next reader
    build_book_subject(loan.book).set_event(RETURNED, user)
    return loan


@transaction.atomic
def rate_book(user, book_id, score, comment=""):
    book = Book.objects.get(pk=book_id)
    try:
        score = int(score)
    except (TypeError, ValueError):
        raise LibraryError("Score must be a number between 1 and 5.")
    if not 1 <= score <= 5:
        raise LibraryError("Score must be between 1 and 5.")
    if not Loan.objects.filter(user=user, book=book).exists():
        raise LibraryError("You can only rate a book you have borrowed.")
    rating, _ = Rating.objects.update_or_create(
        user=user, book=book, defaults={"score": score, "comment": (comment or "")[:500]})
    build_book_subject(book).set_event(RATED, user)
    return rating


@transaction.atomic
def join_waiting_list(user, book_id):
    book = Book.objects.select_for_update().get(pk=book_id)
    current = book.current_loan()
    if current and current.user_id == user.id:
        raise LibraryError("You already have this book.")
    if book.is_available and book.next_in_line() is None:
        raise LibraryError("This book is available: borrow it directly.")
    if book.waiting_entries().filter(user=user).exists():
        raise LibraryError("You are already on the waiting list.")
    entry = WaitingListEntry.objects.create(book=book, user=user)
    build_book_subject(book).set_event(WAITLISTED, user)
    return entry


@transaction.atomic
def leave_waiting_list(user, book_id):
    book = Book.objects.select_for_update().get(pk=book_id)
    entry = book.waiting_entries().filter(user=user).first()
    if entry is None:
        raise LibraryError("You are not on the waiting list.")
    entry.active = False
    entry.save(update_fields=["active"])
    # if the leaver was first and the book is free, the next reader gets notified
    build_book_subject(book).set_event(LEFT_WAITLIST, user)


def reading_history_rows(user):
    ratings = {r.book_id: r.score for r in Rating.objects.filter(user=user)}
    rows = []
    for loan in Loan.objects.filter(user=user).select_related("book").order_by("-borrowed_at"):
        rows.append({
            "title": loan.book.title,
            "author": loan.book.author,
            "borrowed": loan.borrowed_at.strftime("%Y-%m-%d"),
            "returned": loan.returned_at.strftime("%Y-%m-%d") if loan.returned_at else "still reading",
            "rating": f"{ratings[loan.book_id]}/5" if loan.book_id in ratings else "-",
        })
    return rows


def export_history_report(user, exporter: ReportExporter) -> bytes:
    """Client of the Adapter: it only knows the ReportExporter interface."""
    return exporter.export(f"Reading report - {user.username}", reading_history_rows(user))
