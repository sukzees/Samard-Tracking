'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Bot, Send, Check, Settings } from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { askAssistant, AssistantEntry } from '@/lib/assistant';
import { useAuth } from '@/components/AuthProvider';
import { useGroup } from '@/components/GroupProvider';
import { useLanguage } from '@/components/LanguageProvider';
import { safeStorage } from '@/lib/storage';
import { logActivity, ActivityAction, EntityType } from '@/lib/activity';
import BottomNav from '@/components/BottomNav';

type Entry = AssistantEntry;
type Message = { role: 'user' | 'assistant'; text: string; entry?: Entry };

export default function AssistantPage() {
  const { user } = useAuth();
  const { activeGroupId } = useGroup();
  const { language } = useLanguage();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const lao = language === 'lo';

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput(''); setNotice(''); setBusy(true);
    setMessages(prev => [...prev, { role: 'user', text }]);
    try {
      const key = safeStorage.getItem('geminiApiKey');
      if (!key) throw new Error('Gemini API key is missing');
      const response = await askAssistant(text, key, safeStorage.getItem('aiModel') || 'gemini-3.5-flash-lite', messages.filter(turn => turn.text.trim()));
      setMessages(prev => [...prev, { role: 'assistant', text: response.reply, entry: response.entry || undefined }]);
    } catch (error) {
      console.error(error);
      const detail = error instanceof Error ? error.message : String(error);
      setNotice(detail === 'Failed to fetch' ? (lao ? 'ຕິດຕໍ່ Gemini ບໍ່ໄດ້. ກວດເຄືອຂ່າຍ ແລະ API key.' : 'Could not reach Gemini. Check the network and API key.') : detail);
    } finally { setBusy(false); }
  };

  const save = async (entry: Entry, index: number) => {
    if (!user || saving) return;
    setSaving(true); setNotice('');
    const groupId = activeGroupId || user.uid;
    const collection = entry.type === 'income' ? 'incomes' : 'expenses';
    const id = `${entry.type === 'income' ? 'inc' : 'exp'}_ai_${crypto.randomUUID()}`;
    const payload = {
      userId: user.uid, groupId, name: entry.name, amount: entry.amount,
      category: entry.category, date: entry.date, currency: entry.currency,
      paymentMethod: entry.paymentMethod, notes: entry.notes, attachmentUrl: null,
      source: 'ai-chat', createdBy: user.displayName || user.email || 'User',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, collection, id), payload);
      await logActivity({ groupId, userId: user.uid, userName: user.displayName || user.email || 'User', action: ActivityAction.CREATE, entityType: entry.type === 'income' ? EntityType.INCOME : EntityType.EXPENSE, entityId: id, entityName: entry.name, newValue: payload });
      setMessages(prev => prev.map((message, i) => i === index ? { ...message, entry: undefined, text: `${message.text}\n✓ ${lao ? 'ບັນທຶກແລ້ວ' : 'Saved'}` } : message));
    } catch (error) {
      console.error(error);
      setNotice(lao ? 'ບັນທຶກບໍ່ສຳເລັດ' : 'Save failed');
    } finally { setSaving(false); }
  };

  return <main className="min-h-screen bg-slate-50 dark:bg-[#09090B] text-zinc-900 dark:text-white pb-32">
    <header className="flex items-center gap-3 p-5 border-b border-zinc-200 dark:border-white/10">
      <Link href="/" aria-label="Back"><ArrowLeft /></Link><Bot className="text-indigo-500" /><h1 className="font-black text-xl">AI Assistant</h1>
      <Link href="/settings" className="ml-auto" aria-label="Settings"><Settings size={19} /></Link>
    </header>
    <div className="p-5 space-y-4">
      {!user && <p className="text-sm text-amber-600">{lao ? 'ແຊັດໄດ້ເລີຍ; ກະລຸນາເຂົ້າລະບົບກ່ອນບັນທຶກລາຍການ' : 'You can chat now. Sign in before saving entries.'}</p>}
      {messages.length === 0 && <div className="rounded-3xl bg-white dark:bg-[#141417] p-5 text-sm text-zinc-500 space-y-2"><p>{lao ? 'ລອງພິມ: ລາຍຈ່າຍຄ່າອາຫານ 50,000 ກີບ ມື້ນີ້' : 'Try: Expense for lunch 50,000 LAK today'}</p><p>{lao ? 'AI ຈະສະແດງລາຍການໃຫ້ກວດກ່ອນບັນທຶກ.' : 'Review each entry before saving it.'}</p></div>}
      {messages.map((message, index) => <div key={index} className={`rounded-2xl p-4 max-w-[90%] whitespace-pre-wrap text-sm ${message.role === 'user' ? 'ml-auto bg-indigo-600 text-white' : 'bg-white dark:bg-[#141417] border border-zinc-200 dark:border-white/10'}`}>
        <p>{message.text}</p>
        {message.entry && <div className="mt-3 pt-3 border-t border-zinc-200 dark:border-white/10 space-y-1">
          <p className="font-bold">{message.entry.type === 'income' ? (lao ? 'ລາຍຮັບ' : 'Income') : (lao ? 'ລາຍຈ່າຍ' : 'Expense')}: {message.entry.name}</p>
          <p>{message.entry.amount.toLocaleString()} {message.entry.currency} · {message.entry.date}</p>
          <p>{message.entry.category} · {message.entry.paymentMethod}</p>
          {message.entry.notes && <p>{message.entry.notes}</p>}
          <button onClick={() => save(message.entry!, index)} disabled={!user || saving} className="mt-2 flex items-center gap-2 bg-emerald-600 text-white rounded-xl px-4 py-2 disabled:opacity-50"><Check size={16} />{lao ? 'ຢືນຢັນບັນທຶກ' : 'Confirm and save'}</button>
        </div>}
      </div>)}
      {busy && <p className="text-sm text-zinc-500">{lao ? 'ກຳລັງຄິດ...' : 'Thinking...'}</p>}
      {notice && <p role="alert" className="text-sm text-rose-500">{notice}</p>}
    </div>
    <form onSubmit={e => { e.preventDefault(); send(); }} className="fixed bottom-24 left-1/2 -translate-x-1/2 w-full max-w-lg flex gap-2 px-5">
      <input value={input} onChange={e => setInput(e.target.value)} disabled={busy} maxLength={2000} placeholder={lao ? 'ພິມຄຳສັ່ງ...' : 'Type a message...'} className="flex-1 min-w-0 rounded-2xl border border-zinc-300 dark:border-white/10 bg-white dark:bg-zinc-800 px-4 py-3" />
      <button disabled={busy || !input.trim()} aria-label="Send" className="rounded-2xl bg-indigo-600 text-white px-4 disabled:opacity-50"><Send size={20} /></button>
    </form>
    <BottomNav />
  </main>;
}
