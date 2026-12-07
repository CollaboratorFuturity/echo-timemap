"""search keywords

Revision ID: a6c81d4f0b37
Revises: 4d7b0e62a9f3
Create Date: 2026-11-25 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'a6c81d4f0b37'
down_revision: Union[str, None] = '4d7b0e62a9f3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('search_documents', sa.Column('keywords', sa.Text(), nullable=True))
    op.add_column('search_documents', sa.Column('other_names', sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column('search_documents', 'other_names')
    op.drop_column('search_documents', 'keywords')
