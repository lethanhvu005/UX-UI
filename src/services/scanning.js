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

// General separation advice; acceptance depends on the local collection site.
// Sources: https://www.epa.gov/recycle/how-do-i-recycle-common-recyclables
// https://www.epa.gov/recycle/frequent-questions-recycling
// https://www.epa.gov/recycle/used-lithium-ion-batteries
// https://www.epa.gov/recycle/composting-home
const DISPOSAL_NOTES = {
  plastic: [
    'Không để lẫn thức ăn thừa, chất lỏng, pin hoặc rác nguy hại.',
    'Đổ hết chất lỏng, làm sạch và để ráo. Túi nhựa, màng bọc cần điểm thu gom có tiếp nhận.',
  ],
  paper: [
    'Không để lẫn giấy sạch với rác ướt, thức ăn thừa hoặc giấy dính nhiều dầu mỡ.',
    'Giữ giấy khô. Giấy tráng nhựa và giấy vệ sinh cần kiểm tra cách tiếp nhận riêng.',
  ],
  glass: [
    'Không trộn chai, lọ với gốm sứ, gương hoặc bóng đèn.',
    'Thủy tinh vỡ cần bọc kín, ghi chú vật sắc nhọn và hỏi điểm thu gom cách tiếp nhận.',
  ],
  carton: [
    'Tách thức ăn thừa, rác ướt và bao bì nhựa khỏi hộp carton.',
    'Làm phẳng và giữ khô. Hộp bẩn hoặc có lớp chống thấm cần kiểm tra nơi tiếp nhận.',
  ],
  organic: [
    'Tách túi nhựa, kim loại, thủy tinh và pin khỏi rác hữu cơ.',
    'Gom riêng trong dụng cụ có nắp. Khi ủ tại nhà, tránh dầu mỡ, thịt, cá và sản phẩm sữa.',
  ],
  battery: [
    'Để pin riêng, không bỏ vào rác sinh hoạt hoặc thùng tái chế thông thường; chuyển tới điểm thu gom pin.',
    'Không đốt, chọc thủng hoặc tháo pin. Cách điện các đầu cực; pin hỏng cần hỏi nơi thu gom cách xử lý.',
  ],
  clothes: [
    'Không bỏ chung với rác ướt, thức ăn thừa, hóa chất hoặc pin.',
    'Đồ còn dùng được nên giặt sạch, để khô rồi tái sử dụng hoặc quyên góp.',
  ],
};

export const SCAN_MATERIALS = HANDBOOK.map(item => ({
  ...item,
  category: GROUPS[item.id]?.[0] ?? 'recycle',
  categoryLabel: GROUPS[item.id]?.[1] ?? 'Rác tái chế',
  handling: GROUPS[item.id]?.[2] ?? item.desc,
  disposalNotes: DISPOSAL_NOTES[item.id] ?? [],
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
