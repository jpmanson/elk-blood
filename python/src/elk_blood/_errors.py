from __future__ import annotations


class ElkError(Exception):
    """The graph could not be laid out. The other errors derive from this one."""


class InvalidJsonError(ElkError):
    """The text is not JSON."""


class InvalidGraphError(ElkError):
    """The graph breaks a rule, such as a repeated id, or its options give no layout."""


class UnsupportedError(ElkError):
    """ELK can do it, but elk-blood cannot yet."""
