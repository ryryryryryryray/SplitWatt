// Settings Elements
const menuButton = document.getElementById("menu-button");
const sidebar = document.querySelector(".sidebar");
const passwordForm = document.getElementById("password-form");
const notificationForm = document.getElementById("notification-form");

const preferenceFields = {
    bill_notifications: "bill-notifications",
    payment_notifications: "payment-notifications",
    dispute_notifications: "dispute-notifications",
    announcement_notifications: "announcement-notifications",
    room_notifications: "room-notifications"
};

// API Request
async function requestAccountAPI(url, options = {}) {
    const response = await fetch(url, {
        cache: "no-store",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// Display Message
function showMessage(id, message, success = false) {
    const element = document.getElementById(id);

    element.textContent = message;
    element.classList.remove("success", "error");
    element.classList.add(success ? "success" : "error");
}

// Avatar Initials
function getInitials(name) {
    return name.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(function(word) {
            return word.charAt(0).toUpperCase();
        })
        .join("");
}

// Load Account Settings
async function loadAccountSettings() {
    const loading = document.getElementById("settings-loading");
    const content = document.getElementById("settings-content");
    const errorMessage = document.getElementById("settings-error");

    try {
        const response = await fetch("/api/user", {
            cache: "no-store"
        });

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (!response.ok) {
            throw new Error("Unable to load account.");
        }

        const user = await response.json();

        const preferences = await requestAccountAPI(
            "/api/settings/notifications"
        );

        document.getElementById("workspace-name").textContent =
            user.fullName;

        document.getElementById("top-avatar").textContent =
            getInitials(user.fullName);

        Object.entries(preferenceFields).forEach(function([field, id]) {
            document.getElementById(id).checked =
                Number(preferences[field]) === 1;
        });

        content.hidden = false;
        errorMessage.hidden = true;

    } catch (error) {
        errorMessage.textContent = error.message;
        errorMessage.hidden = false;

    } finally {
        loading.hidden = true;
    }
}

// Change Password
passwordForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const button = document.getElementById("update-password");

    const currentPassword =
        document.getElementById("current-password").value;

    const newPassword =
        document.getElementById("new-password").value;

    const confirmPassword =
        document.getElementById("confirm-password").value;

    if (newPassword.length < 8) {
        showMessage(
            "password-message",
            "New password must have at least 8 characters."
        );
        return;
    }

    if (currentPassword === newPassword) {
        showMessage(
            "password-message",
            "New password must be different from the current password."
        );
        return;
    }

    if (newPassword !== confirmPassword) {
        showMessage(
            "password-message",
            "New passwords do not match."
        );
        return;
    }

    button.disabled = true;

    try {
        const result = await requestAccountAPI(
            "/api/settings/password",
            {
                method: "PUT",
                body: JSON.stringify({
                    currentPassword,
                    newPassword,
                    confirmPassword
                })
            }
        );

        passwordForm.reset();

        showMessage(
            "password-message",
            result.message,
            true
        );

    } catch (error) {
        showMessage(
            "password-message",
            error.message
        );

    } finally {
        button.disabled = false;
    }
});

// Save Notification Preferences
notificationForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const button = document.getElementById("save-preferences");
    const preferences = {};

    Object.entries(preferenceFields).forEach(function([field, id]) {
        preferences[field] =
            document.getElementById(id).checked;
    });

    button.disabled = true;

    try {
        const result = await requestAccountAPI(
            "/api/settings/notifications",
            {
                method: "PUT",
                body: JSON.stringify(preferences)
            }
        );

        showMessage(
            "notification-message",
            result.message,
            true
        );

    } catch (error) {
        showMessage(
            "notification-message",
            error.message
        );

    } finally {
        button.disabled = false;
    }
});

// Mobile Sidebar
menuButton.addEventListener("click", function() {
    sidebar.classList.toggle("open");
});

document.addEventListener("click", function(event) {
    if (!sidebar.contains(event.target) &&
        !menuButton.contains(event.target)) {
        sidebar.classList.remove("open");
    }
});

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function(event) {
        event.preventDefault();

        try {
            await requestAccountAPI("/api/logout", {
                method: "POST"
            });

            window.location.replace("login.html");

        } catch (error) {
            alert(error.message);
        }
    });

// Initialize Settings
loadAccountSettings();