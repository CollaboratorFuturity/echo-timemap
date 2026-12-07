"""record links

Revision ID: b84d1f7a3c20
Revises: 7c2e9a41b6d5
Create Date: 2026-11-23 17:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'b84d1f7a3c20'
down_revision: Union[str, None] = '7c2e9a41b6d5'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('record_links',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('a_id', sa.String(length=60), nullable=False),
    sa.Column('b_id', sa.String(length=60), nullable=False),
    sa.Column('score', sa.Integer(), nullable=False),
    sa.Column('distance_km', sa.Float(), nullable=False),
    sa.Column('year_gap', sa.Integer(), nullable=True),
    sa.Column('shared_layer', sa.String(length=40), nullable=True),
    sa.Column('shared_criteria', sa.String(length=60), nullable=True),
    sa.ForeignKeyConstraint(['a_id'], ['records.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['b_id'], ['records.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('a_id', 'b_id', name='uq_record_links_pair')
    )
    op.create_index(op.f('ix_record_links_a_id'), 'record_links', ['a_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_record_links_a_id'), table_name='record_links')
    op.drop_table('record_links')
