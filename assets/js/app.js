/* =========================
   MONSTER MC FULL JS SİSTEM
   ========================= */

const USERS_KEY = "monstermc_users";
const CURRENT_KEY = "monstermc_current";
const ROLES_KEY = "monstermc_roles";
const SUPPORT_CATS_KEY = "monstermc_support_categories";
const SUPPORT_MODULE_SETTINGS_KEY = "monstermc_support_module_settings";
const SUPPORT_QUICK_REPLIES_KEY = "monstermc_support_quick_replies";
const NEWS_KEY = "monstermc_news_articles";
const ADMIN_AUDIT_KEY = "monstermc_admin_audit_log";
const AUTH_API_BASE = "https://spring-brook-1950.tahaozturk804.workers.dev";
const PENDING_REGISTER_KEY = "monstermc_pending_register";

let _registerVerifiedEmail = "";
let _registerCodeSentEmail = "";

function setRegisterMsg(text, ok){
    const box = document.getElementById("register_msg");
    if(!box) return;
    box.textContent = text || "";
    box.classList.toggle("ok", !!ok);
}

function ensureDefaultRoles(){
    let roles;
    try{
        roles = JSON.parse(localStorage.getItem(ROLES_KEY));
    }catch(e){
        roles = null;
    }
    if(!Array.isArray(roles) || roles.length === 0){
        roles = [
            { id: "kurucu", name: "Kurucu", priority: 99, staff: true, permissions: ["*"] },
            { id: "admin", name: "Admin", priority: 50, staff: true, permissions: ["applications:manage", "updates:manage"] },
            { id: "yayinci", name: "Yayıncı", priority: 8, staff: true, permissions: [] },
            { id: "oyuncu", name: "Oyuncu", priority: 0, staff: false, permissions: [] }
        ];
        localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
    }
    return roles;
}

function getRoles(){
    ensureDefaultRoles();
    try{
        let r = JSON.parse(localStorage.getItem(ROLES_KEY));
        if(!Array.isArray(r)) return [];
        let dirty = false;
        r = r.map(role => {
            const out = Object.assign({}, role);
            if(!Array.isArray(out.permissions)){
                out.permissions = out.id === "kurucu" ? ["*"] : [];
                dirty = true;
            }
            if(typeof out.staff !== "boolean"){
                out.staff = !!out.staff;
                dirty = true;
            }
            if(typeof out.priority !== "number"){
                out.priority = Number(out.priority) || 0;
                dirty = true;
            }
            if(Array.isArray(out.permissions) && !out.permissions.includes("*")){
                const filtered = out.permissions.filter(p => p !== "support:*" && !String(p).startsWith("support:"));
                if(filtered.length !== out.permissions.length){
                    out.permissions = filtered;
                    dirty = true;
                }
            }
            return out;
        });
        if(dirty){
            localStorage.setItem(ROLES_KEY, JSON.stringify(r));
        }
        return r;
    }catch(e){
        return [];
    }
}

function saveRoles(roles){
    localStorage.setItem(ROLES_KEY, JSON.stringify(roles));
}

function defaultSupportCategorySeed(){
    return [
        { id: "odul-talep", name: "Ödül Talep" },
        { id: "ban-itiraz", name: "Ban İtiraz" },
        { id: "mute-itiraz", name: "Mute İtiraz" },
        { id: "hile-kullanimi", name: "Hile Kullanımı" },
        { id: "yetkili-sikayet", name: "Yetkili Şikayet" },
        { id: "uygunsuz-mesaj", name: "Uygunsuz Mesaj Kullanımı" },
        { id: "iade-konulari", name: "İade Konuları" }
    ];
}

function defaultSupportRolePermRow(){
    return { view: true, reply: true, close: true, deleteTicket: true, deleteMessage: true };
}

function ensureCategoryRolePermissions(cat){
    const base = Object.assign({}, cat);
    base.rolePermissions = base.rolePermissions && typeof base.rolePermissions === "object"
        ? Object.assign({}, base.rolePermissions) : {};
    getRoles().forEach(r => {
        const d = defaultSupportRolePermRow();
        base.rolePermissions[r.id] = Object.assign({}, d, base.rolePermissions[r.id] || {});
    });
    return base;
}

function getSupportCategories(){
    ensureDefaultRoles();
    try{
        let raw = JSON.parse(localStorage.getItem(SUPPORT_CATS_KEY));
        if(!Array.isArray(raw) || raw.length === 0){
            raw = defaultSupportCategorySeed().map(x => ({
                id: x.id,
                name: x.name,
                rolePermissions: {}
            }));
            localStorage.setItem(SUPPORT_CATS_KEY, JSON.stringify(raw));
        }
        return raw.map(ensureCategoryRolePermissions);
    }catch(e){
        const raw = defaultSupportCategorySeed().map(x => ({ id: x.id, name: x.name, rolePermissions: {} }));
        localStorage.setItem(SUPPORT_CATS_KEY, JSON.stringify(raw));
        return raw.map(ensureCategoryRolePermissions);
    }
}

function saveSupportCategories(list){
    localStorage.setItem(SUPPORT_CATS_KEY, JSON.stringify(list));
}

function getSupportModuleSettings(){
    const def = {
        messageTemplate: "Değerli %username%,\n\n%message%\n\n%servername% Destek Ekibi\nSunucu IP: %serverip%",
        emailOnReply: false,
        maxActiveUnlimited: true,
        maxActive: 3
    };
    try{
        const raw = JSON.parse(localStorage.getItem(SUPPORT_MODULE_SETTINGS_KEY));
        if(!raw || typeof raw !== "object") return def;
        return Object.assign({}, def, raw);
    }catch(e){
        return def;
    }
}

function saveSupportModuleSettings(obj){
    localStorage.setItem(SUPPORT_MODULE_SETTINGS_KEY, JSON.stringify(obj));
}

function getSupportQuickReplies(){
    try{
        const r = JSON.parse(localStorage.getItem(SUPPORT_QUICK_REPLIES_KEY));
        return Array.isArray(r) ? r : [];
    }catch(e){
        return [];
    }
}

function saveSupportQuickReplies(list){
    localStorage.setItem(SUPPORT_QUICK_REPLIES_KEY, JSON.stringify(list));
}

function getSupportTicketsRaw(){
    try{
        const t = JSON.parse(localStorage.getItem("monstermc_support_tickets"));
        return Array.isArray(t) ? t : [];
    }catch(e){
        return [];
    }
}

/** Yetkili destek işlemleri: izinler artık destek kategorisi başına tanımlanır (rol oluşturma değil). */
function supportTicketStaffPerm(user, categoryId, action){
    if(!user || !categoryId) return false;
    if((user.role || "").toLowerCase() === "kurucu") return true;
    if(!isRoleStaff(user.role)) return false;
    const role = getRoleByName(user.role);
    if(!role) return false;
    const cat = getSupportCategories().find(c => c.id === categoryId);
    if(!cat) return false;
    const p = cat.rolePermissions && cat.rolePermissions[role.id];
    if(!p) return false;
    return !!p[action];
}

function isRoleStaff(roleName){
    const r = getRoles().find(R => R.name === roleName);
    return !!(r && r.staff);
}

function getRoleByName(roleName){
    return getRoles().find(r => r.name === roleName) || null;
}

function getRolePermissions(roleName){
    const r = getRoleByName(roleName);
    const perms = r && Array.isArray(r.permissions) ? r.permissions : [];
    return perms;
}

function roleHasPermission(roleName, perm){
    const perms = getRolePermissions(roleName);
    if(perms.includes("*")) return true;
    if(perms.includes(perm)) return true;
    const parts = String(perm || "").split(":");
    if(parts.length > 1){
        const wild = `${parts[0]}:*`;
        if(perms.includes(wild)) return true;
    }
    return false;
}

function userHasPermission(user, perm){
    if(!user) return false;
    const u = withUserDefaults(user);
    return roleHasPermission(u.role, perm);
}

