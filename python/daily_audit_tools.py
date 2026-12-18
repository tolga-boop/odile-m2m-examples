"""Give a framework a read-only result. Never pass it a wallet or approval file."""
import json


def website_audit_result(framework, result):
    saved = json.dumps(result, allow_nan=False)

    def read_website_audit() -> str:
        """Read this job's website comparison for free. It does not prove a booking works."""
        return saved

    if framework == 'langchain':
        from langchain_core.tools import tool
        return tool(read_website_audit)
    if framework == 'llamaindex':
        from llama_index.core.tools import FunctionTool
        return FunctionTool.from_defaults(fn=read_website_audit)
    if framework == 'crewai':
        from crewai.tools import tool
        return tool('read_website_audit')(read_website_audit)
    if framework == 'openai':
        from agents import function_tool
        return function_tool(failure_error_function=None)(read_website_audit)
    raise ValueError('Choose langchain, llamaindex, crewai or openai')
