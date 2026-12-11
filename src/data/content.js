// Nội dung lấy từ các frame Figma (hoạt động, tin tức, sổ tay, phần thưởng, cộng đồng).

export const ACTIVITIES = [
  {
    id: 'act1', title: 'GIỜ HỌC XANH', short: 'Giờ học xanh – Bé tập phân loại rác', place: 'Trường Mầm non Tuổi Xanh, TP HCM',
    hero: 'act_hero_1', card: 'home_rectangle737', favImg: 'fav_1', count: '232+', cardCount: '200+',
    stats: [['+ 200 trẻ', 'tham gia'], ['3-5', 'tuổi'], ['45–60', 'phút']],
    heading: 'Bé Ơi, Cùng Nhau Phân Loại Rác Nhé!',
    body: [
      'Hoạt động nhặt rác của các bạn nhỏ trường Mầm non Tuổi Xanh không chỉ là một hoạt động ngoại khóa, mà là một phần quan trọng trong việc giáo dục thế hệ mầm non tương lai về trách nhiệm với môi trường sống. Góp phần hình thành nên những công dân có ý thức, biết yêu quý và bảo vệ hành tinh xanh của chúng ta ngay từ khi còn bé 💚.',
      'Trong “Giờ học xanh”, các bé hát về Trái Đất, nghe chuyện “Những người bạn thùng rác vui vẻ” và học cách phân loại rác. Các em tham gia trò chơi “Ai nhanh – Ai đúng”, thi đua phân loại rác đúng màu. Kết thúc buổi học, các “chiến binh xanh nhí” nhận huy hiệu, chụp ảnh lưu niệm và hứa giữ gìn môi trường sạch đẹp.',
    ],
  },
  {
    id: 'act2', title: 'CÙNG NHAU LÀM VƯỜN SẠCH', short: 'Cùng nhau làm vườn sạch', place: 'Trường THCS Thanh An , Quảng Trị',
    hero: 'act_hero_2', card: 'work737', favImg: 'fav_2', count: '102+', cardCount: '200+',
    stats: [['+ 100 trẻ', 'tham gia'], ['10 - 15', 'tuổi'], ['40–60', 'phút']],
    heading: 'Cùng Nhau Trồng Cây Xanh Nhé',
    body: [
      'Hôm nay, các bạn của Trường THCS Thanh An cùng nhau tham gia hoạt động “Giờ học xanh” thật vui! 🌿',
      'Dưới sự hướng dẫn của thầy cô, từng bạn học sinh tự tay vun đất, tưới nước và trồng nên những cây non đầu tiên. Qua đó, bé học được cách yêu thiên nhiên, biết chăm sóc cây cối và hiểu rằng mỗi hành động nhỏ đều góp phần làm cho Trái Đất thêm xanh hơn. 💚',
      'Đây không chỉ là buổi học, mà còn là hành trình gieo mầm ý thức bảo vệ môi trường ngay từ tuổi thơ!',
    ],
  },
  {
    id: 'act3', title: 'Thanh Niên Làm Sạch Môi Tr..', short: 'Thanh niên làm sạch môi trường biển', place: 'Bải biển Mỹ Khê Đà Nẵng',
    hero: 'act_hero_3', card: 'home_rectangle739', favImg: 'fav_3', count: '300+', cardCount: '250+',
    stats: [['+ 300 người', 'tham gia'], ['> 20', 'tuổi'], ['45–60', 'phút']],
    heading: 'Khi cần Thanh Niên có Khi khó có Thanh Niên',
    body: [
      'Sáng nay, các đoàn viên thanh niên đã ra quân trong chiến dịch “Giờ Học Xanh” với tinh thần đầy nhiệt huyết.',
      'Dưới cái nắng rực rỡ, mọi người cùng nhau thu gom rác, phân loại chất thải và làm sạch khu vực công cộng. Hoạt động không chỉ góp phần bảo vệ môi trường, mà còn lan tỏa thông điệp sống xanh, sống trách nhiệm đến cộng đồng.',
      'Những bàn tay lấm lem đất nhưng ánh mắt vẫn ánh lên niềm vui – hình ảnh đẹp của tuổi trẻ hành động vì Trái Đất xanh – sạch – đẹp!',
    ],
  },
  {
    id: 'act4', title: 'Giờ Học: Bé Vui Phân Loại Rác!', short: 'Trải nghiệm phân loại rác thực tế', place: 'Trường Tiểu Học Vành Khuyên, TP Đà Nẵng',
    hero: 'act_hero_4', card: 'home_rectangle741', favImg: 'fav_4', count: '50+', cardCount: '250+',
    stats: [['+ 50 trẻ', 'tham gia'], ['6 - 10', 'tuổi'], ['45–60', 'phút']],
    heading: 'Chung Tay Thực Hành Phân Loại Rác Vì Trái Đất Xanh',
    body: [
      'Hôm nay, các bạn nhỏ đã có một buổi học thực hành vô cùng ý nghĩa: trải nghiệm tự tay phân loại rác thải.',
      'Thay vì chỉ học qua tranh ảnh, các bé đã trực tiếp "biến" rác thành những tài nguyên có ích bằng cách bỏ rác vào đúng các thùng quy định: "Rác Hữu Cơ", "Rác Vô Cơ" và "Rác Tái Chế".',
      'Hoạt động thực hành này không chỉ giúp các em nhận biết và ghi nhớ các loại rác, mà quan trọng hơn là xây dựng ý thức bảo vệ môi trường ngay từ những năm tháng đầu đời. Nhìn những bàn tay nhỏ bé cẩn thận, hào hứng tham gia, chúng ta tin rằng một thế hệ "chiến binh xanh" đang lớn lên!',
    ],
  },
];

const WASTE_TYPES = [['wt_plastic', 'Rác thải nhựa'], ['wt_industry', 'Rác công nghiệp'], ['wt_ewaste', 'Rác điện tử'], ['wt_household', 'Rác sinh hoạt']];
export { WASTE_TYPES };

