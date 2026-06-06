/* Loglar (#/logs/...) */
(function(){
    "use strict";

    const LABELS = {
        panel: {
            title: "Yönetim paneli logları",
            empty: "Yönetim paneli geçmişi bulunamadı!",
            sub: "Burada gösterilecek yönetim paneli geçmişi yok."
        },
        gifts: {
            title: "Hediye logları",
            empty: "Hediye geçmişi bulunamadı!",
            sub: "Hediye kodu ile başkasına verdiğiniz ödüllerin kullanım kaydı yok."
        },
        coupons: {
            title: "Kupon logları",
            empty: "Kupon geçmişi bulunamadı!",
            sub: "Burada gösterilecek kupon geçmişi yok."
        },
        publisher: {
            title: "Yayıncı kodu geçmişi",
            empty: "Yayıncı kodu geçmişi bulunamadı!",
            sub: "Burada gösterilecek yayıncı kodu geçmişi yok."
        },
        "credit-purchase": {
            title: "Kredi satın alımları",
            empty: "Kredi satın alım geçmişi bulunamadı!",
            sub: "Burada gösterilecek kredi satın alma kaydı yok."
        },
        "credit-spend": {
            title: "Kullanılan krediler",
            empty: "Kredi kullanım geçmişi bulunamadı!",
            sub: "Burada gösterilecek kredi harcama kaydı yok."
        }
    };

    function esc(s){
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function escAttr(s){
        return esc(s).replace(/'/g, "&#39;");
    }

    function layout(main, crumb, navKey){
        const shell = window.__admLayoutShell;
        if(!shell) return;
        document.getElementById("admin-root").innerHTML = shell(main, crumb, "Loglar", "logs");
        if(window.__admNavActive) window.__admNavActive(navKey);
        if(window.__admAttachShellHandlers) window.__admAttachShellHandlers();
        if(window.__admSetRail) window.__admSetRail(navKey);
    }

    function emptyBlock(meta){
        return `
            <div class="adm-log-empty">
                <div class="adm-log-empty-ico" aria-hidden="true">
                    <svg viewBox="0 0 80 80" width="72" height="72" fill="none"><rect x="12" y="12" width="56" height="56" rx="14" stroke="currentColor" stroke-width="2" opacity="0.35"/><path d="M32 38c0 2 2 4 4 4h8c2 0 4-2 4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.45"/><circle cx="34" cy="32" r="2.5" fill="currentColor" opacity="0.4"/><circle cx="46" cy="32" r="2.5" fill="currentColor" opacity="0.4"/></svg>
                </div>
                <h3 class="adm-log-empty-title">${esc(meta.empty)}</h3>
                <p class="adm-log-empty-sub">${esc(meta.sub)}</p>
                <a href="index.html" class="adm-btn adm-btn-ghost adm-log-empty-btn">Ana Sayfa'ya Dön</a>
            </div>`;
    }

    function collectGiftRedeemRows(){
        const log = typeof getGiftRedeemLog === "function" ? getGiftRedeemLog() : [];
        return log.map(r => ({
            ts: Number(r.ts) || Number(r.id) || 0,
            date: r.date || "",
            code: r.code || "—",
            toUser: r.toUsername || "—",
            summary: r.summary || "—"
        })).sort((a, b) => b.ts - a.ts);
    }

    function collectCreditRows(kind){
        const rows = [];
        getUsers().map(withUserDefaults).forEach(u => {
            (u.creditHistory || []).forEach(h => {
                const t = h.type || "";
                const isAdd = t === "add";
                if(kind === "purchase" && !isAdd) return;
                if(kind === "spend" && isAdd) return;
                rows.push({
                    ts: Number(h.ts) || Number(h.id) || 0,
                    user: u.username,
                    amount: Number(h.amount) || 0,
                    note: h.note || "",
                    date: h.date || ""
                });
            });
        });
        return rows.sort((a, b) => b.ts - a.ts);
    }

    function renderLogPage(key){
        document.body.classList.add("adm-body");
        const meta = LABELS[key] || LABELS.panel;
        const crumb = `Loglar <span style="opacity:.5">›</span> <strong>${esc(meta.title)}</strong>`;
        const navMap = {
            panel: "logs-panel",
            gifts: "logs-gifts",
            coupons: "logs-coupons",
            publisher: "logs-publisher",
            "credit-purchase": "logs-credit-purchase",
            "credit-spend": "logs-credit-spend"
        };
        const navKey = navMap[key] || "logs-panel";

        let tableHtml = "";
        let isEmpty = true;

        if(key === "panel"){
            const log = typeof getAdminAuditLog === "function" ? getAdminAuditLog() : [];
            isEmpty = log.length === 0;
            if(!isEmpty){
                tableHtml = `
                <div class="adm-table-wrap" style="margin-top:14px">
                    <table class="adm-table">
                        <thead><tr><th>Tarih</th><th>Yetkili</th><th>İşlem</th><th>Detay</th></tr></thead>
                        <tbody>${log.map(row => `
                            <tr>
                                <td>${esc(new Date(row.ts || row.id || 0).toLocaleString("tr-TR"))}</td>
                                <td>${esc(row.actor || "")}</td>
                                <td><b>${esc(row.summary || "")}</b></td>
                                <td style="color:var(--adm-muted);font-size:13px">${esc(row.detail || "")}</td>
                            </tr>`).join("")}</tbody>
                    </table>
                </div>`;
            }
        }else if(key === "gifts"){
            const rows = collectGiftRedeemRows();
            isEmpty = rows.length === 0;
            if(!isEmpty){
                tableHtml = `
                <div class="adm-table-wrap" style="margin-top:14px">
                    <table class="adm-table">
                        <thead><tr><th>Tarih</th><th>Hediye kodu</th><th>Kodu kullanan</th><th>Ödül</th></tr></thead>
                        <tbody>${rows.map(r => `
                            <tr>
                                <td>${esc(r.date)}</td>
                                <td><b>${esc(r.code)}</b></td>
                                <td>${esc(r.toUser)}</td>
                                <td>${esc(r.summary)}</td>
                            </tr>`).join("")}</tbody>
                    </table>
                </div>`;
            }
        }else if(key === "coupons"){
            const coupons = typeof getStoreCoupons === "function" ? getStoreCoupons() : [];
            isEmpty = coupons.length === 0;
            if(!isEmpty){
                tableHtml = `
                <div class="adm-table-wrap" style="margin-top:14px">
                    <table class="adm-table">
                        <thead><tr><th>Kod</th><th>İndirim</th><th>Kullanım</th><th>Limit</th></tr></thead>
                        <tbody>${coupons.map(c => `
                            <tr>
                                <td><b>${esc(c.code || "")}</b></td>
                                <td>${esc(String(c.discountPercent || 0))}%</td>
                                <td>${Number(c.usedCount) || 0}</td>
                                <td>${c.usageLimit ? esc(String(c.usageLimit)) : "—"}</td>
                            </tr>`).join("")}</tbody>
                    </table>
                </div>`;
            }
        }else if(key === "publisher"){
            const pubs = typeof getStorePublishers === "function" ? getStorePublishers() : [];
            isEmpty = pubs.length === 0;
            if(!isEmpty){
                tableHtml = `
                <div class="adm-table-wrap" style="margin-top:14px">
                    <table class="adm-table">
                        <thead><tr><th>Kod</th><th>Rol / not</th></tr></thead>
                        <tbody>${pubs.map(p => `
                            <tr>
                                <td><b>${esc(p.code || "")}</b></td>
                                <td>${esc(p.roleToGive || p.note || "—")}</td>
                            </tr>`).join("")}</tbody>
                    </table>
                </div>`;
            }
        }else if(key === "credit-purchase"){
            const rows = collectCreditRows("purchase");
            isEmpty = rows.length === 0;
            if(!isEmpty){
                tableHtml = `
                <div class="adm-table-wrap" style="margin-top:14px">
                    <table class="adm-table">
                        <thead><tr><th>Tarih</th><th>Kullanıcı</th><th>Miktar</th><th>Not</th></tr></thead>
                        <tbody>${rows.map(r => `
                            <tr>
                                <td>${esc(r.date)}</td>
                                <td>${esc(r.user)}</td>
                                <td><b>+${esc(String(r.amount))}</b></td>
                                <td>${esc(r.note)}</td>
                            </tr>`).join("")}</tbody>
                    </table>
                </div>`;
            }
        }else if(key === "credit-spend"){
            const rows = collectCreditRows("spend");
            isEmpty = rows.length === 0;
            if(!isEmpty){
                tableHtml = `
                <div class="adm-table-wrap" style="margin-top:14px">
                    <table class="adm-table">
                        <thead><tr><th>Tarih</th><th>Kullanıcı</th><th>Miktar</th><th>Not</th></tr></thead>
                        <tbody>${rows.map(r => `
                            <tr>
                                <td>${esc(r.date)}</td>
                                <td>${esc(r.user)}</td>
                                <td><b style="color:var(--adm-red)">-${esc(String(r.amount))}</b></td>
                                <td>${esc(r.note)}</td>
                            </tr>`).join("")}</tbody>
                    </table>
                </div>`;
            }
        }

        const main = `
            <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">${esc(meta.title)}</h1></div>
            ${isEmpty ? emptyBlock(meta) : tableHtml}`;

        layout(main, crumb, navKey);
    }

    window.routeMonsterMcLogs = function(r){
        if(r.path !== "logs"){
            return false;
        }
        const sub = (r.rest && r.rest[0]) || "panel";
        const map = {
            panel: "panel",
            gifts: "gifts",
            coupons: "coupons",
            publisher: "publisher",
            "credit-purchase": "credit-purchase",
            "credit-spend": "credit-spend"
        };
        const key = map[sub] || "panel";
        renderLogPage(key);
        return true;
    };
})();
