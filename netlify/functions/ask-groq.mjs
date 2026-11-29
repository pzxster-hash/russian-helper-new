export default async (req) => {
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
  if (req.method !== "POST") return new Response(JSON.stringify({error:"Метод не поддерживается"}), {status:405, headers});
  try {
    const key = process.env.GROQ_API_KEY;
    if (!key) return new Response(JSON.stringify({error:"В Netlify не задана переменная GROQ_API_KEY", code:"config"}), {status:500, headers});
    const body = await req.json();
    if (typeof body.prompt !== "string" || !body.prompt.trim() || body.prompt.length > 30000)
      return new Response(JSON.stringify({error:"Пустой или слишком длинный запрос", code:"prompt_too_large"}), {status:400, headers});
    const images = Array.isArray(body.images) ? body.images.slice(0,4) : [];
    const hasImages = images.some(im => im && /^image\/(jpeg|png|webp)$/.test(im.mimeType || "") && typeof im.data === "string");
    // GPT-OSS-120B handles text; Llama 4 Scout handles image input on Groq.
    const model = hasImages ? "meta-llama/llama-4-scout-17b-16e-instruct" : "openai/gpt-oss-120b";
    const content = [{type:"text", text:body.prompt}];
    for (const im of images) {
      if (!im || !/^image\/(jpeg|png|webp)$/.test(im.mimeType || "") || typeof im.data !== "string") continue;
      content.push({type:"image_url", image_url:{url:`data:${im.mimeType};base64,${im.data}`}});
    }
    const payload = {model, messages:[{role:"user", content:hasImages ? content : body.prompt}], temperature: body.json ? 0.2 : 0.4};
    if (body.json) payload.response_format = {type:"json_object"};
    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method:"POST", headers:{Authorization:`Bearer ${key}`, "Content-Type":"application/json"}, body:JSON.stringify(payload)
    });
    const result = await upstream.json().catch(()=>({}));
    if (!upstream.ok) {
      const msg = result?.error?.message || `Groq API вернул HTTP ${upstream.status}`;
      const status = upstream.status === 429 ? 429 : upstream.status === 400 ? 400 : 502;
      return new Response(JSON.stringify({error:msg, code:upstream.status===429?"rate_limited":"upstream_error"}), {status, headers});
    }
    const answer = result?.choices?.[0]?.message?.content;
    const text = typeof answer === "string" ? answer : Array.isArray(answer) ? answer.map(x=>x?.text||"").join("") : "";
    if (!text) return new Response(JSON.stringify({error:"Groq не вернул текст ответа", code:"empty_completion"}), {status:502, headers});
    return new Response(JSON.stringify({text}), {status:200, headers});
  } catch (e) {
    return new Response(JSON.stringify({error:"Ошибка обработки запроса: "+(e?.message||"неизвестно"), code:"upstream_error"}), {status:500, headers});
  }
};