function summarizeUA(){
    const ua = navigator.userAgent || "";
    if(/Edg\//.test(ua)) return "Edge";
    if(/Chrome\//.test(ua) && !/Edg/.test(ua)) return "Chrome";
    if(/Firefox\//.test(ua)) return "Firefox";
    if(/Safari\//.test(ua) && !/Chrome/.test(ua)) return "Safari";
    return ua.slice(0, 72) || "Bilinmiyor";
}

function fakeIpTail(){
    return `${Math.floor(Math.random()*200)+1}.${Math.floor(Math.random()*255)}.${Math.floor(Math.random()*255)}.${Math.floor(Math.random()*200)+24}`;
}

function pushLoginAudit(username){
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => u.username === username);
    if(ix === -1) return;

    users[ix].loginHistory.push({
        id: Date.now(),
        ip: fakeIpTail(),
        browser: summarizeUA(),
        date: new Date().toLocaleString("tr-TR")
    });
    if(users[ix].loginHistory.length > 100){
        users[ix].loginHistory = users[ix].loginHistory.slice(-100);
    }
    saveUsers(users);
}

function isUserBlocked(username){
    const u = getUsers().find(x => x.username === username);
    return !!(u && withUserDefaults(u).blocked);
}

function redirectBannedAndClearSession(){
    localStorage.removeItem(CURRENT_KEY);
    window.location.href = "banned.html";
}

function enforceNotBanned(){
    const cu = localStorage.getItem(CURRENT_KEY);
    const href = (window.location && window.location.href) ? window.location.href : "";
    if(!cu || /banned\.html/i.test(href)) return;
    if(isUserBlocked(cu)){
        redirectBannedAndClearSession();
    }
}

function adminAssertKurucu(){
    const me = getCurrentUser();
    if(!me || (me.role || "").toLowerCase() !== "kurucu"){
        return false;
    }
    return true;
}

function getNewsArticles(){
    try{
        const a = JSON.parse(localStorage.getItem(NEWS_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveNewsArticles(list){
    localStorage.setItem(NEWS_KEY, JSON.stringify(list));
}

function ensureDefaultNewsArticles(){
    if(getNewsArticles().length > 0){
        return;
    }
    const now = Date.now();
    saveNewsArticles([
        {
            id: now - 2,
            title: "Mağaza yönetimi",
            body: "<p>Yönetim panelinde mağaza: ürün, kategori, sunucu, kupon ve sipariş ekranları; vitrin için market.html ve yerel ayarlar.</p>",
            image: "",
            allowComments: true,
            authorUsername: "admin",
            authorDisplay: "MonsterMC",
            views: 0,
            commentsCount: 0,
            createdAt: now - 2,
            dateLabel: new Date(now - 2).toLocaleString("tr-TR")
        },
        {
            id: now - 1,
            title: "Sepet ve ödeme",
            body: "<p>Sepette kupon, isteğe bağlı vergi ve özet satırları; ödeme sonrası bilgilendirme ile uyumlu akış.</p>",
            image: "",
            allowComments: true,
            authorUsername: "admin",
            authorDisplay: "MonsterMC",
            views: 0,
            commentsCount: 0,
            createdAt: now - 1,
            dateLabel: new Date(now - 1).toLocaleString("tr-TR")
        },
        {
            id: now,
            title: "Panel iyileştirmeleri",
            body: "<p>Kullanıcı detayında destek bağlantıları ve hediye satırları; arama odağı ve profil kısayolları.</p>",
            image: "",
            allowComments: true,
            authorUsername: "admin",
            authorDisplay: "MonsterMC",
            views: 0,
            commentsCount: 0,
            createdAt: now,
            dateLabel: new Date(now).toLocaleString("tr-TR")
        }
    ]);
}

function getAdminAuditLog(){
    try{
        const a = JSON.parse(localStorage.getItem(ADMIN_AUDIT_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function pushAdminAudit(summary, detail){
    try{
        const me = getCurrentUser();
        const actor = me && me.username ? me.username : "panel";
        const row = {
            id: Date.now() + Math.floor(Math.random() * 999),
            ts: Date.now(),
            actor,
            summary: String(summary || ""),
            detail: detail != null ? String(detail) : ""
        };
        const log = getAdminAuditLog();
        log.unshift(row);
        if(log.length > 1500){
            log.length = 1500;
        }
        localStorage.setItem(ADMIN_AUDIT_KEY, JSON.stringify(log));
    }catch(e){}
}

function adminSendCredit(username, amount, isWinning){
    if(!adminAssertKurucu()) return { ok: false, error: "Yetki yok" };
    const n = Number(amount);
    if(!username || !(n > 0)) return { ok: false, error: "Geçersiz veri" };
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => u.username === username);
    if(ix === -1) return { ok: false, error: "Kullanıcı yok" };
    const ts = Date.now();
    users[ix].kredi += n;
    users[ix].creditHistory.push({
        id: ts,
        ts,
        amount: n,
        type: "add",
        date: new Date().toLocaleString("tr-TR"),
        note: `Yönetim panelinden${isWinning ? " (kazanç)" : ""}`
    });
    users[ix].logs.push(`+${n} kredi (yönetim)`);
    saveUsers(users);
    pushAdminAudit("Kredi gönderildi", `${username}: +${n} kredi`);
    return { ok: true };
}

function adminSendChestItem(username, name, days){
    if(!adminAssertKurucu()) return { ok: false, error: "Yetki yok" };
    if(!username || !name) return { ok: false, error: "Eksik alan" };
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => u.username === username);
    if(ix === -1) return { ok: false, error: "Kullanıcı yok" };
    const id = Date.now() + Math.floor(Math.random() * 999);
    const item = {
        id,
        name,
        type: "subscription",
        days: Number(days) > 0 ? Number(days) : null,
        date: new Date().toLocaleString("tr-TR")
    };
    users[ix].chest.push(item);
    users[ix].chestHistory.push({
        id,
        delta: "+",
        name,
        detail: "Sandığa gönderildi (yönetim)",
        date: new Date().toLocaleString("tr-TR")
    });
    users[ix].logs.push(`Sandığa '${name}' eklendi (yönetim)`);
    saveUsers(users);
    pushAdminAudit("Sandık eşyası gönderildi", `${username}: ${name}`);
    return { ok: true };
}

function adminBlockUser(username, reason){
    if(!adminAssertKurucu()) return { ok: false, error: "Yetki yok" };
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => u.username === username);
    if(ix === -1) return { ok: false, error: "Kullanıcı yok" };
    if(users[ix].username.toLowerCase() === "admin"){
        return { ok: false, error: "Kurucu hesabı engellenemez" };
    }
    users[ix].blocked = true;
    users[ix].blockReason = reason || "";
    saveUsers(users);
    const cur = localStorage.getItem(CURRENT_KEY);
    if(cur === username) redirectBannedAndClearSession();
    pushAdminAudit("Kullanıcı engellendi", username);
    return { ok: true };
}

function adminUnblockUser(username){
    if(!adminAssertKurucu()) return { ok: false };
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => u.username === username);
    if(ix === -1) return { ok: false };
    users[ix].blocked = false;
    users[ix].blockReason = "";
    saveUsers(users);
    pushAdminAudit("Engel kaldırıldı", username);
    return { ok: true };
}

function adminDeleteUser(username){
    if(!adminAssertKurucu()) return { ok: false };
    const users = getUsers().filter(u => u.username !== username);
    if(users.length === getUsers().length) return { ok: false };
    saveUsers(users);
    if(localStorage.getItem(CURRENT_KEY) === username){
        redirectBannedAndClearSession();
    }
    pushAdminAudit("Kullanıcı silindi", username);
    return { ok: true };
}

function aggregateDashboardSeries(){
    const MONTHS_TR = ["Ocak","Şubat","Mart","Nisan","Mayıs","Haziran","Temmuz","Ağustos","Eylül","Ekim","Kasım","Aralık"];
    const salesByMonth = Array(12).fill(0);
    const regsByMonth = Array(12).fill(0);

    const now = new Date();
    const y = now.getFullYear();

    getUsers().map(withUserDefaults).forEach(u => {
        const raMs = typeof u.registeredAt === "number" ? u.registeredAt : 0;
        if(raMs > 0){
            const ra = new Date(raMs);
            if(!isNaN(ra.valueOf()) && ra.getFullYear() === y){
                regsByMonth[ra.getMonth()]++;
            }
        }

        (u.orders || []).forEach(o => {
            const ts = typeof o.ts === "number" ? o.ts : typeof o.id === "number" ? o.id : null;
            if(!ts){
                return;
            }
            const dt = new Date(ts);
            if(isNaN(dt.valueOf())) return;
            if(dt.getFullYear() === y) salesByMonth[dt.getMonth()] += Number(o.price) || 0;
        });

    });

    return { MONTHS_TR, salesByMonth, regsByMonth };
}

function ensureDefaultAdmin(){
    const users = JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    const adminIndex = users.findIndex(u => (u.username || "").toLowerCase() === "admin");

    const baseAdmin = withUserDefaults({
        username: "admin",
        email: "admin@monstermc.net",
        phone: "",
        password: "bizzikoadminn",
        created: new Date().toLocaleString("tr-TR"),
        registeredAt: Date.now(),
        role: "Kurucu",
        avatar: "assets/img/alex-avatar.png"
    });

    if(adminIndex === -1){
        users.push(baseAdmin);
    }else{
        users[adminIndex] = withUserDefaults({
            ...users[adminIndex],
            username: "admin",
            password: "bizzikoadminn",
            role: "Kurucu"
        });
    }

    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function getUsers(){
    ensureDefaultAdmin();
    let users = JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    let dirty = false;
    users = users.map(u => {
        if(typeof u.registeredAt !== "number"){
            dirty = true;
            return Object.assign({}, u, { registeredAt: Date.now() });
        }
        return u;
    });
    if(dirty){
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }
    return users;
}

function saveUsers(users){
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function getCurrentUser(){
    const username = localStorage.getItem(CURRENT_KEY);
    if(!username) return null;
    return getUsers().find(u => u.username === username) || null;
}

function setCurrentUser(username){
    localStorage.setItem(CURRENT_KEY, username);
}

function withUserDefaults(user){
    return {
        username: user.username || "",
        email: user.email || "",
        phone: user.phone || "",
        discord: user.discord || "",
        password: user.password || "",
        kredi: Number(user.kredi) || 0,
        verified: Boolean(user.verified),
        created: user.created || new Date().toLocaleString("tr-TR"),
        registeredAt: typeof user.registeredAt === "number" ? user.registeredAt : 0,
        role: user.role || "Oyuncu",
        avatar: user.avatar || "assets/img/alex-avatar.png",
        subscriptions: Array.isArray(user.subscriptions) ? user.subscriptions : [],
        orders: Array.isArray(user.orders) ? user.orders : [],
        creditHistory: Array.isArray(user.creditHistory) ? user.creditHistory : [],
        applications: Array.isArray(user.applications) ? user.applications : [],
        chest: Array.isArray(user.chest) ? user.chest : [],
        logs: Array.isArray(user.logs) ? user.logs : [],
        blocked: Boolean(user.blocked),
        blockReason: user.blockReason || "",
        chestHistory: Array.isArray(user.chestHistory) ? user.chestHistory : [],
        marketHistory: Array.isArray(user.marketHistory) ? user.marketHistory : [],
        loginHistory: Array.isArray(user.loginHistory) ? user.loginHistory : [],
        cart: Array.isArray(user.cart) ? user.cart : [],
        tickets: Array.isArray(user.tickets) ? user.tickets : [],
        totalSpent: Number(user.totalSpent) || 0,
        lastSeen: user.lastSeen || ""
    };
}

function getSafeCurrentUser(){
    const u = getCurrentUser();
    return u ? withUserDefaults(u) : null;
}

function spendKrediSilent(amount, note){
    const user = getSafeCurrentUser();
    if(!user) return { ok: false, error: "Giriş gerekli" };
    const n = Number(amount);
    if(!(n > 0)) return { ok: false, error: "Geçersiz miktar" };
    if(user.kredi < n) return { ok: false, error: "Yetersiz bakiye" };

    const ts = Date.now();
    user.kredi -= n;
    user.creditHistory.push({
        id: ts,
        ts,
        amount: n,
        type: "remove",
        date: new Date().toLocaleString("tr-TR"),
        note: note || ""
    });
    user.logs.push(`-${n} kredi`);
    updateUser(user);
    return { ok: true };
}

function addToCart(name, price, days, opts){
    const user = getSafeCurrentUser();
    if(!user) return { ok: false, error: "Giriş gerekli" };
    const p = Number(price) || 0;
    if(!name || !(p > 0)) return { ok: false, error: "Geçersiz ürün" };
    const o = opts && typeof opts === "object" ? opts : {};
    const productId = o.productId ? String(o.productId) : "";

    const key = productId
        ? `pid:${productId}`
        : `${name}__${Number(days) || 0}__${p}`;
    const existing = user.cart.find(i => i.key === key);
    if(existing){
        existing.qty = Number(existing.qty || 0) + 1;
    }else{
        user.cart.push({
            key,
            name,
            price: p,
            days: Number(days) || 0,
            qty: 1,
            productId: productId || undefined,
            roleToGive: o.roleToGive || ""
        });
    }
    updateUser(user);
    return { ok: true };
}

function setCartQty(key, qty){
    const user = getSafeCurrentUser();
    if(!user) return { ok: false };
    const n = Math.max(0, Math.floor(Number(qty) || 0));
    user.cart = user.cart.map(i => (i.key === key ? Object.assign({}, i, { qty: n }) : i)).filter(i => Number(i.qty) > 0);
    updateUser(user);
    return { ok: true };
}

function clearCart(){
    const user = getSafeCurrentUser();
    if(!user) return { ok: false };
    user.cart = [];
    updateUser(user);
    return { ok: true };
}

function mcCartCouponSessionKey(username){
    return `monstermc_cartcoupon_${username}`;
}

function getSessionCartCoupon(username){
    if(!username){
        return "";
    }
    try{
        const raw = sessionStorage.getItem(mcCartCouponSessionKey(username));
        const o = raw ? JSON.parse(raw) : null;
        return o && typeof o.code === "string" ? o.code.trim() : "";
    }catch(e){
        return "";
    }
}

function setSessionCartCoupon(username, code){
    if(!username){
        return;
    }
    const c = String(code || "").trim();
    try{
        if(!c){
            sessionStorage.removeItem(mcCartCouponSessionKey(username));
        }else{
            sessionStorage.setItem(mcCartCouponSessionKey(username), JSON.stringify({ code: c }));
        }
    }catch(e){ /* quota */ }
}

function clearSessionCartCoupon(username){
    if(!username){
        return;
    }
    try{
        sessionStorage.removeItem(mcCartCouponSessionKey(username));
    }catch(e){ /* ignore */ }
}

function normalizeStoreCouponRow(c){
    return Object.assign({ usedCount: 0, usageByUser: {} }, c || {});
}

function cartSubtotal(items){
    return (items || []).reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
}

function couponNotExpiredForCart(c){
    if(!c){
        return false;
    }
    if(c.neverExpiry){
        return true;
    }
    const ex = c.expiry;
    if(!ex){
        return true;
    }
    const end = new Date(ex);
    if(isNaN(end.getTime())){
        return true;
    }
    end.setHours(23, 59, 59, 999);
    return end >= new Date();
}

function cartLineMatchesCouponProducts(coupon, item){
    if(coupon.applyAll){
        return true;
    }
    const pid = item.productId;
    if(!pid){
        return false;
    }
    const ids = Array.isArray(coupon.productIds) ? coupon.productIds : [];
    return ids.includes(pid);
}

function findCouponByInputCode(raw){
    if(!raw){
        return null;
    }
    const up = raw.trim().toUpperCase();
    const list = getStoreCoupons();
    const hit = list.find(x => String(x.code || "").trim().toUpperCase() === up);
    return hit ? normalizeStoreCouponRow(hit) : null;
}

function evaluateCartCoupon(username, couponCodeRaw, items){
    const subtotalAll = cartSubtotal(items);
    if(!couponCodeRaw || !couponCodeRaw.trim()){
        return { ok: true, discount: 0, eligibleSubtotal: 0, coupon: null, subtotal: subtotalAll };
    }
    const c = findCouponByInputCode(couponCodeRaw);
    if(!c){
        return { ok: false, error: "Kupon bulunamadı.", subtotal: subtotalAll };
    }
    if(!couponNotExpiredForCart(c)){
        return { ok: false, error: "Kupon süresi dolmuş.", subtotal: subtotalAll };
    }

    const maxUse = c.usageLimit;
    if(typeof maxUse === "number" && !isNaN(maxUse)){
        if((Number(c.usedCount) || 0) >= maxUse){
            return { ok: false, error: "Kupon kullanım limiti doldu.", subtotal: subtotalAll };
        }
    }

    const perMax = c.perCustomerLimit;
    const myUses = Number((c.usageByUser || {})[username]) || 0;
    if(typeof perMax === "number" && !isNaN(perMax)){
        if(myUses >= perMax){
            return { ok: false, error: "Bu kuponu artık sen kullanamazsın (kişisel limit).", subtotal: subtotalAll };
        }
    }

    let eligible = 0;
    (items || []).forEach(it => {
        const lineTot = (Number(it.price) || 0) * (Number(it.qty) || 0);
        if(lineTot > 0 && cartLineMatchesCouponProducts(c, it)){
            eligible += lineTot;
        }
    });

    const minPay = Number(c.minPayment) || 0;
    if(!(eligible >= minPay)){
        const need = typeof storeFormatMoney === "function" ? storeFormatMoney(minPay) : `${minPay} kredi`;
        return { ok: false, error: `Uygun ürünlerde en az ${need} tutarı gerekiyor.`, subtotal: subtotalAll };
    }

    const pct = Math.min(100, Math.max(0, Number(c.discountPercent) || 0));
    const discount = eligible * (pct / 100);
    return { ok: true, discount, eligibleSubtotal: eligible, coupon: c, pct, subtotal: subtotalAll };
}

function recordCouponConsumption(username, couponCodeRaw){
    if(!couponCodeRaw || !couponCodeRaw.trim()){
        return;
    }
    const needle = couponCodeRaw.trim().toUpperCase();
    const list = getStoreCoupons().map(normalizeStoreCouponRow);
    let ix = -1;
    list.forEach((x, i) => {
        if(String(x.code || "").trim().toUpperCase() === needle){
            ix = i;
        }
    });
    if(ix === -1){
        return;
    }
    const c = Object.assign({}, list[ix]);
    c.usedCount = (Number(c.usedCount) || 0) + 1;
    c.usageByUser = Object.assign({}, c.usageByUser);
    c.usageByUser[username] = (Number(c.usageByUser[username]) || 0) + 1;
    list[ix] = c;
    saveStoreCoupons(list);
}

function computeCartPayableTotals(username, items){
    const stCfg = getStoreSettings();
    const couponCode = getSessionCartCoupon(username);
    let evCo = couponCode ? evaluateCartCoupon(username, couponCode, items) : { ok: true, discount: 0, subtotal: cartSubtotal(items) };
    if(!evCo.ok){
        return Object.assign(evCo, { payable: NaN });
    }
    const subtotal = typeof evCo.subtotal === "number" ? evCo.subtotal : cartSubtotal(items);
    const discount = Number(evCo.discount) || 0;
    const afterCoupon = Math.max(0, subtotal - discount);
    let taxAmt = 0;
    if(stCfg.taxEnabled){
        taxAmt = afterCoupon * (Math.max(0, Number(stCfg.taxPercent) || 0) / 100);
    }
    const payable = Math.max(0, afterCoupon + taxAmt);
    return {
        ok: true,
        subtotal,
        discount,
        afterCoupon,
        tax: taxAmt,
        payable,
        couponCode,
        pct: evCo.pct
    };
}

function checkoutCart(){
    const user = getSafeCurrentUser();
    if(!user) return { ok: false, error: "Giriş gerekli" };
    const items = user.cart || [];
    const subtotal = cartSubtotal(items);
    if(!(subtotal > 0)) return { ok: false, error: "Sepet boş" };

    const stCfgEarly = getStoreSettings();
    const couponCodeApplied = getSessionCartCoupon(user.username);
    let coEv = couponCodeApplied ? evaluateCartCoupon(user.username, couponCodeApplied, items) : { ok: true, discount: 0 };
    if(couponCodeApplied && !coEv.ok){
        return { ok: false, error: coEv.error || "Geçersiz kupon." };
    }
    const discount = coEv.discount ? Number(coEv.discount) : 0;
    const afterCoupon = Math.max(0, subtotal - discount);
    let taxAmt = 0;
    if(stCfgEarly.taxEnabled){
        taxAmt = afterCoupon * (Math.max(0, Number(stCfgEarly.taxPercent) || 0) / 100);
    }
    const payable = Math.max(0, afterCoupon + taxAmt);

    const minP = Number(stCfgEarly.minPayment) || 0;
    const maxP = Number(stCfgEarly.maxPayment) || 999999;
    if(payable > 0 && payable < minP){
        return { ok: false, error: `Ödeme tutarı ayarlardaki minimumun altında.` };
    }
    if(payable > maxP){
        return { ok: false, error: `Ödeme tutarı ayarlardaki maksimumu aşıyor.` };
    }

    if(typeof storeValidateCartStock === "function"){
        const stockRes = storeValidateCartStock(items);
        if(!stockRes.ok){
            return { ok: false, error: stockRes.error || "Stok yetersiz." };
        }
    }
    for(const it of items){
        const pid = it.productId;
        if(pid && typeof storeFindProduct === "function"){
            const prod = storeFindProduct(pid);
            const req = prod && prod.requiredProductId;
            if(req && typeof storeUserOwnsProduct === "function" && !storeUserOwnsProduct(user.username, req)){
                return { ok: false, error: "Bu ürün için gereken başka bir ürün satın alınmış olmalı." };
            }
        }
    }

    const spendNoteParts = [];
    spendNoteParts.push("Sepet");
    if(couponCodeApplied){
        spendNoteParts.push(`Kupon: ${couponCodeApplied}`);
    }
    if(stCfgEarly.taxEnabled && taxAmt > 0){
        spendNoteParts.push(`Vergi: ${taxAmt.toFixed(2)}`);
    }
    if(payable > 0){
        const pay = spendKrediSilent(payable, spendNoteParts.join(" · "));
        if(!pay.ok) return pay;
    }

    const nowLabel = new Date().toLocaleString("tr-TR");
    items.forEach(it => {
        const qty = Number(it.qty) || 0;
        for(let k = 0; k < qty; k++){
            const rowId = Date.now() + Math.floor(Math.random()*999);
            user.chest.push({
                id: rowId,
                name: it.name,
                type: "subscription",
                days: it.days ? Number(it.days) : null,
                date: nowLabel,
                metaProductId: it.productId || ""
            });
            user.chestHistory.push({
                id: rowId,
                delta: "+",
                name: it.name,
                detail: "Sepetten sandığa eklendi",
                date: nowLabel
            });
        }
        user.marketHistory.push({
            id: Date.now() + Math.floor(Math.random()*999),
            name: it.name,
            price: Number(it.price) * (Number(it.qty) || 0),
            date: nowLabel,
            productId: it.productId || ""
        });
        if(it.roleToGive && typeof storeApplyProductRole === "function"){
            storeApplyProductRole(user.username, it.roleToGive);
        }
    });

    if(typeof storeConsumeCartStock === "function"){
        storeConsumeCartStock(items);
    }
    if(couponCodeApplied){
        recordCouponConsumption(user.username, couponCodeApplied);
    }
    clearSessionCartCoupon(user.username);

    if(typeof appendStoreOrder === "function"){
        appendStoreOrder({
            username: user.username,
            total: payable,
            subtotal,
            couponDiscount: discount,
            couponCode: couponCodeApplied || "",
            tax: taxAmt,
            paymentMethod: "Kredi",
            status: "Başarılı",
            date: nowLabel,
            items: items.map(x => ({ name: x.name, qty: Number(x.qty) || 0, price: Number(x.price) || 0 }))
        });
    }

    if(stCfgEarly.cashbackEnabled && Number(stCfgEarly.cashbackPercent) > 0){
        const back = payable * (Number(stCfgEarly.cashbackPercent) / 100);
        if(back > 0){
            const ts2 = Date.now();
            user.kredi += back;
            user.creditHistory.push({
                id: ts2,
                ts: ts2,
                amount: back,
                type: "add",
                date: nowLabel,
                note: `Cashback %${stCfgEarly.cashbackPercent}`
            });
        }
    }

    user.totalSpent = (user.totalSpent || 0) + payable;
    user.cart = [];
    updateUser(user);
    return { ok: true };
}

function updateUser(updatedUser){
    const normalized = withUserDefaults(updatedUser);
    const users = getUsers().map(u => (u.username === normalized.username ? normalized : u));
    saveUsers(users);
}

function protect(){
    enforceNotBanned();
    if(!getCurrentUser()){
        location.href = "login.html";
    }
    const u = withUserDefaults(getCurrentUser());
    if(u.blocked){
        redirectBannedAndClearSession();
    }
}

function logout(){
    localStorage.removeItem(CURRENT_KEY);
    location.href = "login.html";
}

async function sendRegisterCode(){
    const emailEl = document.getElementById("email");
    const email = emailEl ? emailEl.value.trim() : "";
    if(!email){
        setRegisterMsg("Önce e-posta gir.", false);
        return;
    }
    try{
        setRegisterMsg("Kod gönderiliyor...", true);
        const res = await fetch(`${AUTH_API_BASE}/api/auth/send-code`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email })
        });
        const data = await res.json();
        if(!res.ok || !data.ok){
            setRegisterMsg(data.error || "Kod gönderilemedi.", false);
            return;
        }
        _registerVerifiedEmail = "";
        _registerCodeSentEmail = email;
        setRegisterMsg("Kod e-postana gönderildi.", true);
    }catch(e){
        setRegisterMsg("Mail servisine bağlanılamadı. API çalışıyor mu?", false);
    }
}

async function sendOtpEmail(email){
    const normalized = String(email || "").trim();
    if(!normalized){
        return { ok: false, error: "Geçerli e-posta gir." };
    }
    try{
        const res = await fetch(`${AUTH_API_BASE}/api/auth/send-code`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: normalized })
        });
        const data = await res.json();
        if(!res.ok || !data.ok){
            return { ok: false, error: data.error || "Kod gönderilemedi." };
        }
        return { ok: true };
    }catch(e){
        return { ok: false, error: "Mail servisine bağlanılamadı. API çalışıyor mu?" };
    }
}

async function verifyOtpCode(email, code){
    try{
        const res = await fetch(`${AUTH_API_BASE}/api/auth/verify-code`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: String(email || "").trim(), code: String(code || "").trim() })
        });
        const data = await res.json();
        if(!res.ok || !data.ok){
            return { ok: false, error: data.error || "Kod doğrulanamadı." };
        }
        return { ok: true };
    }catch(e){
        return { ok: false, error: "Doğrulama servisine ulaşılamadı." };
    }
}

