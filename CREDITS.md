# Nguồn dữ liệu & giấy phép

HanyuDict phân phối dữ liệu của bên thứ ba. Giữ nguyên ghi nhận khi sao chép.

## Từ điển lõi

- **CVDICT** — Phong Phan, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), dựa trên [CC-CEDICT](https://www.mdbg.net/chinese/dictionary?page=cc-cedict) (MDBG, CC BY-SA 4.0).
- **HSK vocabulary JSON** — [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) (dùng để gắn nhãn cấp HSK).

Nghĩa tiếng Việt trong lõi đến từ CVDICT (dịch từ CEDICT, đã rà soát một phần). Có thể còn sai; hãy bổ sung bằng gói local.

## Tự động hoá (Trung–Việt)

Gói `zh-auto` do HanyuDict biên soạn: thuật ngữ xưởng và chữ trên màn hình máy (PLC, biến tần, servo, khí nén, thuỷ lực, đo lường, HMI, an toàn, truyền thông). Khi chữ đã có trong CVDICT, nghĩa chuyên ngành được xếp trước và nghĩa cũ được giữ. Không chép từ điển của hãng.

## Anh–Việt

- **Free Vietnamese Dictionary Project** — Hồ Ngọc Đức, GNU GPL. Bản `anhviet109K` (hơn 100.000 mục Anh–Việt).
- Phần thuật ngữ tự động hoá công nghiệp (PLC, SCADA, DCS, instrument, điện, khí nén, motion, mạng hiện trường, an toàn chức năng, ISA-5.1…) do HanyuDict biên soạn và gộp vào cùng gói `en-vi`. Không lấy từ từ điển thương mại.

## Viết tay

- **HanziLookupJS** — Gugray / Jordan Kiang, GNU GPL.
- Dữ liệu `mmah.json` bắt nguồn từ **Make Me a Hanzi** / font Arphic (Arphic Public License).

## Ví dụ câu

- **Tatoeba** (OPUS Tatoeba cmn–vi), CC BY 2.0 / theo điều khoản Tatoeba.

## Dịch neural

- OPUS-MT (Helsinki-NLP) `opus-mt-zh-en`, `opus-mt-en-vi`, `opus-mt-vi-en`, `opus-mt-en-zh`, bản ONNX quantized [Xenova](https://huggingface.co/Xenova) / Transformers.js. Dịch ZH↔VI đi qua tiếng Anh (pivot).

## Nhận dạng chữ trên ảnh

- **PP-OCRv5 mobile** (phát hiện + nhận dạng chữ Trung, phồn thể, viết tay) — [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), Apache-2.0. Bản ONNX chạy qua [@ocr-web/core](https://github.com/bent2685/ocr-web), MIT.

## Font

- Noto Sans SC (SIL OFL) — Google / Adobe.

## Phần mềm

- Tauri, React, jieba-rs, zhconv, rusqlite — theo license từng dự án.