// sections: [tiêu đề, [đoạn/gạch đầu dòng]]; phần 2 luôn là "Hình ảnh các loại rác thải phổ biến".
// tabs khớp đúng với Figma: "Tin mới nhất" (205:5166: n4, n5, n6, n7), "Sự kiện sắp tới" (205:5288: n1, n2, n3, n7, n8).
export const NEWS = [
  {
    id: 'n1', hero: 'news_hero_1', thumb: 'news_11m', views: '1.2k', shares: '50', time: '5 phút đọc', tabs: ['events'],
    card: 'Mỗi ngày, thế giới thải ra khoảng 11 triệu...',
    title: 'Mỗi ngày thế giới phải gánh chịu: 11 triệu tấn rác thải',
    lead: ['Bạn có biết?', ' Mỗi ngày, hành tinh của chúng ta đang oằn mình gánh chịu khoảng 11 triệu tấn rác thải. Con số khổng lồ này không chỉ là thống kê; đó là lời cảnh báo'],
    leadMore: ' khẩn cấp về thói quen tiêu dùng và tác động trực tiếp của chúng ta lên môi trường sống. Mỗi ngày, hành tinh của chúng ta đang oằn mình gánh chịu khoảng 11 triệu tấn rác thải.',
    s1: ['1. 11 triệu tấn rác thải mỗi ngày bao gồm những gì:', ['Rác thải sinh hoạt (MSW): Đây là rác thải từ các hộ gia đình, văn phòng, và khu dân cư. Nó bao gồm thức ăn thừa, bao bì, túi nilon, và các vật dụng hàng ngày.', 'Rác thải công nghiệp: Phát sinh từ quá trình sản xuất tại các nhà máy, xí nghiệp.', 'Rác thải điện tử (E-waste): Lượng điện thoại, máy tính, pin và linh kiện cũ đang tăng lên với tốc độ chóng mặt và chứa nhiều kim loại nặng độc hại.', 'Hàng năm, có hàng triệu tấn rác thải nhựa không được xử lý đúng cách và trôi thẳng ra đại dương.']],
    s3: ['3. Hậu quả trực tiếp đến Trái Đất', ['Ô nhiễm đại dương: “Đảo rác” giết sinh vật biển và đi vào chuỗi thức ăn con người.', 'Biến đổi khí hậu: Bãi rác thải khí metan, gây hiệu ứng nhà kính mạnh hơn CO2.', 'Khủng hoảng sức khỏe: Ô nhiễm nước và đất ảnh hưởng trực tiếp đến cộng đồng xung quanh.']],
    s4: ['4. Hành động ngay từ hôm nay:', ['Giảm thiểu: Hạn chế mua sắm không cần thiết, tránh đồ nhựa dùng một lần.', 'Tái sử dụng: Dùng lại sản phẩm nhiều lần như ly, túi vải, hộp đựng.', 'Tái chế: Phân loại rác tại nguồn để xử lý hiệu quả.']],
  },
  {
    id: 'n2', hero: 'news_hero_2', thumb: 'news_youth', views: '1.9k', shares: '20', time: '7 phút đọc', tabs: ['events'],
    card: 'Các bạn trẻ với những ý tưởng xử lý ...',
    title: 'Tuổi trẻ hành động: Chung tay làm sạch dòng kênh, vì một Việt Nam không rác thải!',
    lead: ['Hình ảnh này là một minh chứng sống động:', ' Hàng trăm bạn đoàn viên, thanh niên đang hăng hái lội xuống dòng kênh, không quản ngại khó khăn để vớt từng bọc rác, từng chai nhựa. Đây không chỉ là một hoạt động'],
    leadMore: ' tình nguyện nhất thời, mà là ngọn lửa lan tỏa tinh thần sống xanh và trách nhiệm cộng đồng tới khắp mọi miền đất nước.',
    s1: ['1. Hiện trạng: Thử thách và trách nhiệm của tuổi trẻ', ['Mỗi ngày, những con kênh, dòng sông – mạch sống của đô thị và nông thôn – đang phải "oằn mình" gánh chịu hàng triệu tấn rác thải đủ loại. Rác thải sinh hoạt, nhựa, rác công nghiệp... không chỉ gây ô nhiễm nặng nề mà còn làm mất đi vẻ đẹp tự nhiên, ảnh hưởng trực tiếp đến sức khỏe cộng đồng và cuộc sống của các loài thủy sinh. Đây là vấn đề cấp bách, đòi hỏi sự chung tay giải quyết, và tuổi trẻ đã tiên phong hành động.']],
    s3: ['3. Hậu quả: Không của riêng ai', ['Môi trường bị hủy hoại: Rác thải gây ô nhiễm nguồn nước, đất, không khí, đe dọa đa dạng sinh học.', 'Sức khỏe cộng đồng bị ảnh hưởng: là nguyên nhân gây ra nhiều bệnh tật nghiêm trọng cho con người.', 'Mất đi vẻ đẹp cảnh quan: Những dòng kênh, bờ sông đầy rác làm mất đi giá trị thẩm mỹ.']],
    s4: ['4. Hành động ngay từ hôm nay:', ['Tiên phong làm sạch môi trường: Trực tiếp dọn dẹp kênh rạch, bãi biển, các khu vực công cộng.', 'Tuyên truyền nâng cao nhận thức: Giúp cộng đồng hiểu rõ tác hại của rác thải và lợi ích của việc bảo vệ môi trường.', 'Triển khai các mô hình sáng tạo: Đề xuất và thực hiện các giải pháp thu gom, phân loại, tái chế rác hiệu quả.']],
  },
  {
    id: 'n3', hero: 'news_hero_3', thumb: 'news_local', views: '1.5k', shares: '40', time: '7 phút đọc', tabs: ['events'],
    card: 'Người dân địa phương tham gia thu gom rác ...',
    title: 'Sức trẻ vì đại dương: Quyết tâm làm sạch bãi biển quê hương!',
    lead: ['', 'Những bãi biển thơ mộng đang phải oằn mình "kêu cứu" dưới gánh nặng của rác thải, đặc biệt là rác thải nhựa. Nhưng thay vì than vãn, những người trẻ với màu áo xanh tình nguyện đã chọn hành động. Hình ảnh các bạn không ngại nắng gió'],
    leadMore: ' cúi nhặt từng mảnh rác trên bờ cát đã truyền đi năng lượng tích cực mạnh mẽ cho cả người dân địa phương và du khách.',
    s1: ['1. "Trả lại" sự trong lành cho biển', ['Hành động của các bạn không chỉ đơn thuần là làm sạch. Đó là nỗ lực "giải cứu" hệ sinh thái biển khỏi những "kẻ thù" thầm lặng như túi nilon, chai nhựa – những thứ đang giết chết sinh vật biển và qua chuỗi thức ăn, ảnh hưởng trực tiếp đến chính chúng ta. Mỗi bãi rác được dọn đi là một lần đại dương được "thở" dễ dàng hơn.']],
    s3: ['3. Thắp lên ngọn lửa ý thức', ['Họ thay đổi nhận thức của cộng đồng, từ du khách đến người dân địa phương, về tác hại của việc xả rác bừa bãi.', 'Họ truyền cảm hứng cho những người khác cùng tham gia, biến hành động cá nhân thành một phong trào xã hội rộng lớn.', 'Họ chứng minh rằng, chỉ cần chung tay, những thay đổi tích cực hoàn toàn có thể xảy ra, bắt đầu từ những việc nhỏ nhất.']],
    s4: ['4. Từ hành động hôm nay đến tương lai bền vững', ['Chiến dịch làm sạch bãi biển này không chỉ dừng lại ở một ngày. Nó khởi đầu cho một lối sống mới – một lối sống có ý thức, giảm thiểu rác nhựa và trân trọng tự nhiên. Tuổi trẻ đang tiên phong xây dựng một tương lai mà ở đó, những bãi biển Việt Nam sẽ mãi trong xanh, sạch đẹp.']],
  },
  {
    id: 'n4', hero: 'news_hero_4', thumb: 'news_thuytien', views: '2.2k', shares: '170', time: '7 phút đọc', tabs: ['latest'],
    card: 'Ca Sỹ Thủy Tiên tham gia chủ nhật xanh',
    title: 'Chủ Nhật Xanh ý nghĩa: Ca sĩ Thủy Tiên cùng cộng đồng chung tay "giải cứu" bãi biển!',
    lead: ['', 'Gác lại hình ảnh lộng lẫy trên sân khấu, trong ngày Chủ Nhật Xanh, hình ảnh ca sĩ Thủy Tiên không ngại nắng gió, trực tiếp cùng hàng trăm tình nguyện viên lội xuống bãi biển ngập rác đã truyền đi một thông điệp vô cùng mạnh mẽ. Khi một người có tầm ảnh hưởng'],
    leadMore: ' trực tiếp tham gia bảo vệ môi trường, sức lan tỏa trở nên sâu rộng hơn bao giờ hết, khơi dậy ý thức sống xanh trong cộng đồng.',
    s1: ['1. Sức mạnh của sự lan tỏa', ['Truyền cảm hứng hành động: Khuyến khích mọi người, không phân biệt là ai, đều có thể xắn tay áo lên và tạo ra sự thay đổi.', 'Biến ý thức thành hành động: Hành động thực tế của cô là lời kêu gọi mạnh mẽ nhất, hiệu quả hơn ngàn lời hô hào, rằng bảo vệ môi trường là trách nhiệm chung của tất cả mọi người.']],
    s3: ['3. "Giải cứu" môi trường sống', ['Hình ảnh bãi biển ngập trong rác thải là một thực tế đáng buồn. Rác thải nhựa, túi nilon, và rác sinh hoạt đang từng ngày hủy hoại cảnh quan, giết chết sinh vật biển.', 'Hành động của Thủy Tiên và các tình nguyện viên hôm nay chính là nỗ lực "giải cứu" thiết thực, "trả lại" sự trong lành cho bãi biển.']],
    s4: ['4. Từ Chủ Nhật Xanh đến mỗi ngày Xanh', ['Đừng xả rác bừa bãi: Đặc biệt là khi đi du lịch biển.', 'Hạn chế nhựa một lần: Hãy tập thói quen mang theo bình nước, túi vải.', 'Hãy hành động: Đừng ngần ngại nhặt một mảnh rác bạn thấy.']],
  },
  {
    id: 'n5', hero: 'news_hero_5', thumb: 'news_storm', views: '1.2k', shares: '50', time: '7 phút đọc', tabs: ['latest'],
    card: 'Người dân tham gia dọn rác sau bảo số 13',
    title: 'Bão tan, tình người ở lại: Người dân đồng lòng "hồi sinh" bãi biển sau cơn bão số 13',
    lead: ['', 'Cơn bão số 13 quét qua, để lại khung cảnh tan hoang, ngổn ngang rác thải từ đại dương dạt vào. Nhưng ngay khi trời vừa quang, hàng trăm người dân địa phương, từ người già đến thanh niên, đã cùng nhau ra quân. Hình ảnh này không phải là một sự kiện được tổ chức'],
    leadMore: ' cầu kỳ mà xuất phát từ tình yêu quê hương và ý thức tự giác chung tay bảo vệ môi trường biển của chính người dân.',
    s1: ['1. Sức mạnh của sự đoàn kết hậu thiên tai', ['Tinh thần tự lực: Họ không chờ đợi sự giúp đỡ, mà chủ động đứng lên dọn dẹp "ngôi nhà" của mình. Bãi biển là nơi họ mưu sinh, là cuộc sống của họ.', 'Sự đồng lòng: Khi đối mặt với khó khăn chung do thiên tai, tinh thần "hàng xóm láng giềng" được thể hiện rõ nhất. Mọi người cùng nhau làm việc, không phân biệt già trẻ, để khôi phục lại mọi thứ nhanh nhất có thể.']],
    s3: ['3. "Giải cứu" bãi biển khỏi thảm họa rác thải', ['Lượng rác mà cơn bão số 13 mang vào bờ là khổng lồ, bao gồm đủ loại: rác thải nhựa, lưới đánh cá hỏng, mảnh vỡ từ các công trình và vô số rác sinh hoạt.', 'Ngăn chặn ô nhiễm thứ cấp: Việc dọn dẹp ngay lập tức giúp ngăn chặn rác thải tiếp tục phân rã, ngấm vào cát và nước biển, gây ra thảm họa môi trường kéo dài.']],
    s4: ['4. Xây dựng lại từ đống đổ nát', ['Hành động của người dân hôm nay không chỉ là làm sạch môi trường. Đó là biểu tượng cho sự hồi sinh, cho hy vọng và ý chí không bao giờ đầu hàng số phận. Họ đang cùng nhau xây dựng lại cuộc sống từ chính nơi cơn bão đã tàn phá. Đây chính là hình ảnh đẹp nhất về sức sống kiên cường của người Việt Nam trước thiên tai.']],
  },
  {
    id: 'n6', hero: 'news_hero_6', thumb: 'news_saigon', views: '1.2k', shares: '50', time: '7 phút đọc', tabs: ['latest'],
    card: 'Các bạn trẻ của nhóm Sài Gòn Xanh dọn rác ở kênh.',
    title: 'Sức trẻ Sài Gòn Xanh: "Lội bùn" hồi sinh những dòng kênh ô nhiễm',
    lead: ['', 'Thay vì chỉ chia sẻ sự bức xúc trên mạng xã hội, các bạn trẻ của nhóm "Sài Gòn Xanh" đã chọn hành động thực tế. Hình ảnh họ không ngại bùn đất, trực tiếp lội xuống những dòng kênh đen kịt, ngập ngụa rác thải'],
    leadMore: ' đã chạm tới trái tim của hàng triệu người và truyền cảm hứng mạnh mẽ cho phong trào sống xanh tại Việt Nam.',
    s1: ['1. Sức mạnh của tinh thần xung kích', ['Hành động thực tế: Các bạn trẻ không chỉ dọn dẹp ở những nơi dễ thấy. Họ tìm đến những "điểm đen" ô nhiễm nặng nhất, ngâm mình hàng giờ trong dòng nước bẩn để vớt từng bao rác, khơi thông từng miệng cống.', 'Lan tỏa ý thức: Hành động dũng cảm của Sài Gòn Xanh là lời nhắc nhở trực diện và mạnh mẽ nhất đến ý thức của cộng đồng về thói quen xả rác bừa bãi.']],
    s3: ['3. Các loại rác "bóp nghẹt" dòng kênh', ['Rác thải nhựa: Chai lọ, túi nilon, hộp xốp... chiếm số lượng lớn nhất.', 'Rác thải sinh hoạt: Thức ăn thừa, vật dụng hỏng... bị vứt trực tiếp xuống kênh.', 'Rác công nghiệp & điện tử: Lẫn trong đó là cả những loại rác độc hại từ các cơ sở sản xuất nhỏ lẻ.']],
    s4: ['4. Xây dựng một lối sống "Xanh"', ['Hành động của nhóm Sài Gòn Xanh không chỉ là làm sạch. Họ đang gieo mầm hy vọng và truyền cảm hứng cho toàn xã hội, đặc biệt là giới trẻ. Họ chứng minh rằng, chỉ cần chúng ta dám hành động, chúng ta có thể tạo ra sự thay đổi. Từ một nhóm nhỏ, tinh thần này đang lan tỏa, kêu gọi mọi người hãy ngưng xả rác và cùng chung tay bảo vệ "lá phổi" của thành phố.']],
  },
  {
    id: 'n7', hero: 'news_hero_7', thumb: 'news_halong2', views: '1.2k', shares: '50', time: '7 phút đọc', tabs: ['latest', 'events'],
    card: 'Làm sạch rác thải tại Vịnh Hạ Long',
    title: 'Chung tay vì Di sản: Người dân địa phương "giải cứu" Vịnh Hạ Long khỏi rác thải',
    lead: ['', 'Không chỉ là trách nhiệm của chính quyền hay các đội tình nguyện, chính những người dân địa phương – những người gắn bó và mưu sinh bằng vẻ đẹp của Vịnh Hạ Long – đã chủ động hành động. Hình ảnh họ mặc áo phao, chèo thuyền len lỏi vào từng vách đá'],
    leadMore: ' thu gom từng mảnh phao xốp, chai nhựa là minh chứng đẹp đẽ cho tình yêu thiên nhiên và trách nhiệm bảo tồn di sản.',
    s1: ['1. Sức mạnh từ tình yêu "ngôi nhà chung"', ['Hành động tự thân: Họ là những người lái đò, chủ tàu du lịch, ngư dân... Họ không chờ đợi, mà tự mình đứng lên bảo vệ "nồi cơm" và niềm tự hào của quê hương.', 'Lan tỏa ý thức: Hành động của chính người dân địa phương là lời nhắc nhở trực diện và hiệu quả nhất gửi đến du khách cũng như cộng đồng về việc chấm dứt thói quen xả rác bừa bãi, làm ô nhiễm vẻ đẹp của Vịnh.']],
    s3: ['3. Các loại rác "bóp nghẹt" Di sản', ['Rác thải nhựa: Chiếm số lượng lớn nhất, bao gồm chai lọ, túi nilon, hộp xốp từ các tàu du lịch và khu dân cư trôi dạt vào.', 'Rác thải sinh hoạt: Từ các hoạt động du lịch, dịch vụ và các khu dân cư ven bờ.', 'Tác hại: Từng ngày hủy hoại hệ sinh thái biển, rạn san hô và các loài thủy sinh quý.']],
    s4: ['4. Xây dựng một Di sản bền vững', ['Hành động của người dân hôm nay không chỉ là làm sạch. Họ đang gieo mầm hy vọng cho một nền du lịch bền vững. Họ chứng minh rằng, bảo vệ Di sản phải bắt đầu từ chính những con người sống và gắn bó với Di sản. Từ những hành động nhỏ bé này, một làn sóng ý thức đang được lan tỏa, kêu gọi mọi người cùng chung tay giữ gìn vẻ đẹp độc nhất của Vịnh Hạ Long cho muôn đời sau.']],
  },
  {
    id: 'n8', hero: 'news_hero_8', thumb: 'news_halong', views: '1.2k', shares: '50', time: '7 phút đọc', tabs: ['events'],
    card: 'Tham gia làm sạch các điểm thu hút khách du li..',
    title: 'Trả lại vẻ đẹp cho Di sản: Phong trào làm sạch các danh lam thắng cảnh',
    lead: ['', 'Trước tình hình đó, một làn sóng hành động mạnh mẽ đang lan tỏa. Không chỉ là các đội tình nguyện, chính những người dân địa phương, các bạn trẻ, và cả du khách đã cùng chung tay "giải cứu" những danh thắng này'],
    leadMore: ' bằng các chiến dịch thu gom định kỳ và mô hình du lịch xanh không rác thải nhựa.',
    s1: ['1. Sức mạnh từ ý thức bảo vệ "báu vật" quốc gia', ['Hành động vì "nồi cơm": Rất nhiều người dân mưu sinh trực tiếp từ du lịch tại các danh thắng. Họ hiểu rằng, bảo vệ cảnh quan sạch đẹp chính là bảo vệ cuộc sống và tương lai của chính mình.', 'Lan tỏa tinh thần "chủ nhà": Hành động của họ là lời nhắc nhở mạnh mẽ nhất, đánh thức ý thức của cả cộng đồng và du khách. Khi "chủ nhà" trân trọng, "khách" cũng sẽ ý thức.']],
    s3: ['3. Rác thải "bức tử" danh lam thắng cảnh', ['Rác thải nhựa: Chiếm số lượng lớn nhất, chủ yếu từ du khách (chai nước, túi nilon, ống hút), từ các khu dân cư và hàng quán dịch vụ xung quanh.', 'Hậu quả: Rác thải không chỉ làm mất mỹ quan nghiêm trọng, mà còn hủy hoại hệ sinh thái (rạn san hô, sinh vật biển...).']],
    s4: ['4. Xây dựng nền du lịch "Xanh" và bền vững', ['Du lịch có trách nhiệm: Kêu gọi du khách "Không lấy gì ngoài những bức ảnh, không để lại gì ngoài những dấu chân".', 'Chuyển đổi địa phương: Vận động các cơ sở kinh doanh, người dân địa phương áp dụng các giải pháp giảm thiểu nhựa, thu gom và tái chế rác hiệu quả.', 'Tương lai: Mục tiêu là xây dựng một nền du lịch bền vững, nơi vẻ đẹp của di sản và danh thắng được bảo tồn trọn vẹn cho thế hệ mai sau.']],
  },
];

