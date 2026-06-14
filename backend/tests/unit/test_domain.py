import pytest
from app.models.domain import PRState, is_valid_transition, VALID_TRANSITIONS


def test_valid_transitions_defined():
    for state in PRState:
        assert state in VALID_TRANSITIONS


def test_draft_can_go_open():
    assert is_valid_transition(PRState.DRAFT, PRState.OPEN) is True


def test_open_can_go_in_review():
    assert is_valid_transition(PRState.OPEN, PRState.IN_REVIEW) is True


def test_in_review_can_go_approved():
    assert is_valid_transition(PRState.IN_REVIEW, PRState.APPROVED) is True


def test_approved_can_go_merged():
    assert is_valid_transition(PRState.APPROVED, PRState.MERGED) is True


def test_merged_has_no_valid_transitions():
    for target in PRState:
        assert is_valid_transition(PRState.MERGED, target) is False


def test_invalid_transition_rejected():
    assert is_valid_transition(PRState.DRAFT, PRState.MERGED) is False
    assert is_valid_transition(PRState.OPEN, PRState.APPROVED) is False
    assert is_valid_transition(PRState.CLOSED, PRState.MERGED) is False


def test_same_state_transition_rejected():
    for state in PRState:
        assert is_valid_transition(state, state) is False


def test_closed_can_reopen():
    assert is_valid_transition(PRState.CLOSED, PRState.OPEN) is True


def test_open_can_close():
    assert is_valid_transition(PRState.OPEN, PRState.CLOSED) is True
