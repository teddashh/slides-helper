const fallback = { id: 'editorial', name: 'Editorial', background: '#f5f0e6', foreground: '#26241e', accent: '#a84432', font: 'Georgia' };
export function themeName(theme, lang = 'zh') {
  if (typeof theme?.name === 'object') return theme.name[lang] || theme.name.en || theme.id;
  return (lang === 'en' && theme?.nameEn) || theme?.name || theme?.id || fallback.name;
}
export function safeTheme(candidate = fallback) {
  const hex = /^#[0-9a-f]{6}$/i;
  return { ...candidate,
    background: hex.test(candidate.background) ? candidate.background : fallback.background,
    foreground: hex.test(candidate.foreground) ? candidate.foreground : fallback.foreground,
    accent: hex.test(candidate.accent) ? candidate.accent : fallback.accent,
    font: /^[a-zA-Z0-9 ,'-]{1,100}$/.test(candidate.font || '') ? candidate.font : 'Georgia',
    cover: typeof candidate.cover === 'string' && /^(?:\.\/)?(?:templates\/)?(?:images\/)?[a-zA-Z0-9_./-]+\.(?:png|jpg|jpeg|webp)$/.test(candidate.cover) && !candidate.cover.includes('..') ? candidate.cover : ''
  };
}
export function coverURL(cover) {
  if (!cover) return '';
  return cover.startsWith('templates/') || cover.startsWith('./templates/') ? cover : `./templates/${cover.replace(/^\.\//, '')}`;
}
export function renderSlide(container, slide, theme, index = 0, total = 1, title = '') {
  const t = safeTheme(theme);
  if (typeof slide.image === 'string' && /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(slide.image)) {
    const img = document.createElement('img'); img.src = slide.image; img.alt = slide.title; img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;background:white'; container.replaceChildren(img); return;
  }
  const root = document.createElement('article');
  root.className = `slide layout-${['title','bullets','split','quote','section'].includes(slide.layout) ? slide.layout : 'bullets'}`;
  root.style.setProperty('--slide-bg', t.background);
  root.style.setProperty('--slide-ink', t.foreground);
  root.style.setProperty('--slide-accent', t.accent);
  root.style.setProperty('--slide-font', t.font);
  if (t.cover && ['title','section'].includes(slide.layout)) {
    const art = document.createElement('img'); art.className = 'slide-art'; art.src = coverURL(t.cover); art.alt = ''; root.append(art);
  }
  const content = document.createElement('div'); content.className = 'slide-content';
  const eyebrow = document.createElement('div'); eyebrow.className = 'slide-eyebrow'; eyebrow.textContent = title;
  const rule = document.createElement('div'); rule.className = 'slide-rule';
  const heading = document.createElement('h1'); heading.textContent = slide.title;
  const body = document.createElement('div'); body.className = 'slide-body'; body.textContent = slide.body;
  content.append(eyebrow, rule, heading, body);
  const footer = document.createElement('div'); footer.className = 'slide-footer';
  const name = document.createElement('span'); name.textContent = title;
  const page = document.createElement('span'); page.textContent = `${String(index + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  footer.append(name, page); root.append(content, footer); container.replaceChildren(root);
}
export function drawTracks(canvas, tracks, until = Infinity) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const track of tracks || []) {
    ctx.strokeStyle = /^#[0-9a-f]{6}$/i.test(track.color) ? track.color : '#d64d36';
    ctx.lineWidth = Math.max(1, Math.min(20, Number(track.width) || 4)); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    let count = 0;
    for (const point of track.points || []) {
      if (point.t > until) break;
      const x = Math.max(0, Math.min(1, Number(point.x) || 0)) * canvas.width;
      const y = Math.max(0, Math.min(1, Number(point.y) || 0)) * canvas.height;
      if (!count++) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
