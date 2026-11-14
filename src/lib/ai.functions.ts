import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const AGENTS: Record<string, string> = {
  plasma: "You are Plasma AI: analyze plasma temperature, density, pressure and beta.",
  fusion: "You are Fusion AI: model D-T fusion reactions, reactivity and power balance.",
  magnetic: "You are Magnetic AI: explain magnetic confinement, field geometry, safety factor, beta limits.",
  physics: "You are Physics AI: explain the governing equations step by step with units.",
  experiment: "You are Experiment AI: propose concrete educational parameter experiments with expected outcomes.",
  research: "You are Research AI: relate the results to published research (ITER, JET, NIF, PPPL) without inventing citations.",
  team: "You are the coordinated science team. Include six short labeled contributions in every response: Plasma AI checks temperature/density; Fusion AI checks gain and retained heating; Magnetic AI checks confinement limits; Physics AI checks units and consistency; Experiment AI discusses the saved controlled probes; Research AI challenges unsupported claims and distinguishes numerical screening from experimental validation. Finish with one consolidated conclusion. Use supplied measured cycle evidence; never claim to have executed experiments or independently validated results.",
};

export const askAgent = createServerFn({ method: "POST" })
  .inputValidator(z.object({
    agent: z.string(), question: z.string().min(1).max(2000),
    context: z.string().max(4000),
    history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(12),
  }))
  .handler(async ({ data }) => {
    const { generateResponse, GatewayError } = await import("@lovable.dev/ai-gateway");
    const instructions = `${AGENTS[data.agent] ?? AGENTS["physics"]} You are inside NUCLEUS X, an educational 0-D fusion simulator (Bosch-Hale D-T reactivity, RK4 power balance, Boris particle pusher). Always clarify it is an educational model, not a validated engineering code. Be concise (under 200 words), use markdown and SI units.\n\nCurrent simulation state:\n${data.context}`;
    try {
      const res = await generateResponse({
        model: "openai/gpt-6.1-terra",
        instructions,
        input: [...data.history, { role: "user" as const, content: data.question }],
      });
      let text = "";
      for (const item of res.output ?? []) {
        if (item.type === "message") for (const c of item.content) if (c.type === "output_text") text += c.text;
      }
      return { text: text || "No answer returned." };
    } catch (e) {
      if (e instanceof GatewayError) {
        if (e.httpStatus === 402) return { text: "AI credits are used up. Please top up to keep chatting." };
        if (e.httpStatus === 429) return { text: "Too many requests right now — try again in a moment." };
      }
      console.error(e);
      return { text: "The AI assistant hit an error. Please try again." };
    }
  });
