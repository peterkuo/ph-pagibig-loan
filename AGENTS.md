# ph-pagibig-loan

- Local project rules inherit [webApp workspace guidelines](../AGENTS.md) and [webapp-kit](file:///C:/projects/webApp/webapp-kit/NEW-APP-PLAYBOOK.md).
- **地區分類（Region Classification）**：**(A) 類硬法規／硬格式地區限定 App**，ISO 3166-1 alpha-2 `data-region="PH"`（Philippines）。
- **版本與語系**：`v001 · Beta`（Beta 期採單語 `[en]`，依 R127 隱藏 `#language` 維持手機頂列單行 ≤ 56px；摘 `Beta` 轉正式版前必依 `languages.md` 補齊 18 語系 UI 與 Persona QA）。
- **法規常數與免責**：純邏輯檔 `calc.js` 導出 `LAW_META`（`region: 'PH'`, `taxYear: '2025-2026'`, `reviewDue: '2027-03-31'`, `authority: 'Pag-IBIG Fund (HDMF)'`）；跨過 `reviewDue` 顯示低調黃條提醒但不鎖試算（R130）。
- **雙導流規則**：`#moreApps`（`https://peterkuo.github.io/webApps/`）只放「？」彈窗底部；`#share` 依 R053 放在主頁結果操作列（支援結果摘要＋`#fragment` 連結分享）。
- **驗證與發布**：修改後必跑 `node tools/icons.mjs`、`node tools/prepare-preview.mjs`、`node --test tools/verify.mjs`、`node ../webapp-kit/tools/stability-lint.mjs . --strict`、`node ../webapp-kit/tools/stability-smoke.mjs .`。新 App 首發採本機 commit 後由常駐 GH 發布員統一建倉與推送。