// Sổ tay rác: các vật liệu (205:9842 và các trang chi tiết 205:9909…9983).
export const HANDBOOK = [
  { id: 'plastic', name: 'Nhựa', title: 'Đồ nhựa', icon: 'hb_ic_plastic', img: 'hb_plastic', bin: 'bin_yellow',
    desc: 'Gồm chai nước, hộp nhựa, túi nilon, ống hút. Bỏ vào thùng rác nhựa hoặc rác tái sử dụng.',
    rules: ['Bỏ các vật dụng nhựa sạch, khô vào điểm thu gom chấp nhận loại nhựa đó.', 'Tách riêng nhựa bẩn, dính thức ăn để tránh lẫn với rác khô.', 'Không vứt nhựa cùng rác hữu cơ hoặc rác nguy hại.', 'Nhựa cứng (chai, hộp) và nhựa mềm (túi, màng bọc) nên phân riêng nếu có quy định.'],
    donts: ['Không đốt đồ nhựa vì sinh ra khí độc gây hại hô hấp và môi trường.', 'Không bỏ chai nhựa còn chứa chất lỏng, dầu mỡ vào thùng tái chế.', 'Không trộn nhựa dùng một lần bẩn lẫn vào rác tái chế sạch.', 'Không vứt túi nilon, ống hút nhựa xuống sông suối hay cống rãnh.'],
    tips: ['👉 Ưu tiên sử dụng nhựa nhiều lần và hạn chế túi nilon dùng một lần.', '💡 Có thể tận dụng chai nhựa làm vật dụng trang trí hoặc trồng cây nhỏ.'] },
  { id: 'paper', name: 'Giấy', title: 'Giấy', icon: 'hb_ic_paper', img: 'hb_paper', bin: 'bin_green',
    desc: 'Giấy in, sổ vở cũ, tờ rơi. Bỏ vào thùng rác giấy hoặc khu vực thu gom giấy riêng.',
    rules: ['Bỏ vào thùng có nhãn thu gom giấy; màu thùng tùy nơi.', 'Giữ khô, tránh giấy bị ướt hoặc dính dầu mỡ.', 'Không trộn giấy ăn, giấy ướt, giấy vệ sinh với giấy khô.', 'Giấy in có mực, bìa màu nên tách riêng nếu có quy định.'],
    donts: ['Không bỏ khăn giấy đã qua sử dụng, giấy thấm dầu vào thùng tái chế giấy.', 'Không để giấy tái chế bị ngấm nước mưa hoặc dính thức ăn thừa.', 'Không vứt lẫn ly giấy tráng nhựa, giấy ảnh bóng vào giấy thông thường.', 'Không vò nát giấy còn nguyên vẹn khiến việc xếp gọn và thu gom khó khăn.'],
    tips: ['📚 Giấy sạch dễ phân loại và thu gom.', '💡 Có thể tận dụng giấy cũ làm nháp hoặc đồ trang trí.'] },
  { id: 'glass', name: 'Thủy tinh', title: 'Thủy tinh', icon: 'hb_ic_glass', img: 'hb_glass', bin: 'bin_green',
    desc: 'Bao gồm chai lọ, ly, hũ thủy tinh. Tách riêng và bỏ vào thùng dành cho rác thủy tinh, tránh vỡ gây nguy hiểm.',
    rules: ['Bỏ chai lọ vào điểm thu gom thủy tinh được chấp nhận tại địa phương.', 'Mảnh vỡ cần đựng trong vật chứa cứng, đánh dấu và theo hướng dẫn của đơn vị thu gom.', 'Không trộn chung với rác hữu cơ hoặc nhựa.', 'Có thể tái sử dụng chai lọ thủy tinh còn nguyên để đựng gia vị, nước uống.'],
    donts: ['Không vứt trực tiếp mảnh thủy tinh vỡ vào túi nilon mỏng gây thương tích cho người thu gom.', 'Không bỏ bóng đèn huỳnh quang, gương, gốm sứ chung với chai lọ thủy tinh tái chế.', 'Không để còn nắp kim loại hoặc cặn bẩn trong chai trước khi tái chế.', 'Không vứt thủy tinh vỡ bừa bãi nơi công cộng hoặc bãi biển.'],
    tips: ['⚠️ Cẩn thận khi cầm nắm, tránh làm rơi vỡ.', '💡 Chai lọ thủy tinh có thể dùng lại nhiều lần mà không ảnh hưởng chất lượng.'] },
  { id: 'organic', name: 'Rác hữu cơ', title: 'Rác hữu cơ', icon: 'hb_ic_organic', img: 'hb_organic', bin: 'bin_yellow',
    desc: 'Thức ăn thừa, vỏ rau củ, lá cây khô. Bỏ vào thùng rác hữu cơ để dễ phân hủy.',
    rules: ['Bỏ vào thùng có nhãn rác thực phẩm hoặc hữu cơ của nơi thu gom.', 'Có thể ủ làm phân compost để dùng cho cây trồng.', 'Tránh để rác hữu cơ lẫn nhựa hoặc kim loại.', 'Nếu có nhiều nước, nên vắt khô bớt trước khi bỏ.'],
    donts: ['Không bỏ cả túi nilon, dây thun hoặc hộp xốp lẫn vào thùng rác hữu cơ.', 'Không để rác hữu cơ ngoài trời mở nắp gây mùi hôi và thu hút côn trùng.', 'Không đổ dầu ăn thừa nguyên chất trực tiếp xuống bồn rửa hay đất trồng.', 'Không trộn rác y tế, pin hoặc hóa chất chung với rác hữu cơ.'],
    tips: ['🌱 Giữ riêng rác hữu cơ giúp giảm mùi và dễ xử lý.', '💧 Đậy kín thùng rác để tránh ruồi, côn trùng.'] },
  { id: 'battery', name: 'Pin', title: 'Pin', icon: 'hb_ic_battery', img: 'hb_battery', bin: 'bin_red',
    desc: 'Pin tiểu, pin sạc, pin điện thoại. Đây là rác nguy hại – cần bỏ vào thùng chuyên dụng hoặc điểm thu gom pin.',
    rules: ['Tuyệt đối không vứt vào rác sinh hoạt.', 'Thu gom pin cũ và mang đến điểm thu gom rác nguy hại hoặc cửa hàng điện tử.', 'Cách điện các đầu cực pin bằng băng keo không dẫn điện để tránh chập mạch.', 'Không để pin gần nguồn nhiệt, lửa hoặc ánh nắng trực tiếp.'],
    donts: ['Không vứt pin vào thùng rác sinh hoạt hoặc chôn lấp xuống đất.', 'Không tự ý đập vỡ, tháo rời hoặc đốt pin cũ vì nguy cơ cháy nổ và nhiễm chì, thủy ngân.', 'Không để pin rò rỉ tiếp xúc trực tiếp với da tay hoặc tầm với của trẻ nhỏ.', 'Không trộn pin với rác tái chế như nhựa, giấy hay kim loại thường.'],
    tips: ['⚠️ Pin có thể gây ô nhiễm đất và nước — hãy xử lý đúng nơi.', '💡 Một số siêu thị, trung tâm thương mại có thùng thu gom pin, hãy tận dụng.'] },
  { id: 'clothes', name: 'Áo quần', title: 'Áo quần', icon: 'hb_clothes', img: 'hb_clothes', bin: 'bin_green',
    desc: 'Quần áo, vải vụn, giày dép cũ. Quyên tặng đồ còn tốt, đồ hỏng bỏ vào thùng rác vải hoặc rác khô.',
    rules: ['Quần áo còn tốt: gom riêng để quyên tặng hoặc tái sử dụng.', 'Vải vụn, đồ rách nát: bỏ vào thùng rác vải hoặc rác khô.', 'Không bỏ chung với rác hữu cơ hoặc pin.', 'Giày dép, mũ nón nên để riêng vì chất liệu khác nhau.'],
    donts: ['Không quyên tặng quần áo quá cũ rách, ẩm mốc hoặc chưa được giặt sạch.', 'Không đốt quần áo vải tổng hợp (polyester, nylon) gây khói độc.', 'Không bỏ quần áo dính dầu mỡ, hóa chất chung với đồ quyên tặng.', 'Không vứt bỏ đồ còn dùng tốt thay vì chia sẻ hoặc tái chế thành túi vải.'],
    tips: ['💚 Mỗi món đồ cũ có thể giúp người khác – hãy suy nghĩ trước khi vứt bỏ.', '✨ Có thể sáng tạo, biến đồ cũ thành đồ thủ công, túi vải, hoặc giẻ lau.'] },
  { id: 'carton', name: 'Hộp carton', title: 'Hộp Carton', icon: 'hb_carton', img: 'hb_carton', bin: 'bin_green',
    desc: 'Thùng, hộp giấy carton. Làm phẳng, giữ khô và bỏ vào thùng rác giấy.',
    rules: ['Làm phẳng, gấp gọn thùng trước khi gửi đến điểm thu gom giấy.', 'Tránh để carton ướt hoặc dính dầu mỡ.', 'Có thể gom riêng để bán hoặc tái sử dụng.', 'Hỏi nơi thu gom về carton ướt hoặc dính thức ăn; không tự mặc định thuộc rác hữu cơ.'],
    donts: ['Không bỏ hộp carton dính dầu pizza, thức ăn thừa vào thùng tái chế giấy.', 'Không giữ nguyên kích thước cồng kềnh mà không gấp phẳng trước khi bỏ.', 'Không để nguyên băng keo nhựa dày hoặc xốp chống sốc dính bên trong hộp.', 'Không để carton ẩm mốc lâu ngày gần rác ướt làm mất khả năng tái chế.'],
    tips: ['📦 Giữ khô giúp dễ thu gom và không làm hỏng giấy khác.', '♻️ Một số loại bao bì có lớp nhựa mỏng cần phân riêng.'] },
];

