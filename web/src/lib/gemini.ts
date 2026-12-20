const API = "https://generativelanguage.googleapis.com/v1beta";
const MODELS = ["gemini-pro-latest", "gemini-3.1-pro-preview", "gemini-flash-latest"];
const FAST = ["gemini-flash-latest", "gemini-pro-latest"];

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

/** JSON out of Gemini, trying models in order. `fast` prefers Flash (lookups), default prefers Pro (reviews). */
export async function geminiJson<T>(prompt: string, opts: { audio?: { data: Buffer; mime: string }; fast?: boolean } = {}): Promise<{ out: T; model: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY not set");
  const parts: Part[] = [];
  if (opts.audio) parts.push({ inline_data: { mime_type: opts.audio.mime, data: opts.audio.data.toString("base64") } });
  parts.push({ text: prompt });
  let last = "";
  for (const model of opts.fast ? FAST : MODELS) {
    const r = await fetch(`${API}/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: "application/json", temperature: 0.3 } }),
    });
    if (r.ok) {
      const j = await r.json();
      const txt: string = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
      try {
        return { out: JSON.parse(txt) as T, model };
      } catch {
        last = `${model}: bad JSON`;
        continue;
      }
    }
    last = `${model}: ${r.status} ${(await r.text()).slice(0, 200)}`;
  }
  throw new Error("Gemini failed: " + last);
}
