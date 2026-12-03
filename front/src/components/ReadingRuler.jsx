// Règle de lecture : une bande claire suit la ligne lue, le reste s'estompe.
// Ordinateur : elle suit la souris avec un ressort (elle rattrape le pointeur
// sans à-coup). Téléphone : posée aux deux cinquièmes de l'écran, le texte
// défile dessous. Aucun écouteur sur le défilement : rien ne gêne le doigt.
import { useRef, useEffect } from 'react';
import './ReadingRuler.css';

const RAIDEUR = 420;      // ressort : rappel
const AMORTISSEMENT = 38; // ressort : frein (amorti critique ≈ 2·√raideur)

function ReadingRuler() {
  const conteneur = useRef(null);
  const bande = useRef(null);

  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const tactile = window.matchMedia?.('(hover: none)').matches;
    let cible = el.clientHeight * 0.4;
    let y = cible;
    let v = 0;
    let raf = null;
    let avant = 0;

    const poser = (val) => {
      const h = el.clientHeight;
      el.style.setProperty('--regle-y', `${Math.max(0, Math.min(h, val))}px`);
    };
    const pas = (t) => {
      const dt = Math.min(0.032, (t - (avant || t)) / 1000) || 0.016;
      avant = t;
      const a = RAIDEUR * (cible - y) - AMORTISSEMENT * v;
      v += a * dt;
      y += v * dt;
      poser(y);
      if (Math.abs(cible - y) < 0.3 && Math.abs(v) < 0.3) { y = cible; poser(y); raf = null; avant = 0; return; }
      raf = requestAnimationFrame(pas);
    };
    const viser = (val) => {
      cible = val;
      if (reduit) { y = cible; poser(y); return; }
      if (!raf) raf = requestAnimationFrame(pas);
    };
    const surSouris = (e) => {
      const r = el.getBoundingClientRect();
      viser(e.clientY - r.top);
    };
    const surTaille = () => { if (tactile) { y = cible = el.clientHeight * 0.4; poser(y); } };

    poser(y);
    if (!tactile) window.addEventListener('mousemove', surSouris, { passive: true });
    window.addEventListener('resize', surTaille);
    return () => {
      window.removeEventListener('mousemove', surSouris);
      window.removeEventListener('resize', surTaille);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div ref={conteneur} className="regle-lecture" aria-hidden="true">
      <div className="regle-voile regle-voile-haut" />
      <div ref={bande} className="regle-bande" />
      <div className="regle-voile regle-voile-bas" />
    </div>
  );
}

export default ReadingRuler;
