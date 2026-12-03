---
name: ui-ux
description: >-
  Designs and reviews HanyuDict screens in the ink/seal visual system (dark
  glass, seal red #ef233c, Inter, Manrope, Noto Sans SC). Use when creating,
  changing, styling, or reviewing UI, UX, layout, CSS, screens, components,
  empty states, hierarchy, spacing, typography, color, accessibility, or
  giao diện — including implementation in src/index.css.
---

# UI/UX HanyuDict

Giao diện là app desktop Tauri, nền đen, kính mờ, một màu nhấn son. Da thật nằm trong `src/index.css`. `src/App.css` là khung Vite thừa — không sửa, không import thêm.

Viết nhận xét thiết kế bằng ngôn ngữ người dùng đang dùng.

## Chọn việc

- **Màn hình hoặc layout mới** → brief rồi mới code.
- **Sửa nhỏ** (chữ, khoảng cách, trạng thái) → bám class và token có sẵn, bỏ qua brief.
- **Review** (“nhìn giúp”, “UI ổn không”, “review giao diện”) → chỉ nhận xét. Không sửa code trừ khi được yêu cầu.

Trước khi thêm pattern mới, đọc [reference.md](reference.md). Sửa chữ hoặc một thuộc tính thì không cần.

## Brief (chỉ khi layout mới)

Giữ trong câu trả lời, tối đa sáu dòng:

```
Việc: một hành động chính của màn này
Mắt thấy trước: phần tử bị nhìn đầu tiên
Dùng lại: class sẵn có
Trạng thái: hover, focus, disabled, trống, đang tải, lỗi
Chỗ ngồi: sidebar / toolbar / split / panel / overlay
Lệch hệ son: không, hoặc lý do nếu phải thêm token
```

Một nút `primary` mỗi vùng nhìn thấy. Hành động còn lại dùng nút toolbar hoặc `ghost`.

## Cách code

1. Đọc vùng sẽ sửa trong component và `src/index.css`. Kéo dài class anh em trước khi đặt tên class mới.
2. Màu chỉ lấy từ biến `:root`. Cần màu mới thì thêm biến cạnh các biến hiện có, đừng ghi hex trong component.
3. Markup dùng class ngữ nghĩa như phần còn lại của app (`shell`, `toolbar`, `hit`, `primary`). Không rải utility Tailwind vào component.
4. Chữ Hán dùng `Noto Sans SC` (kèm fallback YaHei đã có). Chữ Latin giao diện dùng `--font-ui` / `--font-display`.
5. Copy nút là tiếng Việt, động từ ngắn: “Lưu”, “Xóa”, “Thêm”. Không “Bấm vào đây để…”.
6. Trong lưới `shell` / `split`, vùng cuộn phải có `min-width: 0` hoặc `min-height: 0` kẻo cột không co được.

## Luật tay nghề

- **Một son.** `#ef233c` là nhấn, focus, chọn, lỗi. Không thêm xanh dương, tím, hay xanh lá. Lỗi và nhấn trùng màu — phân biệt bằng chữ và độ đậm, không bằng màu thứ hai.
- **Khí quyển có hạn.** Lưới nền và glow son là của app. Không glow thêm từng thẻ. Không bóng đổ xám kiểu Material.
- **Bo góc đúng việc.** Pill `999px` cho nút, nav, chip, ô tìm. Thẻ và ô nhập `12–16px`. Mặt thẻ flash `24px`. Không dùng bo `8px` của khung Vite.
- **Bậc chữ đang dùng.** 12 meta, 13 nhãn, 14 nav, 15 thân, 20 pinyin, 22 tiêu đề mục, hero Hán cỡ lớn có gradient chữ. Đừng thêm cỡ lẻ.
- **Nhịp khoảng cách.** 4, 6, 8, 10, 12, 14, 16, 18, 24, 28, 32. Không margin lẻ kiểu 13 hay 22.
- **Chữ `--muted` là phụ.** Nội dung người dùng phải đọc để hành động dùng `--ink`. Không đặt gloss chính bằng `#a1a1aa`.
- **Vùng bấm.** Nút Hán `48px`. Nút toolbar đã có `padding: 8px 14px`. Không nút chỉ icon dưới 32px. Nút icon phải có tên accessible.
- **Ba trạng thái khác nhau.** Hover (nền trắng 5–10%), focus (viền son + ring `0 0 0 3px` son 18%), chọn (nav: vạch son inset; hàng list: nền và viền son). Đừng gộp chúng thành một style.
- **Danh sách cắt bằng ellipsis.** Trang chi tiết thì xuống dòng. Hero Hán không bị bóp để nhường chrome.
- **Chuyển động ngắn.** Màu `0.15s`, nhấn `scale(0.98)` trong `0.1s`. Tôn trọng `prefers-reduced-motion` — block cuối `index.css` đã tắt transition của nút và thẻ flash.
- **Cửa sổ desktop.** Không thêm hamburger hay layout điện thoại nếu không được yêu cầu. Cửa hẹp thì cắt chữ và giữ `min-width`, không đổi cấu trúc shell `220px | 1fr | 320px`.

## Review

Đọc màn đó trong code và, nếu app đang chạy, nhìn cửa sổ thật. Trả về:

```
Ổn: một câu về thứ đang đúng hệ

Cần sửa
1. [chặn dùng / nên sửa / bóng] Vị trí — vì sao hỏng (bậc, tương phản, lệch token, thiếu trạng thái, mật độ) — sửa bằng class hoặc biến nào

Bỏ qua: thứ cố ý của hệ son, để khỏi “sửa” nhầm thành UI generic
```

Tối đa năm ý. Không viết lại cả app khi được hỏi một màn. “Bóng” chỉ nói khi không còn ý chặn hay nên sửa.

Thứ cố ý, đừng gắn cờ: nền đen, pill, kính mờ, Hán làm hero, son vừa là nhấn vừa là lỗi, sidebar 220px.

## Xong việc thì nhìn lại

Sau khi sửa giao diện, mở đúng màn trên app đang chạy (cửa Tauri hoặc Vite). Bấm đường chính: hover, focus, trống, lỗi nếu vừa đụng. Layout đổi thì kéo hẹp cửa sổ và kiểm tra cột còn cuộn. Chỉ kết thúc khi đường đó chạy đúng. Không có cửa sổ thì nói rõ chưa nhìn được.
