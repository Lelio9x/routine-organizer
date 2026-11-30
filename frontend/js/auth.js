const AUTH_API_PREFIX = "/auth";
const AUTH_TOKEN_KEY = "auth_token";

const authScreen = document.getElementById("authScreen");
const appScreen = document.getElementById("appScreen");
const authError = document.getElementById("authError");
const authSuccess = document.getElementById("authSuccess");
const tabLoginBtn = document.getElementById("tabLoginBtn");
const tabRegisterBtn = document.getElementById("tabRegisterBtn");
const authTabsWrapper = tabLoginBtn ? tabLoginBtn.parentElement : null;

const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const verifyEmailForm = document.getElementById("verifyEmailForm");
const forgotPasswordForm = document.getElementById("forgotPasswordForm");
const resetPasswordForm = document.getElementById("resetPasswordForm");

const forgotPasswordLink = document.getElementById("forgotPasswordLink");
const verifyEmailDisplay = document.getElementById("verifyEmailDisplay");
const verifyCodeInput = document.getElementById("verifyCodeInput");
const resendVerifyCodeBtn = document.getElementById("resendVerifyCodeBtn");

const forgotEmailInput = document.getElementById("forgotEmailInput");
const resetEmailDisplay = document.getElementById("resetEmailDisplay");
const resetCodeInput = document.getElementById("resetCodeInput");
const resendResetCodeBtn = document.getElementById("resendResetCodeBtn");
const backToLoginButtons = document.querySelectorAll(".back-to-login-btn");

const logoutBtn = document.getElementById("logoutBtn");
const specialMenu = document.getElementById("specialMenu");
const currentUserBadge = document.getElementById("currentUserBadge");

let pendingVerificationEmail = "";
let pendingResetEmail = "";

function showAuthError(message) {
    hideAuthSuccess();
    authError.textContent = message;
    authError.classList.remove("d-none");
}

function hideAuthError() {
    authError.textContent = "";
    authError.classList.add("d-none");
}

function showAuthSuccess(message) {
    hideAuthError();
    if (!authSuccess) return;
    authSuccess.textContent = message;
    authSuccess.classList.remove("d-none");
}

function hideAuthSuccess() {
    if (!authSuccess) return;
    authSuccess.textContent = "";
    authSuccess.classList.add("d-none");
}

function evaluatePasswordRules(password) {
    const rules = {
        length: password.length >= 8,
        upper: /[A-Z]/.test(password),
        lower: /[a-z]/.test(password),
        number: /\d/.test(password),
        special: /[^A-Za-z0-9]/.test(password)
    };
    const allValid = Object.values(rules).every(Boolean);
    return { rules, allValid };
}

function bindPasswordControls(inputId, toggleBtnId, rulesListId, submitBtnId) {
    const input = document.getElementById(inputId);
    const toggleBtn = document.getElementById(toggleBtnId);
    const submitBtn = document.getElementById(submitBtnId);
    const ruleItems = document.querySelectorAll(`#${rulesListId} .password-rule`);

    function updateChecklist() {
        if (!input || !submitBtn) return;

        const { rules, allValid } = evaluatePasswordRules(input.value);

        ruleItems.forEach((item) => {
            const key = item.dataset.rule;
            const isMet = Boolean(rules[key]);
            const icon = item.querySelector("i");

            item.classList.toggle("valid", isMet);
            if (icon) {
                icon.className = isMet ? "bi bi-check-circle-fill" : "bi bi-circle";
            }
        });

        submitBtn.disabled = !allValid;
        input.setCustomValidity(
            allValid ? "" : "A senha precisa atender a todos os requisitos."
        );
    }

    if (input) {
        input.addEventListener("input", updateChecklist);
        updateChecklist();
    }

    if (toggleBtn && input) {
        toggleBtn.addEventListener("click", () => {
            const isPassword = input.type === "password";
            input.type = isPassword ? "text" : "password";
            const icon = toggleBtn.querySelector("i");
            if (icon) {
                icon.className = isPassword ? "bi bi-eye-slash" : "bi bi-eye";
            }
        });
    }

    return updateChecklist;
}

const updateRegisterChecklist = bindPasswordControls(
    "registerPassword",
    "toggleRegisterPassword",
    "passwordRequirements",
    "registerSubmitBtn"
);

