import { api, publicApi, unwrap } from '../api/client';

export type ListeningQ15Variant = {
  speaker?: 'Nam' | 'Nữ';
  key: string;
  note: string;
  warning?: string;
  badge?: string;
};

export type ListeningQ15Topic = {
  topic: string;
  subtitle: string;
  variants: ListeningQ15Variant[];
};

export const listeningQ15Topics: ListeningQ15Topic[] = [
  {
    topic: 'Politics',
    subtitle: 'Chính trị',
    variants: [
      { speaker: 'Nam', key: 'B - M - W - B', note: 'Cả đàn ông (M) và phụ nữ (W) đều (B) phải tôn trọng pháp luật.' },
      { speaker: 'Nữ', key: 'B - W - M - B', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'IT & Tech',
    subtitle: 'Thông tin & Công nghệ',
    variants: [
      { speaker: 'Nam', key: 'M - W - W - B', note: 'Đàn ông (M) chê phụ nữ (W) kém công nghệ, nhưng phụ nữ (W) nghĩ cả 2 (B) đều giỏi.' },
      { speaker: 'Nữ', key: 'W - M - M - B', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Arts',
    subtitle: 'Nghệ thuật',
    variants: [
      { speaker: 'Nam', key: 'M - W - B - W', note: 'Chàng trai (M) và cô gái (W) cùng nhau (B) nhảy múa, nhưng cô gái (W) rời đi khi trời tối còn rất trẻ.' },
      { speaker: 'Nữ', key: 'W - M - B - M', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Music',
    subtitle: 'Âm nhạc & Ca sĩ',
    variants: [
      { speaker: 'Nam', key: 'M - B - W - B', note: 'Đàn ông (M) thích cả (B) âm nhạc và ca sĩ. Phụ nữ (W) cũng thích cả (B) âm nhạc và ca sĩ.' },
      { speaker: 'Nữ', key: 'W - B - M - B', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'University',
    subtitle: 'Trường đại học',
    variants: [
      { speaker: 'Nam', key: 'B - W - M - W', note: 'Bố (M) đưa con gái (W) đi học, nhưng đến trường thì người yêu (M) đưa con gái (W) đi chơi.' },
      { speaker: 'Nữ', key: 'B - M - W - M', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Urban Farming',
    subtitle: 'Nông nghiệp đô thị',
    variants: [
      { speaker: 'Nam', key: 'W - B - M - B', note: 'Phụ nữ (W) nói cả (B) đàn ông (M) và phụ nữ đều (B) phải làm ruộng.' },
      { speaker: 'Nữ', key: 'M - B - W - B', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Local Center',
    subtitle: 'Trung tâm cộng đồng',
    variants: [
      { speaker: 'Nam', key: 'M - B - W - W', note: 'Mẹ (M) bảo (B) Win (W) tìm em gái (W) ở trung tâm cộng đồng.' },
      { speaker: 'Nữ', key: 'W - B - M - M', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Design',
    subtitle: 'Thiết kế cộng đồng',
    variants: [
      { speaker: 'Nam', key: 'B - W - M - B', note: 'Bố (B) Win (W) muốn (M) bàn (B) về thiết kế nhà.' },
      { speaker: 'Nữ', key: 'B - M - W - B', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Beauty',
    subtitle: 'Sắc đẹp',
    variants: [
      { speaker: 'Nữ', key: 'M - W - B - W', warning: 'Chỉ có phiên bản giọng Nữ.', note: 'Chàng trai (M) đưa cô gái (W) đi làm đẹp, cuối cùng thì hai (B) bị bà chủ tiệm (W) lừa bán sang.' }
    ]
  },
  {
    topic: 'Workplace',
    subtitle: 'Nơi làm việc',
    variants: [
      { speaker: 'Nữ', key: 'M - W - B - M', warning: 'Chỉ có phiên bản giọng Nữ.', note: 'Mẹo: Người đàn ông (M) bảo người phụ nữ (W) làm cả hai (B) nghề nên người đàn ông (M) bỏ đi.' }
    ]
  },
  {
    topic: 'Actor',
    subtitle: 'Diễn viên',
    variants: [
      { key: 'M - W - B - B', note: 'Mẹo: Mở Win Bữa Bạn (MWBB). Cả nam hoặc nữ có thể nói trước.', badge: 'Do có nhiều phiên bản nên chọn MWBB' }
    ]
  },
  {
    topic: 'Internet',
    subtitle: 'Mạng Internet',
    variants: [
      { key: 'B - W - B - B', note: 'Mẹo: "Bố Win Bữa Bạn" (BWBB). Cả nam hoặc nữ nói trước.', badge: 'Do có nhiều phiên bản nên chọn BWBB' }
    ]
  },
  {
    topic: 'Homeschooling',
    subtitle: 'Học tại nhà',
    variants: [
      { speaker: 'Nữ', key: 'M - W - W - B', note: 'Mình (M) vẫn (W) viết (W) bài (B) cho trường học.' },
      { speaker: 'Nam', key: 'W - M - M - B', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Children and Teenagers with Technology',
    subtitle: 'Trẻ em và thanh thiếu niên với công nghệ',
    variants: [
      { speaker: 'Nam', key: 'B - B - M - W', note: 'Công nghệ biến (B) bạn (B) mẹ (M) Web (W).' },
      { speaker: 'Nữ', key: 'B - B - W - M', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Environmental volunteer program',
    subtitle: 'Chương trình tình nguyện môi trường',
    variants: [
      { speaker: 'Nam', key: 'B - M - W - M', note: 'Bố (B) muốn (M) con gái (W) và con trai (M) tham gia chương trình tình nguyện môi trường.' },
      { speaker: 'Nữ', key: 'B - W - M - W', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Local Culture different',
    subtitle: 'Văn hóa địa phương khác biệt',
    variants: [
      { speaker: 'Nam', key: 'M - B - W - W', note: 'Đàn ông (M) không nên bắt (B) hai phụ nữ (WW) phải giống nhau khi văn hóa của họ không giống nhau.' },
      { speaker: 'Nữ', key: 'W - B - M - M', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  },
  {
    topic: 'Work Business / Business and Cultural',
    subtitle: 'Kinh doanh & Văn hóa công sở',
    variants: [
      { speaker: 'Nam', key: 'W - B - M - M', note: 'Một phụ nữ (W) và (B) hai người đàn ông (M) cùng khởi nghiệp kinh doanh.' },
      { speaker: 'Nữ', key: 'M - B - W - W', note: 'Đảo vị trí M và W ở câu trên.' }
    ]
  }
];

export const listeningTipsPath = '/lessons/listening-q15';

export async function loadListeningTips(asAdmin = false) {
  const request = asAdmin
    ? api.get(listeningTipsPath)
    : publicApi.get(listeningTipsPath, { withCredentials: false });
  const result = await unwrap<{topics: ListeningQ15Topic[]}>(request);
  if (!Array.isArray(result?.topics)) throw new Error('Dữ liệu bảng Listening không hợp lệ.');
  return result.topics.length ? result.topics : listeningQ15Topics;
}