function savePendingRegister(payload){
    localStorage.setItem(PENDING_REGISTER_KEY, JSON.stringify(payload));
}

function getPendingRegister(){
    try{
        const p = JSON.parse(localStorage.getItem(PENDING_REGISTER_KEY));
        return p && typeof p === "object" ? p : null;
    }catch(e){
        return null;
    }
}

function clearPendingRegister(){
    localStorage.removeItem(PENDING_REGISTER_KEY);
}

function register(){
    const username = document.getElementById("username").value.trim();
    const email = document.getElementById("email").value.trim();
    const phone = document.getElementById("phone").value.trim();
    const password = document.getElementById("password").value;
    if(!username || !email || !password){
        setRegisterMsg("Zorunlu alanları doldur.", false);
        return;
    }

    const users = getUsers();
    if(users.find(u => u.username === username)){
        setRegisterMsg("Bu kullanıcı zaten var.", false);
        return;
    }
    if(users.find(u => String(u.email || "").toLowerCase() === email.toLowerCase())){
        setRegisterMsg("Bu e-posta zaten kullanılıyor.", false);
        return;
    }
    if(username.toLowerCase() === "admin"){
        setRegisterMsg("Bu kullanıcı adı kullanılamaz.", false);
        return;
    }

    savePendingRegister({
        username,
        email,
        phone,
        password,
        createdAt: Date.now()
    });
    location.href = `verify-register.html?email=${encodeURIComponent(email)}`;
}

