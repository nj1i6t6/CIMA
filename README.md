# CIMA — Civilization & Myth Atlas

CIMA 是一個純靜態互動網站，整合人類深時間、文明並行史、世界神話與歷史疆界地圖。專案以中文閱讀為主，搭配結構化資料、維基百科延伸閱讀與可部署的靜態前端。

正式網域：<https://cima.nj1i6t6.com/>

GitHub repository：<https://github.com/nj1i6t6/CIMA>  
Clone URL：`https://github.com/nj1i6t6/CIMA.git`

## 功能

- **文明並行時間線**：九大地域、政體、大事件、深時間與氣候／思想／技術轉折。
- **世界神話時間線**：十五個神話文化的傳世年代、內部世代、神祇、文本與母題。
- **歷史疆界地圖**：53 個世界歷史快照，支援年份切換、播放、縮放平移與疊加層。
- **維基百科延伸閱讀**：中文優先，英文 fallback；前端會檢查條目是否真實存在，不顯示不存在的建立頁連結。
- **SEO / 分享卡片**：canonical、Open Graph、Twitter Card、JSON-LD、sitemap、robots、manifest、favicon 與 OG 圖。

## 專案結構

```txt
site/       正式網站，可直接部署
  index.html
  timeline.html
  mythology.html
  map.html
  assets/
  data/
  _headers
  robots.txt
  sitemap.xml
  site.webmanifest

docs/       開發、部署、資料格式與後續規劃文件
audit/      歷次資料補齊與維基驗證報告；不放入正式部署包
```

## 本機預覽

```bash
cd site
python3 -m http.server 8000
```

打開：<http://localhost:8000/>

## Cloudflare Pages 部署

部署時請使用 `site/` 內容，或使用獨立的 `civilization-myth-atlas-cima-deploy.zip`。

Cloudflare Pages：

- Build command：留空
- Output directory：網站根目錄；如果直接上傳 `site/`，根目錄應該能看到 `index.html`

## 聯絡

- GitHub：<https://github.com/nj1i6t6/CIMA>
- Mail：<mailto:simon@bochengsu.com>
- 個人站：<https://蘇柏誠.com/>

© 2026 CIMA. Built by 蘇柏誠.
