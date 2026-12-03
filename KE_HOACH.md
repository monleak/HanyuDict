# HanyuDict — Kế hoạch xây dựng từ điển tiếng Trung–Việt offline cho Windows

> App desktop Windows 10/11: tra từ Trung–Việt, dịch offline, viết tay chữ Hán khi không nhớ pinyin. Bổ sung từ bằng **file local**, không rebuild, không mạng.

**Đã chốt**

- Stack: **Tauri 2 + React (TypeScript) + Rust**
- Tên hiển thị: **HanyuDict**
- Icon: icon đơn giản (chữ 汉)
- Từ điển: **chỉ Trung–Việt**
- Chữ hiển thị chính: **giản thể** (tra vẫn nhận phồn thể)
- Lõi lúc ship: gom nguồn ZH–VI license sạch (CVDICT + HSK)
- Bổ sung data v1: **import/export file** — form từng từ để v1.1
- Dịch neural: **offline**, model Xenova OPUS-MT (pivot qua EN), tải bằng `download_mt_models.ps1`
- Viết tay v1: HanziLookup (MMAH, ~9500 chữ, phủ GB2313 L1)

Xem [README.md](README.md), [docs/PACK-FORMAT.md](docs/PACK-FORMAT.md), [CREDITS.md](CREDITS.md).

## Phạm vi v1

- Tra chữ Hán / pinyin / nghĩa Việt; HSK; giản/phồn; lịch sử; sổ từ
- Canvas viết tay → top-K ứng viên → tra từ
- Dịch đoạn ZH↔VI (từ điển + jieba); model neural khi có file trong `models/`
- Gói dữ liệu: JSON / CSV / `.hydict`, USB/offline
- Installer Windows x64

## Hai lớp dữ liệu

- Lõi read-only đi kèm app (`core.sqlite` từ CVDICT)
- Gói user: `%APPDATA%\com.hanyudict.app\packs\` — ưu tiên cao hơn lõi khi trùng

## Lộ trình

0. Nền tảng Tauri — **xong khung**
1. Từ điển + packs — **đang chạy**
2. Viết tay — **canvas + HanziLookupJS**
3. Dịch neural bundled — **tiếp theo** (CTranslate2 INT8 zh↔vi)
4. Installer NSIS/MSI

## Định nghĩa xong v1

Máy Win10/11 không mạng, không language pack Chinese:

1. Tra được Hán / pinyin / nghĩa Việt
2. Vẽ chữ → chọn ứng viên → xem mục từ
3. Dịch đoạn (từ điển hoặc neural; UI nói rõ)
4. Import file USB → tra từ mới không cài lại app
5. Gỡ gói → trở về lõi; export mang máy khác
6. Lịch sử / sổ từ / packs còn sau khi đóng app
