export interface WhatsAppContact {
  id: string;
  /** Nom affiché : nom enregistré dans le téléphone, sinon nom public WhatsApp, sinon numéro. */
  name: string;
  phone: string;
  avatarUrl?: string;
  /** Statut « À propos » du contact, s'il est visible. */
  about?: string;
  /** Nom que le contact s'est donné lui-même sur WhatsApp. */
  pushName?: string;
  /** Vrai si le contact est enregistré dans le carnet d'adresses du téléphone. */
  saved?: boolean;
  /** Vrai pour un compte professionnel vérifié. */
  business?: boolean;
}

/** Version interne : conserve aussi l'identifiant LID pour relier les deux formes d'un même contact. */
export interface StoredContact extends WhatsAppContact { lid?: string }

export interface ContactSyncSummary {
  total: number;
  saved: number;
  withPhoto: number;
  withAbout: number;
  /** Nombre de contacts apparus pendant cette synchronisation. */
  added: number;
  /** Faux si le carnet d'adresses n'a pas pu être redemandé à WhatsApp. */
  addressBookRefreshed: boolean;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/** Numéro (chiffres uniquement) d'un identifiant @s.whatsapp.net ; chaîne vide pour tout autre format. */
export function phoneFromJid(jid: unknown): string {
  if (typeof jid !== 'string') return '';
  if (!jid.endsWith('@s.whatsapp.net') && !jid.endsWith('@c.us')) return '';
  return jid.split('@')[0].split(':')[0].replace(/\D/g, '');
}

/** Identifiants qui désignent une personne ou une entreprise (ni groupe, ni statut, ni chaîne). */
export function isContactJid(jid: string): boolean {
  return jid.endsWith('@s.whatsapp.net') || jid.endsWith('@c.us') || jid.endsWith('@lid');
}

/**
 * Fusionne un événement Baileys (complet ou partiel) dans la fiche déjà connue.
 * Un nom enregistré dans le téléphone n'est jamais écrasé par un nom public.
 */
export function mergeContact(previous: StoredContact | undefined, raw: Record<string, unknown>): StoredContact {
  const id = String(raw.id);
  const savedName = text(raw.name);
  const pushName = text(raw.notify) ?? previous?.pushName;
  const verifiedName = text(raw.verifiedName);
  const phone = phoneFromJid(id) || phoneFromJid(raw.phoneNumber) || previous?.phone || '';
  const lid = id.endsWith('@lid') ? id : text(raw.lid) ?? previous?.lid;
  const saved = !!savedName || previous?.saved === true;
  const name = savedName
    ?? (previous?.saved ? previous.name : undefined)
    ?? pushName ?? verifiedName
    ?? (previous?.name && previous.name !== 'Contact sans nom' ? previous.name : undefined)
    ?? (phone || 'Contact sans nom');
  const imgUrl = typeof raw.imgUrl === 'string' && /^https?:\/\//.test(raw.imgUrl) ? raw.imgUrl : undefined;
  const avatarUrl = imgUrl ?? previous?.avatarUrl;
  const about = text(raw.status) ?? previous?.about;
  const business = !!verifiedName || previous?.business === true;
  return {
    id, name, phone,
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(about ? { about } : {}),
    ...(pushName ? { pushName } : {}),
    ...(saved ? { saved } : {}),
    ...(business ? { business } : {}),
    ...(lid ? { lid } : {}),
  };
}

function mergeDuplicates(a: StoredContact, b: StoredContact): StoredContact {
  const primary = !a.saved && b.saved ? b : a;
  const other = primary === a ? b : a;
  const preferredId = [primary.id, other.id].find((id) => id.endsWith('@s.whatsapp.net')) ?? primary.id;
  const avatarUrl = primary.avatarUrl ?? other.avatarUrl;
  const about = primary.about ?? other.about;
  const pushName = primary.pushName ?? other.pushName;
  const lid = primary.lid ?? other.lid;
  return {
    id: preferredId,
    name: primary.name,
    phone: primary.phone || other.phone,
    ...(avatarUrl ? { avatarUrl } : {}),
    ...(about ? { about } : {}),
    ...(pushName ? { pushName } : {}),
    ...(primary.saved || other.saved ? { saved: true } : {}),
    ...(primary.business || other.business ? { business: true } : {}),
    ...(lid ? { lid } : {}),
  };
}

/**
 * Une même personne peut exister sous deux identifiants (numéro et LID).
 * Les doublons sont regroupés par numéro ou par LID, puis la liste est triée par nom.
 */
export function dedupeContacts(list: Iterable<StoredContact>): WhatsAppContact[] {
  const merged: StoredContact[] = [];
  const index = new Map<string, number>();
  for (const contact of list) {
    const keys = [
      contact.phone ? `p:${contact.phone}` : '',
      contact.lid ? `l:${contact.lid}` : '',
      contact.id.endsWith('@lid') ? `l:${contact.id}` : '',
    ].filter(Boolean);
    const existing = keys.map((key) => index.get(key)).find((value): value is number => value !== undefined);
    let position: number;
    if (existing === undefined) { position = merged.push(contact) - 1; }
    else { position = existing; merged[position] = mergeDuplicates(merged[position], contact); }
    const current = merged[position];
    for (const key of [...keys, current.phone ? `p:${current.phone}` : '', current.lid ? `l:${current.lid}` : ''].filter(Boolean)) index.set(key, position);
  }
  return merged
    .map(({ lid: _lid, ...contact }) => contact)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }));
}

export function summarizeContacts(contacts: WhatsAppContact[], added: number, addressBookRefreshed: boolean): ContactSyncSummary {
  return {
    total: contacts.length,
    saved: contacts.filter((contact) => contact.saved).length,
    withPhoto: contacts.filter((contact) => contact.avatarUrl).length,
    withAbout: contacts.filter((contact) => contact.about).length,
    added,
    addressBookRefreshed,
  };
}