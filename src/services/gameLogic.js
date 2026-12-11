// Pure rules shared by native screens and Node tests.
export const WIN_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
export function boardResult(board) {
  for (const line of WIN_LINES) {
    const [a,b,c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return { winner: board[a], line };
  }
  return board.every(Boolean) ? { winner: 'draw', line: [] } : null;
}
export function bestMove(board, computer = 'O', human = 'X') {
  if (boardResult(board)) return -1;
  function score(position, turn, depth) {
    const result = boardResult(position);
    if (result) return result.winner === computer ? 10 - depth : result.winner === human ? depth - 10 : 0;
    const values = position.flatMap((cell, i) => cell ? [] : [score(position.map((v, k) => k === i ? turn : v), turn === computer ? human : computer, depth + 1)]);
    return turn === computer ? Math.max(...values) : Math.min(...values);
  }
  let best = -Infinity;
  let move = -1;
  // Prefer centre/corners when two moves have the same eventual score.
  for (const i of [4,0,2,6,8,1,3,5,7]) {
    if (board[i]) continue;
    const value = score(board.map((v, k) => k === i ? computer : v), human, 0);
    if (value > best) { best = value; move = i; }
  }
  return move;
}
export function localDay(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
}
export function parseSchedule(day, time, now = Date.now()) {
  const dateMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(day ?? '').trim());
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? '').trim());
  if (!dateMatch || !timeMatch) return { error: 'Nhập ngày DD/MM/YYYY và giờ HH:MM.' };
  const [,d,m,y] = dateMatch.map(Number);
  const [,h,min] = timeMatch.map(Number);
  const date = new Date(y,m-1,d,h,min,0,0);
  if (h > 23 || min > 59 || date.getFullYear() !== y || date.getMonth() !== m-1 || date.getDate() !== d) return { error: 'Ngày hoặc giờ chưa hợp lệ.' };
  if (date.getTime() <= now) return { error: 'Chọn thời gian trong tương lai.' };
  return { date };
}
export function appendGameResult(results, result) {
  return [result, ...(results || []).filter(item => item.id !== result.id)].slice(0,100);
}

