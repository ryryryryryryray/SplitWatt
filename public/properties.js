// Load User
async function loadUser() {
    try {
        const response = await fetch("/api/user");

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (!response.ok) {
            throw new Error("Unable to load user.");
        }

        const user = await response.json();
        const workspaceName = document.querySelector(".workspace h3");
        const avatar = document.querySelector(".avatar");

        if (workspaceName) {
            workspaceName.textContent = user.fullName;
        }

        if (avatar) {
            avatar.textContent = getInitials(user.fullName);
        }
    } catch (error) {
        console.error(error);
    }
}

function getInitials(name) {
    return name.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(function (word) {
            return word.charAt(0);
        })
        .join("")
        .toUpperCase();
}

loadUser();

// Logout
const logoutButton = document.querySelector(".logout");

if (logoutButton) {
    logoutButton.addEventListener("click", async function (event) {
        event.preventDefault();

        try {
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            if (response.ok) {
                window.location.replace("login.html");
            } else {
                alert("Unable to log out.");
            }
        } catch (error) {
            console.error(error);
            alert("Unable to connect to the server.");
        }
    });
}

// Mobile Sidebar
const menuButton = document.getElementById("menu-button");
const sidebar = document.querySelector(".sidebar");

if (menuButton && sidebar) {
    menuButton.addEventListener("click", function () {
        sidebar.classList.toggle("open");
    });
}

// Property Tabs
const tabButtons = document.querySelectorAll(".tab-button");
const tabContents = document.querySelectorAll(".tab-content");

tabButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        tabButtons.forEach(function (tab) {
            tab.classList.remove("active");
        });

        tabContents.forEach(function (content) {
            content.hidden = true;
        });

        button.classList.add("active");

        const selectedTab = document.getElementById(button.dataset.tab);

        if (selectedTab) {
            selectedTab.hidden = false;
        }
    });
});

// Create Property
const createForm = document.getElementById("create-form");

if (createForm) {
    createForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const propertyName = document.getElementById("property-name").value.trim();
        const propertyType = document.getElementById("property-type").value;
        const address = document.getElementById("property-address").value.trim();
        const description = document.getElementById("property-description").value.trim();
        const numberOfUnits = Number(document.getElementById("property-units").value);

        const electricity = document.querySelector(
            'input[name="utility"][value="Electricity"]'
        ).checked;

        const water = document.querySelector(
            'input[name="utility"][value="Water"]'
        ).checked;

        const errorMessage = document.getElementById("create-error");
        const submitButton = createForm.querySelector("button[type='submit']");

        errorMessage.textContent = "";

        if (!electricity && !water) {
            errorMessage.textContent = "Please select at least one utility.";
            return;
        }

        submitButton.disabled = true;

        try {
            const response = await fetch("/api/properties", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    propertyName: propertyName,
                    propertyType: propertyType,
                    address: address,
                    description: description,
                    numberOfUnits: numberOfUnits,
                    electricity: electricity,
                    water: water
                })
            });

            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                errorMessage.textContent = data.message;
                return;
            }

            alert(
                data.message +
                "\nInvitation code: " +
                data.invitationCode
            );

            window.location.href = "properties.html";
        } catch (error) {
            console.error(error);
            errorMessage.textContent = "Unable to connect to the server.";
        } finally {
            submitButton.disabled = false;
        }
    });
}

// Load Properties
const propertyContainer = document.getElementById("property-container");

async function loadProperties() {
    if (!propertyContainer) {
        return;
    }

    try {
        const response = await fetch("/api/properties");

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        const properties = await response.json();

        if (!response.ok) {
            propertyContainer.textContent = properties.message;
            return;
        }

        propertyContainer.innerHTML = "";

        if (properties.length === 0) {
            propertyContainer.innerHTML = `
                <div class="dashboard-panel">
                    <h2>No properties yet</h2>
                    <p>Create or join a property to get started.</p>
                </div>
            `;
            return;
        }

        properties.forEach(function (property) {
            displayProperty(property);
        });
    } catch (error) {
        console.error(error);
        propertyContainer.textContent = "Unable to load properties.";
    }
}