// 3 nhóm rác lớn (RacTaiChe / RacHuuCo / RacVoCo).
export const WASTE_GROUPS = {
  recycle: {
    title: 'Rác tái chế', icon: 'ttl_recycle', bin: 'minibin_green',
    intro: 'Vui lòng tách rác tái chế khỏi rác hữu cơ và nguy hại. Đảm bảo không lẫn pin, kim tiêm hoặc chất độc hại.',
    items: [['Chai nhựa', 'it_bottle', '#e55353'], ['Giấy - Báo - Tạp chí', 'it_paper', '#2e6b2f'], ['Ni lông', 'it_bag', '#c35bb0'], ['Hộp carton', 'it_carton', '#f39aa5'], ['Thủy tinh(chai lọ)', 'hb_ic_glass', '#e8c93a'], ['Áo quần-giày dép', 'hb_clothes', '#6aa0e8'], ['Lon bia-nước ngọt', 'hb_ic_plastic', '#e55353']],
    how: ['Rửa sạch rác trước khi bỏ đi để tránh mùi và nấm mốc.', 'Phân loại riêng theo chất liệu (nhựa, giấy, kim loại, thủy tinh).', 'Làm khô, bó gọn hoặc nén lại để tiết kiệm diện tích.', 'Gửi đến các điểm thu gom, đổi rác lấy quà hoặc cửa hàng thu hồi tái chế.', 'Không vứt lẫn với rác ướt (rác thực phẩm) vì sẽ làm hỏng khả năng tái chế.'],
    example: 'Ví dụ: Rửa chai nước suối, phơi khô rồi bỏ vào thùng rác tái chế.',
  },
  organic: {
    title: 'Rác hữu cơ', icon: 'ttl_leaf', bin: 'minibin_yellow',
    intro: 'Hữu cơ là rác dễ phân hủy. Bạn có thể ủ để tạo phân bón tự nhiên, giúp cây phát triển và giảm ô nhiễm.',
    items: [['Đồ ăn thừa - Vỏ trái cây', 'it_food', '#e8e05a'], ['Lá cây - Cành khô', 'it_leaves', '#2e6b2f'], ['Bã cà phê - Bã trà', 'it_coffee', '#e8e05a']],
    how: ['Bỏ riêng rác hữu cơ vào túi hoặc thùng có nắp đậy để tránh ruồi muỗi.', 'Có thể ủ thành phân compost để trồng cây, cải tạo đất.', 'Nếu không tự ủ được, hãy cho vào thùng rác hữu cơ để được xử lý làm phân vi sinh tại cơ sở môi trường.'],
    example: 'Ví dụ: Gom vỏ rau củ, cơm thừa rồi cho vào thùng rác hữu cơ.',
  },
  inorganic: {
    title: 'Rác vô cơ', icon: 'ttl_bulb', bin: 'minibin_red',
    intro: 'Vô cơ là rác không thể tái chế hoặc phân hủy sinh học. Hãy phân loại đúng để bảo vệ môi trường và giảm lượng rác vô cơ bằng cách tái sử dụng khi có thể.',
    items: [['Đồ dùng bằng cao su', 'it_rubber', '#8fb5f0'], ['Gốm, sứ vỡ', 'it_ceramic', '#e0a020'], ['Bóng đèn hỏng\n(loại thường)', 'it_bulb', '#c35bb0'], ['Đồ nhựa - Áo quần\nkhông thể tái chế', 'it_plasticcloth', '#8fb5f0'], ],
    how: ['Cho vào túi kín để tránh phát tán bụi và mùi.', 'Không nên đốt vì sinh ra khói độc hại.', 'Nếu có thể tái sử dụng (ví dụ túi ni lông còn tốt), hãy dùng lại thay vì vứt bỏ.', 'Đưa đến các điểm xử lý rác vô cơ hoặc chôn lấp đúng quy định.'],
    example: 'Ví dụ: Rửa chai nước suối, phơi khô rồi bỏ vào thùng rác tái chế.',
  },
  hazardous: {
    title: 'Rác nguy hại', icon: 'hb_ic_battery', bin: 'minibin_red',
    intro: 'Pin, thiết bị chứa pin và vật sắc nhọn cần thu gom riêng. Không cho vào thùng tái chế thông thường.',
    items: [['Pin - Ắc quy', 'hb_ic_battery', '#e55353'], ['Dụng cụ y tế', 'med_4', '#c35bb0'], ['Đèn chứa thủy ngân', 'it_bulb', '#e0a020']],
    how: ['Để riêng pin, tránh làm hư hỏng hoặc đốt pin.', 'Đưa pin đến đơn vị thu hồi phù hợp; cách điện đầu cực của pin theo hướng dẫn.', 'Vật sắc nhọn cần vật chứa cứng, chống đâm thủng; hỏi cơ sở y tế cách thu gom.', 'Hỏi đơn vị thu gom địa phương; màu thùng không thống nhất ở mọi nơi.'],
    example: 'Ví dụ: Giữ riêng pin sạc đã dùng và đưa đến điểm thu hồi pin.',
  },
};

