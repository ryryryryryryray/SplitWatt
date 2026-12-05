const dashboardMessage = document.getElementById("dashboard-message");
const roomsContent = document.getElementById("rooms-content");
const roomRecords = document.getElementById("room-records");
const roomSearch = document.getElementById("room-search");
const roomFilter = document.getElementById("room-filter");

const addUnitButton = document.getElementById("add-unit");
const unitModal = document.getElementById("add-unit-modal");
const unitForm = document.getElementById("add-unit-form");
const unitName = document.getElementById("unit-name");
const unitError = document.getElementById("unit-error");
const saveUnitButton = document.getElementById("save-unit");

const registerMeterButton = document.getElementById("register-meter");
const meterModal = document.getElementById("meter-modal");
const meterForm = document.getElementById("register-meter-form");
const meterRoom = document.getElementById("meter-room");
const meterUtility = document.getElementById("meter-utility");
const meterNumber = document.getElementById("meter-number");
const meterError = document.getElementById("meter-error");
const saveMeterButton = document.getElementById("save-meter");

let allRooms = [];
let propertyMeters = [];
let currentProperty = null;
let savingUnit = false;
let savingMeter = false;

// Dashboard messages
function showMessage(message, color = "#4ade80") {
    dashboardMessage.textContent = message;
    dashboardMessage.style.color = color;
}

// Load property records
async function loadRooms() {
    try {
        const selectedProperty = await loadPropertySwitcher();

        if (!selectedProperty) return false;

        if (selectedProperty.role !== "Manager") {
            window.location.replace("properties.html");
            return false;
        }

        const propertyId = selectedProperty.property_id;

        const [userResponse, propertyResponse] = await Promise.all([
            fetch("/api/user"),
            fetch(`/api/properties/${propertyId}`)
        ]);

        if (userResponse.status === 401 || propertyResponse.status === 401) {
            window.location.replace("login.html");
            return false;
        }

        if (propertyResponse.status === 403 || propertyResponse.status === 404) {
            window.location.replace("properties.html");
            return false;
        }

        if (!userResponse.ok || !propertyResponse.ok) {
            throw new Error("Unable to load room records.");
        }

        const user = await userResponse.json();
        const details = await propertyResponse.json();

        currentProperty = details.property;
        allRooms = details.rooms;
        propertyMeters = details.meters;

        const initials = user.fullName
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(name => name.charAt(0))
            .join("")
            .toUpperCase();

        document.getElementById("admin-avatar").textContent = initials;

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        document.getElementById("unit-property-name").textContent =
            currentProperty.property_name;

        document.getElementById("admin-home-link").href =
            `admin-dashboard.html?id=${propertyId}`;

        document.getElementById("rooms-link").href =
            `rooms.html?id=${propertyId}`;

        document.getElementById("members-link").href =
            `property-details.html?id=${propertyId}`;

        displaySummary();
        displayRooms();

        addUnitButton.disabled = allRooms.length >= 100;

        registerMeterButton.disabled =
            allRooms.length === 0 ||
            (!currentProperty.electricity_enabled &&
             !currentProperty.water_enabled);

        roomsContent.hidden = false;

        return true;
    } catch (error) {
        showMessage(error.message, "#ed3156");
        return false;
    }
}

// Room summary
function displaySummary() {
    const total = allRooms.length;

    const occupied = allRooms.filter(room =>
        room.status === "Occupied"
    ).length;

    const vacant = allRooms.filter(room =>
        room.status === "Vacant"
    ).length;

    const occupancyRate = total > 0
        ? (occupied / total) * 100
        : 0;

    document.getElementById("total-units-label").textContent =
        `${total} TOTAL UNITS`;

    document.getElementById("occupied-rooms").textContent = occupied;

    document.getElementById("vacant-rooms").textContent = vacant;

    document.getElementById("total-rooms").textContent = total;

    document.getElementById("occupancy-rate").textContent =
        `${occupancyRate.toFixed(1)}% occupancy`;
}

