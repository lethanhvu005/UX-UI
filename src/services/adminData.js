// Keep responses associated with their originating Admin tab and query.
// Dashboard counters and account lists share field names but have different types.
export function readAdminPayload(response,key,tab) {
  if(!response||response.key!==key||response.tab!==tab) return null;
  if(!response.payload||typeof response.payload!=='object'||Array.isArray(response.payload))return null;
  return response.payload;
}
export function adminDashboardStats(data) {
  const fields=[['Người dùng','users'],['Admin','admins'],['Bài viết','posts'],['Bình luận','comments'],['Điểm thu gom','collectionPoints'],['Đã xác minh','verifiedPoints'],['Lượt nhận diện','scans'],['Nội dung','content']];
  return fields.map(([label,key])=>{
    const value=data?.[key];
    return [label,typeof value==='number'&&Number.isFinite(value)&&value>=0?Math.floor(value):'—'];
  });
}
