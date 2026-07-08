# 部署說明

## 推薦部署包

請使用 `civilization-myth-atlas-cima-deploy.zip` 部署。解壓後根目錄應直接看到：

```txt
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
```

正式網域：`https://cima.nj1i6t6.com/`

Cloudflare Pages 設定：

- Build command：留空
- Output directory：專案根目錄

如果是從 GitHub repo 部署，建議讓網站檔案位於 repo 根目錄；或在 Pages 設定中將輸出目錄指到 `site/`。

## 快取設定

部署包根目錄含 `_headers`：

- HTML：每次檢查新版，避免改版後首頁吃舊快取。
- `data/*.json`：快取 5 分鐘，方便仍在頻繁修資料的階段。
- `assets/js/*`、`assets/css/*`：快取 1 小時。
- `assets/img/*`：快取 1 天。
- `assets/geojson/*`：快取 1 天，降低地圖檔案反覆下載成本。

如果專案完全穩定，可以把 JS/CSS/GeoJSON 拉長；如果仍在密集測試，可以把 GeoJSON 改成 1 小時。

## SEO 檢查

部署後建議確認：

- `https://cima.nj1i6t6.com/robots.txt`
- `https://cima.nj1i6t6.com/sitemap.xml`
- `https://cima.nj1i6t6.com/assets/img/cima-og.png`
- 每個頁面的 canonical 是否對應正式網域

## 維基連結驗證

已加入前端 MediaWiki API live validation。部署後，維基連結會先確認條目存在；中文不存在時會使用英文 fallback；沒有可用條目時會隱藏連結，避免使用者進入「建立此條目」頁。
