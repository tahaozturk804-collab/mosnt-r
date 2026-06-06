/* Mağaza yönetimi — panel içi (#/store/...) */
(function(){
    "use strict";

    const PAGE = 8;
    const st = {
        productsView: "tree",
        productsQuery: "",
        categoriesQuery: "",
        ordersPage: 1,
        paymentsPage: 1,
        ordersQ: "",
        paymentsQ: "",
        expanded: {}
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

    function trimStr(s){
        if(s == null) return "";
        return String(s).trim();
    }

    function toast(msg, err){
        if(window.__admShowAdminToast) window.__admShowAdminToast(msg, err ? "error" : "ok");
    }

    function layout(main, breadcrumb, title, navRoute){
        const shell = window.__admLayoutShell;
        if(!shell) return;
        document.getElementById("admin-root").innerHTML = shell(main, breadcrumb, title, "store");
        if(window.__admNavActive) window.__admNavActive(navRoute || "");
        if(window.__admAttachShellHandlers) window.__admAttachShellHandlers();
        if(window.__admSetRail) window.__admSetRail("store");
    }

    function setHash(path){
        location.hash = "#/" + path;
    }

    function catById(id){
        return getStoreCategories().find(c => c.id === id);
    }

    function prodById(id){
        return getStoreProducts().find(p => p.id === id);
    }

    function productOptions(excludeId, selected){
        return getStoreProducts().filter(p => p.id !== excludeId).map(p =>
            `<option value="${escAttr(p.id)}" ${p.id === selected ? "selected" : ""}>${esc(trimStr(p.name))}</option>`).join("");
    }

    function categoryOptions(selected, excludeId){
        const all = getStoreCategories();
        return `<option value="">${esc("— Ana kategori yok —")}</option>` +
            all.filter(c => c.id !== excludeId).map(c =>
                `<option value="${escAttr(c.id)}" ${c.id === selected ? "selected" : ""}>${esc(trimStr(c.name))}</option>`).join("");
    }

    /* ---------- Ürünler ---------- */
    function renderProducts(rest){
        const isTable = (rest[1] === "table") || st.productsView === "table" && rest[0] === "products" && rest.length === 1;
        if(rest[1] === "table") st.productsView = "table";
        if(rest[0] === "products" && rest.length === 1 && rest[1] !== "table") st.productsView = "tree";

        if(rest[1] === "new" || (rest[1] === "edit" && rest[2])){
            return renderProductEditor(rest[2] || null);
        }

        const q = st.productsQuery.trim().toLowerCase();
        const cats = getStoreCategories().slice().sort((a, b) => (b.priority || 0) - (a.priority || 0));
        const prods = getStoreProducts().slice().sort((a, b) => (b.priority || 0) - (a.priority || 0));
        const filtered = prods.filter(p => !q || (p.name + " " + p.id).toLowerCase().includes(q));

        const crumb = `Mağaza <span style="opacity:.5">›</span> <strong>Ürünler</strong>`;
        let body = "";

        if(isTable){
            const rows = filtered.map(p => {
                const c = catById(p.categoryId);
                const stockLabel = p.stockEnabled ? `${Number(p.stock) || 0} stokta` : "Sınırsız stokta";
                return `<tr>
                    <td><b>${esc(p.name)}</b><div style="font-size:12px;color:#8890a8;">${esc(p.id)}</div></td>
                    <td>${esc(c ? c.name : "—")}</td>
                    <td>${esc(storeFormatMoney(getStoreProductUnitPrice(p)))}</td>
                    <td>${esc(stockLabel)}</td>
                    <td>${esc(String(p.priority || 0))}</td>
                    <td style="text-align:right;white-space:nowrap">
                        <a class="adm-mini st-view" style="text-decoration:none" href="market.html" target="_blank" title="Mağazada gör">👁</a>
                        <button type="button" class="adm-mini green" data-pe="${escAttr(p.id)}">✎</button>
                        <button type="button" class="adm-mini red" data-pd="${escAttr(p.id)}">🗑</button>
                    </td>
                </tr>`;
            }).join("");
            body = `
            <div class="adm-toolbar" style="align-items:center;flex-wrap:wrap;gap:12px">
                <h1 class="adm-title" style="margin:0;flex:1;min-width:120px">Ürünler</h1>
                <div class="adm-segment">
                    <button type="button" class="${!isTable ? "active" : ""}" id="pv-tree">Varsayılan Listeleme</button>
                    <button type="button" class="${isTable ? "active" : ""}" id="pv-table">Tablo Listeleme</button>
                </div>
                <button type="button" class="adm-btn adm-btn-primary" id="btn-p-new">Yeni Ekle</button>
            </div>
            <div class="adm-search"><label>Ürünler için arama yap</label>
                <div class="adm-input-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                <input class="adm-input" id="pq" placeholder="Ara..." value="${escAttr(st.productsQuery)}"></div>
            </div>
            <div class="adm-table-wrap" style="margin-top:14px;">
                <table class="adm-table"><thead><tr><th>Ad / ID</th><th>Kategori</th><th>Fiyat</th><th>Stok</th><th>Öncelik</th><th></th></tr></thead>
                <tbody>${rows || `<tr><td colspan="6"><div class="adm-empty">Ürün yok</div></td></tr>`}</tbody></table>
            </div>`;
        }else{
            function children(cid){
                return cats.filter(x => (x.parentId || "") === (cid || ""));
            }
            function renderCat(c, depth){
                const id = c.id;
                const open = st.expanded[id] !== false;
                const pad = 12 + depth * 16;
                const subCats = children(id);
                const ownProds = filtered.filter(p => p.categoryId === id);
                let html = `
                <div class="st-tree-row" style="padding-left:${pad}px">
                    <button type="button" class="st-tree-toggle" data-tg="${escAttr(id)}">${open ? "▾" : "▸"}</button>
                    <span class="st-tree-ico">≡</span>
                    <span class="st-tree-name">${esc(c.name)}</span>
                    <span class="st-tree-actions">
                        <button type="button" class="adm-mini" data-cd="${escAttr(id)}" title="Sil">🗑</button>
                    </span>
                </div>`;
                if(!open) return html;
                subCats.forEach(sc => { html += renderCat(sc, depth + 1); });
                ownProds.forEach(p => {
                    html += `
                    <div class="st-tree-row st-tree-prod" style="padding-left:${pad + 28}px">
                        <span class="st-tree-ico">≡</span>
                        <span class="st-tree-name">${esc(p.name)} — ${esc(storeFormatMoney(getStoreProductUnitPrice(p)))}</span>
                        <span class="st-tree-actions">
                            <button type="button" class="adm-mini green" data-pe="${escAttr(p.id)}">✎</button>
                            <button type="button" class="adm-mini red" data-pd="${escAttr(p.id)}">🗑</button>
                        </span>
                    </div>`;
                });
                return html;
            }
            const roots = children("");
            let treeHtml = "";
            roots.forEach(r => { treeHtml += renderCat(r, 0); });
            prods.filter(p => !p.categoryId || !catById(p.categoryId)).forEach(p => {
                treeHtml += `
                <div class="st-tree-row st-tree-prod" style="padding-left:28px">
                    <span class="st-tree-ico">≡</span>
                    <span class="st-tree-name">${esc(p.name)} — ${esc(storeFormatMoney(getStoreProductUnitPrice(p)))}</span>
                    <span class="st-tree-actions">
                        <button type="button" class="adm-mini green" data-pe="${escAttr(p.id)}">✎</button>
                        <button type="button" class="adm-mini red" data-pd="${escAttr(p.id)}">🗑</button>
                    </span>
                </div>`;
            });

            body = `
            <div class="adm-toolbar" style="align-items:center;flex-wrap:wrap;gap:12px">
                <h1 class="adm-title" style="margin:0;flex:1">Ürünler</h1>
                <div class="adm-segment">
                    <button type="button" class="active" id="pv-tree">Varsayılan Listeleme</button>
                    <button type="button" id="pv-table">Tablo Listeleme</button>
                </div>
                <button type="button" class="adm-btn adm-btn-primary" id="btn-p-new">Yeni Ekle</button>
            </div>
            <div class="st-tree-host adm-card" style="margin-top:14px;padding:0">${treeHtml || `<div class="adm-empty">Kategori / ürün yok</div>`}</div>`;
        }

        layout(body, crumb, "Ürünler", "store-products");

        document.getElementById("pv-table")?.addEventListener("click", () => { st.productsView = "table"; setHash("store/products/table"); });
        document.getElementById("pv-tree")?.addEventListener("click", () => { st.productsView = "tree"; setHash("store/products"); });
        document.getElementById("btn-p-new")?.addEventListener("click", () => setHash("store/products/new"));
        document.getElementById("pq")?.addEventListener("input", e => { st.productsQuery = e.target.value; renderProducts(isTable ? ["products", "table"] : ["products"]); });
        document.querySelectorAll("[data-pe]").forEach(b => b.addEventListener("click", () => setHash("store/products/edit/" + encodeURIComponent(b.getAttribute("data-pe")))));
        document.querySelectorAll("[data-pd]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-pd");
            if(!confirm("Ürün silinsin mi?")) return;
            saveStoreProducts(getStoreProducts().filter(p => p.id !== id));
            toast("Ürün silindi.");
            renderProducts(rest);
        }));
        document.querySelectorAll("[data-tg]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-tg");
            st.expanded[id] = st.expanded[id] === false;
            renderProducts(["products"]);
        }));
        document.querySelectorAll("[data-cd]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-cd");
            const hasChild = getStoreCategories().some(c => c.parentId === id);
            const hasProd = getStoreProducts().some(p => p.categoryId === id);
            if(hasChild || hasProd){ toast("Önce alt kategori / ürünleri taşı veya sil.", true); return; }
            if(!confirm("Kategori silinsin mi?")) return;
            saveStoreCategories(getStoreCategories().filter(c => c.id !== id));
            toast("Kategori silindi.");
            renderProducts(["products"]);
        }));
    }

    function renderProductEditor(editId){
        const p = editId ? prodById(editId) : null;
        const crumb = `Mağaza <span style="opacity:.5">›</span> <a href="#/store/products" style="color:#9db7ff;text-decoration:none">Ürünler</a> <span style="opacity:.5">›</span> <strong>${p ? "Düzenle" : "Ekle"}</strong>`;
        const form = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">${p ? "Ürün düzenle" : "Ürün Oluştur"}</h1>
            <button type="button" class="adm-btn adm-btn-ghost" id="pf-back">Geri</button></div>
        <section class="adm-card">
            <h2>Ürün Detayları</h2>
            <div class="st-form-grid">
                <div>
                    <label>Ad</label>
                    <input class="adm-input" id="pf-name" value="${escAttr(p ? trimStr(p.name) : "")}">
                    <label>Kategori</label>
                    <select class="adm-input" id="pf-cat">${categoryOptions(p ? p.categoryId : "", null)}</select>
                    <label>Detaylar</label>
                    <textarea class="adm-input" id="pf-det" rows="8" placeholder="Ürün açıklaması">${esc(trimStr(p && p.details != null ? p.details : ""))}</textarea>
                </div>
                <div>
                    <label>Görsel</label>
                    <div class="adm-upload-zone" id="pf-drop">
                        <input type="file" id="pf-img" class="adm-upload-input" accept="image/*">
                        <label for="pf-img" class="adm-upload-face">
                            <span class="adm-upload-ico" aria-hidden="true">↓</span>
                            <span class="adm-upload-title">Sürükleyip bırak veya tıkla</span>
                            <span class="adm-upload-meta">PNG · JPG · WebP · GIF</span>
                        </label>
                        <div class="adm-upload-preview-wrap" id="pf-prev-wrap" style="display:${p && p.image ? "flex" : "none"}">
                            <img id="pf-img-prev" class="adm-upload-preview" alt="Önizleme" src="${escAttr(p && p.image || "")}">
                            <button type="button" class="adm-upload-clear" id="pf-img-clear">Görseli kaldır</button>
                        </div>
                    </div>
                </div>
            </div>
        </section>
        <section class="adm-card" style="margin-top:14px">
            <div class="st-tabs" id="pf-tabs">
                <button type="button" data-tab="g" class="active">Genel</button>
                <button type="button" data-tab="f">Fiyatlandırma</button>
                <button type="button" data-tab="l">Limitleme</button>
                <button type="button" data-tab="k">Kısıtlamalar</button>
            </div>
            <div class="st-tab-body" data-panel="g">
                <div class="toggle-row"><span>Mağazada göster</span><div class="switch ${p !== false && (!p || p.showInStore !== false) ? "on" : ""}" id="pf-show" role="switch"></div></div>
                <div class="toggle-row"><span>Öne çıkan ürün</span><div class="switch ${p && p.featured ? "on" : ""}" id="pf-feat" role="switch"></div></div>
                <label>Rol ver (satın alınca)</label>
                <select class="adm-input" id="pf-role"><option value="">Hiçbiri</option>${getRoles().map(r => `<option value="${escAttr(r.name)}" ${p && p.roleToGive === r.name ? "selected" : ""}>${esc(trimStr(r.name))}</option>`).join("")}</select>
                <label>Öncelik</label>
                <input class="adm-input" type="number" id="pf-pri" value="${escAttr(p ? trimStr(p.priority ?? 0) : 0)}">
                <label>Süre durumu</label>
                <select class="adm-input" id="pf-dur">
                    <option value="lifetime" ${!p || p.durationMode === "lifetime" ? "selected" : ""}>Ömür boyu</option>
                    <option value="days" ${p && p.durationMode === "days" ? "selected" : ""}>Gün sayısı</option>
                </select>
                <label>Abonelik günü (sandık süresi)</label>
                <input class="adm-input" type="number" id="pf-subd" value="${escAttr(p ? trimStr(p.subscriptionDays ?? 30) : 30)}">
            </div>
            <div class="st-tab-body" data-panel="f" style="display:none">
                <label>Fiyat (kredi)</label>
                <input class="adm-input" type="number" step="0.01" id="pf-price" value="${escAttr(p ? trimStr(p.price ?? 0) : 0)}">
                <div class="toggle-row"><span>İndirim</span><div class="switch ${p && p.discountEnabled ? "on" : ""}" id="pf-disen" role="switch"></div></div>
                <div id="pf-diswrap" style="display:${p && p.discountEnabled ? "block" : "none"}">
                    <label>İndirim (%)</label>
                    <input class="adm-input" type="number" id="pf-disp" value="${escAttr(p ? trimStr(p.discountPercent ?? 0) : 0)}">
                </div>
            </div>
            <div class="st-tab-body" data-panel="l" style="display:none">
                <div class="toggle-row"><span>Stok durumu</span><div class="switch ${p && p.stockEnabled ? "on" : ""}" id="pf-stocken" role="switch"></div></div>
                <div id="pf-stockwrap" style="display:${p && p.stockEnabled ? "block" : "none"}">
                    <label>Stok adedi</label>
                    <input class="adm-input" type="number" id="pf-stock" value="${escAttr(p ? trimStr(p.stock ?? 0) : 0)}">
                </div>
            </div>
            <div class="st-tab-body" data-panel="k" style="display:none">
                <label>Gerekli ürün (önceden satın alınmış olmalı)</label>
                <select class="adm-input" id="pf-req"><option value="">Hiçbiri</option>${productOptions(editId, p ? p.requiredProductId : "")}</select>
            </div>
            <div style="text-align:right;margin-top:18px">
                <button type="button" class="adm-btn adm-btn-green" id="pf-save">Kaydet</button>
            </div>
        </section>`;

        layout(form, crumb, "Ürün", "store-products");

        function sw(el, cb){
            if(!el) return;
            el.addEventListener("click", () => {
                el.classList.toggle("on");
                if(cb) cb(el.classList.contains("on"));
            });
        }

        document.getElementById("pf-tabs").querySelectorAll("button[data-tab]").forEach(btn => {
            btn.addEventListener("click", () => {
                document.querySelectorAll("#pf-tabs button").forEach(b => b.classList.remove("active"));
                btn.classList.add("active");
                const t = btn.getAttribute("data-tab");
                document.querySelectorAll(".st-tab-body").forEach(p => {
                    p.style.display = p.getAttribute("data-panel") === t ? "block" : "none";
                });
            });
        });

        sw(document.getElementById("pf-show"));
        sw(document.getElementById("pf-feat"));
        sw(document.getElementById("pf-disen"), on => {
            document.getElementById("pf-diswrap").style.display = on ? "block" : "none";
        });
        sw(document.getElementById("pf-stocken"), on => {
            document.getElementById("pf-stockwrap").style.display = on ? "block" : "none";
        });

        let imgData = p && p.image ? p.image : "";
        const pfInp = document.getElementById("pf-img");
        const pfDrop = document.getElementById("pf-drop");
        function setProductPreviewVisible(on){
            const wrap = document.getElementById("pf-prev-wrap");
            wrap.style.display = on ? "flex" : "none";
            pfDrop.classList.toggle("adm-upload-has-preview", !!on);
        }
        function applyImageFile(f){
            if(!f || !f.type.startsWith("image/")){ toast("Geçerli görsel seç.", true); return; }
            const r = new FileReader();
            r.onload = () => {
                imgData = r.result;
                const im = document.getElementById("pf-img-prev");
                im.src = imgData;
                setProductPreviewVisible(true);
            };
            r.readAsDataURL(f);
        }
        if(imgData){ setProductPreviewVisible(true); }
        pfInp.addEventListener("change", ev => applyImageFile(ev.target.files && ev.target.files[0]));
        ["dragenter","dragover"].forEach(evName => {
            pfDrop.addEventListener(evName, e => { e.preventDefault(); pfDrop.classList.add("adm-upload-zone-active"); });
        });
        pfDrop.addEventListener("dragleave", () => pfDrop.classList.remove("adm-upload-zone-active"));
        pfDrop.addEventListener("drop", e => {
            e.preventDefault();
            pfDrop.classList.remove("adm-upload-zone-active");
            const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            applyImageFile(f);
        });
        document.getElementById("pf-img-clear").addEventListener("click", () => {
            imgData = "";
            pfInp.value = "";
            document.getElementById("pf-img-prev").removeAttribute("src");
            setProductPreviewVisible(false);
        });

        document.getElementById("pf-back").addEventListener("click", () => setHash("store/products"));
        document.getElementById("pf-save").addEventListener("click", () => {
            const name = document.getElementById("pf-name").value.trim();
            if(!name){ toast("Ad gerekli.", true); return; }
            const row = {
                id: p ? p.id : storeNewId("p"),
                name,
                categoryId: document.getElementById("pf-cat").value,
                image: imgData,
                details: document.getElementById("pf-det").value.trim(),
                showInStore: document.getElementById("pf-show").classList.contains("on"),
                featured: document.getElementById("pf-feat").classList.contains("on"),
                roleToGive: document.getElementById("pf-role").value || "",
                priority: Number(document.getElementById("pf-pri").value) || 0,
                durationMode: document.getElementById("pf-dur").value,
                durationDays: 0,
                subscriptionDays: Number(document.getElementById("pf-subd").value) || 0,
                price: Number(document.getElementById("pf-price").value) || 0,
                discountEnabled: document.getElementById("pf-disen").classList.contains("on"),
                discountPercent: Number(document.getElementById("pf-disp").value) || 0,
                stockEnabled: document.getElementById("pf-stocken").classList.contains("on"),
                stock: Number(document.getElementById("pf-stock").value) || 0,
                requiredProductId: document.getElementById("pf-req").value || "",
                createdAt: p ? p.createdAt : Date.now()
            };
            const all = getStoreProducts().filter(x => x.id !== row.id);
            all.push(row);
            saveStoreProducts(all);
            toast("Ürün kaydedildi.");
            setHash("store/products");
        });
    }

    /* ---------- Kategoriler ---------- */
    function renderCategories(rest){
        if(rest[1] === "new" || (rest[1] === "edit" && rest[2])){
            return renderCategoryEditor(rest[2] || null);
        }
        const q = st.categoriesQuery.trim().toLowerCase();
        const rows = getStoreCategories().filter(c => !q || (c.name + c.id).toLowerCase().includes(q)).map(c => {
            const parent = c.parentId ? catById(c.parentId) : null;
            return `<tr>
                <td><b>${esc(c.name)}</b><div style="font-size:12px;color:#8890a8">${esc(c.id)}</div></td>
                <td>${parent ? esc(parent.name) : "—"}</td>
                <td>${esc(String(c.priority || 0))}</td>
                <td style="text-align:right">
                    <a class="adm-mini" href="market.html" target="_blank" title="Mağaza">👁</a>
                    <button type="button" class="adm-mini green" data-ce="${escAttr(c.id)}">✎</button>
                    <button type="button" class="adm-mini red" data-cdx="${escAttr(c.id)}">🗑</button>
                </td>
            </tr>`;
        }).join("");
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Kategoriler</h1>
            <button type="button" class="adm-btn adm-btn-primary" id="btn-c-new">Yeni Ekle</button></div>
        <div class="adm-search"><label>Mağaza kategorileri için arama</label>
            <div class="adm-input-wrap"><svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
            <input class="adm-input" id="cq" placeholder="Ara..." value="${escAttr(st.categoriesQuery)}"></div>
        </div>
        <div class="adm-table-wrap" style="margin-top:14px">
            <table class="adm-table"><thead><tr><th>Ad / ID</th><th>Ana kategori</th><th>Öncelik</th><th></th></tr></thead>
            <tbody>${rows || `<tr><td colspan="4"><div class="adm-empty">Kategori yok</div></td></tr>`}</tbody></table>
        </div>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <strong>Kategoriler</strong>`, "Kategoriler", "store-categories");
        document.getElementById("btn-c-new").addEventListener("click", () => setHash("store/categories/new"));
        document.getElementById("cq").addEventListener("input", e => { st.categoriesQuery = e.target.value; renderCategories(["categories"]); });
        document.querySelectorAll("[data-ce]").forEach(b => b.addEventListener("click", () => setHash("store/categories/edit/" + encodeURIComponent(b.getAttribute("data-ce")))));
        document.querySelectorAll("[data-cdx]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-cdx");
            if(getStoreCategories().some(c => c.parentId === id) || getStoreProducts().some(p => p.categoryId === id)){
                toast("Alt kategori veya ürün bağlı.", true); return;
            }
            if(!confirm("Silinsin mi?")) return;
            saveStoreCategories(getStoreCategories().filter(c => c.id !== id));
            toast("Silindi.");
            renderCategories(["categories"]);
        }));
    }

    function renderCategoryEditor(editId){
        const c = editId ? catById(editId) : null;
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Kategori Oluştur</h1>
            <button type="button" class="adm-btn adm-btn-ghost" id="cf-back">Geri</button></div>
        <section class="adm-card">
            <h2>Kategori Detayları</h2>
            <div class="st-form-grid">
                <div>
                    <label>Ad</label>
                    <input class="adm-input" id="cf-name" value="${escAttr(c ? trimStr(c.name) : "")}">
                    <label>Ana kategori</label>
                    <select class="adm-input" id="cf-par">${categoryOptions(c ? c.parentId : "", editId)}</select>
                </div>
                <div>
                    <label>Görsel</label>
                    <div class="adm-upload-zone" id="cf-drop">
                        <input type="file" id="cf-img" class="adm-upload-input" accept="image/*">
                        <label for="cf-img" class="adm-upload-face">
                            <span class="adm-upload-ico" aria-hidden="true">↓</span>
                            <span class="adm-upload-title">Kategori görseli seç</span>
                            <span class="adm-upload-meta">Kare veya yatay görsel önerilir</span>
                        </label>
                        <div class="adm-upload-preview-wrap" id="cf-prev-wrap" style="display:${c && c.image ? "flex" : "none"}">
                            <img id="cf-prev" class="adm-upload-preview" alt="" src="${escAttr(c && c.image || "")}">
                            <button type="button" class="adm-upload-clear" id="cf-img-clear">Kaldır</button>
                        </div>
                    </div>
                </div>
            </div>
            <label>Öncelik</label>
            <input class="adm-input" type="number" id="cf-pri" value="${escAttr(c ? trimStr(c.priority ?? 0) : 0)}">
            <div class="toggle-row" style="margin-top:12px"><span>Mağazada göster</span>
                <div class="switch ${!c || c.visible !== false ? "on" : ""}" id="cf-vis"></div></div>
            <div style="text-align:right;margin-top:16px"><button type="button" class="adm-btn adm-btn-green" id="cf-save">Oluştur</button></div>
        </section>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <a href="#/store/categories" style="color:#9db7ff">Kategoriler</a> <span style="opacity:.5">›</span> <strong>Ekle</strong>`, "Kategori", "store-categories");
        let img = c && c.image || "";
        const cfDrop = document.getElementById("cf-drop");
        function setCfPreviewVisible(on){
            document.getElementById("cf-prev-wrap").style.display = on ? "flex" : "none";
            cfDrop.classList.toggle("adm-upload-has-preview", !!on);
        }
        function applyCf(f){
            if(!f || !f.type.startsWith("image/")){ toast("Görsel dosyası seç.", true); return; }
            const r = new FileReader();
            r.onload = () => {
                img = r.result;
                const im = document.getElementById("cf-prev");
                im.src = img;
                setCfPreviewVisible(true);
            };
            r.readAsDataURL(f);
        }
        if(img){ setCfPreviewVisible(true); }
        document.getElementById("cf-img").addEventListener("change", ev => applyCf(ev.target.files && ev.target.files[0]));
        ["dragenter","dragover"].forEach(nm => cfDrop.addEventListener(nm, e => { e.preventDefault(); cfDrop.classList.add("adm-upload-zone-active"); }));
        cfDrop.addEventListener("dragleave", () => cfDrop.classList.remove("adm-upload-zone-active"));
        cfDrop.addEventListener("drop", e => { e.preventDefault(); cfDrop.classList.remove("adm-upload-zone-active"); applyCf(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
        document.getElementById("cf-img-clear").addEventListener("click", () => {
            img = "";
            document.getElementById("cf-img").value = "";
            document.getElementById("cf-prev").removeAttribute("src");
            setCfPreviewVisible(false);
        });
        document.getElementById("cf-back").addEventListener("click", () => setHash("store/categories"));
        document.getElementById("cf-save").addEventListener("click", () => {
            const name = document.getElementById("cf-name").value.trim();
            if(!name){ toast("Ad gerekli.", true); return; }
            const row = {
                id: c ? c.id : storeNewId("cat"),
                name,
                parentId: document.getElementById("cf-par").value || "",
                image: img,
                priority: Number(document.getElementById("cf-pri").value) || 0,
                visible: document.getElementById("cf-vis").classList.contains("on")
            };
            const all = getStoreCategories().filter(x => x.id !== row.id);
            all.push(row);
            saveStoreCategories(all);
            toast("Kategori kaydedildi.");
            setHash("store/categories");
        });
    }

    function renderServerEditor(editId){
        const srv = editId ? getStoreServers().find(x => x.id === editId) : null;
        const body = `
        <div class="adm-toolbar">
            <h1 class="adm-title" style="margin:0">${srv ? "Sunucuyu düzenle" : "Sunucu ekle"}</h1>
            <button type="button" class="adm-btn adm-btn-ghost" id="sv-b">Geri</button>
        </div>
        <section class="adm-card st-compact-fields">
            <label>Görünen ad</label>
            <input class="adm-input" id="sv-name" placeholder="Örn: Skyblock" value="${escAttr(srv ? trimStr(srv.name) : "")}">
            <label>Kısa kod (slug)</label>
            <input class="adm-input" id="sv-slug" placeholder="skyblock-1" value="${escAttr(srv ? trimStr(srv.slug) : "")}">
            <label>Sıra (listede)</label>
            <input class="adm-input" type="number" id="sv-sort" value="${escAttr(srv ? trimStr(srv.sort ?? 0) : 0)}">
            <label>Not / açıklama</label>
            <textarea class="adm-input" id="sv-note" rows="3" placeholder="Oyuncuya gösterilecek kısa açıklama">${esc(trimStr(srv ? srv.note : ""))}</textarea>
            <div class="toggle-row"><span>Vitrinde öne çıkar</span><div class="switch ${srv && srv.featured ? "on" : ""}" id="sv-feat"></div></div>
            <div style="text-align:right;margin-top:14px"><button type="button" class="adm-btn adm-btn-green" id="sv-sv">${srv ? "Güncelle" : "Oluştur"}</button></div>
        </section>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <a href="#/store/servers" style="color:#9db7ff">Sunucular</a> <span style="opacity:.5">›</span> <strong>${srv ? "Düzenle" : "Ekle"}</strong>`, "Sunucu", "store-servers");
        document.getElementById("sv-b").addEventListener("click", () => setHash("store/servers"));
        document.getElementById("sv-feat").addEventListener("click", () => document.getElementById("sv-feat").classList.toggle("on"));
        document.getElementById("sv-sv").addEventListener("click", () => {
            const name = document.getElementById("sv-name").value.trim();
            const slug = document.getElementById("sv-slug").value.trim().toLowerCase().replace(/\s+/g, "-");
            if(!name){ toast("Ad gerekli.", true); return; }
            const row = {
                id: srv ? srv.id : storeNewId("srv"),
                name,
                slug: slug || name.toLowerCase().replace(/\s+/g, "-"),
                sort: Number(document.getElementById("sv-sort").value) || 0,
                note: document.getElementById("sv-note").value.trim(),
                featured: document.getElementById("sv-feat").classList.contains("on")
            };
            const all = getStoreServers().filter(x => x.id !== row.id);
            all.push(row);
            saveStoreServers(all);
            toast("Kaydedildi.");
            setHash("store/servers");
        });
    }

    function renderServers(rest){
        if(rest[1] === "new" || (rest[1] === "edit" && rest[2])){
            return renderServerEditor(rest[2] ? decodeURIComponent(rest[2]) : null);
        }
        const list = getStoreServers().slice().sort((a, b) => (Number(b.sort) || 0) - (Number(a.sort) || 0));
        const rows = list.map(s => `<tr>
            <td><b>${esc(s.name)}</b><div style="font-size:12px;color:#8890a8">${esc(s.slug)}</div></td>
            <td>${Number(s.sort) || 0}</td>
            <td>${s.featured ? "Evet" : "Hayır"}</td>
            <td style="text-align:right;white-space:nowrap">
                <button type="button" class="adm-mini green" data-se="${escAttr(s.id)}">✎</button>
                <button type="button" class="adm-mini red" data-sd="${escAttr(s.id)}">🗑</button>
            </td></tr>`).join("");
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Sunucular</h1>
            <button type="button" class="adm-btn adm-btn-primary" id="sv-add">Yeni Ekle</button></div>
        <p style="margin:4px 0 12px;color:#8890a8;font-size:13px">Panelde sunucu kayıtlarını tut; oyuncu rolleri ve sipariş kayıtlarıyla birlikte kullan.</p>
        <div class="adm-table-wrap">
            <table class="adm-table"><thead><tr><th>Ad / slug</th><th>Sıra</th><th>Öne çıkan</th><th></th></tr></thead>
            <tbody>${rows || `<tr><td colspan="4"><div class="adm-empty">Henüz sunucu yok</div></td></tr>`}</tbody></table></div>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <strong>Sunucular</strong>`, "Sunucular", "store-servers");
        document.getElementById("sv-add").addEventListener("click", () => setHash("store/servers/new"));
        document.querySelectorAll("[data-se]").forEach(b => b.addEventListener("click", () => setHash("store/servers/edit/" + encodeURIComponent(b.getAttribute("data-se")))));
        document.querySelectorAll("[data-sd]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-sd");
            if(!confirm("Bu sunucu kaydı silinsin mi?")) return;
            saveStoreServers(getStoreServers().filter(x => x.id !== id));
            toast("Silindi.");
            renderServers(rest);
        }));
    }

    /* ---------- Kuponlar ---------- */
    function renderCoupons(rest){
        if(rest[1] === "new") return renderCouponForm();
        const list = getStoreCoupons();
        if(!list.length){
            layout(`<div class="adm-empty" style="padding:40px">
                <div style="font-size:52px;line-height:1">🎟</div>
                <h2>Kupon bulunamadı!</h2>
                <p style="color:#8890a8">Yeni kuponlar eklemek için aşağıdaki butona tıklayabilirsiniz.</p>
                <div style="display:flex;gap:14px;justify-content:center;margin-top:16px">
                    <a href="index.html" class="adm-btn adm-btn-ghost">Ana Sayfa'ya Dön</a>
                    <button type="button" class="adm-btn adm-btn-green" id="go-nc">Kupon Oluştur</button>
                </div></div>`,
                `Mağaza <span style="opacity:.5">›</span> <strong>Kuponlar</strong>`, "Kuponlar", "store-coupons");
            document.getElementById("go-nc").addEventListener("click", () => setHash("store/coupons/new"));
            return;
        }
        const rows = list.map(c => `<tr><td><b>${esc(c.code)}</b></td><td>${esc(String(c.discountPercent))}%</td><td>${c.neverExpiry ? "Süresiz" : esc(c.expiry || "—")}</td>
            <td style="text-align:right"><button type="button" class="adm-mini red" data-delc="${escAttr(c.code)}">🗑</button></td></tr>`).join("");
        layout(`<div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Kuponlar</h1>
            <button type="button" class="adm-btn adm-btn-primary" id="btn-nc2">Yeni Ekle</button></div>
            <div class="adm-table-wrap"><table class="adm-table"><thead><tr><th>Kod</th><th>İndirim</th><th>Bitiş</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`,
            `Mağaza <span style="opacity:.5">›</span> <strong>Kuponlar</strong>`, "Kuponlar", "store-coupons");
        document.getElementById("btn-nc2").addEventListener("click", () => setHash("store/coupons/new"));
        document.querySelectorAll("[data-delc]").forEach(b => b.addEventListener("click", () => {
            const code = b.getAttribute("data-delc");
            saveStoreCoupons(getStoreCoupons().filter(c => c.code !== code));
            toast("Kupon silindi.");
            renderCoupons(["coupons"]);
        }));
    }

    function renderCouponForm(){
        const prods = getStoreProducts();
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Kupon Oluştur</h1>
            <button type="button" class="adm-btn adm-btn-ghost" id="cp-b">Geri</button></div>
        <section class="adm-card">
            <label>Kupon kodu</label>
            <div style="display:flex;gap:8px"><input class="adm-input" id="cp-code" style="flex:1"><button type="button" class="adm-btn adm-btn-ghost" id="cp-gen">Oluştur</button></div>
            <label>Son kullanma</label>
            <div style="display:flex;gap:8px;align-items:center"><input class="adm-input" type="date" id="cp-ex"><label class="st-inline"><input type="checkbox" id="cp-exn" checked> Asla</label></div>
            <label>Kullanım limiti</label>
            <div style="display:flex;gap:8px;align-items:center"><input class="adm-input" type="number" id="cp-lim"><label class="st-inline"><input type="checkbox" id="cp-limu" checked> Sınırsız</label></div>
            <label>Müşteri başına limit</label>
            <div style="display:flex;gap:8px;align-items:center"><input class="adm-input" type="number" id="cp-plim"><label class="st-inline"><input type="checkbox" id="cp-plimu" checked> Sınırsız</label></div>
            <label>İndirim (%)</label>
            <input class="adm-input" type="number" id="cp-dis" value="10">
            <label>Minimum ödeme (kredi)</label>
            <input class="adm-input" type="number" step="0.01" id="cp-min" value="0">
            <label>Ürünler</label>
            <select class="adm-input" id="cp-ap"><option value="all">Tüm ürünler</option><option value="sel">Seçili ürünler</option></select>
            <div id="cp-selbox" style="display:none;margin-top:8px;max-height:160px;overflow:auto;border:1px solid #26262f;border-radius:8px;padding:8px">
                ${prods.map(p => `<label class="st-inline"><input type="checkbox" value="${escAttr(p.id)}" class="cp-pid"> ${esc(trimStr(p.name))}</label><br>`).join("")}
            </div>
            <div style="text-align:right;margin-top:16px"><button type="button" class="adm-btn adm-btn-green" id="cp-save">Oluştur</button></div>
        </section>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <a href="#/store/coupons" style="color:#9db7ff">Kuponlar</a> <span style="opacity:.5">›</span> <strong>Ekle</strong>`, "Kupon", "store-coupons");
        document.getElementById("cp-ap").addEventListener("change", e => {
            document.getElementById("cp-selbox").style.display = e.target.value === "sel" ? "block" : "none";
        });
        document.getElementById("cp-gen").addEventListener("click", () => {
            document.getElementById("cp-code").value = "MC" + Math.random().toString(36).slice(2, 8).toUpperCase();
        });
        document.getElementById("cp-b").addEventListener("click", () => setHash("store/coupons"));
        document.getElementById("cp-save").addEventListener("click", () => {
            const code = document.getElementById("cp-code").value.trim();
            if(!code){ toast("Kod gerekli.", true); return; }
            const sel = Array.from(document.querySelectorAll(".cp-pid:checked")).map(x => x.value);
            const ln = Number(document.getElementById("cp-lim").value);
            const pn = Number(document.getElementById("cp-plim").value);
            const row = {
                code,
                expiry: document.getElementById("cp-exn").checked ? "" : document.getElementById("cp-ex").value,
                neverExpiry: document.getElementById("cp-exn").checked,
                usageLimit: document.getElementById("cp-limu").checked ? null : (ln > 0 && !isNaN(ln) ? ln : null),
                perCustomerLimit: document.getElementById("cp-plimu").checked ? null : (pn > 0 && !isNaN(pn) ? pn : null),
                discountPercent: Number(document.getElementById("cp-dis").value) || 0,
                minPayment: Number(document.getElementById("cp-min").value) || 0,
                applyAll: document.getElementById("cp-ap").value === "all",
                productIds: document.getElementById("cp-ap").value === "all" ? [] : sel,
                usedCount: 0,
                usageByUser: {}
            };
            const all = getStoreCoupons().filter(c => c.code !== code);
            all.push(row);
            saveStoreCoupons(all);
            toast("Kupon oluşturuldu.");
            setHash("store/coupons");
        });
    }

    /* ---------- Yayıncı ---------- */
    function renderPublisher(rest){
        if(rest[1] === "new") return renderPublisherForm();
        const list = getStorePublishers();
        if(!list.length){
            layout(`<div class="adm-empty" style="padding:40px">
                <h2>Yayıncı kodu bulunamadı!</h2>
                <p style="color:#8890a8">Yeni yayıncı kodları eklemek için butona tıklayın.</p>
                <div style="display:flex;gap:14px;justify-content:center;margin-top:16px">
                    <a href="index.html" class="adm-btn adm-btn-ghost">Ana Sayfa'ya Dön</a>
                    <button type="button" class="adm-btn adm-btn-green" id="pb-go">Yayıncı Kodu Oluştur</button>
                </div></div>`,
                `Mağaza <span style="opacity:.5">›</span> <strong>Yayıncı Kodları</strong>`, "Yayıncı", "store-publisher");
            document.getElementById("pb-go").addEventListener("click", () => setHash("store/publisher/new"));
            return;
        }
        const rows = list.map(x => `<tr><td>${esc(x.username)}</td><td>${esc(x.code)}</td><td>${esc(x.discountPercent)}%</td><td>${esc(x.revenueShare)}%</td>
            <td><button type="button" class="adm-mini red" data-delp="${escAttr(x.code)}">🗑</button></td></tr>`).join("");
        layout(`<div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Yayıncı Kodları</h1>
            <button type="button" class="adm-btn adm-btn-primary" id="pb-n">Yeni</button></div>
            <table class="adm-table"><thead><tr><th>Kullanıcı</th><th>Kod</th><th>İndirim</th><th>Pay %</th><th></th></tr></thead><tbody>${rows}</tbody></table>`,
            `Mağaza <span style="opacity:.5">›</span> <strong>Yayıncı</strong>`, "Yayıncı", "store-publisher");
        document.getElementById("pb-n").addEventListener("click", () => setHash("store/publisher/new"));
        document.querySelectorAll("[data-delp]").forEach(b => b.addEventListener("click", () => {
            saveStorePublishers(getStorePublishers().filter(p => p.code !== b.getAttribute("data-delp")));
            renderPublisher(["publisher"]);
        }));
    }

    function renderPublisherForm(){
        const yayUsers = getUsers().map(withUserDefaults).filter(u => (u.role || "").trim() === "Yayıncı");
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Yayıncı kodu</h1>
            <button type="button" class="adm-btn adm-btn-ghost" id="pub-b">Geri</button></div>
        <section class="adm-card">
            <label>Yayıncı kullanıcı</label>
            <select class="adm-input" id="pub-u">${yayUsers.length ? yayUsers.map(u => `<option value="${escAttr(u.username)}">${esc(trimStr(u.username))}</option>`).join("") : `<option value="">— Önce kullanıcıya Yayıncı rolü ver —</option>`}</select>
            <label>Yayıncı kodu</label>
            <input class="adm-input" id="pub-c">
            <label>İndirim (%)</label>
            <input class="adm-input" type="number" id="pub-d" value="5">
            <label>Gelir paylaşımı (%)</label>
            <input class="adm-input" type="number" id="pub-r" value="10">
            <div style="text-align:right;margin-top:14px"><button type="button" class="adm-btn adm-btn-green" id="pub-s">Kaydet</button></div>
        </section>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <a href="#/store/publisher" style="color:#9db7ff">Yayıncı</a> <span style="opacity:.5">›</span> <strong>Ekle</strong>`, "Yayıncı", "store-publisher");
        document.getElementById("pub-b").addEventListener("click", () => setHash("store/publisher"));
        document.getElementById("pub-s").addEventListener("click", () => {
            const username = document.getElementById("pub-u").value;
            const code = document.getElementById("pub-c").value.trim();
            if(!username || !code){ toast("Kullanıcı ve kod gerekli.", true); return; }
            const all = getStorePublishers().filter(p => p.code !== code);
            all.push({
                username,
                code,
                discountPercent: Number(document.getElementById("pub-d").value) || 0,
                revenueShare: Number(document.getElementById("pub-r").value) || 0
            });
            saveStorePublishers(all);
            toast("Kaydedildi.");
            setHash("store/publisher");
        });
    }

    /* ---------- Hediye ---------- */
    function renderGifts(rest){
        if(rest[1] === "new") return renderGiftForm();
        const list = getStoreGifts();
        if(!list.length){
            layout(`<div class="adm-empty" style="padding:40px"><h2>Hediye yok</h2>
                <button type="button" class="adm-btn adm-btn-green" id="gf-go">Hediye Oluştur</button></div>`,
                `Mağaza <span style="opacity:.5">›</span> <strong>Hediyeler</strong>`, "Hediye", "store-gifts");
            document.getElementById("gf-go").addEventListener("click", () => setHash("store/gifts/new"));
            return;
        }
        const rows = list.map(g => `<tr><td>${esc(g.code)}</td><td>${esc(g.type)}</td><td>${esc(g.type === "credit" ? g.creditAmount : g.productId)}</td>
            <td><button type="button" class="adm-mini red" data-dg="${escAttr(g.code)}">🗑</button></td></tr>`).join("");
        layout(`<div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Hediyeler</h1>
            <button type="button" class="adm-btn adm-btn-primary" id="gf-n">Hediye Oluştur</button></div>
            <table class="adm-table"><thead><tr><th>Kod</th><th>Tür</th><th>Değer</th><th></th></tr></thead><tbody>${rows}</tbody></table>`,
            `Mağaza <span style="opacity:.5">›</span> <strong>Hediyeler</strong>`, "Hediye", "store-gifts");
        document.getElementById("gf-n").addEventListener("click", () => setHash("store/gifts/new"));
        document.querySelectorAll("[data-dg]").forEach(b => b.addEventListener("click", () => {
            saveStoreGifts(getStoreGifts().filter(g => g.code !== b.getAttribute("data-dg")));
            renderGifts(["gifts"]);
        }));
    }

    function renderGiftForm(){
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Hediye Oluştur</h1>
            <button type="button" class="adm-btn adm-btn-ghost" id="gf-b">Geri</button></div>
        <section class="adm-card">
            <label>Hediye kodu</label>
            <div style="display:flex;gap:8px"><input class="adm-input" id="gf-code" style="flex:1"><button type="button" class="adm-btn adm-btn-ghost" id="gf-gen">Oluştur</button></div>
            <label>Tür</label>
            <select class="adm-input" id="gf-ty"><option value="product">Ürün</option><option value="credit">Kredi</option></select>
            <div id="gf-pwrap"><label>Ürün</label><select class="adm-input" id="gf-pid">${getStoreProducts().map(p => `<option value="${escAttr(p.id)}">${esc(trimStr(p.name))}</option>`).join("")}</select></div>
            <div id="gf-cwrap" style="display:none"><label>Kredi miktarı</label><input class="adm-input" type="number" id="gf-cred" value="10"></div>
            <label>Son kullanma</label>
            <div style="display:flex;gap:8px;align-items:center"><input class="adm-input" type="date" id="gf-ex"><label class="st-inline"><input type="checkbox" id="gf-exn" checked> Asla</label></div>
            <label>Kullanım limiti</label>
            <div style="display:flex;gap:8px;align-items:center"><input class="adm-input" type="number" id="gf-lim"><label class="st-inline"><input type="checkbox" id="gf-limu" checked> Sınırsız</label></div>
            <div style="text-align:right;margin-top:14px"><button type="button" class="adm-btn adm-btn-green" id="gf-sv">Oluştur</button></div>
        </section>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <a href="#/store/gifts" style="color:#9db7ff">Hediyeler</a> <span style="opacity:.5">›</span> <strong>Ekle</strong>`, "Hediye", "store-gifts");
        document.getElementById("gf-ty").addEventListener("change", e => {
            document.getElementById("gf-pwrap").style.display = e.target.value === "product" ? "block" : "none";
            document.getElementById("gf-cwrap").style.display = e.target.value === "credit" ? "block" : "none";
        });
        document.getElementById("gf-gen").addEventListener("click", () => {
            document.getElementById("gf-code").value = "GIFT" + Math.random().toString(36).slice(2, 9).toUpperCase();
        });
        document.getElementById("gf-b").addEventListener("click", () => setHash("store/gifts"));
        document.getElementById("gf-sv").addEventListener("click", () => {
            const code = document.getElementById("gf-code").value.trim();
            if(!code){ toast("Kod gerekli.", true); return; }
            const type = document.getElementById("gf-ty").value;
            const row = {
                code,
                type,
                productId: type === "product" ? document.getElementById("gf-pid").value : "",
                creditAmount: type === "credit" ? Number(document.getElementById("gf-cred").value) : 0,
                neverExpiry: document.getElementById("gf-exn").checked,
                expiry: document.getElementById("gf-exn").checked ? "" : document.getElementById("gf-ex").value,
                usageLimit: document.getElementById("gf-limu").checked ? null : Number(document.getElementById("gf-lim").value)
            };
            saveStoreGifts(getStoreGifts().filter(g => g.code !== code).concat([row]));
            toast("Hediye oluşturuldu.");
            setHash("store/gifts");
        });
    }

    /* ---------- Sipariş / Ödemeler ---------- */
    function renderOrders(){
        const q = st.ordersQ.trim().toLowerCase();
        let all = getStoreOrders().filter(o => !q ||
            (o.username + " " + (o.id || "")).toLowerCase().includes(q));
        const pages = Math.max(1, Math.ceil(all.length / PAGE));
        const p = Math.min(st.ordersPage, pages);
        const slice = all.slice((p - 1) * PAGE, p * PAGE);
        const rows = slice.map(o => `<tr><td>${esc(o.id)}</td><td>${esc(o.username)}</td><td>${esc(storeFormatMoney(o.total))}</td><td>${esc(o.paymentMethod)}</td><td>${esc(o.status)}</td><td>${esc(o.date)}</td></tr>`).join("");
        layout(`<h1 class="adm-title">Siparişler</h1>
            <div class="adm-search"><label>Siparişler için arama</label>
            <div class="adm-input-wrap"><input class="adm-input" id="oq" placeholder="Ara..." value="${escAttr(st.ordersQ)}"></div></div>
            <table class="adm-table" style="margin-top:12px"><thead><tr><th>ID</th><th>Kullanıcı</th><th>Toplam</th><th>Ödeme</th><th>Durum</th><th>Tarih</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="adm-empty">Kayıt yok</td></tr>`}</tbody></table>
            <div class="adm-pager">
                <button type="button" ${p <= 1 ? "disabled style=opacity:.4" : ""} id="oprev">← Önceki</button><span>${p}</span>
                <button type="button" ${p >= pages ? "disabled style=opacity:.4" : ""} id="onext">Sonraki →</button>
            </div>`,
            `Mağaza <span style="opacity:.5">›</span> <strong>Siparişler</strong>`, "Siparişler", "store-orders");
        document.getElementById("oq").addEventListener("input", e => { st.ordersQ = e.target.value; st.ordersPage = 1; renderOrders(); });
        document.getElementById("oprev").addEventListener("click", () => { st.ordersPage--; renderOrders(); });
        document.getElementById("onext").addEventListener("click", () => { st.ordersPage++; renderOrders(); });
    }

    function renderPayments(){
        const q = st.paymentsQ.trim().toLowerCase();
        let all = getStoreOrders().filter(o => (o.paymentMethod || "") === "Manuel Ödeme");
        all = all.filter(o => !q || (o.username + "").toLowerCase().includes(q));
        const pages = Math.max(1, Math.ceil(all.length / PAGE));
        const p = Math.min(st.paymentsPage, pages);
        const slice = all.slice((p - 1) * PAGE, p * PAGE);
        const rows = slice.map(o => `<tr><td>${esc(o.id)}</td><td>${esc(o.username)}</td><td>${esc(storeFormatMoney(o.total))}</td><td>${esc(o.date)}</td></tr>`).join("");
        layout(`<h1 class="adm-title">Ödemeler</h1>
            <p style="color:#8890a8;font-size:13px">Sadece manuel ödeme kayıtları listelenir.</p>
            <section class="adm-card" style="max-width:520px;margin-bottom:16px">
                <h2>Manuel ödeme ekle</h2>
                <label>Kullanıcı adı</label><input class="adm-input" id="mp-u">
                <label>Tutar (kredi)</label><input class="adm-input" type="number" step="0.01" id="mp-a">
                <label>Not</label><input class="adm-input" id="mp-n" placeholder="Opsiyonel">
                <div style="text-align:right;margin-top:10px"><button type="button" class="adm-btn adm-btn-green" id="mp-go">Kaydet</button></div>
            </section>
            <div class="adm-search"><input class="adm-input" id="pq2" placeholder="Ara..." value="${escAttr(st.paymentsQ)}"></div>
            <table class="adm-table" style="margin-top:12px"><thead><tr><th>ID</th><th>Kullanıcı</th><th>Tutar</th><th>Tarih</th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="adm-empty">Manuel ödeme yok</td></tr>`}</tbody></table>
            <div class="adm-pager">
                <button type="button" ${p <= 1 ? "disabled style=opacity:.4" : ""} id="pprev">← Önceki</button><span>${p}</span>
                <button type="button" ${p >= pages ? "disabled style=opacity:.4" : ""} id="pnext">Sonraki →</button>
            </div>`,
            `Mağaza <span style="opacity:.5">›</span> <strong>Ödemeler</strong>`, "Ödemeler", "store-payments");
        document.getElementById("mp-go").addEventListener("click", () => {
            const u = document.getElementById("mp-u").value.trim();
            const a = Number(document.getElementById("mp-a").value);
            const n = document.getElementById("mp-n").value.trim();
            if(!u || !(a > 0)){ toast("Geçersiz.", true); return; }
            appendManualPaymentOrder(u, a, n);
            toast("Manuel ödeme kaydı eklendi.");
            renderPayments();
        });
        document.getElementById("pq2").addEventListener("input", e => { st.paymentsQ = e.target.value; st.paymentsPage = 1; renderPayments(); });
        document.getElementById("pprev").addEventListener("click", () => { st.paymentsPage--; renderPayments(); });
        document.getElementById("pnext").addEventListener("click", () => { st.paymentsPage++; renderPayments(); });
    }

    /* ---------- Toplu indirim / Ayarlar ---------- */
    function renderBulk(){
        const b = getStoreBulkDiscount();
        const prods = getStoreProducts();
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Toplu İndirim</h1></div>
        <section class="adm-card">
            <div class="toggle-row"><span>İndirim durumu</span><div class="switch ${b.enabled ? "on" : ""}" id="bk-on"></div></div>
            <label>İndirim (%)</label><input class="adm-input" type="number" id="bk-p" value="${escAttr(trimStr(b.discountPercent ?? ""))}">
            <label>Son kullanma</label>
            <div style="display:flex;gap:8px;align-items:center"><input class="adm-input" type="date" id="bk-ex" value="${escAttr(trimStr(b.expiry ?? ""))}">
            <label class="st-inline"><input type="checkbox" id="bk-exn" ${b.neverExpiry !== false ? "checked" : ""}> Asla / sınırsız</label></div>
            <label>Ürünler</label>
            <select class="adm-input" id="bk-mode"><option value="all" ${b.productMode !== "selected" ? "selected" : ""}>Tüm ürünler</option><option value="selected" ${b.productMode === "selected" ? "selected" : ""}>Seçili ürünler</option></select>
            <div id="bk-sel" style="display:${b.productMode === "selected" ? "block" : "none"};max-height:200px;overflow:auto;border:1px solid #333;border-radius:8px;padding:8px;margin-top:8px">
                ${prods.map(p => `<label class="st-inline"><input type="checkbox" class="bk-p" value="${escAttr(p.id)}" ${(b.productIds || []).includes(p.id) ? "checked" : ""}> ${esc(trimStr(p.name))}</label><br>`).join("")}
            </div>
            <div style="text-align:right;margin-top:14px"><button type="button" class="adm-btn adm-btn-green" id="bk-sv">Kaydet</button></div>
        </section>`;
        layout(body, `Mağaza <span style="opacity:.5">›</span> <strong>Toplu İndirim</strong>`, "Toplu indirim", "store-bulk");
        sw(document.getElementById("bk-on"));
        document.getElementById("bk-mode").addEventListener("change", e => {
            document.getElementById("bk-sel").style.display = e.target.value === "selected" ? "block" : "none";
        });
        document.getElementById("bk-sv").addEventListener("click", () => {
            const ids = Array.from(document.querySelectorAll(".bk-p:checked")).map(x => x.value);
            saveStoreBulkDiscount({
                enabled: document.getElementById("bk-on").classList.contains("on"),
                discountPercent: Number(document.getElementById("bk-p").value) || 0,
                expiry: document.getElementById("bk-exn").checked ? "" : document.getElementById("bk-ex").value,
                neverExpiry: document.getElementById("bk-exn").checked,
                productMode: document.getElementById("bk-mode").value === "selected" ? "selected" : "all",
                productIds: ids
            });
            toast("Kaydedildi.");
            renderBulk();
        });
    }

    function sw(el){
        el.addEventListener("click", () => el.classList.toggle("on"));
    }

    function storeSettingsSectionHtml(){
        const s = getStoreSettings();
        return `
        <section class="adm-card hub-set-st" id="settings-store-block" style="max-width:920px">
            <h2 class="adm-title" style="margin:0 0 16px;font-size:1.25rem">Mağaza ayarları</h2>
            <label>Minimum ödeme (kredi)</label><input class="adm-input" type="number" step="0.01" id="st-min" value="${escAttr(trimStr(s.minPayment ?? ""))}">
            <label>Maksimum ödeme (kredi)</label><input class="adm-input" type="number" step="0.01" id="st-max" value="${escAttr(trimStr(s.maxPayment ?? ""))}">
            <div class="toggle-row"><span>Vergi</span><div class="switch ${s.taxEnabled ? "on" : ""}" id="st-tax"></div></div>
            <div id="st-taxw" style="display:${s.taxEnabled ? "block" : "none"}"><label>Vergi (%)</label><input class="adm-input" type="number" id="st-txp" value="${escAttr(trimStr(s.taxPercent ?? ""))}"></div>
            <div class="toggle-row"><span>Cashback</span><div class="switch ${s.cashbackEnabled ? "on" : ""}" id="st-cb"></div></div>
            <div id="st-cbw" style="display:${s.cashbackEnabled ? "block" : "none"}"><label>Cashback (%)</label><input class="adm-input" type="number" id="st-cbp" value="${escAttr(trimStr(s.cashbackPercent ?? ""))}"></div>
            <div class="toggle-row"><span>Sepette kullanım şartları onayı</span><div class="switch ${s.cartTermsRequired ? "on" : ""}" id="st-trm"></div></div>
            <div class="toggle-row"><span>Paradan .00 kaldır (görünüm)</span><div class="switch ${s.stripDecimals ? "on" : ""}" id="st-str"></div></div>
            <div class="toggle-row"><span>Sadece kredi ile satın alma</span><div class="switch ${s.creditsOnly ? "on" : ""}" id="st-cro"></div></div>
            <div class="toggle-row"><span>En çok satanlar gösterimi</span><div class="switch ${s.showBestSellers ? "on" : ""}" id="st-bs"></div></div>
            <div class="toggle-row"><span>Satın alma sonrası bilgi (toast)</span><div class="switch ${s.emailOnPurchase ? "on" : ""}" id="st-em"></div></div>
            <p class="muted adm-text-subtle">Açık olduğunda sepet ödeme sonrası bildirimi biraz daha ayrıntılı gösterilir.</p>
            <div style="text-align:right;margin-top:14px"><button type="button" class="adm-btn adm-btn-green" id="st-sv">Değişiklikleri Kaydet</button></div>
        </section>`;
    }

    function bindStoreSettingsSection(root, onSaved){
        const scope = root && root.querySelector ? root : document;
        const tax = scope.querySelector("#st-tax");
        const cb = scope.querySelector("#st-cb");
        if(!tax || !cb) return;
        sw(tax);
        sw(cb);
        sw(scope.querySelector("#st-trm"));
        sw(scope.querySelector("#st-str"));
        sw(scope.querySelector("#st-cro"));
        sw(scope.querySelector("#st-bs"));
        sw(scope.querySelector("#st-em"));
        tax.addEventListener("click", () => {
            scope.querySelector("#st-taxw").style.display = tax.classList.contains("on") ? "block" : "none";
        });
        cb.addEventListener("click", () => {
            scope.querySelector("#st-cbw").style.display = cb.classList.contains("on") ? "block" : "none";
        });
        scope.querySelector("#st-sv").addEventListener("click", () => {
            saveStoreSettings({
                minPayment: Number(scope.querySelector("#st-min").value) || 0,
                maxPayment: Number(scope.querySelector("#st-max").value) || 9999,
                taxEnabled: scope.querySelector("#st-tax").classList.contains("on"),
                taxPercent: Number(scope.querySelector("#st-txp").value) || 0,
                cashbackEnabled: scope.querySelector("#st-cb").classList.contains("on"),
                cashbackPercent: Number(scope.querySelector("#st-cbp").value) || 0,
                cartTermsRequired: scope.querySelector("#st-trm").classList.contains("on"),
                stripDecimals: scope.querySelector("#st-str").classList.contains("on"),
                creditsOnly: scope.querySelector("#st-cro").classList.contains("on"),
                showBestSellers: scope.querySelector("#st-bs").classList.contains("on"),
                emailOnPurchase: scope.querySelector("#st-em").classList.contains("on")
            });
            toast("Mağaza ayarları kaydedildi.");
            if(onSaved) onSaved();
        });
    }

    function renderSettings(){
        const body = `
        <div class="adm-toolbar"><h1 class="adm-title" style="margin:0">Mağaza Ayarları</h1></div>
        ${storeSettingsSectionHtml()}`;
        layout(body, `<a href="#/store/products" style="color:#9db7ff;text-decoration:none">Mağaza</a> <span style="opacity:.5">›</span> <strong>Ayarlar</strong>`, "Ayarlar", "store-settings");
        bindStoreSettingsSection(document, () => renderSettings());
    }

    window.monsterMcStoreSettingsSection = {
        html: storeSettingsSectionHtml,
        bind: bindStoreSettingsSection
    };

    window.routeMonsterMcStore = function(r){
        if(r.path !== "store"){
            return false;
        }
        ensureStoreSeed();
        const rest = r.rest || [];
        const a = rest[0] || "products";

        const map = {
            products: () => renderProducts(rest),
            categories: () => renderCategories(rest),
            servers: () => renderServers(),
            coupons: () => renderCoupons(rest),
            publisher: () => renderPublisher(rest),
            gifts: () => renderGifts(rest),
            orders: () => renderOrders(),
            payments: () => renderPayments(),
            bulk: () => renderBulk(),
            settings: () => {
                location.hash = "#/settings/store";
            }
        };
        const fn = map[a];
        if(fn){
            fn();
            return true;
        }
        renderProducts(rest);
        return true;
    };
})();
