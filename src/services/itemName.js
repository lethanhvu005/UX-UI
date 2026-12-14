// Keep the detected object's common Vietnamese name; avoid visual details in the title.
// The detailed explanation remains in reason, instructions, and warnings.
export function conciseWasteItemName(value) {
  if (typeof value !== 'string') return value;
  const name=value.trim().replace(/\s+/g,' ');
  const s=name.toLocaleLowerCase('vi');
  // Only normalize familiar objects, never guess a class for an uncertain item.
  if (/^(?:một\s+)?(?:tờ\s+)?giấy(?:\s+(?:bị\s+)?(?:vo\s*(?:tròn|nhàu)|nhăn(?:\s+nhúm)?|nhàu(?:\s+nát)?|gấp(?:\s+lại)?|rách(?:\s+nát)?|màu\s+.+|trắng|vàng|xanh|đỏ|đen|nâu))(?:\b|$)/iu.test(s)) return 'Giấy';
  if (/^(?:một\s+)?(?:chiếc\s+|cái\s+)?chai\s+(?:nước\s+)?(?:bằng\s+)?nhựa(?:\s|$)/iu.test(s)) return 'Chai nhựa';
  if (/^(?:một\s+)?(?:chiếc\s+|cái\s+)?chai\s+nhựa(?:\s|$)/iu.test(s)) return 'Chai nhựa';
  // Remove only trailing descriptions introduced by explicit visual-detail words.
  const shortened=name.replace(/\s*[,;:(-]\s*(?:màu|bị|có màu|hình dáng|đang)\b.*$/iu,'').trim();
  return shortened||name;
}
