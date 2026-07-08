# 資料結構說明（給後續遊戲開發）

所有內容都與呈現層分離，集中在 `data/` 與 `assets/geojson/`。
網頁只是渲染器；要接遊戲，直接讀這些檔案即可，不需要任何前端程式碼。

年代慣例：整數。負數為西元前，正數為西元後，`0` 視為西元前後之交。
深時間另用「距今年數」`ya`（years ago，正整數）。

---

## civilizations.json — 文明與深時間

```
meta      : { title, minYear, maxYear, note }
regions[] : { id, name, sub, color }              // 九大地域泳道
epochs[]  : { name, start, end, note }             // 歷史分期（線性軸）
deeptime[]: { ya, yaEnd?, t, d, k }                // 深時間事件（對數軸）
                                                    // k: split|hominin|tech|sapiens|culture|migration|climate
markers[] : { y, t, d, k }                          // 歷史軸上的轉折事件
                                                    // k: climate|tech|idea|collapse|migration
events[]  : { y, r, t, d, k, w? }                    // 大事件（戰爭、興衰、宗教、條約…）
   y  : 年（負=西元前）
   r  : region id（發生地域，對應 regions[].id）
   t  : 標題
   d  : 說明
   k  : war|politics|religion|culture|science|collapse|treaty|disaster|migration
   w? : 維基百科連結覆蓋，格式 { lang: "zh"|"en", title: "條目標題" }；目前所有大事件都已顯式指定，避免用事件標題硬猜條目
eventKinds: { k: 中文標籤 }                          // 事件類型對照
polities[]: { r, t, s, e, l, ev, d }               // 政體條目
   r  : region id（對應 regions[].id）
   t  : 名稱
   s,e: 起訖年
   l  : 泳道內層級（0/1/2，避免重疊）
   ev : 證據等級 written|partial|archaeology|modern
   d  : 說明
```

## mythology.json — 神話（雙軸）

```
meta       : { title, note }
cultures[] : {
  id, name, region,               // region 對應 civilizations 的 regions[].id
  color, blurb,
  wiki? : { lang, title },         // 文化詳情卡右上角的維基百科連結；無合適條目可省略
  creation,                       // 創世摘要
  eschatology,                    // 末世／終局摘要
  cosmoStructure,                 // linear | cyclic
  transmission[]: { label, s, e, k, d }   // 傳世時間軸（真實年代）
                                          // k: oral|attested|composed|compiled
  ages[]      : { name, d, anchor? }      // 神話內部世代／循環（anchor 為可選的象徵年代標記）
  pantheon[]  : { n, role, d }            // 主要神祇
  sources[]   : { n, date, d }            // 主要文獻
}
```

兩種時間務必分開理解：
- `transmission` = 文本被口傳、記錄、成書的**真實年代**（可放在共用時間軸上比較）。
- `ages` = 各文化**自身宇宙觀**內部的世代或循環（彼此不可通約，各自呈現）。

## motifs.json — 跨文化母題

```
meta     : { title, note }
motifs[] : { id, name, icon, d, ex[] }
   ex[] : { c, e }    // c = culture id，e = 該文化中的具體例子
```

## overlays.json — 地圖疊加圖層

```
migrations[]: { id, name, t0, t1, color, d, path[[lng,lat]...] }   // 人群遷徙
trade[]     : { id, name, t0, t1, color, d, path[[lng,lat]...] }   // 貿易路線
tech[]      : { id, name, year, color, d, from[lng,lat] }          // 科技傳播起點
climate[]   : { id, name, year, color, d, at[lng,lat] }           // 氣候／災變事件
```
座標為 `[經度, 緯度]`，路線為概略示意，非精確地理重建。

## map_index.json — 歷史疆界快照索引

```
meta        : { title, source, note }
snapshots[] : { year, file, label, note }   // file 指向 assets/geojson/ 內的檔案
nameZh      : { "English NAME": "中文" }      // 政體中文對照（未收錄者顯示原文）
polityInfo  : { "English NAME": "一句簡介" }  // 主要政體簡介，滑鼠懸停時顯示；未收錄者改顯示宗主／所屬關係
wikiLinks   : { "English NAME 或中文名": WikiEntry } // 直接維基百科連結，不再用名稱硬猜
wikiRules   : { "English NAME": WikiRule[] }          // 同一 NAME 依年份／宗主／所屬切換不同條目

WikiEntry   : { lang: "zh"|"en", title: "條目標題", fallback?, confidence?, note? }
WikiRule    : { from?, to?, subjecto?, partof?, lang, title, fallback?, confidence?, note? }
```

維基百科連結原則：
- 有明確中文條目時使用 `{ lang:"zh", title:"..." }`。
- 沒有可靠中文條目、但英文條目明確時使用 `{ lang:"en", title:"..." }`。
- 不確定或只是資料集泛稱時不硬連，避免 404 或錯連。
- 同名但不同時期的政體必須使用 `wikiRules`，例如 France 可依年份指向法蘭西王國、法蘭西第三共和國或現代法國。
- 舊版 `wikiTitle` 已併入 `wikiLinks`，正式資料不再依中文名自動推導條目。

## assets/geojson/*.geojson — 疆界資料

- 來源：`aourednik / historical-basemaps`（CC-BY），已用 mapshaper 簡化並降精度以利網頁載入。
- 共 53 個快照，年份自西元前 12.3 萬年至西元 2010 年。
- 每個 feature 的 `properties`：`NAME`（政體名）、`SUBJECTO`（宗主）、`PARTOF`（所屬）。
- 疆界為概略近似；前現代並無現代意義的國界。若用於嚴謹用途，請回原始資料集校對。

---

## 授權與資料出處

- 疆界資料：historical-basemaps，CC-BY，作者 André Ourednik 等。商用或發佈遊戲時請保留署名。
- 文明／神話／母題文字：本專案整理自通行的歷史與神話學常識，年代多為概略值，考古與文獻年代常有爭議，正式使用前建議再核對專業來源。
- 地圖程式庫：Leaflet 1.9.4（BSD-2-Clause），已內含於 `assets/`。


## Live Wiki Validation

前端不再只根據 URL 格式開啟維基百科。`wikiAnchor()` 會先用 MediaWiki API 確認條目真的存在：

- 有正式 page id 且不是消歧義頁：顯示並開啟該條目。
- 中文條目 missing / invalid / disambiguation：若有 `fallback`，改用 fallback。
- 主要與 fallback 都不可用：不顯示維基連結，避免導向「建立此條目」頁。

因此資料仍可保留中文優先與英文 fallback，但使用者不會再點到不存在條目的建立頁。
