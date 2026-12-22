# Quy trình làm việc với repo CamNangTQCCL

Fable & Astra (chỉ có trong omp): theo rule global `fable-astra-routing` (`~/.omp/agent/rules/fable-astra-routing.md`).
Không lặp lại ở đây.

## Trước khi code

Agent tự đề xuất 3 điểm, anh chốt:

- Có cần plan không. Việc nhiều phase hoặc đụng schema/worker/pipeline thì dùng `/ak:plan --hard --tdd`.
- Cook bằng flag nào. Mặc định `/ak:cook <plan> --tdd`; thêm `--auto` khi plan đã qua audit.
- Có tạo branch/worktree mới không. Mặc định mỗi đợt một branch từ `main`, mở PR; không push thẳng vào `main`.

## Xếp loại thay đổi để đề xuất review

Thay đổi rủi ro cao, nên đề xuất Astra → Fable: schema D1/migration (`community-worker/migrations`),
ledger/identity-map trong `pipeline/`, `mcp-worker`/`community-worker`/`worker`, deploy production,
dữ liệu đã publish (generation). Số file của PR không phải tiêu chí: phần lớn là file sinh lại.

## Vòng đời issue

Trạng thái suy ra, không gắn nhãn. Issue mở chưa có nhãn định tuyến là chưa triage. Issue có PR liên kết là đang làm.
Issue đóng là xong.

- **Nhãn**: một nhãn loại (`bug`, `enhancement`, `documentation`) và đúng một nhãn định tuyến: `ai-handle` khi
  agent làm trọn được, `needs_you` khi chờ anh quyết hoặc cấp ảnh client VN. Kết thúc bằng `duplicate` hoặc `wontfix`.
  Agent chỉ đề xuất nhãn định tuyến; anh duyệt rồi mới gắn.
- **Tạo**: qua form trong `.github/ISSUE_TEMPLATE/`. Nếu tạo bằng `gh issue create`, body phải có đủ 3 mục
  "Bằng chứng", "Tiêu chí xong", "Cần anh quyết gì". Việc ngoài phạm vi hoặc "chưa làm có lý do" cũng tạo issue.
- **Nhận việc**: mở nhánh `<loại>/<N>-<slug>` từ `main` và mở draft PR sớm, body có `Closes #N`. Draft PR là dấu
  "đang làm". Một PR sửa nhiều issue thì ghi một dòng `Closes` cho mỗi issue.
- **Plan**: bắt buộc khi chạm vùng rủi ro cao (mục trên) hoặc việc nhiều phase; còn lại cook thẳng. Ghi đường dẫn
  plan vào body PR.
- **Nit từ review**: sửa dưới 15 phút thì sửa ngay trong PR đó. Phần còn lại ghi thêm vào một issue "Backlog nit"
  cuốn chiếu đang mở, không mở issue riêng cho từng PR.
- **Đóng**: anh squash-merge, `Closes` tự đóng issue. Không đóng tay issue có PR chưa merge. Deploy worker,
  migration D1 và đổi generation đã publish do anh làm.
- **Dọn**: sau merge, agent đề xuất `git fetch --prune` và dọn nhánh local, worktree của PR đó.

## Dọn session và worktree

Mốc dọn worktree: PR đã merge. Agent chỉ đề xuất, anh đồng ý mới đóng/xoá.
omp trong Orca: theo rule global `orca-session-cleanup` (`~/.omp/agent/rules/orca-session-cleanup.md`).
