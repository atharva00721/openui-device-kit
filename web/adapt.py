"""Give the browser host a standard TextEncoder for byte accounting."""
from pathlib import Path

source = Path("../live.mjs").read_text()
native_byte_count = "Buffer.byteLength(chunk)"
if native_byte_count not in source:
    raise SystemExit("Review the browser SSE adaptation after changing the desktop transport.")
Path("live-web.mjs").write_text(
    source.replace(native_byte_count, "new TextEncoder().encode(chunk).byteLength")
)
