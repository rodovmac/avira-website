import { DatabaseSync } from 'node:sqlite'
import { randomUUID, createHash } from 'node:crypto'

export const hash = value => createHash('sha256').update(value).digest('hex')
export class Problem extends Error { constructor(status, message) { super(message); this.status = status } }
export function clean(value, max=500) { if (typeof value !== 'string' || value.length > max) throw new Problem(400,'Проверьте заполненные поля'); return value.trim() }
const modes = ['named','anonymous']
const statuses = ['pending','approved','rejected','unpublished']
const kinds = ['portrait','portfolio','artwork_photo','artwork_video']
function checkPseudonym(mode,name,pseudonym){if(mode==='anonymous'&&(pseudonym.toLocaleLowerCase()===name.toLocaleLowerCase()||/https?:|www\.|@|(?:\p{Nd}[\s()+-]*){7}/iu.test(pseudonym.normalize('NFKC'))))throw new Problem(400,'Псевдоним не должен совпадать с настоящим именем или содержать контакты')}
export function createStore(path) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS artists(id TEXT PRIMARY KEY,name TEXT NOT NULL,pseudonym TEXT NOT NULL,phone TEXT NOT NULL,mode TEXT NOT NULL,bio TEXT NOT NULL,status TEXT NOT NULL,version INTEGER NOT NULL,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS artist_accounts(owner TEXT PRIMARY KEY, artist_id TEXT UNIQUE NOT NULL REFERENCES artists(id), accepted INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS artist_clips(id TEXT PRIMARY KEY, artist_id TEXT NOT NULL REFERENCES artists(id), work TEXT NOT NULL REFERENCES media(id), file_key TEXT UNIQUE, created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY,artist_id TEXT NOT NULL REFERENCES artists(id),kind TEXT NOT NULL,title TEXT NOT NULL,artwork_code TEXT NOT NULL,description TEXT NOT NULL,mime TEXT NOT NULL,file_key TEXT NOT NULL,status TEXT NOT NULL,reason TEXT NOT NULL,version INTEGER NOT NULL,created INTEGER NOT NULL,reviewed INTEGER,reviewer TEXT);
  CREATE TABLE IF NOT EXISTS removed_artworks(work TEXT PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE);
  CREATE TABLE IF NOT EXISTS resales(work TEXT PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE,owner TEXT NOT NULL,author TEXT,phone TEXT NOT NULL,withdrawn INTEGER NOT NULL DEFAULT 0);
  CREATE INDEX IF NOT EXISTS resales_owner ON resales(owner);
  CREATE TABLE IF NOT EXISTS uploaded_videos(video TEXT PRIMARY KEY REFERENCES media(id),work TEXT NOT NULL REFERENCES media(id));
  CREATE TABLE IF NOT EXISTS video_locales(video TEXT PRIMARY KEY REFERENCES uploaded_videos(video),lang TEXT NOT NULL CHECK(lang IN ('ru','he','ar','en')),parent TEXT REFERENCES uploaded_videos(video));
  CREATE INDEX IF NOT EXISTS video_family ON video_locales(parent,lang);
  CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,actor TEXT NOT NULL,action TEXT NOT NULL,entity TEXT NOT NULL,detail TEXT NOT NULL,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,email TEXT NOT NULL,subject TEXT NOT NULL,expires INTEGER NOT NULL,csrf TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS login_attempts(browser_hash TEXT PRIMARY KEY,state TEXT NOT NULL,nonce TEXT NOT NULL,verifier TEXT NOT NULL,expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS public_profiles(slug TEXT PRIMARY KEY,artist_id TEXT NOT NULL REFERENCES artists(id));
  CREATE TABLE IF NOT EXISTS media_revisions(media_id TEXT NOT NULL REFERENCES media(id),version INTEGER NOT NULL,snapshot TEXT NOT NULL,changed_by TEXT NOT NULL,changed_at INTEGER NOT NULL,PRIMARY KEY(media_id,version));
  `)
  function tx(fn) { db.exec('BEGIN IMMEDIATE'); try {const result=fn();db.exec('COMMIT');return result} catch(e){db.exec('ROLLBACK');throw e} }
  function audit(actor,action,entity,detail='') {db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(randomUUID(),actor,action,entity,detail,Date.now())}
  function artist(id) {const row=db.prepare('SELECT * FROM artists WHERE id=?').get(id);if(!row)throw new Problem(404,'Художник не найден');return row}
  function media(id) {const row=db.prepare('SELECT * FROM media WHERE id=?').get(id);if(!row)throw new Problem(404,'Материал не найден');return row}
  function checkVersion(row,version){if(!Number.isInteger(version)||row.version!==version)throw new Problem(409,'Запись уже изменена. Обновите страницу')}
  function addArtist(input,actor,owner=null) {
    const name=clean(input.name,120),pseudonym=clean(input.pseudonym??'',120),phone=clean(input.phone??'',20).replace(/[+\s()-]/g,''),bio=clean(input.bio??'',2000),mode=input.mode??'named'
    if(!name||!modes.includes(mode)|| (phone&&!/^[1-9]\d{7,14}$/.test(phone)) || (mode==='anonymous'&&!pseudonym))throw new Problem(400,'Укажите имя, корректный телефон и псевдоним для анонимного режима')
    checkPseudonym(mode,name,pseudonym)
    return tx(()=>{const id=randomUUID();db.prepare('INSERT INTO artists VALUES(?,?,?,?,?,?,?,?,?)').run(id,name,pseudonym,phone,mode,bio,'pending',1,Date.now());db.prepare('INSERT INTO public_profiles VALUES(?,?)').run(id,id);if(owner)db.prepare('INSERT INTO artist_accounts VALUES(?,?,?)').run(owner,id,Date.now());audit(actor,'artist.created',id);return artist(id)})
  }
  function updateArtist(id,input,actor) {return tx(()=>{
    const old=artist(id);checkVersion(old,input.version)
    const mode=input.mode??old.mode,status=input.status??old.status
    const pseudonym=clean(input.pseudonym??old.pseudonym,120),bio=clean(input.bio??old.bio,2000),name=clean(input.name??old.name,120),phone=clean(input.phone??old.phone,30).replace(/[+\s()-]/g,'')
    if(!modes.includes(mode)||!['pending','active','suspended'].includes(status)||!name||(mode==='anonymous'&&!pseudonym))throw new Problem(400,'Некорректный режим или статус')
    if(phone&&!/^[1-9]\d{7,14}$/.test(phone))throw new Problem(400,'Укажите телефон с кодом страны')
    checkPseudonym(mode,name,pseudonym)
    db.prepare('UPDATE artists SET name=?,pseudonym=?,phone=?,bio=?,mode=?,status=?,version=version+1 WHERE id=?').run(name,pseudonym,phone,bio,mode,status,id)
    if(mode!==old.mode||status!=='active'||name!==old.name)db.prepare("UPDATE media SET status='unpublished',reason=?,version=version+1,reviewed=?,reviewer=? WHERE artist_id=? AND status='approved'").run(mode!==old.mode||name!==old.name?'Изменение режима или имени: нужна повторная модерация':'Профиль неактивен',Date.now(),actor,id)
    audit(actor,'artist.updated',id,JSON.stringify({from:old.mode,to:mode,status}));return artist(id)
  })}
  function addMedia(input,actor){
    const title=clean(input.title,160),description=clean(input.description??'',3000),artworkCode=clean(input.artwork_code??'',30)
    if(!title||!kinds.includes(input.kind)||!['image/jpeg','image/png','image/webp','video/mp4'].includes(input.mime)||!/^[a-f0-9-]{36}\.(jpg|mp4)$/.test(input.file_key))throw new Problem(400,'Некорректный материал')
    if((input.kind==='artwork_video')!==input.mime.startsWith('video/'))throw new Problem(400,'Тип материала не соответствует файлу')
    return tx(()=>{
      // Private container for moderated media only. No profile or artist login.
      if(input.resale){
        if(input.artist_id!=='resale'||input.kind!=='artwork_photo')throw new Problem(400,'Invalid resale')
        db.prepare("INSERT OR IGNORE INTO artists VALUES('resale','Перепродажа','','','named','','active',1,?)").run(Date.now())
      }else if(input.artist_id==='resale')throw new Problem(403,'Reserved')
      const a=artist(input.artist_id);if(a.mode==='anonymous'&&input.kind==='portrait')throw new Problem(400,'Личное фото недоступно в анонимном режиме');const id=randomUUID();db.prepare('INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id,a.id,input.kind,title,artworkCode,description,input.mime,input.file_key,'pending','',1,Date.now(),null,null);if(input.videoWork){
      const w=media(input.videoWork)
      if(input.kind!=='artwork_video'||w.artist_id!==a.id||w.kind!=='artwork_photo')throw new Problem(400,'Invalid work')
      db.prepare('INSERT INTO uploaded_videos VALUES(?,?)').run(id,w.id)
      if(input.videoLang && !input.videoParent){
        if(!['ru','he','ar','en'].includes(input.videoLang))throw new Problem(400,'Invalid video language')
        db.prepare('INSERT INTO video_locales VALUES(?,?,NULL)').run(id,input.videoLang)
      }
      if(input.videoParent){
        const base=db.prepare('SELECT u.work,l.parent FROM uploaded_videos u LEFT JOIN video_locales l ON l.video=u.video WHERE u.video=?').get(input.videoParent)
        if(!base||base.work!==w.id||base.parent||!['ru','he','ar','en'].includes(input.videoLang))throw new Problem(400,'Invalid video variant')
        db.prepare('INSERT INTO video_locales VALUES(?,?,?)').run(id,input.videoLang,input.videoParent)
      }
    }
    if(input.resale){
      const {owner,author,phone}=input.resale
      db.prepare('INSERT INTO resales(work,owner,author,phone) VALUES(?,?,?,?)').run(id,owner,author,phone)
    }
    audit(actor,'media.submitted',id);return media(id)})
  }
  function review(id,input,actor){return tx(()=>{
    const old=media(id);checkVersion(old,input.version);const a=artist(old.artist_id),status=input.status,reason=clean(input.reason??'',1000)
    if(!statuses.includes(status))throw new Problem(400,'Некорректное решение')
    if((status==='rejected'||status==='unpublished')&&!reason)throw new Problem(400,'Укажите причину решения')
    if(input.withdraw && status==='unpublished')db.prepare('UPDATE resales SET withdrawn=1 WHERE work=?').run(id)
    if(input.removeArtwork && status==='unpublished' && old.kind==='artwork_photo')db.prepare('INSERT INTO removed_artworks(work) VALUES(?)').run(id)
    if(status==='approved'){
      if(db.prepare('SELECT 1 FROM removed_artworks WHERE work=?').get(id))throw new Problem(409,'Картина удалена художником')
      if(db.prepare('SELECT 1 FROM resales WHERE work=? AND withdrawn=1').get(id))throw new Problem(409,'Владелец снял картину с продажи')
      if(a.status!=='active')throw new Problem(409,'Сначала активируйте профиль художника')
      if(!input.rightsChecked||!input.contentChecked)throw new Problem(400,'Подтвердите проверку прав и содержимого')
      if(a.mode==='anonymous'&&(!input.anonymityChecked||old.kind==='portrait'))throw new Problem(400,'Подтвердите проверку анонимности')
      const text=old.title+' '+old.description
      if(a.mode==='anonymous'&&(/https?:|www\.|@|(?:\d[\s()+-]*){7}/i.test(text)||(a.name.length>3&&text.toLowerCase().includes(a.name.toLowerCase()))))throw new Problem(400,'В публичном тексте обнаружены контакты или имя художника')
    }
    db.prepare('UPDATE media SET status=?,reason=?,reviewed=?,reviewer=?,version=version+1 WHERE id=?').run(status,reason,Date.now(),actor,id)
    audit(actor,'media.'+status,id,JSON.stringify({reason,version:old.version,rights:!!input.rightsChecked,content:!!input.contentChecked,anonymity:!!input.anonymityChecked}));return media(id)
  })}
  function editMedia(id,input,actor){return tx(()=>{
    const old=media(id);checkVersion(old,input.version)
    const title=clean(input.title??old.title,160),description=clean(input.description??old.description,3000),artworkCode=clean(input.artwork_code??old.artwork_code,30)
    if(!title)throw new Problem(400,'Укажите название материала')
    if(title===old.title&&description===old.description&&artworkCode===old.artwork_code)return old
    db.prepare('INSERT INTO media_revisions VALUES(?,?,?,?,?)').run(id,old.version,JSON.stringify(old),actor,Date.now())
    db.prepare("UPDATE media SET title=?,description=?,artwork_code=?,status='pending',reason='',reviewed=NULL,reviewer=NULL,version=version+1 WHERE id=?").run(title,description,artworkCode,id)
    audit(actor,'media.edited',id,JSON.stringify({previousVersion:old.version,version:old.version+1,from:old.status,to:'pending'}))
    return media(id)
  })}
  function history(id){media(id);return db.prepare('SELECT version,snapshot,changed_by,changed_at FROM media_revisions WHERE media_id=? ORDER BY version DESC LIMIT 50').all(id).map(row=>{const previous=JSON.parse(row.snapshot);return {version:row.version,title:previous.title,description:previous.description,artwork_code:previous.artwork_code,status:previous.status,changed_by:row.changed_by,changed_at:row.changed_at}})}
  function bootstrap(){return {artists:db.prepare('SELECT * FROM artists WHERE id<>\'resale\' ORDER BY created DESC LIMIT 500').all(),media:db.prepare('SELECT m.*,CASE WHEN r.work IS NULL THEN a.name ELSE \'Перепродажа · \' || coalesce(r.author,\'Автор неизвестен\') END AS artist_name,a.pseudonym,a.mode FROM media m JOIN artists a ON a.id=m.artist_id LEFT JOIN resales r ON r.work=m.id ORDER BY m.created DESC LIMIT 500').all(),audit:db.prepare('SELECT * FROM audit ORDER BY created DESC LIMIT 100').all()}}
  function publicMedia(id){if(db.prepare("SELECT 1 FROM uploaded_videos WHERE video=?").get(id))return null;const row=db.prepare("SELECT m.id,m.artist_id,m.kind,m.title,m.description,m.artwork_code,m.file_key,m.mime,a.mode,CASE WHEN a.id='resale' THEN coalesce(r.author,'Автор неизвестен') ELSE a.name END AS name,a.pseudonym FROM media m JOIN artists a ON a.id=m.artist_id LEFT JOIN resales r ON r.work=m.id WHERE m.id=? AND m.status='approved' AND a.status='active'").get(id);if(!row)return null;const {file_key,mime,name,pseudonym,...safe}=row;return {...safe,artist_name:row.mode==='anonymous'?pseudonym:name}}
  return {db,artist,media,addArtist,updateArtist,addMedia,review,editMedia,history,bootstrap,publicMedia,close:()=>db.close()}
}
