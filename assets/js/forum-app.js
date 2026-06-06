/* Yetkili başvuru formları — Rehber / AAC */
(function(){
    "use strict";

    const STORAGE_KEY = "monstermc_staff_applications";

    const F_REHBER = [
        { key: "isim", label: "İsim", type: "text", rows: 1, req: true },
        { key: "oyunIsmi", label: "Oyun İsmi", type: "text", rows: 1, req: true },
        { key: "discordNick", label: "Discord Nick", type: "text", rows: 1, req: true },
        { key: "yas", label: "Yaş", type: "text", rows: 1, req: true, hint: "Sayı veya yaş aralığı yazabilirsin." },
        { key: "nedenMonsterMc", label: "Neden MonsterMC", type: "textarea", rows: 4, req: true },
        { key: "rolBilgisi", label: "Seçtiğin Rol Hakkında Ne Biliyorsun", type: "textarea", rows: 4, req: true },
        { key: "telefon", label: "Telefon Numaranız", type: "tel", rows: 1, req: true },
        { key: "ekNot", label: "Eklemek İstediğiniz Bir Şey Var mı?", type: "textarea", rows: 3, req: false }
    ];

    const F_AAC = [
        { key: "isim", label: "İsim", type: "text", rows: 1, req: true },
        { key: "oyunIsmi", label: "Oyun İsmi", type: "text", rows: 1, req: true },
        { key: "discordNick", label: "Discord Nick", type: "text", rows: 1, req: true },
        { key: "yas", label: "Yaş", type: "text", rows: 1, req: true, hint: "Sayı veya yaş aralığı yazabilirsin." },
        { key: "nedenMonsterMc", label: "Neden MonsterMC", type: "textarea", rows: 4, req: true },
        { key: "rolBilgisi", label: "Seçtiğin Rol Hakkında Ne Biliyorsun", type: "textarea", rows: 4, req: true },
        { key: "kontNasil", label: "Kont Nasıl Alınır", type: "textarea", rows: 4, req: true },
        { key: "kontUygulamalari", label: "Kont Alma Uygulamaları Nelerdir", type: "textarea", rows: 4, req: true },
        { key: "telefon", label: "Telefon Numaranız", type: "tel", rows: 1, req: true },
        { key: "ekNot", label: "Eklemek İstediğiniz Bir Şey Var mı?", type: "textarea", rows: 3, req: false }
    ];

    function esc(s){
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function saveApplication(kind, payload){
        let list = [];
        try{
            list = JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
        }catch(e){
            list = [];
        }
        const row = {
            id: Date.now(),
            kind,
            payload,
            submittedAt: new Date().toLocaleString("tr-TR"),
            applicant: null
        };
        try{
            if(typeof getCurrentUser === "function"){
                const u = getCurrentUser();
                if(u && u.username) row.applicant = u.username;
            }
        }catch(e){}
        list.push(row);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    }

    function getApplications(){
        try{
            const rows = JSON.parse(localStorage.getItem(STORAGE_KEY));
            return Array.isArray(rows) ? rows : [];
        }catch(e){
            return [];
        }
    }

    function statusPill(status){
        const s = String(status || "Beklemede").toLowerCase();
        if(s.includes("onay")) return { cls: "ok", label: "Onaylandı" };
        if(s.includes("red")) return { cls: "no", label: "Reddedildi" };
        return { cls: "wait", label: "Beklemede" };
    }

    function kindLabel(kind){
        return kind === "aac" ? "AAC" : "Rehber";
    }

    function renderMyApplications(){
        const tbody = document.getElementById("forum-app-rows");
        if(!tbody) return;

        let me = null;
        try{
            me = (typeof getCurrentUser === "function") ? getCurrentUser() : null;
        }catch(e){
            me = null;
        }
        if(!me || !me.username){
            tbody.innerHTML = `<tr><td colspan="5"><div class="fl-empty">Başvurularını görmek için giriş yapmalısın.</div></td></tr>`;
            return;
        }
        const username = me.username;
        const rows = getApplications()
            .filter(r => r && r.applicant === username)
            .sort((a,b) => Number(b.id||0) - Number(a.id||0));

        if(rows.length === 0){
            tbody.innerHTML = `<tr><td colspan="5"><div class="fl-empty">Henüz başvurun yok. “Başvuru Yap” ile yeni başvuru oluşturabilirsin.</div></td></tr>`;
            return;
        }

        tbody.innerHTML = rows.map(r => {
            const p = statusPill(r.status);
            return `
                <tr>
                    <td>#${r.id}</td>
                    <td>${esc(kindLabel(r.kind))}</td>
                    <td>${esc(r.submittedAt || "-")}</td>
                    <td><span class="fl-pill ${p.cls}">${p.label}</span></td>
                    <td style="text-align:right"><button type="button" class="fl-mini" data-view="${esc(r.id)}">👁</button></td>
                </tr>
            `;
        }).join("");

        tbody.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-view");
            const row = rows.find(x => String(x.id) === String(id));
            if(!row) return;
            const payload = row.payload || {};
            const lines = Object.keys(payload).map(k => `${k}: ${payload[k]}`).join("\n");
            const overlay = document.getElementById("forum-success");
            const box = overlay ? overlay.querySelector(".success-box") : null;
            if(!overlay || !box) return;
            overlay.classList.add("show");
            const title = box.querySelector("h3");
            const p = box.querySelector("p");
            if(title) title.textContent = `Başvuru #${row.id}`;
            if(p) p.textContent = lines || "Detay yok.";
        }));
    }

    function renderFields(kind){
        const fields = kind === "rehber" ? F_REHBER : F_AAC;
        return fields.map(f => {
            const id = `ff-${kind}-${f.key}`;
            const input = f.type === "textarea"
                ? `<textarea id="${id}" name="${esc(f.key)}" rows="${f.rows}" placeholder="Buraya yazın…"></textarea>`
                : `<input id="${id}" type="${f.type}" name="${esc(f.key)}" autocomplete="on" placeholder="Yanıtınız">`;
            const hint = f.hint ? `<p class="hint">${esc(f.hint)}</p>` : "";
            return `
                <div class="f-field" data-key="${esc(f.key)}">
                    <label for="${id}">${esc(f.label)}</label>
                    ${hint}
                    ${input}
                    <p class="f-err">Bu alan zorunlu.</p>
                </div>`;
        }).join("");
    }

    function showForm(kind){
        const wrap = document.getElementById("forum-form-wrap");
        const title = document.getElementById("forum-form-title");
        const host = document.getElementById("forum-form-fields");
        const cards = document.querySelectorAll(".choice-card");
        cards.forEach(c => c.classList.toggle("active", c.getAttribute("data-kind") === kind));

        if(kind === "rehber"){
            title.textContent = "Rehber Başvurusu";
        }else{
            title.textContent = "AAC Başvurusu";
        }

        host.innerHTML = renderFields(kind);
        host.setAttribute("data-active-kind", kind);
        wrap.classList.add("show");
        wrap.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function validate(kind){
        const fields = kind === "rehber" ? F_REHBER : F_AAC;
        let ok = true;
        fields.forEach(f => {
            const id = `ff-${kind}-${f.key}`;
            const el = document.getElementById(id);
            const wrap = el && el.closest(".f-field");
            if(!el || !wrap) return;
            wrap.classList.remove("has-error");
            const v = (el.value || "").trim();
            if(f.req && !v){
                wrap.classList.add("has-error");
                ok = false;
            }
        });
        return ok;
    }

    function collect(kind){
        const fields = kind === "rehber" ? F_REHBER : F_AAC;
        const out = {};
        fields.forEach(f => {
            const el = document.getElementById(`ff-${kind}-${f.key}`);
            if(el) out[f.key] = (el.value || "").trim();
        });
        return out;
    }

    function showSuccess(){
        document.getElementById("forum-success").classList.add("show");
    }

    function hideSuccess(){
        document.getElementById("forum-success").classList.remove("show");
    }

    window.initForumApp = function(){
        // İlk giriş: seçim ekranını gizle, listeyi göster
        const grid = document.getElementById("choice-grid");
        if(grid) grid.style.display = "none";

        document.getElementById("forum-open-new")?.addEventListener("click", () => {
            if(grid) grid.style.display = "";
            if(grid) grid.scrollIntoView({ behavior: "smooth", block: "start" });
        });

        document.querySelectorAll(".choice-card").forEach(btn => {
            btn.addEventListener("click", () => {
                const k = btn.getAttribute("data-kind");
                if(k) showForm(k);
            });
        });

        document.getElementById("forum-btn-back")?.addEventListener("click", () => {
            document.getElementById("forum-form-wrap").classList.remove("show");
            document.querySelectorAll(".choice-card").forEach(c => c.classList.remove("active"));
            if(grid) grid.style.display = "none";
        });

        document.getElementById("forum-form-el")?.addEventListener("submit", ev => {
            ev.preventDefault();
            const host = document.getElementById("forum-form-fields");
            const kind = host.getAttribute("data-active-kind");
            if(!kind) return;
            if(!validate(kind)) return;
            const payload = collect(kind);
            saveApplication(kind, payload);
            showSuccess();
        });

        document.getElementById("forum-success-close")?.addEventListener("click", () => {
            hideSuccess();
            document.getElementById("forum-form-wrap").classList.remove("show");
            document.querySelectorAll(".choice-card").forEach(c => c.classList.remove("active"));
            const ff = document.getElementById("forum-form-fields");
            if(ff) ff.innerHTML = "";
            const form = document.getElementById("forum-form-el");
            if(form) form.reset();
            if(grid) grid.style.display = "none";
            renderMyApplications();
        });

        renderMyApplications();
    };
})();
