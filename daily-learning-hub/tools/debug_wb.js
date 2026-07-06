const fs = require('fs');

const trace = JSON.parse(fs.readFileSync('C:/Users/Lenovo/.workbuddy/traces/1764/trace_520fb1dfecba4a5ab4085a6e3ec10f26.json', 'utf8'));
const genSpan = trace.spans.find(s => s.type === 'generation');
const msgs = JSON.parse(genSpan.toolInput);
const userMsgs = msgs.filter(m => m.role === 'user');

const result = [];
result.push('Total messages: ' + msgs.length);
result.push('User messages: ' + userMsgs.length);
result.push('');

userMsgs.forEach((m, i) => {
  const c = typeof m.content === 'string' ? m.content : JSON.stringify(m.content);
  result.push('User[' + i + ']: len=' + c.length + ' hasOpen=' + c.includes('<user_query>') + ' hasClose=' + c.includes('</user_query>'));
  const match = c.match(/<user_query>([\s\S]*?)<\/user_query>/);
  if (match) {
    result.push('  Regex matched! Content (first 200):');
    result.push('  ' + match[1].substring(0, 200));
  } else {
    result.push('  No regex match. Content (first 200):');
    result.push('  ' + c.substring(0, 200));
  }
  result.push('');
});

// Check if any user message content contains system prompt
const hasSysPrompt = userMsgs.some(m => {
  const c = typeof m.content === 'string' ? m.content : '';
  return c.includes('This conversation is powered by Auto');
});
result.push('Any user msg has system prompt: ' + hasSysPrompt);

const outPath = 'C:/Users/Lenovo/.zcode/cli/artifacts/debug_result.txt';
fs.writeFileSync(outPath, result.join('\n'), 'utf8');
console.log('Written to: ' + outPath);
