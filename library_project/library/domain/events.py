"""
PATTERN 2 - OBSERVER (behavioral, object scope) - core events + activity.

GoF participants -> classes
  Subject           -> Subject          (attach / detach / notify_observers)
  Observer          -> Observer         (update(subject))
  ConcreteSubject   -> BookSubject      (state = the book + the last event)
  ConcreteObserver  -> WaitingListObserver (tells the next reader the book is back)
                       ActivityLogObserver (writes the activity feed)

PULL model: the subject passes itself (update(self)); each observer reads what it needs.

Why rebuilt on each event? A web request is stateless, so the observers are not kept in
memory: build_book_subject() recreates them from the database (waiting list rows), then
the pattern runs exactly as in the course.
"""
from abc import ABC, abstractmethod

from ..models import Activity, Notification

# events (the "state change" of the subject)
BORROWED = "borrowed"
RETURNED = "returned"
RATED = "rated"
WAITLISTED = "joined the waiting list for"
LEFT_WAITLIST = "left the waiting list for"

_VERBS = {
    BORROWED: "borrowed",
    RETURNED: "returned",
    RATED: "rated",
    WAITLISTED: WAITLISTED,
    LEFT_WAITLIST: LEFT_WAITLIST,
}


# ---------------------------------------------------------------- Observer
class Observer(ABC):
    @abstractmethod
    def update(self, subject): ...


# ----------------------------------------------------------------- Subject
class Subject:
    def __init__(self):
        self._observers = []

    def attach(self, observer):
        if observer not in self._observers:
            self._observers.append(observer)

    def detach(self, observer):
        if observer in self._observers:
            self._observers.remove(observer)

    def notify_observers(self):
        for observer in list(self._observers):   # copy: safe if an observer detaches
            observer.update(self)


# --------------------------------------------------------- ConcreteSubject
class BookSubject(Subject):
    def __init__(self, book):
        super().__init__()
        self.book = book
        self.event = None
        self.user = None

    def set_event(self, event, user):
        """State changes, then every observer is notified."""
        self.event = event
        self.user = user
        self.notify_observers()


# -------------------------------------------------------- ConcreteObservers
class WaitingListObserver(Observer):
    """One per waiting user. Only the first in line is notified, once the book is claimable."""

    def __init__(self, entry):
        self.entry = entry

    def update(self, subject):
        if subject.event not in (RETURNED, LEFT_WAITLIST):
            return
        book = subject.book
        head = book.next_in_line()                       # pull: read the subject's state
        if not book.is_available or head is None or head.pk != self.entry.pk:
            return
        if self.entry.notified:
            return
        self.entry.notified = True
        self.entry.save(update_fields=["notified"])
        Notification.objects.create(
            user=self.entry.user,
            book=book,
            message=f'"{book.title}" is available again. It is reserved for you.',
        )


class ActivityLogObserver(Observer):
    def update(self, subject):
        Activity.objects.create(
            user=subject.user,
            book=subject.book,
            message=f'{subject.user.username} {_VERBS[subject.event]} "{subject.book.title}"',
        )


# ------------------------------------------------------------------ wiring
def build_book_subject(book) -> BookSubject:
    """The client code of the pattern: create the subject and register its observers."""
    subject = BookSubject(book)
    subject.attach(ActivityLogObserver())
    for entry in book.waiting_entries():
        subject.attach(WaitingListObserver(entry))
    return subject
