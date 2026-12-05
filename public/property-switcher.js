// Property Switcher
const switcherParams = new URLSearchParams(window.location.search);
const selectedPropertyId = switcherParams.get("id");

const switcherButton = document.getElementById("switcher-button");
const switcherDropdown = document.getElementById("switcher-dropdown");
const switcherList = document.getElementById("switcher-list");

// Dashboard Address
function getPropertyDashboard(property) {
    if (property.role === "Manager") {
        return "admin-dashboard.html?id=" +
            encodeURIComponent(property.property_id);
    }

    if (property.role === "Tenant") {
        return "user-dashboard.html?id=" +
            encodeURIComponent(property.property_id);
    }

    return null;
}

// Toggle Dropdown
if (switcherButton && switcherDropdown) {
    switcherButton.addEventListener("click", function () {
        switcherDropdown.hidden = !switcherDropdown.hidden;

        switcherButton.setAttribute(
            "aria-expanded",
            String(!switcherDropdown.hidden)
        );
    });

    document.addEventListener("click", function (event) {
        if (!event.target.closest(".property-switcher")) {
            switcherDropdown.hidden = true;
            switcherButton.setAttribute("aria-expanded", "false");
        }
    });
}

// Load Properties
async function loadPropertySwitcher() {
    const response = await fetch("/api/properties");

    if (response.status === 401) {
        window.location.replace("login.html");
        return null;
    }

    if (!response.ok) {
        throw new Error("Unable to load properties.");
    }

    const properties = await response.json();

    const selectedProperty = properties.find(function (property) {
        return String(property.property_id) === selectedPropertyId;
    });

    if (!selectedProperty) {
        window.location.replace("properties.html");
        return null;
    }

    document.getElementById("selected-property").textContent =
        selectedProperty.property_name;

    document.getElementById("selected-role").textContent =
        selectedProperty.role === "Manager"
            ? "Owner / Admin"
            : "Member / Tenant";

    document.getElementById("property-initial").textContent =
        selectedProperty.property_name.charAt(0).toUpperCase();

    switcherList.replaceChildren();

    properties.forEach(function (property) {
        const destination = getPropertyDashboard(property);

        if (!destination) {
            return;
        }

        const item = document.createElement("a");
        item.className = "switcher-item";
        item.href = destination;

        item.innerHTML = `
            <div class="switcher-icon"></div>
            <div class="switcher-description">
                <h3></h3>
                <small></small>
            </div>
        `;

        item.querySelector(".switcher-icon").textContent =
            property.property_name.charAt(0).toUpperCase();

        item.querySelector("h3").textContent =
            property.property_name;

        item.querySelector("small").textContent =
            property.role === "Manager"
                ? "Owner / Admin · " + property.number_of_units + " units"
                : "Member / Tenant";

        if (String(property.property_id) === selectedPropertyId) {
            item.classList.add("selected");

            const check = document.createElement("i");
            check.className = "fa-solid fa-check";
            item.appendChild(check);
        }

        switcherList.appendChild(item);
    });
    updateTenantRoomLabel();
    updatePropertyNavigation(selectedProperty);
    return selectedProperty;
}
// Reports Navigation
(function () {
    const propertyId = new URLSearchParams(
        window.location.search
    ).get("id");

    if (!propertyId || !/^[1-9]\d*$/.test(propertyId)) {
        return;
    }

    document.querySelectorAll(".navigation a").forEach(function (link) {
        if (link.textContent.trim() === "Reports") {
            link.href = "analytics.html?id=" + propertyId;
            link.removeAttribute("data-unavailable");
        }
    });
})();
// Members Navigation
document.querySelector(".navigation")?.addEventListener("click", function (event) {
    const link = event.target.closest("a");

    if (!link || link.textContent.trim() !== "Members") {
        return;
    }

    const propertyId = new URLSearchParams(
        window.location.search
    ).get("id");

    if (!propertyId || !/^[1-9]\d*$/.test(propertyId)) {
        return;
    }

    event.preventDefault();
    window.location.href = "members.html?id=" + propertyId;
}, true);
// Tenant Room Navigation
document.addEventListener("click", function (event) {
    const link = event.target.closest(".navigation a");

    if (!link) {
        return;
    }

    const name = link.textContent.trim().toLowerCase();

    if (!["rooms & units", "my room"].includes(name)) {
        return;
    }

    const role = document.getElementById("selected-role");

    if (!role || !["Member / Tenant", "Tenant"].includes(
        role.textContent.trim()
    )) {
        return;
    }

    const propertyId = new URLSearchParams(
        window.location.search
    ).get("id");

    if (!propertyId || !/^[1-9]\d*$/.test(propertyId)) {
        return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    window.location.href =
        "user-dashboard.html?id=" +
        encodeURIComponent(propertyId) +
        "#my-room";
}, true);
// Tenant Utility Navigation
document.addEventListener("click", function (event) {
    const link = event.target.closest(".navigation a");

    if (!link) {
        return;
    }

    const name = link.textContent.trim().toLowerCase();

    if (name !== "electricity" && name !== "water") {
        return;
    }

    const role = document.getElementById("selected-role");

    if (!role) {
        return;
    }

    const currentRole = role.textContent.trim();

    if (!["Member / Tenant", "Tenant"].includes(currentRole)) {
        return;
    }

    const propertyId = new URLSearchParams(
        window.location.search
    ).get("id");

    if (!propertyId || !/^[1-9]\d*$/.test(propertyId)) {
        return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    const page = name === "electricity"
        ? "tenant-electricity.html"
        : "tenant-water.html";

    window.location.href =
        page + "?id=" + encodeURIComponent(propertyId);
}, true);
// Announcements Navigation
(function () {
    const propertyId = new URLSearchParams(
        window.location.search
    ).get("id");

    if (!propertyId || !/^[1-9]\d*$/.test(propertyId)) {
        return;
    }

    const navigation = document.querySelector(".navigation");

    if (!navigation) {
        return;
    }

    const links = Array.from(navigation.querySelectorAll("a"));

    const reportsLink = links.find(function (link) {
        return link.textContent.trim() === "Reports";
    });

    let announcementLink = links.find(function (link) {
        return link.textContent.trim() === "Announcements";
    });

    if (!announcementLink && reportsLink) {
        announcementLink = document.createElement("a");

        announcementLink.innerHTML = `
            <i class="fa-solid fa-bullhorn"></i>
            Announcements
        `;

        reportsLink.before(announcementLink);
    }

    if (announcementLink) {
        announcementLink.href =
            "announcements.html?id=" + encodeURIComponent(propertyId);

        announcementLink.removeAttribute("data-unavailable");

        announcementLink.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopImmediatePropagation();

            window.location.href = announcementLink.href;
        }, true);
    }
})();
// Tenant Room Label
function updateTenantRoomLabel() {
    const role = document.getElementById("selected-role");

    if (!role || !["Member / Tenant", "Tenant"].includes(
        role.textContent.trim()
    )) {
        return;
    }

    document.querySelectorAll(".navigation a").forEach(function (link) {
        const name = link.textContent.trim().toLowerCase();

        if (name === "rooms & units" || name === "my room") {
            link.innerHTML = `
                <i class="fa-solid fa-door-open"></i>
                My Room
            `;

            link.href = "user-dashboard.html?id=" +
                encodeURIComponent(selectedPropertyId) +
                "#my-room";

            link.removeAttribute("data-unavailable");
        }
    });
}
// Notification Navigation
(function () {
    const notificationPropertyId =
        new URLSearchParams(window.location.search).get("id");

    if (
        !notificationPropertyId ||
        !/^\d+$/.test(notificationPropertyId) ||
        Number(notificationPropertyId) <= 0
    ) {
        return;
    }

    const notificationURL =
        "notifications.html?id=" +
        encodeURIComponent(notificationPropertyId);

    const navigation = document.querySelector(".navigation");

    if (navigation) {
        let notificationLink = Array.from(
            navigation.querySelectorAll("a")
        ).find(function (link) {
            return link.textContent.trim().toLowerCase() ===
                "notifications";
        });

        if (!notificationLink) {
            const settingsLink = Array.from(
                navigation.querySelectorAll("a")
            ).find(function (link) {
                return ["settings", "property settings"].includes(
                    link.textContent.trim().toLowerCase()
                );
            });

            if (settingsLink) {
                notificationLink = document.createElement("a");

                notificationLink.innerHTML =
                    '<i class="fa-regular fa-bell"></i> Notifications';

                settingsLink.before(notificationLink);
            }
        }

        if (notificationLink) {
            notificationLink.href = notificationURL;
            notificationLink.removeAttribute("data-unavailable");
            notificationLink.hidden = false;
            notificationLink.style.display = "";

            notificationLink.addEventListener("click", function (event) {
                event.preventDefault();
                event.stopImmediatePropagation();

                window.location.href = notificationURL;
            }, true);
        }
    }

    // Notification Bell
    if (window.location.pathname.endsWith("/notifications.html")) {
        return;
    }

    const topIcons = document.querySelector(".top-icons");

    if (!topIcons) {
        return;
    }

    const existingIcon = topIcons.querySelector(".fa-bell");

    let bell = existingIcon
        ? existingIcon.closest("a, button")
        : null;

    if (!bell) {
        bell = document.createElement("a");

        bell.innerHTML = '<i class="fa-regular fa-bell"></i>';

        if (existingIcon) {
            existingIcon.replaceWith(bell);
        } else {
            topIcons.prepend(bell);
        }
    }

    bell.setAttribute("href", notificationURL);
    bell.setAttribute("aria-label", "Notifications");
    bell.setAttribute("title", "Notifications");
    bell.removeAttribute("data-unavailable");

    bell.style.position = "relative";
    bell.style.display = "inline-flex";
    bell.style.alignItems = "center";
    bell.style.justifyContent = "center";
    bell.style.width = "36px";
    bell.style.height = "36px";
    bell.style.color = "#b5a9ad";
    bell.style.textDecoration = "none";
    bell.style.cursor = "pointer";

    bell.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopImmediatePropagation();

        window.location.href = notificationURL;
    }, true);

    // Unread Count
    const countBadge = document.createElement("span");

    countBadge.style.position = "absolute";
    countBadge.style.top = "-2px";
    countBadge.style.right = "-4px";
    countBadge.style.minWidth = "18px";
    countBadge.style.height = "18px";
    countBadge.style.padding = "0 4px";
    countBadge.style.borderRadius = "20px";
    countBadge.style.background = "#ed3156";
    countBadge.style.color = "#ffffff";
    countBadge.style.fontSize = "10px";
    countBadge.style.fontWeight = "700";
    countBadge.style.lineHeight = "18px";
    countBadge.style.textAlign = "center";
    countBadge.style.display = "none";

    bell.appendChild(countBadge);

    // Load Unread Notifications
    async function loadUnreadNotificationCount() {
        try {
            const response = await fetch(
                "/api/properties/" +
                encodeURIComponent(notificationPropertyId) +
                "/notifications/unread-count",
                {
                    cache: "no-store"
                }
            );

            if (!response.ok) {
                countBadge.style.display = "none";
                return;
            }

            const data = await response.json();
            const count = Number(data.unreadCount) || 0;

            countBadge.textContent = count > 99
                ? "99+"
                : count;

            countBadge.style.display = count > 0
                ? "block"
                : "none";

            bell.setAttribute(
                "aria-label",
                "Notifications, " + count + " unread"
            );
        } catch (error) {
            countBadge.style.display = "none";
            console.error("Unable to load notifications:", error);
        }
    }

    loadUnreadNotificationCount();

    setInterval(function () {
        if (!document.hidden) {
            loadUnreadNotificationCount();
        }
    }, 30000);

    window.addEventListener(
        "focus",
        loadUnreadNotificationCount
    );
})();
// Property Navigation
function updatePropertyNavigation(property) {
    const isAdmin = property.role === "Manager";

    const links = document.querySelectorAll(".navigation a");

    links.forEach(function (link) {
        const name = link.textContent.trim().toLowerCase();

        // Property Settings
        if (name === "settings" || name === "property settings") {
            if (isAdmin) {
                link.innerHTML = `
                    <i class="fa-solid fa-gear"></i>
                    Property Settings
                `;

                link.href = "settings.html?id=" +
                    encodeURIComponent(property.property_id);

                link.hidden = false;
                link.style.display = "";
                link.removeAttribute("data-unavailable");
            } else {
                link.hidden = true;
                link.style.display = "none";
            }
        }

        // Remove Duplicate Profile Link
        if (name === "my profile" || name === "profile") {
            link.hidden = true;
            link.style.display = "none";
        }

        // Admin Members
        if (name === "members" && !isAdmin) {
            link.hidden = true;
            link.style.display = "none";
        }
    });

    // Profile Avatar
    const avatar = document.querySelector(".top-icons .avatar");

    if (avatar) {
        avatar.style.cursor = "pointer";
        avatar.setAttribute("title", "My Profile");
        avatar.setAttribute("aria-label", "My Profile");

        if (avatar.tagName === "A") {
            avatar.href = "profile.html";
            avatar.style.textDecoration = "none";
        } else {
            avatar.setAttribute("role", "link");
            avatar.setAttribute("tabindex", "0");
        }

        avatar.onclick = function (event) {
            event.preventDefault();
            window.location.href = "profile.html";
        };

        avatar.onkeydown = function (event) {
            if (event.key === "Enter") {
                window.location.href = "profile.html";
            }
        };
    }
}

// Settings Navigation
document.addEventListener("click", function (event) {
    const link = event.target.closest(".navigation a");

    if (!link) {
        return;
    }

    const name = link.textContent.trim().toLowerCase();

    if (name !== "settings" && name !== "property settings") {
        return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    const role = document.getElementById("selected-role");

    if (!role || role.textContent.trim() !== "Owner / Admin") {
        return;
    }

    const propertyId = Number(selectedPropertyId);

    if (!Number.isSafeInteger(propertyId) || propertyId < 1) {
        return;
    }

    window.location.href = "settings.html?id=" + propertyId;
}, true);