const updateResetChecklist = bindPasswordControls(
    "resetNewPassword",
    "toggleResetPassword",
    "resetPasswordRequirements",
    "resetSubmitBtn"
);

function sanitizeOtpInput(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener("input", () => {
        inputEl.value = inputEl.value.replace(/\D/g, "").slice(0, 6);
    });
}

sanitizeOtpInput(verifyCodeInput);
sanitizeOtpInput(resetCodeInput);

function switchAuthView(mode, keepMessages = false) {
    if (!keepMessages) {
        hideAuthError();
        hideAuthSuccess();
    }

    const showTabs = mode === "login" || mode === "register";
    if (authTabsWrapper) {
        authTabsWrapper.classList.toggle("d-none", !showTabs);
    }

    tabLoginBtn.classList.toggle("active", mode === "login");
    tabRegisterBtn.classList.toggle("active", mode === "register");

    loginForm.classList.toggle("d-none", mode !== "login");
    registerForm.classList.toggle("d-none", mode !== "register");
    if (verifyEmailForm) verifyEmailForm.classList.toggle("d-none", mode !== "verify");
    if (forgotPasswordForm) forgotPasswordForm.classList.toggle("d-none", mode !== "forgot");
    if (resetPasswordForm) resetPasswordForm.classList.toggle("d-none", mode !== "reset");
}

function enterApp(user) {
    hideAuthError();
    hideAuthSuccess();
    authScreen.classList.add("d-none");
    appScreen.classList.remove("d-none");

    if (currentUserBadge) {
        currentUserBadge.textContent = user.name;
    }

    if (specialMenu) {
        specialMenu.classList.toggle("d-none", !user.is_special);
    }

    if (typeof renderWeekStrip === "function") {
        renderWeekStrip();
    }

    if (typeof loadRoutineData === "function") {
        loadRoutineData();
    }

    if (user.is_special && typeof loadSpecialData === "function") {
        loadSpecialData();
    }
}

function exitApp() {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    appScreen.classList.add("d-none");
    authScreen.classList.remove("d-none");

    if (specialMenu) {
        specialMenu.classList.add("d-none");
    }

    if (currentUserBadge) {
        currentUserBadge.textContent = "";
    }

    loginForm.reset();
    registerForm.reset();
    if (verifyEmailForm) verifyEmailForm.reset();
    if (forgotPasswordForm) forgotPasswordForm.reset();
    if (resetPasswordForm) resetPasswordForm.reset();

    updateRegisterChecklist();
    updateResetChecklist();
    switchAuthView("login");
}

tabLoginBtn.addEventListener("click", () => switchAuthView("login"));
tabRegisterBtn.addEventListener("click", () => switchAuthView("register"));

if (forgotPasswordLink) {
    forgotPasswordLink.addEventListener("click", () => {
        const typedEmail = document.getElementById("loginEmail").value.trim();
        if (forgotEmailInput && typedEmail) {
            forgotEmailInput.value = typedEmail;
        }
        switchAuthView("forgot");
    });
}

backToLoginButtons.forEach((btn) => {
    btn.addEventListener("click", () => switchAuthView("login"));
});

loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError();
    hideAuthSuccess();

    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    try {
        const data = await apiRequest(`${AUTH_API_PREFIX}/login`, {
            method: "POST",
            body: JSON.stringify({ email, password })
        });

        localStorage.setItem(AUTH_TOKEN_KEY, data.access_token);
        enterApp(data.user);
    } catch (error) {
        const message = error.message || "Não foi possível entrar.";
        if (message.toLowerCase().includes("não verificada")) {
            pendingVerificationEmail = email;
            if (verifyEmailDisplay) verifyEmailDisplay.textContent = email;
            if (verifyCodeInput) verifyCodeInput.value = "";
            switchAuthView("verify", true);
        }
        showAuthError(message);
    }
});

registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideAuthError();
    hideAuthSuccess();

    const name = document.getElementById("registerName").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;

    const { allValid } = evaluatePasswordRules(password);
    if (!allValid) {
        showAuthError("A senha precisa atender a todos os requisitos.");
        return;
    }

    try {
        const response = await apiRequest(`${AUTH_API_PREFIX}/register`, {
            method: "POST",
            body: JSON.stringify({ name, email, password })
        });

        pendingVerificationEmail = (response && response.email) ? response.email : email;
        if (verifyEmailDisplay) {
            verifyEmailDisplay.textContent = pendingVerificationEmail;
        }
        if (verifyCodeInput) {
            verifyCodeInput.value = "";
        }

        switchAuthView("verify", true);
        showAuthSuccess(
            (response && response.message) || "Enviamos um código de 6 dígitos para o seu e-mail."
        );
    } catch (error) {
        showAuthError(error.message || "Não foi possível criar a conta.");
    }
});

