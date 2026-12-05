# Sahayak

Sahayak is a practical guide to common government services in Nepal. Visitors can
search service checklists, keep track of documents in their browser, and prepare
an editable Nepali formal-letter draft.

Checklists are starting points, not official instructions. Requirements vary and
can change; confirm documents, fees, and procedures with the relevant office.
AI-generated letters can be inaccurate and are not legal advice.

## Run locally

Requires Python 3.10 or later.

```powershell
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
# Add a Gemini API key to .env to enable letter drafting.
py app.py
```

Open <http://127.0.0.1:5000>. Service checklists work without an API key; letter
drafting returns a setup message until `GEMINI_API_KEY` is configured. The key
is used only by the Flask server and must never be added to browser code.

Run the application tests with:

```powershell
py -m unittest discover -s tests -v
```

## Deploy to Vercel

1. Import the repository into Vercel or deploy it with the Vercel CLI.
2. Set `GEMINI_API_KEY` in the Vercel project's **Environment Variables** for
   each environment where letter drafting should be enabled.
3. Optionally set `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` to select the
   primary and fallback Gemini models. The defaults are
   `gemini-3.5-flash-lite` and `gemini-3.8-flash`.
4. Deploy or redeploy after changing environment variables.
5. Check the deployment's `/health` endpoint; it returns a small JSON status
   response without exposing configuration or secrets.

Vercel serves the static assets from `public/` and runs the Flask application
from `app.py`. The checklists do not depend on Gemini. The draft endpoint
validates required fields and input lengths, and the request body is size
limited. For production use of a public AI endpoint, configure rate limiting or
abuse protection in the hosting layer and set appropriate Gemini API quotas.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | For letter drafting | Server-side Gemini API credential |
| `GEMINI_MODEL` | No | Primary text-generation model |
| `GEMINI_FALLBACK_MODEL` | No | Model used for retryable primary-model errors |
| `FLASK_DEBUG` | No | Set to `1` for local development only |

Keep `.env` local. Do not commit credentials or expose them in static assets.
