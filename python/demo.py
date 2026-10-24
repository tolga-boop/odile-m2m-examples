"""Anonymous, fictional-business-only A2A smoke client. No keys or model calls."""
import argparse
import json
import urllib.request
import uuid
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

BASE = "https://api.odilelabs.com/a2a/v1/b/demo-club"


def request(url, payload=None):
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request(url, data=body, headers={
        "Content-Type": "application/json", "User-Agent": "odile-m2m-examples/1.0",
    })
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None
    with urllib.request.build_opener(NoRedirect).open(req, timeout=30) as response:
        return json.load(response)


def data_for(skill):
    if skill == "check_availability":
        return {"skill": skill}
    data = {"skill": skill, "caller_name": "Fictional Demo Guest",
            "callback_number": "+12025550123",
            "need": "Fictional demo only: automated assistant testing dining requests."}
    if skill == "book_first_available":
        tomorrow = datetime.now(ZoneInfo("America/New_York")).date() + timedelta(days=1)
        data.update(options=[{"date": str(tomorrow + timedelta(days=i))} for i in range(5)],
                    fallback="none")
    elif skill != "take_message":
        raise ValueError("Unsupported demo skill")
    return data


def envelope(message_id, data):
    return {"jsonrpc": "2.0", "id": 1, "method": "SendMessage", "params": {
        "message": {"messageId": message_id, "role": "ROLE_USER", "parts": [
            {"data": data, "mediaType": "application/json"}]}}}


def summarize(response, example, skill, live):
    if "error" in response:
        raise ValueError("A2A JSON-RPC error; stop, do not retry writes")
    task = response["result"]["task"]
    state = task["status"]["state"]
    if state != "TASK_STATE_COMPLETED":
        raise ValueError("Task did not complete: " + state)
    parts = [p["data"] for a in task.get("artifacts", []) for p in a.get("parts", []) if "data" in p]
    if not parts:
        raise ValueError("Missing task result")
    result = parts[0]
    callback = result.get("callback_check")
    if callback not in ("verified", "unverified"):
        raise ValueError("Missing callback_check")
    if skill == "book_first_available" and (result.get("booked") is not True or
            not result.get("booking_id") or not result.get("when")):
        raise ValueError("No booking confirmed; inspect availability before trying again")
    # Signed slots and status URLs are capabilities; proof retains only public summaries.
    return {"example": example, "mode": "live" if live else "dry", "skill": skill,
            "task_id": task["id"], "state": state, "callback_check": callback,
            "booked": result.get("booked"), "booking_id": result.get("booking_id"),
            "when": result.get("when"), "slot_count": len(result.get("slots", []))}


def run(example, live=False, skill="check_availability"):
    data = data_for(skill)
    message_id = "m2m-examples-" + example + "-" + str(uuid.uuid4())
    if live:
        card = request(BASE + "/agent-card.json")
        if card.get("name") != "Demo Bay Club on Odile Direct" or not any(
                i.get("url") == BASE for i in card.get("supportedInterfaces", [])):
            raise ValueError("Fictional demo card changed; stop before sending")
        if skill not in {s["id"] for s in card["skills"]}:
            raise ValueError("Demo does not advertise requested skill")
        response = request(BASE, envelope(message_id, data))
    else:
        response = {"result": {"task": {"id": "dry-" + example,
            "status": {"state": "TASK_STATE_COMPLETED"}, "artifacts": [{"parts": [{"data": {
                "callback_check": "unverified", "booked": skill == "book_first_available",
                "booking_id": "dry-booking" if skill == "book_first_available" else None,
                "when": "fictional dry time" if skill == "book_first_available" else None,
                "slots": []}}]}]}}}
    return summarize(response, example, skill, live)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--dry", action="store_true")
    args = parser.parse_args()
    if args.live and args.dry:
        parser.error("Choose --live or --dry")
    print(json.dumps(run("python", args.live, "book_first_available")))