if (verifyEmailForm) {
    verifyEmailForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAuthError();
        hideAuthSuccess();

        const code = verifyCodeInput.value.trim();
        if (code.length !== 6) {
            showAuthError("Digite os 6 dígitos do código.");
            return;
        }

        try {
            const data = await apiRequest(`${AUTH_API_PREFIX}/verify-email`, {
                method: "POST",
                body: JSON.stringify({ email: pendingVerificationEmail, code })
            });

            localStorage.setItem(AUTH_TOKEN_KEY, data.access_token);
            enterApp(data.user);
        } catch (error) {
            showAuthError(error.message || "Código inválido.");
        }
    });
}

if (resendVerifyCodeBtn) {
    resendVerifyCodeBtn.addEventListener("click", async () => {
        if (!pendingVerificationEmail) return;
        hideAuthError();
        hideAuthSuccess();

        try {
            const data = await apiRequest(`${AUTH_API_PREFIX}/resend-verification`, {
                method: "POST",
                body: JSON.stringify({ email: pendingVerificationEmail })
            });
            showAuthSuccess(data.message || "Novo código enviado para o seu e-mail.");
        } catch (error) {
            showAuthError(error.message || "Não foi possível reenviar o código.");
        }
    });
}

if (forgotPasswordForm) {
    forgotPasswordForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAuthError();
        hideAuthSuccess();

        const email = forgotEmailInput.value.trim();

        try {
            const data = await apiRequest(`${AUTH_API_PREFIX}/forgot-password`, {
                method: "POST",
                body: JSON.stringify({ email })
            });

            pendingResetEmail = email;
            if (resetEmailDisplay) resetEmailDisplay.textContent = email;
            if (resetPasswordForm) resetPasswordForm.reset();
            updateResetChecklist();

            switchAuthView("reset", true);
            showAuthSuccess(
                data.message || "Se o e-mail estiver cadastrado, enviamos um código de 6 dígitos."
            );
        } catch (error) {
            showAuthError(error.message || "Não foi possível enviar o código.");
        }
    });
}

if (resetPasswordForm) {
    resetPasswordForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        hideAuthError();
        hideAuthSuccess();

        const code = resetCodeInput.value.trim();
        const newPassword = document.getElementById("resetNewPassword").value;

        if (code.length !== 6) {
            showAuthError("Digite os 6 dígitos do código.");
            return;
        }

        const { allValid } = evaluatePasswordRules(newPassword);
        if (!allValid) {
            showAuthError("A nova senha precisa atender a todos os requisitos.");
            return;
        }

        try {
            const data = await apiRequest(`${AUTH_API_PREFIX}/reset-password`, {
                method: "POST",
                body: JSON.stringify({
                    email: pendingResetEmail,
                    code,
                    new_password: newPassword
                })
            });

            document.getElementById("loginEmail").value = pendingResetEmail;
            document.getElementById("loginPassword").value = "";
            switchAuthView("login", true);
            showAuthSuccess(data.message || "Senha redefinida com sucesso!");
        } catch (error) {
            showAuthError(error.message || "Não foi possível redefinir a senha.");
        }
    });
}

if (resendResetCodeBtn) {
    resendResetCodeBtn.addEventListener("click", async () => {
        if (!pendingResetEmail) return;
        hideAuthError();
        hideAuthSuccess();

        try {
            const data = await apiRequest(`${AUTH_API_PREFIX}/forgot-password`, {
                method: "POST",
                body: JSON.stringify({ email: pendingResetEmail })
            });
            showAuthSuccess(data.message || "Novo código enviado.");
        } catch (error) {
            showAuthError(error.message || "Não foi possível reenviar o código.");
        }
    });
}

logoutBtn.addEventListener("click", () => {
    exitApp();
});

async function initAuth() {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (!token) {
        exitApp();
        return;
    }

    try {
        const user = await apiRequest(`${AUTH_API_PREFIX}/me`);
        enterApp(user);
    } catch (error) {
        exitApp();
    }
}

initAuth();