export const GREEN_LEVELS = [
  { id: 'practice', label: 'Làm quen', rounds: 1, timeLimit: 0, lives: 0, detail: '8 món · Không giới hạn thời gian' },
  { id: 'challenge', label: 'Thử thách', rounds: 2, timeLimit: 120, lives: 5, detail: '16 món · 2 phút · 5 lượt sai' },
  { id: 'master', label: 'Cao thủ', rounds: 3, timeLimit: 150, lives: 3, detail: '24 món · 2 phút 30 · 3 lượt sai' },
];
export const WASTE_BINS = [
  { id: 'organic', label: 'Hữu cơ', icon: 'leaf-outline', color: '#59943a' },
  { id: 'recycle', label: 'Tái chế', icon: 'refresh-outline', color: '#258476' },
  { id: 'inorganic', label: 'Còn lại', icon: 'trash-outline', color: '#72777a' },
  { id: 'hazardous', label: 'Nguy hại', icon: 'warning-outline', color: '#bb4552' },
];
export const WASTE_ITEMS = [
  { id: 'battery', img: 'wi_battery', name: 'Pin cũ', group: 'hazardous', why: 'Pin cần được thu gom riêng tại điểm nhận pin, không bỏ vào rác sinh hoạt.' },
  { id: 'dirty-bag', img: 'wi_bag', name: 'Túi bẩn', group: 'inorganic', why: 'Túi dính bẩn không đưa chung vào rác tái chế sạch.' },
  { id: 'tissue', img: 'wi_tissue', name: 'Khăn giấy bẩn', group: 'inorganic', why: 'Khăn giấy đã dùng không thuộc nhóm giấy tái chế sạch.' },
  { id: 'vegetable', img: 'wi_veg', name: 'Rau thừa', group: 'organic', why: 'Rau thừa tách khỏi bao bì thuộc nhóm hữu cơ.' },
  { id: 'bottles', img: 'wi_bottles', name: 'Chai nhựa sạch', group: 'recycle', why: 'Làm rỗng, giữ chai sạch và khô để giao nơi nhận tái chế.' },
  { id: 'ceramic', img: 'wi_foil', name: 'Gốm vỡ', group: 'inorganic', why: 'Gốm vỡ không tái chế chung với chai lọ. Bọc kín phần sắc nhọn trước khi thu gom.' },
  { id: 'banana', img: 'wi_banana', name: 'Chuối hỏng', group: 'organic', why: 'Chuối hỏng và vỏ chuối đã bỏ bao bì thuộc nhóm hữu cơ.' },
  { id: 'cardboard', img: 'wi_boxes', name: 'Carton khô', group: 'recycle', why: 'Carton sạch và khô có thể giao nơi nhận tái chế giấy.' },
  { id: 'glass', emoji: '🍾', name: 'Chai thủy tinh', group: 'recycle', why: 'Chai thủy tinh rỗng có thể thu gom riêng để tái chế theo nơi tiếp nhận.' },
  { id: 'can', emoji: '🥫', name: 'Lon sạch', group: 'recycle', why: 'Lon kim loại sạch có thể giao nơi thu mua hoặc thu gom tái chế.' },
  { id: 'book', emoji: '📚', name: 'Giấy sách khô', group: 'recycle', why: 'Giấy sạch, khô thuộc nhóm tái chế. Sách còn tốt nên tặng hoặc dùng lại.' },
  { id: 'rice', emoji: '🍚', name: 'Cơm thừa', group: 'organic', why: 'Thức ăn thừa tách khỏi hộp và túi thuộc nhóm hữu cơ.' },
  { id: 'peel', emoji: '🍊', name: 'Vỏ cam', group: 'organic', why: 'Vỏ trái cây không lẫn bao bì có thể thu gom cùng rác hữu cơ.' },
  { id: 'leaves', emoji: '🍂', name: 'Lá khô', group: 'organic', why: 'Lá cây thuộc nhóm hữu cơ; có thể ủ khi điều kiện phù hợp.' },
  { id: 'fluorescent', emoji: '💡', name: 'Đèn huỳnh quang', group: 'hazardous', why: 'Đèn huỳnh quang cần thu gom riêng. Giữ nguyên vẹn và giao nơi tiếp nhận phù hợp.' },
  { id: 'receipt', emoji: '🧾', name: 'Hóa đơn nhiệt', group: 'inorganic', why: 'Giấy in nhiệt không trộn với giấy sạch để tái chế thông thường; kiểm tra quy định địa phương.' },
];
export function seededRandom(seed = 1) {
  let value = Math.floor(Number(seed) || 1) >>> 0;
  return () => { value = (Math.imul(value, 1664525) + 1013904223) >>> 0; return value / 4294967296; };
}
export function shuffleItems(items, random = Math.random) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(random() * (i + 1))));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function createGreenRound(round = 0, seed = 1) {
  const random = seededRandom(seed + round * 8171);
  const chosen = WASTE_BINS.map(bin => shuffleItems(WASTE_ITEMS.filter(item => item.group === bin.id), random)[0]);
  const rest = shuffleItems(WASTE_ITEMS.filter(item => !chosen.some(selected => selected.id === item.id)), random);
  return shuffleItems([...chosen, ...rest.slice(0, 4)], random);
}
export function gradeGreenRound(items, placed) {
  const wrong = items.filter(item => placed[item.id] !== item.group);
  return { correct: items.length - wrong.length, wrong, complete: items.every(item => !!placed[item.id]) };
}
export function greenScore(correct, mistakes, secondsLeft = 0) {
  return Math.max(0, correct * 10 - mistakes * 2 + Math.floor(Math.max(0, secondsLeft) / 5));
}
export function computerMove(board, { difficulty = 'hard', computer = 'O', human = 'X', random = Math.random } = {}) {
  if (boardResult(board)) return -1;
  const empty = board.map((cell, i) => cell ? -1 : i).filter(i => i >= 0);
  const randomMove = () => empty[Math.min(empty.length - 1, Math.max(0, Math.floor(random() * empty.length)))];
  if (difficulty === 'easy') return randomMove();
  if (difficulty === 'normal') {
    for (const symbol of [computer, human]) {
      const winning = empty.find(i => boardResult(board.map((cell, index) => index === i ? symbol : cell))?.winner === symbol);
      if (winning != null) return winning;
    }
    if (!board[4]) return 4;
    return randomMove();
  }
  return bestMove(board, computer, human);
}
export const DUCK_LEVELS = [
  { id: 'easy', label: 'Thư giãn', target: 40, botSeconds: 22, detail: '40 nhịp · Máy về đích sau khoảng 22 giây' },
  { id: 'normal', label: 'Nhanh tay', target: 55, botSeconds: 18, detail: '55 nhịp · Máy về đích sau khoảng 18 giây' },
  { id: 'hard', label: 'Bứt tốc', target: 70, botSeconds: 15, detail: '70 nhịp · Máy về đích sau khoảng 15 giây' },
];
export function duckOpponentDistance(elapsedSeconds, level) {
  const progress = Math.max(0, Math.min(1, elapsedSeconds / level.botSeconds));
  return Math.max(0, Math.min(level.target, level.target * (progress + Math.sin(progress * Math.PI * 6) * 0.012)));
}
export function formatGameTime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
export function bestGameResult(results, game, difficulty) {
  const filtered = (results || []).filter(item => item.game === game && item.won && (!difficulty || item.difficulty === difficulty));
  return filtered.reduce((best, item) => !best || (game === 'duck' ? Number(item.durationMs) > 0 && (!(Number(best.durationMs) > 0) || item.durationMs < best.durationMs) : item.score > best.score) ? item : best, null);
}
