import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL(".", import.meta.url));
const port = Number(process.env.PORT || 3000);
const mime = { ".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".svg":"image/svg+xml", ".png":"image/png", ".ico":"image/x-icon" };

function json(res, status, data) {
  res.writeHead(status, { "Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store" });
  res.end(JSON.stringify(data));
}
async function body(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1_000_000) throw new Error("Request is too large.");
  }
  return raw ? JSON.parse(raw) : {};
}
function apiHeaders() {
  if (!process.env.OPENAI_API_KEY) throw new Error("AI service is not configured. Add OPENAI_API_KEY to the server environment.");
  return { "Authorization":`Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type":"application/json" };
}
async function openai(path, payload) {
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/,"");
  const response = await fetch(base + path, { method:"POST", headers:apiHeaders(), body:JSON.stringify(payload) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message || `AI provider returned HTTP ${response.status}`);
  return data;
}
const systemByLang = {
  tg:"Ту ёвари зеҳни сунъии AI TAJIKI ҳастӣ. Ба забони тоҷикӣ равшан, муфид ва боэҳтиром ҷавоб деҳ.",
  ru:"Ты — полезный и точный ИИ-помощник AI TAJIKI. Отвечай ясно и уважительно.",
  en:"You are AI TAJIKI, a helpful and accurate AI assistant. Be clear, useful, and respectful."
};
async function chatCompletion(prompt, lang, systemExtra = "") {
  const data = await openai("/chat/completions", {
    model:process.env.OPENAI_CHAT_MODEL || "gpt-4o-mini",
    messages:[
      { role:"system", content:(systemByLang[lang] || systemByLang.tg) + " " + systemExtra },
      { role:"user", content:prompt }
    ],
    temperature:0.7
  });
  return data.choices?.[0]?.message?.content || "";
}
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (req.method === "GET" && url.pathname === "/api/health") {
      return json(res, 200, { ok:true, configured:Boolean(process.env.OPENAI_API_KEY), videoConfigured:Boolean(process.env.VIDEO_API_URL && process.env.VIDEO_API_KEY) });
    }
    if (req.method === "POST" && url.pathname.startsWith("/api/")) {
      const input = await body(req);
      const lang = ["tg","ru","en"].includes(input.lang) ? input.lang : "tg";
      if (url.pathname === "/api/chat") {
        if (!String(input.message || "").trim()) return json(res, 400, { error:"Please enter a message." });
        const reply = await chatCompletion(String(input.message).slice(0,12000), lang);
        return json(res, 200, { reply });
      }
      if (url.pathname === "/api/translate") {
        const text = String(input.text || "").trim();
        if (!text) return json(res, 400, { error:"Enter text to translate." });
        const names = { tg:"Tajik", ru:"Russian", en:"English" };
        const target = names[input.target] || "Tajik";
        const result = await chatCompletion(text, lang, `Translate the user's text into ${target}. Return only the translation, preserving meaning and tone.`);
        return json(res, 200, { result });
      }
      if (url.pathname === "/api/write" || url.pathname === "/api/prompt") {
        const task = String(input.prompt || "").trim();
        if (!task) return json(res, 400, { error:"Describe what you want to create." });
        const instruction = url.pathname === "/api/prompt"
          ? "Create a detailed, professional, ready-to-use generative AI prompt. Include subject, style, composition, lighting, camera, mood and useful constraints. Return only the prompt."
          : "Act as a professional writer. Create polished, original content based on the request. Match the requested format and language.";
        const result = await chatCompletion(task, lang, instruction);
        return json(res, 200, { result });
      }
      if (url.pathname === "/api/image") {
        const prompt = String(input.prompt || "").trim();
        if (!prompt) return json(res, 400, { error:"Describe the image you want to create." });
        const data = { data: [{ url: "https://image.pollinations.ai/prompt/" + encodeURIComponent(prompt) + "?width=1024&height=1024&nologo=true&seed=" + Date.now() }] }; if (false) await ai("/images/generations", {
          model:process.env.OPENAI_IMAGE_MODEL || "gpt-image-1",
          prompt:prompt.slice(0,4000),
          size:"1024x1024"
        });
        const item = data.data?.[0];
        if (!item) throw new Error("The image provider returned no image.");
        return json(res, 200, { url:item.url || null, b64_json:item.b64_json || null });
      }
      if (url.pathname === "/api/voice") {
        const text = String(input.text || "").trim();
        if (!text) return json(res, 400, { error:"Enter text to speak." });
        const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/,"");
        const response = await fetch(base + "/audio/speech", {
          method:"POST", headers:apiHeaders(),
          body:JSON.stringify({ model:process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts", voice:process.env.OPENAI_TTS_VOICE || "alloy", input:text.slice(0,4000), response_format:"mp3" })
        });
        if (!response.ok) {
          const err = await response.json().catch(() => ({}));
          throw new Error(err.error?.message || `Voice provider returned HTTP ${response.status}`);
        }
        const audio = Buffer.from(await response.arrayBuffer());
        res.writeHead(200, { "Content-Type":"audio/mpeg", "Content-Length":audio.length, "Cache-Control":"no-store" });
        return res.end(audio);
      }
      if (url.pathname === "/api/video") {
        const prompt = String(input.prompt || "").trim();
        if (!prompt) return json(res, 400, { error:"Describe the video you want to create." });
        if (!process.env.VIDEO_API_URL || !process.env.VIDEO_API_KEY) return json(res, 503, { error:"Video generation is not configured yet. Add your provider endpoint and API key to the server environment." });
        const headerName = process.env.VIDEO_API_KEY_HEADER || "Authorization";
        const prefix = process.env.VIDEO_API_KEY_PREFIX ?? "Bearer ";
        const response = await fetch(process.env.VIDEO_API_URL, {
          method:"POST", headers:{ "Content-Type":"application/json", [headerName]:prefix + process.env.VIDEO_API_KEY },
          body:JSON.stringify({ prompt:prompt.slice(0,4000) })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error?.message || data.error || `Video provider returned HTTP ${response.status}`);
        const videoUrl = data.url || data.video_url || data.output?.url;
        if (!videoUrl) throw new Error("Video provider response did not contain a url or video_url. Adapt the server video connector to your provider's response format.");
        return json(res, 200, { url:videoUrl, status:data.status || "completed" });
      }
      return json(res, 404, { error:"Unknown API endpoint." });
    }
    if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error:"Method not allowed." });
    const requested = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    const path = normalize(join(root, "public", requested));
    if (!path.startsWith(join(root, "public"))) return json(res, 403, { error:"Forbidden." });
    const content = await readFile(path);
    res.writeHead(200, { "Content-Type":mime[extname(path)] || "application/octet-stream", "X-Content-Type-Options":"nosniff", "Referrer-Policy":"strict-origin-when-cross-origin" });
    return req.method === "HEAD" ? res.end() : res.end(content);
  } catch (error) {
    const message = error.message || "Unexpected server error.";
    const status = message.includes("not configured") ? 503 : 500;
    return json(res, status, { error:message });
  }
});
server.listen(port, () => console.log(`AI TAJIKI is running at http://localhost:${port}`));
