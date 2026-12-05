#!/usr/bin/env python3
"""
只读解析 Illustrator 保存的 PDF 兼容文件，输出图层、矢量路径分组和文本标注。
用于对照样本反推八边封几何参数（见 docs/params.md）。

依赖: pip install pymupdf
用法: python tools/analyze_sample.py <file.ai>
"""
import collections
import sys

import fitz

PT2MM = 25.4 / 72


def main():
    if len(sys.argv) < 2:
        print("用法: python tools/analyze_sample.py <file.ai>")
        return 1

    path = sys.argv[1]
    doc = fitz.open(path)
    print("页数:", doc.page_count)
    for i, page in enumerate(doc):
        print(
            "page %d: %.2f x %.2f mm" % (
                i,
                page.rect.width * PT2MM,
                page.rect.height * PT2MM,
            )
        )

    ocgs = doc.get_ocgs() or {}
    print("\nOCG 图层:")
    for xref, info in ocgs.items():
        print(" ", xref, info.get("name"), "on=", info.get("on"))

    page = doc[0]
    height = page.rect.height
    drawings = page.get_drawings()
    print("\n矢量路径:", len(drawings))

    groups = collections.defaultdict(int)
    for d in drawings:
        key = (
            round(d.get("width") or 0, 3),
            str(d.get("color")),
            str(d.get("dashes")),
            str(d.get("layer")),
        )
        groups[key] += 1

    print("\n分组: 数量 | 线宽pt | 颜色 | 虚线 | 图层")
    for key, count in sorted(groups.items(), key=lambda kv: -kv[1])[:30]:
        print(count, "|", key[0], "|", key[1], "|", key[2], "|", key[3])

    print("\n文本标注 (mm, y 自下而上):")
    for word in page.get_text("words"):
        x0, y0, x1, y1, text = word[0], word[1], word[2], word[3], word[4]
        print(
            "%-20s x=%.2f..%.2f y=%.2f..%.2f" % (
                repr(text),
                x0 * PT2MM,
                x1 * PT2MM,
                (height - y1) * PT2MM,
                (height - y0) * PT2MM,
            )
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