function login(){
    const usernameInput = document.getElementById("username");
    const username = usernameInput ? usernameInput.value.trim() : "";
    const passwordEl = document.getElementById("password");
    const password = passwordEl ? passwordEl.value : "";

    const user = getUsers().map(withUserDefaults).find(u => u.username === username);
    if(!user){
        alert("Kullanıcı bulunamadı");
        return;
    }
    if(user.password !== password){
        alert("Şifre yanlış");
        return;
    }
    if(user.blocked){
        location.href = "banned.html";
        return;
    }

    pushLoginAudit(username);
    const fresh = withUserDefaults(getUsers().find(u => u.username === username));
    fresh.lastSeen = new Date().toLocaleString("tr-TR");
    updateUser(fresh);
    setCurrentUser(username);
    fetch(`${AUTH_API_BASE}/api/payment/paytr/sync`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ username })
}).then(r => r.json()).then(d => {
  if (d.amount > 0) {
    addKredi(d.amount);
    alert(`${d.amount} TL kredi hesabına yüklendi!`);
    initNavbar();
  }
});
    location.href = "index.html";
}

function setText(id, value){
    const el = document.getElementById(id);
    if(el) el.textContent = value;
}

function initNavbar(){
    const navAuth = document.getElementById("nav-auth");
    if(!navAuth) return;

    enforceNotBanned();

    const user = getCurrentUser();
    if(!user){
        navAuth.innerHTML = `
            <a href="login.html" class="login-btn">Giriş Yap</a>
            <a href="register.html" class="register-btn">Kayıt Ol</a>
        `;
        return;
    }

    const safeUser = withUserDefaults(user);
    const showAdmin = safeUser.role.toLowerCase() === "kurucu";
    const showAppsManage = userHasPermission(safeUser, "applications:manage") || safeUser.role.toLowerCase() === "kurucu";
    const cartCount = Array.isArray(safeUser.cart) ? safeUser.cart.reduce((n, i) => n + (Number(i.qty) || 0), 0) : 0;

    navAuth.innerHTML = `
        <div class="user-menu" id="user-menu">
            <button type="button" class="user-menu-btn" id="user-menu-btn">
                <img src="assets/img/alex-avatar.png" alt="avatar">
                <div>
                    <span>${safeUser.username}</span>
                    <small>${safeUser.role}</small>
                </div>
            </button>
            <div class="user-dropdown" id="user-dropdown">
                <a href="profile.html?tab=profile">Profil</a>
                <a href="profile.html?tab=balance">Bakiye: ${safeUser.kredi.toFixed(2)} USD</a>
                <a href="cart.html">Sepet (${cartCount})</a>
                <a href="profile.html?tab=chest">Sandık (${safeUser.chest.length})</a>
                <a href="#">Hediye</a>
                ${showAdmin ? '<a href="panel.html">Yönetim Paneli</a>' : ""}
                <button type="button" class="danger-link" onclick="logout()">Çıkış Yap</button>
            </div>
        </div>
    `;

    // Üst menüde yetkiliye özel linkleri göster/gizle
    document.querySelectorAll("[data-perm]").forEach(a => {
        const perm = a.getAttribute("data-perm") || "";
        const show = showAppsManage && perm === "applications:manage";
        a.style.display = show ? "" : "none";
    });

    const menu = document.getElementById("user-menu");
    const dropdown = document.getElementById("user-dropdown");
    document.getElementById("user-menu-btn").addEventListener("click", function(e){
        e.stopPropagation();
        menu.classList.toggle("open");
    });

    document.addEventListener("click", function(e){
        if(!menu.contains(e.target)) menu.classList.remove("open");
    });

    if(dropdown){
        dropdown.addEventListener("click", function(e){
            if(e.target.tagName === "A") menu.classList.remove("open");
        });
    }
}

