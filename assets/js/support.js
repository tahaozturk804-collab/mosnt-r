/* Destek (ticket) sistemi — localStorage */
(function(){
    "use strict";

    const TICKETS_KEY = "monstermc_support_tickets";

    function listSupportCategories(){
        if(typeof getSupportCategories === "function"){
            return getSupportCategories();
        }
        return [];
    }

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

    function getTickets(){
        try{
            const t = JSON.parse(localStorage.getItem(TICKETS_KEY));
            return Array.isArray(t) ? t : [];
        }catch(e){
            return [];
        }
    }

    function saveTickets(t){
        localStorage.setItem(TICKETS_KEY, JSON.stringify(t));
    }

    function getMe(){
        const u = getCurrentUser();
        return u ? withUserDefaults(u) : null;
    }

    function isStaffUser(user){
        if(!user) return false;
        const r = (user.role || "").toLowerCase();
        return r === "kurucu" || isRoleStaff(user.role);
    }

    function canManageTicket(user, ticket){
        if(!user || !ticket) return false;
        if(!isStaffUser(user)) return false;
        return supportTicketStaffPerm(user, ticket.categoryId, "view");
    }

    function canReplyTicket(user, ticket){
        if(!user || !ticket) return false;
        if(user.username === ticket.owner) return true;
        if(!isStaffUser(user)) return false;
        return supportTicketStaffPerm(user, ticket.categoryId, "reply");
    }

    function canCloseTicketPerm(user, ticket){
        if(!user || !ticket) return false;
        if(user.username === ticket.owner) return true;
        if(!isStaffUser(user)) return false;
        return supportTicketStaffPerm(user, ticket.categoryId, "close");
    }

    function canDeleteTicketPerm(user, ticket){
        if(!user || !ticket) return false;
        if(!isStaffUser(user)) return false;
        return supportTicketStaffPerm(user, ticket.categoryId, "deleteTicket");
    }

    function canDeleteMessagePerm(user, ticket){
        if(!user || !ticket) return false;
        if(!isStaffUser(user)) return false;
        return supportTicketStaffPerm(user, ticket.categoryId, "deleteMessage");
    }

    function fmtStatus(s){
        if(s === "answered") return { label: "Cevaplandı", cls: "answered" };
        if(s === "closed") return { label: "Kapalı", cls: "closed" };
        return { label: "Açık", cls: "open" };
    }

    function qs(){
        return new URLSearchParams(location.search);
    }

    function setLocationTicket(id){
        const url = new URL(location.href);
        url.searchParams.set("id", String(id));
        history.pushState({}, "", url);
        render();
    }

    function clearLocationTicket(){
        const url = new URL(location.href);
        url.searchParams.delete("id");
        history.pushState({}, "", url);
        render();
    }

    function render(){
        const root = document.getElementById("support-root");
        if(!root) return;

        const id = qs().get("id");
        if(id){
            return renderDetail(root, id);
        }
        return renderList(root);
    }

    function breadcrumb(parts){
        return `Anasayfa <span style="opacity:.55">/</span> <b>Destek</b>${parts ? ` <span style="opacity:.55">/</span> ${parts}` : ""}`;
    }

    function renderList(root){
        const me = getMe();
        const staff = isStaffUser(me);

        const all = getTickets().slice().sort((a,b) => Number(b.updatedAt||0) - Number(a.updatedAt||0));
        const list = staff
            ? all.filter(t => t.owner === me.username || canManageTicket(me, t))
            : all.filter(t => t.owner === me.username);

        const rows = list.map(t => {
            const st = fmtStatus(t.status);
            const mayClose = canCloseTicketPerm(me, t);
            return `
                <tr>
                    <td>#${t.id}</td>
                    <td>${esc(t.title)}</td>
                    <td>${esc(t.categoryName || "")}</td>
                    <td>${esc(t.updatedLabel || "")}</td>
                    <td><span class="sup-badge ${st.cls}">${st.label}</span></td>
                    <td>
                        <div class="sup-actions">
                            <button class="sup-ico" title="Görüntüle" data-view="${t.id}">👁</button>
                            ${mayClose ? `<button class="sup-ico danger" title="Kapat" data-close="${t.id}">✕</button>` : ""}
                        </div>
                    </td>
                </tr>
            `;
        }).join("");

        root.innerHTML = `
            <div class="sup-topbar">
                <div class="sup-breadcrumb">${breadcrumb("Destek Talepleri")}</div>
            </div>
            <section class="sup-card">
                <div class="sup-head">
                    <h1>Destek Talepleri</h1>
                    <button type="button" class="sup-btn" id="sup-open">Destek Aç</button>
                </div>
                <div style="overflow:auto">
                    <table class="sup-table">
                        <thead>
                            <tr>
                                <th>#ID</th>
                                <th>Başlık</th>
                                <th>Kategori</th>
                                <th>Son Güncelleme</th>
                                <th>Durum</th>
                                <th style="text-align:right">İşlem</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rows || `<tr><td colspan="6" style="padding:26px;color:#aab3d0">Henüz destek talebi yok.</td></tr>`}
                        </tbody>
                    </table>
                </div>
            </section>
        `;

        document.getElementById("sup-open")?.addEventListener("click", () => openCreateModal());
        root.querySelectorAll("[data-view]").forEach(btn => btn.addEventListener("click", () => setLocationTicket(btn.getAttribute("data-view"))));
        root.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", () => closeTicket(btn.getAttribute("data-close"))));
    }

    function closeTicket(id){
        const me = getMe();
        const staff = isStaffUser(me);
        const all = getTickets();
        const ix = all.findIndex(t => String(t.id) === String(id));
        if(ix === -1) return;
        const t = all[ix];
        if(!staff && t.owner !== me.username) return;
        if(staff && t.owner !== me.username && !canCloseTicketPerm(me, t)) return;
        t.status = "closed";
        t.updatedAt = Date.now();
        t.updatedLabel = new Date().toLocaleString("tr-TR");
        saveTickets(all);
        render();
    }

    function renderDetail(root, id){
        const me = getMe();
        const staff = isStaffUser(me);
        const all = getTickets();
        const t = all.find(x => String(x.id) === String(id));
        if(!t){
            clearLocationTicket();
            return;
        }

        if(staff && t.owner !== me.username && !canManageTicket(me, t)){
            clearLocationTicket();
            return;
        }

        const st = fmtStatus(t.status);
        const showReply = canReplyTicket(me, t);
        const showClose = canCloseTicketPerm(me, t);
        const quick = typeof getSupportQuickReplies === "function" ? getSupportQuickReplies() : [];
        const quickOpts = quick.length
            ? `<label style="display:block;color:#9aa3c4;font-size:12px;margin-bottom:6px;">Hızlı cevap</label>
               <select id="sup-quick" class="sup-quick-select" style="width:100%;margin-bottom:10px;padding:8px;border-radius:8px;border:1px solid #333;background:#12121a;color:#e9ecff;">
                   <option value="">— Seçin —</option>
                   ${quick.map(q => `<option value="${escAttr(q.body || "")}">${esc(q.title || "Cevap")}</option>`).join("")}
               </select>`
            : "";

        const thread = (t.messages || []).map((m, mi) => {
            const from = m.from || "Bilinmiyor";
            const av = from.slice(0,1).toUpperCase();
            const delBtn = canDeleteMessagePerm(me, t)
                ? `<button type="button" class="sup-ico danger sup-msg-del" title="Mesajı sil" data-mi="${mi}">🗑</button>`
                : "";
            return `
                <div class="msg">
                    <div class="av">${esc(av)}</div>
                    <div class="meta">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                            <div><b>${esc(from)}</b> <small>${esc(m.date || "")}</small></div>
                            ${delBtn}
                        </div>
                        <div class="text">${esc(m.text || "")}</div>
                    </div>
                </div>
            `;
        }).join("");

        root.innerHTML = `
            <div class="sup-topbar">
                <div class="sup-breadcrumb">${breadcrumb("Görüntüle")}</div>
            </div>
            <section class="sup-card">
                <div class="sup-head">
                    <h1>${esc(t.title)}</h1>
                    <div style="display:flex;gap:10px;align-items:center;">
                        <span class="sup-badge ${st.cls}">${st.label}</span>
                        <button type="button" class="sup-btn sup-btn-ghost" id="sup-back">← Geri</button>
                    </div>
                </div>
                <div class="sup-layout">
                    <div>
                        <div class="sup-thread">${thread || `<div style="padding:18px;color:#aab3d0">Mesaj yok.</div>`}</div>
                        ${showReply ? `<div class="sup-reply">
                            ${quickOpts}
                            <label style="display:block;color:#9aa3c4;font-size:12px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px;">Bir yanıt bırakın</label>
                            <textarea id="sup-reply-text" placeholder="Mesajınızı yazın..."></textarea>
                            <div class="row">
                                <button type="button" class="sup-btn" id="sup-send">Gönder</button>
                            </div>
                        </div>` : (staff ? `<p style="color:#8890a8;padding:12px 0">Bu talepte yanıt yazma yetkiniz yok.</p>` : "")}
                    </div>
                    <aside class="sup-side">
                        <h2>Ayrıntılar</h2>
                        <div class="kv"><span>Kategori</span><b>${esc(t.categoryName)}</b></div>
                        <div class="kv"><span>Durum</span><b>${st.label}</b></div>
                        <div class="kv"><span>Tarih</span><b>${esc(t.createdLabel || "")}</b></div>
                        <div class="kv"><span>Son Güncelleme</span><b>${esc(t.updatedLabel || "")}</b></div>
                        ${showClose ? `<div style="margin-top:12px;">
                            <button type="button" class="sup-btn sup-btn-ghost" id="sup-close">Talebi Kapat</button>
                        </div>` : ""}
                    </aside>
                </div>
            </section>
        `;

        document.getElementById("sup-back")?.addEventListener("click", clearLocationTicket);
        document.getElementById("sup-close")?.addEventListener("click", () => closeTicket(id));
        document.getElementById("sup-quick")?.addEventListener("change", e => {
            const v = e.target.value;
            const ta = document.getElementById("sup-reply-text");
            if(ta && v) ta.value = (ta.value ? ta.value + "\n" : "") + v;
            e.target.selectedIndex = 0;
        });
        root.querySelectorAll(".sup-msg-del").forEach(btn => btn.addEventListener("click", () => {
            const mi = Number(btn.getAttribute("data-mi"));
            if(!canDeleteMessagePerm(me, t)) return;
            if(!Array.isArray(t.messages) || mi < 0 || mi >= t.messages.length) return;
            t.messages.splice(mi, 1);
            t.updatedAt = Date.now();
            t.updatedLabel = new Date().toLocaleString("tr-TR");
            saveTickets(all);
            renderDetail(root, id);
        }));
        document.getElementById("sup-send")?.addEventListener("click", () => {
            const text = (document.getElementById("sup-reply-text").value || "").trim();
            if(!text) return;
            if(t.owner !== me.username && !canReplyTicket(me, t)) return;
            const from = me.username;
            t.messages = Array.isArray(t.messages) ? t.messages : [];
            t.messages.push({ from, text, date: new Date().toLocaleString("tr-TR") });
            if(staff && t.owner !== me.username && canReplyTicket(me, t)){
                t.status = "answered";
            }else if(t.status === "closed"){
                t.status = "open";
            }else{
                t.status = "open";
            }
            t.updatedAt = Date.now();
            t.updatedLabel = new Date().toLocaleString("tr-TR");
            saveTickets(all);
            renderDetail(root, id);
        });
    }

    function openCreateModal(){
        const me = getMe();
        if(me && typeof getSupportModuleSettings === "function"){
            const set = getSupportModuleSettings();
            if(!set.maxActiveUnlimited){
                const max = Number(set.maxActive) || 1;
                const openN = getTickets().filter(x => x.owner === me.username && x.status !== "closed").length;
                if(openN >= max){
                    alert(`En fazla ${max} açık destek talebiniz olabilir.`);
                    return;
                }
            }
        }

        const mask = document.createElement("div");
        mask.className = "sup-modal-mask";

        const catList = listSupportCategories();
        const cats = catList.map(c => `
            <button type="button" class="cat-btn" data-cat="${esc(c.id)}">
                ${esc(c.name)}
                <small>Bu kategoriye yönlendirilecek</small>
            </button>
        `).join("");

        mask.innerHTML = `
            <div class="sup-modal" role="dialog" aria-modal="true">
                <div class="mhead">
                    <h3>Destek Aç</h3>
                    <button type="button" class="sup-close" aria-label="Kapat" data-x>✕</button>
                </div>
                <div class="mbody">
                    <div class="sup-field">
                        <label>Başlık</label>
                        <input id="sup-new-title" type="text" placeholder="Örn. Hesabım kilitlendi">
                    </div>
                    <div class="sup-field" style="margin-top:14px;">
                        <label>Kategori Seç</label>
                        <div class="cat-grid" id="sup-cat-grid">${cats}</div>
                    </div>
                    <div class="sup-field" style="margin-top:14px;">
                        <label>Mesaj</label>
                        <textarea id="sup-new-msg" placeholder="Sorununuzu detaylı yazın..."></textarea>
                    </div>
                </div>
                <div class="mfoot">
                    <button type="button" class="sup-btn sup-btn-ghost" data-cancel>İptal</button>
                    <button type="button" class="sup-btn" id="sup-create">Oluştur</button>
                </div>
            </div>
        `;

        document.body.appendChild(mask);
        const close = () => mask.remove();
        mask.addEventListener("mousedown", (e) => { if(e.target === mask) close(); });
        mask.querySelector("[data-x]")?.addEventListener("click", close);
        mask.querySelector("[data-cancel]")?.addEventListener("click", close);

        let selected = null;
        mask.querySelectorAll("[data-cat]").forEach(btn => btn.addEventListener("click", () => {
            selected = btn.getAttribute("data-cat");
            mask.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
        }));

        mask.querySelector("#sup-create")?.addEventListener("click", () => {
            const me2 = getMe();
            const title = (mask.querySelector("#sup-new-title").value || "").trim();
            const msg = (mask.querySelector("#sup-new-msg").value || "").trim();
            if(!title || !selected || !msg) return;
            const cat = listSupportCategories().find(c => c.id === selected);
            const now = Date.now();
            const ticket = {
                id: now,
                title,
                categoryId: selected,
                categoryName: cat ? cat.name : selected,
                status: "open",
                owner: me2.username,
                createdAt: now,
                updatedAt: now,
                createdLabel: new Date(now).toLocaleString("tr-TR"),
                updatedLabel: new Date(now).toLocaleString("tr-TR"),
                messages: [
                    { from: me.username, text: msg, date: new Date().toLocaleString("tr-TR") }
                ]
            };
            const all = getTickets();
            all.push(ticket);
            saveTickets(all);
            close();
            setLocationTicket(ticket.id);
        });

        mask.querySelector("#sup-new-title")?.focus();
    }

    window.initSupportPage = function(){
        render();
        window.addEventListener("popstate", render);
    };
})();

