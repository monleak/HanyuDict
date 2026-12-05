# HanyuDict

Từ điển tiếng Trung cho máy tính trong xưởng sản xuất — những máy không có kết nối mạng.

Tài liệu máy, màn hình HMI, nhãn thiết bị và hướng dẫn vận hành thường viết bằng tiếng Trung. Máy cạnh chuyền không được nối Internet, nên không tra được từ trên web và cũng không cài language pack lúc đang đứng máy. HanyuDict nằm sẵn trên máy đó: gõ chữ, pinyin hoặc tiếng Anh, xem nghĩa tiếng Việt, không cần mạng.

App desktop cho Windows 10/11. Mọi tra cứu, dịch và dữ liệu thêm đều chạy local.

## Tra được gì

- **Từ Hán và pinyin** — giản thể lẫn phồn thể; gõ `nihao` hoặc `nǐ hǎo`. Lõi khoảng 121.000 mục Trung–Việt (CVDICT), có nhãn HSK và câu ví dụ.
- **Tự động hoá tiếng Trung** — gần 1.000 mục xưởng (HMI, PLC, biến tần, servo, khí nén, đo lường, an toàn). Chữ đã có trong lõi được gộp: nghĩa trên máy xếp trước, nghĩa cũ vẫn giữ. Tra `变频器`, `急停` hoặc `xi lanh khí`.
- **Tiếng Anh** — hơn 113.000 mục Anh–Việt: từ điển Hồ Ngọc Đức gộp với thuật ngữ tự động hoá đã biên soạn. Tra `PLC`, `sensor` hoặc nghĩa tiếng Việt đều được.
- **Một đoạn chữ** — dịch Trung↔Việt và Anh↔Việt bằng từ điển, tách từ để bấm từng chữ xem mục. Nếu máy đã có model neural thì có thêm bản dịch câu, vẫn offline.
- **Chữ không nhớ cách đọc** — vẽ trên màn hình, hoặc chụp vùng chữ trên màn hình máy để nhận dạng rồi tra.
- **Từ riêng của xưởng** — thêm bằng file trên USB. Không cài lại app, không cần mạng.

Lịch sử tra, sổ từ và gói dữ liệu giữ lại sau khi đóng app.

Kế hoạch kỹ thuật: [KE_HOACH.md](KE_HOACH.md).

## Yêu cầu để build

- Windows 10/11 x64
- [Node.js](https://nodejs.org/) 20+
- [Rust](https://rustup.rs/) (stable)
- Python 3.10+ và gói `zhconv` (chỉ khi build file từ điển: `pip install zhconv`)

## Lần đầu

```powershell
# 1. Tải CVDICT + HSK (nếu chưa có trong data/raw)
#    CVDICT.u8: https://github.com/ph0ngp/CVDICT
pip install zhconv
# 2. Build SQLite lõi (tự tải từ điển Anh–Việt nếu chưa có file data/raw/anhviet109K.txt)
python data/scripts/build_core.py

npm install
npx tauri icon src/assets/hanyudict-icon.png
npm run tauri dev
```

Cài bản phát hành (máy xưởng chỉ cần file cài, không cần Node hay Rust):

```powershell
npm run tauri build
```

Installer nằm trong `src-tauri/target/release/bundle/`.

## Thêm từ của xưởng

Soạn file theo [docs/PACK-FORMAT.md](docs/PACK-FORMAT.md) — mẫu ở `examples/pack-mau.json` — rồi trong app chọn **Gói dữ liệu → Thêm gói…**. Hoặc copy file vào `%APPDATA%\com.hanyudict.app\packs\` rồi **Quét thư mục packs**.

Định dạng: JSON, CSV hoặc `.hydict`. Gỡ gói thì app trở về dữ liệu gốc; export gói để mang sang máy khác bằng USB.

## Dữ liệu

Nguồn và giấy phép: [CREDITS.md](CREDITS.md).

Dịch neural là tuỳ chọn. Không có model thì app vẫn dịch bằng từ điển. Tải model một lần trên máy có mạng, rồi copy sang máy xưởng:

```powershell
powershell -ExecutionPolicy Bypass -File data\scripts\download_mt_models.ps1
```
