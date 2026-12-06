from django.contrib import admin

from .models import Activity, Book, Loan, Notification, Rating, WaitingListEntry

for model in (Book, Loan, Rating, WaitingListEntry, Notification, Activity):
    admin.site.register(model)
