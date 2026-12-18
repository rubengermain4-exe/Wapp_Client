import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { dedupeContacts, isContactJid, mergeContact, phoneFromJid, summarizeContacts } from './contacts.js';

describe('phoneFromJid', () => {
  it('extrait le numéro des identifiants classiques et multi-appareils', () => {
    assert.equal(phoneFromJid('24101020304@s.whatsapp.net'), '24101020304');
    assert.equal(phoneFromJid('24101020304:12@s.whatsapp.net'), '24101020304');
  });
  it('renvoie une chaîne vide pour les LID, groupes et valeurs invalides', () => {
    assert.equal(phoneFromJid('123456@lid'), '');
    assert.equal(phoneFromJid('123-456@g.us'), '');
    assert.equal(phoneFromJid(undefined), '');
  });
});

describe('isContactJid', () => {
  it('accepte les personnes et refuse groupes, statuts et chaînes', () => {
    assert.equal(isContactJid('24101020304@s.whatsapp.net'), true);
    assert.equal(isContactJid('9988@lid'), true);
    assert.equal(isContactJid('123-456@g.us'), false);
    assert.equal(isContactJid('status@broadcast'), false);
    assert.equal(isContactJid('1234@newsletter'), false);
  });
});

describe('mergeContact', () => {
  it('construit une fiche complète à partir du carnet d’adresses (contactAction)', () => {
    const contact = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', name: 'Marie Obame', lid: '555@lid' });
    assert.equal(contact.name, 'Marie Obame');
    assert.equal(contact.phone, '24101020304');
    assert.equal(contact.saved, true);
    assert.equal(contact.lid, '555@lid');
  });
  it('utilise le nom public quand le contact n’est pas enregistré', () => {
    const contact = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', notify: 'Marie' });
    assert.equal(contact.name, 'Marie');
    assert.equal(contact.saved, undefined);
    assert.equal(contact.pushName, 'Marie');
  });
  it('n’écrase jamais un nom enregistré par un nom public', () => {
    const saved = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', name: 'Marie Obame' });
    const updated = mergeContact(saved, { id: '24101020304@s.whatsapp.net', notify: 'Mimi' });
    assert.equal(updated.name, 'Marie Obame');
    assert.equal(updated.pushName, 'Mimi');
  });
  it('un nom enregistré remplace un ancien nom public', () => {
    const first = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', notify: 'Mimi' });
    const updated = mergeContact(first, { id: '24101020304@s.whatsapp.net', name: 'Marie Obame' });
    assert.equal(updated.name, 'Marie Obame');
  });
  it('conserve photo et statut lors d’une mise à jour partielle, et ignore les imgUrl non valides', () => {
    const first = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', name: 'Marie', imgUrl: 'https://pps.whatsapp.net/a.jpg', status: 'Disponible' });
    const updated = mergeContact(first, { id: '24101020304@s.whatsapp.net', imgUrl: 'changed' });
    assert.equal(updated.avatarUrl, 'https://pps.whatsapp.net/a.jpg');
    assert.equal(updated.about, 'Disponible');
  });
  it('retrouve le numéro d’un contact LID quand phoneNumber est fourni', () => {
    const contact = mergeContact(undefined, { id: '555@lid', phoneNumber: '24101020304@s.whatsapp.net', name: 'Marie' });
    assert.equal(contact.phone, '24101020304');
    assert.equal(contact.lid, '555@lid');
  });
});

describe('dedupeContacts', () => {
  it('regroupe un contact présent sous son numéro et sous son LID', () => {
    const byNumber = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', name: 'Marie Obame', lid: '555@lid' });
    const byLid = mergeContact(undefined, { id: '555@lid', notify: 'Mimi', imgUrl: 'https://pps.whatsapp.net/b.jpg' });
    const list = dedupeContacts([byLid, byNumber]);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, '24101020304@s.whatsapp.net');
    assert.equal(list[0].name, 'Marie Obame');
    assert.equal(list[0].avatarUrl, 'https://pps.whatsapp.net/b.jpg');
    assert.equal(list[0].phone, '24101020304');
    assert.equal('lid' in list[0], false);
  });
  it('regroupe deux fiches ayant le même numéro', () => {
    const a = mergeContact(undefined, { id: '24101020304@s.whatsapp.net', notify: 'M' });
    const b = mergeContact(undefined, { id: '24101020304@c.us', name: 'Marie' });
    assert.equal(dedupeContacts([a, b]).length, 1);
  });
  it('garde séparés des contacts différents et les trie par nom', () => {
    const zoe = mergeContact(undefined, { id: '24100000002@s.whatsapp.net', name: 'Zoé' });
    const alain = mergeContact(undefined, { id: '24100000001@s.whatsapp.net', name: 'alain' });
    const list = dedupeContacts([zoe, alain]);
    assert.deepEqual(list.map((contact) => contact.name), ['alain', 'Zoé']);
  });
});

describe('summarizeContacts', () => {
  it('compte contacts enregistrés, photos et statuts', () => {
    const list = dedupeContacts([
      mergeContact(undefined, { id: '1@s.whatsapp.net', name: 'A', imgUrl: 'https://x/a.jpg', status: 'Hello' }),
      mergeContact(undefined, { id: '2@s.whatsapp.net', notify: 'B' }),
    ]);
    assert.deepEqual(summarizeContacts(list, 2, true), { total: 2, saved: 1, withPhoto: 1, withAbout: 1, added: 2, addressBookRefreshed: true });
  });
});