// Get registered meters
function getMeters(roomName, utilityType) {
    if (utilityType === "Electricity" &&
        !currentProperty.electricity_enabled) {
        return "Not enabled";
    }

    if (utilityType === "Water" &&
        !currentProperty.water_enabled) {
        return "Not enabled";
    }

    const meters = propertyMeters.filter(meter =>
        meter.room_name === roomName &&
        meter.utility_type === utilityType &&
        meter.status === "Active"
    );

    if (meters.length === 0) {
        return "Not registered";
    }

    return meters.map(meter => meter.meter_number).join(", ");
}

// Search and filter
function getFilteredRooms() {
    const search = roomSearch.value.trim().toLowerCase();
    const status = roomFilter.value;

    return allRooms.filter(room => {
        const matchesSearch = room.room_name
            .toLowerCase()
            .includes(search);

        const matchesStatus =
            status === "All" || room.status === status;

        return matchesSearch && matchesStatus;
    });
}

// Display room records
function displayRooms() {
    const filteredRooms = getFilteredRooms();

    roomRecords.replaceChildren();

    document.getElementById("record-count").textContent =
        `${filteredRooms.length} of ${allRooms.length} records shown`;

    if (filteredRooms.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.className = "empty-room-record";
        cell.textContent = "No room records found.";

        row.appendChild(cell);
        roomRecords.appendChild(row);

        return;
    }

    filteredRooms.forEach(room => {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");
        nameCell.textContent = room.room_name;

        const occupancyCell = document.createElement("td");
        occupancyCell.textContent =
            room.status === "Occupied" ? "1 / 1" : "0 / 1";

        const electricityCell = document.createElement("td");
        electricityCell.textContent =
            getMeters(room.room_name, "Electricity");

        const waterCell = document.createElement("td");
        waterCell.textContent =
            getMeters(room.room_name, "Water");

        const statusCell = document.createElement("td");
        const statusBadge = document.createElement("span");

        statusBadge.className =
            `room-status ${room.status.toLowerCase()}`;

        statusBadge.textContent = room.status;

        statusCell.appendChild(statusBadge);

        row.append(
            nameCell,
            occupancyCell,
            electricityCell,
            waterCell,
            statusCell
        );

        roomRecords.appendChild(row);
    });
}

roomSearch.addEventListener("input", displayRooms);
roomFilter.addEventListener("change", displayRooms);

// Open add unit form
addUnitButton.addEventListener("click", function () {
    unitForm.reset();
    unitError.textContent = "";

    let nextNumber = allRooms.length + 1;

    while (allRooms.some(room =>
        room.room_name.toLowerCase() ===
        `room ${nextNumber}`.toLowerCase()
    )) {
        nextNumber++;
    }

    unitName.value = `Room ${nextNumber}`;

    unitModal.showModal();
    unitName.focus();
    unitName.select();
});

function closeUnitModal() {
    if (savingUnit) return;

    unitModal.close();
    unitForm.reset();
    unitError.textContent = "";
}

document.getElementById("close-unit-modal")
    .addEventListener("click", closeUnitModal);

document.getElementById("cancel-unit")
    .addEventListener("click", closeUnitModal);

unitModal.addEventListener("cancel", function (event) {
    if (savingUnit) event.preventDefault();
});

