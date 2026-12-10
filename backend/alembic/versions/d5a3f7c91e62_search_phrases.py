"""search phrases

Hidden search words are now stored one phrase per line, so a journey stop can show the phrase it
matched. search_documents is derived from the records and the seed data: emptying it makes the
backend rebuild and embed it on startup.

Revision ID: d5a3f7c91e62
Revises: c2f5d90e7a14
Create Date: 2026-12-10 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'd5a3f7c91e62'
down_revision: Union[str, None] = 'c2f5d90e7a14'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute('DELETE FROM search_documents')


def downgrade() -> None:
    pass  # nothing to restore: the rows are rebuilt on startup
