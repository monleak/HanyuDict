# Model dịch neural (bước tiếp)

V1 chạy dịch **từ điển + tách từ** hoàn toàn offline.

Để kèm neural trong installer (đã chốt):

1. Tải OPUS-MT `Helsinki-NLP/opus-mt-zh-vi` và `opus-mt-vi-zh`
2. Lượng tử CTranslate2 INT8
3. Đặt vào `src-tauri/resources/models/`
4. Gọi từ `translate.rs` khi thư mục tồn tại; nếu không, giữ fallback từ điển

Không tải model từ Internet lúc user dùng app.
