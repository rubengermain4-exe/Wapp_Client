import { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Check,
  CircleAlert,
  CircleCheck,
  Copy,
  Info,
  LoaderCircle,
  Phone,
  RefreshCw,
  Search,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import PageHeading from '../../components/PageHeading';
import Avatar from '../../components/Avatar';
import {
  connectionClient,
  useConnectionSnapshot,
  useContactsSnapshot,
  useContactSyncState,
  type ContactSyncState,
  type ContactSyncSummary,
} from '../../services/connectionClient';

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count > 1 ? many : one}`;

function progressLabel(state: ContactSyncState) {
  if (state.phase === 'details') {
    return `Lecture des numéros et des statuts : ${state.done} sur ${state.total}`;
  }
  if (state.phase === 'pictures') {
    return `Téléchargement des photos de profil : ${state.done} sur ${state.total}`;
  }
  return 'Récupération du carnet d’adresses depuis WhatsApp…';
}

function progressPercent(state: ContactSyncState): number | undefined {
  if (state.phase === 'details') return state.total ? (state.done / state.total) * 40 : 0;
  if (state.phase === 'pictures') {
    return 40 + (state.total ? (state.done / state.total) * 60 : 60);
  }
  return undefined;
}

function summaryText(summary: ContactSyncSummary) {
  const total = `${plural(summary.total, 'contact')} ${summary.total > 1 ? 'synchronisés' : 'synchronisé'}`;
  return `${total}. Enregistrés dans votre téléphone : ${summary.saved}. Avec photo : ${summary.withPhoto}. Avec statut : ${summary.withAbout}.`;
}

function summaryWarning(summary: ContactSyncSummary) {
  if (!summary.addressBookRefreshed) {
    return 'Le carnet d’adresses n’a pas pu être redemandé à WhatsApp : seuls les contacts déjà reçus ont été complétés. Réessayez dans un instant.';
  }
  if (summary.saved === 0) {
    return 'WhatsApp n’a transmis aucun contact enregistré. Sur votre téléphone, vérifiez que la synchronisation des contacts est activée, puis relancez.';
  }
  return '';
}

function SyncStatus({ state }: { state: ContactSyncState }) {
  if (state.error) {
    return (
      <div className="connection-error contact-sync-notice" role="alert">
        <CircleAlert size={15} />
        <span>{state.error}</span>
        <button
          type="button"
          className="contact-sync-dismiss"
          aria-label="Fermer le message"
          onClick={() => connectionClient.clearContactSyncNotice()}
        >
          <X size={14} />
        </button>
      </div>
    );
  }

  if (state.running) {
    const percent = progressPercent(state);
    return (
      <div className="contact-sync-status" role="status" aria-live="polite">
        <div className="contact-sync-line">
          <LoaderCircle size={15} className="connection-spinner" />
          <strong>{progressLabel(state)}</strong>
        </div>
        <div
          className={`contact-sync-bar${percent === undefined ? ' indeterminate' : ''}`}
          role="progressbar"
          aria-label="Progression de la synchronisation"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent === undefined ? undefined : Math.round(percent)}
        >
          <i style={percent === undefined ? undefined : { width: `${percent}%` }} />
        </div>
      </div>
    );
  }

  if (state.summary) {
    const warning = summaryWarning(state.summary);
    return (
      <div className="contact-sync-status" role="status" aria-live="polite">
        <div className="contact-sync-line">
          <CircleCheck size={15} />
          <strong>Synchronisation terminée</strong>
          <button
            type="button"
            className="contact-sync-dismiss"
            aria-label="Fermer le message"
            onClick={() => connectionClient.clearContactSyncNotice()}
          >
            <X size={14} />
          </button>
        </div>
        <span>{summaryText(state.summary)}</span>
        {warning && <span className="contact-sync-warning">{warning}</span>}
      </div>
    );
  }

  return null;
}

export default function ContactsPage() {
  const contacts = useContactsSnapshot();
  const connection = useConnectionSnapshot();
  const sync = useContactSyncState();
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);

  const filteredContacts = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    return contacts.filter(
      (contact) =>
        !normalized ||
        contact.name.toLocaleLowerCase().includes(normalized) ||
        contact.phone.includes(normalized) ||
        (contact.pushName ?? '').toLocaleLowerCase().includes(normalized) ||
        (contact.about ?? '').toLocaleLowerCase().includes(normalized),
    );
  }, [contacts, query]);

  const selected =
    contacts.find((contact) => contact.id === selectedId) ?? filteredContacts[0];
  const connected = connection.status === 'connected';
  const showPushName = !!selected?.pushName && selected.pushName !== selected.name;

  async function copyPhone(phone: string) {
    try {
      await navigator.clipboard.writeText(`+${phone}`);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      /* Presse-papiers indisponible */
    }
  }

  return (
    <main className="section-page contacts-page">
      <PageHeading
        eyebrow="CARNET D’ADRESSES"
        title="Contacts"
        description="Contacts transmis par votre session WhatsApp locale."
        icon={UserRound}
        action={<span className="local-only-pill">{plural(contacts.length, 'contact')}</span>}
      />

      <div className="section-toolbar">
        <label className="search page-search">
          <Search size={16} />
          <input
            aria-label="Rechercher un contact"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Nom, numéro ou statut…"
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label="Effacer la recherche"
              onClick={() => setQuery('')}
            >
              <X size={12} />
            </button>
          )}
        </label>

        <div className="contact-sync-actions">
          {!connected && (
            <span className="toolbar-hint">
              <UsersRound size={15} /> Connectez WhatsApp pour synchroniser
            </span>
          )}
          <button
            type="button"
            className="primary-button"
            onClick={() => void connectionClient.syncContacts()}
            disabled={!connected || sync.running}
            title={
              connected
                ? 'Récupère tout le carnet d’adresses du compte WhatsApp'
                : 'Connectez WhatsApp depuis la page Connexion'
            }
          >
            {sync.running ? (
              <LoaderCircle size={15} className="connection-spinner" />
            ) : (
              <RefreshCw size={15} />
            )}
            {sync.running ? 'Synchronisation…' : 'Synchroniser'}
          </button>
        </div>
      </div>

      <SyncStatus state={sync} />

      <div className="contact-layout">
        <section className="contact-list" aria-label="Liste des contacts">
          {filteredContacts.length ? (
            filteredContacts.map((contact) => (
              <button
                type="button"
                className={`contact-row${selected?.id === contact.id ? ' selected' : ''}`}
                key={contact.id}
                onClick={() => {
                  setSelectedId(contact.id);
                  setCopiedPhone(false);
                }}
              >
                <Avatar name={contact.name} src={contact.avatarUrl} />
                <span className="contact-row-copy">
                  <strong>{contact.name}</strong>
                  <small>
                    {contact.phone ? `+${contact.phone}` : 'Identifiant WhatsApp'}
                  </small>
                </span>
              </button>
            ))
          ) : (
            <div className="empty-state" role="status">
              <span className="empty-state-icon">
                <UserRound size={24} />
              </span>
              <strong>
                {contacts.length
                  ? 'Aucun résultat'
                  : connected
                    ? 'Aucun contact pour le moment'
                    : 'WhatsApp non connecté'}
              </strong>
              <span>
                {contacts.length
                  ? 'Essayez un autre nom, numéro ou statut.'
                  : connected
                    ? 'Cliquez sur « Synchroniser » pour récupérer votre carnet d’adresses.'
                    : 'Associez votre compte depuis la page Connexion.'}
              </span>
            </div>
          )}
        </section>

        {selected ? (
          <section className="contact-detail">
            <Avatar name={selected.name} src={selected.avatarUrl} />
            <h2>{selected.name}</h2>
            <div className={`availability${selected.saved ? ' is-saved' : ''}`}>
              <i aria-hidden="true" />
              {selected.saved
                ? 'Enregistré dans votre téléphone'
                : 'Non enregistré dans votre téléphone'}
            </div>

            <div className="contact-info">
              <div className="contact-info-row">
                <Phone size={16} />
                <span>
                  <small>Numéro</small>
                  <strong>
                    {selected.phone
                      ? `+${selected.phone}`
                      : 'Non communiqué par WhatsApp'}
                  </strong>
                </span>
                {selected.phone && (
                  <button
                    type="button"
                    className={`copy-pill${copiedPhone ? ' copied' : ''}`}
                    onClick={() => void copyPhone(selected.phone)}
                    aria-label="Copier le numéro"
                  >
                    {copiedPhone ? <Check size={12} /> : <Copy size={12} />}
                    {copiedPhone ? 'Copié' : 'Copier'}
                  </button>
                )}
              </div>

              {selected.about && (
                <div className="contact-info-row">
                  <Info size={16} />
                  <span>
                    <small>Statut</small>
                    <strong>{selected.about}</strong>
                  </span>
                </div>
              )}

              {showPushName && (
                <div className="contact-info-row">
                  <UserRound size={16} />
                  <span>
                    <small>Nom public sur WhatsApp</small>
                    <strong>{selected.pushName}</strong>
                  </span>
                </div>
              )}

              {selected.business && (
                <div className="contact-info-row">
                  <BadgeCheck size={16} />
                  <span>
                    <small>Type de compte</small>
                    <strong>Compte professionnel</strong>
                  </span>
                </div>
              )}
            </div>

            <p className="privacy-note">
              Ces informations proviennent des données reçues par votre session
              locale. Un statut ou une photo masqués par le contact ne sont pas
              disponibles.
            </p>
          </section>
        ) : (
          <section className="contact-detail empty-detail">
            <div className="empty-state">
              <span className="empty-state-icon">
                <UserRound size={24} />
              </span>
              <strong>Aucun contact sélectionné</strong>
              <p>Sélectionnez un contact pour afficher ses informations.</p>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
