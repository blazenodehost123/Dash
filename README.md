# Blaze Node website

## 1. Deploy the AI chat proxy (free, Cloudflare Workers)
Your NVIDIA key must NOT go inside index.html. On GitHub it is public and will be stolen, and NVIDIA's API usually blocks direct browser calls anyway.

1. Cloudflare dashboard -> Workers & Pages -> Create -> Worker -> paste `worker.js` -> Deploy.
2. Worker -> Settings -> Variables:
   - `NVIDIA_API_KEY` (Secret) = your NVIDIA key
   - `ALLOWED_ORIGIN` = `https://YOUR-USERNAME.github.io`
   - `MODEL` (optional) = a model name from build.nvidia.com
3. Copy the worker URL (like `https://blaze-chat.xxx.workers.dev`).
4. In `index.html` find `var CHAT_ENDPOINT=""` and paste the URL.

## 2. Host on GitHub Pages
1. Create a new repo, upload `index.html` (and README if you like).
2. Settings -> Pages -> Branch: main, folder: / (root) -> Save.
3. Your site opens at `https://YOUR-USERNAME.github.io/REPO-NAME/`.
