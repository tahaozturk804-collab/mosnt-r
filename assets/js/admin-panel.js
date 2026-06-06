(function(){
    "use strict";

    const PAGE_SIZE = 8;

    const state = {
        usersPage: 1,
        usersQuery: "",
        staffPage: 1,
        staffQuery: "",
        rolesQuery: "",
        openMenuUser: null,
        pendingOpenBlock: false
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

    function loadSupportTicketsSnapshot(){
        try{
            const t = JSON.parse(localStorage.getItem("monstermc_support_tickets"));
            return Array.isArray(t) ? t : [];
        }catch(e){
            return [];
        }
    }

    function ticketStatusLabel(status){
        if(status === "answered") return "Cevaplandı";
        if(status === "closed") return "Kapalı";
        return "Açık";
    }

    function showAdminToast(msg, kind){
        let host = document.getElementById("adm-toast-host");
        if(!host){
            host = document.createElement("div");
            host.id = "adm-toast-host";
            document.body.appendChild(host);
        }
        const el = document.createElement("div");
        const k = kind === "error" ? "error" : "ok";
        el.className = "adm-toast adm-toast-" + k;
        el.textContent = msg;
        host.appendChild(el);
        requestAnimationFrame(() => el.classList.add("adm-toast-visible"));
        window.setTimeout(() => {
            el.classList.remove("adm-toast-visible");
            window.setTimeout(() => el.remove(), 240);
        }, 3800);
    }

    function setModalFeedback(modalRoot, msg, kind){
        const el = modalRoot.querySelector(".adm-form-feedback");
        if(!el) return;
        el.className = "adm-form-feedback";
        if(!msg){
            return;
        }
        el.classList.add(kind === "ok" ? "ok" : "err", "show");
        el.textContent = msg;
    }

    function bindModalBackdropClose(mask){
        mask.addEventListener("mousedown", ev => {
            if(ev.target === mask){
                mask.remove();
            }
        });
    }

    function openBlockUserModal(prefillUsername, done){
        const mask = document.createElement("div");
        mask.className = "adm-modal-mask";
        const pre = esc(prefillUsername || "");
        mask.innerHTML = `
            <div class="adm-modal adm-modal-wide" role="dialog" aria-modal="true" aria-labelledby="adm-block-title">
                <h3 id="adm-block-title">Kullanıcıyı engelle</h3>
                <p class="adm-modal-hint">Tarayıcı penceresi açılmaz; bilgileri burada girin. Kullanıcı giriş yaptığında yasak ekranına yönlendirilir.</p>
                <p class="adm-form-feedback" aria-live="polite"></p>
                <div class="adm-form">
                    <label>Kullanıcı adı</label>
                    <input id="adm-block-user" type="text" autocomplete="off" value="${pre}">
                    <label>İç not (isteğe bağlı)</label>
                    <input id="adm-block-note" type="text" placeholder="Sadece kayıtlar için — kullanıcıya gösterilmez">
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
                    <button type="button" class="adm-btn adm-btn-ghost" data-close>Vazgeç</button>
                    <button type="button" class="adm-btn adm-btn-red" data-save>Engeli uygula</button>
                </div>
            </div>`;
        document.body.appendChild(mask);
        const inner = mask.querySelector(".adm-modal");
        bindModalBackdropClose(mask);
        const close = () => mask.remove();
        mask.querySelector("[data-close]").addEventListener("click", close);
        mask.querySelector("[data-save]").addEventListener("click", () => {
            const u = (mask.querySelector("#adm-block-user").value || "").trim();
            const note = (mask.querySelector("#adm-block-note").value || "").trim();
            setModalFeedback(inner, "");
            if(!u){
                setModalFeedback(inner, "Kullanıcı adı yazın.", "err");
                return;
            }
            const r = adminBlockUser(u, note);
            if(!r.ok){
                setModalFeedback(inner, r.error || "İşlem başarısız.", "err");
                return;
            }
            showAdminToast(`${u} engellendi.`, "ok");
            close();
            if(done) done();
        });
        window.setTimeout(() => mask.querySelector("#adm-block-user").focus(), 30);
    }

    function openChestSendModal(username, done){
        const mask = document.createElement("div");
        mask.className = "adm-modal-mask";
        mask.innerHTML = `
            <div class="adm-modal adm-modal-wide" role="dialog" aria-modal="true">
                <h3>Sandığa eşya gönder</h3>
                <p class="adm-modal-hint">Hedef kullanıcı: <b>${esc(username)}</b></p>
                <p class="adm-form-feedback"></p>
                <div class="adm-form">
                    <label>Eşya adı</label>
                    <input id="adm-chest-name" type="text" placeholder="Örn. VIP sıralama">
                    <label>Abonelik günü (boşsa tek seferlik)</label>
                    <input id="adm-chest-days" type="number" min="0" step="1" placeholder="Örn. 30 — boş bırakabilirsiniz">
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
                    <button type="button" class="adm-btn adm-btn-ghost" data-close>Vazgeç</button>
                    <button type="button" class="adm-btn adm-btn-primary" data-save>Gönder</button>
                </div>
            </div>`;
        const inner = mask.querySelector(".adm-modal");
        document.body.appendChild(mask);
        bindModalBackdropClose(mask);
        const close = () => mask.remove();
        mask.querySelector("[data-close]").addEventListener("click", close);
        mask.querySelector("[data-save]").addEventListener("click", () => {
            const name = (mask.querySelector("#adm-chest-name").value || "").trim();
            const daysRaw = (mask.querySelector("#adm-chest-days").value || "").trim();
            setModalFeedback(inner, "");
            if(!name){
                setModalFeedback(inner, "Eşya adını yazın.", "err");
                return;
            }
            const daysNum = daysRaw === "" ? 0 : Number(daysRaw);
            const r = adminSendChestItem(username, name, daysNum);
            if(!r.ok){
                setModalFeedback(inner, r.error || "Gönderilemedi.", "err");
                return;
            }
            showAdminToast("Eşya sandığa gönderildi.", "ok");
            close();
            if(done) done();
        });
        mask.querySelector("#adm-chest-name").focus();
    }

    function openConfirmModal(opts){
        const title = opts.title || "Onay";
        const msg = opts.message || "";
        const danger = !!opts.danger;
        const okText = opts.okText || "Onaylıyorum";
        const mask = document.createElement("div");
        mask.className = "adm-modal-mask";
        mask.innerHTML = `
            <div class="adm-modal adm-modal-wide" role="dialog" aria-modal="true">
                <h3>${esc(title)}</h3>
                <p class="adm-modal-hint" style="margin-top:8px">${esc(msg)}</p>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px;">
                    <button type="button" class="adm-btn adm-btn-ghost" data-cancel>İptal</button>
                    <button type="button" class="adm-btn ${danger ? "adm-btn-red" : "adm-btn-primary"}" data-ok>${esc(okText)}</button>
                </div>
            </div>`;
        document.body.appendChild(mask);
        bindModalBackdropClose(mask);
        mask.querySelector("[data-cancel]").addEventListener("click", () => {
            mask.remove();
            if(opts.onCancel){
                opts.onCancel();
            }
        });
        mask.querySelector("[data-ok]").addEventListener("click", () => {
            mask.remove();
            if(opts.onConfirm){
                opts.onConfirm();
            }
        });
    }

    const PERMISSION_CATALOG = [
        { id: "applications:manage", label: "Yetkili Başvuru Yönetme" },
        { id: "updates:manage", label: "Güncellemeler Yönetme" }
    ];

    function openRoleFormModal(opts){
        const editing = !!(opts && opts.role);
        const r = editing ? opts.role : null;
        const mask = document.createElement("div");
        mask.className = "adm-modal-mask";
        const nameVal = editing ? esc(r.name) : "";
        const priVal = editing ? String(r.priority) : "10";
        const staffOn = editing ? !!r.staff : false;
        const permsOn = editing && Array.isArray(r.permissions) ? r.permissions : [];
        const isKurucu = editing && r.id === "kurucu";

        const permRows = PERMISSION_CATALOG.map(p => {
            const checked = isKurucu ? true : permsOn.includes(p.id);
            const disabled = isKurucu ? "disabled" : "";
            return `
                <label style="display:flex;align-items:center;gap:10px;margin-top:10px;color:#e9ecff;">
                    <input type="checkbox" data-perm="${escAttr(p.id)}" ${checked ? "checked" : ""} ${disabled} style="width:16px;height:16px;">
                    <span>${esc(p.label)}</span>
                </label>
            `;
        }).join("");

        mask.innerHTML = `
            <div class="adm-modal adm-modal-wide" role="dialog">
                <h3>${editing ? "Rolü düzenle" : "Yeni rol"}</h3>
                <p class="adm-modal-hint">Öncelik değeri, rolün <b>yetki düzeyi</b>dir: sayı yükseldikçe sıralamada daha üstte ve genelde daha fazla hakka sahip olunur.</p>
                <p class="adm-form-feedback"></p>
                <div class="adm-form">
                    <label>Rol görünen adı</label>
                    <input id="adm-role-form-name" type="text" value="${nameVal}" ${isKurucu ? "readonly style=\"opacity:.75\"" : ""}>
                    <label>Yetki düzeyi (öncelik)</label>
                    <input id="adm-role-form-pri" type="number" step="1" value="${esc(priVal)}">
                    <div class="toggle-row">
                        <span>Yetkililer listesinde yer alsın</span>
                        <div class="switch ${staffOn ? "on" : ""}" id="adm-role-form-staff" role="switch" aria-checked="${staffOn ? "true" : "false"}"></div>
                    </div>
                    <div style="margin-top:14px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.10);">
                        <label style="margin:0 0 6px;display:block;">Yetkiler</label>
                        <div style="color:#8b93a8;font-size:12px;line-height:1.5;margin-bottom:8px;">
                            Kurucu rolü otomatik olarak <b>tüm yetkilere</b> sahiptir. Diğer roller için buradan açıp kapatabilirsin.
                            <b>Destek</b> görüntüleme ve yanıtlama yetkileri artık <b>Destek › Kategoriler</b> ekranında, her kategori için ayrı ayarlanır.
                        </div>
                        <div id="adm-role-perms">${permRows}</div>
                    </div>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:18px;">
                    <button type="button" class="adm-btn adm-btn-ghost" data-close>Vazgeç</button>
                    <button type="button" class="adm-btn adm-btn-primary" data-save>${editing ? "Kaydet" : "Oluştur"}</button>
                </div>
            </div>`;
        document.body.appendChild(mask);
        const inner = mask.querySelector(".adm-modal");
        bindModalBackdropClose(mask);
        const sw = mask.querySelector("#adm-role-form-staff");
        let staff = staffOn;
        sw.addEventListener("click", () => {
            staff = !staff;
            sw.classList.toggle("on", staff);
            sw.setAttribute("aria-checked", staff ? "true" : "false");
        });
        mask.querySelector("[data-close]").addEventListener("click", () => mask.remove());
        mask.querySelector("[data-save]").addEventListener("click", () => {
            const name = (mask.querySelector("#adm-role-form-name").value || "").trim();
            const priority = Number(mask.querySelector("#adm-role-form-pri").value);
            let permissions = [];
            if(isKurucu){
                permissions = ["*"];
            }else{
                permissions = Array.from(mask.querySelectorAll("[data-perm]"))
                    .filter(x => x.checked)
                    .map(x => x.getAttribute("data-perm"));
            }
            setModalFeedback(inner, "");
            if(!name){
                setModalFeedback(inner, "Rol adı girin.", "err");
                return;
            }
            const list = getRoles();

            if(!editing){
                const id = name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9ğüşöçıİ_-]/gi, "");
                if(!id){
                    setModalFeedback(inner, "İç sistem kimliği üretilemedi; adı daha sade yazın.", "err");
                    return;
                }
                if(list.some(x => x.id === id)){
                    setModalFeedback(inner, "Bu ada çok yakın bir rol zaten var.", "err");
                    return;
                }
                list.push({
                    id,
                    name,
                    priority: Number.isFinite(priority) ? priority : 0,
                    staff,
                    permissions
                });
                saveRoles(list);
                showAdminToast("Rol oluşturuldu.", "ok");
                mask.remove();
                renderRoles();
                return;
            }

            const oldName = r.name;
            const id = r.id;
            const ix = list.findIndex(x => x.id === id);
            if(ix === -1){
                mask.remove();
                return;
            }
            list[ix].name = name;
            list[ix].priority = Number.isFinite(priority) ? priority : list[ix].priority;
            list[ix].staff = staff;
            list[ix].permissions = permissions;
            saveRoles(list);
            let users = getUsers().map(withUserDefaults);
            users = users.map(u => {
                if(u.role === oldName) u.role = name;
                return u;
            });
            saveUsers(users);
            showAdminToast("Rol güncellendi.", "ok");
            mask.remove();
            renderRoles();
        });
        mask.querySelector("#adm-role-form-name").focus();
    }

    function parseRoute(){
        let raw = (location.hash || "#/overview").replace(/^#/, "");
        raw = raw.replace(/^\/+/, "");
        const seg = raw.split("/").filter(Boolean);
        const path = seg[0] || "overview";
        return { path, rest: seg.slice(1) };
    }

    function setHash(path){
        location.hash = "#/" + path;
    }

    function navActive(route){
        document.querySelectorAll("[data-route]").forEach(el => {
            const r = el.getAttribute("data-route");
            const on = route === r;
            el.classList.toggle("active", on);
        });
    }

    function setRail(route){
        const userRail = ["users","roles","staff","banned","send-credit","user"].includes(route);
        const storeRail = route === "store" || String(route).indexOf("store-") === 0 || route === "settings-store";
        const supportRail = route === "support" || String(route).indexOf("support-") === 0 || route === "settings-support";
        const settingsRail = ["settings-hub", "settings-support", "settings-store"].includes(route);
        const logsRail = route === "logs" || String(route).indexOf("logs-") === 0;
        const generalRail = route === "general" || String(route).indexOf("general-") === 0;
        document.querySelectorAll(".adm-rail [data-go]").forEach(b => {
            const go = b.getAttribute("data-go");
            let on = false;
            if(route === "settings-hub"){
                if(go === "settings") on = true;
            }else if(route === "settings-support"){
                if(go === "support/tickets") on = true;
            }else if(route === "settings-store"){
                if(go === "store/products") on = true;
            }else{
                if(route === "overview" && go === "overview") on = true;
                if(userRail && go === "users") on = true;
                if(storeRail && go === "store/products") on = true;
                if(supportRail && go === "support/tickets") on = true;
                if(logsRail && go === "logs/panel") on = true;
                if(generalRail && go === "general/news") on = true;
            }
            b.classList.toggle("active", on);
        });
    }

    function layoutShell(mainHtml, breadcrumbs, title, sidebarMode){
        const me = withUserDefaults(getCurrentUser());
        const mode = sidebarMode || "users";
        const asideUsers = `
    <aside class="adm-aside">
        <div>
            <h3>Kullanıcı yönetimi</h3>
            <nav>
                <a class="adm-navlink" data-route="users" href="#/users">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3"></circle><path d="M4 21v-1c0-3 8-5 8-5s8 2 8 5v1"/></svg>
                    Hesaplar
                </a>
                <a class="adm-navlink" data-route="roles" href="#/roles">
                    <svg viewBox="0 0 24 24"><path d="M12 2l8 4v6c0 5-4 9-8 10-4-1-8-5-8-10V6l8-4z"/></svg>
                    Roller
                </a>
                <a class="adm-navlink" data-route="staff" href="#/staff">
                    <svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 1-8 0V6a4 4 0 1 1 8 5zm-12 11v-1c0-3 4-6 10-6"/></svg>
                    Yetkililer
                </a>
                <a class="adm-navlink" data-route="banned" href="#/banned">
                    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M5 5l14 14"/></svg>
                    Engellenen kullanıcılar
                </a>
                <a class="adm-navlink" href="profile.html">
                    <svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16" rx="3"></rect><path d="M12 9v10M9 12h10"/></svg>
                    Profil alanları
                </a>
            </nav>
        </div>
        <div>
            <h3>İşlemler</h3>
            <nav>
                <a class="adm-navlink" href="#/banned-quick">Kullanıcıyı engelle</a>
                <a class="adm-navlink" data-route="send-credit" href="#/send-credit">Kredi gönder</a>
            </nav>
        </div>
    </aside>`;
        const asideStore = `
    <aside class="adm-aside">
        <div>
            <h3>Mağaza</h3>
            <nav>
                <a class="adm-navlink" data-route="store-products" href="#/store/products">Ürünler</a>
                <a class="adm-navlink" data-route="store-categories" href="#/store/categories">Kategoriler</a>
                <a class="adm-navlink" data-route="store-servers" href="#/store/servers">Sunucular</a>
                <a class="adm-navlink" data-route="store-coupons" href="#/store/coupons">Kuponlar</a>
                <a class="adm-navlink" data-route="store-publisher" href="#/store/publisher">Yayıncı Kodları</a>
                <a class="adm-navlink" data-route="store-gifts" href="#/store/gifts">Hediyeler</a>
                <a class="adm-navlink" data-route="store-orders" href="#/store/orders">Siparişler</a>
                <a class="adm-navlink" data-route="store-payments" href="#/store/payments">Ödemeler</a>
                <a class="adm-navlink" data-route="store-bulk" href="#/store/bulk">Toplu İndirim</a>
                <a class="adm-navlink" data-route="settings-store" href="#/settings/store">Mağaza ayarları</a>
            </nav>
        </div>
    </aside>`;
        const asideSettings = `
    <aside class="adm-aside">
        <div>
            <h3>Ayarlar</h3>
            <nav>
                <a class="adm-navlink" data-route="settings-hub" href="#/settings">Tümü</a>
                <a class="adm-navlink" data-route="settings-support" href="#/settings/support">Destek ayarları</a>
                <a class="adm-navlink" data-route="settings-store" href="#/settings/store">Mağaza ayarları</a>
            </nav>
        </div>
    </aside>`;
        const asideGeneral = `
    <aside class="adm-aside">
        <div>
            <h3>Genel</h3>
            <nav>
                <a class="adm-navlink" data-route="general-news" href="#/general/news"><svg viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8 8h8M8 12h8M8 16h5" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>Haberler</a>
            </nav>
        </div>
    </aside>`;
        const asideLogs = `
    <aside class="adm-aside">
        <div>
            <h3>Loglar</h3>
            <nav>
                <a class="adm-navlink" data-route="logs-panel" href="#/logs/panel"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M12 7v5l3 3" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>Yönetim paneli logları</a>
                <a class="adm-navlink" data-route="logs-gifts" href="#/logs/gifts">Hediye logları</a>
                <a class="adm-navlink" data-route="logs-coupons" href="#/logs/coupons">Kupon logları</a>
                <a class="adm-navlink" data-route="logs-publisher" href="#/logs/publisher">Yayıncı kodu geçmişi</a>
                <a class="adm-navlink" data-route="logs-credit-purchase" href="#/logs/credit-purchase">Kredi satın alımları</a>
                <a class="adm-navlink" data-route="logs-credit-spend" href="#/logs/credit-spend">Kullanılan krediler</a>
            </nav>
        </div>
    </aside>`;
        const asideSupport = `
    <aside class="adm-aside">
        <div>
            <h3>Destek</h3>
            <nav>
                <a class="adm-navlink" data-route="support-tickets" href="#/support/tickets"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 3"/></svg>Talepler</a>
                <a class="adm-navlink" data-route="support-categories" href="#/support/categories"><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>Kategoriler</a>
                <a class="adm-navlink" data-route="support-quick" href="#/support/quick-replies"><svg viewBox="0 0 24 24"><path d="M4 4h16v12H8l-4 4V4z"/></svg>Hızlı Cevaplar</a>
                <a class="adm-navlink" data-route="settings-support" href="#/settings/support"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M12 1v3M12 20v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M1 12h3M20 12h3"/></svg>Ayarlar</a>
            </nav>
        </div>
        <div>
            <h3>Yardım merkezi</h3>
            <nav>
                <a class="adm-navlink" href="#" data-soft-toast="Yakında."><svg viewBox="0 0 24 24"><path d="M6 4h12v16H6z"/></svg>Makaleler</a>
                <a class="adm-navlink" href="#" data-soft-toast="Yakında."><svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>Konular</a>
            </nav>
        </div>
    </aside>`;
        const appsLink = "";
        const asidePick = mode === "store" ? asideStore : mode === "support" ? asideSupport : mode === "settings" ? asideSettings : mode === "general" ? asideGeneral : mode === "logs" ? asideLogs : asideUsers;
        return `
<div class="adm-shell">
    <aside class="adm-rail">
        <button type="button" class="adm-brand" title="Genel bakış / satışlar (harcamalar)" data-go="overview"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 10v11h14V10"/></svg></button>
        <button type="button" class="adm-rail-ico" title="Kullanıcı yönetimi" data-go="users">
            <svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"></circle><path d="M3 21v-1c0-2.8 4-4 6-4s6 1.2 6 4v1"/><circle cx="17" cy="9" r="2.6"></circle><path d="M21 21v-1c-0.8-2-3.4-3-4-3"/></svg>
        </button>
        <button type="button" class="adm-rail-ico" title="Destek" data-go="support/tickets">
            <svg viewBox="0 0 24 24"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.25-7.37 8.5 8.5 0 0 1 9.75 2.13z"/></svg>
        </button>
        <button type="button" class="adm-rail-ico" title="Mağaza" data-go="store/products">
            <svg viewBox="0 0 24 24"><circle cx="9" cy="21" r="1"></circle><circle cx="20" cy="21" r="1"></circle><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path></svg>
        </button>
        <button type="button" class="adm-rail-ico" title="Genel" data-go="general/news">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M4 4h16v16H4z"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>
        </button>
        <button type="button" class="adm-rail-ico" title="Loglar" data-go="logs/panel">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 8v5l3 3"/><circle cx="12" cy="12" r="9"/><path d="M12 2v2M12 20v2"/></svg>
        </button>
        <div class="adm-rail-spacer"></div>
        <button type="button" class="adm-rail-ico" title="Açık / koyu tema" data-adm-theme-toggle>
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M19.07 4.93l-1.41 1.41M6.34 17.66l-1.41 1.41"/></svg>
        </button>
        <button type="button" class="adm-rail-ico adm-rail-gear" title="Ayarlar (destek ve mağaza)" data-go="settings">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.488.488 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.484.484 0 0 0-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"/></svg>
        </button>
        <img src="${esc(me.avatar)}" alt="" class="adm-rail-avatar"/>
    </aside>
    ${asidePick}
    <div class="adm-main">
        <header class="adm-top">
            <div class="adm-breadcrumb">${breadcrumbs}</div>
            <div class="adm-top-actions">
                <button type="button" class="adm-iconbtn" data-adm-focus-search title="Sayfada ara"><svg width="18" height="18" stroke="currentColor" fill="none"><circle cx="8" cy="8" r="6"/><path d="M13 13l5 5"/></svg></button>
                <button type="button" class="adm-iconbtn" onclick="location.href='index.html'" title="Site ana sayfası"><svg width="18" height="18" stroke="currentColor" fill="none"><path d="M3 11l9-8 9 8"/><path d="M5 11v10h14V11"/></svg></button>
                <button type="button" class="adm-iconbtn" title="Profil"><svg width="18" height="18" stroke="currentColor" fill="none"><circle cx="12" cy="8" r="3"/><path d="M4 21v-1c2-5 16-5 18 0v1"/></svg></button>
            </div>
        </header>
        <div class="adm-scroll">${mainHtml}</div>
    </div>
</div>`;
    }

    function attachShellHandlers(){
        document.querySelectorAll("[data-go]").forEach(btn => {
            btn.addEventListener("click", () => setHash(btn.getAttribute("data-go")));
        });
        document.querySelectorAll("[data-adm-theme-toggle]").forEach(btn => {
            btn.addEventListener("click", () => {
                const cur = document.documentElement.getAttribute("data-adm-theme") === "light" ? "light" : "dark";
                const next = cur === "light" ? "dark" : "light";
                document.documentElement.setAttribute("data-adm-theme", next);
                localStorage.setItem("monstermc_admin_theme", next);
            });
        });
        document.querySelectorAll("[data-soft-toast]").forEach(el => {
            el.addEventListener("click", ev => {
                if(el.tagName === "A"){
                    ev.preventDefault();
                }
                showAdminToast(el.getAttribute("data-soft-toast"), "ok");
            });
        });
        document.querySelectorAll("[data-adm-focus-search]").forEach(btn => {
            btn.addEventListener("click", () => {
                const host = btn.closest(".adm-shell") ? btn.closest(".adm-shell").querySelector(".adm-scroll") : null;
                const inputs = [
                    ...(host ? host.querySelectorAll("input.adm-input, input.inp") : []),
                    ...document.querySelectorAll(".adm-scroll input.adm-input")
                ];
                const q = [...inputs].find(i => !(i.hidden || i.disabled || i.closest("[style*='display:none']")));
                const pick = q || document.querySelector("#adm-user-search,#adm-st-search,#adm-role-search,#pq,#cq,input.adm-input");
                if(pick){
                    pick.focus();
                    pick.select();
                }
            });
        });
    }

    function drawLineChart(canvas, labels, series, label){
        const ctx = canvas.getContext("2d");
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        canvas.width = w * devicePixelRatio;
        canvas.height = h * devicePixelRatio;
        ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const pad = [18, 12, 28, 42];
        const max = Math.max(1e-6, ...series);
        ctx.strokeStyle = "#24242f";
        ctx.lineWidth = 1;
        for(let i = 0; i <= 4; i++){
            const y = pad[0] + (h - pad[0] - pad[2]) * (i / 4);
            ctx.beginPath(); ctx.moveTo(pad[3], y); ctx.lineTo(w - pad[1], y); ctx.stroke();
        }

        const innerW = w - pad[3] - pad[1];
        const innerH = h - pad[0] - pad[2];
        const step = innerW / Math.max(labels.length - 1, 1);

        ctx.beginPath();
        series.forEach((v, i) => {
            const x = pad[3] + i * step;
            const y = pad[0] + innerH - (v / max) * innerH;
            if(i === 0){
                ctx.moveTo(x, y);
            }else{
                ctx.lineTo(x, y);
            }
        });
        ctx.strokeStyle = "#2f7fff";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.fillStyle = "#2f7fff22";
        ctx.lineTo(pad[3] + (labels.length - 1) * step, pad[0] + innerH);
        ctx.lineTo(pad[3], pad[0] + innerH);
        ctx.closePath(); ctx.fill();

        ctx.fillStyle = "#8890a8";
        ctx.font = "11px Segoe UI, sans-serif";
        labels.forEach((lb, i) => {
            const x = pad[3] + i * step - 18;
            const y = h - 8;
            ctx.fillText(lb, x, y);
        });

        ctx.fillStyle = "#9aa3ba";
        ctx.font = "12px Segoe UI, sans-serif";
        ctx.fillText(label || "", pad[3], pad[0] + 14);
    }

    function totalsFromSeries(series){
        return series.reduce((a, b) => a + b, 0);
    }

    function renderOverview(){
        const agg = aggregateDashboardSeries();
        const salesTotal = totalsFromSeries(agg.salesByMonth);
        const regTotal = totalsFromSeries(agg.regsByMonth);
        navActive("overview");
        document.body.classList.add("adm-body");
        const html = `
            <h1 class="adm-title">Genel bakış</h1>
            <section class="adm-card">
                <div class="adm-chart-head">
                    <h2>Satışlar</h2>
                    <div class="adm-stat-pills">
                        <div class="adm-pill"><small>Satışlar</small><b>${salesTotal.toFixed(2)} USD</b></div>
                        <div class="adm-pill"><small>Kayıtlar (${new Date().getFullYear()})</small><b>${Math.round(regTotal)}</b></div>
                    </div>
                </div>
                <canvas class="adm-chart" id="adm-sales-chart"></canvas>
            </section>
        `;
        const root = document.getElementById("admin-root");
        root.innerHTML = layoutShell(
            html,
            `<svg width="14" height="14" stroke="currentColor" fill="none"><path d="M3 11l7-8 7 8"/><path d="M5 11v10h12V11"/></svg> <strong>Genel görünüm</strong>`,
            "Genel bakış"
        );
        attachShellHandlers();
        requestAnimationFrame(() => {
            const c = document.getElementById("adm-sales-chart");
            if(c) drawLineChart(c, agg.MONTHS_TR, agg.salesByMonth, "Son 12 ay (USD tahmini)");
        });
    }

    function renderUsers(){
        navActive("users");
        state.openMenuUser = null;
        const q = state.usersQuery.trim().toLowerCase();
        const all = getUsers().map(withUserDefaults).filter(u => {
            if(!q){
                return true;
            }
            return (u.username + " " + u.email + " " + u.role).toLowerCase().includes(q);
        });
        const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
        if(state.usersPage > pages) state.usersPage = pages;
        const start = (state.usersPage - 1) * PAGE_SIZE;
        const slice = all.slice(start, start + PAGE_SIZE);

        const rows = slice.map(u => `
            <tr data-user="${esc(u.username)}">
                <td>#${Math.abs(hashCode(u.username)) % 100000}</td>
                <td>
                    <div class="adm-usercell">
                        <img src="${esc(u.avatar)}" alt="">
                        <span>${esc(u.username)}<small>@${esc(u.username.toLowerCase())}</small></span>
                    </div>
                </td>
                <td>${esc(u.email)}</td>
                <td><span class="adm-tag">${esc(u.role)}</span></td>
                <td>${Number(u.kredi).toFixed(2)} USD</td>
                <td>${esc(u.created)}</td>
                <td style="position:relative;text-align:right">
                    <div class="adm-row-actions">
                        <div class="adm-dropdown-wrap">
                            <button type="button" class="adm-mini" title="İşlemler" data-act="menu" data-user="${esc(u.username)}">⋯</button>
                            <div class="adm-menu" data-menu="${escAttr(u.username)}" style="display:none">
                                <a href="#/user/${encodeURIComponent(u.username)}">Hesabı görüntüle</a>
                                <button type="button" data-quick-send="${esc(u.username)}">Kredi gönder</button>
                                <button type="button" data-quick-chest="${esc(u.username)}">Sandık eşyası gönder</button>
                                <button type="button" data-quick-block="${esc(u.username)}">Kullanıcıyı engelle</button>
                            </div>
                        </div>
                        <button type="button" class="adm-mini green" title="Düzenle" data-act="edit-user" data-user="${esc(u.username)}">✎</button>
                        <button type="button" class="adm-mini red" title="Sil" data-act="del-user" data-user="${esc(u.username)}">🗑</button>
                    </div>
                </td>
            </tr>`).join("");

        document.getElementById("admin-root").innerHTML = layoutShell(
            `
            <div class="adm-toolbar">
                <div style="flex:1"></div>
                <button type="button" class="adm-btn adm-btn-primary" onclick="location.href='register.html'">Yeni ekle</button>
            </div>
            <div class="adm-search">
                <label>Hesaplar için arama yap</label>
                <div class="adm-input-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                    <input class="adm-input" id="adm-user-search" placeholder="Ara..." value="${esc(state.usersQuery)}">
                </div>
            </div>
            <div class="adm-table-wrap" style="margin-top:12px;">
                <table class="adm-table">
                    <thead>
                        <tr>
                            <th>ID</th><th>Kullanıcı</th><th>E-posta</th><th>Rol</th><th>Kredi</th><th>Tarih</th><th></th>
                        </tr>
                    </thead>
                    <tbody>${rows || `<tr><td colspan="7"><div class="adm-empty"><h3>Hesap yok</h3></div></td></tr>`}</tbody>
                </table>
            </div>
            <div class="adm-pager">
                <button type="button" ${state.usersPage <= 1 ? "disabled style='opacity:.4'" : ""} data-p="prev">← Önceki</button>
                <span>${state.usersPage}</span>
                <button type="button" ${state.usersPage >= pages ? "disabled style='opacity:.4'" : ""} data-p="next">Sonraki →</button>
            </div>
            `,
            `Site <span style="opacity:.5">›</span> <strong>Hesaplar</strong>`,
            "Hesaplar"
        );
        attachShellHandlers();
        bindUsersEvents(pages);
    }

    function hashCode(str){
        let h = 0;
        for(let i = 0; i < str.length; i++){
            h = ((h << 5) - h) + str.charCodeAt(i);
            h |= 0;
        }
        return h;
    }

    function bindUsersEvents(pages){
        const search = document.getElementById("adm-user-search");
        if(search){
            search.addEventListener("input", e => {
                state.usersQuery = e.target.value;
                state.usersPage = 1;
                renderUsers();
            });
        }
        document.querySelectorAll("[data-p]").forEach(btn => {
            btn.addEventListener("click", () => {
                if(btn.getAttribute("data-p") === "prev") state.usersPage--;
                else state.usersPage++;
                renderUsers();
            });
        });
        document.querySelectorAll("[data-act='menu']").forEach(btn => {
            btn.addEventListener("click", e => {
                e.stopPropagation();
                const u = btn.getAttribute("data-user");
                document.querySelectorAll(".adm-menu").forEach(m => { m.style.display = "none"; });
                const wrap = btn.closest(".adm-dropdown-wrap");
                const menu = wrap && wrap.querySelector(".adm-menu");
                if(menu) menu.style.display = "block";
                state.openMenuUser = u;
            });
        });

        document.querySelectorAll("[data-quick-send]").forEach(b => b.addEventListener("click", () => {
            openSendModal(b.getAttribute("data-quick-send"));
        }));
        document.querySelectorAll("[data-quick-chest]").forEach(b => b.addEventListener("click", () => {
            const u = b.getAttribute("data-quick-chest");
            openChestSendModal(u, () => route());
        }));
        document.querySelectorAll("[data-quick-block]").forEach(b => b.addEventListener("click", () => {
            const u = b.getAttribute("data-quick-block");
            openBlockUserModal(u, () => route());
        }));
        document.querySelectorAll("[data-act='edit-user']").forEach(b => b.addEventListener("click", () => {
            const u = b.getAttribute("data-user");
            openEditModal(u);
        }));
        document.querySelectorAll("[data-act='del-user']").forEach(b => b.addEventListener("click", () => {
            const u = b.getAttribute("data-user");
            openConfirmModal({
                title: "Hesabı sil",
                message: `${u} kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`,
                danger: true,
                okText: "Sil",
                onConfirm: () => {
                    adminDeleteUser(u);
                    showAdminToast("Hesap silindi.", "ok");
                    route();
                }
            });
        }));
    }

    function openEditModal(username){
        const user = withUserDefaults(getUsers().find(x => x.username === username));
        if(!user) return;
        const roles = getRoles().map(r => `<option value="${esc(r.name)}" ${r.name === user.role ? "selected" : ""}>${esc(r.name)}</option>`).join("");
        const mask = document.createElement("div");
        mask.className = "adm-modal-mask";
        mask.innerHTML = `
            <div class="adm-modal">
                <h3>Kullanıcı düzenle</h3>
                <p style="color:#9aa3ba;font-size:13px;margin-bottom:8px">${esc(user.username)}</p>
                <div class="adm-form">
                    <label>Rol</label>
                    <select id="adm-edit-role">${roles}</select>
                    <label>Kredi</label>
                    <input id="adm-edit-kredi" type="number" step="0.01" value="${Number(user.kredi).toFixed(2)}">
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
                    <button type="button" class="adm-btn adm-btn-ghost" data-close>Kapat</button>
                    <button type="button" class="adm-btn adm-btn-primary" data-save>Kaydet</button>
                </div>
            </div>`;
        document.body.appendChild(mask);
        bindModalBackdropClose(mask);
        mask.querySelector("[data-close]").addEventListener("click", () => mask.remove());
        mask.querySelector("[data-save]").addEventListener("click", () => {
            const role = mask.querySelector("#adm-edit-role").value;
            const k = Number(mask.querySelector("#adm-edit-kredi").value);
            const users = getUsers().map(withUserDefaults);
            const ix = users.findIndex(x => x.username === username);
            if(ix === -1) return;
            users[ix].role = role;
            users[ix].kredi = k;
            saveUsers(users);
            mask.remove();
            route();
        });
    }

    function openSendModal(prefillUser){
        const mask = document.createElement("div");
        mask.className = "adm-modal-mask";
        mask.innerHTML = `
            <div class="adm-modal adm-modal-wide">
                <h3>Kredi gönder</h3>
                <p class="adm-form-feedback"></p>
                <div class="adm-form">
                    <label>Kullanıcı adı</label>
                    <input id="adm-ms-user" value="${esc(prefillUser || "")}">
                    <label>Miktar</label>
                    <input id="adm-ms-amt" type="number" step="0.01" placeholder="0.00">
                    <div class="toggle-row">
                        <span>Bu bir kazanç mı?</span>
                        <div class="switch on" id="adm-ms-win" role="switch" aria-checked="true"></div>
                    </div>
                </div>
                <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px;">
                    <button type="button" class="adm-btn adm-btn-ghost" data-close>Vazgeç</button>
                    <button type="button" class="adm-btn adm-btn-green" data-send>Gönder</button>
                </div>
            </div>`;
        document.body.appendChild(mask);
        bindModalBackdropClose(mask);
        const sw = mask.querySelector("#adm-ms-win");
        let win = true;
        sw.addEventListener("click", () => {
            win = !win;
            sw.classList.toggle("on", win);
        });
        mask.querySelector("[data-close]").addEventListener("click", () => mask.remove());
        const modalBox = mask.querySelector(".adm-modal");
        mask.querySelector("[data-send]").addEventListener("click", () => {
            const u = mask.querySelector("#adm-ms-user").value.trim();
            const amt = Number(mask.querySelector("#adm-ms-amt").value);
            const r = adminSendCredit(u, amt, win);
            setModalFeedback(modalBox, "");
            if(!r.ok){
                setModalFeedback(modalBox, r.error || "Gönderilemedi.", "err");
                return;
            }
            showAdminToast("Kredi gönderildi.", "ok");
            mask.remove();
            route();
        });
    }

    function renderUserDetail(username){
        if(!username) return renderUsers();
        const user = withUserDefaults(getUsers().find(u => u.username === decodeURIComponent(username)));
        if(!user){
            showAdminToast("Kullanıcı bulunamadı.", "error");
            return setHash("users");
        }
        navActive("users");
        const orderRowsFromCommerce = user.orders.slice().reverse().map(o => `
            <tr>
                <td>${esc(o.date || "")}</td>
                <td class="neg">-${Number(o.price || 0).toFixed(2)} USD</td>
                <td>${esc(o.name || "Satın alma")}</td>
            </tr>`).join("");

        const creditAdds = user.creditHistory.filter(h => h.type === "add").slice().reverse().map(h => `
            <tr>
                <td>${esc(h.date || "")}</td>
                <td class="pos">+${Number(h.amount || 0).toFixed(2)} USD</td>
                <td>${esc(h.note || "Kredi eklendi")}</td>
            </tr>`).join("");

        const creditTopup = user.creditHistory.slice().reverse().map(h => `
            <tr>
                <td>${esc(h.date)}</td>
                <td class="${h.type === "add" ? "pos" : "neg"}">${h.type === "add" ? "+" : "-"}${Number(h.amount).toFixed(2)}</td>
                <td>${esc(h.note || "")}</td>
            </tr>`).join("");

        const chestHistoryRows = user.chestHistory.slice().reverse().map(c => `
            <tr>
                <td>${esc(c.date)}</td>
                <td>${c.delta === "+" ? "+" : "-"} ${esc(c.name)}</td>
                <td>${esc(c.detail)}</td>
            </tr>`).join("");

        const marketRows = user.marketHistory.slice().reverse().map(m => `
            <tr><td>${esc(m.date)}</td><td>${esc(m.name)}</td><td>${Number(m.price || 0).toFixed(2)} USD</td></tr>`).join("");

        const loginRows = user.loginHistory.slice().reverse().map(l => `
            <tr><td>${esc(l.date)}</td><td>${esc(l.ip)}</td><td>${esc(l.browser)}</td></tr>`).join("");

        const tikRows = loadSupportTicketsSnapshot().filter(t => String(t.owner) === user.username).slice().sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0)).map(t =>
            `<tr><td>#${esc(String(t.id))}</td><td>${esc(t.title || "—")}</td><td>${esc(t.categoryName || "—")}</td><td>${esc(t.updatedLabel || "—")}</td><td>${esc(ticketStatusLabel(t.status))}</td>
                <td><a href="support.html?id=${encodeURIComponent(String(t.id))}" class="adm-link-quiet" target="_blank" rel="noopener">Destekte aç</a></td></tr>`).join("");

        const appRowsRev = Array.isArray(user.applications) ? user.applications.slice().reverse().map(a =>
            `<tr><td>${esc(a.title || "—")}</td><td>${esc(a.status || "—")}</td><td>${esc(a.date || "—")}</td></tr>`).join("") : "";

        const giftRows = user.creditHistory.filter(h => /hediye/i.test(String(h.note || ""))).slice().reverse().map(h =>
            `<tr><td>${esc(h.date)}</td><td class="pos">+${Number(h.amount || 0).toFixed(2)}</td><td>${esc(h.note)}</td></tr>`).join("");

        const ticketBodyHtml = tikRows
            ? `<table class="adm-table"><thead><tr><th>ID</th><th>Konu</th><th>Kategori</th><th>Güncelleme</th><th>Durum</th><th></th></tr></thead><tbody>${tikRows}</tbody></table>`
            : `<div class="adm-empty">Bu oyuncunun destek kaydı yok. Destek oluşturmak için sitedeki Destek sayfasını kullanın.</div>`;

        const appBodyHtml = appRowsRev
            ? `<table class="adm-table"><thead><tr><th>Başlık</th><th>Durum</th><th>Tarih</th></tr></thead><tbody>${appRowsRev}</tbody></table>`
            : `<div class="adm-empty">Başvuru kaydı görünmüyor.</div>`;

        const giftBodyHtml = giftRows
            ? `<table class="adm-table"><thead><tr><th>Tarih</th><th>Miktar</th><th>Not</th></tr></thead><tbody>${giftRows}</tbody></table>`
            : `<div class="adm-empty">Hediye kredisi olarak işaretlenen hareket yok.</div>`;

        document.getElementById("admin-root").innerHTML = layoutShell(
            `
            <h1 class="adm-title">${esc(user.username)}</h1>
            <div class="profile-grid">
                <div>
                    ${accordion("siparis", "Siparişler", "Kredi alışverişleri (+ / −)", `
                        <table class="adm-table"><thead><tr><th>Tarih</th><th>Tutar</th><th>Not</th></tr></thead>
                        <tbody>${orderRowsFromCommerce + creditAdds || `<tr><td colspan='3'><div class='adm-empty'>Kayıt yok</div></td></tr>`}</tbody></table>`)}
                    ${accordion("sandik", "Sandık", "Kullanıcının bekleyen eşyaları", `
                        ${user.chest.length ? `
                        <table class="adm-table"><thead><tr><th>Ürün</th><th>Süre</th><th>Tarih</th></tr></thead><tbody>` +
                            user.chest.map(c => `<tr><td>${esc(c.name)}</td><td>${c.days ? `${c.days} gün` : "-"}</td><td>${esc(c.date)}</td></tr>`).join("") +
                        `</tbody></table>` : `<div class="adm-empty">Sandıkta ürün yok</div>`}`)}
                    ${accordion("ticket", "Talepler", "Kayıtlı destek bileti özeti", ticketBodyHtml)}
                    ${accordion("load", "Kredi yükleme geçmişi", "Eklenen ve düşülen bakiyeler", `
                        <table class="adm-table"><thead><tr><th>Tarih</th><th>Miktar</th><th>Not</th></tr></thead>
                        <tbody>${creditTopup || `<tr><td colspan='3'><div class='adm-empty'>Kayıt yok</div></td></tr>`}</tbody></table>`)}
                    ${accordion("gift", "Hediye geçmişi", "Destek kalemlerinden hediye olarak eklenmiş kredi", giftBodyHtml)}
                    ${accordion("chesht", "Sandık geçmişi", "Sandığa alınan / kullanılan", `
                        <table class="adm-table"><thead><tr><th>Tarih</th><th>İşlem</th><th>Detay</th></tr></thead>
                        <tbody>${chestHistoryRows || `<tr><td colspan='3'><div class='adm-empty'>Kayıt yok</div></td></tr>`}</tbody></table>`)}
                    ${accordion("market", "Pazar geçmişi", "Market alışverişleri", `
                        <table class="adm-table"><thead><tr><th>Tarih</th><th>Ürün</th><th>Tutar</th></tr></thead>
                        <tbody>${marketRows || `<tr><td colspan='3'><div class='adm-empty'>Kayıt yok</div></td></tr>`}</tbody></table>`)}
                    ${accordion("apply", "Başvurular", "Profilden gelen gönderim özeti", appBodyHtml)}
                    ${accordion("login", "Giriş geçmişi", "IP / tarayıcı / tarih", `
                        <table class="adm-table"><thead><tr><th>Tarih</th><th>IP</th><th>Tarayıcı</th></tr></thead>
                        <tbody>${loginRows || `<tr><td colspan='3'><div class='adm-empty'>Kayıt yok</div></td></tr>`}</tbody></table>`)}
                </div>
                <aside class="adm-profilecard">
                    <div class="pv">
                        <img src="${esc(user.avatar)}" alt="">
                        <h3 style="margin:10px 0 4px;">${esc(user.username)}</h3>
                        <div style="color:#9aa3ba;font-size:13px;">@${esc(user.username.toLowerCase())}</div>
                        <div style="margin-top:8px;"><span class="adm-tag">${esc(user.role)}</span></div>
                    </div>
                    <div class="adm-kv"><span>Toplam harcama</span><b>${Number(user.totalSpent || 0).toFixed(2)}</b></div>
                    <div class="adm-kv"><span>Kredi</span><b>${Number(user.kredi).toFixed(2)}</b></div>
                    <div class="adm-kv"><span>E-posta</span><b>${esc(user.email)}</b></div>
                    <div class="adm-kv"><span>Son görülme</span><b>${esc(user.lastSeen || "—")}</b></div>
                    <div class="adm-kv"><span>Kayıt tarihi</span><b>${esc(user.created)}</b></div>
                    <div class="adm-btn-stack">
                        <button class="adm-btn adm-btn-primary" type="button" data-p-send>Kredi gönder</button>
                        <button class="adm-btn adm-btn-green" type="button" data-p-edit>Düzenle</button>
                        <button class="adm-btn adm-btn-yellow" type="button" data-p-block>Engel</button>
                        <button class="adm-btn adm-btn-red" type="button" data-p-del>Sil</button>
                    </div>
                </aside>
            </div>
            `,
            `Site <span style="opacity:.5">›</span> <a href="#/users" style="color:#9db7ff;text-decoration:none">Hesaplar</a> <span style="opacity:.5">›</span> <strong>Görüntüle</strong>`,
            user.username
        );
        attachShellHandlers();
        document.querySelectorAll(".adm-acc-head").forEach(btn => {
            btn.addEventListener("click", () => btn.parentElement.classList.toggle("open"));
        });
        document.querySelector("[data-p-send]")?.addEventListener("click", () => openSendModal(user.username));
        document.querySelector("[data-p-edit]")?.addEventListener("click", () => openEditModal(user.username));
        document.querySelector("[data-p-block]")?.addEventListener("click", () => {
            openBlockUserModal(user.username, () => setHash("users"));
        });
        document.querySelector("[data-p-del]")?.addEventListener("click", () => {
            openConfirmModal({
                title: "Hesabı sil",
                message: `${user.username} kalıcı olarak silinsin mi?`,
                danger: true,
                okText: "Sil",
                onConfirm: () => {
                    adminDeleteUser(user.username);
                    showAdminToast("Hesap silindi.", "ok");
                    setHash("users");
                }
            });
        });
    }

    function accordion(id, title, sub, inner){
        return `
        <div class="adm-acc-item" data-acc="${esc(id)}">
            <button type="button" class="adm-acc-head">
                <span>${esc(title)}</span>
                <small>${esc(sub)}</small>
            </button>
            <div class="adm-acc-body">${inner}</div>
        </div>`;
    }

    function renderRoles(){
        navActive("roles");
        const q = state.rolesQuery.trim().toLowerCase();
        const roles = getRoles().filter(r => !q || r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q));
        const rows = roles.map(r => `
            <tr>
                <td><div><b>${esc(r.name)}</b><div style="font-size:12px;color:#8890a8;">id: ${esc(r.id)}</div></div></td>
                <td>${r.priority}</td>
                <td style="text-align:right">
                    <button class="adm-mini green" data-edit-role="${esc(r.id)}">✎</button>
                    <button class="adm-mini red" data-del-role="${esc(r.id)}">🗑</button>
                </td>
            </tr>`).join("");
        document.getElementById("admin-root").innerHTML = layoutShell(
            `
            <div class="adm-toolbar">
                <button class="adm-btn adm-btn-primary" type="button" id="adm-role-add">Yeni ekle</button>
            </div>
            <div class="adm-search">
                <label>Roller için arama yap</label>
                <div class="adm-input-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                    <input class="adm-input" id="adm-role-search" placeholder="Ara..." value="${esc(state.rolesQuery)}">
                </div>
            </div>
            <div class="adm-table-wrap" style="margin-top:12px;">
                <table class="adm-table">
                    <thead><tr><th>Ad / ID</th><th>Öncelik <span class="th-muted">(yetki düzeyi)</span></th><th></th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
            `,
            `Site <span style="opacity:.5">›</span> <strong>Roller</strong>`,
            "Roller"
        );
        attachShellHandlers();
        document.getElementById("adm-role-search")?.addEventListener("input", e => {
            state.rolesQuery = e.target.value;
            renderRoles();
        });
        document.getElementById("adm-role-add")?.addEventListener("click", () => {
            openRoleFormModal(null);
        });
        document.querySelectorAll("[data-edit-role]").forEach(btn => {
            btn.addEventListener("click", () => {
                const id = btn.getAttribute("data-edit-role");
                const r = getRoles().find(x => x.id === id);
                if(!r) return;
                openRoleFormModal({ role: r });
            });
        });
        document.querySelectorAll("[data-del-role]").forEach(btn => {
            btn.addEventListener("click", () => {
                const id = btn.getAttribute("data-del-role");
                if(id === "kurucu"){
                    showAdminToast("Kurucu rolü güvenlik için silinemez.", "error");
                    return;
                }
                openConfirmModal({
                    title: "Rolü sil",
                    message: "Bu rol silindiğinde, bu role atanmış oyuncular Otomatik olarak Oyuncu rolüne döner.",
                    danger: true,
                    okText: "Rolü sil",
                    onConfirm: () => {
                        const all = getRoles();
                        const removed = all.find(r => r.id === id);
                        const list = all.filter(r => r.id !== id);
                        if(list.length === 0){
                            showAdminToast("Sistem en az bir rol gerektirir.", "error");
                            return;
                        }
                        saveRoles(list);
                        const users = getUsers().map(withUserDefaults);
                        users.forEach(u => {
                            if(removed && u.role === removed.name) u.role = "Oyuncu";
                        });
                        saveUsers(users);
                        showAdminToast(`“${removed ? removed.name : id}” rolü silindi.`, "ok");
                        renderRoles();
                    }
                });
            });
        });
    }

    function renderStaff(){
        navActive("staff");
        const q = state.staffQuery.trim().toLowerCase();
        const all = getUsers().map(withUserDefaults).filter(u => {
            const staff = isRoleStaff(u.role) || u.role.toLowerCase() === "kurucu";
            if(!staff){
                return false;
            }
            if(!q) return true;
            return (u.username + " " + u.email + u.role).toLowerCase().includes(q);
        });
        const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
        const start = (state.staffPage - 1) * PAGE_SIZE;
        const slice = all.slice(start, start + PAGE_SIZE);
        const rows = slice.map(u => `
            <tr>
                <td>#${Math.abs(hashCode(u.username)) % 9999}</td>
                <td><div class="adm-usercell"><img src="${esc(u.avatar)}"><span>${esc(u.username)}<small>@${esc(u.username.toLowerCase())}</small></span></div></td>
                <td>${esc(u.email)}</td>
                <td>${esc(u.role)}</td>
                <td>${Number(u.kredi).toFixed(2)} USD</td>
                <td>${esc(u.created)}</td>
                <td style="text-align:right;">
                    <button type="button" class="adm-mini st-view" style="color:#93b6ff;border-color:#2b3f66;background:#141c2a" data-st-user="${escAttr(u.username)}" title="Görüntüle">◎</button>
                    <button type="button" class="adm-mini green st-edit" data-st-user="${escAttr(u.username)}">✎</button>
                </td>
            </tr>`).join("");
        document.getElementById("admin-root").innerHTML = layoutShell(
            `
            <div class="adm-toolbar"><a class="adm-btn adm-btn-primary adm-btn-plain" href="#/users" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center">Yeni kayıtlar — Hesaplara git</a></div>
            <div class="adm-search"><label>Yetkililer için arama yap</label>
                <div class="adm-input-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                <input class="adm-input" id="adm-st-search" placeholder="Ara..." value="${esc(state.staffQuery)}"></div>
            </div>
            <div class="adm-table-wrap" style="margin-top:12px;">
                <table class="adm-table">
                    <thead><tr><th>ID</th><th>Kullanıcı</th><th>E-posta</th><th>Rol</th><th>Kredi</th><th>Tarih</th><th></th></tr></thead>
                    <tbody>${rows || `<tr><td colspan='7'><div class='adm-empty'>Yetkili yok</div></td></tr>`}</tbody>
                </table>
            </div>
            <div class="adm-pager">
                <button type="button" ${state.staffPage <= 1 ? "disabled style='opacity:.4'" : ""} data-sp="prev">← Önceki</button>
                <span>${state.staffPage}</span>
                <button type="button" ${state.staffPage >= pages ? "disabled style='opacity:.4'" : ""} data-sp="next">Sonraki →</button>
            </div>
            `,
            `Site <span style="opacity:.5">›</span> Hesaplar <span style="opacity:.5">›</span> <strong>Yetkililer</strong>`,
            "Yetkililer"
        );
        attachShellHandlers();
        document.querySelectorAll(".st-view").forEach(b => {
            b.addEventListener("click", () => {
                location.hash = "#/user/" + encodeURIComponent(b.getAttribute("data-st-user"));
            });
        });
        document.querySelectorAll(".st-edit").forEach(b => {
            b.addEventListener("click", () => openEditModal(b.getAttribute("data-st-user")));
        });
        document.getElementById("adm-st-search")?.addEventListener("input", e => {
            state.staffQuery = e.target.value;
            state.staffPage = 1;
            renderStaff();
        });
        document.querySelectorAll("[data-sp]").forEach(btn => {
            btn.addEventListener("click", () => {
                if(btn.getAttribute("data-sp") === "prev") state.staffPage--;
                else state.staffPage++;
                renderStaff();
            });
        });
    }

    function renderBanned(){
        navActive("banned");
        const blocked = getUsers().map(withUserDefaults).filter(u => u.blocked);
        const rows = blocked.map(u => `
            <tr>
                <td>${esc(u.username)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td>
                <td style="text-align:right;">
                    <button class="adm-btn adm-btn-ghost adm-btn-sm" data-unban="${esc(u.username)}">Kaldır</button>
                </td>
            </tr>`).join("");

        const body = blocked.length ? `
            <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Kullanıcı</th><th>E-posta</th><th>Rol</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>
        ` : `
            <div class="adm-empty" style="border-radius:var(--radius,12px); background:#15151b;">
                <div style="font-size:54px;line-height:1;margin-bottom:8px;">🚫</div>
                <h3>Hiç yasak bulunamadı!</h3>
                <p style="margin:8px auto 18px;">Kullanıcıyı hesaplar ekranından veya bu sayfadaki kısayol ile engelleyebilirsiniz.</p>
                <div style="display:flex;justify-content:center;gap:14px;">
                    <a href="index.html" style="color:#9db7ff">Ana sayfaya dön</a>
                    <button class="adm-btn adm-btn-green" type="button" id="adm-ban-open">Kullanıcıyı engelle</button>
                </div>
            </div>`;

        document.getElementById("admin-root").innerHTML = layoutShell(
            `
            <h1 class="adm-title">Engellenen kullanıcılar</h1>
            ${body}
            <div style="margin-top:16px;display:flex;gap:10px;">
                <button class="adm-btn adm-btn-green" type="button" id="adm-ban-open-2">Kullanıcıyı engelle</button>
            </div>
            `,
            `Site <span style="opacity:.5">›</span> <strong>Engellenen kullanıcılar</strong>`,
            "Engellenen kullanıcılar"
        );
        attachShellHandlers();
        function openBan(){
            openBlockUserModal("", () => renderBanned());
        }
        document.getElementById("adm-ban-open")?.addEventListener("click", openBan);
        document.getElementById("adm-ban-open-2")?.addEventListener("click", openBan);
        if(state.pendingOpenBlock){
            state.pendingOpenBlock = false;
            openBlockUserModal("", () => renderBanned());
        }
        document.querySelectorAll("[data-unban]").forEach(b => {
            b.addEventListener("click", () => {
                const u = b.getAttribute("data-unban");
                const res = adminUnblockUser(u);
                if(res && res.ok){
                    showAdminToast(`${u} yasağı kaldırıldı.`, "ok");
                }
                renderBanned();
            });
        });
    }

    function renderSendCredit(){
        navActive("send-credit");
        document.getElementById("admin-root").innerHTML = layoutShell(
            `
            <h1 class="adm-title">Kredi gönder</h1>
            <section class="adm-card adm-form" style="max-width:640px;">
                <p class="adm-form-feedback" id="sc-feedback"></p>
                <label>Kullanıcı ara</label>
                <input id="sc-user" placeholder="Kullanıcı adı yazın…">
                <label>Miktar</label>
                <input id="sc-amt" type="number" step="0.01" placeholder="0.00">
                <div class="toggle-row"><span>Bu bir kazanç mı?</span><div class="switch on" id="sc-win"></div></div>
                <div style="text-align:right;margin-top:18px;"><button type="button" class="adm-btn adm-btn-green" id="sc-go">Gönder</button></div>
            </section>
            `,
            `Site <span style="opacity:.5">›</span> Mağaza <span style="opacity:.5">›</span> <strong>Kredi gönder</strong>`,
            "Kredi gönder"
        );
        attachShellHandlers();
        let win = true;
        const sw = document.getElementById("sc-win");
        sw.addEventListener("click", () => {
            win = !win;
            sw.classList.toggle("on", win);
        });
        document.getElementById("sc-go").addEventListener("click", () => {
            const u = document.getElementById("sc-user").value.trim();
            const amt = Number(document.getElementById("sc-amt").value);
            const r = adminSendCredit(u, amt, win);
            const fb = document.getElementById("sc-feedback");
            if(fb){
                fb.className = "adm-form-feedback";
                if(!r.ok){
                    fb.classList.add("err", "show");
                    fb.textContent = r.error || "İşlem tamamlanamadı.";
                    return;
                }
                fb.classList.add("ok", "show");
                fb.textContent = `${u} kullanıcısına gönderildi.`;
            }
            showAdminToast("Kredi gönderildi.", "ok");
        });
    }

    function routePlaceholderBanQuick(){
        state.pendingOpenBlock = true;
        setHash("banned");
    }

    function route(){
        if(!adminAssertKurucu()){
            location.href = "index.html";
            return;
        }
        const r = parseRoute();

        if(r.path === "settings"){
            if(typeof window.routeMonsterMcSettings === "function" && window.routeMonsterMcSettings(r)){
                return;
            }
        }

        if(r.path === "support"){
            if(typeof window.routeMonsterMcSupport === "function" && window.routeMonsterMcSupport(r)){
                return;
            }
        }

        if(typeof window.routeMonsterMcStore === "function" && window.routeMonsterMcStore(r)){
            return;
        }

        if(r.path === "logs"){
            if(typeof window.routeMonsterMcLogs === "function" && window.routeMonsterMcLogs(r)){
                return;
            }
        }

        if(r.path === "general"){
            if(typeof window.routeMonsterMcGeneral === "function" && window.routeMonsterMcGeneral(r)){
                return;
            }
        }

        navActive(null);
        if(r.path === "overview"){
            setRail("overview");
            return renderOverview();
        }
        if(r.path === "users"){
            setRail("users");
            return renderUsers();
        }
        if(r.path === "user"){
            setRail("user");
            return renderUserDetail(r.rest[0]);
        }
        if(r.path === "roles"){
            setRail("roles");
            return renderRoles();
        }
        if(r.path === "staff"){
            setRail("staff");
            return renderStaff();
        }
        if(r.path === "banned" || r.path === "banned-quick"){
            if(r.path === "banned-quick") return routePlaceholderBanQuick();
            setRail("banned");
            return renderBanned();
        }
        if(r.path === "send-credit"){
            setRail("send-credit");
            return renderSendCredit();
        }
        setRail("overview");
        renderOverview();
    }

    function redrawOverviewChart(){
        if(parseRoute().path !== "overview"){
            return;
        }
        const c = document.getElementById("adm-sales-chart");
        if(!c){
            return;
        }
        const agg2 = aggregateDashboardSeries();
        drawLineChart(c, agg2.MONTHS_TR, agg2.salesByMonth, "Son 12 ay (USD tahmini)");
    }

    window.__admLayoutShell = layoutShell;
    window.__admNavActive = navActive;
    window.__admAttachShellHandlers = attachShellHandlers;
    window.__admSetRail = setRail;
    window.__admShowAdminToast = showAdminToast;

    window.bootAdminPanel = function(){
        document.documentElement.classList.add("adm-reset");
        document.documentElement.setAttribute("data-adm-theme", localStorage.getItem("monstermc_admin_theme") || "dark");
        document.addEventListener("click", e => {
            if(e.target && e.target.closest && e.target.closest(".adm-dropdown-wrap")){
                return;
            }
            document.querySelectorAll(".adm-menu").forEach(m => { m.style.display = "none"; });
        });
        window.addEventListener("hashchange", route);
        let resizeQueued = false;
        window.addEventListener("resize", () => {
            if(resizeQueued) return;
            resizeQueued = true;
            requestAnimationFrame(() => {
                resizeQueued = false;
                redrawOverviewChart();
            });
        });
        route();
    };

    window.addEventListener("DOMContentLoaded", () => {});
})();
