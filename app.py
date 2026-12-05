import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
from google import genai
from google.genai import types

load_dotenv()

app = Flask(__name__, static_folder="public", static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 16 * 1024

TASKS = [
    {
        "id": "license",
        "title": "Renew a driving licence",
        "category": "Transport",
        "agency": "Department of Transport Management",
        "time": "Plan for a half day",
        "docs": [
            "Original driving licence",
            "Citizenship certificate (original and copy)",
            "Recent passport-size photos",
            "Medical report, if requested",
            "Renewal fee (confirm with your office)",
        ],
        "steps": [
            "Check your expiry date and nearest Transport Management Office.",
            "Complete the renewal application and required checks.",
            "Pay the fee and keep your receipt or collection slip.",
        ],
    },
    {
        "id": "citizenship",
        "title": "Request a citizenship copy",
        "category": "Civil documents",
        "agency": "District Administration Office",
        "time": "Allow a day for your visit",
        "docs": [
            "Application addressed to the Chief District Officer",
            "Citizenship copy, if available",
            "Police report for a lost certificate, if applicable",
            "Photos and ward recommendation, if requested locally",
        ],
        "steps": [
            "Confirm the replacement process with your ward office or DAO.",
            "Submit your application and supporting documents.",
            "Keep your receipt and ask when to collect the copy.",
        ],
    },
    {
        "id": "passport",
        "title": "Apply for a passport",
        "category": "Travel",
        "agency": "Department of Passports / District Administration Office",
        "time": "Appointment may be required",
        "docs": [
            "Original citizenship certificate",
            "National Identity Number, where required",
            "Application confirmation and appointment details",
            "Old passport for renewal or replacement",
            "Supporting documents for corrections, if applicable",
        ],
        "steps": [
            "Complete the online application and follow its appointment process.",
            "Bring originals to the location on your confirmation.",
            "Track your application using the instructions provided.",
        ],
    },
    {
        "id": "hearing",
        "title": "Prepare a formal hearing letter",
        "category": "Court preparation",
        "agency": "The court or office named in your notice",
        "time": "Check the deadline on your notice",
        "docs": [
            "Hearing notice, summons, or case reference",
            "Requested identification",
            "Copies of relevant evidence and correspondence",
            "Clear timeline of dates and events",
            "Filing instructions from the court",
        ],
        "steps": [
            "Confirm the deadline and filing method on your notice.",
            "Prepare a factual, respectful draft and verify every detail.",
            "For significant matters, seek qualified legal review.",
        ],
    },
    {
        "id": "ward",
        "title": "Request a ward recommendation",
        "category": "Local services",
        "agency": "Your local ward office",
        "time": "Check local opening hours",
        "docs": [
            "Application explaining the recommendation requested",
            "Citizenship certificate (original and copy)",
            "Proof of address or relationship, if relevant",
            "Supporting documents for your request",
            "Fee, if applicable",
        ],
        "steps": [
            "Ask the ward office what it requires for this recommendation.",
            "Submit your application and documents for verification.",
            "Ask when and where to collect the signed recommendation.",
        ],
    },
    {
        "id": "pan",
        "title": "Register for a PAN",
        "category": "Tax",
        "agency": "Inland Revenue Department",
        "time": "Have your identity details ready",
        "docs": [
            "Nepali citizenship certificate",
            "Contact number and current address",
            "Business registration documents, if applying as a business",
            "Application confirmation, if submitted online",
        ],
        "steps": [
            "Choose the individual or business registration process.",
            "Submit the application and required documents.",
            "Save your PAN details and confirmation.",
        ],
    },
]

DRAFT_FIELD_LIMITS = {
    "recipient": 200,
    "subject": 200,
    "facts": 4000,
    "name": 200,
    "case": 200,
}


@app.get("/")
def home():
    return render_template("index.html", tasks=TASKS)


@app.get("/health")
def health():
    return jsonify(status="ok")


@app.errorhandler(413)
def request_too_large(_error):
    return jsonify(error="The request is too large. Shorten the details and try again."), 413


@app.post("/api/draft")
def draft():
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Send the letter details as a JSON object."), 400

    values = {}
    for field in ("recipient", "subject", "facts", "name"):
        value = data.get(field)
        if not isinstance(value, str) or not value.strip():
            return jsonify(error="Complete the recipient, subject, facts, and your name."), 400
        values[field] = value.strip()

    case = data.get("case", "")
    if not isinstance(case, str):
        return jsonify(error="The case reference must be text."), 400
    values["case"] = case.strip()

    for field, limit in DRAFT_FIELD_LIMITS.items():
        if len(values[field]) > limit:
            return jsonify(error=f"{field.capitalize()} must be {limit} characters or fewer."), 400

    key = os.getenv("GEMINI_API_KEY")
    if not key:
        return jsonify(
            error="Letter drafting is not configured. Add GEMINI_API_KEY to your local environment or Vercel project settings."
        ), 503

    try:
        client = genai.Client(api_key=key)
        prompt = (
            "Write a respectful formal Nepali letter in Devanagari as an editable draft. "
            "Do not invent laws, facts, dates or case numbers; use [bracketed placeholders] "
            "for missing details. Include date, recipient, subject, concise factual body, "
            "polite request and signature. Return only the letter. This is not legal advice.\n"
            f"Recipient: {values['recipient']}\n"
            f"Subject: {values['subject']}\n"
            f"Facts: {values['facts']}\n"
            f"Name: {values['name']}\n"
            f"Case reference: {values['case'] or 'Not supplied'}"
        )
        model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
        fallback = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.8-flash")
        config = types.GenerateContentConfig(max_output_tokens=1200)
        try:
            response = client.models.generate_content(
                model=model, contents=prompt, config=config
            )
        except Exception as primary_error:
            primary_code = getattr(primary_error, "code", None)
            try:
                primary_code = int(primary_code)
            except (TypeError, ValueError):
                primary_code = None
            primary_status = str(getattr(primary_error, "status", "")).lower()
            can_retry = primary_code in (404, 429, 500, 502, 503, 504) or any(
                marker in primary_status
                for marker in ("not_found", "resource_exhausted", "unavailable", "internal")
            )
            if fallback == model or not can_retry:
                raise
            app.logger.warning(
                "Primary Gemini model %s failed with HTTP %s; trying fallback %s",
                model,
                primary_code,
                fallback,
            )
            response = client.models.generate_content(
                model=fallback, contents=prompt, config=config
            )

        if not response.text:
            return jsonify(
                error="Gemini returned no letter text. Try simplifying the facts and submit again."
            ), 502
        return jsonify(draft=response.text)
    except Exception as exc:
        app.logger.exception("Gemini drafting failed")
        code = getattr(exc, "code", None)
        status = getattr(exc, "status", None)
        details = " ".join(str(value) for value in (status, code) if value is not None).lower()
        message_detail = str(getattr(exc, "message", "")).lower()
        if (
            "unauthenticated" in details
            or "api_key_invalid" in details
            or "invalid api key" in message_detail
            or "api key not valid" in message_detail
            or code == 401
        ):
            message = "Gemini rejected the API key. Check GEMINI_API_KEY in your local environment or Vercel settings."
        elif "permission_denied" in details or code == 403:
            message = "Gemini denied access. Check that the key belongs to a project with the Gemini API enabled."
        elif "resource_exhausted" in details or "quota" in details or code == 429:
            message = "The Gemini API quota or rate limit was reached. Check the project’s Gemini usage and try again later."
        elif "not_found" in details or code == 404:
            message = "The configured Gemini model is unavailable to this API key. Check GEMINI_MODEL or use gemini-3.5-flash-lite."
        else:
            message = "Gemini could not complete the request. Check the server logs for the provider error, then try again."
        return jsonify(error=message), 502


if __name__ == "__main__":
    app.run(debug=os.getenv("FLASK_DEBUG") == "1")
