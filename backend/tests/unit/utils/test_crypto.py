import hashlib
import hmac
import pytest
from app.utils.crypto import verify_github_signature, sign_payload


BODY = b'{"action":"opened","pull_request":{"number":1}}'
SECRET = "test-webhook-secret-min-20-chars"


def _make_sig(body: bytes, secret: str) -> str:
    mac = hmac.new(secret.encode(), body, hashlib.sha256)
    return f"sha256={mac.hexdigest()}"


def test_valid_signature_passes():
    sig = _make_sig(BODY, SECRET)
    assert verify_github_signature(BODY, sig, SECRET) is True


def test_tampered_body_fails():
    sig = _make_sig(BODY, SECRET)
    tampered = BODY + b"tampered"
    assert verify_github_signature(tampered, sig, SECRET) is False


def test_wrong_secret_fails():
    sig = _make_sig(BODY, "wrong-secret-wrong-secret-wrong")
    assert verify_github_signature(BODY, sig, SECRET) is False


def test_missing_signature_returns_false():
    assert verify_github_signature(BODY, None, SECRET) is False


def test_empty_signature_returns_false():
    assert verify_github_signature(BODY, "", SECRET) is False


def test_signature_without_prefix_fails():
    sig = _make_sig(BODY, SECRET)
    # Strip the sha256= prefix
    assert verify_github_signature(BODY, sig[7:], SECRET) is False


def test_sign_and_verify_roundtrip():
    sig = sign_payload(BODY, SECRET)
    assert verify_github_signature(BODY, sig, SECRET) is True


def test_empty_body_with_correct_sig():
    empty = b""
    sig = _make_sig(empty, SECRET)
    assert verify_github_signature(empty, sig, SECRET) is True
