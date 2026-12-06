from django.contrib.auth import get_user_model
from django.test import Client, SimpleTestCase, TestCase

from . import services
from .domain.catalog import (AudioBookCreator, CatalogCreator, EBookCreator,
                             PrintedBookCreator)
from .domain.errors import LibraryError
from .domain.events import RETURNED, Observer, Subject
from .domain.reports import PdfReportAdapter, ReportExporter
from .models import Activity, Notification
from .thirdparty.legacy_pdf_lib import LegacyPdfLib

User = get_user_model()


# ------------------------------------------------------------ Factory Method
class FactoryMethodTests(TestCase):
    def test_each_creator_builds_its_own_product(self):
        printed = PrintedBookCreator().add_to_catalog("Dune", "Herbert", pages=412)
        ebook = EBookCreator().add_to_catalog("Clean Code", "Martin", file_size_mb=8)
        audio = AudioBookCreator().add_to_catalog("Sapiens", "Harari", duration_minutes=915)
        self.assertEqual((printed.format, printed.loan_days), ("printed", 21))
        self.assertEqual((ebook.format, ebook.loan_days), ("ebook", 14))
        self.assertEqual((audio.format, audio.loan_days), ("audio", 10))
        self.assertEqual(audio.details, "Audiobook, 15h15")

    def test_creator_logic_only_depends_on_the_factory_method(self):
        self.assertTrue(CatalogCreator.create_item.__isabstractmethod__)
        with self.assertRaises(TypeError):
            CatalogCreator()

    def test_validation(self):
        with self.assertRaises(LibraryError):
            PrintedBookCreator().add_to_catalog("  ", "X")


# ------------------------------------------------------------------ Observer
class _Spy(Observer):
    def __init__(self):
        self.calls = 0

    def update(self, subject):
        self.calls += 1


class ObserverMechanismTests(SimpleTestCase):
    def test_attach_notify_detach(self):
        subject, spy = Subject(), _Spy()
        subject.attach(spy)
        subject.attach(spy)               # no duplicates
        subject.notify_observers()
        self.assertEqual(spy.calls, 1)
        subject.detach(spy)
        subject.notify_observers()
        self.assertEqual(spy.calls, 1)


class WaitingListFlowTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user("alice", password="x")
        self.bob = User.objects.create_user("bob", password="x")
        self.carol = User.objects.create_user("carol", password="x")
        self.book = PrintedBookCreator().add_to_catalog("Dune", "Herbert", pages=1)

    def test_next_reader_is_notified_when_book_comes_back(self):
        loan = services.borrow_book(self.alice, self.book.id)
        services.join_waiting_list(self.bob, self.book.id)
        services.join_waiting_list(self.carol, self.book.id)
        self.assertEqual(Notification.objects.count(), 0)

        services.return_book(self.alice, loan.id)

        notes = Notification.objects.all()
        self.assertEqual(notes.count(), 1)                 # only the first in line
        self.assertEqual(notes[0].user, self.bob)

    def test_book_is_reserved_for_the_notified_reader(self):
        loan = services.borrow_book(self.alice, self.book.id)
        services.join_waiting_list(self.bob, self.book.id)
        services.return_book(self.alice, loan.id)
        with self.assertRaises(LibraryError):
            services.borrow_book(self.carol, self.book.id)
        services.borrow_book(self.bob, self.book.id)       # bob can
        self.assertFalse(self.book.is_available)
        self.assertIsNone(self.book.next_in_line())

    def test_if_first_in_line_leaves_the_next_one_is_notified(self):
        loan = services.borrow_book(self.alice, self.book.id)
        services.join_waiting_list(self.bob, self.book.id)
        services.join_waiting_list(self.carol, self.book.id)
        services.return_book(self.alice, loan.id)          # bob notified
        services.leave_waiting_list(self.bob, self.book.id)
        self.assertEqual(Notification.objects.filter(user=self.carol).count(), 1)

    def test_activity_feed_is_written_by_the_observer(self):
        loan = services.borrow_book(self.alice, self.book.id)
        services.return_book(self.alice, loan.id)
        msgs = list(Activity.objects.values_list("message", flat=True))
        self.assertIn('alice borrowed "Dune"', msgs)
        self.assertIn('alice returned "Dune"', msgs)

    def test_business_rules(self):
        with self.assertRaises(LibraryError):               # available -> cannot wait
            services.join_waiting_list(self.bob, self.book.id)
        services.borrow_book(self.alice, self.book.id)
        with self.assertRaises(LibraryError):               # already borrowed
            services.borrow_book(self.bob, self.book.id)
        with self.assertRaises(LibraryError):               # cannot rate unread book
            services.rate_book(self.bob, self.book.id, 5)
        loan = self.book.current_loan()
        services.return_book(self.alice, loan.id)
        services.rate_book(self.alice, self.book.id, 4, "good")
        services.rate_book(self.alice, self.book.id, 5, "great")   # update, not duplicate
        self.assertEqual(self.book.ratings.count(), 1)
        self.assertEqual(self.book.ratings.get().score, 5)
        with self.assertRaises(LibraryError):
            services.rate_book(self.alice, self.book.id, 9)


