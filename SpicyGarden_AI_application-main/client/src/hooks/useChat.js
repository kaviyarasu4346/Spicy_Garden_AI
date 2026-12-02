import { useState, useCallback, useRef, useEffect } from 'react';
import api from '../lib/api';

export default function useChat(kioskSessionId) {
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'Hi! I\'m your AI menu assistant. Ask me for recommendations, spice levels, or dietary info!',
      timestamp: Date.now(),
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);
  const chatSessionIdRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    const handleClearChat = () => {
      chatSessionIdRef.current = null;
      setMessages([
        {
          id: 'welcome',
          role: 'assistant',
          content: 'Hi! I\'m your AI menu assistant. Ask me for recommendations, spice levels, or dietary info!',
          timestamp: Date.now(),
        },
      ]);
      if (abortRef.current) abortRef.current.abort();
    };
    window.addEventListener('spicy-garden:chat-reset', handleClearChat);
    return () => window.removeEventListener('spicy-garden:chat-reset', handleClearChat);
  }, []);

  const sendMessage = useCallback(async (text) => {
    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setIsTyping(true);

    try {
      const payload = { message: text };
      if (chatSessionIdRef.current) {
        payload.sessionId = chatSessionIdRef.current;
      }
      if (kioskSessionId) {
        payload.kioskSessionId = kioskSessionId;
      }

      const res = await api.post('/chat', payload);

      if (res.data?.sessionId) {
        chatSessionIdRef.current = res.data.sessionId;
      }

      const responseData = {};
      if (res.data?.recommendations) responseData.recommendations = res.data.recommendations;
      if (res.data?.queryContext) responseData.queryContext = res.data.queryContext;
      if (res.data?.cartAction) responseData.cartAction = res.data.cartAction;

      if (res.data?.cartAction) {
        window.dispatchEvent(new CustomEvent('spicy-garden:cart-action', { detail: res.data.cartAction }));
      }

      const assistantMsg = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: res.data?.message || 'Sorry, I couldn\'t process that. Please try again.',
        data: Object.keys(responseData).length > 0 ? responseData : undefined,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      console.error('CHAT_API_ERROR', {
        status: err.response?.status,
        response: err.response?.data,
        message: err.message,
        url: err.config?.url,
      });
      const serverMessage = err.response?.data?.error || err.response?.data?.message;
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: 'assistant',
          content: serverMessage || 'Sorry, I\'m having trouble connecting. Please try again in a moment.',
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  }, [messages, kioskSessionId]);

  const clearChat = useCallback(() => {
    const oldSessionId = chatSessionIdRef.current;
    chatSessionIdRef.current = null;
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: 'Hi! I\'m your AI menu assistant. Ask me for recommendations, spice levels, or dietary info!',
        timestamp: Date.now(),
      },
    ]);
    if (abortRef.current) abortRef.current.abort();
    if (oldSessionId) {
      api.delete(`/chat/${oldSessionId}/history`).catch(() => {});
    }
  }, []);

  return { messages, isTyping, sendMessage, clearChat, chatSessionId: chatSessionIdRef.current };
}
