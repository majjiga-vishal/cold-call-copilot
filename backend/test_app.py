import os
import tempfile
import unittest

_TEMP_DB = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_TEMP_DB.close()
os.environ["DB_PATH"] = _TEMP_DB.name

import app as backend_app


class ColdCallCopilotTests(unittest.TestCase):
    @classmethod
    def tearDownClass(cls):
        try:
            os.remove(_TEMP_DB.name)
        except OSError:
            pass

    def setUp(self):
        self.client = backend_app.app.test_client()

    def test_health(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["status"], "healthy")

    def test_call_lifecycle(self):
        start = self.client.post(
            "/api/calls",
            json={"prospect_name": "Jane Doe", "company_name": "Northstar"},
        )
        self.assertEqual(start.status_code, 201)
        call_id = start.get_json()["call_id"]

        stage = self.client.post(
            f"/api/calls/{call_id}/stage",
            json={
                "stage_name": "Problem Hook",
                "prospect_reaction": "Too busy",
                "ai_guidance": "Acknowledge and ask for 20 seconds.",
            },
        )
        self.assertEqual(stage.status_code, 200)

        details = self.client.get(f"/api/calls/{call_id}")
        self.assertEqual(details.status_code, 200)
        self.assertEqual(len(details.get_json()["stage_logs"]), 1)

        end = self.client.post(
            f"/api/calls/{call_id}/end",
            json={"outcome": "Meeting Booked", "notes": "Booked Tuesday 10 AM."},
        )
        self.assertEqual(end.status_code, 200)
        self.assertEqual(end.get_json()["outcome"], "Meeting Booked")

    def test_missing_call_returns_404(self):
        res = self.client.get("/api/calls/999999")
        self.assertEqual(res.status_code, 404)

    def test_ai_assist_returns_advice(self):
        res = self.client.post(
            "/api/ai-assist",
            json={"current_stage": "Opener", "prospect_words": "Send me an email"},
        )
        self.assertEqual(res.status_code, 200)
        self.assertIn("advice", res.get_json())


if __name__ == "__main__":
    unittest.main()
