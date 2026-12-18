import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { WhatsAppSession } from './whatsappSession.js';

// Simule un socket Baileys : aucune connexion réelle à WhatsApp n'est établie.
describe('synchronisation des contacts (socket Baileys simulé)', () => {
  it('récupère le carnet, résout les LID, complète statuts et photos, sans doublon', async () => {
  const emitted: Array<{ event: string; payload: any }> = [];
  const io: any = { emit: (event: string, payload: unknown) => emitted.push({ event, payload }) };
  const session: any = new WhatsAppSession(io);

  const calls: string[] = [];
  const keyWrites: unknown[] = [];
  const fake: any = {
    authState: { keys: { set: async (d: unknown) => { keyWrites.push(d); } } },
    // Simule la réponse de WhatsApp : le carnet complet arrive sous forme d'événements contacts.upsert
    resyncAppState: async (collections: string[], initial: boolean) => {
      calls.push(`resync:${collections.join(',')}:${initial}`);
      session.upsertContacts([
        { id: '24101000001@s.whatsapp.net', name: 'Marie Obame', lid: '111@lid' },
        { id: '24101000002@s.whatsapp.net', name: 'Alain Nze' },
        { id: '222@lid', name: 'Zoé Mba' },                       // contact LID sans numéro connu
        { id: '24101000004@s.whatsapp.net', name: 'Privé' },      // photo et statut masqués
      ]);
    },
    signalRepository: { lidMapping: { getPNForLID: async (lid: string) => lid === '222@lid' ? '24101000003:0@s.whatsapp.net' : null } },
    fetchStatus: async (...jids: string[]) => {
      calls.push(`status:${jids.length}`);
      return jids.filter((j) => !j.startsWith('24101000004')).map((id) => ({ id, status: { status: `Statut de ${id.split('@')[0]}`, setAt: new Date() } }));
    },
    profilePictureUrl: async (jid: string) => {
      calls.push(`pic:${jid}`);
      if (jid.startsWith('24101000004')) throw new Error('item-not-authorized');
      return `https://pps.whatsapp.net/${jid.split('@')[0]}.jpg`;
    },
  };
  session.socket = fake; session.status = 'connected';

  // 1. refus quand non connecté
  const idle: any = new WhatsAppSession(io);
  await assert.rejects(() => idle.syncContacts(), /pas connecté/);

  // 2. exécution réelle, et un second appel simultané rejoint la même synchronisation
  const first = session.syncContacts(); const second = session.syncContacts();
  const [summary, summary2] = await Promise.all([first, second]);
  assert.deepEqual(summary2, summary, 'le second appel reçoit le même résultat');
  assert.equal(calls.filter((c) => c.startsWith('resync:')).length, 1, 'un seul passage réel malgré deux appels simultanés');

  assert.deepEqual(keyWrites, [{ 'app-state-sync-version': { critical_unblock_low: null } }], 'la version locale du carnet doit être effacée');
  assert.ok(calls.includes('resync:critical_unblock_low:false'));
  assert.equal(summary.total, 4);
  assert.equal(summary.saved, 4);
  assert.equal(summary.withPhoto, 3, 'photos : 3 sur 4 (une masquée)');
  assert.equal(summary.withAbout, 3, 'statuts : 3 sur 4 (un masqué)');
  assert.equal(summary.addressBookRefreshed, true);

  const last = [...emitted].reverse().find((e) => e.event === 'contacts:snapshot')!.payload as any[];
  const zoe = last.find((c) => c.name === 'Zoé Mba');
  assert.equal(zoe.phone, '24101000003', 'le numéro du contact LID doit être résolu');
  assert.deepEqual(last.map((c) => c.name), ['Alain Nze', 'Marie Obame', 'Privé', 'Zoé Mba'], 'trié par nom');
  assert.equal(last.find((c) => c.name === 'Marie Obame').avatarUrl, 'https://pps.whatsapp.net/24101000001.jpg');
  assert.equal(last.find((c) => c.name === 'Marie Obame').about, 'Statut de 24101000001');
  const phases = new Set(emitted.filter((e) => e.event === 'contacts:sync-progress').map((e) => e.payload.phase));
  assert.deepEqual([...phases].sort(), ['addressbook', 'details', 'pictures']);

  // 3. une resynchronisation ne doit pas créer de doublon (même contact sous LID puis numéro)
  session.upsertContacts([{ id: '111@lid', notify: 'Mimi' }]);
  session.upsertContacts([{ id: '24101000001@s.whatsapp.net', imgUrl: 'changed' }]);
  assert.equal(session.contactList().length, 4);
  assert.equal(session.contactList().find((c: any) => c.phone === '24101000001').name, 'Marie Obame', 'le nom enregistré prime');

  // 4. échec du carnet : la synchro continue et le signale
  const broken: any = new WhatsAppSession(io);
  broken.socket = { ...fake, resyncAppState: async () => { throw new Error('boom'); } }; broken.status = 'connected';
  const partial = await broken.syncContacts();
  assert.equal(partial.addressBookRefreshed, false);

  // 5. déconnexion en cours de route
  const cut: any = new WhatsAppSession(io);
  cut.socket = { ...fake, resyncAppState: async () => { cut.status = 'disconnected'; } }; cut.status = 'connected';
  await assert.rejects(() => cut.syncContacts(), /interrompue/);
  });
});
