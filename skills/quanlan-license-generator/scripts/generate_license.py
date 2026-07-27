import argparse
import os
import re
import subprocess
import sys
import time
from pathlib import Path

try:
    from pywinauto import Application
    from pywinauto.findwindows import ElementNotFoundError
    import win32con
    import win32service
except Exception as exc:
    Application = None
    win32con = None
    win32service = None
    ElementNotFoundError = Exception
    PYWINAUTO_IMPORT_ERROR = exc
else:
    PYWINAUTO_IMPORT_ERROR = None


DEFAULT_TOOL = Path("C:\\Users\\XGN\\.codex\\skills\\quanlan-license-generator\\bin\\license_gen_asinvoker.exe")
MACHINE_CODE_RE = re.compile(r"\b(?:[A-Fa-f0-9]{4}-){7}[A-Fa-f0-9]{4}\b")
DEBUG_LOG = Path.home() / ".codex" / "skills" / "quanlan-license-generator" / "scripts" / "hidden-desktop-debug.log"


def debug_log(message: str):
    try:
        DEBUG_LOG.parent.mkdir(parents=True, exist_ok=True)
        with DEBUG_LOG.open("a", encoding="utf-8") as f:
            f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {message}\n")
    except Exception:
        pass


def parse_days(text: str, default_days: int) -> int:
    patterns = [
        r"(\d{1,5})\s*(?:\u5929|day|days|d)\b",
        r"(?:\u6709\u6548\u671f|\u671f\u9650|\u6388\u6743|license|licence)\D{0,8}(\d{1,5})",
    ]
    for pattern in patterns:
        match = re.search(pattern, text or "", re.IGNORECASE)
        if match:
            return int(match.group(1))
    return default_days


def extract_request(text: str, default_days: int) -> tuple[str, int]:
    match = MACHINE_CODE_RE.search(text or "")
    if not match:
        raise ValueError("No valid machine code found. Expected format like 89BB-5771-4FAD-6E2F-9110-A76A-65BA-FB06.")
    return match.group(0).upper(), parse_days(text, default_days)


def wait_for_license_file(path: Path, previous_mtime: float | None, timeout: float) -> str:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if path.exists():
            stat = path.stat()
            if previous_mtime is None or stat.st_mtime > previous_mtime:
                text = path.read_text(encoding="utf-8", errors="replace").strip()
                if text:
                    return text
        time.sleep(0.3)
    raise TimeoutError(f"Timed out waiting for generated license file: {path}")


def set_checkbox_checked(dialog, automation_id: str):
    checkbox = dialog.child_window(auto_id=automation_id, control_type="CheckBox").wrapper_object()
    try:
        if checkbox.get_toggle_state() == 0:
            checkbox.toggle()
    except Exception:
        if not checkbox.is_checked():
            checkbox.check()


def generate_with_controls(
    tool_path: Path,
    machine_code: str,
    days: int,
    timeout: float,
    previous_mtime: float | None,
) -> str:
    if Application is None:
        raise RuntimeError(
            f"pywinauto is required for hidden license automation: {PYWINAUTO_IMPORT_ERROR}. "
            "Install it with: python -m pip install pywinauto"
        )

    workdir = str(tool_path.parent)
    startupinfo = subprocess.STARTUPINFO()
    startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startupinfo.wShowWindow = 0
    proc = subprocess.Popen(
        [str(tool_path)],
        cwd=workdir,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW,
        startupinfo=startupinfo,
    )
    try:
        app = Application(backend="uia").connect(process=proc.pid, timeout=10)
        deadline = time.time() + 12
        dialog = None
        while time.time() < deadline:
            try:
                dialog = app.window(title_re=".*license.*|.*neurorecorder.*")
                dialog.wait("exists", timeout=1)
                break
            except Exception:
                try:
                    dialog = app.top_window()
                    dialog.wait("exists", timeout=1)
                    break
                except Exception:
                    time.sleep(0.2)
        if dialog is None:
            raise RuntimeError("license_gen window was not created")

        try:
            dialog.minimize()
        except Exception:
            pass

        dialog.child_window(auto_id="license_genClass.groupBox_Privileges.lineEdit_Machine_Code", control_type="Edit").set_edit_text(machine_code)
        dialog.child_window(auto_id="license_genClass.groupBox_Privileges.lineEdit_expiration_day", control_type="Edit").set_edit_text(str(days))
        for checkbox_id in [
            "license_genClass.groupBox_Privileges.checkBox_Stimulation",
            "license_genClass.groupBox_Privileges.checkBox_Edit",
            "license_genClass.groupBox_Privileges.checkBox_Microstate",
            "license_genClass.groupBox_Privileges.checkBox_Electric_Field_Simulation",
            "license_genClass.groupBox_Privileges.checkBox_Filtering",
        ]:
            set_checkbox_checked(dialog, checkbox_id)

        dialog.child_window(auto_id="license_genClass.groupBox_Privileges.pushButton_generate", control_type="Button").invoke()
    except ElementNotFoundError as exc:
        raise RuntimeError(f"license_gen control not found: {exc}") from exc
    finally:
        # The generated file is read by the caller; keep the process alive briefly below, then close it.
        pass

    try:
        return wait_for_license_file(tool_path.parent / "licence" / "license.ql", previous_mtime, timeout)
    finally:
        if proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


