import Database from 'better-sqlite3';
const db = new Database('./data/app.db');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables:', tables);
try {
  const sources = db.prepare('SELECT id, name, platform, file_path FROM sources').all();
  console.log('Sources:', JSON.stringify(sources, null, 2));
} catch(e) {
  console.log('No sources table:', e.message);
}
db.close();
