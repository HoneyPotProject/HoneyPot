from backend.auth import authenticate_credentials, create_session_token, parse_session_token
from backend.config import settings


def test_valid_credentials():
    assert authenticate_credentials(settings.ADMIN_USERNAME, settings.ADMIN_PASSWORD)
    assert not authenticate_credentials(settings.ADMIN_USERNAME, 'wrong')
    assert not authenticate_credentials('other', settings.ADMIN_PASSWORD)


def test_session_roundtrip():
    token = create_session_token('admin')
    assert parse_session_token(token) == 'admin'
    assert parse_session_token(token + 'x') is None
    assert parse_session_token(None) is None
