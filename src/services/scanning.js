import { HANDBOOK } from '../data/content.js';

// These are the supported materials for confirmed scan records. Gemini may
// suggest a material from the photo; the user confirms or corrects it before save.
const GROUPS = {
  plastic: ['recycle', 'Rác tái chế', 'Nhựa sạch, khô; kiểm tra ký hiệu và hướng dẫn tại điểm thu gom.'],
  paper: ['recycle', 'Rác tái chế', 'Giữ giấy khô, tách giấy dính thức ăn hoặc dầu mỡ.'],
  glass: ['recycle', 'Rác tái chế', 'Tách chai lọ nguyên vẹn; bọc kín và ghi chú nếu thủy tinh vỡ.'],
  carton: ['recycle', 'Rác tái chế', 'Làm phẳng thùng, tách băng keo và giữ khô.'],
  organic: ['organic', 'Rác hữu cơ', 'Tách khỏi bao bì nhựa và chứa trong thùng có nắp.'],
  battery: ['hazardous', 'Rác nguy hại', 'Để riêng và chuyển tới điểm thu gom pin. Không bỏ chung rác sinh hoạt.'],
  clothes: ['reuse', 'Tái sử dụng', 'Giặt sạch đồ còn tốt để tái sử dụng hoặc quyên tặng.'],
};

export const SCAN_MATERIALS = HANDBOOK.map(item => ({
  ...item,
  category: GROUPS[item.id]?.[0] ?? 'recycle',
  categoryLabel: GROUPS[item.id]?.[1] ?? 'Rác tái chế',
  handling: GROUPS[item.id]?.[2] ?? item.desc,
}));

export function materialFor(id) {
  return SCAN_MATERIALS.find(item => item.id === id) ?? null;
}

export function newScanId() {
  return `scan-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseWeight(value) {
  if (value == null || String(value).trim() === '') return { ok: true, value: null };
  const text = String(value).trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,3})?$/.test(text)) return { ok: false, error: 'Nhập khối lượng bằng kg, ví dụ 0,25.' };
  const weight = Number(text);
  if (weight <= 0 || weight > 1000) return { ok: false, error: 'Khối lượng cần lớn hơn 0 và không quá 1.000 kg.' };
  return { ok: true, value: weight };
}
