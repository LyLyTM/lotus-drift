# 🪷 Lotus Drift — Thuyền sen trôi

Mini game web nhỏ xinh: lái một chiếc thuyền sen xuôi dòng, hứng cánh hoa
trôi để ghi điểm và né đá ngầm. Hứng liên tục sẽ dựng **combo** (hệ số nhân
tăng mỗi 5 cánh), cánh hoa vàng đáng giá gấp 5, va đá 3 lần là chìm thuyền.
Cứ 12 cánh hoa, cấp độ tăng: dòng nước chảy nhanh hơn, vật trôi dày hơn.

**Chơi ngay:** https://lylytm.github.io/lotus-drift/

## Cách chơi

- **Phím:** mũi tên hoặc WASD để lái, `Space` tạm dừng/tiếp tục,
  `Enter` bắt đầu/chơi lại.
- **Chuột / cảm ứng:** kéo để thuyền lướt theo điểm chạm.
- Điểm kỷ lục được lưu trong trình duyệt (`localStorage`).

## Chạy tại máy

Không cần build, không phụ thuộc thư viện nào:

```bash
python3 -m http.server 8000
# mở http://localhost:8000
```

## Kiểm thử

Logic game (`src/game.js`) thuần JavaScript, tách khỏi DOM nên test được
bằng Node (≥ 18):

```bash
node --test 'tests/*.test.mjs'
```

11 test bao phủ: RNG xác định theo seed, replay cùng seed + cùng input cho
kết quả giống hệt, thuyền bị kẹp trong ao, lướt theo con trỏ không vượt
quá đích, ghi điểm/combo/lên cấp, cánh hoa vàng ×5, hụt cánh hoa mất combo,
va đá mất mạng + bất tử ngắn, 3 lần va là kết thúc, độ khó tăng theo cấp,
và sinh cả cánh hoa lẫn đá theo thời gian.

## Cấu trúc

| File | Vai trò |
|---|---|
| `index.html` | Trang chơi, HUD, overlay bắt đầu/tạm dừng/kết thúc |
| `styles.css` | Giao diện, hỗ trợ sáng/tối theo hệ thống |
| `src/game.js` | Logic thuần: trạng thái, vật lý, sinh vật trôi, va chạm |
| `src/main.js` | Vẽ canvas, phím/chuột/cảm ứng, HUD, kỷ lục |
| `tests/game.test.mjs` | Test logic bằng `node:test` |

---

*English summary: Lotus Drift is a tiny dependency-free browser game —
steer a lotus boat, collect drifting petals to build combos, dodge rocks.
Pure-logic core in `src/game.js` with Node tests; play at
https://lylytm.github.io/lotus-drift/*
