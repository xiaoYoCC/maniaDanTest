## 修復
- 深度搜尋：Android 內建 grep 一次給多個搜尋條件時只認第一個，導致需要深度搜尋的譜幾乎都找不到。改成每個條件（Version / Title / TitleUnicode）分開搜尋再合併。

## 新增
- 診斷資訊加入比對階段紀錄（find cand=），方便追蹤找不到譜面的原因。
- Release 說明改由 RELEASE_NOTES.md 產生，每版標示更新 / 新增 / 修復內容。

## 說明
- 簽名已固定（KEYSTORE_B64），可直接覆蓋安裝上一版。
