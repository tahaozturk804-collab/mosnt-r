/* Başvurular yönetimi — applications:manage */
(function(){
    "use strict";

    const KEY = "monstermc_staff_applications";

    function esc(s){
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function getRows(){
        try{
            const r = JSON.parse(localStorage.getItem(KEY));
            return Array.isArray(r) ? r : [];
        }catch(e){
            return [];
        }
    }

    function saveRows(r){
        localStorage.setItem(KEY, JSON.stringify(r));
    }

    function canManage(){
        const me = getCurrentUser();
        if(!me) return false;
        const u = withUserDefaults(me);
        return userHasPermission(u, "applications:manage") || (u.role || "").toLowerCase() === "kurucu";
    }

    function qs(){
        return new URLSearchParams(location.search);
    }

    function setId(id){
        const url = new URL(location.href);
        url.searchParams.set("id", String(id));
        history.pushState({}, "", url);
        render();
    }

    function clearId(){
        const url = new URL(location.href);
        url.searchParams.delete("id");
        history.pushState({}, "", url);
        render();
    }

    function kindLabel(k){
        return k === "aac" ? "AAC" : "Rehber";
    }

    function pill(status){
        const s = (status || "Beklemede").toLowerCase();
        if(s.includes("onay")) return { cls: "ok", label: "Onaylandı" };
        if(s.includes("red")) return { cls: "no", label: "Reddedildi" };
        return { cls: "wait", label: "Beklemede" };
    }

    function render(){
        const root = document.getElementById("app-root");
        if(!root) return;
        if(!canManage()){
            root.innerHTML = `
                <div class="app-breadcrumb">Anasayfa / <b>Başvurular</b></div>
                <div class="app-card">
                    <div class="app-head"><h1>Başvurular</h1></div>
                    <div class="detail" style="color:#aab3d0">Bu sayfayı görmek için <b>Başvuru Yönetme</b> yetkisi gerekir.</div>
                </div>
            `;
            return;
        }

        const id = qs().get("id");
        if(id) return renderDetail(root, id);
        return renderList(root);
    }

    function renderList(root){
        const rows = getRows().slice().sort((a,b) => Number(b.id||0)-Number(a.id||0));
        const tr = rows.map(r => {
            const p = pill(r.status);
            return `
                <tr>
                    <td>#${r.id}</td>
                    <td>${esc(r.applicant || "-")}</td>
                    <td>${esc(kindLabel(r.kind))}</td>
                    <td>${esc(r.submittedAt || "-")}</td>
                    <td><span class="pill ${p.cls}">${p.label}</span></td>
                    <td>
                        <div class="btnRow">
                            <button type="button" class="mini" data-view="${esc(r.id)}">👁</button>
                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        root.innerHTML = `
            <div class="app-breadcrumb">Anasayfa / <b>Başvurular</b></div>
            <div class="app-card">
                <div class="app-head"><h1>Başvurular</h1></div>
                <div style="overflow:auto">
                    <table class="app-table">
                        <thead><tr><th>ID</th><th>Kullanıcı</th><th>Tür</th><th>Tarih</th><th>Durum</th><th style="text-align:right">İşlem</th></tr></thead>
                        <tbody>${tr || `<tr><td colspan="6" style="padding:26px;color:#aab3d0">Başvuru yok.</td></tr>`}</tbody>
                    </table>
                </div>
            </div>
        `;

        root.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => setId(b.getAttribute("data-view"))));
    }

    function renderDetail(root, id){
        const rows = getRows();
        const r = rows.find(x => String(x.id) === String(id));
        if(!r) return clearId();
        const p = r.payload || {};
        const blocks = Object.keys(p).map(k => `
            <div class="kv">
                <b>${esc(k)}</b>
                <div>${esc(p[k])}</div>
            </div>
        `).join("");
        const st = pill(r.status);

        root.innerHTML = `
            <div class="app-breadcrumb">Anasayfa / <a href="applications.html" style="color:#9db7ff;text-decoration:none">Başvurular</a> / <b>#${r.id}</b></div>
            <div class="app-card">
                <div class="app-head">
                    <h1>Başvuru #${r.id}</h1>
                    <div class="topActions">
                        <span class="pill ${st.cls}">${st.label}</span>
                        <button type="button" class="btn ghost" id="back">← Geri</button>
                        <button type="button" class="btn green" id="ok">Onayla</button>
                        <button type="button" class="btn red" id="no">Reddet</button>
                    </div>
                </div>
                <div class="detail">
                    <div style="color:#9aa3c4;font-size:13px;">${esc(r.applicant || "-")} · ${esc(kindLabel(r.kind))} · ${esc(r.submittedAt || "-")}</div>
                    ${blocks}
                </div>
            </div>
        `;

        root.querySelector("#back")?.addEventListener("click", clearId);
        root.querySelector("#ok")?.addEventListener("click", () => {
            r.status = "Onaylandı";
            saveRows(rows);
            renderDetail(root, id);
        });
        root.querySelector("#no")?.addEventListener("click", () => {
            r.status = "Reddedildi";
            saveRows(rows);
            renderDetail(root, id);
        });
    }

    window.initApplicationsPage = function(){
        render();
        window.addEventListener("popstate", render);
    };
})();

