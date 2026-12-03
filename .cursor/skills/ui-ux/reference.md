# Hệ giao diện HanyuDict

Nguồn: `src/index.css`. Component gắn class, không dùng utility Tailwind.

## Token

| Biến | Giá trị | Việc |
|---|---|---|
| `--paper` | `#000000` | Nền app |
| `--ink` | `#f4f4f5` | Chữ đọc chính |
| `--ink-soft` | `#d4d4d8` | Chữ nút phụ |
| `--muted` | `#a1a1aa` | Meta, gợi ý, nhãn |
| `--hero` | `#ffffff` | Điểm sáng chữ |
| `--seal` | `#ef233c` | Nhấn, focus, chọn, lỗi, pinyin |
| `--seal-dark` | `#c81d33` | Hover nút primary |
| `--glow` | `rgba(239, 35, 60, 0.45)` | Đổ bóng dấu son |
| `--panel` | `rgba(0, 0, 0, 0.62)` | Kính sidebar |
| `--line` | `rgba(255, 255, 255, 0.1)` | Hairline |
| `--font-ui` | Inter + Noto Sans SC | Thân, ô nhập |
| `--font-display` | Manrope | Nav, nút, tiêu đề, pinyin |

Nền body: gradient đỏ rất nhẹ trên đen, lưới 40px mờ ở giữa. Đừng vẽ lại.

`color-scheme: dark`. `::selection` nền son, chữ trắng.

## Khung

| Class | Vai |
|---|---|
| `.shell` | Cột `220px \| 1fr`. `.shell.with-ink` thêm `320px` |
| `.side` | Kính, blur 18px, hairline phải, padding `18px 12px` |
| `.brand` / `.seal` | Dấu 36px, bo 9px, xoay 8°, glow. Một dấu trên sidebar |
| `.nav` / `.nav.on` | Pill, 14px/600. Chọn: vạch son inset 3px |
| `kbd` | Phím tắt pill 10px |
| `.main` | Cột nội dung, `min-width: 0` |
| `.toolbar` | Hàng công cụ, blur, hairline dưới, gap 8, padding `14px 16px` |
| `.split` | `1.1fr \| 1fr`, list có hairline phải |
| `.pad` | Padding 16px cho khối nội dung |

Overlay: `.boot-mask` (che app, blur), `.toast` (đáy, bo 16, viền son), `.cap-root` (chọn vùng chụp, viền son 1.5px). Modal mới đi theo boot-mask hoặc toast, không invent dialog trắng.

## Điều khiển

- Ô tìm toolbar: pill, padding `10px 16px`.
- Ô form: bo 14px, nền trắng 5%, viền `--line`. Focus: viền son + ring son 18%.
- `button.primary`: nền son, chữ trắng, không viền. Hover `--seal-dark`. Disabled opacity 0.45.
- Nút toolbar và `button.ghost`: nền trắng 5% hoặc trong suốt, bo pill, chữ `--ink-soft`.
- `.grade`: pill rộng tối thiểu 118px. `.grade.good` như primary. `.grade.again` chữ `#ffb4be`, viền son — ngoại lệ hồng nhạt duy nhất, chỉ cho “học lại”.
- Checkbox `accent-color: var(--seal)`.

## Chữ Hán và danh sách

- `.hit`: lưới hanzi / pinyin / hsk / gloss, bo 12. Chữ Hán 22px Noto Sans SC. Pinyin màu son. Hàng chọn và hover cùng một lớp nền son 8% + viền son 35%.
- `.hanzi-hero`, `.flash-hanzi`: gradient trắng → trắng 40%, `background-clip: text`. Hero chi tiết 72px. Bản Latin dùng class `.latin` (cỡ nhỏ hơn, không tracking).
- `.meta span`, `.chip`: pill meta. Chip bấm được thêm `.click` (hover viền son).
- `.examples p`, `.neural-box`: thẻ bo 14–16, nền trắng 3%, hairline.
- `.empty h3`: 13px, son, uppercase, tracking rộng — chỉ cho nhãn nhóm trống.
- `.error`: màu son. `.muted`: màu muted.

## Form, bảng, mực

- `.entry-form`: lưới 2 cột, max 720px, gap `10px 14px`. Nhãn 13px muted, xếp dọc gap 4.
- Bảng: hairline dưới ô, padding `10px 8px`. `th` 11px uppercase tracking rộng, màu son.
- `.ink-panel`: cột phải, kính, blur 16. `.ink-canvas` nền `#070707`, bo 16. `.hanzi-btn` 48×48, chữ 26px.

## Flashcard

`.flash-scene` giới hạn `min(520px, 92%)` × `min(340px, 52vh)`. Mặt thẻ bo 24, kính, bóng đen (ngoại lệ độ sâu duy nhất). Lật `0.5s`. Thanh `.flash-bar` cao 4px, đoạn tiến màu son có glow.

## Khi cần class mới

Đặt tên theo vật thể (`ink-`, `flash-`, `cap-`), không theo thuộc tính (`red-box`). Khai báo cạnh block cùng màn trong `index.css`. Hover, focus, active, disabled viết cùng chỗ với trạng thái gốc, như cụm `button.primary` hiện có.
