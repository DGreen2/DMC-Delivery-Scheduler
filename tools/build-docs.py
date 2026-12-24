"""Rebuilds the Word versions of the user guides from the Markdown sources.

    python tools/build-docs.py

The .md files are the source of truth; edit those, then run this. Needs: pip install python-docx
For a PDF, open the .docx in Word and use Save As > PDF.
"""
import pathlib, subprocess, sys

root = pathlib.Path(__file__).resolve().parent.parent
for md, docx in (("ADMIN-GUIDE.md", "DMC-Admin-Guide.docx"), ("DRIVER-GUIDE.md", "DMC-Driver-Guide.docx")):
    subprocess.run([sys.executable, str(root / "tools" / "md2docx.py"), str(root / md), str(root / docx)], check=True)
