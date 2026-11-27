import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Banknote,
  FileText,
  LogIn,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import PageLayout from '../components/layout/PageLayout';
import ChatWindow from '../components/chat/ChatWindow';
import { useAuth } from '../context/AuthContext';
import { extractApiError } from '../services/api';
import { sendChatMessage } from '../services/chatService';
import { listProducts } from '../services/productService';

const POLICY_CATEGORIES = [
  {
    id: 'warranty',
    label: 'Warranty',
    icon: ShieldCheck,
    description:
      'Ask about manufacturer warranty duration, hardware coverage, battery terms, and exclusions.',
    prompts: [
      'What is the warranty policy and coverage period?',
      'Does warranty cover physical or liquid damage?',
      'What is the extended warranty coverage?',
    ],
  },
  {
    id: 'returns',
    label: 'Returns',
    icon: RotateCcw,
    description:
      'Check return eligibility windows, packaging rules, and conditions for delivered orders.',
    prompts: [
      'What is the return policy and return window?',
      'Which items are eligible for return?',
      'How do I raise a return request for a delivered order?',
    ],
  },
  {
    id: 'refund',
    label: 'Refunds',
    icon: Banknote,
    description:
      'Check refund processing timelines, inspection requirements, and payment refund modes.',
    prompts: [
      'What is the refund policy and timeline?',
      'When is a refund processed after a return?',
      'Are partial returns eligible for refunds?',
    ],
  },
  {
    id: 'exchange',
    label: 'Exchanges',
    icon: ArrowLeftRight,
    description:
      'Verify replacement and exchange conditions for defective or damaged deliveries.',
    prompts: [
      'What is the product exchange and replacement policy?',
      'Can I exchange a defective item instead of a refund?',
    ],
  },
];

export default function Policies() {
  const { isCustomer } = useAuth();

  const [activeCategory, setActiveCategory] = useState(POLICY_CATEGORIES[0]);
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    listProducts({ limit: 50 })
      .then((data) => {
        if (mounted) setProducts(data?.products || []);
      })
      .catch(() => {
        // Optional product dropdown; fail silently if catalogue isn't loaded
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSendPolicyQuestion = async (question) => {
    if (!isCustomer) return;
    setError('');

    const userMsg = {
      id: `pol-u-${Date.now()}`,
      sender: 'user',
      content: question,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = await sendChatMessage({
        question,
        product_id: selectedProductId || null,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `pol-a-${Date.now()}`,
          sender: 'assistant',
          content: res.answer,
          sources: res.sources || [],
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(extractApiError(err, 'Unable to retrieve policy answer.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <PageLayout
      title="Policies & RAG Answers"
      subtitle="Verify warranty, returns, refund, and exchange terms from retrieved policy documents"
    >
      {/* Policy Category Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {POLICY_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = activeCategory.id === cat.id;

          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`flex flex-col items-start rounded-xl border p-4 text-left transition shadow-card ${
                isActive
                  ? 'border-[#087E8B] bg-white ring-2 ring-[#087E8B]/15'
                  : 'border-slate-200 bg-white hover:border-[#087E8B]/40'
              }`}
            >
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                  isActive
                    ? 'bg-[#087E8B] text-white'
                    : 'bg-[#0B3558]/10 text-[#0B3558]'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <h2 className="mt-3 text-sm font-semibold text-[#0B3558]">
                {cat.label}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {cat.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* Product Context + Transparency Notice */}
      <div className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <label
            htmlFor="policy-product-select"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#0B3558]"
          >
            Scope Policy Query by Product (Optional)
          </label>
          <select
            id="policy-product-select"
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-[#F7F9FC] px-3 py-2 text-sm text-[#263445] focus:border-[#087E8B] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#087E8B]/20"
          >
            <option value="">General Store Policies (All Products)</option>
            {products.map((prod) => (
              <option key={prod.product_id} value={prod.product_id}>
                {prod.product_name} ({prod.product_id})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F7F9FC] p-3 text-xs text-[#263445] lg:col-span-7">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#087E8B]" />
          <p className="leading-relaxed">
            Answers are strictly grounded in active ingested policy documents. Source
            document titles, versions, and chunk references appear beneath every policy
            response. Sample or testing documents are automatically flagged.
          </p>
        </div>
      </div>

      {/* Policy Assistant Chat */}
      {!isCustomer ? (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <FileText className="mx-auto h-8 w-8 text-[#087E8B]" />
          <h3 className="mt-3 text-base font-semibold text-[#0B3558]">
            Sign in to Query Policy Documents
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            The backend RAG chat endpoint requires an authenticated customer session.
          </p>
          <Link
            to="/login"
            state={{ mode: 'customer' }}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#087E8B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066974]"
          >
            <LogIn className="h-4 w-4" />
            Sign In as Customer
          </Link>
        </div>
      ) : (
        <div className="mt-6 h-[560px]">
          <ChatWindow
            title={`${activeCategory.label} Policy Assistant`}
            subtitle={`Ask a ${activeCategory.label.toLowerCase()} question to retrieve verified policy chunks`}
            messages={messages}
            sending={sending}
            error={error}
            onDismissError={() => setError('')}
            onSendMessage={handleSendPolicyQuestion}
            quickPrompts={activeCategory.prompts}
            productId={selectedProductId}
            onClearProductId={() => setSelectedProductId('')}
            inputPlaceholder={`Ask about ${activeCategory.label.toLowerCase()} policy...`}
          />
        </div>
      )}
    </PageLayout>
  );
}
