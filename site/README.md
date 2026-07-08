# CIMA — Civilization & Myth Atlas

CIMA 是一份靜態互動網站，整合：

- 文明並行時間線
- 世界神話時間線
- 歷史疆界地圖
- 世界神話、歷史事件與政體的維基百科延伸閱讀

正式網站預計部署於：https://cima.nj1i6t6.com

## 本機預覽

```bash
python3 -m http.server 8000
```

然後開啟 `http://localhost:8000`。

## 部署

這個資料夾可直接作為靜態網站部署到 Cloudflare Pages。根目錄包含：

- `index.html`
- `timeline.html`
- `mythology.html`
- `map.html`
- `_headers`
- `robots.txt`
- `sitemap.xml`
- `site.webmanifest`

GitHub repository：https://github.com/nj1i6t6/CIMA
Clone URL：https://github.com/nj1i6t6/CIMA.git

© 2026 CIMA. Built by 蘇柏誠.
