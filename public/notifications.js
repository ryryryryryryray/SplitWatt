
// Property Information
const propertyId = new URLSearchParams(window.location.search).get("id");

let currentProperty = null;
let currentRole = "";
let notifications = [];
let currentFilter = "all";
let currentPage = 1;
let notificationBusy = false;

const notificationsPerPage = 6;

const notificationList = document.getElementById("notification-list");
const notificationMessage = document.getElementById("notification-message");
const notificationContent = document.getElementById("notification-content");
const markAllButton = document.getElementById("mark-all-read");
const refreshButton = document.getElementById("refresh-notifications");

// API Request
async function requestNotificationAPI(url, options = {}) {
    const response = await fetch(url, options);

    if (response.status === 401) {
        window.location.replace("login.html");
        throw new Error("Please log in first.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Unable to complete request.");
    }

    return data;
}

// Notification API
function notificationAPI(path = "") {
    return "/api/properties/" +
        encodeURIComponent(propertyId) +
        "/notifications" + path;
}

// Display Text
function setNotificationText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

// Display Message
function showNotificationMessage(message, isError = false) {
    notificationMessage.textContent = message;
    notificationMessage.classList.toggle("error", isError);
    notificationMessage.hidden = !message;
}

// Format Date
function formatNotificationDate(value) {
    const date = new Date(value);

    if (!value || Number.isNaN(date.getTime())) {
        return "Date unavailable";
    }

    return date.toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}

// Navigation Links
function connectNotificationLink(id, page, hash = "") {
    const link = document.getElementById(id);

    if (link) {
        link.href = page + "?id=" +
            encodeURIComponent(propertyId) + hash;

        link.removeAttribute("data-unavailable");
    }
}

// Role-Based Navigation
function setupNotificationNavigation() {
    const isAdmin = currentRole === "Manager";

    document.body.classList.toggle("tenant-view", !isAdmin);

    connectNotificationLink(
        "home-link",
        isAdmin ? "admin-dashboard.html" : "user-dashboard.html"
    );

    connectNotificationLink(
        "electricity-link",
        isAdmin ? "electricity.html" : "tenant-electricity.html"
    );

    connectNotificationLink(
        "water-link",
        isAdmin ? "water.html" : "tenant-water.html"
    );

    connectNotificationLink(
        "billing-link",
        isAdmin ? "billing.html" : "tenant-billing.html"
    );

    connectNotificationLink("payments-link", "payments.html");
    connectNotificationLink("disputes-link", "disputes.html");
    connectNotificationLink("announcements-link", "announcements.html");
    connectNotificationLink("reports-link", "analytics.html");
    connectNotificationLink("notifications-link", "notifications.html");
    connectNotificationLink("notification-bell", "notifications.html");

    document.getElementById("electricity-link").hidden =
        !Number(currentProperty.electricity_enabled);

    document.getElementById("water-link").hidden =
        !Number(currentProperty.water_enabled);

    const membersLink = document.getElementById("members-link");

    membersLink.hidden = !isAdmin;
    membersLink.style.display = isAdmin ? "" : "none";

    if (isAdmin) {
        connectNotificationLink("rooms-link", "rooms.html");
        connectNotificationLink("members-link", "members.html");
    } else {
        connectNotificationLink(
            "rooms-link",
            "user-dashboard.html",
            "#my-room"
        );

        setNotificationText("rooms-label", "My Room");
    }
}

// Notification Icons
function getNotificationIcon(title) {
    const text = String(title).toLowerCase();

    if (text.includes("rejected")) {
        return {
            icon: "fa-circle-xmark",
            color: ""
        };
    }

    if (
        text.includes("approved") ||
        text.includes("verified") ||
        text.includes("resolved")
    ) {
        return {
            icon: "fa-circle-check",
            color: "success"
        };
    }

    if (text.includes("announcement")) {
        return {
            icon: "fa-bullhorn",
            color: "info"
        };
    }

    if (text.includes("payment")) {
        return {
            icon: "fa-wallet",
            color: "warning"
        };
    }

    if (text.includes("bill")) {
        return {
            icon: "fa-receipt",
            color: "warning"
        };
    }

    if (text.includes("dispute")) {
        return {
            icon: "fa-comments",
            color: "warning"
        };
    }

    if (text.includes("transfer")) {
        return {
            icon: "fa-right-left",
            color: "info"
        };
    }

    if (text.includes("check-out")) {
        return {
            icon: "fa-door-open",
            color: "info"
        };
    }

    if (text.includes("join")) {
        return {
            icon: "fa-user-plus",
            color: "info"
        };
    }

    return {
        icon: "fa-bell",
        color: ""
    };
}

// Read Status
function isNotificationRead(record) {
    return Number(record.is_read) === 1;
}

