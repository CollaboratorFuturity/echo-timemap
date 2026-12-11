"""stories

Curated stories: places chosen and ordered by hand, each stop with a note. Seeded from
app/seed_data/stories.json on startup when the table is empty.

Revision ID: f1b6c8e2a453
Revises: d5a3f7c91e62
Create Date: 2026-12-11 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = 'f1b6c8e2a453'
down_revision: Union[str, None] = 'd5a3f7c91e62'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('stories',
    sa.Column('id', sa.String(length=40), nullable=False),
    sa.Column('title', sa.String(length=200), nullable=False),
    sa.Column('intro', sa.Text(), nullable=False),
    sa.Column('seq', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_stories_seq'), 'stories', ['seq'], unique=False)
    op.create_table('story_stops',
    sa.Column('story_id', sa.String(length=40), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('record_id', sa.String(length=60), nullable=False),
    sa.Column('year', sa.Integer(), nullable=True),
    sa.Column('note', sa.Text(), nullable=False),
    sa.ForeignKeyConstraint(['story_id'], ['stories.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['record_id'], ['records.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('story_id', 'position')
    )
    op.create_index(op.f('ix_story_stops_record_id'), 'story_stops', ['record_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_story_stops_record_id'), table_name='story_stops')
    op.drop_table('story_stops')
    op.drop_index(op.f('ix_stories_seq'), table_name='stories')
    op.drop_table('stories')
