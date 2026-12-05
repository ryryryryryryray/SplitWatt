// Settings Variables
const settingsParams = new URLSearchParams(window.location.search);
const settingsPropertyId = Number(settingsParams.get("id"));

let settingsProperty = null;
let settingsUser = null;
let settingsIsAdmin = false;

// API Request
async function requestSettingsAPI(url, options = {}) {
    const response = await fetch(url, {
        cache: "no-store",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    if (response.status === 401) {
        window.location.replace("login.html");
        throw new Error("Please log in first.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// Display Message
function showSettingsMessage(id, message, success = false) {
    const element = document.getElementById(id);

    element.textContent = message;
    element.classList.remove("success", "error");
    element.classList.add(success ? "success" : "error");
}

// Connect Navigation Link
function connectSettingsLink(id, page) {
    const link = document.getElementById(id);

    if (link) {
        link.href = page + "?id=" + settingsPropertyId;
        link.removeAttribute("data-unavailable");
    }
}

// Setup Navigation
function setupSettingsNavigation() {
    connectSettingsLink("home-link", "admin-dashboard.html");
    connectSettingsLink("electricity-link", "electricity.html");
    connectSettingsLink("water-link", "water.html");
    connectSettingsLink("billing-link", "billing.html");
    connectSettingsLink("payments-link", "payments.html");
    connectSettingsLink("disputes-link", "disputes.html");
    connectSettingsLink("rooms-link", "rooms.html");
    connectSettingsLink("members-link", "members.html");
    connectSettingsLink("announcements-link", "announcements.html");
    connectSettingsLink("reports-link", "analytics.html");
    connectSettingsLink("notifications-link", "notifications.html");
    connectSettingsLink("settings-link", "settings.html");

    document.getElementById("electricity-link").hidden =
        !Number(settingsProperty.electricity_enabled);

    document.getElementById("water-link").hidden =
        !Number(settingsProperty.water_enabled);
}

// Display Property Information
function displayPropertySettings() {
    document.getElementById("property-name").value =
        settingsProperty.property_name || "";

    const propertyType = document.getElementById("property-type");

    propertyType.innerHTML = `
        <option value="">Select property type</option>
        <option value="Apartment">Apartment</option>
        <option value="Shared Home">Shared Home</option>
        <option value="Boarding House">Boarding House</option>
    `;

    propertyType.value = settingsProperty.property_type;

    document.getElementById("property-address").value =
        settingsProperty.address || "";

    document.getElementById("property-description").value =
        settingsProperty.description || "";

    document.getElementById("invitation-code").value =
        settingsProperty.invitation_code || "";
}

// Save Property Information
document.getElementById("property-settings-form")
    .addEventListener("submit", async function(event) {
        event.preventDefault();

        if (!settingsIsAdmin) {
            return;
        }

        const button = document.getElementById("save-property");

        const propertyName =
            document.getElementById("property-name").value.trim();

        const propertyType =
            document.getElementById("property-type").value;

        const address =
            document.getElementById("property-address").value.trim();

        const description =
            document.getElementById("property-description").value.trim();

        if (!propertyName || !propertyType || !address) {
            showSettingsMessage(
                "property-message",
                "Please complete all required fields."
            );
            return;
        }

        button.disabled = true;

        try {
            const result = await requestSettingsAPI(
                "/api/properties/" + settingsPropertyId + "/settings",
                {
                    method: "PUT",
                    body: JSON.stringify({
                        propertyName,
                        propertyType,
                        address,
                        description
                    })
                }
            );

            settingsProperty.property_name = propertyName;
            settingsProperty.property_type = propertyType;
            settingsProperty.address = address;
            settingsProperty.description = description;

            document.getElementById("breadcrumb-property")
                .textContent = propertyName;

            document.getElementById("selected-property")
                .textContent = propertyName;

            showSettingsMessage(
                "property-message",
                result.message,
                true
            );

            try {
                await loadPropertySwitcher();
            } catch (error) {
                console.error(error);
            }

        } catch (error) {
            showSettingsMessage(
                "property-message",
                error.message
            );

        } finally {
            button.disabled = false;
        }
    });

// Copy Invitation Code
document.getElementById("copy-code")
    .addEventListener("click", async function() {
        if (!settingsIsAdmin) {
            return;
        }

        const code = document.getElementById("invitation-code").value;

        if (!code) {
            showSettingsMessage(
                "invitation-message",
                "No invitation code available."
            );
            return;
        }

        try {
            await navigator.clipboard.writeText(code);

            showSettingsMessage(
                "invitation-message",
                "Invitation code copied successfully.",
                true
            );

        } catch (error) {
            document.getElementById("invitation-code").select();

            showSettingsMessage(
                "invitation-message",
                "Press Ctrl + C to copy the invitation code."
            );
        }
    });

// Invitation Confirmation Modal
const invitationModal = document.getElementById("invitation-modal");

document.getElementById("regenerate-code")
    .addEventListener("click", function() {
        if (settingsIsAdmin) {
            invitationModal.showModal();
        }
    });

document.getElementById("close-invitation-modal")
    .addEventListener("click", function() {
        invitationModal.close();
    });

document.getElementById("cancel-regenerate")
    .addEventListener("click", function() {
        invitationModal.close();
    });

// Regenerate Invitation Code
document.getElementById("confirm-regenerate")
    .addEventListener("click", async function() {
        if (!settingsIsAdmin) {
            return;
        }

        const button = document.getElementById("confirm-regenerate");

        button.disabled = true;

        try {
            const result = await requestSettingsAPI(
                "/api/properties/" +
                settingsPropertyId +
                "/settings/invitation",
                {
                    method: "POST"
                }
            );

            settingsProperty.invitation_code =
                result.invitationCode;

            document.getElementById("invitation-code").value =
                result.invitationCode;

            invitationModal.close();

            showSettingsMessage(
                "invitation-message",
                result.message,
                true
            );

        } catch (error) {
            invitationModal.close();

            showSettingsMessage(
                "invitation-message",
                error.message
            );

        } finally {
            button.disabled = false;
        }
    });

// Mobile Navigation
const settingsMenuButton = document.getElementById("menu-button");
const settingsSidebar = document.querySelector(".sidebar");

settingsMenuButton.addEventListener("click", function() {
    settingsSidebar.classList.toggle("open");
});

document.addEventListener("click", function(event) {
    if (!settingsSidebar.contains(event.target) &&
        !settingsMenuButton.contains(event.target)) {
        settingsSidebar.classList.remove("open");
    }
});

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function(event) {
        event.preventDefault();

        try {
            await requestSettingsAPI("/api/logout", {
                method: "POST"
            });

            window.location.replace("login.html");

        } catch (error) {
            showSettingsMessage(
                "dashboard-message",
                error.message
            );
        }
    });

// Load Property Settings
async function loadSettingsPage() {
    if (
        !Number.isSafeInteger(settingsPropertyId) ||
        settingsPropertyId < 1
    ) {
        window.location.replace("dashboard.html");
        return;
    }

    const message = document.getElementById("dashboard-message");

    message.textContent = "Loading property settings...";

    try {
        const [user, properties] = await Promise.all([
            requestSettingsAPI("/api/user"),
            requestSettingsAPI("/api/properties")
        ]);

        settingsUser = user;

        settingsProperty = properties.find(function(property) {
            return Number(property.property_id) === settingsPropertyId;
        });

        if (!settingsProperty) {
            window.location.replace("dashboard.html");
            return;
        }

        settingsIsAdmin = settingsProperty.role === "Manager";

        if (!settingsIsAdmin) {
            window.location.replace("account-settings.html");
            return;
        }

        await loadPropertySwitcher();

        document.getElementById("breadcrumb-property").textContent =
            settingsProperty.property_name;

        const fullName = settingsUser.fullName || "User";

        const initials = fullName.trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(function(name) {
                return name.charAt(0).toUpperCase();
            })
            .join("");

        document.getElementById("settings-avatar").textContent =
            initials;

        setupSettingsNavigation();

        displayPropertySettings();

        document.getElementById("settings-content").hidden = false;

        message.textContent = "";

    } catch (error) {
        showSettingsMessage(
            "dashboard-message",
            error.message
        );
    }
}

loadSettingsPage();