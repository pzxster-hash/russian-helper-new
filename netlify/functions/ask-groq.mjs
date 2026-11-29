
export default async (req) => {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  };

  if (req.method !== "POST") {
    return new Response(JSON.stringify({
      error: "Метод не поддерживается"
    }), { status: 405, headers });
  }

  try {
    const key = process.env.GROQ_API_KEY;

    if (!key) {
      return new Response(JSON.stringify({
        error: "Не задан GROQ_API_KEY в Netlify",
        code: "config"
      }), { status: 500, headers });
    }

    const body = await req.json();

    if (typeof body.prompt !== "string" ||
        !body.prompt.trim() || body.prompt.length > 30000) {
      return new Response(JSON.stringify({
        error: "Пустой или слишком длинный запрос",
        code: "prompt_error"
      }), { status: 400, headers });
    }

    const images = Array.isArray(body.images)
      ? body.images.slice(0, 4)
      : [];

    const hasImages = images.some(im =>
      im && /^image\/(jpeg|png|webp)$/.test(im.mimeType || "") &&
      typeof im.data === "string"
    );

    const model = hasImages
      ? "meta-llama/llama-4-scout-17b-16e-instruct"
      : "openai/gpt-oss-120b";

    const content = [{ type: "text", text: body.prompt }];

    for (const im of images) {
      if (!im || !/^image\/(jpeg|png|webp)$/.test(im.mimeType || "") ||
          typeof im.data !== "string") continue;

      content.push({
        type: "image_url",
        image_url: {
          url: `data:${im.mimeType};base64,${im.data}`
        }
      });
    }

    const payload = {
      model,
      messages: [{
        role: "user",
        content: hasImages ? content : body.prompt
      }],
      temperature: body.json ? 0.2 : 0.4
    };

    const upstream = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${key}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    const result = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const msg = result?.error?.message ||
        result?.message ||
        "Неизвестная ошибка Groq";

      console.error("Groq API error:", upstream.status, msg);

      return new Response(JSON.stringify({
        error: msg,
        code: `Groq HTTP ${upstream.status}: ${msg}`
      }), {
        status: 502,
        headers
      });
    }

    const answer = result?.choices?.[0]?.message?.content;
    const text = typeof answer === "string"
      ? answer
      : Array.isArray(answer)
        ? answer.map(part => part?.text || "").join("")
        : "";

    if (!text) {
      return new Response(JSON.stringify({
        error: "Groq не вернул текст ответа",
        code: "empty_completion"
      }), { status: 502, headers });
    }

    return new Response(JSON.stringify({ text }), {
      status: 200,
      headers
    });

  } catch (e) {
    console.error("Function error:", e);

    return new Response(JSON.stringify({
      error: e?.message || "Неизвестная ошибка",
      code: "function_error"
    }), { status: 500, headers });
  }
};
