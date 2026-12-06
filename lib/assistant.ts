export type AssistantEntry = { type: 'income' | 'expense'; name: string; amount: number; currency: string; date: string; category: string; paymentMethod: string; notes: string };

export async function askAssistant(message: string, apiKey: string, model: string): Promise<{ reply: string; entry: AssistantEntry | null }> {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const prompt = `You assist a Lao/English finance tracker. Today is ${today} in Asia/Bangkok. Return ONLY JSON with keys reply and entry. For a clear instruction to record one income or expense, entry has type (income/expense), name, positive numeric amount, currency (LAK/THB/USD), date (YYYY-MM-DD), category, paymentMethod (cash/bankTransfer), notes. If type or amount is unclear, entry is null and reply asks a short question in the user's language. Never invent an amount or type. Otherwise answer briefly with entry null. User: ${message}`;
  const allowed = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  const selected = allowed.includes(model) ? model : allowed[0];
  const requestModel = (name: string) => fetch(`https://generativelanguage.googleapis.com/v1beta/models/${name}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } }),
    signal: AbortSignal.timeout(30000),
  });
  let response = await requestModel(selected);
  if (response.status === 503) {
    await new Promise(resolve => setTimeout(resolve, 1200));
    response = await requestModel(selected);
    if (response.status === 503) {
      const backup = selected === allowed[0] ? allowed[1] : allowed[0];
      response = await requestModel(backup);
    }
  }
  if (!response.ok) {
    const failure = await response.json().catch(() => null);
    throw new Error(`Gemini ${response.status}: ${String(failure?.error?.message || response.statusText).slice(0, 240)}`);
  }
  const data = await response.json();
  const content = data.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || '').join('') || '';
  if (!content) throw new Error('Gemini returned an empty response.');
  let parsed;
  try { parsed = JSON.parse(content); }
  catch { throw new Error('Gemini returned an invalid response. Try another model.'); }
  const value = parsed.entry;
  let entry: AssistantEntry | null = null;
  if (value && ['income', 'expense'].includes(value.type) && String(value.name || '').trim() && Number.isFinite(Number(value.amount)) && Number(value.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(value.date || '')) && !Number.isNaN(Date.parse(value.date))) {
    entry = {
      type: value.type, name: String(value.name).trim().slice(0, 120), amount: Number(value.amount),
      currency: ['LAK', 'THB', 'USD'].includes(value.currency) ? value.currency : 'LAK', date: value.date,
      category: String(value.category || '').trim().slice(0, 80),
      paymentMethod: ['cash', 'bankTransfer'].includes(value.paymentMethod) ? value.paymentMethod : 'cash',
      notes: String(value.notes || '').trim().slice(0, 500),
    };
  }
  return { reply: String(parsed.reply || '').slice(0, 1000), entry };
}
