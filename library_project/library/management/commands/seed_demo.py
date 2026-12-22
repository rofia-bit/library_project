from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from library.domain.catalog import AudioBookCreator, EBookCreator, PrintedBookCreator
from library.models import Book

BOOKS = [
    (PrintedBookCreator, "Dune", "Frank Herbert", {"pages": 612}),
    (PrintedBookCreator, "The Stranger", "Albert Camus", {"pages": 123}),
    (PrintedBookCreator, "The Plague", "Albert Camus", {"pages": 308}),
    (PrintedBookCreator, "Nedjma", "Kateb Yacine", {"pages": 256}),
    (PrintedBookCreator, "The Little Prince", "Antoine de Saint-Exupery", {"pages": 96}),
    (EBookCreator, "Clean Code", "Robert C. Martin", {"file_size_mb": 8}),
    (EBookCreator, "Design Patterns", "Gamma et al.", {"file_size_mb": 12}),
    (EBookCreator, "Refactoring", "Martin Fowler", {"file_size_mb": 10}),
    (AudioBookCreator, "Sapiens", "Yuval Noah Harari", {"duration_minutes": 915}),
    (AudioBookCreator, "Meditations", "Marcus Aurelius", {"duration_minutes": 380}),
]


class Command(BaseCommand):
    help = "Create demo users (alice, bob, carol, librarian; password test1234) and demo books."

    def handle(self, *args, **options):
        User = get_user_model()
        for name in ("alice", "bob", "carol"):
            if not User.objects.filter(username=name).exists():
                User.objects.create_user(name, password="test1234")
        if not User.objects.filter(username="librarian").exists():
            User.objects.create_user("librarian", password="test1234", is_staff=True)

        added = 0
        for creator, title, author, details in BOOKS:
            if not Book.objects.filter(title=title).exists():
                creator().add_to_catalog(title, author, **details)   # each book goes through the Factory Method
                added += 1
        self.stdout.write(self.style.SUCCESS(f"Demo data ready ({added} book(s) added)."))
