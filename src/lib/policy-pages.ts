/**
 * Các trang chính sách: nguồn duy nhất cho menu "Về cẩm nang" (header Landing, menu mobile, footer)
 * và danh sách trang tĩnh của sitemap/verifier. Đường dẫn là bản Việt; bản Trung nằm dưới `/zh/`, bản Nhật dưới `/ja/`.
 */
export interface PolicyPage {
  path: string;
  label: {vi: string; zh: string; ja: string};
  description: {vi: string; zh: string; ja: string};
}

export const POLICY_PAGES = [
  {
    path: '/dieu-khoan-su-dung/',
    label: {vi: 'Điều khoản sử dụng', zh: '使用条款', ja: '利用規約'},
    description: {vi: 'Quy định khi dùng cẩm nang và công cụ', zh: '使用手册与工具的规定', ja: '手帳とツールの利用に関する規定'},
  },
  {
    path: '/chinh-sach-bao-mat/',
    label: {vi: 'Chính sách bảo mật', zh: '隐私政策', ja: 'プライバシーポリシー'},
    description: {vi: 'Dữ liệu thu thập, nơi lưu và cách xoá', zh: '收集哪些数据、存放位置与删除方式', ja: '収集するデータ、保存場所、削除方法'},
  },
  {
    path: '/quy-tac-cong-dong/',
    label: {vi: 'Quy tắc cộng đồng', zh: '社区规范', ja: 'コミュニティルール'},
    description: {vi: 'Nội quy bình luận và chiến báo', zh: '评论与战报的规则', ja: 'コメントと戦報のルール'},
  },
  {
    path: '/mien-tru-trach-nhiem/',
    label: {vi: 'Miễn trừ trách nhiệm', zh: '免责声明', ja: '免責事項'},
    description: {vi: 'Bản quyền game, bản dịch, giới hạn', zh: '游戏版权、译名与责任限制', ja: 'ゲームの著作権、訳名、責任の制限'},
  },
  {
    // Không phải chính sách nhưng cùng nhóm "Về cẩm nang": đích của link CSKH và câu liên hệ ở các trang trên.
    path: '/lien-he/',
    label: {vi: 'Liên hệ', zh: '联系我们', ja: 'お問い合わせ'},
    description: {vi: 'CSKH nhà phát hành và góp ý cho cẩm nang', zh: '发行商客服与本手册反馈', ja: '運営会社サポートと本手帳へのご意見'},
  },
] as const satisfies readonly PolicyPage[];

/**
 * Hộp thư quản trị (cũng là tài khoản root), tách đôi để HTML dựng sẵn không có email (Cloudflare che thành link 404,
 * #192); js/contact-email.js ghép lại thành `mailto:` ở trình duyệt. Là kênh yêu cầu xoá dữ liệu cho người không đăng
 * nhập được (tài khoản bị khoá hoặc đang xoá bị từ chối phiên ở community-worker/src/auth.ts).
 */
export const POLICY_CONTACT_EMAIL = {user: 'nguyennlt.ncc', domain: 'gmail.com'} as const;
