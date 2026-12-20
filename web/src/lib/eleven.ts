const API = "https://api.elevenlabs.io";

function key() {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) throw new Error("ELEVENLABS_API_KEY not set");
  return k;
}

/** TTS for a deck card (multilingual v2, the same voices the episode drill uses). */
export async function tts(text: string, voiceId: string, languageCode: string): Promise<Buffer> {
  const r = await fetch(`${API}/v1/text-to-speech/${voiceId}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": key(), "Content-Type": "application/json" },
    body: JSON.stringify({ text, model_id: "eleven_multilingual_v2", language_code: languageCode }),
  });
  if (!r.ok) throw new Error(`ElevenLabs TTS ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return Buffer.from(await r.arrayBuffer());
}

/** A WebRTC conversation token for a learner's partner agent (agents are private: enable_auth). */
export async function conversationToken(agentId: string): Promise<string> {
  const r = await fetch(`${API}/v1/convai/conversation/token?agent_id=${agentId}`, { headers: { "xi-api-key": key() } });
  if (!r.ok) throw new Error(`ElevenLabs token ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).token as string;
}

export type ConvTurn = { role: "user" | "agent"; message: string | null; time_in_call_secs?: number };

export async function getConversation(id: string): Promise<{ status: string; agentId: string; transcript: ConvTurn[]; duration: number }> {
  const r = await fetch(`${API}/v1/convai/conversations/${encodeURIComponent(id)}`, { headers: { "xi-api-key": key() } });
  if (!r.ok) throw new Error(`ElevenLabs conversation ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return { status: j.status, agentId: j.agent_id, transcript: (j.transcript ?? []) as ConvTurn[], duration: j.metadata?.call_duration_secs ?? 0 };
}