def generate_with_window_keys(
    tool_path: Path,
    machine_code: str,
    days: int,
    timeout: float,
    previous_mtime: float | None,
) -> str:
    if Application is None:
        raise RuntimeError(
            f"pywinauto is required for window-message license automation: {PYWINAUTO_IMPORT_ERROR}"
        )

    workdir = str(tool_path.parent)
    startupinfo = subprocess.STARTUPINFO()
    startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    startupinfo.wShowWindow = 7  # SW_SHOWMINNOACTIVE
    proc = subprocess.Popen(
        [str(tool_path)],
        cwd=workdir,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=subprocess.CREATE_NO_WINDOW,
        startupinfo=startupinfo,
    )
    try:
        app = Application(backend="win32").connect(process=proc.pid, timeout=10)
        deadline = time.time() + 12
        dialog = None
        while time.time() < deadline:
            wins = app.windows(visible_only=False, enabled_only=False)
            wins = [w for w in wins if "IME" not in w.window_text()]
            if wins:
                dialog = wins[0]
                break
            time.sleep(0.2)
        if dialog is None:
            raise RuntimeError("license_gen window was not created")

        try:
            dialog.minimize()
        except Exception:
            pass

        # Send keystrokes to the Qt window itself. This avoids foreground activation
        # and does not type into the user's active application.
        dialog.child_window(auto_id="license_genClass.groupBox_Privileges.lineEdit_Machine_Code", control_type="Edit").set_edit_text(machine_code)
        dialog.child_window(auto_id="license_genClass.groupBox_Privileges.lineEdit_expiration_day", control_type="Edit").set_edit_text(str(days))
        for checkbox_id in [
            "license_genClass.groupBox_Privileges.checkBox_Stimulation",
            "license_genClass.groupBox_Privileges.checkBox_Edit",
            "license_genClass.groupBox_Privileges.checkBox_Microstate",
            "license_genClass.groupBox_Privileges.checkBox_Electric_Field_Simulation",
            "license_genClass.groupBox_Privileges.checkBox_Filtering",
        ]:
            set_checkbox_checked(dialog, checkbox_id)
        dialog.child_window(auto_id="license_genClass.groupBox_Privileges.pushButton_generate", control_type="Button").invoke()
        time.sleep(0.8)
        dialog.type_keys("{ENTER}", set_foreground=False)
        return wait_for_license_file(tool_path.parent / "licence" / "license.ql", previous_mtime, timeout)
    finally:
        if proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass


def generate_with_hidden_desktop(
    tool_path: Path,
    machine_code: str,
    days: int,
    timeout: float,
    previous_mtime: float | None,
) -> str:
    if Application is None or win32service is None:
        raise RuntimeError(
            f"pywinauto/pywin32 is required for hidden-desktop license automation: {PYWINAUTO_IMPORT_ERROR}"
        )

    desktop_name = f"QuanlanLicenseDesk{int(time.time() * 1000)}"
    desktop = win32service.CreateDesktop(desktop_name, 0, win32con.GENERIC_ALL, None)
    proc = None
    try:
        startupinfo = subprocess.STARTUPINFO()
        startupinfo.lpDesktop = desktop_name
        startupinfo.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        startupinfo.wShowWindow = 7  # SW_SHOWMINNOACTIVE on the hidden desktop.
        proc = subprocess.Popen(
            [str(tool_path)],
            cwd=str(tool_path.parent),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW,
            startupinfo=startupinfo,
        )

        app = Application(backend="win32").connect(process=proc.pid, timeout=10)
        deadline = time.time() + 12
        dialog = None
        while time.time() < deadline:
            wins = app.windows(visible_only=False, enabled_only=False)
            wins = [w for w in wins if "IME" not in w.window_text()]
            if wins:
                dialog = wins[0]
                break
            time.sleep(0.2)
        if dialog is None:
            raise RuntimeError("license_gen window was not created on hidden desktop")
        debug_log(f"hidden desktop window pid={proc.pid} title={dialog.window_text()} class={dialog.class_name()}")

        try:
            dialog.set_focus()
            time.sleep(0.3)
        except Exception:
            pass

        dialog.type_keys("^a", set_foreground=False)
        dialog.type_keys(machine_code, with_spaces=True, set_foreground=False)
        dialog.type_keys("{TAB}", set_foreground=False)
        dialog.type_keys("^a", set_foreground=False)
        dialog.type_keys(str(days), set_foreground=False)
        for _ in range(6):
            dialog.type_keys("{TAB}", set_foreground=False)
            time.sleep(0.05)
        dialog.type_keys("{SPACE}", set_foreground=False)
        time.sleep(0.8)
        debug_log("hidden desktop sent keys; waiting for license file")
        return wait_for_license_file(tool_path.parent / "licence" / "license.ql", previous_mtime, timeout)
    finally:
        if proc and proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        try:
            desktop.CloseDesktop()
        except Exception:
            pass


