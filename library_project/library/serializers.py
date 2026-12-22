"""CONTROLLER helpers: turn model objects into JSON-ready dicts."""
from django.db.models import Avg, Count


def book_to_dict(book, user=None):
    stats = book.ratings.aggregate(avg=Avg("score"), n=Count("id"))
    data = {
        "id": book.id,
        "title": book.title,
        "author": book.author,
        "format": book.format,
        "format_label": book.get_format_display(),
        "details": book.details,
        "loan_days": book.loan_days,
        "available": book.is_available,
        "average_rating": round(stats["avg"], 2) if stats["avg"] else None,
        "ratings_count": stats["n"],
        "waiting_count": book.waiting_entries().count(),
        "my_status": None,
        "my_position": None,
    }
    if user is not None and user.is_authenticated:
        current = book.current_loan()
        if current and current.user_id == user.id:
            data["my_status"] = "borrowed"
        else:
            for pos, entry in enumerate(book.waiting_entries(), start=1):
                if entry.user_id == user.id:
                    data["my_status"], data["my_position"] = "waiting", pos
                    break
    return data


def loan_to_dict(loan, ratings_by_book=None):
    rating = (ratings_by_book or {}).get(loan.book_id)
    return {
        "id": loan.id,
        "book": {"id": loan.book_id, "title": loan.book.title, "author": loan.book.author},
        "borrowed_at": loan.borrowed_at.isoformat(),
        "due_at": loan.due_at.isoformat(),
        "returned_at": loan.returned_at.isoformat() if loan.returned_at else None,
        "my_rating": rating,
    }


def notification_to_dict(n):
    return {"id": n.id, "book_id": n.book_id, "message": n.message,
            "created_at": n.created_at.isoformat(), "is_read": n.is_read}


def activity_to_dict(a):
    return {"id": a.id, "message": a.message, "created_at": a.created_at.isoformat()}
