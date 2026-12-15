import { useState } from 'react';
import { Archive, Check, Clock3, DatabaseBackup, HardDriveDownload, Info, RotateCw } from 'lucide-react';
import PageHeading from '../../components/PageHeading';
import { demoService } from '../../services';
import type { BackupRecord } from '../../types';

const dateTime = (value: number) => new Date(value).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
export default function BackupsPage() {
  const [items, setItems] = useState(demoService.listBackups());
  const [notice, setNotice] = useState('');
  function createDemo() { const record = demoService.createBackup(); setItems((current) => [record, ...current]); setNotice('Entrée de démonstration ajoutée à l’historique. Aucune archive n’a été créée.'); }
  return <main className="section-page">
    <PageHeading eyebrow="HISTORIQUE LOCAL" title="Sauvegardes" description="Consultez l’historique d’exemple ou ajoutez une entrée simulée dans ce navigateur." icon={DatabaseBackup} action={<button className="primary-button" onClick={createDemo}><HardDriveDownload size={16}/> Simuler une sauvegarde</button>}/>
    <div className="demo-notice"><Info size={18}/><p><strong>Mode démonstration.</strong> Cette interface n’exporte, ne téléverse et ne restaure aucune donnée réelle. Les événements sont enregistrés dans le stockage local du navigateur.</p></div>
    {notice && <div className="inline-success" role="status"><Check size={17}/>{notice}</div>}
    <section className="backup-card"><div className="backup-card-heading"><div><span className="detail-kicker">ACTIVITÉ</span><h2>Historique</h2></div><span className="demo-pill">{items.length} entrées</span></div><div className="backup-table-head"><span>ÉVÉNEMENT</span><span>DATE</span><span>TAILLE</span><span>ÉTAT</span></div>{items.map((item) => <BackupRow key={item.id} item={item}/>)}{!items.length && <div className="empty-state"><Archive size={24}/><strong>Aucune entrée d’historique</strong><span>Vous pouvez en simuler une avec le bouton ci-dessus.</span></div>}<footer className="backup-card-footer"><Clock3 size={15}/> Les entrées d’exemple ne représentent pas des sauvegardes exécutées.</footer></section>
    <div className="backup-footnote"><RotateCw size={16}/><span>Un futur adaptateur de stockage pourra remplacer ce flux de démonstration sans modifier l’interface.</span></div>
  </main>;
}
function BackupRow({ item }: { item: BackupRecord }) { return <div className="backup-row"><span className="backup-event"><i className="backup-icon"><Archive size={16}/></i><span><strong>Entrée d’historique</strong><small>{item.description}</small></span></span><span className="backup-date">{dateTime(item.createdAt)}</span><span className="backup-size">{item.size}</span><span className="status-chip">Simulation</span></div>; }