# ------------------------------------------------------------------- Adapter
class _StubLib:
    def __init__(self):
        self.calls = []

    def __getattr__(self, name):
        return lambda *a: self.calls.append((name, a)) or b"%PDF-stub"


class AdapterTests(TestCase):
    def test_adapter_translates_one_call_into_several(self):
        stub = _StubLib()
        exporter = PdfReportAdapter(stub)
        self.assertIsInstance(exporter, ReportExporter)
        exporter.export("T", [{"title": "A", "author": "B", "borrowed": "d1",
                               "returned": "d2", "rating": "5/5"}])
        names = [c[0] for c in stub.calls]
        self.assertEqual(names, ["pdf_new_document", "pdf_write_line", "pdf_write_line",
                                 "pdf_write_blank", "pdf_build"])

    def test_real_pdf_is_produced(self):
        alice = User.objects.create_user("alice", password="x")
        book = PrintedBookCreator().add_to_catalog("Dune (1965)", "Herbert", pages=1)
        loan = services.borrow_book(alice, book.id)
        services.return_book(alice, loan.id)
        pdf = services.export_history_report(alice, PdfReportAdapter(LegacyPdfLib()))
        self.assertTrue(pdf.startswith(b"%PDF-1.4"))
        self.assertTrue(pdf.rstrip().endswith(b"%%EOF"))
        self.assertIn(b"Dune \\(1965\\)", pdf)


# ----------------------------------------------------------- API (controller)
class ApiSmokeTests(TestCase):
    def setUp(self):
        self.staff = User.objects.create_user("lib", password="pw123456", is_staff=True)
        self.alice, self.bob = Client(), Client()
        for c, name in ((self.alice, "alice"), (self.bob, "bob")):
            r = c.post("/api/auth/register", {"username": name, "password": "pw123456"},
                       content_type="application/json")
            self.assertEqual(r.status_code, 201)

    def test_full_flow(self):
        staff = Client()
        staff.post("/api/auth/login", {"username": "lib", "password": "pw123456"},
                   content_type="application/json")
        r = staff.post("/api/books", {"title": "Dune", "author": "Herbert", "format": "printed",
                                      "details": {"pages": 600}}, content_type="application/json")
        self.assertEqual(r.status_code, 201)
        book_id = r.json()["id"]
        self.assertEqual(self.alice.post("/api/books", {}, content_type="application/json").status_code, 403)

        loan = self.alice.post(f"/api/books/{book_id}/borrow").json()
        self.assertEqual(self.bob.post(f"/api/books/{book_id}/borrow").status_code, 400)
        self.assertEqual(self.bob.post(f"/api/books/{book_id}/waitlist").status_code, 201)
        self.assertEqual(self.bob.get(f"/api/books/{book_id}").json()["my_position"], 1)

        self.alice.post(f"/api/loans/{loan['id']}/return")
        notes = self.bob.get("/api/me/notifications").json()
        self.assertEqual(notes["unread_count"], 1)

        self.alice.post(f"/api/books/{book_id}/rate", {"score": 5}, content_type="application/json")
        hist = self.alice.get("/api/me/history").json()
        self.assertEqual(hist["past"][0]["my_rating"], 5)
        pdf = self.alice.get("/api/me/report")
        self.assertEqual(pdf["Content-Type"], "application/pdf")

    def test_unauthenticated(self):
        self.assertEqual(Client().get("/api/books").status_code, 401)
