from django.urls import path

from . import views

urlpatterns = [
    # auth
    path("auth/register", views.register),
    path("auth/login", views.login_view),
    path("auth/logout", views.logout_view),
    path("auth/me", views.me),
    # catalog
    path("books", views.books),
    path("books/<int:book_id>", views.book_detail),
    # actions
    path("books/<int:book_id>/borrow", views.borrow),
    path("books/<int:book_id>/rate", views.rate),
    path("books/<int:book_id>/waitlist", views.waitlist),
    path("loans/<int:loan_id>/return", views.return_loan),
    # my account
    path("me/history", views.history),
    path("me/notifications", views.notifications),
    path("me/activity", views.activity),
    path("me/report", views.report),
    path("notifications/<int:notification_id>/read", views.notification_read),
]
