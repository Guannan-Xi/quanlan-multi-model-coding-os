import argparse
import base64
import hashlib
import json
import re
from datetime import datetime
from pathlib import Path

from Crypto.Cipher import AES


MACHINE_CODE_RE = re.compile(r"\b(?:[A-Fa-f0-9]{4}-){7}[A-Fa-f0-9]{4}\b")


def iso_pad(data: bytes, block_size: int = 16) -> bytes:
    size = (block_size - len(data) % block_size) % block_size
    if size > 0:
        data += b"\x80" + b"\x00" * (size - 1)
    return data


def parse_days(text: str, default: int = 365) -> int:
    match = re.search(r"(\d{1,5})\s*(?:天|日|days?|d)\b", text or "", re.I)
    if not match:
        return default
    days = int(match.group(1))
    if days <= 0:
        return default
    return min(days, 36500)


def generate_license(
    machine_code: str,
    valid_day: int,
    stim_enabled: bool = True,
    edit_enabled: bool = True,
    micro_state_enabled: bool = True,
    simu_enabled: bool = True,
    filter_enabled: bool = True,
) -> str:
    board_mac = machine_code.upper()
    md5_hex = hashlib.md5(board_mac.encode("latin1")).hexdigest()
    aes_key = hashlib.sha256(md5_hex.encode("utf-8")).digest()

    data = {
        "board_mac": board_mac,
        "auth_time": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "trial_day": 0,
        "valid_day": int(valid_day),
        "stim_enabled": stim_enabled,
        "edit_enabled": edit_enabled,
        "micro_state_enabled": micro_state_enabled,
        "simu_enabled": simu_enabled,
        "filter_enabled": filter_enabled,
    }

    raw_text = json.dumps(data).encode("utf-8")
    encrypted_bytes = AES.new(aes_key, AES.MODE_ECB).encrypt(iso_pad(raw_text, AES.block_size))
    hex_str = encrypted_bytes.hex()
    base64_str = base64.b64encode(hex_str.encode("ascii")).decode("ascii")
    return f"b'{base64_str}'"


def read_text(args: argparse.Namespace) -> str:
    parts = []
    if args.text_file:
        parts.append(Path(args.text_file).read_text(encoding="utf-8"))
    if args.text:
        parts.append(args.text)
    return "\n".join(parts)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Quanlan license text directly, no GUI.")
    parser.add_argument("--text-file", help="UTF-8 file containing the original request.")
    parser.add_argument("--text", help="Original request text.")
    parser.add_argument("--machine-code", "--mac", "-m", help="Machine/effective identifier.")
    parser.add_argument("--days", "-d", type=int, help="Validity days.")
    parser.add_argument("--timeout", help="Accepted for compatibility; ignored.")
    parser.add_argument("--out", "-o", help="Optional output file for license text.")
    args = parser.parse_args()

    text = read_text(args)
    machine_code = args.machine_code or (MACHINE_CODE_RE.search(text or "") or [None])[0]
    if not machine_code:
        raise SystemExit("machine code not found")
    days = args.days or parse_days(text)

    license_text = generate_license(machine_code=machine_code, valid_day=days)
    if args.out:
        Path(args.out).write_text(license_text, encoding="utf-8")
    print(license_text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
