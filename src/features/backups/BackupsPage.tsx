import { Archive, Clock3, DatabaseBackup } from 'lucide-react';
import PageHeading from '../../components/PageHeading';

export default function BackupsPage() {
  return <main className="section-page">
    <PageHeading eyebrow="SAUVEGARDES" title="Sauvegardes" description="La création, l’exportation et la restauration des sauvegardes ne sont pas disponibles." icon={DatabaseBackup} action={<span className="local-only-pill">Indisponible</span>}/>
    <section className="backup-card"><div className="backup-card-heading"><div><span className="detail-kicker">ARCHIVES LOCALES</span><h2>Historique</h2></div><span className="local-only-pill">En attente d’intégration</span></div><div className="backup-unavailable" role="status"><Archive size={28}/><strong>Aucun historique de sauvegarde disponible</strong><span>Aucune archive n’a été créée. Les opérations de sauvegarde et de restauration ne sont pas encore implémentées.</span></div><footer className="backup-card-footer"><Clock3 size={15}/> Cet écran ne modifie ni ne supprime aucune donnée de compte.</footer></section>
  </main>;
}
