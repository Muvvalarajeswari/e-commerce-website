import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Clock, History, LogIn, MessageSquarePlus, RefreshCw } from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import ChatWindow from '../components/chat/ChatWindow';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ErrorMessage from '../components/common/ErrorMessage';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import {
  checkBackendHealth,
  getChatHistory,
  sendChatMessage,
} from '../services/chatService';
import { formatDateTime } from '../utils/formatters';

const QUICK_PROMPTS = [
  'Show my latest order status',
  'List available smartphones and their prices',
  'What is your return and refund policy?',
  'Explain warranty and exchange coverage',
];

export default function Chat() {
  const { isCustomer } = useAuth();
  const location = useLocation();

  const [productId, setProductId] = useState(location.state?.productId || '');
  const [messages, setMessages] = useState([]);
  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [backendOnline, setBackendOnline] = useState(true);
  const [showHistoryMobile, setShowHistoryMobile] = useState(false);

  const loadHealth = useCallback(async () => {
    try {
      const res = await checkBackendHealth();
      setBackendOnline(res?.status === 'healthy');
    } catch {
      setBackendOnline(false);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    if (!isCustomer) return;
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const data = await getChatHistory({ limit: 30, offset: 0 });
      const chats = data?.chats || [];
      setHistoryItems(chats);

      // Populate initial thread chronologically if empty
      setMessages((prev) => {
        if (prev.length > 0 || chats.length === 0) return prev;
        const chronological = [...chats].reverse();
        return chronological.flatMap((item) => [
          {
            id: `hist-u-${item.id}`,
            sender: 'user',
            content: item.question,
            timestamp: item.created_at,
          },
          {
            id: `hist-a-${item.id}`,
            sender: 'assistant',
            content: item.answer,
            sources: item.sources || [],
            timestamp: item.created_at,
          },
        ]);
      });
    } catch (err) {
      setHistoryError(extractApiError(err, 'Unable to load chat history.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    loadHealth();
  }, [loadHealth]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    if (location.state?.productId) {
      setProductId(location.state.productId);
    }
  }, [location.state]);

  const handleSendMessage = async (questionText) => {
    if (!isCustomer) return;
    setChatError('');

    const userMsg = {
      id: `u-${Date.now()}`,
      sender: 'user',
      content: questionText,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await sendChatMessage({
        question: questionText,
        product_id: productId || null,
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        sender: 'assistant',
        content: res.answer,
        sources: res.sources || [],
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      loadHistory();
    } catch (err) {
      setChatError(extractApiError(err, 'Unable to get a response from the assistant.'));
    } finally {
      setSending(false);
    }
  };

  const handleSelectHistoryItem = (item) => {
    setMessages([
      {
        id: `sel-u-${item.id}`,
        sender: 'user',
        content: item.question,
        timestamp: item.created_at,
      },
      {
        id: `sel-a-${item.id}`,
        sender: 'assistant',
        content: item.answer,
        sources: item.sources || [],
        timestamp: item.created_at,
      },
    ]);
    setShowHistoryMobile(false);
  };

  const handleNewConversation = () => {
    setMessages([]);
    setChatError('');
    setShowHistoryMobile(false);
  };

  return (
    <PageLayout
      title="Chat Support"
      subtitle="Ask about orders, products, pricing, stock, warranty, returns, and refunds"
      statusBadge={{
        status: backendOnline ? 'online' : 'failed',
        label: backendOnline ? 'Assistant Online' : 'API Unreachable',
      }}
      fullHeight
      actions={
        isCustomer && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHistoryMobile((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-[#263445] hover:bg-slate-50 xl:hidden"
            >
              <History className="h-3.5 w-3.5 text-[#087E8B]" />
              History ({historyItems.length})
            </button>
            <button
              type="button"
              onClick={handleNewConversation}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087E8B] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#066974]"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
              New Chat
            </button>
          </div>
        )
      }
    >
      {!isCustomer ? (
        <div className="mx-auto mt-8 max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <h2 className="text-lg font-semibold text-[#0B3558]">
            Customer Sign-In Required
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            The AI support assistant accesses your authenticated customer orders and chat
            history. Please sign in with a customer account to start chatting.
          </p>
          <Link
            to="/login"
            state={{ mode: 'customer' }}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#066974]"
          >
            <LogIn className="h-4 w-4" />
            Sign In as Customer
          </Link>
        </div>
      ) : (
        <div className="grid h-[calc(100vh-140px)] min-h-[520px] grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Chat History Panel */}
          <aside
            className={`${
              showHistoryMobile ? 'block' : 'hidden'
            } flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card xl:col-span-4 xl:flex`}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-[#087E8B]" />
                <h2 className="text-sm font-semibold text-[#0B3558]">Chat History</h2>
              </div>
              <button
                type="button"
                onClick={loadHistory}
                disabled={historyLoading}
                className="rounded-md p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-[#0B3558]"
                aria-label="Refresh chat history"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${historyLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {historyError && (
                <ErrorMessage
                  message={historyError}
                  onRetry={loadHistory}
                  className="mb-3"
                />
              )}

              {historyLoading && historyItems.length === 0 ? (
                <div className="flex justify-center py-8">
                  <LoadingSpinner size="sm" label="Loading history..." />
                </div>
              ) : historyItems.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No previous conversations yet. Ask your first question!
                </p>
              ) : (
                <ul className="space-y-2">
                  {historyItems.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectHistoryItem(item)}
                        className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] p-3 text-left transition hover:border-[#087E8B] hover:bg-white"
                      >
                        <p className="line-clamp-2 text-xs font-semibold text-[#0B3558]">
                          {item.question}
                        </p>
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-600">
                          {item.answer}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDateTime(item.created_at)}
                          </span>
                          {item.sources?.length > 0 && (
                            <span className="rounded bg-[#087E8B]/10 px-1.5 py-0.5 font-medium text-[#087E8B]">
                              {item.sources.length} source{item.sources.length > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>

          {/* Main Chat Conversation Window */}
          <section className="h-full overflow-hidden xl:col-span-8">
            <ChatWindow
              title="ShopAssist AI Support"
              subtitle="Live order tracking, product catalogue & RAG policy assistant"
              isOnline={backendOnline}
              messages={messages}
              sending={sending}
              error={chatError}
              onDismissError={() => setChatError('')}
              onSendMessage={handleSendMessage}
              quickPrompts={QUICK_PROMPTS}
              productId={productId}
              onClearProductId={() => setProductId('')}
            />
          </section>
        </div>
      )}
    </PageLayout>
  );
}
