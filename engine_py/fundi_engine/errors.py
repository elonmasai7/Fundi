"""Typed error definitions for the deterministic Fundi reference engine."""

from __future__ import annotations


class FundiError(ValueError):
    """Represent a validated engine failure with a stable machine-readable code.

    Inputs:
        code: Stable snake-case error identifier.
    Outputs:
        An exception whose ``code`` can be serialized by API and parity callers.
    Errors:
        Construction accepts only a non-empty code.
    Invariants:
        Error codes do not contain localized prose.
    """

    def __init__(self, code: str) -> None:
        if not code:
            raise ValueError("error code must not be empty")
        self.code = code
        super().__init__(code)

    def as_dict(self) -> dict[str, str]:
        """Return the stable JSON error representation."""
        return {"error": self.code}
