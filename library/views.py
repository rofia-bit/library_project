"""
CONTROLLER layer: receives the request, calls the model (services + domain), returns JSON.
Django calls this file "views", but in the lab's MVC it plays the CONTROLLER role.
The VIEW (user interface) will be the React frontend.

This is also the only place that picks concrete classes of the patterns:
  - which ConcreteCreator to use (Factory Method)  -> CREATORS
  - which Adapter to plug in (Adapter)             -> PdfReportAdapter(LegacyPdfLib())
"""
import json
from functools import wraps

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.core.exceptions import ObjectDoesNotExist
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from . import services
from .domain.catalog import AudioBookCreator, EBookCreator, PrintedBookCreator
from .domain.errors import LibraryError
from .domain.reports import PdfReportAdapter
from .models import Activity, Book, Loan, Notification, Rating
from .serializers import (activity_to_dict, book_to_dict, loan_to_dict,
                          notification_to_dict)
from .thirdparty.legacy_pdf_lib import LegacyPdfLib

CREATORS = {
    "printed": PrintedBookCreator,
    "ebook": EBookCreator,
    "audio": AudioBookCreator,
}


def endpoint(methods, auth=True, staff=False):
    """Common plumbing: HTTP method check, authentication, error -> JSON translation.
    csrf_exempt keeps the school project simple (see README to re-enable it)."""
    def decorator(fn):
        @csrf_exempt
        @require_http_methods(methods)
        @wraps(fn)
        def wrapper(request, *args, **kwargs):
            if auth and not request.user.is_authenticated:
                return JsonResponse({"error": "Authentication required."}, status=401)
            if staff and not request.user.is_staff:
                return JsonResponse({"error": "Staff only."}, status=403)
            try:
                return fn(request, *args, **kwargs)
            except LibraryError as exc:
                return JsonResponse({"error": str(exc)}, status=400)
            except ObjectDoesNotExist:
                return JsonResponse({"error": "Not found."}, status=404)
        return wrapper
    return decorator


def body(request):
    try:
        data = json.loads(request.body or b"{}")
    except json.JSONDecodeError:
        raise LibraryError("Invalid JSON body.")
    if not isinstance(data, dict):
        raise LibraryError("JSON body must be an object.")
    return data


def user_to_dict(user):
    return {"id": user.id, "username": user.username, "is_staff": user.is_staff}


# ------------------------------------------------------------------- auth
@endpoint(["POST"], auth=False)
def register(request):
    data = body(request)
    username, password = (data.get("username") or "").strip(), data.get("password") or ""
    if len(username) < 3 or len(password) < 6:
        raise LibraryError("Username needs 3+ characters and password 6+.")
    User = get_user_model()
    if User.objects.filter(username=username).exists():
        raise LibraryError("This username is taken.")
    user = User.objects.create_user(username=username, password=password)
    login(request, user)
    return JsonResponse(user_to_dict(user), status=201)


@endpoint(["POST"], auth=False)
def login_view(request):
    data = body(request)
    user = authenticate(request, username=data.get("username"), password=data.get("password"))
    if user is None:
        return JsonResponse({"error": "Invalid credentials."}, status=401)
    login(request, user)
    return JsonResponse(user_to_dict(user))


@endpoint(["POST"])
def logout_view(request):
    logout(request)
    return JsonResponse({"ok": True})


@endpoint(["GET"])
def me(request):
    return JsonResponse(user_to_dict(request.user))


# ---------------------------------------------------------------- catalog
@endpoint(["GET", "POST"])
def books(request):
    if request.method == "GET":
        qs = Book.objects.all()
        q = request.GET.get("q", "").strip()
        if q:
            from django.db.models import Q
            qs = qs.filter(Q(title__icontains=q) | Q(author__icontains=q))
        return JsonResponse({"results": [book_to_dict(b, request.user) for b in qs]})

    # POST: add to the catalog through the Factory Method (librarians only)
    if not request.user.is_staff:
        return JsonResponse({"error": "Staff only."}, status=403)
    data = body(request)
    creator_class = CREATORS.get(data.get("format"))
    if creator_class is None:
        raise LibraryError(f"format must be one of: {', '.join(CREATORS)}.")
    book = creator_class().add_to_catalog(
        data.get("title"), data.get("author"), **(data.get("details") or {}))
    return JsonResponse(book_to_dict(book, request.user), status=201)


@endpoint(["GET"])
def book_detail(request, book_id):
    book = Book.objects.get(pk=book_id)
    data = book_to_dict(book, request.user)
    data["reviews"] = [
        {"username": r.user.username, "score": r.score, "comment": r.comment}
        for r in Rating.objects.filter(book=book).select_related("user").order_by("-updated_at")
    ]
    return JsonResponse(data)


# ---------------------------------------------------------------- actions
@endpoint(["POST"])
def borrow(request, book_id):
    loan = services.borrow_book(request.user, book_id)
    return JsonResponse(loan_to_dict(Loan.objects.select_related("book").get(pk=loan.pk)), status=201)


@endpoint(["POST"])
def return_loan(request, loan_id):
    loan = services.return_book(request.user, loan_id)
    return JsonResponse(loan_to_dict(loan))


@endpoint(["POST"])
def rate(request, book_id):
    data = body(request)
    rating = services.rate_book(request.user, book_id, data.get("score"), data.get("comment", ""))
    return JsonResponse({"book_id": rating.book_id, "score": rating.score, "comment": rating.comment})


@endpoint(["POST", "DELETE"])
def waitlist(request, book_id):
    if request.method == "POST":
        services.join_waiting_list(request.user, book_id)
        return JsonResponse({"ok": True}, status=201)
    services.leave_waiting_list(request.user, book_id)
    return JsonResponse({"ok": True})


# ------------------------------------------------------------ my account
@endpoint(["GET"])
def history(request):
    ratings = dict(Rating.objects.filter(user=request.user).values_list("book_id", "score"))
    loans = Loan.objects.filter(user=request.user).select_related("book")
    items = [loan_to_dict(l, ratings) for l in loans]
    return JsonResponse({
        "current": [i for i in items if i["returned_at"] is None],
        "past": [i for i in items if i["returned_at"] is not None],
    })


@endpoint(["GET"])
def notifications(request):
    qs = Notification.objects.filter(user=request.user)
    return JsonResponse({
        "unread_count": qs.filter(is_read=False).count(),
        "results": [notification_to_dict(n) for n in qs[:50]],
    })


@endpoint(["POST"])
def notification_read(request, notification_id):
    n = Notification.objects.get(pk=notification_id, user=request.user)
    n.is_read = True
    n.save(update_fields=["is_read"])
    return JsonResponse(notification_to_dict(n))


@endpoint(["GET"])
def activity(request):
    qs = Activity.objects.filter(user=request.user)[:50]
    return JsonResponse({"results": [activity_to_dict(a) for a in qs]})


@endpoint(["GET"])
def report(request):
    exporter = PdfReportAdapter(LegacyPdfLib())          # the ONLY place choosing the adapter
    pdf = services.export_history_report(request.user, exporter)
    response = HttpResponse(pdf, content_type="application/pdf")
    response["Content-Disposition"] = 'attachment; filename="reading-report.pdf"'
    return response
