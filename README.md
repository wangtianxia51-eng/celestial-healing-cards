# 星月療癒卡

正念療癒情緒語句牌卡 PWA。一次抽兩張：左牌「釋放」讓負面情緒流出，右牌「注入」加強正念。

## 本機開啟

在這個資料夾執行：

```powershell
python -m http.server 5173
```

再用瀏覽器開啟 http://localhost:5173 。

用同一個 Wi-Fi 的手機測試：把網址改成電腦的區域網路 IP，例如 http://192.168.x.x:5173 。注意：手機要「安裝到主畫面」和離線使用，網址必須是 https（部署到 GitHub Pages、Netlify 等即可）。

## 檔案

| 檔案 | 內容 |
|---|---|
| `index.html` | 頁面結構 |
| `css/style.css` | 紫金視覺、翻牌與動畫 |
| `js/quotes.js` | 720 句金句（`RELEASE` 360 句、`RECEIVE` 360 句），可直接編輯 |
| `js/app.js` | 抽牌、呼吸引導、紀錄、收藏、分享圖片 |
| `js/audio.js` | 即時合成的背景音樂與音效 |
| `sw.js` | 離線快取 |
| `images/` | 四張牌卡圖 |
| `icons/` | 主畫面圖示（由右牌背面裁切） |

## 常見修改

- **換成無字版開牌圖**：覆蓋 `images/left-front.png`、`images/right-front.png`，再把 `js/app.js` 開頭的 `FRONT_HAS_TEXT` 改成 `false`。底部的「釋放之牌／注入之牌」銘牌會移除，金句回到牌面正中央。
- **修改金句**：編輯 `js/quotes.js`。
- **修改任何檔案後**：把 `sw.js` 裡的 `VERSION` 加一（例如改成 `'v2'`），已安裝的手機才會更新到新版本。
