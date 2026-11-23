"""search embeddings

Revision ID: 4d7b0e62a9f3
Revises: e3a9c5d2f118
Create Date: 2026-11-23 19:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '4d7b0e62a9f3'
down_revision: Union[str, None] = 'e3a9c5d2f118'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('search_documents', sa.Column('embedding', sa.LargeBinary(), nullable=True))
    op.add_column('search_documents', sa.Column('embedding_model', sa.String(length=120), nullable=True))


def downgrade() -> None:
    op.drop_column('search_documents', 'embedding_model')
    op.drop_column('search_documents', 'embedding')
