from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from library.domain.catalog import AudioBookCreator, EBookCreator, PrintedBookCreator
from library.models import Book


class Command(BaseCommand):
    help = "Create demo users (alice, bob, carol, librarian; password test1234) and a few books."

    def handle(self, *args, **options):
        User = get_user_model()
        for name in ("alice", "bob", "carol"):
            if not User.objects.filter(username=name).exists():
                User.objects.create_user(name, password="test1234")
        if not User.objects.filter(username="librarian").exists():
            User.objects.create_user("librarian", password="test1234", is_staff=True)

        if not Book.objects.exists():
            # each book goes through the Factory Method
            PrintedBookCreator().add_to_catalog("Dune", "Frank Herbert", pages=612)
            PrintedBookCreator().add_to_catalog("The Stranger", "Albert Camus", pages=123)
            EBookCreator().add_to_catalog("Clean Code", "Robert C. Martin", file_size_mb=8)
            EBookCreator().add_to_catalog("Design Patterns", "Gamma et al.", file_size_mb=12)
            AudioBookCreator().add_to_catalog("Sapiens", "Yuval Noah Harari", duration_minutes=915)
        self.stdout.write(self.style.SUCCESS("Demo data ready."))
