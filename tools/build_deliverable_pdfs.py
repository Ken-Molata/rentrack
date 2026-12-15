import re, sys, subprocess, os, html as H
import markdown
from pypdf import PdfReader, PdfWriter

S = '/tmp/claude-0/s/768748525030/scratchpad'
MD = S + '/md'
OUT = '/home/user/deliverables'
MEMBERS = ['John Kent Molata', 'Joshua Pielago', 'Justen San Gabriel', 'Khurt Jayson Vita']
PROJECT = 'RentTrack: A Web-Based Vendor and Unit Management System for a Single Property Office'

CSS = """
@page { size: Letter; margin: 1in; }
body{font-family:Arial,Helvetica,sans-serif;font-size:12pt;color:#000;line-height:1.45;margin:0}
*{color:#000 !important}
h1,h2,h3,h4{font-family:Arial,Helvetica,sans-serif;page-break-after:avoid;break-after:avoid}
h2{font-size:15pt;margin:0 0 12px 0;padding-top:4px}
h3{font-size:13pt;margin:18px 0 8px 0}
h4{font-size:12pt;margin:14px 0 6px 0}
h2.brk{page-break-before:always;break-before:page}
h2.first{page-break-before:auto}
p,li{text-align:justify;margin:0 0 9px 0}
ul,ol{margin:0 0 10px 0;padding-left:26px}
table{border-collapse:collapse;width:100%;margin:8px 0 14px 0;page-break-inside:auto}
tr{page-break-inside:avoid;break-inside:avoid}
td,th{overflow-wrap:break-word;border:1px solid #000;padding:4px 6px;font-size:10.5pt;text-align:left;vertical-align:top;line-height:1.3}
th{background:#e6e6e6;font-weight:bold}
td p,th p{text-align:left;margin:0}
code,pre{font-family:'Courier New',monospace;font-size:10pt}
pre{white-space:pre-wrap;border:1px solid #000;padding:6px;page-break-inside:avoid}
a{text-decoration:none}
img{max-width:100%;max-height:7.4in}
figure{margin:0 0 12px 0;page-break-inside:avoid;text-align:center}
figure img{border:1px solid #000} figcaption{font-size:10.5pt;margin-top:4px;text-align:center}
.part{page-break-before:always}
.tester{text-align:center;font-weight:bold;margin:18px 0 12px 0;border-top:1px solid #000;border-bottom:1px solid #000;padding:6px 0}
.toc h2{text-align:center}
.toc .row{display:flex;align-items:baseline;margin:0 0 5px 0}
.toc .row.l3{padding-left:28px;font-size:11.5pt}
.toc .row.l2{font-weight:bold;margin-top:7px}
.toc .t{flex:0 1 auto} .toc .dots{flex:1 1 auto;border-bottom:1px dotted #000;margin:0 4px;transform:translateY(-4px)}
.toc .n{flex:0 0 auto;min-width:18px;text-align:right}
.cover{text-align:center;height:9in;display:flex;flex-direction:column;justify-content:space-between}
.cover .top{padding-top:.3in;font-size:13pt;line-height:1.6}
.cover .title{font-size:20pt;font-weight:bold;line-height:1.3}
.cover .doc{font-size:16pt;font-weight:bold;margin-top:18px}
.cover .mid{font-size:12pt;line-height:1.7}
.cover .bot{font-size:12pt;line-height:1.7;padding-bottom:.2in}
"""

def cover_html(doctype):
    names = '<br>'.join(MEMBERS)
    return f"""<div class="cover">
<div class="top">Naga College Foundation<br>College of Computer Studies<br>Bachelor of Science in Computer Science</div>
<div><div class="title">{PROJECT}</div><div class="doc">{doctype}</div></div>
<div class="mid">A Requirement Submitted in Partial Fulfillment of the Course<br><b>AI-Driven Software Engineering</b><br>BSCS-4A</div>
<div class="bot"><b>Submitted by:</b><br>{names}<br><br><b>Submitted to:</b><br>Marichris Remiter<br><br>December 2026</div>
</div>"""

def cut_from(txt, marker):
    i = txt.find(marker)
    assert i >= 0, marker
    return txt[i:]

def fix_md(t):
    # numbered steps inside table cells go on their own lines
    out = []
    for line in t.split('\n'):
        if line.startswith('|'):
            line = re.sub(r'(?<=[^\s|]) +(\d{1,2})\\\. ', r'<br>\1. ', line)
        out.append(line)
    t = '\n'.join(out)
    t = t.replace('https\\://', 'https://')
    return t

def md_to_html(t):
    return markdown.markdown(t, extensions=['tables', 'fenced_code', 'sane_lists'])

