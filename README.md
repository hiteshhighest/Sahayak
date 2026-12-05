# Sahayak

A Flask guide for common official tasks in Nepal, with practical document checklists and Gemini powered formal letter drafts.

## Run locally (PowerShell)

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Open .env and replace the placeholder with your Gemini API key
py app.py
```

Open http://127.0.0.1:5000. Keep the Gemini key on the server; it is optional for checklists. The app reads `GEMINI_API_KEY` from `.env` locally. Task requirements vary and can change. Confirm documents, fees, and procedures with the relevant office. Generated letters are editable drafts, not legal advice; verify all details.

## Deploy to Vercel

1. Push this project to a Git repository and import it into Vercel, or deploy with the Vercel CLI (`vercel`).
2. Set `GEMINI_API_KEY` in the Vercel project settings under **Environment Variables** for the environments where you want letter drafting enabled. Do not commit a real key or expose it in browser code.
3. Redeploy after changing environment variables. The site and checklists work without the key; letter drafting returns a setup message until it is configured.

The root `app.py` exports the Flask `app` instance for Vercel's Python runtime. Browser assets are served from `public/` through Vercel's static file hosting. Letter drafting defaults to the fast `gemini-3.5-flash-lite` model, with `gemini-3.8-flash` as a fallback for unavailable or temporarily overloaded primary requests. Override these using `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` if needed.
