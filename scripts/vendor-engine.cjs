'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'node_modules/chess.js/package.json'),'utf8'));
if(manifest.name!=='chess.js'||manifest.version!=='1.4.0'||manifest.license!=='BSD-2-Clause')throw Error('Unexpected chess.js dependency; use npm ci with the pinned lock.');
const dir=path.join(root,'node_modules/chess.js');
const file=fs.readFileSync(path.join(dir,'dist/cjs/chess.js'),'utf8').trimEnd()
 .replace(/\n\/\/# sourceMappingURL=chess\.js\.map$/,'');
const license=fs.readFileSync(path.join(dir,'LICENSE'),'utf8').trimEnd();
if(/<\/(script|style)/i.test(file)||license.includes('*/'))throw Error('Upstream source cannot safely be embedded.');
const out=[
 '/*', 'chess.js '+manifest.version+' ('+manifest.license+'). Generated offline wrapper, project script: scripts/vendor-engine.cjs.',
 'Upstream CJS distribution wrapped in an isolated closure; source map comment removed.',
 license,'*/',
 'const BOARD_CHESS = (() => {',
 '"use strict";',
 'const exports = {};',
 file,
 'return Object.freeze({Chess:exports.Chess, SQUARES:exports.SQUARES, validateFen:exports.validateFen});',
 '})();',
 'if (typeof module === "object" && module.exports) module.exports = BOARD_CHESS;',
 ''
].join('\n');
const dest=path.join(root,'public/chess-engine.js');
if(process.argv.includes('--check')){
 if(!fs.existsSync(dest)||!fs.readFileSync(dest).equals(Buffer.from(out)))throw Error('chess-engine.js differs from the pinned reproducible artifact.');
}else{fs.writeFileSync(dest,out);}
console.log('chess-engine.js: '+Buffer.byteLength(out)+' bytes; SHA256 '+createHash('sha256').update(out).digest('hex'));
