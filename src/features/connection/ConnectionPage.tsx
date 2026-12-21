import { useState } from 'react';
import {
  Check,
  CircleAlert,
  Copy,
  KeyRound,
  LoaderCircle,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wifi,
  X,
} from 'lucide-react';
import PageHeading from '../../components/PageHeading';
import {
  connectionClient,
  useConnectionSnapshot,
  type ConnectionStatus,
} from '../../services/connectionClient';

export default function ConnectionPage() {
  const connection = useConnectionSnapshot();
  const [method, setMethod] = useState<'qr' | 'phone'>('qr');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairingError, setPairingError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const requestCode = async () => {
    setPairingBusy(true);
    setPairingError('');
    setPairingCode('');
    try {
      setPairingCode(await connectionClient.pairByPhone(phoneNumber));
    } catch (error) {
      setPairingError(error instanceof Error ? error.message : 'Échec de la demande.');
    } finally {
      setPairingBusy(false);
    }
  };

  const copyPairingCode = async () => {
    if (!pairingCode) return;
    try {
      await navigator.clipboard.writeText(pairingCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      /* Presse-papiers indisponible */
    }
  };

  const { status } = connection;
  const title = connection.backendAvailable
    ? statusLabel(status)
    : 'Backend local indisponible';
  const secondsLeft = connection.qrExpiresAt
    ? Math.max(0, Math.ceil((connection.qrExpiresAt - Date.now()) / 1000))
    : 0;

  return (
    <main className="section-page connection-page">
      <PageHeading
        eyebrow="SESSION WHATSAPP LOCALE"
        title="Connexion"
        description="Association réelle via Baileys, strictement depuis votre appareil."
        icon={QrCode}
        action={
          <span
            className={`connection-state-pill state-${connection.backendAvailable ? status : 'unavailable'}`}
          >
            <i aria-hidden="true" />
            {title}
          </span>
        }
      />

      <div className="connection-layout">
        <section className="connection-card">
          <div className="connection-card-heading">
            <span className="connection-heading-icon">
              <Smartphone size={19} />
            </span>
            <span>
              <strong>Associer un appareil</strong>
              <small>
                {connection.backendAvailable
                  ? 'Backend local détecté'
                  : 'Connexion strictement locale'}
              </small>
            </span>
          </div>

          <div
            className="segmented-control connection-methods"
            role="tablist"
            aria-label="Méthode de connexion"
          >
            <button
              type="button"
              role="tab"
              aria-selected={method === 'qr'}
              onClick={() => {
                setMethod('qr');
                setPairingError('');
              }}
            >
              <QrCode size={15} /> QR Code
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={method === 'phone'}
              onClick={() => {
                setMethod('phone');
                setPairingError('');
              }}
            >
              <Phone size={15} /> Numéro
            </button>
          </div>

          {method === 'phone' ? (
            <div className="phone-pairing-panel">
              {!pairingCode ? (
                <>
                  <label htmlFor="wapp-phone-number">
                    Numéro WhatsApp avec indicatif international
                  </label>
                  <input
                    id="wapp-phone-number"
                    type="tel"
                    autoComplete="tel"
                    placeholder="241XXXXXXXX"
                    value={phoneNumber}
                    onChange={(event) => setPhoneNumber(event.target.value)}
                    disabled={pairingBusy || status === 'connected'}
                  />
                  <small>
                    Saisissez le numéro sans le signe + ni espaces (ex. 241XXXXXXXX).
                  </small>
                  <button
                    className="primary-button full-button"
                    type="button"
                    onClick={() => void requestCode()}
                    disabled={
                      pairingBusy ||
                      phoneNumber.replace(/[^0-9]/g, '').length < 8 ||
                      status === 'connected'
                    }
                  >
                    {pairingBusy ? (
                      <LoaderCircle size={16} className="connection-spinner" />
                    ) : (
                      <Phone size={16} />
                    )}
                    Générer le code de liaison
                  </button>
                </>
              ) : (
                <div className="pairing-code-result">
                  <strong>Votre code de liaison</strong>
                  <div className="pairing-code">{pairingCode}</div>
                  <button
                    type="button"
                    className={`copy-pill${copiedCode ? ' copied' : ''}`}
                    onClick={() => void copyPairingCode()}
                  >
                    {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                    {copiedCode ? 'Code copié' : 'Copier le code'}
                  </button>
                  <p>
                    Sur votre téléphone : WhatsApp → Appareils connectés →
                    Connecter un appareil → Associer avec un numéro de téléphone.
                  </p>
                  <button
                    type="button"
                    className="secondary-button full-button"
                    onClick={() => {
                      setPairingCode('');
                      setPairingError('');
                    }}
                  >
                    Générer un autre code
                  </button>
                </div>
              )}

              {pairingError && (
                <div className="connection-error" role="alert">
                  <CircleAlert size={15} />
                  <span>{pairingError}</span>
                </div>
              )}

              {status === 'connected' && (
                <div className="connected-illustration">
                  <span>
                    <Check size={28} />
                  </span>
                  <strong>WhatsApp connecté</strong>
                </div>
              )}
            </div>
          ) : (
            <div className="qr-stage">
              {status === 'connected' ? (
                <div className="connected-illustration">
                  <span>
                    <Check size={34} />
                  </span>
                  <strong>WhatsApp connecté</strong>
                  <small>État confirmé par la session Baileys locale.</small>
                </div>
              ) : connection.qrDataUrl ? (
                <div className="real-qr-wrap">
                  <div className="real-qr-frame">
                    <img
                      className="real-qr-image"
                      src={connection.qrDataUrl}
                      alt="QR temporaire de liaison WhatsApp"
                    />
                  </div>
                  <span className="qr-caption">QR WHATSAPP TEMPORAIRE</span>
                  <span className="qr-timer">
                    Scannez dans WhatsApp · renouvellement automatique
                    {secondsLeft ? ` · ${secondsLeft}s` : ''}
                  </span>
                </div>
              ) : status === 'connecting' ? (
                <div className="qr-placeholder">
                  <span>
                    <LoaderCircle size={32} className="connection-spinner" />
                  </span>
                  <strong>Connexion en cours</strong>
                  <small>Baileys attend le code QR ou rétablit la liaison.</small>
                </div>
              ) : status === 'disconnecting' ? (
                <div className="qr-placeholder">
                  <span>
                    <LoaderCircle size={32} className="connection-spinner" />
                  </span>
                  <strong>Déconnexion…</strong>
                  <small>Fermeture propre de la session locale.</small>
                </div>
              ) : (
                <div className="qr-placeholder">
                  <span>
                    <QrCode size={36} />
                  </span>
                  <strong>
                    {connection.backendAvailable
                      ? 'Prêt à associer'
                      : 'Backend local indisponible'}
                  </strong>
                  <small>
                    {connection.backendAvailable
                      ? 'Le QR réel sera fourni par WhatsApp Web via Baileys.'
                      : 'Lancez le backend et le frontend sur cet ordinateur.'}
                  </small>
                </div>
              )}
            </div>
          )}

          <div className="connection-actions">
            {method === 'qr' &&
              status === 'disconnected' &&
              connection.backendAvailable && (
                <button
                  type="button"
                  className="primary-button full-button"
                  onClick={() => connectionClient.start()}
                >
                  <QrCode size={17} /> Connecter WhatsApp
                </button>
              )}

            {status === 'connected' && (
              <button
                type="button"
                className="secondary-button full-button"
                onClick={() => connectionClient.logout()}
              >
                <X size={16} /> Déconnecter cet appareil
              </button>
            )}

            {!connection.backendAvailable && (
              <div className="backend-command">
                <strong>À exécuter localement</strong>
                <code>cd backend &amp;&amp; npm ci &amp;&amp; npm run dev</code>
                <small>Puis ouvrez le frontend sur http://127.0.0.1:3000.</small>
              </div>
            )}

            {connection.error && (
              <div className="connection-error" role="status">
                <CircleAlert size={15} />
                <span>{connection.error}</span>
              </div>
            )}
          </div>
        </section>

        <aside className="connection-info">
          <span className="detail-kicker">ARCHITECTURE LOCALE</span>
          <h2>Votre session reste sur cet appareil.</h2>
          <p>
            Baileys échange directement avec WhatsApp Web depuis le backend Node
            local. Aucun identifiant de session ne transite par un serveur tiers.
          </p>

          <div className="connection-info-row">
            <span>
              <ShieldCheck size={17} />
            </span>
            <div>
              <strong>Backend loopback uniquement</strong>
              <small>Écoute sur 127.0.0.1 ; origines localhost/Tauri autorisées.</small>
            </div>
          </div>

          <div className="connection-info-row">
            <span>
              <KeyRound size={17} />
            </span>
            <div>
              <strong>Identifiants isolés du frontend</strong>
              <small>
                Fichiers d’authentification sous le profil système ; aucune clé
                dans localStorage.
              </small>
            </div>
          </div>

          <div className="connection-info-row">
            <span>
              <Wifi size={17} />
            </span>
            <div>
              <strong>Reconnexion contrôlée</strong>
              <small>
                Nouvelle tentative progressive après une coupure non volontaire.
              </small>
            </div>
          </div>

          <div className="connection-updated">
            <CircleAlert size={14} />
            <span>
              {status === 'connected'
                ? 'Session active : les données synchronisées dépendent de WhatsApp.'
                : 'En attente de liaison WhatsApp pour charger les discussions.'}
            </span>
          </div>
        </aside>
      </div>

      <div className="connection-steps">
        <div className={connection.backendAvailable ? 'step-done' : ''}>
          <i>1</i>
          <span>
            <strong>Backend local</strong>
            <small>{connection.backendAvailable ? 'Disponible' : 'À démarrer'}</small>
          </span>
        </div>
        <div className={connection.qrDataUrl || status === 'connected' ? 'step-done' : ''}>
          <i>2</i>
          <span>
            <strong>Liaison sécurisée</strong>
            <small>
              {connection.qrDataUrl
                ? 'QR à scanner'
                : status === 'connected'
                  ? 'Appareil associé'
                  : connection.backendAvailable
                    ? 'QR ou code'
                    : 'Backend requis'}
            </small>
          </span>
        </div>
        <div className={status === 'connected' ? 'step-done' : ''}>
          <i>3</i>
          <span>
            <strong>Session WhatsApp</strong>
            <small>{status === 'connected' ? 'Connectée' : 'En attente'}</small>
          </span>
        </div>
      </div>
    </main>
  );
}

function statusLabel(status: ConnectionStatus) {
  if (status === 'connected') return 'Connecté';
  if (status === 'connecting') return 'Connexion en cours';
  if (status === 'disconnecting') return 'Déconnexion';
  return 'Déconnecté';
}
