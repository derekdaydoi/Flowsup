# Flowsup

Theo dõi và điều khiển dòng tiền cá nhân: đang nợ bao nhiêu, cho vay bao nhiêu, lãi thu có đủ trả nợ không, và còn bao nhiêu thực sự để tiêu.

Mở app: **https://derekdaydoi.github.io/Flowsup/** (bấm “Xem thử” để dùng dữ liệu mẫu)

Flowsup không nhắc nhở và không bắt ghi chi tiêu hằng ngày. Mở ra, xem dòng tiền, sửa một con số để thấy hệ quả, rồi đóng lại.

## Có gì

- **Tổng quan**: gap (nợ trừ cho vay trừ tiền mặt), phần nợ cắn vào lương, tiền để tiêu; dòng tiền tới từng khoản; số dư từng ngày với ngưỡng an toàn; gap 7 tháng.
- **Khoản vay**: tiền còn lại cuối mỗi tháng (cần giữ bao nhiêu, dư bao nhiêu), khoản nào đẻ ra tiền, đang nợ ai.
- **Bóc tách**: thu nhập (lương, tiền lãi) và chi phí (cố định, bất ngờ) của từng tháng.
- **Dữ liệu**: nút Thêm ở mọi trang cho cho vay, đang vay, chi phí, thu nhập; chạm vào một dòng để sửa; nhập và tải về file.

## Cách tính

- Gap = đang nợ − đang cho vay − tiền mặt, tính cuối tháng. Âm nghĩa là trả hết nợ vẫn còn dư. Mỗi tháng Gap giảm đúng bằng tiền để tiêu cộng gốc đã trả.
- Lãi thu − (lãi + gốc phải trả) = dư, hoặc phần cắn vào lương nếu âm.
- Lương − phần cắn (hoặc + phần dư) − chi cố định − chi bất ngờ = thực sự để tiêu. Tiền gốc người vay trả lại không tính là tiền để tiêu.
- Số dư chạy từ lần nhập gần nhất, tính tại đầu ngày đó.

## Lưu trữ

Dữ liệu nằm trong Supabase, mỗi tài khoản một sổ, Row Level Security chỉ cho chủ sổ đọc và sửa. App giữ một bản trên máy để dùng khi mất mạng. Sửa trên hai máy cùng lúc thì app hỏi giữ bản nào. Database giữ bản lưu theo ngày trong 60 ngày.

## Tự chạy

HTML, CSS và JavaScript thuần, không cần build.

```
python -m http.server 5195
npm test
```

Muốn dùng database riêng: tạo project Supabase, chạy `supabase/schema.sql`, tạo người dùng ở Authentication, rồi đổi địa chỉ và khoá công khai trong `store.js` và dòng CSP trong `index.html`.

Chữ [Inter](https://github.com/rsms/inter), giấy phép SIL OFL 1.1.

© derekdaydoi
