import ChatSession from '../models/ChatSession.js';
import KioskSession from '../models/KioskSession.js';

export async function resetCompletedKioskSession(sessionId) {
  const kioskSession = await KioskSession.findOne({ sessionId });

  if (kioskSession) {
    kioskSession.status = 'completed';
    await kioskSession.save();
  }

  if (kioskSession) {
    const chatSession = await ChatSession.findOne({ cartId: kioskSession._id });

    if (chatSession) {
      chatSession.messages = [];
      chatSession.customerPreferences = {
        foodType: null,
        spiceLevel: null,
        budget: null,
        allergies: [],
        numberOfPeople: null,
        diabetes: null,
        mealType: null,
      };
      chatSession.conversationSummary = '';
      chatSession.conversationState = { lastIntent: null, lastItem: null, context: {} };
      chatSession.cartId = null;
      chatSession.lastActivityAt = new Date();
      chatSession.expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await chatSession.save();
    }
  }

  return { success: true };
}
