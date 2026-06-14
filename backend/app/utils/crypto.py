import hashlib
import hmac


def verify_github_signature(payload: bytes, signature: str | None, secret: str) -> bool:
    """Constant-time HMAC-SHA256 verification for GitHub webhooks."""
    if not signature:
        return False

    parts = signature.split("=", 1)
    if len(parts) != 2 or parts[0] != "sha256":
        return False

    incoming_hash = parts[1]
    expected_hash = hmac.new(
        secret.encode("utf-8"), payload, hashlib.sha256
    ).hexdigest()

    # Compare hex strings as UTF-8 bytes — always 64 chars, never truncated.
    return hmac.compare_digest(expected_hash, incoming_hash)


def sign_payload(payload: str | bytes, secret: str) -> str:
    body = payload.encode("utf-8") if isinstance(payload, str) else payload
    digest = hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    return f"sha256={digest}"