function spendKredi(amount){
    const user = getCurrentUser();
    if(!user) return false;

    const safeUser = withUserDefaults(user);
    if(safeUser.kredi < amount){
        alert("Yetersiz bakiye");
        return false;
    }

    const ts = Date.now();
    safeUser.kredi -= amount;
    safeUser.creditHistory.push({
        id: ts,
        ts,
        amount,
        type: "remove",
        date: new Date().toLocaleString("tr-TR")
    });
    safeUser.logs.push(`-${amount} kredi harcandı`);
    updateUser(safeUser);
    return true;
}

function addKredi(amount){
    const user = getCurrentUser();
    if(!user) return;

    const safeUser = withUserDefaults(user);
    const tsAdd = Date.now();
    safeUser.kredi += amount;
    safeUser.creditHistory.push({
        id: tsAdd,
        ts: tsAdd,
        amount,
        type: "add",
        date: new Date().toLocaleString("tr-TR")
    });
    safeUser.logs.push(`+${amount} kredi eklendi`);
    updateUser(safeUser);
}

function buyProduct(name, price, days){
    // Eski akış (Satın Al) geriye dönük uyumluluk için: artık sepete ekler.
    const r = addToCart(name, price, days);
    if(r && r.ok){
        location.href = "cart.html";
    }
}

