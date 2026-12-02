import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const PendingChatActionSchema = new Schema({
  chatSessionId: {
    type: Schema.Types.ObjectId,
    ref: 'ChatSession',
    required: true,
  },
  kioskSessionId: {
    type: Schema.Types.ObjectId,
    ref: 'KioskSession',
    required: true,
  },
  actionType: {
    type: String,
    enum: ['addToCart', 'removeFromCart', 'updateCartQuantity', 'startCheckout'],
    required: true,
  },
  arguments: {
    type: Schema.Types.Mixed,
    required: true,
  },
  candidateItemIds: {
    type: [Schema.Types.ObjectId],
    default: [],
  },
  status: {
    type: String,
    enum: ['pending', 'processing', 'consumed', 'cancelled', 'expired'],
    default: 'pending',
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  claimedAt: { type: Date, default: null },
  consumedAt: { type: Date, default: null },
  cancelledAt: { type: Date, default: null },
}, { timestamps: true });

PendingChatActionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
PendingChatActionSchema.index({ chatSessionId: 1, status: 1, createdAt: -1 });
PendingChatActionSchema.index(
  { chatSessionId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } }
);

export default model('PendingChatAction', PendingChatActionSchema);
