# Flowsup

Theo dõi và điều khiển dòng tiền cá nhân: đang nợ bao nhiêu, cho vay bao nhiêu, lãi thu có đủ trả nợ không, và còn bao nhiêu thực sự để tiêu.

Mở app: **https://derekdaydoi.github.io/Flowsup/** (bấm “Xem thử” để dùng dữ liệu mẫu)

Flowsup không nhắc nhở và không bắt ghi chi tiêu hằng ngày. Mở ra, xem dòng tiền, sửa một con số để thấy hệ quả, rồi đóng lại.

## Có gì

- **Tổng quan**: tiền cuối tháng, cần giữ và cắt được bao nhiêu; gap, lãi ròng, trả nợ; đường dòng tiền với mức an toàn; lịch dòng tiền ở các ngày quan trọng (trả ai, thu của ai, còn âm hay dương bao nhiêu) và nợ phải trả trước kỳ lương; từ số dư đầu, tiền vào, tiền ra tới số dư cuối, cần giữ bao nhiêu và cắt được bao nhiêu để trả nợ. Tháng có ngày chốt chỉ tính từ ngày chốt.
- **Khoản vay**: đang cho vay so với đang nợ, lãi thu trừ lãi vay; khoản nào đẻ ra tiền, đang nợ ai.
- **Bóc tách**: thu nhập (lương, tiền lãi, thu nhập khác) và chi phí (cố định, bất ngờ) của từng tháng.
- **Dữ liệu**: nút Thêm ở mọi trang cho cho vay, đang vay, chi phí, thu nhập; chạm vào một dòng để sửa; một khoản có thể trả lãi nhiều ngày trong tháng; nhập và tải về file.

## Cách tính

- Gap = đang nợ − đang cho vay − tiền mặt, tính cuối tháng. Âm nghĩa là trả hết nợ vẫn còn dư. Mỗi tháng Gap giảm đúng bằng lãi ròng.
- Lãi ròng = lãi thu + lương + thu nhập khác − lãi vay − chi cố định − chi bất ngờ. Tiền gốc người vay trả lại không tính là thu nhập.
- Cần giữ cuối một tháng = số tiền tối thiểu để từ đó về sau không lúc nào xuống dưới mức an toàn, kể cả khi mọi khoản thu đều về trễ. Phần trên mức đó là cắt được: rút ra trả nợ mà không hụt về sau.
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
