import copy
from pptx import Presentation
from pptx.util import Emu, Pt, Inches
from pptx.dml.color import RGBColor
SH="/Users/sarsembaevadilbek/Library/Application Support/Claude/scratch-workspaces/3836c1d0-1d92-4af6-bee7-d422389d5cf2/af92bd82-2d82-4e86-ae23-8ac0f7455a70/scratch-2026-12-04-a15540/docs/shots/"
prs=Presentation('template.pptx')
s1,s2,s3=prs.slides

def set_first_run(shape, text):
    p=shape.text_frame.paragraphs[0]
    p.runs[0].text=text
    for r in p.runs[1:]: r.text=''

# slide 1
for sh in s1.shapes:
    if not sh.has_text_frame: continue
    t=sh.text_frame.text.strip()
    if t=='название кейса': set_first_run(sh,'AYAZ RUSH')
    elif t=='номер команды': set_first_run(sh,'Кейс «Игра»  ·  Команда № ___\nАяз Ата спешит с подарками на Медеу за три минуты')

def para(tf, text, size, bold=False, first=False, space_after=4, color=None):
    p = tf.paragraphs[0] if first else tf.add_paragraph()
    p.space_after = Pt(space_after)
    r = p.add_run(); r.text = text; r.font.size = Pt(size); r.font.bold = bold
    if color: r.font.color.rgb = RGBColor.from_string(color)
    return p

def bullets(tf, items, size):
    for it in items:
        p = tf.add_paragraph(); p.space_after = Pt(3)
        r = p.add_run(); r.text = '• ' + it; r.font.size = Pt(size)

# slide 2
body = [sh for sh in s2.shapes if sh.has_text_frame and 'ресурсы' in sh.text_frame.text][0]
tf = body.text_frame
for p in list(tf.paragraphs)[1:]:
    p._p.getparent().remove(p._p)
tf.paragraphs[0].runs[0].text = ('Браузерная 3D-игра. Твист «Три минуты» — это часы и лавина: Аяз Ата на сноуборде спускается '
    'с Шымбулака к Медеу и должен раздать 25 подарков раньше, чем сойдёт лавина. Трюк с трамплина сам бросает подарок в дом, '
    '60 арок держат комбо, на развилках — казахские мини-игры (асық ату, шаңырақ, бәйге, мерген), письма детей из городов '
    'Казахстана дают задания, а трасса каждый раз генерируется заново из сида.')
for r in tf.paragraphs[0].runs: r.font.size = Pt(12)
body.height = Emu(int(Inches(1.15)))
tf.word_wrap = True

top = body.top + body.height + Emu(int(Inches(0.1)))
colw = Emu(int(Inches(4.25))); h = Emu(int(Inches(5.45))) - top
for i,(title,items) in enumerate([
  ('Какие ресурсы были использованы?', [
    'Three.js r170 (MIT) — 3D и свои шейдеры кадра: cel shading, контур, дизеринг, северное сияние',
    'JavaScript (ES-модули) и esbuild — вся игра в одном файле меньше 2 МБ',
    'Web Audio API — 5 треков и все звуки синтезированы в коде; «Jingle Bells» (Дж. Пьерпонт, 1857, общественное достояние) на домбре',
    'Kenney Holiday Kit 2.0 (CC0) — 25 моделей: ёлки, камни, детали сруба',
    'GitHub и GitHub Pages — код и игра по ссылке',
    'Claude Code (ИИ-агенты) — генерация трассы, квесты, ревью кода, автотесты автопилотом']),
  ('Какие результаты получили', [
    'Законченный заезд на 3 минуты: старт, 25 подарков, деревня раньше лавины — победа или поражение, результат, «Ещё раз»',
    'Режимы «Доставка», «Фрирайд», «Трюк-атака»; Снегурочка — сложный режим',
    '60 арок, 8 трюков по направлениям и круговые «Құйын» и «Боран»',
    'Письма детей — квесты с наградой, лавка за печенье, рекорды',
    'Процедурная генерация трассы из сида, «Трасса дня»',
    'Казахский, русский, английский; телефон и клавиатура; ~58 FPS'])]):
    box = s2.shapes.add_textbox(body.left + i*(colw + Emu(int(Inches(0.2)))), top, colw, h)
    t = box.text_frame; t.word_wrap = True
    para(t, title, 13, bold=True, first=True, space_after=6)
    bullets(t, items, 10.5)

# slide 3
body3 = [sh for sh in s3.shapes if sh.has_text_frame and sh.is_placeholder and sh.placeholder_format.idx == 1][0]
tf3 = body3.text_frame
for p in list(tf3.paragraphs)[1:]:
    p._p.getparent().remove(p._p)
p0 = tf3.paragraphs[0]
if p0.runs: p0.runs[0].text = 'Играть: kskbllt.github.io/ayaz-rush   ·   Код: github.com/kskbllt/ayaz-rush'
else:
    r = p0.add_run(); r.text = 'Играть: kskbllt.github.io/ayaz-rush   ·   Код: github.com/kskbllt/ayaz-rush'
for r in p0.runs: r.font.size = Pt(14); r.font.bold = True
pc = para(tf3, 'Руль — стрелки или A/D, прыжок — Пробел, трюк — стрелки в воздухе. На телефоне — пальцем.', 12)
from pptx.oxml.ns import qn
ppr = pc._p.get_or_add_pPr(); ppr.set('marL','0'); ppr.set('indent','0')
for b in ppr.findall(qn('a:buChar'))+ppr.findall(qn('a:buAutoNum')): ppr.remove(b)
from lxml import etree
ppr.insert(0, etree.SubElement(ppr, qn('a:buNone')))
body3.height = Emu(int(Inches(0.8)))
shots = [('rush-gift-throw.png','Трюк с трамплина отправляет подарок в дом'),
         ('rush-fork-asyk.png','Развилка: мини-игра «Асық ату», письмо выполнено'),
         ('rush-finish.png','Финиш в деревне на Медеу раньше лавины')]
pw = Emu(int(Inches(3.0))); ph = Emu(int(pw*720/1280)); gap = Emu(int(Inches(0.16)))
y = body3.top + body3.height + Emu(int(Inches(0.15)))
for i,(f,cap) in enumerate(shots):
    x = body3.left + i*(pw+gap)
    pic = s3.shapes.add_picture(SH+f, x, y, pw, ph)
    pic.name = 'Скриншот: ' + cap
    pic._element.nvPicPr.cNvPr.set('descr', cap)
    cb = s3.shapes.add_textbox(x, y+ph+Emu(int(Inches(0.05))), pw, Emu(int(Inches(0.45))))
    cb.text_frame.word_wrap = True
    para(cb.text_frame, cap, 11, first=True, color='595959')
prs.save('AYAZ_RUSH_pitch.pptx')
print('saved')