// Display Property Card
function displayProperty(property) {
    const card = document.createElement("div");
    card.className = "property-card";

    card.innerHTML = `
        <div class="property-banner">
            <span class="property-type"></span>
            <div class="building">
                <span></span>
                <span></span>
                <span></span>
                <span></span>
                <span></span>
                <span></span>
            </div>
        </div>
        <div class="property-content">
            <h2 class="property-name"></h2>
            <p class="property-address"></p>
<p class="overview-role property-role"></p>
            <div class="property-info">
                <div>
                    <small>MEMBERS</small>
                    <h4 class="member-count"></h4>
                </div>
                <div>
                    <small>UTILITIES</small>
                    <h4 class="utility-types"></h4>
                </div>
                <div>
                    <small>ROOMS</small>
                    <h4 class="room-count"></h4>
                </div>
            </div>
            <a class="view-property" style="text-align: center;">
                Open dashboard <i class="fa-solid fa-arrow-right"></i>
            </a>
        </div>
    `;

    card.querySelector(".property-type").textContent =
        property.property_type.toUpperCase();

    card.querySelector(".property-name").textContent =
        property.property_name;

    card.querySelector(".property-address").textContent =
        property.address;

    card.querySelector(".property-role").textContent =
        property.role === "Manager" ? "Owner / Admin" :
            property.role === "Tenant" ? "Member / Tenant" :
                "Access unavailable";

    card.querySelector(".member-count").textContent =
        property.member_count;

    card.querySelector(".room-count").textContent =
        property.number_of_units;

    const utilities = [];

    if (property.electricity_enabled) {
        utilities.push("Electricity");
    }

    if (property.water_enabled) {
        utilities.push("Water");
    }

    card.querySelector(".utility-types").textContent =
        utilities.join(" + ");

    if (property.property_type === "Apartment") {
        card.querySelector(".building").classList.add("apartment");
    }

    // Role-based Navigation
    const propertyLink = card.querySelector(".view-property");

    if (property.role === "Manager") {
        propertyLink.href =
            "admin-dashboard.html?id=" +
            encodeURIComponent(property.property_id);
    } else if (property.role === "Tenant") {
        propertyLink.href =
            "user-dashboard.html?id=" +
            encodeURIComponent(property.property_id);
    } else {
        propertyLink.removeAttribute("href");
        propertyLink.textContent = "Access unavailable";
    }

    propertyContainer.appendChild(card);
}

loadProperties();

// Property Details
async function loadPropertyDetails() {
    const detailName = document.getElementById("detail-name");

    if (!detailName) {
        return;
    }

    document.querySelectorAll(".record-row").forEach(function (row) {
        row.remove();
    });

    document.getElementById("member-avatars").replaceChildren();
    document.querySelector(".property-header").hidden = true;
    document.querySelector(".property-tabs").hidden = true;
    document.getElementById("overview").hidden = true;

    const params = new URLSearchParams(window.location.search);
    const propertyId = params.get("id");

    if (!propertyId) {
        window.location.replace("properties.html");
        return;
    }

    try {
        const response = await fetch(
            "/api/properties/" + encodeURIComponent(propertyId)
        );

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            alert(data.message);
            window.location.replace("properties.html");
            return;
        }

        const property = data.property;
        const members = data.members;
        const rooms = data.rooms;
        const meters = data.meters;

        // Property Header
        document.getElementById("detail-type").textContent =
            property.property_type.toUpperCase();

        detailName.textContent = property.property_name;

        document.getElementById("detail-address").textContent =
            property.address;

        document.getElementById("detail-members").textContent =
            members.length + (members.length === 1 ? " member" : " members");

        document.getElementById("detail-units").textContent =
            rooms.length + (rooms.length === 1 ? " unit" : " units");

        // Property Information
        document.getElementById("information-type").textContent =
            property.property_type;

        document.getElementById("information-units").textContent =
            rooms.length + " registered rooms";

        document.getElementById("information-role").textContent =
            property.role === "Manager" ? "Property manager" : "Tenant";

        const informationFields = document.querySelectorAll(
            ".information-grid strong"
        );

        informationFields[1].textContent = "Not configured yet";

        // Utility Connections
        const electricityRow = document.getElementById("electricity-row");
        const waterRow = document.getElementById("water-row");

        electricityRow.hidden = !property.electricity_enabled;
        waterRow.hidden = !property.water_enabled;

        electricityRow.style.display =
            property.electricity_enabled ? "" : "none";

        waterRow.style.display =
            property.water_enabled ? "" : "none";

        electricityRow.querySelector("p").textContent =
            "Rate not configured yet";

        waterRow.querySelector("p").textContent =
            "Rate not configured yet";

        // Property Members
        document.getElementById("connected-members").textContent =
            members.length + (members.length === 1
                ? " person connected"
                : " people connected");

        const avatars = document.getElementById("member-avatars");

        members.slice(0, 4).forEach(function (member) {
            const avatar = document.createElement("span");
            avatar.textContent = getInitials(member.full_name);
            avatars.appendChild(avatar);
        });

        if (members.length > 4) {
            const extra = document.createElement("span");
            extra.textContent = "+" + (members.length - 4);
            avatars.appendChild(extra);
        }

        // Invitation Code
        const inviteButton = document.getElementById("invite-button");

        if (property.role !== "Manager") {
            inviteButton.style.display = "none";
            inviteButton.onclick = null;
        } else {
            inviteButton.style.display = "";

            inviteButton.onclick = function () {
                alert("Invitation code: " + property.invitation_code);
            };
        }

        // Unavailable Actions
        document.getElementById("edit-button").style.display = "none";
        document.getElementById("delete-button").style.display = "none";

        document.querySelectorAll(".record-heading button").forEach(function (button) {
            button.style.display = "none";
        });

        // Members Tab
        displayRecords(
            "members",
            "Members for " + property.property_name,
            members.map(function (member) {
                return {
                    name: member.full_name,
                    description: member.role,
                    info: member.room_name || "No assigned room"
                };
            }),
            "No members yet."
        );

        // Rooms Tab
        displayRecords(
            "units",
            "Units & rooms for " + property.property_name,
            rooms.map(function (room) {
                return {
                    name: room.room_name,
                    description: room.status,
                    info: room.meter_count + " submeters"
                };
            }),
            "No rooms yet."
        );

        // Submeters Tab
        displayRecords(
            "meters",
            "Submeters for " + property.property_name,
            meters.map(function (meter) {
                return {
                    name: meter.meter_number,
                    description: meter.utility_type,
                    info: meter.room_name
                };
            }),
            "No submeters registered yet."
        );

        // Activity Tab
        displayRecords(
            "activity",
            "Activity for " + property.property_name,
            [],
            "Activity tracking is not connected yet."
        );

        document.querySelector(".property-header").hidden = false;
        document.querySelector(".property-tabs").hidden = false;
        document.getElementById("overview").hidden = false;
    } catch (error) {
        console.error(error);
        alert("Unable to load property details.");
        window.location.replace("properties.html");
    }
}