// Save new room
unitForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (savingUnit || !currentProperty) return;

    const roomName = unitName.value.trim();

    unitError.textContent = "";

    if (!roomName || roomName.length > 50) {
        unitError.textContent = "Enter a valid room name.";
        return;
    }

    const duplicate = allRooms.some(room =>
        room.room_name.toLowerCase() === roomName.toLowerCase()
    );

    if (duplicate) {
        unitError.textContent = "This room name already exists.";
        return;
    }

    savingUnit = true;
    saveUnitButton.disabled = true;
    saveUnitButton.textContent = "Saving...";

    try {
        const response = await fetch(
            `/api/properties/${currentProperty.property_id}/rooms`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ roomName })
            }
        );

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (response.status === 403) {
            window.location.replace("properties.html");
            return;
        }

        const result = await response.json();

        if (!response.ok) {
            unitError.textContent =
                result.message || "Unable to add room.";
            return;
        }

        unitModal.close();
        unitForm.reset();

        roomSearch.value = "";
        roomFilter.value = "All";

        const loaded = await loadRooms();

        if (loaded) {
            showMessage(`${roomName} added successfully!`);
        } else {
            addUnitButton.disabled = true;
            registerMeterButton.disabled = true;
            showMessage(
                "Room saved. Refresh the page to see the record.",
                "#eab308"
            );
        }
    } catch (error) {
        unitError.textContent =
            "Unable to confirm the request. Refresh before trying again.";
    } finally {
        savingUnit = false;
        saveUnitButton.disabled = false;

        saveUnitButton.innerHTML =
            '<i class="fa-solid fa-plus"></i> Add unit';
    }
});

// Open meter registration form
registerMeterButton.addEventListener("click", function () {
    meterForm.reset();
    meterError.textContent = "";

    meterRoom.replaceChildren(
        new Option("Select room", "")
    );

    allRooms.forEach(room => {
        meterRoom.appendChild(
            new Option(room.room_name, room.room_id)
        );
    });

    displayUtilityOptions();

    meterModal.showModal();
    meterRoom.focus();
});

// Available utility types
function displayUtilityOptions() {
    meterUtility.replaceChildren(
        new Option("Select utility", "")
    );

    const selectedRoom = allRooms.find(room =>
        String(room.room_id) === meterRoom.value
    );

    if (!selectedRoom) {
        meterUtility.disabled = true;
        saveMeterButton.disabled = true;
        return;
    }

    const utilities = [];

    if (currentProperty.electricity_enabled) {
        utilities.push("Electricity");
    }

    if (currentProperty.water_enabled) {
        utilities.push("Water");
    }

    let availableUtilities = 0;

    utilities.forEach(utility => {
        const existingMeter = propertyMeters.some(meter =>
            meter.room_name === selectedRoom.room_name &&
            meter.utility_type === utility &&
            meter.status === "Active"
        );

        const option = new Option(
            existingMeter
                ? `${utility} (Already registered)`
                : utility,
            utility
        );

        option.disabled = existingMeter;

        if (!existingMeter) {
            availableUtilities++;
        }

        meterUtility.appendChild(option);
    });

    meterUtility.disabled = availableUtilities === 0;
    saveMeterButton.disabled = availableUtilities === 0;

    if (availableUtilities === 0) {
        meterError.textContent =
            "All enabled utilities already have registered meters.";
    } else {
        meterError.textContent = "";
    }
}

meterRoom.addEventListener("change", displayUtilityOptions);

meterUtility.addEventListener("change", function () {
    if (meterUtility.value === "Electricity") {
        meterNumber.placeholder = "e.g. EL-001";
    } else if (meterUtility.value === "Water") {
        meterNumber.placeholder = "e.g. WT-001";
    }
});

// Close meter form
function closeMeterModal() {
    if (savingMeter) return;

    meterModal.close();
    meterForm.reset();
    meterError.textContent = "";
}

document.getElementById("close-meter-modal")
    .addEventListener("click", closeMeterModal);

document.getElementById("cancel-meter")
    .addEventListener("click", closeMeterModal);

meterModal.addEventListener("cancel", function (event) {
    if (savingMeter) event.preventDefault();
});