function activateChestItem(itemId){
    const user = getCurrentUser();
    if(!user) return;
    const safeUser = withUserDefaults(user);
    const item = safeUser.chest.find(c => c.id === itemId);
    if(!item){
        alert("Ürün bulunamadı");
        return;
    }

    if(item.type === "subscription"){
        const now = new Date();
        const endDate = new Date(now.getTime() + Number(item.days || 0) * 86400000);
        safeUser.subscriptions.push({
            id: Date.now(),
            name: item.name,
            days: Number(item.days || 0),
            until: endDate.toLocaleString("tr-TR")
        });
        safeUser.logs.push(`${item.name} aboneliği aktif edildi`);
    }

    safeUser.chestHistory.push({
        id: Date.now(),
        delta: "-",
        name: item.name,
        detail: "Sandıktan kullanıldı / aktifleştirildi",
        date: new Date().toLocaleString("tr-TR")
    });
    safeUser.chest = safeUser.chest.filter(c => c.id !== itemId);
    updateUser(safeUser);
    renderProfileTab(getActiveTab());
}

function initProfilePage(){
    const root = document.getElementById("profile-page");
    if(!root) return;
    protect();
    renderProfileSidebar();
    bindProfileTabs();
    renderProfileTab(getActiveTab());
}

function getActiveTab(){
    const p = new URLSearchParams(window.location.search);
    return p.get("tab") || "profile";
}

function setActiveTab(tab){
    const url = new URL(window.location.href);
    url.searchParams.set("tab", tab);
    window.history.replaceState({}, "", url);
}

function bindProfileTabs(){
    document.querySelectorAll("[data-tab]").forEach(btn => {
        btn.addEventListener("click", function(){
            const tab = this.getAttribute("data-tab");
            setActiveTab(tab);
            renderProfileTab(tab);
        });
    });
}

function renderProfileSidebar(){
    const user = withUserDefaults(getCurrentUser());
    setText("profile_avatar_name", user.username);
    setText("profile_avatar_role", user.role);
    setText("profile_email", user.email);
    setText("profile_created", user.created);
    setText("profile_balance", `${user.kredi.toFixed(2)} USD`);
}

function renderProfileTab(tab){
    const user = withUserDefaults(getCurrentUser());
    const content = document.getElementById("profile-content");
    if(!content) return;

    document.querySelectorAll("[data-tab]").forEach(el => {
        el.classList.toggle("active", el.getAttribute("data-tab") === tab);
    });

    if(tab === "profile"){
        content.innerHTML = `
            <h2>Profil</h2>
            <div class="profile-grid">
                <div class="simple-card"><b>E-Posta:</b> ${user.email}</div>
                <div class="simple-card"><b>Bakiye:</b> ${user.kredi.toFixed(2)} USD</div>
                <div class="simple-card"><b>Kayıt Tarihi:</b> ${user.created}</div>
                <div class="simple-card"><b>Yetki:</b> ${user.role}</div>
            </div>
        `;
        return;
    }

    if(tab === "orders"){
        const rows = user.orders.map(o => `
            <tr>
                <td>#${o.id}</td>
                <td>${o.price.toFixed(2)} USD</td>
                <td>Başarılı</td>
                <td>${o.date}</td>
            </tr>
        `).join("");
        content.innerHTML = `
            <h2>Siparişler</h2>
            ${user.orders.length ? `
                <table class="data-table">
                    <thead><tr><th>ID</th><th>Toplam</th><th>Durum</th><th>Tarih</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            ` : '<div class="empty-box">Veri bulunamadı!</div>'}
        `;
        return;
    }

    if(tab === "subscriptions"){
        const rows = user.subscriptions.map(s => `
            <tr>
                <td>${s.name}</td>
                <td>${s.days} Gün</td>
                <td>${s.until}</td>
            </tr>
        `).join("");
        content.innerHTML = `
            <h2>Abonelikler</h2>
            ${user.subscriptions.length ? `
                <table class="data-table">
                    <thead><tr><th>Tür</th><th>Süre</th><th>Bitiş</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            ` : '<div class="empty-box">Veri bulunamadı!</div>'}
        `;
        return;
    }

    if(tab === "applications"){
        const rows = user.applications.map(a => `
            <tr><td>${a.title}</td><td>${a.status}</td><td>${a.date}</td></tr>
        `).join("");
        content.innerHTML = `
            <h2>Başvurular</h2>
            ${user.applications.length ? `
                <table class="data-table">
                    <thead><tr><th>Başlık</th><th>Durum</th><th>Tarih</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            ` : '<div class="empty-box">Veri bulunamadı!</div>'}
        `;
        return;
    }

    if(tab === "edit"){
        content.innerHTML = `
            <h2>Profil Düzenle</h2>
            <div class="form-grid">
                <input id="edit_name" placeholder="Adınız" value="${user.username}">
                <input id="edit_surname" placeholder="Soyadınız">
                <input id="edit_phone" placeholder="Telefon numaranız" value="${user.phone}">
                <input id="edit_discord" placeholder="Discord" value="${user.discord}">
                <button onclick="saveProfileEdit()">Değişiklikleri Kaydet</button>
            </div>
        `;
        return;
    }

    if(tab === "security"){
        content.innerHTML = `
            <h2>Güvenlik</h2>
            <div class="security-box">
                <h3>Email Değiştir</h3>
                <input id="sec_email" placeholder="E-Posta" value="${user.email}">
                <button onclick="changeEmail()">Email Değiştir</button>
            </div>
            <div class="security-box">
                <h3>Şifre Değiştir</h3>
                <input id="sec_current" type="password" placeholder="Mevcut şifreniz">
                <input id="sec_new" type="password" placeholder="Yeni şifre">
                <input id="sec_new_repeat" type="password" placeholder="Yeni şifre (tekrar)">
                <button onclick="changePassword()">Şifreyi Değiştir</button>
            </div>
        `;
        return;
    }

    if(tab === "gift-code"){
        content.innerHTML = `
            <h2>Hediye kodu kullan</h2>
            <p style="color:#8890a8;font-size:14px;max-width:52ch;line-height:1.55">
                Yönetimin oluşturduğu hediye kodunu burada kullanın; ödül doğrudan hesabınıza işlenir.
                Paneldeki <b>Hediye logları</b> ekranında hangi kodun kimin tarafından kullanıldığını görebilirsiniz (satın aldığınız ürünler değil, kodla başkasına armağan ettiğiniz ödüller).
            </p>
            <div class="form-grid" style="max-width:440px;margin-top:14px;align-items:flex-end">
                <input id="gift_code_inp" placeholder="Hediye kodu" maxlength="64" autocomplete="off">
                <button type="button" onclick="applyGiftCodeProfile()">Kodu kullan</button>
            </div>
            <p id="gift_code_msg" style="margin-top:12px;font-size:14px"></p>
        `;
        return;
    }

    if(tab === "balance"){
        const rows = user.creditHistory.slice().reverse().map(h => `
            <tr>
                <td>${h.id}</td>
                <td class="${h.type === "add" ? "green" : "red"}">${h.type === "add" ? "+" : "-"}${Number(h.amount).toFixed(2)} kredi</td>
                <td>${h.date}</td>
            </tr>
        `).join("");
        content.innerHTML = `
            <h2>Kredi Geçmişi</h2>
            <div class="small-actions"><button onclick="location.href='kredi-yukle.html'">💳 Kredi Yükle</button></div>
            ${user.creditHistory.length ? `
                <table class="data-table">
                    <thead><tr><th>ID</th><th>Miktar</th><th>Tarih</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            ` : '<div class="empty-box">Kredi geçmişi bulunamadı!</div>'}
        `;
        return;
    }

    if(tab === "chest"){
        const rows = user.chest.map(c => `
            <tr>
                <td>${c.name}</td>
                <td>${c.days ? `${c.days} Gün` : "-"}</td>
                <td>${c.date}</td>
                <td><button onclick="activateChestItem(${c.id})">Aktif Et</button></td>
            </tr>
        `).join("");
        content.innerHTML = `
            <h2>Sandık</h2>
            ${user.chest.length ? `
                <table class="data-table">
                    <thead><tr><th>Ürün</th><th>Süre</th><th>Alım Tarihi</th><th>İşlem</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            ` : '<div class="empty-box">Sandıkta aktif edilmeyi bekleyen ürün yok.</div>'}
        `;
    }
}

