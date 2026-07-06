const Database = require('better-sqlite3');
try {
    const db = new Database('C:\\Users\\Lenovo\\.local\\share\\opencode\\opencode.db', { readonly: true, fileMustExist: true });
    console.log('✅ OpenCode 数据库可读');

    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    console.log('表: ' + tables.map(t => t.name).join(', '));

    tables.forEach(t => {
        try {
            const count = db.prepare('SELECT COUNT(*) as c FROM ' + t.name).get();
            console.log('  ' + t.name + ': ' + count.c + ' 行');
            const cols = db.prepare('PRAGMA table_info(' + t.name + ')').all();
            cols.forEach(c => console.log('    - ' + c.name + ' (' + c.type + ')'));
            // Show sample
            const sample = db.prepare('SELECT * FROM ' + t.name + ' LIMIT 1').get();
            if (sample) {
                const keys = Object.keys(sample);
                keys.forEach(k => {
                    const v = typeof sample[k] === 'string' ? sample[k].substring(0, 100) : sample[k];
                    console.log('    样例 ' + k + ' = ' + v);
                });
            }
        } catch (e) {
            console.log('  ' + t.name + ': 错误 - ' + e.message);
        }
    });

    db.close();
} catch (e) {
    console.log('❌ 错误: ' + e.message);
    if (e.message.includes('BUSY') || e.message.includes('locked')) {
        console.log('💡 提示: 请关闭 OpenCode 再次运行此脚本');
    }
}
