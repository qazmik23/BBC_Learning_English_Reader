from io import BytesIO
from typing import Any

from openpyxl import Workbook


def build_lexilize_xlsx(rows: list[dict[str, Any]]) -> BytesIO:
    """Build an in-memory .xlsx workbook formatted for Lexilize import."""
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "Vocabulary"

    sheet.append(["Word/Phrase", "Translation", "Context Example"])
    for row in rows:
        sheet.append(
            [
                row.get("term", ""),
                row.get("translation", ""),
                row.get("context_example", ""),
            ]
        )

    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return output