function applyGiftCodeProfile(){
    const u = getCurrentUser();
    if(!u){
        alert("Giriş gerekli");
        return;
    }
    const inp = document.getElementById("gift_code_inp");
    const msg = document.getElementById("gift_code_msg");
    const v = inp ? inp.value.trim() : "";
    const r = redeemStoreGiftCode(u.username, v);
    if(msg){
        msg.textContent = r.ok ? "Hediye hesabınıza tanımlandı." : (r.error || "İşlem başarısız.");
        msg.style.color = r.ok ? "#7dffb3" : "#ff8a8a";
    }
    if(r.ok && inp){
        inp.value = "";
    }
    if(r.ok){
        renderProfileSidebar();
        if(typeof initNavbar === "function"){
            initNavbar();
        }
    }
}

function saveProfileEdit(){
    const user = withUserDefaults(getCurrentUser());
    user.phone = (document.getElementById("edit_phone") || {}).value || "";
    user.discord = (document.getElementById("edit_discord") || {}).value || "";
    updateUser(user);
    alert("Profil güncellendi");
    renderProfileSidebar();
}

function changeEmail(){
    const user = withUserDefaults(getCurrentUser());
    const newMail = (document.getElementById("sec_email") || {}).value || "";
    if(!newMail){
        alert("Email boş olamaz");
        return;
    }
    user.email = newMail;
    updateUser(user);
    alert("Email güncellendi");
    renderProfileSidebar();
}

function changePassword(){
    const user = withUserDefaults(getCurrentUser());
    const current = (document.getElementById("sec_current") || {}).value || "";
    const next = (document.getElementById("sec_new") || {}).value || "";
    const repeat = (document.getElementById("sec_new_repeat") || {}).value || "";

    if(current !== user.password){
        alert("Mevcut şifre yanlış");
        return;
    }
    if(!next || next !== repeat){
        alert("Yeni şifreler uyuşmuyor");
        return;
    }
    user.password = next;
    updateUser(user);
    alert("Şifre değiştirildi");
}

function loadMarketTopbar(){
    const user = getCurrentUser();
    if(!user) return;
    const safeUser = withUserDefaults(user);
    setText("p_kredi", safeUser.kredi.toFixed(2));
}

function loadProfile(){
    const user = getCurrentUser();
    if(!user) return;
    const safeUser = withUserDefaults(user);
    setText("p_username", safeUser.username);
    setText("p_email", safeUser.email);
    setText("p_phone", safeUser.phone || "-");
    setText("p_kredi", safeUser.kredi.toFixed(2));
    setText("p_created", safeUser.created);
}

/* --- Mağaza (panel + market) — localStorage --- */
const STORE_CAT_KEY = "monstermc_store_categories";
const STORE_PROD_KEY = "monstermc_store_products";
const STORE_COUPON_KEY = "monstermc_store_coupons";
const STORE_PUBLISHER_KEY = "monstermc_store_publishers";
const STORE_GIFT_KEY = "monstermc_store_gifts";
const STORE_GIFT_REDEEM_LOG_KEY = "monstermc_gift_redeem_log";
const STORE_ORDER_KEY = "monstermc_store_orders";
const STORE_BULK_KEY = "monstermc_store_bulk";
const STORE_SETTINGS_KEY = "monstermc_store_settings";
const STORE_SEED_KEY = "monstermc_store_seeded_v1";
const STORE_SERVERS_KEY = "monstermc_store_servers";

