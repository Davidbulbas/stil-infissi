"""Conservative normalization of the known Browser Use 0.1.40 Ollama wrapper."""
import json


def normalize_output(value):
    if type(value) is not dict:
        raise ValueError("AI output is not an object")
    if set(value) == {"name", "arguments"}:
        if value["name"] != "AgentOutput" or type(value["arguments"]) is not dict:
            raise ValueError("Unexpected tool wrapper")
        value = value["arguments"]
    if set(value) != {"current_state", "action"}:
        raise ValueError("AI output must contain exactly current_state and action")
    state = value["current_state"]
    if type(state) is not dict or set(state) != {
        "evaluation_previous_goal", "memory", "next_goal"
    } or not all(type(v) is str for v in state.values()):
        raise ValueError("Invalid agent state")
    actions = value["action"]
    if type(actions) is not list or len(actions) != 1:
        raise ValueError("Exactly one action is required")
    action = actions[0]
    if type(action) is not dict or len(action) != 1:
        raise ValueError("Invalid action structure")
    kind, args = next(iter(action.items()))
    if type(args) is not dict:
        raise ValueError("Action arguments must be an object")
    if kind == "click_element":
        if not {"index"} <= set(args) <= {"index", "xpath"}:
            raise ValueError("Invalid click arguments")
        if type(args["index"]) is not int or args["index"] < 0:
            raise ValueError("Invalid DOM index")
        if "xpath" in args and args["xpath"] is not None and type(args["xpath"]) is not str:
            raise ValueError("Invalid xpath hint")
    elif kind == "done":
        if set(args) != {"text", "success"} or type(args["text"]) is not str or args["success"] is not True:
            raise ValueError("Invalid completion arguments")
    else:
        raise ValueError("Action not allowed: " + str(kind)[:64])
    return value


def self_test():
    state = {"evaluation_previous_goal": "Unknown", "memory": "", "next_goal": "Click Contact"}
    click = {"current_state": state, "action": [{"click_element": {"index": 0}}]}
    finish = {"current_state": state, "action": [{"done": {"text": "DEMO1234ABCD", "success": True}}]}
    wrapped = {"name": "AgentOutput", "arguments": finish}
    assert normalize_output(click) == click
    assert normalize_output(finish) == finish
    assert normalize_output(wrapped) == finish
    from copy import deepcopy
    invalid = [
        {"name": "Other", "arguments": finish},
        {"name": "AgentOutput", "arguments": {"action": finish["action"]}},
        {"current_state": state, "action": [{"go_to_url": {"url": "https://external.invalid"}}]},
        {"current_state": state, "action": [{"click_element": {"index": -1}}]},
        {"current_state": state, "action": [{"click_element": {"index": True}}]},
        {"current_state": state, "action": [{"done": {"text": "bad", "success": False}}]},
        {"current_state": state, "action": [{"click_element": {"index": 0}}, {"done": {"text": "bad", "success": True}}]},
        {"current_state": state, "action": []},
        {"current_state": {"evaluation_previous_goal": "Unknown"}, "action": finish["action"]},
        {"current_state": state, "action": finish["action"], "unexpected": "extra"},
        "not JSON",
    ]
    for bad in invalid:
        try:
            normalize_output(bad)
        except ValueError:
            continue
        raise AssertionError("Unsafe model response was accepted")
    print(json.dumps({"scope": "Synthetic legacy Browser Use output normalization tests",
                      "passed": True, "positiveCases": 3, "negativeCases": len(invalid),
                      "productionReleaseAuthorized": False}))


if __name__ == "__main__":
    self_test()
