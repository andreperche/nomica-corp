{
const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;
root.classList.add('js');
if (!rm && window.Lenis) {
  try { new Lenis({ autoRaf: true, anchors: { offset: -68 } }); root.classList.add('smooth'); } catch (e) {}
}
// formulário de contato: abre o e-mail com os campos preenchidos (sem servidor)
const en = root.lang === 'en';
document.querySelectorAll('form.f').forEach(f => f.addEventListener('submit', e => {
  e.preventDefault();
  const d = new FormData(f);
  const body = en
    ? `Name: ${d.get('nome')}\nCompany: ${d.get('empresa')}\nEmail: ${d.get('email')}\n\nProcess I want to automate:\n${d.get('processo')}`
    : `Nome: ${d.get('nome')}\nEmpresa: ${d.get('empresa')}\nE-mail: ${d.get('email')}\n\nProcesso que quero automatizar:\n${d.get('processo')}`;
  location.href = `mailto:${f.dataset.to}?subject=${encodeURIComponent(en ? 'Nomica demo request' : 'Agendar demonstração da Nomica')}&body=${encodeURIComponent(body)}`;
}));
}
