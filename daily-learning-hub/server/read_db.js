const Database = require('better-sqlite3');
const path = 'C:\\Users\\Lenovo\\AppData\\Roaming\\TRAE SOLO CN\\ModularData\\ai-agent\\database.db';
const db = new Database(path, { readonly: true });

console.log('=== 数据库表结构 ===');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
tables.forEach(t => console.log('  - ' + t.name));

console.log('\n=== 各表记录数 ===');
tables.forEach(t => {
    try {
        const count = db.prepare(`SELECT COUNT(*) as count FROM ${t.name}`).get();
        console.log(`  ${t.name}: ${count.count} 条`);
    } catch(e) {}
});

// 查看第一个表的结构
if (tables.length > 0) {
    const firstTable = tables[0].name;
    console.log(`\n=== ${firstTable} 表结构 ===`);
    const columns = db.prepare(`PRAGMA table_info(${firstTable})`).all();
    columns.forEach(c => console.log(`  ${c.name} (${c.type})`));
    
    // 查看前5条数据
    console.log(`\n=== ${firstTable} 前5条数据 ===`);
    const rows = db.prepare(`SELECT * FROM ${firstTable} LIMIT 5`).all();
    rows.forEach((row, i) => {
        console.log(`\n[${i + 1}]`);
        Object.keys(row).forEach(key => {
            const value = typeof row[key] === 'string' && row[key].length > 100 
                ? row[key].substring(0, 100) + '...' 
                : row[key];
            console.log(`  ${key}: ${value}`);
        });
    });
}

db.close();