// Notification Summary
function displayNotificationSummary() {
    const total = notifications.length;

    const unread = notifications.filter(function(record) {
        return !isNotificationRead(record);
    }).length;

    const read = total - unread;

    setNotificationText("total-notifications", total);
    setNotificationText("unread-notifications", unread);
    setNotificationText("read-notifications", read);

    const bellCount = document.getElementById("bell-count");

    bellCount.textContent = unread > 99 ? "99+" : unread;
    bellCount.hidden = unread === 0;

    markAllButton.disabled = unread === 0 || notificationBusy;
}

// Create Notification Item
function createNotificationItem(record) {
    const isRead = isNotificationRead(record);
    const iconData = getNotificationIcon(record.title);

    const item = document.createElement("article");

    item.className = "notification-item";

    if (!isRead) {
        item.classList.add("unread");
    }

    // Notification Icon
    const iconBox = document.createElement("div");

    iconBox.className = "notification-icon";

    if (iconData.color) {
        iconBox.classList.add(iconData.color);
    }

    const icon = document.createElement("i");

    icon.className = "fa-solid " + iconData.icon;
    icon.setAttribute("aria-hidden", "true");

    iconBox.appendChild(icon);

    // Notification Details
    const details = document.createElement("div");
    details.className = "notification-details";

    const title = document.createElement("h3");
    title.textContent = record.title;

    const message = document.createElement("p");
    message.textContent = record.message;

    const date = document.createElement("small");
    date.className = "notification-date";

    const clockIcon = document.createElement("i");
    clockIcon.className = "fa-regular fa-clock";

    date.appendChild(clockIcon);

    date.appendChild(
        document.createTextNode(
            formatNotificationDate(record.created_at)
        )
    );

    details.append(title, message, date);

    // Notification Actions
    const actions = document.createElement("div");
    actions.className = "notification-actions";

    if (!isRead) {
        const dot = document.createElement("span");
        dot.className = "unread-dot";
        dot.setAttribute("aria-label", "Unread");

        const button = document.createElement("button");

        button.type = "button";
        button.className = "mark-read-button";
        button.textContent = "Mark as read";
        button.disabled = notificationBusy;

        button.addEventListener("click", function() {
            markNotificationRead(record.notification_id);
        });

        actions.append(dot, button);
    } else {
        const label = document.createElement("span");
        label.className = "read-label";

        const checkIcon = document.createElement("i");
        checkIcon.className = "fa-solid fa-check";

        label.appendChild(checkIcon);
        label.appendChild(document.createTextNode("Read"));

        actions.appendChild(label);
    }

    item.append(iconBox, details, actions);

    return item;
}

// Filter Notifications
function getFilteredNotifications() {
    return notifications.filter(function(record) {
        if (currentFilter === "unread") {
            return !isNotificationRead(record);
        }

        if (currentFilter === "read") {
            return isNotificationRead(record);
        }

        return true;
    });
}

// Display Pagination
function displayNotificationPagination(totalRecords) {
    const pagination = document.getElementById("notification-pagination");

    const totalPages = Math.max(
        1,
        Math.ceil(totalRecords / notificationsPerPage)
    );

    pagination.hidden = totalRecords === 0;

    const start = (currentPage - 1) * notificationsPerPage + 1;

    const end = Math.min(
        currentPage * notificationsPerPage,
        totalRecords
    );

    setNotificationText(
        "notification-page-info",
        "Showing " + start + "–" + end +
        " of " + totalRecords + " notifications"
    );

    setNotificationText("current-page", currentPage);

    document.getElementById("previous-page").disabled =
        currentPage <= 1;

    document.getElementById("next-page").disabled =
        currentPage >= totalPages;
}

// Display Notifications
function displayNotifications() {
    displayNotificationSummary();

    const filtered = getFilteredNotifications();

    const totalPages = Math.max(
        1,
        Math.ceil(filtered.length / notificationsPerPage)
    );

    currentPage = Math.min(currentPage, totalPages);

    const start = (currentPage - 1) * notificationsPerPage;

    const records = filtered.slice(
        start,
        start + notificationsPerPage
    );

    notificationList.replaceChildren();

    const emptyState = document.getElementById("notification-empty");

    emptyState.hidden = filtered.length !== 0;

    if (filtered.length === 0) {
        const heading = emptyState.querySelector("h3");
        const description = emptyState.querySelector("p");

        if (currentFilter === "unread") {
            heading.textContent = "No unread notifications";
            description.textContent = "You are all caught up!";
        } else if (currentFilter === "read") {
            heading.textContent = "No read notifications";
            description.textContent = "Read notifications will appear here.";
        } else {
            heading.textContent = "No notifications";
            description.textContent = "Property updates will appear here.";
        }
    }

    records.forEach(function(record) {
        notificationList.appendChild(
            createNotificationItem(record)
        );
    });

    displayNotificationPagination(filtered.length);
}

