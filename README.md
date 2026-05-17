# Shift Translate — Chrome Extension

Mở rộng Chrome dịch văn bản ngay lập tức: **Giữ Shift + bôi đen văn bản** → cửa sổ dịch hiện ra.

Extension này do claude code não deepseek v4 flash tạo

## Cài đặt

1. Mở `chrome://extensions`
2. Bật **Developer mode** (góc trên bên phải)
3. Click **Load unpacked**
4. Chọn thư mục `extension_translate/`

## Sử dụng

- **Giữ Shift** + chọn văn bản → popup dịch xuất hiện gần vùng chọn
- Click **📋** để copy văn bản gốc (EN) hoặc bản dịch (VI)
- Click bên ngoài hoặc nhấn **Escape** để đóng
- Popup tự động đóng sau 5 giây

## Cấu hình

Chuột phải icon extension → **Options**:
- **Auto-dismiss** — thời gian tự động đóng (1-30 giây)
- **Target language** — ngôn ngữ đích

## API

Dùng Google Translate API (translate.googleapis.com) — miễn phí, không cần key.

## Cấu trúc

```
extension_translate/
├── manifest.json          # Cấu hình MV3
├── background.js          # Gọi API dịch
├── content_script.js      # Phát hiện Shift+chọn + hiển thị popup
├── options.html           # Trang cài đặt
├── options.js             # Logic cài đặt
└── icons/
    ├── icon16.svg
    └── icon48.svg
```