// Display Records
function displayRecords(tabId, title, records, emptyMessage) {
    const panel = document.querySelector(
        "#" + tabId + " .record-panel"
    );

    panel.querySelector("h2").textContent = title;

    panel.querySelectorAll(".record-row, .empty-record").forEach(function (row) {
        row.remove();
    });

    if (records.length === 0) {
        const message = document.createElement("p");
        message.className = "empty-record";
        message.textContent = emptyMessage;
        panel.appendChild(message);
        return;
    }

    records.forEach(function (record, index) {
        const row = document.createElement("div");
        row.className = "record-row";

        row.innerHTML = `
            <span class="record-number"></span>
            <div class="record-description">
                <h3></h3>
                <p></p>
            </div>
            <span class="record-info"></span>
        `;

        row.querySelector(".record-number").textContent =
            String(index + 1).padStart(2, "0");

        row.querySelector("h3").textContent =
            record.name;

        row.querySelector("p").textContent =
            record.description;

        row.querySelector(".record-info").textContent =
            record.info;

        panel.appendChild(row);
    });
}

loadPropertyDetails();

// Join Property Form
const joinForm = document.getElementById("join-form");

if (joinForm) {
    joinForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const invitationCode = document.getElementById("invite-code").value.trim();
        const errorMessage = document.getElementById("join-error");
        const submitButton = joinForm.querySelector("button[type='submit']");

        errorMessage.textContent = "";
        submitButton.disabled = true;

        try {
            const response = await fetch("/api/join-property", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    invitationCode: invitationCode
                })
            });

            if (response.status === 401) {
                window.location.replace("login.html");
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                errorMessage.textContent = data.message;
                return;
            }

            // Show Success Modal
            document.getElementById("joined-property-name").textContent =
                data.propertyName;

            document.getElementById("join-success-modal").hidden = false;

            document.querySelector(".dashboard").inert = true;
            document.querySelector(".sidebar").inert = true;
            document.getElementById("success-back-button").focus();

            joinForm.reset();
        } catch (error) {
            console.error(error);
            errorMessage.textContent = "Unable to connect to the server.";
        } finally {
            submitButton.disabled = false;
        }
    });
}