// Loading State
function setNotificationBusy(busy) {
    notificationBusy = busy;
    refreshButton.disabled = busy;

    markAllButton.disabled = busy ||
        !notifications.some(function(record) {
            return !isNotificationRead(record);
        });

    document.querySelectorAll(".mark-read-button")
        .forEach(function(button) {
            button.disabled = busy;
        });
}

// Load Notification Records
async function loadNotificationRecords() {
    const data = await requestNotificationAPI(
        notificationAPI()
    );

    notifications = Array.isArray(data.records)
        ? data.records
        : [];

    displayNotifications();
}

// Mark Individual Notification as Read
async function markNotificationRead(notificationId) {
    if (notificationBusy) {
        return;
    }

    setNotificationBusy(true);

    try {
        await requestNotificationAPI(
            notificationAPI(
                "/" + encodeURIComponent(notificationId) + "/read"
            ),
            {
                method: "POST"
            }
        );

        await loadNotificationRecords();

        showNotificationMessage("Notification marked as read.");
    } catch (error) {
        showNotificationMessage(error.message, true);
    } finally {
        setNotificationBusy(false);
    }
}

// Mark All Notifications as Read
async function markAllNotificationsRead() {
    if (notificationBusy) {
        return;
    }

    setNotificationBusy(true);

    try {
        await requestNotificationAPI(
            notificationAPI("/read-all"),
            {
                method: "POST"
            }
        );

        await loadNotificationRecords();

        showNotificationMessage(
            "All notifications marked as read."
        );
    } catch (error) {
        showNotificationMessage(error.message, true);
    } finally {
        setNotificationBusy(false);
    }
}

// Refresh Notifications
async function refreshNotifications(showMessage = true) {
    if (notificationBusy || !currentProperty) {
        return;
    }

    setNotificationBusy(true);

    try {
        await loadNotificationRecords();

        if (showMessage) {
            showNotificationMessage("Notifications are up to date.");
        }
    } catch (error) {
        showNotificationMessage(error.message, true);
    } finally {
        setNotificationBusy(false);
    }
}

// Load Notifications Page
async function loadNotificationsPage() {
    try {
        if (
            !propertyId ||
            !/^\d+$/.test(propertyId) ||
            Number(propertyId) <= 0
        ) {
            window.location.replace("properties.html");
            return;
        }

        currentProperty = await loadPropertySwitcher();

        if (!currentProperty) {
            window.location.replace("properties.html");
            return;
        }

        currentRole = currentProperty.role;

        const userData = await requestNotificationAPI("/api/user");

        const user = userData.user || userData;

        const fullName = user.fullName ||
            user.full_name ||
            "User";

        const initials = fullName.trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(function(name) {
                return name.charAt(0).toUpperCase();
            })
            .join("");

        setNotificationText("user-avatar", initials);

        setupNotificationNavigation();

        await loadNotificationRecords();

        notificationContent.hidden = false;

        showNotificationMessage("");

        // Automatic Notification Refresh
        setInterval(function() {
            if (!document.hidden) {
                refreshNotifications(false);
            }
        }, 30000);

    } catch (error) {
        showNotificationMessage(error.message, true);
    }
}

// Filter Buttons
document.querySelectorAll(".notification-filter")
    .forEach(function(button) {
        button.addEventListener("click", function() {
            currentFilter = button.dataset.filter;
            currentPage = 1;

            document.querySelectorAll(".notification-filter")
                .forEach(function(filterButton) {
                    const active = filterButton === button;

                    filterButton.classList.toggle("active", active);

                    filterButton.setAttribute(
                        "aria-pressed",
                        String(active)
                    );
                });

            displayNotifications();
        });
    });

// Previous Page
document.getElementById("previous-page")
    .addEventListener("click", function() {
        if (currentPage > 1) {
            currentPage--;
            displayNotifications();
        }
    });

// Next Page
document.getElementById("next-page")
    .addEventListener("click", function() {
        const totalPages = Math.ceil(
            getFilteredNotifications().length /
            notificationsPerPage
        );

        if (currentPage < totalPages) {
            currentPage++;
            displayNotifications();
        }
    });

// Notification Buttons
markAllButton.addEventListener(
    "click",
    markAllNotificationsRead
);

refreshButton.addEventListener("click", function() {
    refreshNotifications();
});

// Mobile Navigation
document.getElementById("menu-button")
    .addEventListener("click", function() {
        document.querySelector(".sidebar")
            .classList.toggle("open");
    });

// Unavailable Navigation
document.querySelectorAll("[data-unavailable]")
    .forEach(function(link) {
        link.addEventListener("click", function(event) {
            if (link.hasAttribute("data-unavailable")) {
                event.preventDefault();

                showNotificationMessage(
                    "This feature is not yet available."
                );
            }
        });
    });

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function() {
        try {
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            if (!response.ok) {
                throw new Error("Unable to log out.");
            }

            window.location.replace("login.html");
        } catch (error) {
            showNotificationMessage(error.message, true);
        }
    });

// Initialize Page
loadNotificationsPage();
