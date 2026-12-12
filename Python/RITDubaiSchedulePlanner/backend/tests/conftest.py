"""Keep tests independent of a developer's local .env and seat files."""
import os

os.environ["RIT_API_KEY"] = ""  # set (empty) so .env cannot fill it in
os.environ["SEATS_FEED_URL"] = ""
os.environ["SEATS_FILE"] = os.path.join(os.path.dirname(__file__), "__no_seats__.json")
