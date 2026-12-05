import os
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

import app


class SahayakAppTests(unittest.TestCase):
    def setUp(self):
        app.app.config.update(TESTING=True)
        self.client = app.app.test_client()

    def test_homepage_renders_services_and_letter_form(self):
        with self.client.get("/") as response:
            self.assertEqual(response.status_code, 200)
            self.assertIn(b"Renew a driving licence", response.data)
            self.assertIn(b"Prepare my draft", response.data)
        with self.client.get("/style.css") as stylesheet:
            self.assertEqual(stylesheet.status_code, 200)
        with self.client.get("/app.js") as script:
            self.assertEqual(script.status_code, 200)

    def test_health_endpoint_reports_readiness(self):
        response = self.client.get("/health")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"status": "ok"})

    def test_draft_requires_all_fields(self):
        response = self.client.post("/api/draft", json={"recipient": "The office"})

        self.assertEqual(response.status_code, 400)
        self.assertIn("Complete the recipient", response.get_json()["error"])

    def test_draft_rejects_non_object_and_oversized_fields(self):
        non_object = self.client.post("/api/draft", json=["not", "an", "object"])
        oversized = self.client.post(
            "/api/draft",
            json={
                "recipient": "r" * 201,
                "subject": "Request",
                "facts": "Details",
                "name": "A Person",
            },
        )

        self.assertEqual(non_object.status_code, 400)
        self.assertEqual(oversized.status_code, 400)
        self.assertIn("200 characters or fewer", oversized.get_json()["error"])

    def test_draft_rejects_oversized_request_body_as_json(self):
        response = self.client.post(
            "/api/draft",
            data=b"x" * (app.app.config["MAX_CONTENT_LENGTH"] + 1),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 413)
        self.assertIn("request is too large", response.get_json()["error"])

    def test_draft_requires_server_api_key(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}):
            response = self.client.post(
                "/api/draft",
                json={
                    "recipient": "The office",
                    "subject": "A request",
                    "facts": "Relevant details",
                    "name": "A Person",
                },
            )

        self.assertEqual(response.status_code, 503)
        self.assertIn("not configured", response.get_json()["error"])

    def test_draft_returns_generated_text(self):
        client = Mock()
        client.models.generate_content.return_value = SimpleNamespace(text="नेपाली पत्र")
        payload = {
            "recipient": "The office",
            "subject": "A request",
            "facts": "Relevant details",
            "name": "A Person",
        }

        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}):
            with patch("app.genai.Client", return_value=client):
                response = self.client.post("/api/draft", json=payload)

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {"draft": "नेपाली पत्र"})
        client.models.generate_content.assert_called_once()


if __name__ == "__main__":
    unittest.main()
