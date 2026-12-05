// Dashboard Elements
const sidebar = document.querySelector(".sidebar");
const menuButton = document.getElementById("menu-button");
const logoutButton = document.getElementById("logout-button");
const welcomeLogout = document.getElementById("welcome-logout");

// API Request
async function requestOverviewAPI(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (response.status === 401) {
        window.location.replace("login.html");
        throw new Error("Please log in first.");
    }

    if (!response.ok) {
        throw new Error("Unable to load workspace information.");
    }

    return response.json();
}

// Display Text
function setText(id, value) {
    document.getElementById(id).textContent = value;
}

// User Initials
function getInitials(name) {
    return name.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(function(word) {
            return word.charAt(0).toUpperCase();
        })
        .join("");
}

// Property Statistics
function displayStatistics(properties) {
    const owned = properties.filter(function(property) {
        return property.role === "Manager";
    });

    const joined = properties.filter(function(property) {
        return property.role === "Tenant";
    });

    setText("total-properties", properties.length);
    setText("owned-properties", owned.length);
    setText("joined-properties", joined.length);
}

// Property List
function displayProperties(properties) {
    const container = document.getElementById("overview-property-list");

    container.replaceChildren();

    properties.slice(0, 3).forEach(function(property) {
        const item = document.createElement("div");
        item.className = "overview-property-item";

        const icon = document.createElement("div");
        icon.className = "card-icon";
        icon.innerHTML = '<i class="fa-solid fa-building"></i>';

        const description = document.createElement("div");
        description.className = "overview-property-description";

        const name = document.createElement("h3");
        name.textContent = property.property_name;

        const address = document.createElement("p");
        address.textContent = property.address || "No address provided";

        const utilities = [];

        if (Number(property.electricity_enabled)) {
            utilities.push("Electricity");
        }

        if (Number(property.water_enabled)) {
            utilities.push("Water");
        }

        const details = document.createElement("small");
        details.textContent =
            property.number_of_units + " rooms · " +
            (utilities.join(" & ") || "No utilities");

        const role = document.createElement("span");
        role.className = "overview-role";
        role.textContent = property.role === "Manager"
            ? "Owner / Admin"
            : "Member / Tenant";

        const openButton = document.createElement("a");
        openButton.className = "btn-primary";
        openButton.textContent = "Open property";

        const page = property.role === "Manager"
            ? "admin-dashboard.html"
            : "user-dashboard.html";

        openButton.href = page + "?id=" +
            encodeURIComponent(property.property_id);

        description.append(name, address, details, role);
        item.append(icon, description, openButton);
        container.appendChild(item);
    });
}

// Join Requests
function displayJoinRequests(requests) {
    const section = document.getElementById("requests-section");
    const container = document.getElementById("overview-request-list");

    container.replaceChildren();

    if (requests.length === 0) {
        section.hidden = true;
        return;
    }

    section.hidden = false;

    requests.forEach(function(request) {
        const item = document.createElement("div");
        item.className = "overview-property-item";

        const icon = document.createElement("div");
        icon.className = "card-icon";
        icon.innerHTML = '<i class="fa-solid fa-clipboard-list"></i>';

        const description = document.createElement("div");
        description.className = "overview-property-description";

        const name = document.createElement("h3");
        name.textContent = request.property_name;

        const address = document.createElement("p");
        address.textContent = request.address || "";

        const message = document.createElement("small");

        if (request.status === "Pending") {
            message.textContent = "Waiting for the property manager to review your request.";
        } else if (request.status === "Rejected") {
            message.textContent = "Your request was not approved.";
        } else {
            message.textContent = "Your request has been approved.";
        }

        const status = document.createElement("span");
        status.className = "overview-request-status";

        if (request.status === "Pending") {
            status.classList.add("request-pending");
            status.textContent = "Pending approval";
        } else if (request.status === "Rejected") {
            status.classList.add("request-rejected");
            status.textContent = "Rejected";
        } else {
            status.classList.add("request-approved");
            status.textContent = "Approved";
        }

        description.append(name, address, message);
        item.append(icon, description, status);
        container.appendChild(item);
    });
}

// Dashboard Layout
function displayOverview(user, properties) {
    const hasProperties = properties.length > 0;
    const firstName = user.fullName.trim().split(/\s+/)[0];

    setText("workspace-name", user.fullName);
    setText("welcome-message", "Welcome back, " + firstName + ".");
    setText("overview-avatar", getInitials(user.fullName));

    document.body.classList.toggle("no-property", !hasProperties);

    document.getElementById("welcome-section").hidden = hasProperties;
    document.getElementById("account-section").hidden = !hasProperties;
    document.getElementById("properties-section").hidden = !hasProperties;
    document.getElementById("information-section").hidden = hasProperties;
    document.getElementById("quick-actions-section").hidden = false;
    document.getElementById("quick-actions-title").hidden = !hasProperties;

    welcomeLogout.hidden = hasProperties;

    displayStatistics(properties);
    displayProperties(properties);
}

// Load Dashboard
async function loadOverview() {
    const loading = document.getElementById("overview-loading");
    const errorMessage = document.getElementById("overview-error");

    try {
        const [user, properties] = await Promise.all([
            requestOverviewAPI("/api/user"),
            requestOverviewAPI("/api/properties")
        ]);

        displayOverview(user, properties);

        try {
            const requests = await requestOverviewAPI("/api/my-join-requests");
            displayJoinRequests(requests);
        } catch (error) {
            errorMessage.textContent = "Unable to load join requests.";
            errorMessage.hidden = false;
            console.error(error);
        }

    } catch (error) {
        errorMessage.textContent = error.message;
        errorMessage.hidden = false;
        console.error(error);
    } finally {
        loading.hidden = true;
    }
}

// User Logout
async function logoutUser(event) {
    event.preventDefault();

    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });

        if (response.ok) {
            window.location.replace("login.html");
        } else {
            alert("Logout failed. Please try again.");
        }
    } catch (error) {
        alert("Unable to connect to the server.");
    }
}

logoutButton.addEventListener("click", logoutUser);
welcomeLogout.addEventListener("click", logoutUser);

// Mobile Sidebar
menuButton.addEventListener("click", function() {
    sidebar.classList.toggle("open");
});

// Close Sidebar
document.addEventListener("click", function(event) {
    if (!sidebar.contains(event.target) &&
        !menuButton.contains(event.target)) {
        sidebar.classList.remove("open");
    }
});

loadOverview();