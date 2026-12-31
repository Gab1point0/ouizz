// Synchro côté écran : vérifier qu'on ouvre la dernière version d'un quiz, et retrouver les anciennes versions.
import { useEffect, useRef, useState } from 'react';
import { cloudState, flush, getCloudKey, getVersion, isFresh, listVersions, onQuizChange, pull, type OldVersion } from '../cloud';
import { getQuiz, saveQuiz } from '../storage';
import { themeStyle } from '../themes';
import type { Quiz } from '../types';
import { uid } from '../util';
import { go, Modal } from './common';
import { plain } from './Rich';

/**
 * Ouvre un quiz après avoir vérifié en ligne qu'il n'y a pas plus récent (undefined = en cours, null = introuvable).
 * follow : tant que c'est vrai, suit aussi les changements faits ailleurs.
 */
export function useLatestQuiz(quizId: string, check = true, follow = false) {
  const [quiz, setQuiz] = useState<Quiz | null | undefined>(undefined);
  const skip = useRef<() => void>(() => {});
  const following = useRef(follow);
  following.current = follow;
  useEffect(() => {
    let done = false;
    const load = () => {
      if (done) return;
      done = true;
      void getQuiz(quizId).then((q) => setQuiz(q ?? null));
    };
    skip.current = load;
    if (!check || isFresh(quizId)) load();
    // on n'attend pas éternellement un réseau en panne
    else void Promise.race([pull(), new Promise((r) => setTimeout(r, 12000))]).then(load);
    const off = onQuizChange((c) => { if (c.id === quizId && done && following.current) void getQuiz(quizId).then((q) => setQuiz(q ?? null)); });
    return () => { done = true; off(); };
  }, [quizId, check]);
  return { quiz, skip: () => skip.current() };
}

export function CheckingPage({ skip, missing }: { skip: () => void; missing?: boolean }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setSlow(true), 2500); return () => clearTimeout(t); }, []);
  if (missing) return <div className="app" style={themeStyle()}><div className="page">Quiz introuvable. <a href="#/host">Retour</a></div></div>;
  return (
    <div className="app" style={themeStyle()}>
      <div className="page col center" style={{ alignItems: 'center' }}>
        <div className="spinner" />
        {slow && <><div>Je vérifie que c’est bien la dernière version du quiz…</div><button className="btn" onClick={skip}>Ouvrir sans attendre</button></>}
      </div>
    </div>
  );
}

/** Passage à la copie quand la version d'ici a été mise de côté, avec un message à l'arrivée. */
let notice: { id: string; text: string } | null = null;
export const openQuiz = {
  moved(copyId: string) {
    notice = { id: copyId, text: 'Ce quiz avait aussi été modifié sur un autre appareil. Rien n’est perdu : tu es sur ta version, enregistrée comme une copie à part. L’autre version est dans « Mes quiz ».' };
    go(`/edit/${copyId}`);
  },
  takeNotice: (id: string) => (notice?.id === id ? notice.text : ''),
};

const when = (t: number | string) => new Date(t).toLocaleString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Anciennes versions d'un quiz, ou de tous (y compris les quiz supprimés) */
export function VersionsModal({ quiz, onClose, onRestored }: { quiz?: Quiz; onClose: () => void; onRestored: () => void }) {
  const [list, setList] = useState<OldVersion[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => listVersions(quiz?.id).then(setList, () => { setList([]); setMsg('Impossible de lire l’historique : vérifie la connexion Internet.'); });
  useEffect(() => { if (getCloudKey()) void load(); else setList([]); }, []);

  const restore = async (v: OldVersion, asCopy: boolean) => {
    if (!asCopy && !confirm(`Remettre la version du ${when(v.version)} (${v.questions} questions) ? La version actuelle sera gardée dans cette liste.`)) return;
    setBusy(true); setMsg('');
    try {
      const data = await getVersion(v);
      if (!data) throw new Error('version introuvable');
      // la version actuelle doit être en ligne avant d'être remplacée, sinon elle ne serait pas dans l'historique
      await flush();
      if (cloudState().status === 'error') throw new Error('hors ligne');
      if (asCopy) await saveQuiz({ ...data, id: uid(), title: `${data.title || 'Sans titre'} (version du ${when(v.version)})`, createdAt: Date.now() });
      else await saveQuiz(data, undefined, true);
      setMsg(asCopy ? 'Copie ajoutée dans « Mes quiz ».' : 'Version remise en place.');
      onRestored();
    } catch { setMsg('Ça n’a pas marché : vérifie la connexion Internet et réessaie. Rien n’a été changé.'); } finally { setBusy(false); }
  };

  return (
    <Modal onClose={onClose}>
      <div className="row"><h2>🕘 Anciennes versions</h2><span className="spacer" /><button className="btn btn-sm" onClick={onClose}>Fermer</button></div>
      {!getCloudKey() ? <p>L’historique est gardé en ligne : active d’abord la sauvegarde avec le bouton « ☁ Sauvegarde ».</p> : (
        <p className="small muted">Une version est gardée toutes les 10 minutes pendant que tu modifies, quand tu changes d’appareil, quand tu enlèves une question et quand tu supprimes un quiz. Après 24 h, on garde pour chaque jour la dernière et celle qui avait le plus de questions.</p>
      )}
      {quiz && <div className="card" style={{ padding: 10 }}><b>Version actuelle</b> · {quiz.questions.length} question{quiz.questions.length > 1 ? 's' : ''} · <span className="muted">modifiée {when(quiz.updatedAt)}</span></div>}
      {msg && <div className="anim-fade" style={{ marginTop: 10, fontWeight: 600 }}>{msg}</div>}
      {list === null && <div className="spinner" />}
      {list?.length === 0 && getCloudKey() && !msg && <p className="muted">Pas encore d’ancienne version.</p>}
      <div className="col" style={{ marginTop: 10 }}>
        {list?.map((v) => (
          <div key={`${v.id}-${v.version}`} className="card version-row" style={{ padding: 10 }}>
            <div>
              {!quiz && <b>{plain(v.title) || 'Sans titre'} · </b>}
              <b>{when(v.version)}</b> · {v.questions} question{v.questions > 1 ? 's' : ''}
              <span className="small muted">{v.device && ` · ${v.device}`}{v.reason === 'supprimee' && ' · quiz supprimé'}{v.reason === 'ecartee' && ' · vieille copie remplacée'}</span>
            </div>
            <div className="row">
              <button className="btn btn-sm btn-primary" disabled={busy} onClick={() => restore(v, false)}>Remettre cette version</button>
              <button className="btn btn-sm" disabled={busy} onClick={() => restore(v, true)}>Ouvrir comme copie</button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
