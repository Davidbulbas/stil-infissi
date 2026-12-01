"""Synthetic localhost-only Browser Use pilot; never use real sites or credentials."""
import asyncio
import os
import re
import time

from browser_use import Agent, Browser, BrowserConfig, Controller
from browser_use.browser.context import BrowserContextConfig
from langchain_ollama import ChatOllama

import browser_use.agent.service as agent_service
from browser_use.agent.message_manager.utils import (
    extract_json_from_model_output as original_extract_json
)
from browser_output_normalizer import normalize_output


def extract_validated_browser_action(content):
    # Ollama may wrap its JSON response as {"name":"AgentOutput","arguments":{...}}.
    # Only unwrap that exact schema; reject unknown actions and invalid structures.
    return normalize_output(original_extract_json(content))


agent_service.extract_json_from_model_output = extract_validated_browser_action

BLOCKED_ACTIONS = [
    "search_google", "go_to_url", "go_back", "wait", "input_text",
    "switch_tab", "open_tab", "extract_content", "scroll_down",
    "scroll_up", "send_keys", "scroll_to_text", "get_dropdown_options",
    "select_dropdown_option",
]


async def main():
    expected = os.environ["CODE"]
    if re.fullmatch(r"DEMO[0-9A-F]{8}", expected) is None:
        raise ValueError("Invalid synthetic verification code")

    controller = Controller(exclude_actions=BLOCKED_ACTIONS)
    if set(controller.registry.registry.actions) != {"done", "click_element"}:
        raise RuntimeError("Browser Use action allowlist unexpectedly changed")

    browser = Browser(config=BrowserConfig(headless=True, disable_security=False))
    context = await browser.new_context(
        config=BrowserContextConfig(allowed_domains=["127.0.0.1"])
    )
    try:
        await context.navigate_to("http://127.0.0.1:8769/")
        examples = (
            'Output exactly ONE valid JSON object with "current_state" and "action": '
            '{"current_state":{"evaluation_previous_goal":"Unknown","memory":"","next_goal":"Click Contact"},'
            '"action":[{"click_element":{"index":0}}]}. '
            "The index above is only an example: use the actual Contact link index observed in the DOM. "
            "After reaching the Contact page, output exactly: "
            '{"current_state":{"evaluation_previous_goal":"Success","memory":"","next_goal":"Finish"},'
            '"action":[{"done":{"text":"DEMOXXXXXXXX","success":true}}]}. '
            "DEMOXXXXXXXX is a placeholder: copy the exact visible code instead, never invent it. "
            "No markdown fences, no additional fields, no actions besides click_element and done."
        )
        llm = ChatOllama(
            model="qwen2.5:3b",
            base_url="http://127.0.0.1:11434",
            temperature=0,
            num_ctx=8192,
            num_predict=260,
            format="json",
        )
        agent = Agent(
            task=(
                "Click Contact once. Read the visible verification code on that page. "
                "Return only the exact code using done. Never type, navigate elsewhere or guess."
            ),
            llm=llm,
            browser_context=context,
            controller=controller,
            use_vision=False,
            max_actions_per_step=1,
            tool_calling_method="raw",
            message_context=examples,
        )
        started = time.monotonic()
        history = await agent.run(max_steps=6)
        if not history.is_done():
            raise AssertionError("Browser Use did not finish with done action")
        actual = (history.final_result() or "").strip()
        if actual != expected:
            raise AssertionError("Browser Use returned an incorrect synthetic code")
        print(f"Real Browser Use synthetic task passed in {time.monotonic()-started:.2f}s")
    finally:
        await context.close()
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
