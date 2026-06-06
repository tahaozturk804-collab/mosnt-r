/* Sepet / Ödeme ekranı */
(function(){
    "use strict";

    function esc(s){
        return String(s == null ? "" : s)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function toast(msg, isErr){
        const t = document.getElementById("cart-toast");
        if(!t) return;
        t.className = "toast" + (isErr ? " err" : "");
        t.textContent = msg;
        t.classList.add("show");
        window.setTimeout(() => t.classList.remove("show"), 3400);
    }

    function calcTotal(cart){
        return (cart || []).reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.qty) || 0), 0);
    }

    function fmtMoney(n){
        if(typeof storeFormatMoney === "function"){
            return storeFormatMoney(n);
        }
        return `${(Number(n) || 0).toFixed(2)} kredi`;
    }

    function storeCfg(){
        return typeof getStoreSettings === "function" ? getStoreSettings() : {};
    }

    function totalsForUser(user){
        const cfg = storeCfg();
        const codeRaw = typeof getSessionCartCoupon === "function" ? getSessionCartCoupon(user.username) : "";
        let co = codeRaw ? evaluateCartCoupon(user.username, codeRaw, user.cart || []) : { ok: true, discount: 0, subtotal: calcTotal(user.cart) };
        if(codeRaw && !co.ok){
            return { cfg, codeRaw, coErr: co.error || "", subtotal: calcTotal(user.cart), discount: 0, tax: 0, payable: calcTotal(user.cart), invalidCoupon: true };
        }
        if(typeof computeCartPayableTotals === "function"){
            return Object.assign({ cfg, codeRaw: codeRaw || "", coErr: "" }, computeCartPayableTotals(user.username, user.cart || []));
        }
        const subtotal = typeof co.subtotal === "number" ? co.subtotal : calcTotal(user.cart);
        const discount = Number(co.discount) || 0;
        const after = Math.max(0, subtotal - discount);
        let taxAmt = 0;
        if(cfg.taxEnabled){
            taxAmt = after * (Math.max(0, Number(cfg.taxPercent) || 0) / 100);
        }
        return { cfg, codeRaw: codeRaw || "", coErr: "", subtotal, discount, tax: taxAmt, payable: Math.max(0, after + taxAmt), invalidCoupon: false };
    }

    function render(){
        const root = document.getElementById("cart-root");
        if(!root) return;
        const user = getSafeCurrentUser();
        const cart = user && Array.isArray(user.cart) ? user.cart : [];
        const totals = totalsForUser(user);
        const st = totals.cfg;
        const termsRequired = st.cartTermsRequired !== false;
        const couponVal = totals.codeRaw || "";

        let couponBadge = "";
        if(couponVal){
            couponBadge = totals.invalidCoupon
                ? `<div class="cart-coupon-err">${esc(totals.coErr || "Kupon geçersiz.")}<button type="button" class="cart-coupon-x" id="cp-clear" aria-label="Kuponu kaldır">✕</button></div>`
                : `<div class="cart-coupon-ok"><span>Uygulanan kupon:</span><strong>${esc(couponVal)}</strong><button type="button" class="cart-coupon-x" id="cp-clear" aria-label="Kuponu kaldır">✕</button></div>`;
        }

        const rows = cart.map(it => `
            <tr>
                <td>${esc(it.name)}</td>
                <td>${fmtMoney(it.price)}</td>
                <td>
                    <div class="qty">
                        <button type="button" data-dec="${esc(it.key)}">−</button>
                        <span class="n">${Number(it.qty) || 0}</span>
                        <button type="button" data-inc="${esc(it.key)}">+</button>
                    </div>
                </td>
                <td>${fmtMoney(Number(it.price) * (Number(it.qty) || 0))}</td>
                <td>
                    <div class="act">
                        <button type="button" class="ico" title="Satır detayı" data-info="${esc(it.key)}">i</button>
                        <button type="button" class="ico danger" title="Kaldır" data-del="${esc(it.key)}">✕</button>
                    </div>
                </td>
            </tr>
        `).join("");

        const taxRow = st.taxEnabled
            ? `<div class="row"><span>Vergi (${Number(st.taxPercent) || 0}%)</span><b>${fmtMoney(totals.tax)}</b></div>` : "";

        root.innerHTML = `
<div class="cart-breadcrumb">Anasayfa <span style="opacity:.55">/</span> <b>Sepet</b></div>
<div class="cart-layout">
    <section class="cart-card">
        <div class="cart-head"><h1>Sepet</h1></div>
        <div style="overflow:auto">
            <table class="cart-table">
                <thead>
                    <tr>
                        <th>Ürün</th><th>Birim</th><th>Adet</th><th>Satır</th><th style="text-align:right">İşlem</th>
                    </tr>
                </thead>
                <tbody>
                    ${rows || `<tr><td colspan="5" style="padding:26px;color:#aab3d0">Sepet boş.</td></tr>`}
                </tbody>
            </table>
        </div>
    </section>
    <aside class="cart-card">
        <div class="cart-head"><h1>Sipariş özeti</h1></div>
        <div class="sum">
            <div class="cart-coupon-block">
                <label class="cart-coupon-label" for="cp-input">İndirim kodu</label>
                <div class="cart-coupon-row">
                    <input class="inp cart-coupon-inp" id="cp-input" placeholder="Örn: YAZ2026" maxlength="48" autocomplete="off" value="${esc(couponVal)}">
                    <button type="button" class="cart-coupon-apply" id="cp-apply">Uygula</button>
                </div>
                ${couponBadge}
                <p class="cart-coupon-hint">Kodu yazıp «Uygula»ya bas. Yalnızca panelden tanımlı ve koşulları sağlanan kodlar işlenir.</p>
            </div>
            <div class="row" style="margin-top:14px;"><span>Ara toplam</span><b>${fmtMoney(totals.subtotal)}</b></div>
            ${totals.discount > 0 ? `<div class="row row-disc"><span>Kupon indirimi</span><b>−${fmtMoney(totals.discount)}</b></div>` : ""}
            ${taxRow}
            <div class="row row-total"><span>Ödenecek</span><b>${fmtMoney(Math.max(0, totals.payable))}</b></div>
            <label class="check">
                <input type="checkbox" id="use-credit" ${totals.subtotal > 0 ? "checked" : ""}>
                <span>Hesaptaki bakiyeden düş (${fmtMoney(user.kredi)}).</span>
            </label>
            ${termsRequired ? `<label class="check"><input type="checkbox" id="accept-terms"><span>Kullanım şartlarını kabul ediyorum.</span></label>` : ""}
            <button type="button" class="btn" id="pay-btn" ${cart.length > 0 && totals.subtotal > 0 && !totals.invalidCoupon ? "" : "disabled"}>Ödemeyi tamamla</button>
        </div>
    </aside>
</div>
<div class="toast" id="cart-toast"></div>`;

        root.querySelectorAll("[data-inc]").forEach(b => b.addEventListener("click", () => {
            const key = b.getAttribute("data-inc");
            const it = cart.find(x => x.key === key);
            setCartQty(key, (Number(it.qty) || 0) + 1);
            initNavbar();
            render();
        }));
        root.querySelectorAll("[data-dec]").forEach(b => b.addEventListener("click", () => {
            const key = b.getAttribute("data-dec");
            const it = cart.find(x => x.key === key);
            setCartQty(key, Math.max(0, (Number(it.qty) || 0) - 1));
            initNavbar();
            render();
        }));
        root.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", () => {
            const key = b.getAttribute("data-del");
            setCartQty(key, 0);
            initNavbar();
            render();
        }));
        root.querySelectorAll("[data-info]").forEach(b => b.addEventListener("click", () => {
            const key = b.getAttribute("data-info");
            const it = cart.find(x => x.key === key);
            if(!it) return;
            const lineTot = (Number(it.price)||0)*(Number(it.qty)||0);
            const pid = it.productId ? `\nÜrün ID: ${it.productId}` : "";
            const role = it.roleToGive ? `\nSatın alınca rol: ${it.roleToGive}` : "";
            alert(`Ürün: ${it.name}\nBirim: ${fmtMoney(it.price)}\nAdet: ${it.qty}\nSatır: ${fmtMoney(lineTot)}${pid}${role}`);
        }));

        root.querySelector("#cp-apply")?.addEventListener("click", () => {
            const v = root.querySelector("#cp-input").value.trim();
            if(typeof setSessionCartCoupon !== "function" || typeof getSessionCartCoupon !== "function"){
                return;
            }
            if(!v){
                clearSessionCartCoupon(user.username);
                toast("Kupon kaldırıldı.");
                render();
                return;
            }
            const chk = evaluateCartCoupon(user.username, v, cart);
            if(!chk.ok){
                setSessionCartCoupon(user.username, "");
                toast(chk.error || "Kupon uygulanamadı.", true);
                render();
                return;
            }
            setSessionCartCoupon(user.username, v);
            toast("Kupon uygulandı.");
            render();
        });

        root.querySelector("#cp-clear")?.addEventListener("click", () => {
            if(typeof clearSessionCartCoupon === "function"){
                clearSessionCartCoupon(user.username);
            }
            toast("Kupon kaldırıldı.");
            render();
        });

        root.querySelector("#pay-btn")?.addEventListener("click", () => {
            const totals2 = totalsForUser(user);
            const useCredit = root.querySelector("#use-credit")?.checked;
            const termsEl = root.querySelector("#accept-terms");
            const terms = termsEl ? termsEl.checked : true;
            const cfg2 = storeCfg();
            if(!useCredit){
                toast("Ödeme için bakiyeden düş seçeneğini işaretle.", true);
                return;
            }
            if(cfg2.cartTermsRequired !== false && !terms){
                toast("Kullanım şartlarını kabul etmelisin.", true);
                return;
            }
            if(totals2.invalidCoupon || (totals2.codeRaw && !evaluateCartCoupon(user.username, totals2.codeRaw, cart).ok)){
                toast(totals2.coErr || "Geçersiz kupon.", true);
                return;
            }

            const res = checkoutCart();
            if(!res.ok){
                toast(res.error || "Ödeme başarısız.", true);
                return;
            }
            initNavbar();
            if(typeof loadMarketTopbar === "function"){
                loadMarketTopbar();
            }
            render();
            toast(cfg2.emailOnPurchase ? "Ödeme tamamlandı. Kayıt bildirimi açık (hatırlatma olarak işaretlendi)." : "Ödeme tamamlandı.", false);
        });
    }

    window.initCartPage = function(){
        render();
    };
})();
