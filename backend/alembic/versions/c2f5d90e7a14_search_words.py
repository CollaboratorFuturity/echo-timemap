"""search words

Revision ID: c2f5d90e7a14
Revises: a6c81d4f0b37
Create Date: 2026-11-25 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'c2f5d90e7a14'
down_revision: Union[str, None] = 'a6c81d4f0b37'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('search_documents', sa.Column('words', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('search_documents', 'words')
