(function(){
    "use strict";

    let expireTimer = null;
    let resendTimer = null;
    let expireAt = 0;
    let resendAt = 0;
    let currentEmail = "";

    function setMsg(text, ok){
        const box = document.getElementById("vr-msg");
        if(!box) return;
        box.textContent = text || "";
        box.classList.toggle("ok", !!ok);
    }

    function fmt(ms){
        const sec = Math.max(0, Math.floor(ms / 1000));
        const m = String(Math.floor(sec / 60)).padStart(2, "0");
        const s = String(sec % 60).padStart(2, "0");
        return `${m}:${s}`;
    }

    function updateCountdowns(){
        const now = Date.now();
        const expireLeft = Math.max(0, expireAt - now);
        const resendLeft = Math.max(0, resendAt - now);
        const ex = document.getElementById("vr-expire");
        const rs = document.getElementById("vr-resend");
        const rb = document.getElementById("vr-resend-btn");
        if(ex) ex.textContent = fmt(expireLeft);
        if(rs) rs.textContent = fmt(resendLeft);
        if(rb) rb.disabled = resendLeft > 0;
    }

    async function sendCode(){
        setMsg("Kod gönderiliyor...", true);
        const r = await sendOtpEmail(currentEmail);
        if(!r.ok){
            setMsg(r.error || "Kod gönderilemedi.", false);
            return false;
        }
        expireAt = Date.now() + (10 * 60 * 1000);
        resendAt = Date.now() + (2 * 60 * 1000);
        updateCountdowns();
        setMsg("Kod gönderildi. E-postanı kontrol et.", true);
        return true;
    }

    async function completeRegister(){
        const pending = getPendingRegister();
        if(!pending || String(pending.email || "").toLowerCase() !== currentEmail.toLowerCase()){
            setMsg("Kayıt bilgisi bulunamadı. Lütfen tekrar kayıt formundan başla.", false);
            return;
        }
        const code = (document.getElementById("vr-code").value || "").trim();
        if(!code){
            setMsg("Kodu gir.", false);
            return;
        }
        if(Date.now() > expireAt){
            setMsg("Kod süresi doldu. Tekrar gönder butonu ile yeni kod al.", false);
            return;
        }
        setMsg("Kod doğrulanıyor...", true);
        const v = await verifyOtpCode(currentEmail, code);
        if(!v.ok){
            setMsg(v.error || "Kod doğrulanamadı.", false);
            return;
        }

        const users = getUsers();
        if(users.find(u => u.username === pending.username)){
            setMsg("Bu kullanıcı adı zaten kayıtlı.", false);
            return;
        }
        if(users.find(u => String(u.email || "").toLowerCase() === currentEmail.toLowerCase())){
            setMsg("Bu e-posta zaten kayıtlı.", false);
            return;
        }

        const newUser = withUserDefaults({
            username: pending.username,
            email: pending.email,
            phone: pending.phone || "",
            password: pending.password,
            created: new Date().toLocaleString("tr-TR"),
            registeredAt: Date.now()
        });
        users.push(newUser);
        saveUsers(users);
        clearPendingRegister();
        setMsg("Kayıt başarılı. Giriş sayfasına yönlendiriliyorsun...", true);
        window.setTimeout(() => {
            location.href = "login.html";
        }, 800);
    }

    window.initVerifyRegisterPage = async function(){
        const pending = getPendingRegister();
        const queryEmail = new URLSearchParams(location.search).get("email") || "";
        currentEmail = String(queryEmail || (pending && pending.email) || "").trim().toLowerCase();

        if(!currentEmail || !pending){
            setMsg("Doğrulama için aktif kayıt bulunamadı. Kayıt sayfasına dön.", false);
            return;
        }

        const emailBox = document.getElementById("vr-email");
        if(emailBox) emailBox.textContent = currentEmail;

        const ok = await sendCode();
        if(ok){
            expireTimer = window.setInterval(updateCountdowns, 1000);
            resendTimer = expireTimer;
        }

        document.getElementById("vr-verify-btn")?.addEventListener("click", completeRegister);
        document.getElementById("vr-resend-btn")?.addEventListener("click", async () => {
            await sendCode();
        });
        document.getElementById("vr-back-btn")?.addEventListener("click", () => {
            location.href = "register.html";
        });
    };
})();