def post(html_body):
    # 2 column key/value tables: the first row is data, not a header
    def kv(m):
        tbl = m.group(0)
        heads = re.findall(r'<th[^>]*>(.*?)</th>', tbl, re.S)
        if len(heads) == 2 and '<td><strong>' in tbl and not heads[0].startswith('<strong>') and len(re.findall(r'<td>(?!<strong>)', tbl)) <= len(re.findall(r'<tr>', tbl)):
            tbl = re.sub(r'<thead>\s*<tr>\s*<th[^>]*>(.*?)</th>\s*<th[^>]*>(.*?)</th>\s*</tr>\s*</thead>',
                         r'<tbody><tr><td><strong>\1</strong></td><td>\2</td></tr></tbody>', tbl, flags=re.S)
        return tbl
    html_body = re.sub(r'<table>.*?</table>', kv, html_body, flags=re.S)
    def txt(m):
        t = m.group(1)
        t = re.sub(r'[^\s]{22,}', lambda k: re.sub(r'([/_.@=&?,])', '\\1\u200b', k.group(0)), t)
        t = re.sub(r'\b([A-Z]{1,3}\d?-\d{1,4}[a-z]?)\b', r'<span style="white-space:nowrap">\1</span>', t)
        return '>' + t + '<'
    html_body = re.sub(r'>([^<>]+)<', txt, html_body)
    html_body = html_body.replace('—', ', ').replace('–', ' to ')
    return html_body

# ---------- sources ----------
def src(n):
    return open(f'{MD}/{n}.md', encoding='utf-8').read()

def d01():
    return md_to_html(fix_md(cut_from(src('01'), '## **Chapter 1')))

def d02():
    w = open('/home/user/docs/03-SYSTEM-WORKFLOW.md').read()
    w = re.sub(r'<!--.*?-->', '', w, flags=re.S)
    w = w.replace('# RentTrack System Workflow', '', 1)
    w = re.sub(r'^Dec 10, 2026 .*$', '', w, count=1, flags=re.M)
    sm = open('/home/user/docs/05-SCREEN-MAP.md').read()
    sm = sm.replace('# 05. Screen map', '## 11. Screen Map', 1)
    k = [0]
    def sub(m):
        k[0] += 1
        return f'### 11.{k[0]} {m.group(1)}'
    sm = re.sub(r'^## (?!11\.)(.*)$', sub, sm, flags=re.M)
    intro = ("## Introduction\n\nThis document contains the planning and design of RentTrack. "
             "Sections 1 to 10 describe the system workflow: every rule, threshold, message and branch that the "
             "application follows, organized by module. Section 11 is the screen map, which links each designed screen to its "
             "route, the role that may open it, the workflow section it implements and the database tables it uses. "
             "The database design is presented separately in the Entity Relationship Diagram and Database Description.\n\n")
    return md_to_html(fix_md(intro + w + '\n\n' + sm))

def d03():
    t = cut_from(src('03'), '## **1\\. Overview')
    t = t.replace('![][image1]', '<img src="file:///home/user/docs/erd.png" style="width:100%;border:1px solid #000">', 1)
    return md_to_html(fix_md(t))

def d04():
    t = cut_from(src('04'), '# **John Kent Molata**')
    parts = {1: 'Sections 1 to 5', 2: 'Sections 6 to 10', 3: 'Sections 11 to 17'}
    k = [0]
    def tester(m):
        k[0] += 1
        return f'<p class="tester">Tester for {parts[k[0]]}: {m.group(1)}</p>'
    t = re.sub(r'^# \*\*(.+?)\*\*\s*$', tester, t, flags=re.M)
    return md_to_html(fix_md(t))

def d05():
    return md_to_html(fix_md(cut_from(src('05'), '## **1\\. Introduction')))

def d06():
    return md_to_html(fix_md(cut_from(src('06'), '## **1\\. Summary')))

def d07():
    return md_to_html(fix_md(cut_from(src('07'), '## **1\\. Introduction')))

def d08():
    t = src('08')
    t = t.split('\n', 1)[1]  # drop title
    t = '## **1\\. Introduction**\n' + t
    t = re.sub(r'^## \*\*Demo accounts \(password Demo@2026\\! for every account\)\*\*',
               '## **2\\. Demo Accounts**\n\nEvery demo account uses the password Demo@2026!.', t, flags=re.M)
    t = t.replace('## **Part 1\\. Tester: John Kent Molata**', '## **3\\. Part 1 Test Cases (Tester: John Kent Molata)**')
    t = t.replace('## **Part 2\\. Tester: John Kent Molata**', '## **4\\. Part 2 Test Cases (Tester: John Kent Molata)**')
    t = t.replace('## **Part 3\\. Tester: Joshua Pielago**', '## **5\\. Part 3 Test Cases (Tester: Joshua Pielago)**')
    t = t.replace('## **Defect Log**', '## **6\\. Defect Log**')
    t = t.replace('## **Sign-off**', '## **7\\. Sign-off**')
    return md_to_html(fix_md(t))

def d09():
    t = cut_from(src('09'), '## **Chapter 1')
    t = t[:t.find('## **Appendix A')]
    t = t.replace(' The complete list of all 56 prompts is in Appendix A.', ' Only the prompts that shaped a decision, a correction or a deliverable are listed; the full session history is kept in the repository records described in Chapter 7.')
    return md_to_html(fix_md(t))

