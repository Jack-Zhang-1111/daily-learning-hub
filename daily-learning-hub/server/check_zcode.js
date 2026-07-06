const Database = require('better-sqlite3');
const db = new Database('C:\\Users\\Lenovo\\.zcode\\cli\\db\\db.sqlite', { readonly: true, fileMustExist: true });

console.log('=== 数据库表结构 ===');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
tables.forEach(t => console.log('  - ' + t.name));

console.log('\n=== 各表记录数 ===');
tables.forEach(t => {
    try {
        const count = db.prepare('SELECT COUNT(*) as count FROM ' + t.name).get();
        console.log('  ' + t.name + ': ' + count.count + ' 条');
    } catch(e) {}
});

console.log('\n=== session 表前 10 条 ===');
const sessions = db.prepare('SELECT id, title, time_created, time_updated FROM session ORDER BY time_updated DESC LIMIT 10').all();
sessions.forEach((s, i) => {
    const created = new Date(s.time_created).toLocaleString();
    const updated = new Date(s.time_updated).toLocaleString();
    console.log('  [' + (i+1) + '] ' + s.id);
    console.log('       title: ' + (s.title || '').substring(0, 60));
    console.log('       created: ' + created + '  updated: ' + updated);
});

console.log('\n=== message 表统计 ===');
const msgCount = db.prepare('SELECT COUNT(*) as c FROM message').get();
console.log('  总消息数: ' + msgCount.c);

const msgByType = db.prepare("SELECT json_extract(data, '$.role') as role, COUNT(*) as count FROM message GROUP BY role").all();
msgByType.forEach(r => console.log('  role=' + r.role + ': ' + r.count + ' 条'));

console.log('\n=== 最近 5 条消息内容预览 ===');
const recent = db.prepare('SELECT id, time_created, data FROM message ORDER BY time_created DESC LIMIT 5').all();
recent.forEach((m, i) => {
    try {
        const data = JSON.parse(m.data);
        const content = typeof data.content === 'string' ? data.content.substring(0, 100) : '[' + data.content.length + ' parts]';
        const time = new Date(m.time_created).toLocaleString();
        console.log('  [' + (i+1) + '] role=' + data.role + ' time=' + time);
        console.log('       content: ' + content);
    } catch(e) {
        console.log('  [' + (i+1) + '] parse error: ' + m.data.substring(0, 80));
    }
});

console.log('\n=== 查看 part 表 ===');
const hasPartTable = tables.some(t => t.name === 'part');
if (hasPartTable) {
    const partCount = db.prepare('SELECT COUNT(*) as c FROM part').get();
    console.log('  part 表: ' + partCount.c + ' 条');
    const samplePart = db.prepare('SELECT data FROM part LIMIT 1').get();
    if (samplePart) {
        console.log('  样例: ' + samplePart.data.substring(0, 200));
    }
}

db.close();
