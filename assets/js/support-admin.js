/* Destek modülü — yönetim paneli (#/support/...) */
(function(){
    "use strict";

    const st = {
        ticketQ: "",
        ticketCat: "",
        ticketStatus: "",
        catListQ: ""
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

    function toast(msg, err){
        if(window.__admShowAdminToast) window.__admShowAdminToast(msg, err ? "error" : "ok");
    }

    function layout(main, breadcrumb, title, navRoute){
        const shell = window.__admLayoutShell;
        if(!shell) return;
        document.getElementById("admin-root").innerHTML = shell(main, breadcrumb, title, "support");
        if(window.__admNavActive) window.__admNavActive(navRoute || "");
        if(window.__admAttachShellHandlers) window.__admAttachShellHandlers();
        if(window.__admSetRail) window.__admSetRail(navRoute || "support-tickets");
    }

    function setHash(path){
        location.hash = "#/" + path;
    }

    function ticketStatusTr(s){
        if(s === "answered") return "Cevaplandı";
        if(s === "closed") return "Kapalı";
        return "Açık";
    }

    function slugId(name){
        const base = name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9ğüşöçıİ_-]/gi, "");
        return base || ("cat-" + Date.now());
    }

    function permTableHtml(cat){
        const roles = getRoles();
        const keys = [
            { k: "view", label: "Kategoriyi görüntüleyebilir" },
            { k: "reply", label: "Taleplere yanıt verebilir" },
            { k: "close", label: "Talepleri kapatabilir" },
            { k: "deleteTicket", label: "Talepleri silebilir" },
            { k: "deleteMessage", label: "Mesajları silebilir" }
        ];
        const head = `<tr><th>Rol</th>${keys.map(x => `<th>${esc(x.label)}</th>`).join("")}</tr>`;
        const body = roles.filter(r => r.id !== "kurucu").map(r => {
            const row = cat.rolePermissions && cat.rolePermissions[r.id] ? cat.rolePermissions[r.id] : {};
            const cells = keys.map(x => {
                const on = !!row[x.k];
                return `<td><div class="switch ${on ? "on" : ""}" data-rid="${escAttr(r.id)}" data-pk="${escAttr(x.k)}" role="switch"></div></td>`;
            }).join("");
            return `<tr><td><b>${esc(r.name)}</b></td>${cells}</tr>`;
        }).join("");
        return `<p style="font-size:12px;color:#8890a8;margin:0 0 8px">Kurucu rolü tüm destek kategorilerinde her zaman tam yetkilidir.</p>
            <table class="adm-table" style="margin-top:4px;font-size:13px"><thead>${head}</thead><tbody>${body}</tbody></table>`;
    }

    function bindPermSwitches(root, catRef){
        root.querySelectorAll(".switch[data-rid]").forEach(sw => {
            sw.addEventListener("click", () => {
                sw.classList.toggle("on");
                const rid = sw.getAttribute("data-rid");
                const pk = sw.getAttribute("data-pk");
                if(!catRef.rolePermissions) catRef.rolePermissions = {};
                if(!catRef.rolePermissions[rid]) catRef.rolePermissions[rid] = {};
                catRef.rolePermissions[rid][pk] = sw.classList.contains("on");
            });
        });
    }

    function renderTickets(){
        document.body.classList.add("adm-body");
        const tickets = getSupportTicketsRaw().slice().sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
        const cats = getSupportCategories();
        const catOpts = `<option value="">${esc("Tüm kategoriler")}</option>` +
            cats.map(c => `<option value="${escAttr(c.id)}" ${st.ticketCat === c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("");
        const stOpts = ["", "open", "answered", "closed"].map(v => {
            const lab = v === "" ? "Tüm durumlar" : ticketStatusTr(v);
            return `<option value="${escAttr(v)}" ${st.ticketStatus === v ? "selected" : ""}>${esc(lab)}</option>`;
        }).join("");

        const filtered = tickets.filter(t => {
            if(st.ticketCat && String(t.categoryId) !== st.ticketCat) return false;
            if(st.ticketStatus && String(t.status || "open") !== st.ticketStatus) return false;
            if(st.ticketQ){
                const q = st.ticketQ.toLowerCase();
                const blob = `${t.title} ${t.owner} ${t.id} ${t.categoryName || ""}`.toLowerCase();
                if(!blob.includes(q)) return false;
            }
            return true;
        });

        const rows = filtered.map(t => {
            const stl = t.status || "open";
            const badge = stl === "closed" ? "adm-tag" : stl === "answered" ? "adm-tag" : "adm-tag";
            const col = stl === "closed" ? "#ef4444" : "#2f7fff";
            const viewUrl = "support.html?id=" + encodeURIComponent(String(t.id));
            return `<tr>
                <td><b>${esc(t.title)}</b><div style="font-size:12px;color:#8890a8">#${t.id}</div></td>
                <td>${esc(t.owner)} <small style="opacity:.7">@${esc(String(t.owner).toLowerCase())}</small></td>
                <td>${esc(t.categoryName || "—")}</td>
                <td><span class="${badge}" style="border-color:${col};color:${col}">${esc(ticketStatusTr(stl))}</span></td>
                <td>${esc(t.updatedLabel || "")}</td>
                <td style="text-align:right;white-space:nowrap">
                    <a class="adm-mini" style="text-decoration:none;display:inline-block" href="${escAttr(viewUrl)}" target="_blank" rel="noopener" title="Görüntüle">👁</a>
                </td>
            </tr>`;
        }).join("");

        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">Destek Talepleri</h1>
            </div>
            <div class="adm-search">
                <label>Destek talepleri için arama</label>
                <div class="adm-input-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                    <input class="adm-input" id="sup-adm-q" placeholder="Ara..." value="${escAttr(st.ticketQ)}">
                </div>
                <div style="display:flex;gap:12px;margin-top:12px;flex-wrap:wrap">
                    <div style="min-width:160px;flex:1">
                        <label style="font-size:12px;color:#8890a8">Kategori</label>
                        <select class="adm-input" id="sup-adm-cat">${catOpts}</select>
                    </div>
                    <div style="min-width:160px;flex:1">
                        <label style="font-size:12px;color:#8890a8">Durum</label>
                        <select class="adm-input" id="sup-adm-st">${stOpts}</select>
                    </div>
                </div>
            </div>
            <div class="adm-table-wrap" style="margin-top:14px">
                <table class="adm-table">
                    <thead><tr><th>Başlık / ID</th><th>Kullanıcı</th><th>Kategori</th><th>Durum</th><th>Tarih</th><th></th></tr></thead>
                    <tbody>${rows || `<tr><td colspan="6"><div class="adm-empty">Kayıt yok.</div></td></tr>`}</tbody>
                </table>
            </div>`;

        layout(body, `<svg width="14" height="14" stroke="currentColor" fill="none"><path d="M3 11l7-8 7 8"/><path d="M5 11v10h12V11"/></svg> <span style="opacity:.5">›</span> Destek <span style="opacity:.5">›</span> <strong>Talepler</strong>`, "Destek", "support-tickets");

        document.getElementById("sup-adm-q")?.addEventListener("input", e => {
            st.ticketQ = e.target.value;
            renderTickets();
        });
        document.getElementById("sup-adm-cat")?.addEventListener("change", e => {
            st.ticketCat = e.target.value;
            renderTickets();
        });
        document.getElementById("sup-adm-st")?.addEventListener("change", e => {
            st.ticketStatus = e.target.value;
            renderTickets();
        });
    }

    function renderCategoriesList(){
        document.body.classList.add("adm-body");
        const cats = getSupportCategories();
        const q = st.catListQ;
        const ql = q.trim().toLowerCase();
        const list = !ql ? cats : cats.filter(c => (c.name + c.id).toLowerCase().includes(ql));
        const rows = list.map(c => `
            <tr>
                <td><b>${esc(c.name)}</b><div style="font-size:12px;color:#8890a8">#${esc(c.id)}</div></td>
                <td style="text-align:right;white-space:nowrap">
                    <button type="button" class="adm-mini green" data-ce="${escAttr(c.id)}">✎</button>
                    <button type="button" class="adm-mini red" data-cd="${escAttr(c.id)}">🗑</button>
                </td>
            </tr>`).join("");

        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">Destek Kategorileri</h1>
                <button type="button" class="adm-btn adm-btn-primary" id="sup-cat-new">Yeni Ekle</button>
            </div>
            <div class="adm-search">
                <label>Destek kategorileri için arama</label>
                <div class="adm-input-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                    <input class="adm-input" id="sup-cat-q" placeholder="Ara..." value="${escAttr(q)}">
                </div>
            </div>
            <div class="adm-table-wrap" style="margin-top:14px">
                <table class="adm-table"><thead><tr><th>Ad / ID</th><th></th></tr></thead>
                <tbody>${rows || `<tr><td colspan="2"><div class="adm-empty">Kategori yok.</div></td></tr>`}</tbody></table>
            </div>`;

        layout(body, `Destek <span style="opacity:.5">›</span> <strong>Kategoriler</strong>`, "Kategoriler", "support-categories");

        document.getElementById("sup-cat-new")?.addEventListener("click", () => setHash("support/categories/new"));
        document.getElementById("sup-cat-q")?.addEventListener("input", e => {
            st.catListQ = e.target.value;
            renderCategoriesList();
        });
        document.querySelectorAll("[data-ce]").forEach(b => b.addEventListener("click", () => setHash("support/categories/edit/" + encodeURIComponent(b.getAttribute("data-ce")))));
        document.querySelectorAll("[data-cd]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-cd");
            if(!confirm("Kategori silinsin mi? İlgili eski taleplerde kategori adı görünmeye devam edebilir.")) return;
            saveSupportCategories(getSupportCategories().filter(c => c.id !== id));
            toast("Silindi.");
            renderCategoriesList();
        }));
    }

    function renderCategoryForm(editId){
        document.body.classList.add("adm-body");
        const existing = editId ? getSupportCategories().find(c => c.id === editId) : null;
        const cat = existing ? JSON.parse(JSON.stringify(existing)) : {
            id: "",
            name: "",
            rolePermissions: {}
        };
        getRoles().filter(r => r.id !== "kurucu").forEach(r => {
            if(!cat.rolePermissions[r.id]){
                cat.rolePermissions[r.id] = { view: true, reply: true, close: true, deleteTicket: true, deleteMessage: true };
            }
        });

        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">${existing ? "Kategori Düzenle" : "Kategori Oluştur"}</h1>
                <button type="button" class="adm-btn adm-btn-ghost" id="sup-cat-back">Geri</button>
            </div>
            <section class="adm-card adm-form" style="max-width:920px">
                <label>Ad</label>
                <input class="adm-input" id="sup-cat-name" value="${escAttr(existing ? existing.name : "")}" placeholder="Örn. Game">
                <p style="color:#8890a8;font-size:13px;margin:12px 0 4px">İzinler — her rol için bu kategorideki destek yetkileri (paneldeki <b>rol oluşturma</b> ekranından kaldırıldı).</p>
                <div id="sup-perm-host">${permTableHtml(cat)}</div>
                <div style="text-align:right;margin-top:18px">
                    <button type="button" class="adm-btn adm-btn-green" id="sup-cat-save">${existing ? "Kaydet" : "Oluştur"}</button>
                </div>
            </section>`;

        layout(body, `Destek <span style="opacity:.5">›</span> Kategoriler <span style="opacity:.5">›</span> <strong>${existing ? "Düzenle" : "Ekle"}</strong>`, "Kategori", "support-categories");

        const host = document.getElementById("sup-perm-host");
        bindPermSwitches(host, cat);

        document.getElementById("sup-cat-back")?.addEventListener("click", () => setHash("support/categories"));
        document.getElementById("sup-cat-save")?.addEventListener("click", () => {
            const name = (document.getElementById("sup-cat-name").value || "").trim();
            if(!name){
                toast("Ad girin.", true);
                return;
            }
            let list = getSupportCategories().map(x => JSON.parse(JSON.stringify(x)));
            if(existing){
                const ix = list.findIndex(x => x.id === editId);
                if(ix === -1) return;
                list[ix].name = name;
                list[ix].rolePermissions = cat.rolePermissions;
            }else{
                const id = slugId(name);
                if(list.some(x => x.id === id)){
                    toast("Bu ada çok yakın bir kimlik var; adı biraz değiştirin.", true);
                    return;
                }
                cat.id = id;
                cat.name = name;
                list.push(cat);
            }
            saveSupportCategories(list);
            toast("Kaydedildi.");
            setHash("support/categories");
        });
    }

    function renderQuickReplies(){
        document.body.classList.add("adm-body");
        const list = getSupportQuickReplies();
        const rows = list.map(q => `
            <tr>
                <td><b>${esc(q.title || "")}</b><div style="font-size:12px;color:#8890a8;max-width:480px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(q.body || "")}</div></td>
                <td style="text-align:right"><button type="button" class="adm-mini red" data-qx="${escAttr(String(q.id))}">🗑</button></td>
            </tr>`).join("");

        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">Hızlı Cevaplar</h1>
            </div>
            <section class="adm-card adm-form" style="max-width:720px;margin-bottom:16px">
                <label>Başlık</label>
                <input class="adm-input" id="sq-t" placeholder="Kısa ad">
                <label>Metin</label>
                <textarea class="adm-input" id="sq-b" rows="3" placeholder="Yanıt metni"></textarea>
                <div style="text-align:right;margin-top:12px"><button type="button" class="adm-btn adm-btn-primary" id="sq-add">Ekle</button></div>
            </section>
            <div class="adm-table-wrap">
                <table class="adm-table"><thead><tr><th>Cevap</th><th></th></tr></thead>
                <tbody>${rows || `<tr><td colspan="2"><div class="adm-empty">Henüz yok.</div></td></tr>`}</tbody></table>
            </div>`;

        layout(body, `Destek <span style="opacity:.5">›</span> <strong>Hızlı Cevaplar</strong>`, "Hızlı cevaplar", "support-quick");

        document.getElementById("sq-add")?.addEventListener("click", () => {
            const title = (document.getElementById("sq-t").value || "").trim();
            const bodyT = (document.getElementById("sq-b").value || "").trim();
            if(!title || !bodyT){
                toast("Başlık ve metin gerekli.", true);
                return;
            }
            const next = getSupportQuickReplies().concat({ id: Date.now(), title, body: bodyT });
            saveSupportQuickReplies(next);
            toast("Eklendi.");
            renderQuickReplies();
        });
        document.querySelectorAll("[data-qx]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-qx");
            saveSupportQuickReplies(getSupportQuickReplies().filter(x => String(x.id) !== id));
            toast("Silindi.");
            renderQuickReplies();
        }));
    }

    function supportSettingsSectionHtml(){
        const s = getSupportModuleSettings();
        const unlim = !!s.maxActiveUnlimited;
        return `
            <section class="adm-card adm-form hub-set-sup" id="settings-support-block" style="max-width:920px">
                <h2 class="adm-title" style="margin:0 0 16px;font-size:1.25rem">Destek ayarları</h2>
                <label>İzin verilen maksimum aktif destek talebi (oyuncu başına)</label>
                <div class="toggle-row" style="margin-bottom:10px">
                    <span>Sınırsız</span>
                    <div class="switch ${unlim ? "on" : ""}" id="sup-set-unlim" role="switch"></div>
                </div>
                <input class="adm-input" type="number" min="1" step="1" id="sup-set-max" value="${escAttr(String(s.maxActive || 3))}" style="display:${unlim ? "none" : "block"}">

                <label style="margin-top:16px">Destek mesaj şablonu (oyuncuya gösterim / e-posta gövdesi için)</label>
                <textarea class="adm-input" rows="6" id="sup-set-tpl">${esc(s.messageTemplate || "")}</textarea>
                <p class="muted" style="font-size:12px;color:#8890a8">Değişkenler: %message%, %username%, %servername%, %serverip%</p>

                <div class="toggle-row" style="margin-top:14px">
                    <span>Oyuncuya talep cevaplandığında e-posta gönder</span>
                    <div class="switch ${s.emailOnReply ? "on" : ""}" id="sup-set-mail" role="switch"></div>
                </div>
                <p style="font-size:12px;color:#8890a8">Ön yüzde SMTP yapılandırması yoksa bu seçenek yalnızca tercihi saklar.</p>

                <div style="text-align:right;margin-top:18px">
                    <button type="button" class="adm-btn adm-btn-green" id="sup-set-sv">Değişiklikleri Kaydet</button>
                </div>
            </section>`;
    }

    function bindSupportSettingsSection(root, onSaved){
        const scope = root && root.querySelector ? root : document;
        const un = scope.querySelector("#sup-set-unlim");
        const mx = scope.querySelector("#sup-set-max");
        if(!un || !mx) return;
        un.addEventListener("click", () => {
            un.classList.toggle("on");
            mx.style.display = un.classList.contains("on") ? "none" : "block";
        });
        scope.querySelector("#sup-set-mail")?.addEventListener("click", function(){
            this.classList.toggle("on");
        });
        scope.querySelector("#sup-set-sv")?.addEventListener("click", () => {
            saveSupportModuleSettings({
                messageTemplate: (scope.querySelector("#sup-set-tpl").value || "").trim(),
                emailOnReply: scope.querySelector("#sup-set-mail").classList.contains("on"),
                maxActiveUnlimited: scope.querySelector("#sup-set-unlim").classList.contains("on"),
                maxActive: Number(scope.querySelector("#sup-set-max").value) || 3
            });
            toast("Destek ayarları kaydedildi.");
            if(onSaved) onSaved();
        });
    }

    function renderSupportSettingsPage(){
        document.body.classList.add("adm-body");
        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">Destek Ayarları</h1>
            </div>
            ${supportSettingsSectionHtml()}`;

        layout(body, `Ayarlar <span style="opacity:.5">›</span> <strong>Destek</strong>`, "Destek ayarları", "support-settings");

        bindSupportSettingsSection(document, () => renderSupportSettingsPage());
    }

    window.monsterMcSupportSettingsSection = {
        html: supportSettingsSectionHtml,
        bind: bindSupportSettingsSection
    };

    window.routeMonsterMcSupport = function(r){
        if(r.path !== "support"){
            return false;
        }
        const rest = r.rest || [];
        const a = rest[0] || "tickets";

        if(a === "tickets"){
            renderTickets();
            return true;
        }
        if(a === "categories"){
            if(rest[1] === "new"){
                renderCategoryForm(null);
                return true;
            }
            if(rest[1] === "edit" && rest[2]){
                renderCategoryForm(decodeURIComponent(rest[2]));
                return true;
            }
            renderCategoriesList();
            return true;
        }
        if(a === "quick-replies"){
            renderQuickReplies();
            return true;
        }
        if(a === "settings"){
            location.hash = "#/settings/support";
            return true;
        }
        renderTickets();
        return true;
    };
})();
