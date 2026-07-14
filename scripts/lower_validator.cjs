// Standalone chess.js validator for use by lower_book_pipeline.py
const { Chess } = require('chess.js');

function validateOne(c) {
  const ch = new Chess();
  // chess.js load() returns undefined on success (or throws on invalid FEN)
  try {
    ch.load(c.fen);
  } catch (e) {
    return { ok: false, reason: 'bad_fen:' + e.message };
  }
  let moves = c.pgn
    .replace(/\{[^}]*\}/g, '')  // strip {comments}
    .replace(/\[.*?\]/g, '')    // strip [variations]
    .trim();
  moves = moves.replace(/1-0|0-1|½-½|\*/g, '').trim();
  if (!moves) return { ok: false, reason: 'no_pgn' };
  const tokens = moves
    .split(/\s+/)
    .filter(Boolean)
    .map(t => t.replace(/^\d+\.+(?=[a-zA-Z])/, ''))  // strip move number prefix
    .filter(t => !/^\d+\.+$/.test(t));               // drop pure move-number tokens
  let lastReply = '';
  let played = 0;
  for (const tok of tokens) {
    try {
      ch.move(tok);
      lastReply = tok;
      played++;
    } catch (e) {
      return { ok: false, reason: `illegal:${tok}:after:${lastReply}` };
    }
  }
  if (ch.isCheckmate()) return { ok: true, kind: 'mate', moves: played };
  if (ch.isStalemate()) return { ok: true, kind: 'stalemate', moves: played };
  if (ch.isInsufficientMaterial()) return { ok: true, kind: 'insuf', moves: played };
  if (ch.isThreefoldRepetition()) return { ok: true, kind: '3fold', moves: played };
  if (ch.isDraw()) return { ok: true, kind: 'draw', moves: played };
  return { ok: true, kind: 'played', moves: played };
}

module.exports = { validateOne };

// If invoked as script: read JSON candidates from file path in argv[2]
if (require.main === module) {
  const fs = require('fs');
  const inputFile = process.argv[2];
  const input = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
  const results = input.map(c => ({ spn: c.spn, ...validateOne(c) }));
  console.log(JSON.stringify(results));
}