"""claim handover confirmations, event history and messages

Revision ID: 0004
Revises: 0003
"""
import sqlalchemy as sa
from alembic import op

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    for col in ('handed_over_at', 'received_at', 'disputed_at'):
        op.add_column('claims', sa.Column(col, sa.DateTime(timezone=True), nullable=True))
    op.add_column('claims', sa.Column('dispute_note', sa.Text(), nullable=True))
    op.create_table('claim_events',
                    sa.Column('id', sa.Uuid(), nullable=False),
                    sa.Column('claim_id', sa.Uuid(), nullable=False),
                    sa.Column('actor_user_id', sa.Uuid(), nullable=True),
                    sa.Column('actor_role', sa.String(length=16), nullable=False),
                    sa.Column('event', sa.String(length=40), nullable=False),
                    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
                    sa.ForeignKeyConstraint(['claim_id'], ['claims.id'], ondelete='CASCADE'),
                    sa.ForeignKeyConstraint(['actor_user_id'], ['users.id'], ondelete='SET NULL'),
                    sa.PrimaryKeyConstraint('id'))
    op.create_index('ix_claim_events_claim_id', 'claim_events', ['claim_id'])
    op.create_table('claim_messages',
                    sa.Column('id', sa.Uuid(), nullable=False),
                    sa.Column('claim_id', sa.Uuid(), nullable=False),
                    sa.Column('sender_user_id', sa.Uuid(), nullable=False),
                    sa.Column('body', sa.Text(), nullable=False),
                    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
                    sa.Column('read_at', sa.DateTime(timezone=True), nullable=True),
                    sa.ForeignKeyConstraint(['claim_id'], ['claims.id'], ondelete='CASCADE'),
                    sa.ForeignKeyConstraint(['sender_user_id'], ['users.id'], ondelete='CASCADE'),
                    sa.PrimaryKeyConstraint('id'))
    op.create_index('ix_claim_messages_claim_id', 'claim_messages', ['claim_id'])


def downgrade() -> None:
    op.drop_table('claim_messages')
    op.drop_table('claim_events')
    for col in ('dispute_note', 'disputed_at', 'received_at', 'handed_over_at'):
        op.drop_column('claims', col)
