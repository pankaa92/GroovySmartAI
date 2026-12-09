import { useState } from 'react';
import { Bot, Send, Shield, Sparkles } from 'lucide-react';
import { useFinance } from '../contexts/FinanceContext';
import {
  localFinanceAssistant,
  optionalExternalAIAdapter,
  type AssistantResponse,
} from '../services/financeAssistantService';

interface ChatTurn {
  id: string;
  question: string;
  response: AssistantResponse;
}

const SUGGESTED_QUESTIONS = [
  'How much did I spend this month?',
  'What is my highest spending category?',
  'How much did I save this month?',
  'Which budget is almost exhausted?',
  'What are my upcoming bills?',
  'How much did I spend on food?',
  'Compare this month with last month.',
  'Show my recurring expenses.',
  'How much more can I save if I reduce shopping expenses?',
];

export function AssistantPage() {
  const { accounts, categories, transactions, budgets, savingsGoals, recurringPayments, profile } =
    useFinance();

  const [input, setInput] = useState('');
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [busy, setBusy] = useState(false);

  const currency = profile?.currency || 'INR';
  const numberFormat = profile?.numberFormat || 'en-IN';

  const askQuestion = async (question: string) => {
    const q = question.trim();
    if (!q) return;
    setBusy(true);
    try {
      const response = await localFinanceAssistant.ask(q, {
        currency,
        numberFormat,
        accounts,
        categories,
        transactions,
        budgets,
        savingsGoals,
        recurringPayments,
      });
      setTurns((prev) => [...prev, { id: `${Date.now()}`, question: q, response }]);
      setInput('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Neon Violet Identity Header */}
      <div className="gs-card rounded-2xl p-4 sm:p-6 bg-gradient-to-br from-violet-50 via-white to-indigo-50/60 dark:from-[#21184F]/95 dark:via-[#151D3D]/95 dark:to-[#13173D]/95 border-[#635BFF]/25 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-[#635BFF] to-[#A78BFA] text-white flex items-center justify-center shadow-lg shadow-[#635BFF]/30 shrink-0">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-[#F5F7FF]">
                AI Finance Assistant
              </h2>
              <p className="text-xs text-slate-600 dark:text-[#9AA9C8]">
                Powered by the free Local Rule Engine — answers computed directly from your Firestore ledger.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#635BFF]/30 bg-[#635BFF]/10 px-3 py-1.5 text-xs font-semibold text-[#635BFF] dark:text-[#C4B5FD] self-start sm:self-auto shrink-0">
            External Cloud AI: {optionalExternalAIAdapter.enabled ? 'Enabled' : 'Disabled (₹0 Mode)'}
          </span>
        </div>
      </div>

      {/* Safety Notice */}
      <div className="rounded-2xl border border-[#635BFF]/25 bg-[#635BFF]/5 dark:bg-[#635BFF]/10 p-4 flex items-start gap-3 text-xs text-indigo-950 dark:text-[#C4B5FD]">
        <Shield className="h-4 w-4 text-[#635BFF] dark:text-[#A78BFA] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          All answers are calculated deterministically inside your browser from your verified transactions, budgets, and bills. No financial data leaves your session to paid LLM APIs. GroovySmart AI is not a certified financial advisor and never initiates payments or asks for banking credentials.
        </p>
      </div>

      {/* Suggested Questions */}
      <div className="gs-card rounded-2xl p-4 sm:p-5 min-w-0">
        <p className="text-xs font-semibold text-slate-600 dark:text-[#9AA9C8] mb-3">
          Try asking one of these questions:
        </p>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => askQuestion(q)}
              className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-[#F5F7FF] hover:border-[#635BFF] hover:bg-[#635BFF]/10 hover:text-[#635BFF] dark:hover:text-[#C4B5FD] transition-colors text-left"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation Feed */}
      <div className="space-y-4">
        {turns.length === 0 ? (
          <div className="gs-card rounded-2xl border border-dashed border-[#635BFF]/30 p-6 sm:p-10 text-center">
            <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-[#635BFF]/15 text-[#635BFF] dark:text-[#A78BFA] flex items-center justify-center">
              <Bot className="h-6 w-6" />
            </div>
            <p className="font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
              Ask a question about your finances
            </p>
            <p className="text-xs text-slate-500 dark:text-[#9AA9C8] mt-1">
              Click any prompt above or type your own question below.
            </p>
          </div>
        ) : (
          turns.map((t) => (
            <div key={t.id} className="space-y-3">
              <div className="flex justify-end">
                <div className="rounded-2xl bg-gradient-to-r from-[#635BFF] to-[#8B5CF6] text-white px-4 py-2.5 text-sm font-medium shadow-lg shadow-[#635BFF]/20 max-w-lg">
                  {t.question}
                </div>
              </div>
              <div className="gs-card rounded-2xl border-[#635BFF]/25 p-4 sm:p-5 space-y-3 min-w-0">
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-lg bg-[#635BFF]/15 text-[#635BFF] dark:text-[#A78BFA] flex items-center justify-center shrink-0 mt-0.5">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <p className="text-sm text-slate-900 dark:text-[#F5F7FF] leading-relaxed">
                    {t.response.answer}
                  </p>
                </div>
                {t.response.highlights.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    {t.response.highlights.map((h) => (
                      <div
                        key={h.label}
                        className="rounded-xl border border-slate-200 dark:border-[#635BFF]/20 bg-slate-50 dark:bg-[#0D1530]/80 p-3"
                      >
                        <p className="text-[11px] text-slate-500 dark:text-[#9AA9C8]">{h.label}</p>
                        <p className="font-mono text-sm font-bold text-slate-900 dark:text-[#F5F7FF] tabular-nums mt-0.5">
                          {h.value}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
                <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap justify-between gap-2 text-[11px] text-slate-500 dark:text-[#9AA9C8]">
                  <span>Time Period: {t.response.timePeriod}</span>
                  <span>{t.response.disclaimer}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askQuestion(input);
        }}
        className="flex gap-2 sm:gap-2.5 min-w-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about spending, budgets, bills, savings..."
          className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 sm:px-4 py-3 text-sm text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#9AA9C8]/60 focus:outline-none focus:ring-2 focus:ring-[#635BFF]/50 focus:border-[#635BFF]"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="inline-flex items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-[#635BFF] to-[#8B5CF6] px-3.5 sm:px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#635BFF]/25 hover:opacity-95 disabled:opacity-50 transition-opacity shrink-0"
        >
          <Send className="h-4 w-4" />
          <span>Ask</span>
        </button>
      </form>
    </div>
  );
}
