# SEO 與品牌整理

本文件記錄 CIMA 短期最終版的 SEO、品牌與部署相關整理。

## 名稱

- 專案簡稱：CIMA
- 英文展示名：CIMA — Civilization & Myth Atlas
- 中文描述：文明、神話與歷史疆界的並行圖鑑
- 正式網域：`https://cima.nj1i6t6.com/`

## 已加入的 SEO 項目

每個主要頁面都包含：

- `title`
- `description`
- `keywords`
- `author`
- `robots`
- `canonical`
- `hreflang="zh-Hant"`
- Open Graph：`og:title`、`og:description`、`og:url`、`og:image`
- Twitter Card：`summary_large_image`
- JSON-LD structured data

新增站點檔案：

- `robots.txt`
- `sitemap.xml`
- `site.webmanifest`
- `_headers`

## 品牌素材

位於 `site/assets/img/`：

- `cima-logo.svg`：導覽列與頁尾 logo
- `favicon.svg`：瀏覽器分頁小圖示
- `apple-touch-icon.png`
- `icon-192.png`
- `icon-512.png`
- `cima-og.png`：社群分享圖，1200×630

## 頁尾連結

頁尾包含：

- GitHub：`https://github.com/nj1i6t6/CIMA`
- Mail：`simon@bochengsu.com`
- 個人站：`https://蘇柏誠.com/`
- `© 2026 CIMA. Built by 蘇柏誠.`

## 快取策略

目前 `_headers` 設定：

- HTML：不長快取，每次檢查新版
- JSON：5 分鐘
- JS / CSS：1 小時
- 圖片、GeoJSON：1 天

此設定適合仍可能短期頻繁修正的階段。若網站完全穩定，可再拉長圖片、GeoJSON、JS/CSS 的快取時間。
