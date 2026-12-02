# -*- coding: utf-8 -*-
"""
扫描版 PDF OCR：用 PyMuPDF 渲染每页为图片，RapidOCR 识别中文，输出 JSON。
用法：python ocr.py <pdf路径> [--start N] [--end N] [--dpi 150]
输出：stdout 逐行 JSON，每行一页 {"page":N,"text":"...","chars":N}；进度写 stderr。
依赖：pymupdf(fitz)、rapidocr_onnxruntime、numpy（均在 workbuddy 默认 venv）。
"""
import sys, os, json, re, time

# 页眉/页脚/水印噪音：整行匹配即丢弃
NOISE_PATTERNS = [
    re.compile(r'ROBAM'), re.compile(r'老板'), re.compile(r'烹饪伙伴'),
    re.compile(r'开发质[曼叠量]管理'), re.compile(r'[&＄]\s*\d{3,}'),
    re.compile(r'^\s*\d{4,}\s*$'), re.compile(r'^\s*王伟\s*$'),
    re.compile(r'\d{2,4}\s*王伟'), re.compile(r'王伟\s*\d{2,4}'),
    re.compile(r'^\s*\d{4}[-/]\d{2}\s*$'),
]


def is_noise(line):
    s = line.strip()
    if not s:
        return True
    for p in NOISE_PATTERNS:
        if p.search(s):
            return True
    # 纯数字/纯符号短行
    if len(s) <= 6 and re.fullmatch(r'[\d\W_]+', s):
        return True
    return False


def clean(text):
    lines = []
    for ln in text.split('\n'):
        if is_noise(ln):
            continue
        # 行内水印残留：去掉常见粘连词
        ln = re.sub(r'(ROBAM老板|你的Ai烹饪伙伴|你的AI烹饪伙伴)', '', ln)
        ln = re.sub(r'开发质[曼叠量]管理\s*[&＄]?\s*\d*', '', ln)
        ln = re.sub(r'王伟\s*\d{3,}', '', ln)
        ln = ln.strip()
        if ln:
            lines.append(ln)
    return '\n'.join(lines)


def main():
    args = sys.argv[1:]
    if not args:
        print(json.dumps({'error': 'missing pdf path'}, ensure_ascii=False))
        return 1
    pdf = args[0]
    start, end, dpi = 1, 0, 150
    for i, a in enumerate(args):
        if a == '--start' and i + 1 < len(args): start = int(args[i + 1])
        if a == '--end' and i + 1 < len(args): end = int(args[i + 1])
        if a == '--dpi' and i + 1 < len(args): dpi = int(args[i + 1])

    import fitz
    import numpy as np
    from rapidocr_onnxruntime import RapidOCR

    doc = fitz.open(pdf)
    total = len(doc)
    if end <= 0 or end > total: end = total
    ocr = RapidOCR()
    t0 = time.time()
    for pno in range(start - 1, end):
        page = doc[pno]
        pix = page.get_pixmap(matrix=fitz.Matrix(dpi / 72, dpi / 72))
        img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
        result, _ = ocr(img)
        raw = '\n'.join([r[1] for r in (result or [])])
        text = clean(raw)
        print(json.dumps({'page': pno + 1, 'text': text, 'chars': len(text)}, ensure_ascii=False), flush=True)
        print(f'[OCR] 第{pno+1}/{end}页 {len(text)}字 累计{time.time()-t0:.1f}s', file=sys.stderr, flush=True)
    doc.close()
    return 0


if __name__ == '__main__':
    sys.exit(main())