// Save registered meter
meterForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (savingMeter || !currentProperty) return;

    meterError.textContent = "";

    const roomId = Number(meterRoom.value);
    const utilityType = meterUtility.value;
    const number = meterNumber.value.trim();

    if (!roomId || !utilityType || !number) {
        meterError.textContent = "Please complete all fields.";
        return;
    }

    if (number.length > 50) {
        meterError.textContent = "Meter number is too long.";
        return;
    }

    const selectedRoom = allRooms.find(room =>
        room.room_id === roomId
    );

    if (!selectedRoom) {
        meterError.textContent = "Invalid room selection.";
        return;
    }

    const duplicate = propertyMeters.some(meter =>
        meter.meter_number.toLowerCase() === number.toLowerCase()
    );

    if (duplicate) {
        meterError.textContent =
            "This meter number is already registered.";
        return;
    }

    savingMeter = true;
    saveMeterButton.disabled = true;
    saveMeterButton.textContent = "Registering...";

    try {
        const response = await fetch(
            `/api/properties/${currentProperty.property_id}/meters`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    roomId,
                    utilityType,
                    meterNumber: number
                })
            }
        );

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (response.status === 403) {
            window.location.replace("properties.html");
            return;
        }

        const result = await response.json();

        if (!response.ok) {
            meterError.textContent =
                result.message || "Unable to register meter.";
            return;
        }

        meterModal.close();
        meterForm.reset();

        roomSearch.value = "";
        roomFilter.value = "All";

        const loaded = await loadRooms();

        if (loaded) {
            showMessage(
                `${number} registered successfully to ${selectedRoom.room_name}!`
            );
        } else {
            registerMeterButton.disabled = true;
            addUnitButton.disabled = true;
            showMessage(
                "Meter saved. Refresh the page to see the record.",
                "#eab308"
            );
        }
    } catch (error) {
        meterError.textContent =
            "Unable to confirm registration. Refresh before trying again.";
    } finally {
        savingMeter = false;
        saveMeterButton.disabled = false;

        saveMeterButton.innerHTML =
            '<i class="fa-solid fa-gauge"></i> Register meter';
    }
});

// Format CSV values
function csvValue(value) {
    let text = String(value ?? "");

    if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

// Export room records
document.getElementById("export-rooms")
    .addEventListener("click", function () {
        const filteredRooms = getFilteredRooms();

        const rows = [
            [
                "Room",
                "Occupancy",
                "Electricity meter",
                "Water meter",
                "Status"
            ]
        ];

        filteredRooms.forEach(room => {
            rows.push([
                room.room_name,
                room.status === "Occupied" ? "1/1" : "0/1",
                getMeters(room.room_name, "Electricity"),
                getMeters(room.room_name, "Water"),
                room.status
            ]);
        });

        const csv = rows.map(row =>
            row.map(csvValue).join(",")
        ).join("\r\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "room-records.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

// Mobile sidebar
document.getElementById("menu-button")
    .addEventListener("click", function () {
        document.querySelector(".sidebar")
            .classList.toggle("open");
    });

// Unavailable pages
document.querySelectorAll("[data-unavailable]")
    .forEach(link => {
        link.addEventListener("click", function (event) {
            event.preventDefault();

            showMessage(
                "This feature is not available yet.",
                "#eab308"
            );
        });
    });

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function (event) {
        event.preventDefault();

        try {
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            if (!response.ok) {
                throw new Error("Unable to log out.");
            }

            window.location.replace("login.html");
        } catch (error) {
            showMessage(error.message, "#ed3156");
        }
    });
// Payments Navigation
if (document.getElementById("payments-link")) {
    document.getElementById("payments-link").href =
        "payments.html?id=" +
        new URLSearchParams(window.location.search).get("id");
}

// Disputes Navigation
if (document.getElementById("disputes-link")) {
    document.getElementById("disputes-link").href =
        "disputes.html?id=" +
        new URLSearchParams(window.location.search).get("id");
}
// Utility and Billing Navigation
const navigationLinks = {
    "electricity-link": "electricity.html",
    "water-link": "water.html",
    "billing-link": "billing.html"
};

Object.entries(navigationLinks).forEach(([id, page]) => {
    const link = document.getElementById(id);
    const propertyId = new URLSearchParams(
        window.location.search
    ).get("id");

    if (link && propertyId) {
        link.href = page + "?id=" + propertyId;
    }
});
loadRooms();