def generate_with_foreground_fallback(
    tool_path: Path,
    machine_code: str,
    days: int,
    timeout: float,
    previous_mtime: float | None,
) -> str:
    try:
        import pyautogui
        import pyperclip
    except Exception as exc:
        raise RuntimeError(f"Missing foreground GUI dependency: {exc}") from exc

    pyautogui.FAILSAFE = False
    proc = subprocess.Popen([str(tool_path)], cwd=str(tool_path.parent))
    time.sleep(2.0)
    wins = pyautogui.getWindowsWithTitle("license generation tool") or pyautogui.getWindowsWithTitle("license_gen")
    if wins:
        try:
            wins[0].activate()
            time.sleep(0.5)
        except Exception:
            pass
    try:
        pyperclip.copy(machine_code)
        pyautogui.hotkey("ctrl", "a")
        pyautogui.hotkey("ctrl", "v")
        pyautogui.press("tab")
        pyperclip.copy(str(days))
        pyautogui.hotkey("ctrl", "a")
        pyautogui.hotkey("ctrl", "v")
        for _ in range(6):
            pyautogui.press("tab")
            time.sleep(0.05)
        pyautogui.press("space")
        time.sleep(0.8)
        pyautogui.press("enter")
        return wait_for_license_file(tool_path.parent / "licence" / "license.ql", previous_mtime, timeout)
    finally:
        if proc.poll() is None:
            try:
                proc.terminate()
            except Exception:
                pass


def generate_with_gui(tool_path: Path, machine_code: str, days: int, timeout: float) -> str:
    if not tool_path.exists():
        raise FileNotFoundError(f"license_gen.exe not found: {tool_path}")

    license_file = tool_path.parent / "licence" / "license.ql"
    previous_mtime = license_file.stat().st_mtime if license_file.exists() else None
    if os.environ.get("QUANLAN_LICENSE_ALLOW_GUI") != "true":
        return generate_with_hidden_desktop(tool_path, machine_code, days, timeout, previous_mtime)

    try:
        return generate_with_controls(tool_path, machine_code, days, timeout, previous_mtime)
    except Exception:
        try:
            return generate_with_window_keys(tool_path, machine_code, days, timeout, previous_mtime)
        except Exception:
            if os.environ.get("QUANLAN_LICENSE_ALLOW_FOREGROUND_FALLBACK") != "true":
                raise
        if os.environ.get("QUANLAN_LICENSE_ALLOW_FOREGROUND_FALLBACK") != "true":
            raise
        # Explicit opt-in only: this fallback can steal focus and show windows.
        return generate_with_foreground_fallback(tool_path, machine_code, days, timeout, previous_mtime)


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate Quanlan neurorecorder license text via local license_gen.exe.")
    parser.add_argument("--machine-code", help="Machine/effective identifier.")
    parser.add_argument("--days", type=int, help="Validity days.")
    parser.add_argument("--text", help="Raw request text; machine code and optional days will be extracted.")
    parser.add_argument("--text-file", help="UTF-8 text file containing the raw request.")
    parser.add_argument("--default-days", type=int, default=365, help="Default validity days when no days are found.")
    parser.add_argument("--tool", default=str(DEFAULT_TOOL), help="Path to license_gen.exe.")
    parser.add_argument("--timeout", type=float, default=30.0, help="Seconds to wait for license.ql.")
    args = parser.parse_args()

    raw_text = args.text or ""
    if args.text_file:
        raw_text += "\n" + Path(args.text_file).read_text(encoding="utf-8", errors="replace")

    if args.machine_code:
        machine_code = args.machine_code.upper()
        if not MACHINE_CODE_RE.fullmatch(machine_code):
            raise SystemExit(f"Invalid machine code format: {machine_code}")
        days = args.days or parse_days(raw_text, args.default_days)
    else:
        machine_code, days = extract_request(raw_text, args.default_days)

    license_text = generate_with_gui(Path(args.tool), machine_code, days, args.timeout)
    sys.stdout.write(license_text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
