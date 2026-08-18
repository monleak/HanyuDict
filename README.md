# HanyuDict

Từ điển tiếng Trung–Việt **offline** cho Windows 10/11: tra từ, dịch từng từ bằng từ điển, vẽ tay chữ Hán, bổ sung data bằng file local (không cần rebuild, không cần mạng).

Kế hoạch chi tiết: [KE_HOACH.md](KE_HOACH.md).

## Yêu cầu

- Windows 10/11 x64
- [Node.js](https://nodejs.org/) 20+
- [Rust](https://rustup.rs/) (stable)
- Python 3.10+ (chỉ khi build file từ điển)

## Lần đầu

```powershell
# 1. Tải CVDICT + HSK (nếu chưa có trong data/raw)
#    CVDICT.u8: https://github.com/ph0ngp/CVDICT
# 2. Build SQLite lõi
python data/scripts/build_core.py

npm install
npx tauri icon src/assets/hanyudict-icon.png
npm run tauri dev
```

Cài bản phát hành:

```powershell
npm run tauri build
```

Installer nằm trong `src-tauri/target/release/bundle/`.

## Bổ sung từ vựng

Soạn `examples/pack-mau.json` rồi **Gói dữ liệu → Thêm gói…**, hoặc copy file vào `%LOCALAPPDATA%\HanyuDict\packs\` rồi **Quét thư mục packs**. Spec: [docs/PACK-FORMAT.md](docs/PACK-FORMAT.md).

## Dữ liệu

Xem [CREDITS.md](CREDITS.md). Lõi ~121.000 mục CVDICT, gắn HSK, ví dụ Tatoeba.

Dịch đoạn: từ điển + tách từ (bấm từ để tra). Neural offline nếu đã có model (pivot ZH→EN→VI):

```powershell
powershell -ExecutionPolicy Bypass -File data\scripts\download_mt_models.ps1
```
