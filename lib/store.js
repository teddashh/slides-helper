import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';
import {validateDeck} from '../core/deck.js';

export class StoreError extends Error {
  constructor(message,statusCode){super(message);this.statusCode=statusCode;}
}
export class DeckStore {
  constructor(filename) {
    if(filename!==':memory:') mkdirSync(dirname(filename),{recursive:true,mode:0o700});
    this.db=new DatabaseSync(filename);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS decks (id TEXT PRIMARY KEY, revision INTEGER NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS history (deck_id TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE, revision INTEGER NOT NULL, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(deck_id,revision)) STRICT');
    this.db.exec("CREATE INDEX IF NOT EXISTS history_summaries ON history(deck_id, revision DESC, json_extract(data,'$.title'), updated_at)");
  }
  list(){return this.db.prepare("SELECT id, revision, json_extract(data,'$.title') AS title, json_extract(data,'$.theme') AS theme, json_array_length(data,'$.slides') AS slideCount, updated_at AS updatedAt FROM decks ORDER BY updated_at DESC,id").all().map(row=>({...row}));}
  get(id){const row=this.db.prepare('SELECT data FROM decks WHERE id=?').get(id);if(!row)throw new StoreError('Deck not found',404);return JSON.parse(String(row.data));}
  transaction(operation){this.db.exec('BEGIN IMMEDIATE');try{const result=operation();this.db.exec('COMMIT');return result;}catch(error){this.db.exec('ROLLBACK');throw error;}}
  create(value){return this.transaction(()=>{
    const d=validateDeck(value);d.revision=1;
    if(this.db.prepare('SELECT 1 FROM decks WHERE id=?').get(d.id))throw new StoreError('Deck already exists',409);
    this.db.prepare('INSERT INTO decks VALUES(?,?,?,?)').run(d.id,d.revision,JSON.stringify(d),new Date().toISOString());
    this.snapshot(d);
    return d;
  });}
  update(id,value){return this.transaction(()=>{
    const d=validateDeck(value);if(id!==d.id)throw new StoreError('Deck id does not match URL',400);
    const revision=d.revision;d.revision++;
    const result=this.db.prepare('UPDATE decks SET revision=?,data=?,updated_at=? WHERE id=? AND revision=?').run(d.revision,JSON.stringify(d),new Date().toISOString(),id,revision);
    if(!result.changes){this.get(id);throw new StoreError('This deck changed in another tab. Reload before saving.',409);}
    this.snapshot(d);
    return d;
  });}
  delete(id,revision){
    if(!Number.isSafeInteger(revision)||revision<1)throw new StoreError('A current revision is required',400);
    const result=this.db.prepare('DELETE FROM decks WHERE id=? AND revision=?').run(id,revision);
    if(!result.changes){this.get(id);throw new StoreError('This deck changed in another tab. Reload before deleting.',409);}
  }
  snapshot(d){
    this.db.prepare('INSERT INTO history VALUES(?,?,?,?)').run(d.id,d.revision,JSON.stringify(d),new Date().toISOString());
    this.db.prepare('DELETE FROM history WHERE deck_id=? AND revision<=?').run(d.id,d.revision-50);
  }
  history(id){
    if(!this.db.prepare('SELECT 1 FROM decks WHERE id=?').get(id))throw new StoreError('Deck not found',404);
    return this.db.prepare("SELECT revision,json_extract(data,'$.title') AS title,updated_at AS updatedAt FROM history WHERE deck_id=? ORDER BY revision DESC").all(id).map(row=>({...row}));
  }
/** @param {string} id @param {{revision?:number,targetRevision?:number}} [options] */
  restore(id,{revision,targetRevision}={}){
    if(!Number.isSafeInteger(targetRevision)||targetRevision<1)throw new StoreError('Invalid history revision',400);
    const row=this.db.prepare('SELECT data FROM history WHERE deck_id=? AND revision=?').get(id,targetRevision);
    if(!row)throw new StoreError('History revision not found',404);
    return this.update(id,{...JSON.parse(String(row.data)),revision});
  }
  close(){this.db.close();}
}
