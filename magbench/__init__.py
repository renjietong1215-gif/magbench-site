"""Local model evaluation with the MagBench physics checks."""
from importlib import import_module

from .core import SYSTEMS, VERSION, checked, summarize


def evaluate(predict, *, name="My model", system="all", stochastic=False):
    """Run a callable on one system or all three. Returns a JSON-ready dict."""
    if not callable(predict):
        raise TypeError("predict must be a callable")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 64 or not name.isprintable():
        raise ValueError("Use a printable model name with 1 to 64 characters")
    if system not in (*SYSTEMS, "all"):
        raise ValueError(f"Unknown system {system}")
    systems = tuple(SYSTEMS) if system == "all" else (system,)
    call = checked(predict)
    rows = []
    for key in systems:
        module = import_module("." + key, __name__)
        rows.extend(module.evaluate(call, stochastic=stochastic))
    return dict(protocol=VERSION, model=name.strip(), systems=list(systems),
                film_sampling="ensemble" if stochastic else "point",
                results=summarize(rows, systems), cases=rows)
