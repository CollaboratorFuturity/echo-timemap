"""record images

Revision ID: 7c2e9a41b6d5
Revises: 33d890b0e3d2
Create Date: 2026-11-23 16:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '7c2e9a41b6d5'
down_revision: Union[str, None] = '33d890b0e3d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('record_images',
    sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
    sa.Column('record_id', sa.String(length=60), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('source', sa.String(length=30), nullable=False),
    sa.Column('commons_title', sa.String(length=300), nullable=False),
    sa.Column('commons_url', sa.String(length=600), nullable=False),
    sa.Column('author', sa.String(length=300), nullable=True),
    sa.Column('license', sa.String(length=100), nullable=False),
    sa.Column('width', sa.Integer(), nullable=False),
    sa.Column('height', sa.Integer(), nullable=False),
    sa.Column('remote_url', sa.String(length=900), nullable=False),
    sa.ForeignKeyConstraint(['record_id'], ['records.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('record_id', 'position', name='uq_record_images_record_position')
    )
    op.create_index(op.f('ix_record_images_record_id'), 'record_images', ['record_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_record_images_record_id'), table_name='record_images')
    op.drop_table('record_images')
