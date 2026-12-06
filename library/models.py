"""
MODEL layer (persistence).
Plain Django models: no HTTP, no JSON, no import from views/serializers.
The business rules live in domain/ (the three GoF patterns) and services.py.
"""
from datetime import timedelta  # noqa: F401  (used by services)

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

User = settings.AUTH_USER_MODEL


class Book(models.Model):
    FORMATS = [
        ("printed", "Printed book"),
        ("ebook", "E-book"),
        ("audio", "Audiobook"),
    ]

    title = models.CharField(max_length=200)
    author = models.CharField(max_length=120)
    format = models.CharField(max_length=10, choices=FORMATS)
    loan_days = models.PositiveSmallIntegerField()   # decided by the product created by the Factory Method
    details = models.CharField(max_length=255, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["title"]

    def __str__(self):
        return f"{self.title} ({self.get_format_display()})"

    # one copy per book: it is available when no loan is open
    def current_loan(self):
        return self.loans.filter(returned_at__isnull=True).first()

    @property
    def is_available(self):
        return not self.loans.filter(returned_at__isnull=True).exists()

    def waiting_entries(self):
        return self.waiting_list.filter(active=True).order_by("created_at", "id")

    def next_in_line(self):
        return self.waiting_entries().first()


class Loan(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="loans")
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="loans")
    borrowed_at = models.DateTimeField(default=timezone.now)
    due_at = models.DateTimeField()
    returned_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-borrowed_at", "-id"]
        constraints = [
            # safety net: a book can never have two open loans
            models.UniqueConstraint(
                fields=["book"],
                condition=models.Q(returned_at__isnull=True),
                name="one_open_loan_per_book",
            )
        ]


class Rating(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="ratings")
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="ratings")
    score = models.PositiveSmallIntegerField(
        validators=[MinValueValidator(1), MaxValueValidator(5)]
    )
    comment = models.CharField(max_length=500, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "book"], name="one_rating_per_user_book")
        ]


class WaitingListEntry(models.Model):
    """A user waiting for a borrowed book. Rebuilt into an Observer at each event."""
    book = models.ForeignKey(Book, on_delete=models.CASCADE, related_name="waiting_list")
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="waiting_entries")
    created_at = models.DateTimeField(default=timezone.now)
    active = models.BooleanField(default=True)       # False once borrowed or left
    notified = models.BooleanField(default=False)


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    book = models.ForeignKey(Book, on_delete=models.CASCADE)
    message = models.CharField(max_length=255)
    created_at = models.DateTimeField(default=timezone.now)
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at", "-id"]


class Activity(models.Model):
    """Activity feed, written by ActivityLogObserver."""
    user = models.ForeignKey(User, null=True, on_delete=models.SET_NULL, related_name="activities")
    book = models.ForeignKey(Book, null=True, on_delete=models.SET_NULL)
    message = models.CharField(max_length=255)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ["-created_at", "-id"]
