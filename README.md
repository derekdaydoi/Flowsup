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

- **Không máy chủ ngoài, không tài khoản.** App không gửi số liệu đi đâu và không tải gì từ mạng (font Inter nhúng sẵn trong file).
- **Dữ liệu nằm trên máy bạn**, trong hồ sơ riêng `%LOCALAPPDATA%\Flowsup\window`, tách khỏi trình duyệt thường.
- **Tự lưu ra file:** khi mở bằng `Flowsup.exe`, mỗi lần sửa app ghi một bản JSON vào `Documents\Flowsup` (`flowsup-latest.json` và `backups\` một bản mỗi ngày, giữ 60 ngày). App mở lên mà trống thì tự khôi phục từ bản gần nhất.
  - `Flowsup.exe` viết bằng Rust, chỉ dùng thư viện chuẩn và API Windows, chạy ngầm với khoảng 1,4 MB bộ nhớ riêng. Máy chủ tự lưu **chỉ nghe 127.0.0.1:47613**; mỗi lần mở sinh một mã khoá mới chỉ truyền cho cửa sổ app, nên trang web khác không đọc hay ghi được.
- **Chuông thông báo** trên thanh trên cùng: phải trả hôm nay, 7 ngày tới, và cảnh báo sớm (số dư xuống dưới mức an toàn, ngày trả nhiều, khoản thu chưa xác nhận, lâu chưa chốt số dư, kỳ cuối khoản vay, thiếu tiền giữ sang tháng sau). Bấm Đã trả / Đã nhận hết / Ẩn để tắt từng mục. Phần Cài đặt thông báo chỉnh số ngày báo trước, mức an toàn, mức ngày trả nhiều, số ngày nhắc chốt và bật tắt từng loại.
- **Thông báo trên máy tính** (Windows 10/11): cùng các mục của chuông, hiện vào đúng ngày (khoản phải trả: trước hạn theo số ngày đã đặt). Thông báo tới cả khi app đang đóng: `Flowsup.exe` tự đăng ký một tác vụ của Windows tên `Flowsup Notify` (8:00 hằng ngày và 2 phút sau khi đăng nhập; máy tắt lúc 8:00 thì chạy bù). Mỗi việc báo một lần; bấm thông báo để mở app. Muốn tắt: xoá tác vụ đó trong Task Scheduler.
- **Xuất file** để chuyển sang máy khác; **Nhập file** nằm trong menu ⋯.

## Một bảng, đọc từ trái sang phải

Cả app là một bảng phủ hết cửa sổ dưới logo, trải theo chiều ngang. Kéo, cuộn hoặc dùng phím mũi tên để di chuyển (không phóng to; bắt đầu ở mép trái, đi dần sang phải). Thanh trên có các tab tới từng vùng (tab gạch chân là vùng đang xem), ô chọn tháng ‹ › và nút ⋯ (xuất, nhập file, dữ liệu mẫu, xoá hết); trên điện thoại ô chọn tháng nằm ở thanh đáy. Mở app là xem **tháng hiện tại** theo lịch máy, sang tháng mới thì mọi vùng tự theo.

- **Tổng quan:** sơ đồ cây. **Vốn chủ sở hữu** chia ba nhánh **Tài sản**, **Nợ** và **Hoà vốn**, rồi tới từng nhóm và từng tháng. Mọi thanh chung một thước, nên khúc cam trên thanh Tài sản chính là gap (nợ − vốn cho vay − tiền mặt cuối tháng). Hoà vốn là tháng đầu tiên gap ≤ 0 (tìm tới 5 năm). Ô **Sinh hoạt / tháng** dưới nhánh Hoà vốn là chi phí giả định thay cho các khoản Chi phí đã nhập (trả nợ, thu, cho vay vẫn theo lịch). Bấm một nhóm để tới cột của nhóm đó, bấm một tháng để xem tháng đó.
- **Từng khoản:** mỗi nhóm một cột, dưới là từng khoản kèm tiền thu hoặc trả tháng sau.
- **Tháng này:** số dư thấp nhất theo kịch bản xấu nhất, **Cuối tháng**, **Giữ sang tháng sau** (buffer), **Chi thêm được**, các số theo kế hoạch; biểu đồ số dư từng ngày (đường liền xấu nhất, đường đứt kế hoạch, vạch hôm nay); **Đến hạn** theo ngày; **Khung tháng**.
- **Dòng tiền:** tháng đang chọn, nguồn vào → tiền vào → từng khoản ra → phần lấp gap và phần chi đi. Mũi tên dày theo số tiền.
- **Các tháng tới:** Buffer cuối tháng cho 6 / 12 / 24 tháng, bảng **Khung từng tháng** (thu về, phải trả, đáy tiền mặt theo kịch bản xấu nhất, cuối tháng, giữ lại, **dư lấp gap**), và **Lương và lời gánh được bao nhiêu** trong 12 tháng tới.
- **Dữ liệu thô:** chỉ những gì bạn nhập, không có con số tính ra: số dư chốt, thu (mỗi khoản **Chắc chắn** hay **Chưa chắc**; ô **Xấu nhất trễ n ngày**), chi phí, và khoản vay (gốc, ngày vay, ngày trả, đáo hạn, cách trả, lãi). Lọc theo Nhóm và Nội dung; bấm một khoản để sửa, Enter để lưu. Kéo bắt đầu trên ô nhập không làm trượt bảng.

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
| `tools/make-icons.mjs` | Vẽ logo Flow / sup (chữ đen nền trắng, font Inter của app; cỡ 16 và 20 px chỉ có chữ F) ở mọi cỡ (16 → 256 px) bằng Edge, ghép `flowsup.ico` và favicon trong trang. |
| `tests/` | Kiểm tra phần tính toán (chèn vào bản sao của trang, mở bằng Edge). |
| `Flowsup.cmd` | Trình mở dự phòng (không tự lưu). `Flowsup.cmd shortcut` tạo lối tắt trên Desktop. |

---

© Copyright from derekdaydoi