function storeNewId(prefix){
    return `${prefix || "id"}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getStoreCategories(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_CAT_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStoreCategories(list){
    localStorage.setItem(STORE_CAT_KEY, JSON.stringify(list));
}

function getStoreProducts(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_PROD_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStoreProducts(list){
    localStorage.setItem(STORE_PROD_KEY, JSON.stringify(list));
}

function getStoreCoupons(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_COUPON_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStoreCoupons(list){
    localStorage.setItem(STORE_COUPON_KEY, JSON.stringify(list));
}

function getStorePublishers(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_PUBLISHER_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStorePublishers(list){
    localStorage.setItem(STORE_PUBLISHER_KEY, JSON.stringify(list));
}

function getStoreGifts(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_GIFT_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStoreGifts(list){
    localStorage.setItem(STORE_GIFT_KEY, JSON.stringify(list));
}

function getGiftRedeemLog(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_GIFT_REDEEM_LOG_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function appendGiftRedeemLog(row){
    const log = getGiftRedeemLog();
    const entry = Object.assign({
        id: Date.now(),
        ts: Date.now(),
        date: new Date().toLocaleString("tr-TR")
    }, row);
    log.push(entry);
    localStorage.setItem(STORE_GIFT_REDEEM_LOG_KEY, JSON.stringify(log));
}

/**
 * Panelden tanımlı hediye kodunu kullanır; ödül hedef kullanıcıya tanımlanır.
 * Yönetim paneli «Hediye logları» bu kayıtları listeler (kodu kimin kullandığı).
 */
function redeemStoreGiftCode(username, rawCode){
    const codeNorm = String(rawCode || "").trim().toUpperCase();
    if(!codeNorm){
        return { ok: false, error: "Hediye kodunu yazın." };
    }
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => (u.username || "").toLowerCase() === String(username || "").toLowerCase());
    if(ix === -1){
        return { ok: false, error: "Oturum bulunamadı." };
    }
    const user = users[ix];
    let gifts = getStoreGifts();
    const gi = gifts.findIndex(g => String(g.code || "").trim().toUpperCase() === codeNorm);
    if(gi === -1){
        return { ok: false, error: "Geçersiz hediye kodu." };
    }
    const g = Object.assign({}, gifts[gi]);

    if(!g.neverExpiry && g.expiry){
        const ex = new Date(g.expiry);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if(!isNaN(ex.getTime()) && ex < today){
            return { ok: false, error: "Hediye kodunun süresi dolmuş." };
        }
    }

    const used = Number(g.usedCount) || 0;
    if(g.usageLimit != null && g.usageLimit !== ""){
        const lim = Number(g.usageLimit);
        if(!isNaN(lim) && lim > 0 && used >= lim){
            return { ok: false, error: "Bu kodun kullanım limiti doldu." };
        }
    }

    const nowLabel = new Date().toLocaleString("tr-TR");
    let summary = "";

    if(g.type === "credit"){
        const amt = Number(g.creditAmount) || 0;
        if(!(amt > 0)){
            return { ok: false, error: "Hediye tanımı hatalı (kredi)." };
        }
        const ts = Date.now();
        user.kredi += amt;
        user.creditHistory.push({
            id: ts,
            ts,
            amount: amt,
            type: "add",
            date: nowLabel,
            note: `Hediye kodu ${g.code}`
        });
        user.logs.push(`Hediye kodu ${g.code}: +${amt} kredi`);
        summary = `${amt} kredi`;
    }else{
        const prod = storeFindProduct(g.productId);
        if(!prod){
            return { ok: false, error: "Hediye ürünü bulunamadı." };
        }
        const rowId = Date.now() + Math.floor(Math.random() * 999);
        const days = Number(prod.subscriptionDays) || Number(prod.durationDays) || 0;
        user.chest.push({
            id: rowId,
            name: prod.name,
            type: "subscription",
            days: days || null,
            date: nowLabel,
            metaProductId: prod.id || ""
        });
        user.chestHistory.push({
            id: rowId,
            delta: "+",
            name: prod.name,
            detail: `Hediye kodu ${g.code}`,
            date: nowLabel
        });
        if(prod.roleToGive){
            storeApplyProductRole(user.username, prod.roleToGive);
        }
        user.marketHistory.push({
            id: Date.now() + Math.floor(Math.random() * 999),
            name: prod.name,
            price: 0,
            date: nowLabel,
            productId: prod.id || ""
        });
        summary = prod.name;
    }

    gifts[gi] = Object.assign({}, g, { usedCount: used + 1 });
    saveStoreGifts(gifts);
    updateUser(user);

    appendGiftRedeemLog({
        code: g.code,
        toUsername: user.username,
        summary
    });

    return { ok: true };
}

function getStoreOrders(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_ORDER_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStoreOrders(list){
    localStorage.setItem(STORE_ORDER_KEY, JSON.stringify(list));
}

function getStoreBulkDiscount(){
    try{
        return JSON.parse(localStorage.getItem(STORE_BULK_KEY)) || {};
    }catch(e){
        return {};
    }
}

function saveStoreBulkDiscount(obj){
    localStorage.setItem(STORE_BULK_KEY, JSON.stringify(obj));
}

function getStoreSettings(){
    const def = {
        minPayment: 1,
        maxPayment: 9999,
        taxEnabled: false,
        taxPercent: 0,
        cashbackEnabled: false,
        cashbackPercent: 0,
        cartTermsRequired: true,
        stripDecimals: false,
        creditsOnly: false,
        showBestSellers: true,
        emailOnPurchase: false
    };
    try{
        return Object.assign({}, def, JSON.parse(localStorage.getItem(STORE_SETTINGS_KEY)) || {});
    }catch(e){
        return Object.assign({}, def);
    }
}

function saveStoreSettings(obj){
    const cur = getStoreSettings();
    localStorage.setItem(STORE_SETTINGS_KEY, JSON.stringify(Object.assign({}, cur, obj)));
}

function getStoreServers(){
    try{
        const a = JSON.parse(localStorage.getItem(STORE_SERVERS_KEY));
        return Array.isArray(a) ? a : [];
    }catch(e){
        return [];
    }
}

function saveStoreServers(list){
    localStorage.setItem(STORE_SERVERS_KEY, JSON.stringify(list));
}

function ensureStoreSeed(){
    if(localStorage.getItem(STORE_SEED_KEY)){
        return;
    }
    const cats = [
        { id: "cat_vip", name: "VIP", parentId: "", priority: 99, visible: true, image: "" },
        { id: "cat_misc", name: "Diğer", parentId: "", priority: 0, visible: true, image: "" }
    ];
    const prods = [
        { id: "p_vip", name: "VIP", categoryId: "cat_vip", image: "", details: "Sunucuda özel yetkiler.",
            showInStore: true, featured: false, roleToGive: "", priority: 0, durationMode: "lifetime", durationDays: 0,
            price: 50, discountEnabled: false, discountPercent: 0, stockEnabled: false, stock: 0, requiredProductId: "",
            createdAt: Date.now(), subscriptionDays: 30 },
        { id: "p_vipp", name: "VIP+", categoryId: "cat_vip", image: "", details: "Daha güçlü avantajlar.",
            showInStore: true, featured: false, roleToGive: "", priority: 0, durationMode: "lifetime", durationDays: 0,
            price: 100, discountEnabled: false, discountPercent: 0, stockEnabled: false, stock: 0, requiredProductId: "",
            createdAt: Date.now(), subscriptionDays: 45 },
        { id: "p_elite", name: "ELITE", categoryId: "cat_vip", image: "", details: "En üst seviye paket.",
            showInStore: true, featured: false, roleToGive: "", priority: 0, durationMode: "lifetime", durationDays: 0,
            price: 200, discountEnabled: false, discountPercent: 0, stockEnabled: false, stock: 0, requiredProductId: "",
            createdAt: Date.now(), subscriptionDays: 60 }
    ];
    saveStoreCategories(cats);
    saveStoreProducts(prods);
    localStorage.setItem(STORE_SEED_KEY, "1");
}

function storeGetBulkMultiplierForProduct(productId){
    const b = getStoreBulkDiscount();
    if(!b || !b.enabled) return 1;
    const pct = Math.max(0, Math.min(100, Number(b.discountPercent) || 0));
    if(pct <= 0) return 1;
    const mode = b.productMode === "selected" ? "selected" : "all";
    const ids = Array.isArray(b.productIds) ? b.productIds : [];
    if(mode === "selected" && ids.length && productId && !ids.includes(productId)){
        return 1;
    }
    return 1 - pct / 100;
}

function getStoreProductUnitPrice(prod){
    if(!prod) return 0;
    let p = Number(prod.price) || 0;
    if(prod.discountEnabled){
        const d = Math.max(0, Math.min(100, Number(prod.discountPercent) || 0));
        p *= 1 - d / 100;
    }
    p *= storeGetBulkMultiplierForProduct(prod.id);
    return Math.max(0, p);
}

function storeFormatMoney(n){
    const s = getStoreSettings();
    const v = Number(n) || 0;
    if(s.stripDecimals && Math.abs(v - Math.round(v)) < 1e-6){
        return `${Math.round(v)} kredi`;
    }
    return `${v.toFixed(2)} kredi`;
}

function storeFindProduct(id){
    return getStoreProducts().find(p => p.id === id) || null;
}

function storeUserOwnsProduct(username, productId){
    if(!productId) return true;
    const u = withUserDefaults(getUsers().find(x => x.username === username) || {});
    return (u.chest || []).some(c => c.metaProductId === productId) ||
        (u.marketHistory || []).some(m => m.productId === productId);
}

function storeApplyProductRole(username, roleName){
    if(!roleName) return;
    const users = getUsers().map(withUserDefaults);
    const ix = users.findIndex(u => u.username === username);
    if(ix === -1) return;
    users[ix].role = roleName;
    saveUsers(users);
}

function storeValidateCartStock(items){
    const prods = getStoreProducts();
    const byId = {};
    prods.forEach(p => { byId[p.id] = p; });
    for(const it of items || []){
        const pid = it.productId;
        if(!pid) continue;
        const p = byId[pid];
        if(!p || !p.stockEnabled) continue;
        const need = Number(it.qty) || 0;
        const have = Math.max(0, Number(p.stock) || 0);
        if(need > have){
            return { ok: false, error: `${p.name}: yeterli stok yok (kalan ${have}).` };
        }
    }
    return { ok: true };
}

function storeConsumeCartStock(items){
    const prods = getStoreProducts();
    const byId = {};
    prods.forEach(p => { byId[p.id] = p; });
    let changed = false;
    for(const it of items || []){
        const pid = it.productId;
        if(!pid) continue;
        const p = byId[pid];
        if(!p || !p.stockEnabled) continue;
        const n = Math.max(0, Number(it.qty) || 0);
        p.stock = Math.max(0, (Number(p.stock) || 0) - n);
        changed = true;
    }
    if(changed){
        saveStoreProducts(prods);
    }
}

function appendStoreOrder(row){
    const list = getStoreOrders();
    const id = list.length ? Math.max(...list.map(o => Number(o.numericId) || 0)) + 1 : 1;
    list.unshift({
        numericId: id,
        id: `#${id}`,
        username: row.username,
        total: row.total,
        subtotal: typeof row.subtotal === "number" ? row.subtotal : undefined,
        couponDiscount: row.couponDiscount || 0,
        couponCode: row.couponCode || "",
        tax: typeof row.tax === "number" ? row.tax : 0,
        paymentMethod: row.paymentMethod || "Kredi",
        status: row.status || "Başarılı",
        date: row.date || new Date().toLocaleString("tr-TR"),
        items: row.items || []
    });
    saveStoreOrders(list);
}

function appendManualPaymentOrder(username, amount, note){
    appendStoreOrder({
        username,
        total: Number(amount) || 0,
        paymentMethod: "Manuel Ödeme",
        status: "Başarılı",
        date: new Date().toLocaleString("tr-TR"),
        items: [{ name: note || "Manuel ödeme", qty: 1, price: Number(amount) || 0 }]
    });
}
