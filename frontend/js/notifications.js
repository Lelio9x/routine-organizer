let swRegistration = null;
let cachedTodayTasks = [];
let notificationTimerId = null;

async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return null;
    try {
        swRegistration = await navigator.serviceWorker.register("./sw.js");
        return swRegistration;
    } catch {
        return null;
    }
}

function getTodayDateString() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function formatStartMinutesToTime(totalMinutes) {
    const normalized = ((totalMinutes % 1440) + 1440) % 1440;
    const hours = String(Math.floor(normalized / 60)).padStart(2, "0");
    const mins = String(normalized % 60).padStart(2, "0");
    return `${hours}:${mins}`;
}

function getNotifiedStorageKey() {
    return `notified_tasks_${getTodayDateString()}`;
}

function getNotifiedSet() {
    try {
        const raw = localStorage.getItem(getNotifiedStorageKey());
        return new Set(raw ? JSON.parse(raw) : []);
    } catch {
        return new Set();
    }
}

function markAsNotified(key) {
    const notified = getNotifiedSet();
    notified.add(key);
    localStorage.setItem(getNotifiedStorageKey(), JSON.stringify(Array.from(notified)));
}

function displayFeedbackMessage(message) {
    if (typeof showNotification === "function") {
        showNotification(message);
    } else {
        alert(message);
    }
}

async function triggerTaskNotification(title, body, tag) {
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const options = {
        body,
        icon: "icons/icon-192.png",
        badge: "icons/icon-192.png",
        tag
    };

    if (swRegistration && swRegistration.showNotification) {
        await swRegistration.showNotification(title, options);
    } else {
        new Notification(title, options);
    }
}

function checkUpcomingTasks() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    if (!Array.isArray(cachedTodayTasks) || cachedTodayTasks.length === 0) return;

    const now = new Date();
    const todayStr = getTodayDateString();
    const currentTotalMinutes = now.getHours() * 60 + now.getMinutes();
    const notified = getNotifiedSet();

    cachedTodayTasks.forEach(task => {
        if (task.is_completed) return;
        if (task.task_date !== todayStr) return;
        if (typeof task.start_minutes !== "number") return;

        const diff = task.start_minutes - currentTotalMinutes;
        const startTimeStr = formatStartMinutesToTime(task.start_minutes);

        if (diff === 5) {
            const key = `${task.id}_5min`;
            if (!notified.has(key)) {
                markAsNotified(key);
                triggerTaskNotification(
                    "Tarefa em 5 minutos",
                    `${task.title} começa às ${startTimeStr}`,
                    key
                );
            }
        }

        if (diff === 0) {
            const key = `${task.id}_now`;
            if (!notified.has(key)) {
                markAsNotified(key);
                triggerTaskNotification(
                    "Hora da tarefa",
                    `${task.title} (${startTimeStr})`,
                    key
                );
            }
        }
    });
}

function updateTasksForNotifications(tasks) {
    const todayStr = getTodayDateString();
    cachedTodayTasks = Array.isArray(tasks)
        ? tasks.filter(t => t.task_date === todayStr)
        : [];
    checkUpcomingTasks();
}

async function refreshTodayTasksForNotifications() {
    if (typeof getToken !== "function" || !getToken()) return;
    if (typeof apiRequest !== "function") return;

    try {
        const todayStr = getTodayDateString();
        const todayTasks = await apiRequest(`/routine/day?date=${todayStr}`);
        updateTasksForNotifications(todayTasks);
    } catch {
    }
}

function updateNotificationButtonState() {
    const btn = document.getElementById("enableNotificationsBtn");
    if (!btn) return;

    if (!("Notification" in window)) {
        btn.title = "Adicione à Tela de Início para ativar notificações";
        return;
    }

    const icon = btn.querySelector("i");
    if (Notification.permission === "granted") {
        btn.title = "Notificações ativadas";
        if (icon) icon.className = "bi bi-bell-fill text-coral";
    } else if (Notification.permission === "denied") {
        btn.title = "Notificações bloqueadas no navegador";
        if (icon) icon.className = "bi bi-bell-slash";
    } else {
        btn.title = "Ativar notificações";
        if (icon) icon.className = "bi bi-bell";
    }
}

async function requestNotificationPermission() {
    if (!("Notification" in window)) {
        displayFeedbackMessage("No iPhone, adicione o site à Tela de Início primeiro (Compartilhar > Adicionar à Tela de Início) e abra pelo ícone para ativar as notificações.");
        return;
    }

    if (Notification.permission === "denied") {
        displayFeedbackMessage("As notificações estão bloqueadas nas configurações do navegador para este site.");
        return;
    }

    if (Notification.permission === "granted") {
        await triggerTaskNotification(
            "Notificações ativas",
            "Tudo certo! Você receberá avisos 5 minutos antes e no horário das tarefas de hoje.",
            `test_notif_${Date.now()}`
        );
        return;
    }

    const permission = await Notification.requestPermission();
    updateNotificationButtonState();

    if (permission === "granted") {
        await triggerTaskNotification(
            "Notificações ativadas",
            "Você será avisado 5 minutos antes e na hora de cada tarefa.",
            "welcome_notif"
        );
        await refreshTodayTasksForNotifications();
        checkUpcomingTasks();
    }
}

function initNotifications() {
    registerServiceWorker();
    updateNotificationButtonState();

    const btn = document.getElementById("enableNotificationsBtn");
    if (btn) {
        btn.addEventListener("click", requestNotificationPermission);
    }

    if (notificationTimerId) clearInterval(notificationTimerId);
    notificationTimerId = setInterval(checkUpcomingTasks, 30000);
}

document.addEventListener("DOMContentLoaded", initNotifications);