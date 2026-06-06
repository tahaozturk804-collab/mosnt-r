/* Genel — Haberler (#/general/news) */
(function(){
    "use strict";

    const PAGE = 8;
    const st = { page: 1, q: "" };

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

    function layout(main, crumb, navKey){
        const shell = window.__admLayoutShell;
        if(!shell) return;
        document.getElementById("admin-root").innerHTML = shell(main, crumb, "Genel", "general");
        if(window.__admNavActive) window.__admNavActive(navKey || "general-news");
        if(window.__admAttachShellHandlers) window.__admAttachShellHandlers();
        if(window.__admSetRail) window.__admSetRail(navKey || "general-news");
    }

    function setHash(path){
        location.hash = "#/" + path;
    }

    function relTime(ts){
        const d = (Date.now() - Number(ts || 0)) / 864e5;
        if(d < 1) return "Bugün";
        if(d < 2) return "Dün";
        if(d < 30) return `${Math.floor(d)} gün önce`;
        if(d < 365) return `${Math.floor(d / 30)} ay önce`;
        return `${Math.floor(d / 365)} yıl önce`;
    }

    function bindRichEditor(host){
        const ed = host.querySelector(".adm-rich-ed");
        if(!ed) return;
        host.querySelectorAll("[data-rich-cmd]").forEach(btn => {
            btn.addEventListener("mousedown", e => {
                e.preventDefault();
            });
            btn.addEventListener("click", e => {
                e.preventDefault();
                ed.focus();
                const cmd = btn.getAttribute("data-rich-cmd");
                const arg = btn.getAttribute("data-rich-arg");
                if(cmd === "createLink"){
                    const url = window.prompt("Bağlantı URL", "https://");
                    if(url) document.execCommand("createLink", false, url);
                    return;
                }
                document.execCommand(cmd, false, arg || null);
            });
        });
    }

    function renderNewsList(){
        document.body.classList.add("adm-body");
        ensureDefaultNewsArticles();
        const q = st.q.trim().toLowerCase();
        let list = getNewsArticles().slice().sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        if(q){
            list = list.filter(n => {
                const blob = `${n.title} ${n.authorUsername || ""} ${(n.body || "").replace(/<[^>]+>/g, " ")}`;
                return blob.toLowerCase().includes(q);
            });
        }
        const pages = Math.max(1, Math.ceil(list.length / PAGE));
        if(st.page > pages) st.page = pages;
        const start = (st.page - 1) * PAGE;
        const slice = list.slice(start, start + PAGE);

        const rows = slice.map(n => `
            <tr>
                <td><b>${esc(n.title)}</b><div style="font-size:12px;color:#8890a8">#${esc(String(n.id))}</div></td>
                <td>${esc(n.authorDisplay || n.authorUsername || "—")} <small style="opacity:.7">@${esc(String(n.authorUsername || "").toLowerCase())}</small></td>
                <td>${Number(n.views) || 0} Görüntülenme</td>
                <td>${Number(n.commentsCount) || 0}</td>
                <td>${esc(n.dateLabel || "")}<div style="font-size:12px;color:#8890a8">${relTime(n.createdAt)}</div></td>
                <td style="text-align:right;white-space:nowrap">
                    <a class="adm-mini" href="updates.html#n-${escAttr(n.id)}" target="_blank" rel="noopener" title="Görüntüle">👁</a>
                    <button type="button" class="adm-mini green" data-ne="${escAttr(String(n.id))}">✎</button>
                    <button type="button" class="adm-mini red" data-nd="${escAttr(String(n.id))}">🗑</button>
                </td>
            </tr>`).join("");

        const emptyRow = `<tr><td colspan="6"><div class="adm-empty">Haber yok.</div></td></tr>`;

        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">Haberler</h1>
                <button type="button" class="adm-btn adm-btn-primary" id="news-new">Yeni Ekle</button>
            </div>
            <div class="adm-search">
                <label>Haberler için arama yap</label>
                <div class="adm-input-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="#8b93a8" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.3-4.3"/></svg>
                    <input class="adm-input" id="news-q" placeholder="Ara..." value="${escAttr(st.q)}">
                </div>
            </div>
            <div class="adm-table-wrap" style="margin-top:14px">
                <table class="adm-table">
                    <thead><tr><th>Başlık/ID</th><th>Yazar</th><th>Görüntülemeler</th><th>Yorumlar</th><th>Tarih</th><th></th></tr></thead>
                    <tbody>${rows || emptyRow}</tbody>
                </table>
            </div>
            <div class="adm-pager">
                <button type="button" ${st.page <= 1 ? "disabled style='opacity:.4'" : ""} data-np="prev">← Önceki</button>
                <span>${st.page}</span>
                <button type="button" ${st.page >= pages ? "disabled style='opacity:.4'" : ""} data-np="next">Sonraki →</button>
            </div>`;

        layout(body, `Genel <span style="opacity:.5">›</span> <strong>Haberler</strong>`, "general-news");

        document.getElementById("news-new")?.addEventListener("click", () => setHash("general/news/new"));
        document.getElementById("news-q")?.addEventListener("input", e => {
            st.q = e.target.value;
            st.page = 1;
            renderNewsList();
        });
        document.querySelectorAll("[data-np]").forEach(b => b.addEventListener("click", () => {
            if(b.getAttribute("data-np") === "prev") st.page--;
            else st.page++;
            renderNewsList();
        }));
        document.querySelectorAll("[data-ne]").forEach(b => b.addEventListener("click", () => setHash("general/news/edit/" + encodeURIComponent(b.getAttribute("data-ne")))));
        document.querySelectorAll("[data-nd]").forEach(b => b.addEventListener("click", () => {
            const id = b.getAttribute("data-nd");
            if(!confirm("Haber silinsin mi?")) return;
            saveNewsArticles(getNewsArticles().filter(x => String(x.id) !== id));
            if(typeof pushAdminAudit === "function") pushAdminAudit("Haber silindi", id);
            toast("Silindi.");
            renderNewsList();
        }));
    }

    function renderNewsForm(editId){
        document.body.classList.add("adm-body");
        ensureDefaultNewsArticles();
        const me = getCurrentUser();
        const existing = editId ? getNewsArticles().find(x => String(x.id) === String(editId)) : null;
        const isNew = !existing;
        const pageTitle = isNew ? "Haber Oluştur" : "Haber Düzenle";
        const allowCom = existing ? existing.allowComments !== false : true;
        const imgSrc = existing && existing.image ? escAttr(existing.image) : "";

        const body = `
            <div class="adm-toolbar">
                <h1 class="adm-title" style="margin:0">${esc(pageTitle)}</h1>
                <button type="button" class="adm-btn adm-btn-ghost" id="news-back">Geri</button>
            </div>
            <section class="adm-card adm-form adm-news-form" style="max-width:920px">
                <label>Başlık</label>
                <input class="adm-input" id="nf-title" value="${escAttr(existing ? existing.title : "")}">
                <label>İçerik</label>
                <div class="adm-rich-wrap" id="nf-rich">
                    <div class="adm-rich-toolbar">
                        <button type="button" class="adm-rich-btn" data-rich-cmd="formatBlock" data-rich-arg="p">Paragraf</button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="bold" title="Kalın"><b>B</b></button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="italic" title="İtalik"><i>I</i></button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="underline" title="Alt çizgi"><u>U</u></button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="strikeThrough" title="Üstü çizili"><s>S</s></button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="insertUnorderedList">Liste</button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="insertOrderedList">Numara</button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="createLink">Bağlantı</button>
                        <button type="button" class="adm-rich-btn" data-rich-cmd="removeFormat">Biçimi sıfırla</button>
                    </div>
                    <div class="adm-rich-ed" id="nf-body-ed" contenteditable="true" role="textbox" aria-multiline="true"></div>
                </div>
                <div class="toggle-row" style="margin-top:6px"><span>Yorumlara izin ver</span><div class="switch ${allowCom ? "on" : ""}" id="nf-comments" role="switch" aria-checked="${allowCom ? "true" : "false"}"></div></div>
                <label style="margin-top:16px">Resim</label>
                <p style="font-size:12px;color:var(--adm-muted);margin:0 0 8px">Kapak görseli ekleyin (isteğe bağlı).</p>
                <div class="adm-image-zone" id="nf-img-zone">
                    <input type="file" id="nf-file" accept="image/*" hidden>
                    <button type="button" class="adm-btn adm-btn-ghost" id="nf-pick">Resim seç</button>
                    <span class="adm-image-hint">veya dosyayı buraya bırakın</span>
                    <div class="adm-image-preview" id="nf-preview" style="${imgSrc ? "" : "display:none"}">
                        ${imgSrc ? `<img src="${imgSrc}" alt="">` : ""}
                    </div>
                </div>
                <label>Görüntülenme (isteğe bağlı düzeltme)</label>
                <input class="adm-input" type="number" min="0" step="1" id="nf-views" value="${escAttr(String(existing ? (Number(existing.views) || 0) : 0))}">
                <div style="text-align:right;margin-top:18px">
                    <button type="button" class="adm-btn adm-btn-green" id="nf-save">${existing ? "Kaydet" : "Oluştur"}</button>
                </div>
            </section>`;

        layout(body, `Genel <span style="opacity:.5">›</span> Haberler <span style="opacity:.5">›</span> <strong>${esc(isNew ? "Oluştur" : "Düzenle")}</strong>`, "general-news");

        const ed = document.getElementById("nf-body-ed");
        ed.innerHTML = existing && existing.body ? existing.body : "";

        let pendingImage = existing && existing.image ? existing.image : null;
        let clearImage = false;

        bindRichEditor(document.getElementById("nf-rich"));

        const zone = document.getElementById("nf-img-zone");
        const fileInput = document.getElementById("nf-file");
        const preview = document.getElementById("nf-preview");

        function showPreview(src){
            clearImage = false;
            pendingImage = src || null;
            if(!src){
                preview.style.display = "none";
                preview.innerHTML = "";
                return;
            }
            preview.style.display = "block";
            preview.innerHTML = `<img src="${escAttr(src)}" alt="">`;
        }

        document.getElementById("nf-pick")?.addEventListener("click", () => fileInput?.click());
        fileInput?.addEventListener("change", () => {
            const f = fileInput.files && fileInput.files[0];
            if(!f) return;
            const r = new FileReader();
            r.onload = () => showPreview(String(r.result || ""));
            r.readAsDataURL(f);
        });
        ["dragenter", "dragover"].forEach(ev => {
            zone?.addEventListener(ev, e => {
                e.preventDefault();
                e.stopPropagation();
                zone.classList.add("adm-image-zone-over");
            });
        });
        ["dragleave", "drop"].forEach(ev => {
            zone?.addEventListener(ev, e => {
                e.preventDefault();
                e.stopPropagation();
                zone.classList.remove("adm-image-zone-over");
            });
        });
        zone?.addEventListener("drop", e => {
            const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
            if(!f || !/^image\//.test(f.type)) return;
            const r = new FileReader();
            r.onload = () => showPreview(String(r.result || ""));
            r.readAsDataURL(f);
        });

        preview?.addEventListener("dblclick", e => {
            if(e.target.tagName !== "IMG") return;
            if(!confirm("Resmi kaldırmak istiyor musunuz?")) return;
            clearImage = true;
            pendingImage = null;
            if(fileInput) fileInput.value = "";
            showPreview("");
        });

        let allowComments = allowCom;
        const sw = document.getElementById("nf-comments");
        sw?.addEventListener("click", () => {
            allowComments = !allowComments;
            sw.classList.toggle("on", allowComments);
            sw.setAttribute("aria-checked", allowComments ? "true" : "false");
        });

        document.getElementById("news-back")?.addEventListener("click", () => setHash("general/news"));
        document.getElementById("nf-save")?.addEventListener("click", () => {
            const title = (document.getElementById("nf-title").value || "").trim();
            const htmlBody = (ed && ed.innerHTML ? ed.innerHTML : "").trim();
            const plain = (ed && ed.innerText ? ed.innerText : "").trim();
            const views = Number(document.getElementById("nf-views").value) || 0;
            if(!title || !plain){
                toast("Başlık ve içerik gerekli.", true);
                return;
            }
            let list = getNewsArticles().map(x => Object.assign({}, x));
            const now = Date.now();
            const imageVal = clearImage ? "" : (pendingImage != null ? pendingImage : (existing && existing.image) || "");
            if(existing){
                const ix = list.findIndex(x => String(x.id) === String(editId));
                if(ix === -1) return;
                list[ix].title = title;
                list[ix].body = htmlBody;
                list[ix].views = views;
                list[ix].image = imageVal;
                list[ix].allowComments = allowComments;
                list[ix].dateLabel = new Date(list[ix].createdAt || now).toLocaleString("tr-TR");
                if(typeof list[ix].category !== "undefined") delete list[ix].category;
                if(typeof pushAdminAudit === "function") pushAdminAudit("Haber güncellendi", title);
            }else{
                list.unshift({
                    id: now,
                    title,
                    body: htmlBody,
                    image: imageVal,
                    allowComments,
                    authorUsername: me ? me.username : "admin",
                    authorDisplay: me ? me.username : "Admin",
                    views,
                    commentsCount: 0,
                    createdAt: now,
                    dateLabel: new Date(now).toLocaleString("tr-TR")
                });
                if(typeof pushAdminAudit === "function") pushAdminAudit("Haber oluşturuldu", title);
            }
            saveNewsArticles(list);
            toast("Kaydedildi.");
            setHash("general/news");
        });
    }

    window.routeMonsterMcGeneral = function(r){
        if(r.path !== "general"){
            return false;
        }
        const rest = r.rest || [];
        const a = rest[0] || "news";
        if(a !== "news"){
            return false;
        }
        if(rest[1] === "new"){
            renderNewsForm(null);
            return true;
        }
        if(rest[1] === "edit" && rest[2]){
            renderNewsForm(decodeURIComponent(rest[2]));
            return true;
        }
        renderNewsList();
        return true;
    };
})();
