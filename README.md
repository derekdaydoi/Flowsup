# Flowsup

Khung thu, chi, trả nợ và cho vay cho máy tính Windows. Nhập khung một lần, rồi xem từng tháng: ngày nào số dư xuống thấp nhất, tháng này dư ra bao nhiêu, khi nào hết nợ.

```
Free float = Thu + Thu hồi cho vay − Chi phí − Trả nợ
```

Tiền giải ngân (nhận vay, chuyển cho vay) chỉ làm đổi số dư, không tính vào dư trong tháng.

## Cài và mở

1. Giữ các file cạnh nhau: `Flowsup.exe`, `flowsup.html`, `flowsup.ico`, `Flowsup.cmd`.
2. Nhấp đúp `Flowsup.exe`. Muốn có lối tắt trên Desktop: chạy `Flowsup.cmd shortcut`.
3. Nếu máy chặn exe (phần mềm diệt virus hay chặn exe chưa ký), nhấp đúp `Flowsup.cmd`: app giống hệt, chỉ không tự lưu ra file.

Máy cần Microsoft Edge hoặc Google Chrome. Không cần cài gì thêm.

## Local only

- **Không máy chủ ngoài, không tài khoản.** App không gửi số liệu đi đâu và không tải gì từ mạng (font Inter Tight nhúng sẵn trong file).
- **Dữ liệu nằm trên máy bạn**, trong hồ sơ riêng `%LOCALAPPDATA%\Flowsup\window`, tách khỏi trình duyệt thường.
- **Tự lưu ra file:** khi mở bằng `Flowsup.exe`, mỗi lần sửa app ghi một bản JSON vào `Documents\Flowsup` (`flowsup-latest.json` và `backups\` một bản mỗi ngày, giữ 60 ngày). App mở lên mà trống thì tự khôi phục từ bản gần nhất.
  - `Flowsup.exe` viết bằng Rust, chỉ dùng thư viện chuẩn và API Windows, chạy ngầm với khoảng 1,4 MB bộ nhớ riêng. Máy chủ tự lưu **chỉ nghe 127.0.0.1:47613**; mỗi lần mở sinh một mã khoá mới chỉ truyền cho cửa sổ app, nên trang web khác không đọc hay ghi được.
- **Thông báo trên máy tính** (Windows 10/11): ngày trước hạn trả, 3 ngày trước khi kịch bản xấu nhất có ngày âm, và ngày 25 nhắc buffer cuối tháng. Thông báo tới cả khi app đang đóng: `Flowsup.exe` tự đăng ký một tác vụ của Windows tên `Flowsup Notify` (8:00 hằng ngày và 2 phút sau khi đăng nhập; máy tắt lúc 8:00 thì chạy bù). Mỗi việc báo một lần; bấm thông báo để mở app. Muốn tắt: xoá tác vụ đó trong Task Scheduler.
- **Xuất file** để chuyển sang máy khác; **Nhập file** nằm trong menu ⋯.

## Bốn trang: Tổng quan, Phân tích, Quản trị, Dữ liệu thô

Mở app là xem **tháng hiện tại** theo lịch máy: sang tháng mới thì mọi trang tự theo (số liệu cuối tháng, gap, đối ứng). Nút ‹ › để xem tháng khác trong lúc dùng.

- **Tổng quan** (mở app là vào đây): một bảng trắng phủ hết cửa sổ, trải theo chiều ngang. Kéo để di chuyển, Ctrl + cuộn (hoặc hai ngón) để phóng to; nút **Tổng quan** / **Tài sản ròng** / **Dòng tiền** / **Xem hết** ở hai góc dưới. Vùng đầu như Quản trị: vốn chủ sở hữu (âm là gap), hoà vốn, mỗi tháng gap giảm, tài sản, nợ và cột gap từng tháng (bấm một tháng để xem tháng đó). Kéo sang phải là cây **tài sản ròng** (tài sản theo người cho vay và tiền mặt, nợ theo loại khoản, tới từng khoản kèm tiền thu hoặc trả tháng sau), rồi **dòng tiền tháng sau** (nguồn vào, tiền vào, từng khoản ra, phần lấp gap và phần chi đi). Dùng cùng chi phí sinh hoạt giả định với Quản trị.
- **Phân tích:** một trang cuộn, mọi phần luôn mở. **Tháng này:** số dư thấp nhất theo kịch bản xấu nhất, ba con số **Cuối tháng**, **Giữ sang tháng sau** (buffer), **Chi thêm được**, bên dưới là các số theo kế hoạch; biểu đồ số dư từng ngày (đường liền xấu nhất, đường đứt kế hoạch, vạch hôm nay); **Đến hạn** theo ngày; **Tiền đi đâu** và **Khung tháng**. **Các tháng tới:** Buffer cuối tháng cho 6 / 12 / 24 tháng và bảng **Khung từng tháng** (thu về, phải trả, đáy tiền mặt theo kịch bản xấu nhất, cuối tháng, giữ lại, **dư lấp gap** = phần đem trả nợ được mà không ngày nào âm). Bấm một tháng để xem tháng đó.
- **Quản trị:** chỉ cho thấy số, không khuyên. Ô **Chi phí sinh hoạt / tháng** là giả định thay cho các khoản Chi phí đã nhập (trả nợ, thu, cho vay vẫn theo lịch). **Gap và điểm hoà vốn:** gap cuối tháng = nợ − vốn cho vay (cả khoản chưa hẹn ngày thu gốc) − tiền mặt cuối tháng; hoà vốn là tháng đầu tiên gap ≤ 0 (tìm tới 5 năm), kèm mốc theo Chi phí đã nhập để so. **Đối ứng tài sản:** hai thanh cùng thang, nợ theo loại đối với cho vay và tiền mặt, phần thiếu là gap. **Lương và lời gánh được bao nhiêu:** 12 tháng tới, mỗi tháng tiền vào (lương, thu từ cho vay, thu khác) cạnh tiền ra (trả nợ, sinh hoạt).
- **Dữ liệu thô:** chỉ những gì bạn nhập, không có con số tính ra: số dư chốt, thu (mỗi khoản **Chắc chắn** hay **Chưa chắc**; ô **Xấu nhất trễ n ngày**), chi phí, và khoản vay (gốc, ngày vay, ngày trả, đáo hạn, cách trả, lãi). Lọc theo Nhóm và Nội dung; bấm một khoản để sửa, Enter để lưu.

## Cách tính

- **Kịch bản xấu nhất:** khoản thu Chắc chắn và tiền thu từ cho vay đều về trễ n ngày (mặc định 5); khoản thu Chưa chắc coi như không về; mọi khoản phải trả vẫn đúng hạn. Khoản hẹn trước ngày chốt đã nằm trong số dư chốt nên không bị dời vào sau. Lo được trường hợp này thì các trường hợp nhẹ hơn cũng ổn.
- **Buffer cuối tháng:** số dư tối thiểu phải có ở cuối tháng để cả tháng sau, theo kịch bản xấu nhất, không ngày nào âm. Dư = cuối tháng theo kế hoạch − buffer.
- **Chốt tháng:** mỗi tháng giữ một số dư chốt riêng (số tiền + ngày). Chốt tháng sau không ghi đè tháng trước. Tiền mặt chạy tiếp từ ngày chốt; app so với khung dự tính và báo **lệch**.
- **Thu** và **Chi phí:** Hàng tháng / Chỉ một tháng / Khoảng tháng. Thu có ngày tiền về; chi phí trải đều theo ngày.
- **Đi vay** và **Cho vay** dùng chung một bộ tính, tự sinh lịch theo đúng ngày:
  - Ngày vay, ngày kỳ đầu, **ngày đáo hạn** (kỳ cuối có thể lẻ ngày).
  - Trả gốc: đều mỗi kỳ, một lần lúc đáo hạn, hoặc góp đều.
  - Tính lãi: không lãi, phẳng, dư nợ giảm dần, cố định mỗi kỳ, hoặc **tổng tiền lãi** (chia theo số ngày).
  - **Lãi theo ngày thực tế:** lãi ngày = lãi năm ÷ 365 (lãi tháng × 12 ÷ 365).
  - Trả lãi: mỗi kỳ, trả trước (vào ngày kỳ đầu), hoặc một lần lúc đáo hạn.
  - **Chưa hẹn ngày trả gốc:** gốc vẫn tính vào dư nợ; lãi (nếu có) trả hằng tháng, hợp cho đáo thẻ, thấu chi.

## Mã nguồn

| File | Vai trò |
| --- | --- |
| `flowsup.html` | Toàn bộ app: giao diện và phần tính toán (khối `<script id="domain">`, hàm thuần). HTML/CSS/JS thuần, không framework. |
| `launcher/` | Mã Rust của `Flowsup.exe`: `main.rs` (mở cửa sổ app, máy chủ tự lưu), `notify.rs` (thông báo toast của Windows, tác vụ hằng ngày), `seticon.rs` (gắn icon vào exe). |
| `build.cmd` | Tạo `Flowsup.exe`: cần rustup với toolchain `stable-x86_64-pc-windows-gnu`. |
| `tools/make-icons.mjs` | Vẽ logo flow / sup ở mọi cỡ (16 → 256 px) bằng Edge, ghép `flowsup.ico` và favicon trong trang. |
| `tests/` | Kiểm tra phần tính toán (chèn vào bản sao của trang, mở bằng Edge). |
| `Flowsup.cmd` | Trình mở dự phòng (không tự lưu). `Flowsup.cmd shortcut` tạo lối tắt trên Desktop. |

---

© Copyright from derekdaydoi