// Danh sách "Xem tất cả" (AllSoTayRac): [tên, ảnh, nhóm]
export const ALL_ITEMS = [
  ['Chai nhựa', 'it_bottle', 'recycle'], ['Đồ ăn thừa - Vỏ trái cây', 'it_food', 'organic'], ['Giấy - Báo\nTạp chí', 'it_paper', 'recycle'],
  ['Ni lông', 'it_bag', 'recycle'], ['Pin - Ắc quy', 'hb_ic_battery', 'hazardous'], ['Dụng cụ y tế', 'med_4', 'hazardous'],
  ['Hộp carton', 'it_carton', 'recycle'], ['Thủy tinh', 'hb_ic_glass', 'recycle'], ['Áo quần-giày dép', 'hb_clothes', 'recycle'],
  ['Lá cây - Cành khô', 'it_leaves', 'organic'], ['Giấy ăn đã dùng', 'it_tissue', 'inorganic'], ['Bã cà phê - Bã trà', 'it_coffee', 'organic'],
  ['Đồ dùng bằng cao su', 'it_rubber', 'inorganic'], ['Gốm, sứ vỡ', 'it_ceramic', 'inorganic'], ['Bóng đèn hỏng (loại thường)', 'it_bulb', 'inorganic'],
];

// Quà đổi điểm theo tab.
export const GIFTS = {
  recycle: [
    { id: 'g1', name: 'Chậu cây tái chế', desc: 'Chậu làm từ nhựa tái chế, nhỏ gọn, xinh xắn', cost: 80, img: 'gift_pot' },
    { id: 'g2', name: 'Ly tái chế Eco', desc: 'Ly làm từ vật liệu tự nhiên, thân thiện môi trường', cost: 120, img: 'gift_cup' },
    { id: 'g3', name: 'Túi vải canvas', desc: 'Thời trang – thay thế túi nilon', cost: 100, img: 'gift_bag' },
    { id: 'g4', name: 'Xà phòng hữu cơ', desc: 'Từ thiên nhiên – an toàn cho da và môi trường', cost: 150, img: 'gift_soap' },
  ],
  voucher: [
    { id: 'v1', name: 'Voucher Siêu thị 30k', desc: 'Dùng mua sắm tại Coopmart, Vinmart, Bách Hóa Xanh', cost: 150, img: 'gv_1' },
    { id: 'v2', name: 'Voucher giảm giá 10%', desc: 'Voucher giảm giá 10% khi mua hàng tại Bách hóa xanh', cost: 160, img: 'gv_2' },
    { id: 'v3', name: 'Voucher “Workshop tái chế nhựa”', desc: 'Tham gia lớp học làm đồ handmade', cost: 200, img: 'gv_3' },
    { id: 'v4', name: 'Voucher “1 tặng 1”', desc: 'Khi mua các sản phẩm tái chế từ nhựa PET', cost: 250, img: 'gv_4' },
  ],
  fun: [
    { id: 'e1', name: 'Vé xem phim', desc: 'Thư giãn cuối tuần với những bộ phim hay', cost: 80, img: 'ge_1' },
    { id: 'e2', name: 'Tham quan khu tái chế', desc: 'Ly làm từ vật liệu tự nhiên, thân thiện môi trường', cost: 120, img: 'ge_2' },
  ],
  other: [
    { id: 'o1', name: 'Bình nước thủy tinh', desc: 'Giữ nhiệt tốt, kiểu dáng hiện đại', cost: 150, img: 'go_1' },
    { id: 'o2', name: 'Bình giữ nhiệt mini', desc: 'Nhựa tái chế hoặc inox thân thiện môi trường', cost: 200, img: 'go_2' },
    { id: 'o3', name: 'Khung ảnh mini', desc: 'Kim loại tái chế để bàn học, bàn làm việc.', cost: 120, img: 'go_3' },
    { id: 'o4', name: 'Hộp đựng tài liệu', desc: 'Giấy cứng tái chế, dùng lưu trữ hồ sơ, sách, tài liệu.', cost: 150, img: 'go_4' },
  ],
};

