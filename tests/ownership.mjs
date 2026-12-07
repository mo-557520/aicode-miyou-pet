import assert from 'node:assert/strict';

export function checkStateOwnership(text, label) {
  const aliases = new Set();
  const foreign = /modules\s*\[\s*(['"])([^'"]+)\1\s*\]\s*\.\s*state\b/g;
  const roots = [];
  for (const match of text.matchAll(foreign)) {
    if (match[2] === 'bridge') continue;
    roots.push(match[0]);
  }
  for (const root of roots) {
    const escaped = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    for (const match of text.matchAll(new RegExp('(?:const|let|var)\\s+(\\w+)\\s*=\\s*' + escaped + '(?:\\s*(?:\\.\\s*\\w+|\\[[^\\]]+\\]))*\\s*[;,]', 'g'))) aliases.add(match[1]);
  }
  const targets = roots.map(root => ({ pattern: root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), alias: false })).concat([...aliases].map(name => ({ pattern: '\\b' + name + '\\b', alias: true })));
  const chain = '(?:\\s*(?:\\.\\s*\\w+|\\[[^\\]]+\\]))*';
  for (const target of targets) {
    const base = '(?:' + target.pattern + ')' + (target.alias ? '(?:\\s*(?:\\.\\s*\\w+|\\[[^\\]]+\\]))+' : chain);
    const collectionBase = '(?:' + target.pattern + ')' + chain;
    assert.doesNotMatch(text, new RegExp(base + '\\s*(?:=(?!=)|[+*/%&|^-]=|\\?\\?=|\\|\\|=|&&=|\\+\\+|--)'), label + ' mutates foreign state');
    assert.doesNotMatch(text, new RegExp('(?:delete\\s+|\\+\\+|--)' + base), label + ' mutates foreign state');
    assert.doesNotMatch(text, new RegExp(collectionBase + '\\s*\\.\\s*(?:push|pop|shift|unshift|splice|sort|reverse|fill|copyWithin|set|add|delete|clear)\\s*\\('), label + ' mutates a foreign collection');
    assert.doesNotMatch(text, new RegExp('Object\\.(?:assign|defineProperty|defineProperties)\\s*\\(\\s*' + collectionBase + '\\s*,'), label + ' mutates a foreign object');
  }
}
