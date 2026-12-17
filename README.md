# 勾麵捏 網站

直接用瀏覽器打開 `index.html` 就能看（建議用 VS Code 的 Live Server，或任何靜態網站空間，例如 GitHub Pages）。

## 頁面（照 wireframe）
| 檔案 | 頁面 |
|---|---|
| index.html | 首頁：滿版主視覺動畫（手機用直式 kv-tall.mp4）＋輪播廣告＋熱門商品 |
| products.html | 商品列表：全部商品 |
| product.html?id=macaron | 商品詳細頁（脆皮馬卡龍）；換 id 就是其他商品 |
| new.html | 新品上市：QQ果凍、軟軟蛋糕 |

商品卡片上不能捏，點進商品詳細頁才能捏。每頁換頁時有三顆星星的載入動畫，第一次進網站不顯示。
| gift.html | 加入會員送好禮：扭蛋機（註冊送一抽、滿 NT$500 再送一抽）。轉到的捏捏手感隨機（果凍／脆皮／黏土），只能試捏那一顆，按確認免費放進購物車，結帳時可選要不要一起寄 |
| news.html | 最新消息（點卡片看內文） |
| about.html | 關於勾麵捏＋聯絡我們 |
| login.html | 會員登入／註冊／其他方式登入 |
| cart.html | 購物車＋結帳 |

## 要改內容
- 商品名稱、價格、說明、手感：`js/data.js`
- 顏色、字型、版面：`css/style.css`
- 頂部導覽列、選單、搜尋、頁尾（全站共用）：`js/common.js`
- 捏捏效果（WebGL 網格變形＋彈簧回彈）：`js/squish.js`

購物車、登入、捏的次數都存在瀏覽器（localStorage），是示範用，不會真的付款或寄信。
字型：jf open 粉圓 Huninn（SIL OFL）。
