# Định dạng gói từ điển HanyuDict

Import trong app: **Gói dữ liệu → Thêm gói…** (file trên USB/ổ đĩa, không cần Internet).

Trường bắt buộc mỗi mục từ: `simplified` và ít nhất một nghĩa trong `senses`.

## JSON

Hai kiểu:

1. Object có `pack` + `entries` (khuyến nghị) — xem `examples/pack-mau.json`
2. Mảng `entries` thuần

```json
{
  "pack": {
    "id": "ten-goi",
    "name": "Tên hiển thị",
    "version": 1,
    "priority": 100,
    "mode": "upsert"
  },
  "entries": [
    {
      "simplified": "你好",
      "traditional": "你好",
      "pinyin": "nǐ hǎo",
      "senses": ["xin chào"],
      "examples": [{ "zh": "你好吗？", "vi": "Bạn khỏe không?" }],
      "hsk": 1
    }
  ]
}
```

- `locale`: `zh-vi` (mặc định) hoặc `en-vi`. Gói Anh–Việt đặt headword tiếng Anh vào `simplified`, nghĩa Việt vào `senses`.
- `mode`: `upsert` (thêm + ghi đè theo gói này) hoặc `add_only` (bỏ qua nếu lõi đã có chữ).
- `priority`: số cao thắng khi trùng headword với gói khác. Lõi Hán–Việt là `0`, gói tự động hoá đi kèm là `40`, gói Anh–Việt đi kèm là `50`.

## CSV

Cột: `simplified,traditional,pinyin,senses,hsk`

Nhiều nghĩa cách nhau bằng `|`. UTF-8.

## `.hydict`

File ZIP đổi đuôi, gồm `pack.json` và `entries.json`.
