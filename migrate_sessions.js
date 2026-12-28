const db = require('./node_modules/better-sqlite3')('data/hplabs.db');
try {
  db.prepare("ALTER TABLE lab_sessions ADD COLUMN status TEXT NOT NULL DEFAULT 'active'").run();
  console.log('Added status column');
} catch(e) { console.log('Column exists or error:', e.message); }

db.prepare("UPDATE lab_sessions SET status = 'completed' WHERE completed = 1").run();
console.log('Updated completed sessions');

const now = Date.now();
db.prepare("UPDATE lab_sessions SET status = 'expired' WHERE completed = 0 AND expires_at < " + now).run();
console.log('Updated expired sessions');
