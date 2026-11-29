# G1 S22 加好友：我的 QR Code＋掃描加好友

## 目標
在加好友頁（`app/friends.tsx`）加上：
1. 「我的 QR Code」：顯示 `dormrun://friend/<我的 handle>` 的 QR。
2. 「掃描加好友」：開相機掃別人的 QR → 解析出 handle → 顯示那個人（跟用 ID 搜尋的結果一樣）→ 按加好友。

## 可以改的檔案（例外授權）
- `app/friends.tsx`
- 新增 `src/domain/qr.ts`＋`src/domain/qr.test.ts`（純函式，不可 import React Native）
- 新增元件 `src/components/social/FriendQr.tsx`、`src/components/social/QrScanner.tsx`
- `src/i18n/zh-TW.ts`（`friends` 區塊加文字；把 `myIdHint` 裡「QR Code 之後補上」拿掉）
- `package.json`：**只准**用 `npx expo install react-native-qrcode-svg` 加這一個套件（純 JS，靠 Expo Go 內建的 react-native-svg，Expo Go 可用）

## 規格
- `src/domain/qr.ts`：
  - `friendQrValue(handle: string): string` → `dormrun://friend/<handle>`
  - `parseFriendQr(text: string): string | null`：接受 `dormrun://friend/<handle>`，handle 轉小寫、要符合 `^[a-z0-9_]{3,20}$`（跟 `src/domain/onboarding.ts` 的 handle 規則一致，直接 import 它的檢查函式），其他一律 null。
  - 測試：正確格式、大小寫、多餘空白、錯的 scheme、太短太長、奇怪字元。
- 掃描：用 `expo-camera` 的 `CameraView`（已安裝）＋`barcodeScannerSettings={{ barcodeTypes: ['qr'] }}`、`onBarcodeScanned`。掃到一次就停（避免連續觸發）；沒有相機權限時顯示說明與「改用 ID 搜尋」，不要卡住。掃描畫面用現有的 `Sheet` 或全螢幕 modal 皆可（不要改導覽結構 `app/_layout.tsx`）。
- 掃到後走現有流程：`useFindUser().mutate(handle)` → 顯示結果卡 → 加好友。掃到自己 → 顯示「這是你自己的 ID 喔」。
- web 預覽沒有相機：掃描按鈕在 web 隱藏或顯示「手機才能掃」。
- 圖示按鈕都要 `accessibilityLabel`；觸控 ≥ 44pt；文字放 i18n。

## 驗收
- `npm run typecheck && npm run lint && npm test` 全過（新測試在內）。
- Demo 模式：我的 QR 會出現；用另一支手機的相機 App 掃不需要能開（只要 App 內掃描能解析）。
- 手機步驟：好友 tab →＋人 → 看到 QR；按「掃描」→ 允許相機 → 掃一張內容是 `dormrun://friend/kai_walks` 的 QR（可用任何線上 QR 產生器做）→ 顯示小凱 → 加好友。