def d10():
    h = open(S + '/demo.html', encoding='utf-8').read()
    body = h[h.find('</div>', h.find('class="cover"')) + 6:h.rfind('</body>')]
    body = body.replace('<h2>How to see the system</h2>', '<h2>Introduction</h2>', 1)
    # chapters already sit inside div.part
    body = body.replace('<div class="part"><h2>', '<div><h2 class="brk">')
    return body

def d13():
    sys.path.insert(0, S)
    from d13 import d13_md
    return md_to_html(d13_md())

DOCS = [
    ('01', 'Project Proposal', d01, True),
    ('02', 'Planning and Design Documents', d02, True),
    ('03', 'ERD and Database Description', d03, True),
    ('04', 'User Guide', d04, False),
    ('05', 'Installation and Configuration Guide', d05, True),
    ('06', 'Testing Report', d06, True),
    ('07', 'Test Scenarios, Test Cases and Results', d07, True),
    ('08', 'Functional Test Plan and Results', d08, True),
    ('09', 'AI Usage and Prompting Documentation', d09, True),
    ('10', 'System Demonstration', d10, False),
    ('13', 'UI and UX Design Documents', d13, True),
]

def norm(s):
    return re.sub(r'[^a-z0-9]', '', H.unescape(re.sub(r'<[^>]+>', '', s)).lower())

def build(num, doctype, fn, chapter_breaks, pw):
    body = post(fn())
    heads = []
    def addid(m):
        lvl, attrs, inner = m.group(1), m.group(2), m.group(3)
        i = len(heads)
        heads.append((int(lvl), re.sub(r'<[^>]+>', '', inner).strip()))
        cls = ''
        if lvl == '2' and chapter_breaks:
            cls = ' class="brk"'
        if 'class=' in attrs:
            cls = ''
        return f'<h{lvl} id="h{i}"{attrs}{cls}>{inner}</h{lvl}>'
    body = re.sub(r'<h([23])([^>]*)>(.*?)</h\1>', addid, body, flags=re.S)
    n3 = sum(1 for l, _ in heads if l == 3)
    levels = (2, 3) if n3 <= 45 else (2,)

    def page(toc_nums):
        rows = []
        for i, (l, t) in enumerate(heads):
            if l not in levels: continue
            n = toc_nums.get(i, '') if toc_nums else '00'
            rows.append(f'<div class="row l{l}"><span class="t">{H.escape(H.unescape(t))}</span><span class="dots"></span><span class="n">{n}</span></div>')
        toc = '<div class="toc"><h2 class="first">Table of Contents</h2>' + ''.join(rows) + '</div><div style="page-break-after:always"></div>'
        b = body if toc_nums else '<div style="position:absolute;font-size:2px">ZQBODYSTARTQZ</div>' + body
        return f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{toc}{b}</body></html>'

    footer = '<div style="font-family:Arial;font-size:10pt;width:100%;text-align:center;color:#000"><span class="pageNumber"></span></div>'
    def render(htmltext, path, numbers=True):
        f = f'{S}/gen_{num}.html'
        open(f, 'w', encoding='utf-8').write(htmltext)
        subprocess.run(['node', S + '/render.cjs', f, path, '1' if numbers else '0'], check=True)

    tmp = f'{S}/gen_{num}_body.pdf'
    render(page(None), tmp)
    # find heading pages
    r = PdfReader(tmp)
    texts = [norm(pg.extract_text() or '') for pg in r.pages]
    # toc pages: skip pages until first heading after toc
    nums = {}
    cur = next(j for j, tx in enumerate(texts) if 'zqbodystartqz' in tx)
    for i, (l, t) in enumerate(heads):
        key = norm(t)[:40]
        for j in range(cur, len(texts)):
            if key and key in texts[j]:
                nums[i] = j + 1; cur = j; break
        else:
            nums[i] = nums.get(i - 1, '')
            print('  not found:', t)
    render(page(nums), tmp)
    r2 = PdfReader(tmp)
    assert len(r2.pages) == len(r.pages), 'toc changed length'
    cov = f'{S}/gen_{num}_cover.pdf'
    render(f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>{CSS}</style></head><body>{cover_html(doctype)}</body></html>', cov, numbers=False)
    w = PdfWriter()
    for pg in PdfReader(cov).pages[:1]: w.add_page(pg)
    for pg in r2.pages: w.add_page(pg)
    w.add_metadata({'/Title': f'RentTrack {doctype}', '/Author': ', '.join(MEMBERS)})
    out = f'{OUT}/{num} {doctype}.pdf'
    w.write(out)
    print(num, doctype, len(r2.pages) + 1, 'pages')

if __name__ == '__main__':
    only = sys.argv[1:]
    for num, doctype, fn, cb in DOCS:
        if only and num not in only: continue
        build(num, doctype, fn, cb, None)
