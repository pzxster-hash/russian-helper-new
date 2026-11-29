Русский помощник — версия для Netlify + Groq

Файлы для GitHub:
- index.html
- netlify.toml
- netlify/functions/ask-groq.mjs

После публикации добавьте в Netlify переменную окружения GROQ_API_KEY (секретный API-ключ Groq). Не помещайте ключ в index.html и не публикуйте его в GitHub.

Текстовые запросы используют openai/gpt-oss-120b. Запросы с фотографиями используют meta-llama/llama-4-scout-17b-16e-instruct.
