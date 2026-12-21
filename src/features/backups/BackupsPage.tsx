import { Archive, Clock3, DatabaseBackup } from 'lucide-react';
import PageHeading from '../../components/PageHeading';

export default function BackupsPage() {
  return (
    <main className="section-page">
      <PageHeading
        eyebrow="SAUVEGARDES"
        title="Sauvegardes"
        description="La création, l’exportation et la restauration des sauvegardes ne sont pas encore disponibles."
        icon={DatabaseBackup}
        action={<span className="local-only-pill">Indisponible</span>}
      />

      <section className="placeholder-panel">
        <header className="placeholder-panel-header">
          <div>
            <span className="detail-kicker">ARCHIVES LOCALES</span>
            <h2>Historique</h2>
          </div>
          <span className="local-only-pill">En attente d’intégration</span>
        </header>

        <div className="empty-state" role="status">
          <span className="empty-state-icon">
            <Archive size={26} />
          </span>
          <strong>Aucun historique de sauvegarde disponible</strong>
          <span>
            Aucune archive n’a été créée. Les opérations de sauvegarde et de
            restauration ne sont pas encore implémentées dans cette version.
          </span>
        </div>

        <footer className="placeholder-panel-footer">
          <Clock3 size={15} />
          Cet écran ne modifie ni ne supprime aucune donnée de compte.
        </footer>
      </section>
    </main>
  );
}
