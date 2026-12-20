"""Build the static REPL payload from this project's App Inventor export."""
import hashlib
import json
from pathlib import Path
import re
from xml.etree import ElementTree as ET
from zipfile import ZipFile

root = Path(__file__).parent
archive = root / "project.aia"
with ZipFile(archive) as z:
    files = [n for n in z.namelist() if not n.endswith("/")]
    screens = [n for n in files if n.endswith(".scm")]
    if len(screens) != 1 or not screens[0].endswith("/Screen1.scm") or any(n.startswith("assets/") for n in files):
        raise ValueError("Expected Screen1 only, without assets or extensions")
    scm = z.read(screens[0]).decode()
    form = json.loads(scm.split("$JSON", 1)[1].rsplit("|#", 1)[0])["Properties"]
    blocks = ET.fromstring(z.read(screens[0][:-3] + "bky"))

quote = json.dumps
names = {}
lines = []
form.setdefault("Sizing", "Responsive")
form.setdefault("ShowListsAsJson", "True")
numbers = {"Height", "Width", "AlignHorizontal", "AlignVertical"}
flags = {"ActionBar", "ShowStatusBar", "TitleVisible", "ShowListsAsJson",
         "UsesCamera", "UsesLocation", "UsesMicrophone", "IgnoreSslErrors"}
strings = {"AppName", "ScreenOrientation", "Sizing", "Title", "HomeUrl", "Text", "Hint"}

def component(obj, parent=None):
    name, kind = obj["$Name"], obj["$Type"]
    if kind not in {"Form", "HorizontalArrangement", "WebViewer", "Button", "TextBox", "Notifier"}:
        raise ValueError(kind)
    if name in names or not re.fullmatch("[A-Za-z][A-Za-z0-9_]*", name):
        raise ValueError(name)
    names[name] = kind
    start = (f"add-component {parent} com.google.appinventor.components.runtime.{kind} {name}"
             if parent else "do-after-form-creation")
    setters = []
    for key, val in sorted(obj.items()):
        if key.startswith("$") or key == "Uuid":
            continue
        if key in numbers:
            value, tag = int(val), "number"
        elif key in flags:
            value, tag = {"True": "#t", "False": "#f"}[val], "boolean"
        elif key in strings:
            value, tag = quote(val), "text"
        else:
            raise ValueError(key)
        setters.append(f"(set-and-coerce-property! '{name} '{key} {value} '{tag})")
    lines.append("(" + " ".join([start] + setters) + ")")
    for child in obj.get("$Components", []):
        component(child, name)

component(form)
methods = {"CanGoBack": 0, "CanGoForward": 0, "GoBack": 0, "GoForward": 0,
           "GoToUrl": 1, "ShowMessageDialog": 3}
events = {"PageLoaded": "$url", "Click": "", "Initialize": ""}

def compile_block(b):
    if b is None or b.get("disabled") == "true":
        raise ValueError("Missing or disabled block")
    kind = b.get("type")
    def input_block(key):
        return compile_block(b.find(f"{{*}}*[@name='{key}']/{{*}}block"))
    if kind == "text":
        return quote(b.findtext("{*}field[@name='TEXT']", ""))
    if kind == "controls_if":
        if len(b.findall("{*}statement")) != 1:
            raise ValueError("Only simple if supported")
        code = f"(if {input_block('IF0')} (begin {input_block('DO0')}))"
    else:
        m = b.find("{*}mutation").attrib
        name = m["instance_name"]
        if names[name] != m["component_type"]:
            raise ValueError(name)
        if kind == "component_event":
            event = m["event_name"]
            code = f"(define-event {name} {event} ({events[event]}) (set-this-form) {input_block('DO')})"
        elif kind == "component_method":
            method = m["method_name"]
            args = [input_block(f"ARG{i}") for i in range(methods[method])]
            types = " ".join(["text"] * len(args))
            code = f"(call-component-method '{name} '{method} (*list-for-runtime* {' '.join(args)}) '({types}))"
        elif kind == "component_set_get" and m["property_name"] in ("Text", "CurrentUrl"):
            prop = m["property_name"]
            code = (f"(get-property '{name} '{prop})" if m["set_or_get"] == "get" else
                    f"(set-and-coerce-property! '{name} '{prop} {input_block('VALUE')} 'text)")
        else:
            raise ValueError(kind)
    after = b.find("{*}next/{*}block")
    return code if after is None else code + "\n" + compile_block(after)

messages = ["(clear-current-form)", '(set-form-name "Screen1")', "\n".join(lines), "(init-runtime)"]
for block in blocks.findall("{*}block"):
    if block.get("type") != "component_event":
        raise ValueError(block.get("type"))
    messages.append(compile_block(block))
messages.append("(call-Initialize-of-components " + " ".join("'" + n for n in names) + ")")
payload = dict(sha256=hashlib.sha256(archive.read_bytes()).hexdigest(), messages=messages)
(root / "preview.json").write_text(json.dumps(payload, indent=2) + "\n")
