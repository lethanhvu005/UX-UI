import { HANDBOOK } from '../data/content.js';
export function normalizeText(text = '') {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim();
}
const keywords = {
  battery: ['pin','ac quy','battery'], carton: ['carton','cac tong','thung giay','bia cung'],
  organic: ['huu co','rau','vo trai cay','thuc an','la cay','ba ca phe','compost'],
  glass: ['thuy tinh','chai lo','manh vo','glass'], clothes: ['ao quan','quan ao','vai','giay dep','clothes'],
  paper: ['giay','sach','bao cu','tap chi','paper'], plastic: ['nhua','chai nuoc','nilon','ni long','ong hut','pet','plastic'],
};
const help = 'Bạn có thể hỏi về nhựa, giấy, thủy tinh, pin, rác hữu cơ, quần áo hoặc carton. Mình tra cứu từ sổ tay GreenSteps đang có trên thiết bị.';
export function answerWasteQuestion(question, previousMaterial = null) {
  const q = normalizeText(question);
  if (/^(xin chao|chao|hello|hi|cam on|thanks)[!. ]*$/.test(q)) return { text: `Chào bạn! 🌱 ${help}` };
  if (/gan (day|nhat)|diem thu gom|ban do|o dau/.test(q)) return { text: 'Mở bản đồ để xem các điểm đã lưu hoặc tìm điểm thu gom theo vị trí của bạn. Kiểm tra thông tin nơi thu gom trước khi mang rác đến.', route: 'map', action: 'Mở bản đồ' };
  if (/kim tiem|y te|hoa chat|nguy hai|bong den/.test(q) && !/pin|ac quy/.test(q)) return { text: 'Đây là nhóm cần thu gom riêng. Không trộn với rác tái chế hoặc rác hữu cơ; không tháo, đập vỡ hoặc đốt. Mang đến điểm tiếp nhận phù hợp. Với vật sắc nhọn, dùng hộp cứng có nắp và liên hệ đơn vị thu gom để biết cách bàn giao.', route: 'map', action: 'Tìm điểm thu gom' };
  if (/bao nhieu|tan rac|thong ke|the gioi/.test(q)) return { text: 'Mình chưa có số liệu cập nhật hoặc nguồn xác minh cho con số này. Bạn có thể xem lượng rác mình đã ghi nhận trong Thống kê.', route: 'stats', action: 'Xem thống kê cá nhân' };
  const matched = Object.entries(keywords).filter(([,words]) => words.some(word => new RegExp(`(?:^|\\s)${word}(?:$|\\s|[?.!,])`).test(q)));
  let ids = matched.map(([id]) => id);
  if (ids.includes('clothes') && /giay dep/.test(q)) ids = ids.filter(id => id !== 'paper');
  if (ids.includes('carton')) ids = ids.filter(id => id !== 'paper');
  if (!ids.length && previousMaterial && /cach|xu ly|nen|khong|meo|tai su dung/.test(q)) ids = [previousMaterial];
  if (!ids.length) return { text: `Mình chưa tìm được nội dung phù hợp. ${help}` };
  const materials = ids.map(id => HANDBOOK.find(item => item.id === id)).filter(Boolean);
  const material = materials[0];
  const wantDonts = /khong nen|can tranh|khong duoc|nguy hiem/.test(q);
  const wantTips = /meo|tai su dung|tan dung|quyen tang/.test(q);
  const sections = materials.map(item => {
    const rules = wantDonts ? item.donts : wantTips ? item.tips : item.rules;
    const useful = rules.filter(rule => !/màu /i.test(rule));
    return `${item.title}\n${item.desc.replace(/ – /g, ': ')}\n${(useful.length ? useful : rules).slice(0,3).map(rule => `• ${rule}`).join('\n')}`;
  });
  return { text: `${sections.join('\n\n')}\n\nMàu thùng và loại vật liệu được nhận có thể khác nhau theo nơi thu gom. Hãy xem nhãn hướng dẫn tại điểm đó.`, materialId: material.id, route: 'handbookItem', params: { id: material.id }, action: 'Mở sổ tay chi tiết' };
}