export const CHECKIN = [
  ['Ngày 1', 2, 'ci_box'], ['Ngày 2', 2, 'ci_box'], ['Ngày 3', 3, 'ci_box'], ['Ngày 4', 5, 'ci_chest'],
  ['Ngày 5', 3, 'ci_box'], ['Ngày 6', 5, 'ci_box'], ['Ngày 7', 10, 'ci_gift'],
];

export const FRIENDS = [
  { name: 'Vũ Lê', avatar: 'av_nonla', status: 'Hoạt động 1 giờ trước' },
  { name: 'Vũ Lê', avatar: 'av_girl_flag', status: 'Hoạt động 20 phút trước' },
  { name: 'Vũ Lê', avatar: 'av_boy1', status: 'Hoạt động 50 phút trước' },
  { name: 'Vũ Lê', avatar: 'av_red', status: 'Hoạt động 3 giờ trước' },
  { name: 'Vũ Lê', avatar: 'av_boy2', status: 'Hoạt động 5 giờ trước' },
];

// Danh sách thông báo chuẩn theo các frame 481:6985 → 481:7075 → 481:7158 → 481:7227 (và 205:2946..3413).
export const DEFAULT_NOTIFICATIONS = [
  { id: 1, sec: 'Hôm nay, 30 tháng 10', ic: 'ic_recycle', text: 'Bạn vừa hoàn thành một lượt phân loại!', link: 'Nhấn để đổi thưởng', to: 'gifts', params: {}, time: '8:00' },
  { id: 2, sec: 'Hôm nay, 30 tháng 10', ic: 'ic_camera', text: 'Hãy chụp ảnh rác để hệ thống nhận diện.', link: 'Tới thùng rác', to: 'map', params: {}, time: '16:00' },
  { id: 3, sec: 'Hôm qua, 29 tháng 10', ic: 'ic_voucher', text: 'Voucher tặng 10% cho ngày hôm nay.', link: 'Lấy mã giảm giá ngay', to: 'gifts', params: { tab: 'voucher' }, time: '10:00' },
  { id: 4, sec: 'Hôm trước, 28 tháng 10', ic: 'ic_recycle', text: 'Bạn vừa hoàn thành một lượt phân loại!', link: 'Nhấn để đổi thưởng', to: 'gifts', params: {}, time: '12:00' },
  { id: 5, sec: 'Hôm trước, 28 tháng 10', ic: 'ic_warning', text: 'Lỗi  trong quá trình xử lí dữ liệu bạn ơi.', link: 'Nhấn để đổi thưởng', to: 'gifts', params: {}, time: '22:00' },
  { id: 6, sec: 'Hôm trước, 28 tháng 10', ic: 'ic_voucher', text: 'Voucher tặng 10% cho ngày hôm nay.', link: 'Lấy mã giảm giá ngay', to: 'gifts', params: { tab: 'voucher' }, time: '9:00' },
  { id: 7, sec: 'Hôm trước, 28 tháng 10', ic: 'ic_recycle', text: 'Bạn vừa hoàn thành một lượt phân loại!', link: 'Nhấn để đổi thưởng', to: 'gifts', params: {}, time: '12:00' },
];
