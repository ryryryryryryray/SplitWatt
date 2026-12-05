// Utility Configuration
const utilityType = document.body.dataset.utility;
const propertyId = new URLSearchParams(window.location.search).get("id");

const utilityContent = document.getElementById("utility-content");
const utilityMessage = document.getElementById("utility-message");
const startDate = document.getElementById("start-date");
const endDate = document.getElementById("end-date");

let electricityReadings = [];
let waterReadings = [];
let consumptionChart = null;
let electricityAvailable = false;
let waterAvailable = false;
let currentRoomId = null;

// API Request
async function requestUtilityAPI(url) {
    const response = await fetch(url);

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Please log in first.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Unable to load records.");
    }

    return data;
}

// Format Numbers
function formatNumber(value) {
    return Number(value).toLocaleString("en-PH", {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2
    });
}

// Format Date
function formatDate(value) {
    if (!value) {
        return "--";
    }

    return new Date(value + "T00:00:00").toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

// Display Text
function displayText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

// Display Message
function showUtilityMessage(message, color = "#ed3156") {
    utilityMessage.textContent = message;
    utilityMessage.style.color = color;
}

// Navigation
function connectUtilityLink(id, page) {
    const link = document.getElementById(id);

    if (link) {
        link.removeAttribute("data-unavailable");
        link.href = page;
    }
}

function setupUtilityNavigation() {
    const query = "?id=" + encodeURIComponent(propertyId);

    connectUtilityLink(
        "user-home-link",
        "user-dashboard.html" + query
    );

    connectUtilityLink(
        "electricity-link",
        "tenant-electricity.html" + query
    );

    connectUtilityLink(
        "water-link",
        "tenant-water.html" + query
    );

    connectUtilityLink(
        "electricity-tab",
        "tenant-electricity.html" + query
    );

    connectUtilityLink(
        "water-tab",
        "tenant-water.html" + query
    );

    connectUtilityLink(
        "tenant-billing-link",
        "tenant-billing.html" + query
    );

    connectUtilityLink(
        "tenant-payments-link",
        "payments.html" + query
    );

    connectUtilityLink(
        "disputes-link",
        "disputes.html" + query
    );

    connectUtilityLink(
        "my-room-link",
        "user-dashboard.html" + query + "#my-room"
    );

    connectUtilityLink(
        "reports-link",
        "analytics.html" + query
    );
}

// Filter Readings
function filterReadings(readings) {
    return readings.filter(function (reading) {
        const date = reading.reading_date;

        if (startDate.value && date < startDate.value) {
            return false;
        }

        if (endDate.value && date > endDate.value) {
            return false;
        }

        return true;
    });
}

// Calculate Consumption
function calculateConsumption(readings) {
    return readings.reduce(function (total, reading) {
        return total + Number(reading.consumption);
    }, 0);
}

// Consumption Summary
function displayConsumptionSummary() {
    const electricity = filterReadings(electricityReadings).filter(function (reading) {
        return currentRoomId !== null &&
            String(reading.room_id) === String(currentRoomId);
    });

    const water = filterReadings(waterReadings).filter(function (reading) {
        return currentRoomId !== null &&
            String(reading.room_id) === String(currentRoomId);
    });

    displayText(
        "electricity-consumption",
        !electricityAvailable
            ? "Not enabled"
            : currentRoomId === null
                ? "No assigned room"
                : electricity.length
                    ? formatNumber(calculateConsumption(electricity)) + " kWh"
                    : "No readings"
    );

    displayText(
        "water-consumption",
        !waterAvailable
            ? "Not enabled"
            : currentRoomId === null
                ? "No assigned room"
                : water.length
                    ? formatNumber(calculateConsumption(water)) + " m³"
                    : "No readings"
    );

    document.getElementById("electricity-consumption")
        .previousElementSibling.textContent =
        "Current Room Electricity";

    document.getElementById("water-consumption")
        .previousElementSibling.textContent =
        "Current Room Water";
}

// Consumption Details
function displayConsumptionDetails(readings) {
    const latest = readings[0];
    const unit = utilityType === "Electricity" ? "kWh" : "m³";

    if (!latest) {
        displayText("meter-number", "--");
        displayText("reading-room", "No reading available");
        displayText("previous-reading", "--");
        displayText("current-reading", "--");
        displayText("latest-consumption", "--");
        displayText("last-updated", "--");
        return;
    }

    displayText("meter-number", latest.meter_number);
    displayText("reading-room", latest.room_name);

    displayText(
        "previous-reading",
        formatNumber(latest.previous_reading) + " " + unit
    );

    displayText(
        "current-reading",
        formatNumber(latest.current_reading) + " " + unit
    );

    displayText(
        "latest-consumption",
        formatNumber(latest.consumption) + " " + unit
    );

    displayText(
        "last-updated",
        formatDate(latest.reading_date)
    );
}

// Reading History
function displayReadingHistory(readings) {
    const table = document.getElementById("reading-records");
    const unit = utilityType === "Electricity" ? "kWh" : "m³";

    table.replaceChildren();

    if (readings.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 6;
        cell.textContent = "No readings found.";

        row.appendChild(cell);
        table.appendChild(row);
        return;
    }

    readings.forEach(function (reading) {
        const row = document.createElement("tr");

        const values = [
            formatDate(reading.reading_date),
            reading.room_name,
            reading.meter_number,
            formatNumber(reading.previous_reading),
            formatNumber(reading.current_reading),
            formatNumber(reading.consumption) + " " + unit
        ];

        values.forEach(function (value) {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        table.appendChild(row);
    });
}

// Consumption Chart
function displayConsumptionChart(readings) {
    const canvas = document.getElementById("consumption-chart");
    const unit = utilityType === "Electricity" ? "kWh" : "m³";

    if (consumptionChart) {
        consumptionChart.destroy();
        consumptionChart = null;
    }

    if (typeof Chart === "undefined") {
        showUtilityMessage("Chart library is unavailable.");
        return;
    }

    const dailyConsumption = {};

    readings.forEach(function (reading) {
        const date = reading.reading_date;

        if (!dailyConsumption[date]) {
            dailyConsumption[date] = 0;
        }

        dailyConsumption[date] += Number(reading.consumption);
    });

    const dates = Object.keys(dailyConsumption).sort();

    const values = dates.map(function (date) {
        return Number(dailyConsumption[date].toFixed(2));
    });

    const chartColor = utilityType === "Electricity"
        ? "#ed3156"
        : "#38bdf8";

    consumptionChart = new Chart(canvas, {
        type: "bar",

        data: {
            labels: dates.map(formatDate),

            datasets: [{
                label: utilityType + " Consumption",
                data: values,
                backgroundColor: chartColor,
                borderRadius: 5,
                maxBarThickness: 60
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    labels: {
                        color: "#d1d5db"
                    }
                },

                tooltip: {
                    callbacks: {
                        label: function (context) {
                            return formatNumber(context.raw) + " " + unit;
                        }
                    }
                }
            },

            scales: {
                x: {
                    ticks: {
                        color: "#9ca3af"
                    },

                    grid: {
                        display: false
                    }
                },

                y: {
                    beginAtZero: true,

                    ticks: {
                        color: "#9ca3af"
                    },

                    title: {
                        display: true,
                        text: unit,
                        color: "#9ca3af"
                    },

                    grid: {
                        color: "#352329"
                    }
                }
            }
        }
    });
}

// Display Utility Records
function displayUtilityRecords() {
    const records = utilityType === "Electricity"
        ? electricityReadings
        : waterReadings;

    const readings = filterReadings(records);

    const currentReadings = readings.filter(function (reading) {
        return currentRoomId !== null &&
            String(reading.room_id) === String(currentRoomId);
    });

    displayConsumptionSummary();

    displayConsumptionDetails(
        currentRoomId === null ? readings : currentReadings
    );

    displayReadingHistory(readings);
    displayConsumptionChart(readings);

    const chart = document.getElementById("consumption-chart");
    const panel = chart.closest(".dashboard-panel");

    panel.querySelector(".panel-heading p").textContent =
        "Recorded consumption across your current and previous room assignments.";
}

// Apply Date Filter
document.getElementById("apply-filter").addEventListener("click", function () {
    if (
        startDate.value &&
        endDate.value &&
        startDate.value > endDate.value
    ) {
        showUtilityMessage("Start date cannot be later than end date.");
        return;
    }

    showUtilityMessage("");
    displayUtilityRecords();
});

// Reset Date Filter
document.getElementById("reset-filter").addEventListener("click", function () {
    startDate.value = "";
    endDate.value = "";

    showUtilityMessage("");
    displayUtilityRecords();
});

// Load Utility Monitoring
async function loadUtilityMonitoring() {
    if (!propertyId || !/^[1-9]\d*$/.test(propertyId)) {
        window.location.href = "properties.html";
        return;
    }

    try {
        const [user, properties, room] = await Promise.all([
            requestUtilityAPI("/api/user"),
            requestUtilityAPI("/api/properties"),
            requestUtilityAPI(
                "/api/properties/" + propertyId + "/my-room"
            )
        ]);

        const property = properties.find(function (item) {
            return String(item.property_id) === propertyId;
        });

        if (!property || property.role !== "Tenant") {
            window.location.href = "properties.html";
            return;
        }

        electricityAvailable = Boolean(property.electricity_enabled);
        waterAvailable = Boolean(property.water_enabled);

        const apiUrl = "/api/properties/" + propertyId + "/my-readings";

        const [electricity, water] = await Promise.all([
            electricityAvailable
                ? requestUtilityAPI(apiUrl + "?utility=Electricity")
                : Promise.resolve({ readings: [] }),

            waterAvailable
                ? requestUtilityAPI(apiUrl + "?utility=Water")
                : Promise.resolve({ readings: [] })
        ]);

        electricityReadings = electricity.readings;
        waterReadings = water.readings;
        currentRoomId = room.room_id;

        if (typeof loadPropertySwitcher === "function") {
            await loadPropertySwitcher();
        }

        setupUtilityNavigation();

        displayText("selected-property", property.property_name);
        displayText("selected-role", "Member / Tenant");

        displayText(
            "property-initial",
            property.property_name.charAt(0).toUpperCase()
        );

        displayText("breadcrumb-property", property.property_name);

        displayText(
            "user-avatar",
            user.fullName.trim().split(/\s+/).slice(0, 2)
                .map(name => name.charAt(0).toUpperCase()).join("")
        );

        displayText(
            "assigned-room",
            room.room_name || "No assigned room"
        );

        displayText(
            "utility-title",
            utilityType + " Monitoring"
        );

        if (!room.room_id) {
            displayText(
                "utility-description",
                "View utility records from your previous room assignments."
            );
        }

        utilityContent.hidden = false;

        displayUtilityRecords();

        if (
            (utilityType === "Electricity" && !electricityAvailable) ||
            (utilityType === "Water" && !waterAvailable)
        ) {
            showUtilityMessage(
                "This utility is not enabled for this property.",
                "#eab308"
            );
        }

    } catch (error) {
        showUtilityMessage(error.message);
    }
}

// Logout
document.getElementById("logout-button").addEventListener("click", async function (event) {
    event.preventDefault();

    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });

        if (!response.ok) {
            throw new Error("Unable to log out.");
        }

        window.location.href = "login.html";

    } catch (error) {
        showUtilityMessage(error.message);
    }
});

// Mobile Sidebar
document.getElementById("menu-button").addEventListener("click", function () {
    document.getElementById("sidebar").classList.toggle("open");
});

// Initialize Page
loadUtilityMonitoring();