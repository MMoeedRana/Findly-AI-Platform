"""saved searches, message abuse reports, claim message blocking

Revision ID: 0005
Revises: 0004
"""
import sqlalchemy as sa
from alembic import op

revision = '0005'
down_revision = '0004'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('claims', sa.Column('messages_blocked_by', sa.Uuid(), nullable=True))
    op.create_foreign_key('fk_claims_messages_blocked_by', 'claims', 'users', ['messages_blocked_by'], ['id'], ondelete='SET NULL')
    op.create_table('saved_searches',
                    sa.Column('id', sa.Uuid(), nullable=False), sa.Column('user_id', sa.Uuid(), nullable=False),
                    sa.Column('name', sa.String(length=60), nullable=False), sa.Column('kind', sa.String(length=8), nullable=False),
                    sa.Column('q', sa.String(length=100), nullable=True), sa.Column('category_id', sa.Uuid(), nullable=True),
                    sa.Column('exclude_category_id', sa.Uuid(), nullable=True), sa.Column('color', sa.String(length=40), nullable=True),
                    sa.Column('location', sa.String(length=100), nullable=True), sa.Column('notify', sa.Boolean(), nullable=False),
                    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
                    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
                    sa.ForeignKeyConstraint(['category_id'], ['item_categories.id'], ondelete='SET NULL'),
                    sa.ForeignKeyConstraint(['exclude_category_id'], ['item_categories.id'], ondelete='SET NULL'),
                    sa.PrimaryKeyConstraint('id'))
    op.create_index('ix_saved_searches_user_id', 'saved_searches', ['user_id'])
    op.create_table('message_reports',
                    sa.Column('id', sa.Uuid(), nullable=False), sa.Column('message_id', sa.Uuid(), nullable=False),
                    sa.Column('reporter_user_id', sa.Uuid(), nullable=False), sa.Column('reason', sa.String(length=300), nullable=False),
                    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
                    sa.ForeignKeyConstraint(['message_id'], ['claim_messages.id'], ondelete='CASCADE'),
                    sa.ForeignKeyConstraint(['reporter_user_id'], ['users.id'], ondelete='CASCADE'),
                    sa.PrimaryKeyConstraint('id'))
    op.create_index('ix_message_reports_message_id', 'message_reports', ['message_id'])


def downgrade() -> None:
    op.drop_table('message_reports')
    op.drop_table('saved_searches')
    op.drop_constraint('fk_claims_messages_blocked_by', 'claims', type_='foreignkey')
    op.drop_column('claims', 'messages_blocked_by')
