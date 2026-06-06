/* Birleşik ayarlar: #/settings, #/settings/support, #/settings/store */
(function(){
    "use strict";

    function render(pane){
        const sup = window.monsterMcSupportSettingsSection;
        const st = window.monsterMcStoreSettingsSection;
        if(!sup || !st || !window.__admLayoutShell){
            return;
        }
        document.body.classList.add("adm-body");

        let inner;
        let sidebarMode;
        let crumb;
        const navKey = pane === "store" ? "settings-store" : pane === "support" ? "settings-support" : "settings-hub";

        if(pane === "support"){
            sidebarMode = "support";
            crumb = `Destek <span style="opacity:.5">›</span> <strong>Ayarlar</strong>`;
            inner = `
            <h1 class="adm-title" style="margin-bottom:6px">Destek ayarları</h1>
            <p style="color:var(--adm-muted);margin:0 0 22px;font-size:14px;line-height:1.45">Destek talepleri, şablon ve bildirim seçenekleri.</p>
            ${sup.html()}`;
        }else if(pane === "store"){
            sidebarMode = "store";
            crumb = `Mağaza <span style="opacity:.5">›</span> <strong>Ayarlar</strong>`;
            inner = `
            <h1 class="adm-title" style="margin-bottom:6px">Mağaza ayarları</h1>
            <p style="color:var(--adm-muted);margin:0 0 22px;font-size:14px;line-height:1.45">Ödeme, vergi ve mağaza davranışı.</p>
            ${st.html()}`;
        }else{
            sidebarMode = "settings";
            crumb = `<strong>Ayarlar</strong>`;
            inner = `
            <h1 class="adm-title" style="margin-bottom:6px">Ayarlar</h1>
            <p style="color:var(--adm-muted);margin:0 0 16px;font-size:14px;line-height:1.45">Destek ve mağaza seçenekleri ayrı sekmelerdedir.</p>
            <div class="adm-segment adm-settings-tabs" style="margin-bottom:20px">
                <button type="button" class="active" data-set-tab="sup">Destek</button>
                <button type="button" data-set-tab="st">Mağaza</button>
            </div>
            <div id="adm-tab-sup" class="adm-settings-tab-panel">${sup.html()}</div>
            <div id="adm-tab-st" class="adm-settings-tab-panel" style="display:none">${st.html()}</div>`;
        }

        document.getElementById("admin-root").innerHTML = window.__admLayoutShell(inner, crumb, "Ayarlar", sidebarMode);
        if(window.__admNavActive) window.__admNavActive(navKey);
        if(window.__admAttachShellHandlers) window.__admAttachShellHandlers();
        if(window.__admSetRail) window.__admSetRail(navKey);

        const scroll = document.querySelector(".adm-shell .adm-scroll");
        const scope = scroll || document;
        sup.bind(scope);
        st.bind(scope);

        if(!pane){
            const tabBtns = document.querySelectorAll("[data-set-tab]");
            const pSup = document.getElementById("adm-tab-sup");
            const pSt = document.getElementById("adm-tab-st");
            tabBtns.forEach(btn => btn.addEventListener("click", () => {
                const t = btn.getAttribute("data-set-tab");
                tabBtns.forEach(b => b.classList.toggle("active", b === btn));
                if(t === "sup"){
                    pSup.style.display = "";
                    pSt.style.display = "none";
                }else{
                    pSup.style.display = "none";
                    pSt.style.display = "";
                }
            }));
        }
    }

    window.routeMonsterMcSettings = function(r){
        if(r.path !== "settings"){
            return false;
        }
        const pane = (r.rest && r.rest[0]) || "";
        if(pane !== "support" && pane !== "store" && pane !== ""){
            render("");
            return true;
        }
        render(pane);
        return true;
    };
})();
