from typing import Any

from pydantic import BaseModel, Field


class TopicNode(BaseModel):
    """Topic leaf inside a chapter in the Desk outline."""

    id: str
    title: str
    page_start: int = 1
    page_end: int = 1


class ChapterNode(BaseModel):
    """Chapter node in the Desk outline tree."""

    id: str
    title: str
    page_start: int = 1
    page_end: int = 1
    source_id: str = ""
    topics: list[TopicNode] = Field(default_factory=list)


class OutlineOut(BaseModel):
    """Outline document for a Desk (F12)."""

    desk_id: str
    tree: list[ChapterNode] = Field(default_factory=list)
    edited: bool = False


class OutlineUpdate(BaseModel):
    """Payload to rename, merge, split, or edit page ranges in the outline."""

    tree: list[ChapterNode]


def outline_doc_to_out(desk_id: str, doc: dict[str, Any] | None) -> OutlineOut:
    """Convert a MongoDB outline document to OutlineOut."""
    if not doc:
        return OutlineOut(desk_id=desk_id, tree=[], edited=False)
    return OutlineOut(
        desk_id=desk_id,
        tree=[ChapterNode(**c) for c in doc.get("tree", [])],
        edited=bool(doc.get("edited", False)),
    )
