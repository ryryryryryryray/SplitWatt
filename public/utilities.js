const utilityType = document.body.dataset.utility;
const unit = utilityType === "Water" ? "m³" : "kWh";
const chartColor = utilityType === "Water" ? "#60a5fa" : "#ed3156";

const dashboardMessage = document.getElementById("dashboard-message");
const utilityContent = document.getElementById("utility-content");
const readingMonth = document.getElementById("reading-month");
const readingRecords = document.getElementById("reading-records");
const readingSearch = document.getElementById("reading-search");
const roomFilter = document.getElementById("reading-room-filter");

const newReadingButton = document.getElementById("new-reading");
const exportButton = document.getElementById("export-readings");
const readingModal = document.getElementById("reading-modal");
const readingForm = document.getElementById("reading-form");
const readingRoom = document.getElementById("reading-room");
const readingMeter = document.getElementById("reading-meter");
const previousReading = document.getElementById("previous-reading");
const currentReading = document.getElementById("current-reading");
const readingDate = document.getElementById("reading-date");
const readingError = document.getElementById("reading-error");
const readingWarning = document.getElementById("reading-warning");
const saveReadingButton = document.getElementById("save-reading");

const paginationInfo = document.getElementById("pagination-info");
const previousPageButton = document.getElementById("previous-page");
const nextPageButton = document.getElementById("next-page");
const currentPageLabel = document.getElementById("current-page");

let currentProperty = null;
let allMeters = [];
let allReadings = [];
let selectedMeter = null;
let trendChart = null;
let trendPeriod = "weekly";
let savingReading = false;
let currentPage = 1;

const recordsPerPage = 5;

// Local date
function getToday() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const year = parts.find(part => part.type === "year").value;
    const month = parts.find(part => part.type === "month").value;
    const day = parts.find(part => part.type === "day").value;

    return `${year}-${month}-${day}`;
}

readingMonth.value = getToday().slice(0, 7);

// Dashboard message
function showMessage(message, color = "#4ade80") {
    dashboardMessage.textContent = message;
    dashboardMessage.style.color = color;
}

// Load utility records
async function loadUtilities() {
    try {
        const property = await loadPropertySwitcher();

        if (!property) return false;

        if (property.role !== "Manager") {
            window.location.replace("properties.html");
            return false;
        }

        currentProperty = property;

        const propertyId = property.property_id;

        const [userResponse, readingResponse] = await Promise.all([
            fetch("/api/user"),
            fetch(
                `/api/properties/${propertyId}/readings?utility=${utilityType}`
            )
        ]);

        if (
            userResponse.status === 401 ||
            readingResponse.status === 401
        ) {
            window.location.replace("login.html");
            return false;
        }

        if (readingResponse.status === 403) {
            window.location.replace("properties.html");
            return false;
        }

        if (!userResponse.ok || !readingResponse.ok) {
            throw new Error("Unable to load utility records.");
        }

        const user = await userResponse.json();
        const data = await readingResponse.json();

        allMeters = data.meters;
        allReadings = data.readings;

        document.getElementById("admin-avatar").textContent =
            user.fullName.trim().split(/\s+/)
                .slice(0, 2)
                .map(name => name.charAt(0))
                .join("")
                .toUpperCase();

        document.getElementById("breadcrumb-property").textContent =
            property.property_name;

        // Navigation
        document.getElementById("admin-home-link").href =
            `admin-dashboard.html?id=${propertyId}`;

        document.getElementById("electricity-link").href =
            `electricity.html?id=${propertyId}`;

        const waterLink = document.getElementById("water-link");

        if (
            waterLink &&
            !waterLink.hasAttribute("data-unavailable")
        ) {
            waterLink.href = `water.html?id=${propertyId}`;
        }

        document.getElementById("billing-link").href =
            `billing.html?id=${propertyId}`;

        document.getElementById("rooms-link").href =
            `rooms.html?id=${propertyId}`;

        document.getElementById("members-link").href =
            `property-details.html?id=${propertyId}`;

        const enabled = utilityType === "Electricity"
            ? property.electricity_enabled
            : property.water_enabled;

        newReadingButton.disabled =
            !enabled || allMeters.length === 0;

        if (!enabled) {
            showMessage(
                "This utility is not enabled.",
                "#eab308"
            );
        } else if (allMeters.length === 0) {
            showMessage(
                "Register a submeter in Rooms & units first.",
                "#eab308"
            );
        }

        displayRoomOptions();

        utilityContent.hidden = false;

        displayDashboard();

        return true;

    } catch (error) {
        showMessage(error.message, "#ed3156");
        return false;
    }
}

// Room filter options
function displayRoomOptions() {
    const selectedRoom = roomFilter.value;

    roomFilter.replaceChildren(
        new Option("All rooms", "All")
    );

    const rooms = new Map();

    [...allMeters, ...allReadings].forEach(record => {
        rooms.set(
            String(record.room_id),
            record.room_name
        );
    });

    rooms.forEach((name, id) => {
        roomFilter.appendChild(
            new Option(name, id)
        );
    });

    if (rooms.has(selectedRoom)) {
        roomFilter.value = selectedRoom;
    }
}

// Monthly readings
function getMonthlyReadings() {
    return allReadings.filter(reading =>
        reading.reading_date.startsWith(readingMonth.value)
    );
}

// Previous reporting month
function getPreviousMonth() {
    const date = new Date(
        readingMonth.value + "-01T00:00:00Z"
    );

    date.setUTCMonth(date.getUTCMonth() - 1);

    return date.toISOString().slice(0, 7);
}

// Consumption summary
function displayDashboard() {
    const readings = getMonthlyReadings();

    const total = readings.reduce(
        (sum, reading) =>
            sum + Number(reading.consumption),
        0
    );

    document.getElementById("total-consumption").textContent =
        `${total.toLocaleString("en-PH", {
            maximumFractionDigits: 2
        })} ${unit}`;

    document.getElementById("active-meters").textContent =
        allMeters.length;

    document.getElementById("estimated-charge").textContent =
        "--";

    document.getElementById("utility-rate").textContent =
        "Rate not configured";

    displayReadings();
    displayCharts();
}

// Group consumption by room
function getRoomBreakdown() {
    const currentReadings = getMonthlyReadings();
    const previousMonth = getPreviousMonth();

    const previousReadings = allReadings.filter(reading =>
        reading.reading_date.startsWith(previousMonth)
    );

    const rooms = new Map();

    currentReadings.forEach(reading => {
        const roomId = String(reading.room_id);

        if (!rooms.has(roomId)) {
            rooms.set(roomId, {
                roomId: roomId,
                roomName: reading.room_name,
                consumption: 0,
                previousConsumption: 0,
                hasPrevious: false,
                change: null,
                estimatedCharge: null,
                status: "Normal"
            });
        }

        rooms.get(roomId).consumption +=
            Number(reading.consumption);
    });

    previousReadings.forEach(reading => {
        const roomId = String(reading.room_id);

        if (rooms.has(roomId)) {
            const room = rooms.get(roomId);

            room.previousConsumption +=
                Number(reading.consumption);

            room.hasPrevious = true;
        }
    });

    const records = Array.from(rooms.values());

    const total = records.reduce(
        (sum, room) => sum + room.consumption,
        0
    );

    const average = records.length > 0
        ? total / records.length
        : 0;

    records.forEach(room => {
        if (
            room.hasPrevious &&
            room.previousConsumption > 0
        ) {
            room.change =
                (
                    (room.consumption -
                    room.previousConsumption) /
                    room.previousConsumption
                ) * 100;
        }

        if (
            room.change !== null &&
            room.change > 100
        ) {
            room.status = "Review";

        } else if (room.consumption > average) {
            room.status = "Above average";

        } else {
            room.status = "Normal";
        }
    });

    return records.sort((a, b) =>
        a.roomName.localeCompare(
            b.roomName,
            undefined,
            { numeric: true }
        )
    );
}

// Filter room records
function getFilteredReadings() {
    const search =
        readingSearch.value.trim().toLowerCase();

    return getRoomBreakdown().filter(room => {
        const matchesSearch =
            room.roomName.toLowerCase().includes(search);

        const matchesRoom =
            roomFilter.value === "All" ||
            room.roomId === roomFilter.value;

        return matchesSearch && matchesRoom;
    });
}

// Format consumption
function formatConsumption(value) {
    return `${Number(value).toLocaleString("en-PH", {
        maximumFractionDigits: 2
    })} ${unit}`;
}

// Format percentage change
function formatChange(value) {
    if (value === null) return "—";

    const sign = value > 0 ? "+" : "";

    return `${sign}${value.toFixed(1)}%`;
}

// Room and unit breakdown
function displayReadings() {
    const records = getFilteredReadings();

    readingRecords.replaceChildren();

    document.getElementById("record-count").textContent =
        `${records.length} records shown`;

    exportButton.disabled = records.length === 0;

    const totalPages = Math.max(
        1,
        Math.ceil(records.length / recordsPerPage)
    );

    currentPage = Math.min(
        currentPage,
        totalPages
    );

    const start =
        (currentPage - 1) * recordsPerPage;

    const end = Math.min(
        start + recordsPerPage,
        records.length
    );

    const visibleRecords = records.slice(start, end);

    if (records.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.className = "empty-room-record";
        cell.textContent = "No room consumption records found.";

        row.appendChild(cell);
        readingRecords.appendChild(row);

    } else {
        visibleRecords.forEach(room => {
            const row = document.createElement("tr");

            // Room name
            const roomCell = document.createElement("td");

            const roomContainer =
                document.createElement("div");

            roomContainer.className = "breakdown-room";

            const roomIcon = document.createElement("span");

            roomIcon.className = "breakdown-icon";
            roomIcon.textContent = "UN";

            const roomName = document.createElement("span");

            roomName.textContent = room.roomName;

            roomContainer.appendChild(roomIcon);
            roomContainer.appendChild(roomName);

            roomCell.appendChild(roomContainer);
            row.appendChild(roomCell);

            // Consumption
            const consumptionCell =
                document.createElement("td");

            consumptionCell.textContent =
                formatConsumption(room.consumption);

            row.appendChild(consumptionCell);

            // Percentage change
            const changeCell =
                document.createElement("td");

            changeCell.textContent =
                formatChange(room.change);

            row.appendChild(changeCell);

            // Estimated charge
            const chargeCell =
                document.createElement("td");

            chargeCell.textContent =
                room.estimatedCharge === null
                    ? "—"
                    : Number(room.estimatedCharge)
                        .toLocaleString("en-PH", {
                            style: "currency",
                            currency: "PHP"
                        });

            row.appendChild(chargeCell);

            // Status
            const statusCell =
                document.createElement("td");

            const statusBadge =
                document.createElement("span");

            statusBadge.className =
                "breakdown-status " +
                room.status.toLowerCase()
                    .replace(/\s+/g, "-");

            statusBadge.textContent = room.status;

            statusCell.appendChild(statusBadge);
            row.appendChild(statusCell);

            readingRecords.appendChild(row);
        });
    }

    // Pagination
    paginationInfo.textContent =
        records.length === 0
            ? "Showing 0 records"
            : `Showing ${start + 1}–${end} of ${records.length}`;

    currentPageLabel.textContent = currentPage;

    previousPageButton.disabled =
        currentPage <= 1;

    nextPageButton.disabled =
        currentPage >= totalPages;
}

// Pagination controls
previousPageButton.addEventListener("click", function () {
    if (currentPage > 1) {
        currentPage--;
        displayReadings();
    }
});

nextPageButton.addEventListener("click", function () {
    const totalPages = Math.ceil(
        getFilteredReadings().length / recordsPerPage
    );

    if (currentPage < totalPages) {
        currentPage++;
        displayReadings();
    }
});

// Chart settings
function chartOptions() {
    return {
        responsive: true,
        maintainAspectRatio: false,

        interaction: {
            mode: "index",
            intersect: false
        },

        plugins: {
            legend: {
                display: false
            },

            tooltip: {
                callbacks: {
                    label: function (context) {
                        return formatConsumption(
                            context.parsed.y
                        );
                    }
                }
            }
        },

        scales: {
            x: {
                offset: true,

                ticks: {
                    color: "#a89ba2"
                },

                grid: {
                    display: false
                }
            },

            y: {
                beginAtZero: true,

                ticks: {
                    color: "#a89ba2",
                    maxTicksLimit: 6
                },

                grid: {
                    color: "#352329"
                },

                title: {
                    display: true,
                    text: unit,
                    color: "#a89ba2"
                }
            }
        }
    };
}

// Consumption trend
function displayCharts() {
    if (trendChart) {
        trendChart.destroy();
        trendChart = null;
    }

    const totals = {};

    const readings = trendPeriod === "monthly"
        ? allReadings.filter(reading =>
            reading.reading_date.slice(0, 7) <=
            readingMonth.value
        )
        : getMonthlyReadings();

    readings.forEach(reading => {
        const date = reading.reading_date.slice(0, 10);

        let key;

        if (trendPeriod === "daily") {
            key = date;

        } else if (trendPeriod === "weekly") {
            const day = Number(date.slice(8, 10));

            key = `Week ${Math.ceil(day / 7)}`;

        } else {
            key = date.slice(0, 7);
        }

        totals[key] =
            (totals[key] || 0) +
            Number(reading.consumption);
    });

    const keys = Object.keys(totals).sort();

    const trendCanvas =
        document.getElementById("consumption-trend");

    const trendEmpty =
        document.getElementById("trend-empty");

    const trendDescription =
        document.getElementById("trend-description");

    if (trendDescription) {
        trendDescription.textContent =
            `Consumption by ${trendPeriod} recording period`;
    }

    const chartAvailable =
        typeof Chart !== "undefined";

    trendCanvas.parentElement.hidden =
        !chartAvailable || keys.length === 0;

    trendEmpty.hidden =
        chartAvailable && keys.length > 0;

    if (!chartAvailable) {
        trendEmpty.textContent =
            "Chart library unavailable.";

        return;
    }

    if (keys.length === 0) {
        trendEmpty.textContent =
            "No consumption records available.";

        return;
    }

    const labels = keys.map(key => {
        if (trendPeriod === "weekly") {
            return key;
        }

        const date = new Date(
            trendPeriod === "monthly"
                ? key + "-01T00:00:00Z"
                : key + "T00:00:00Z"
        );

        return date.toLocaleDateString("en-US", {
            month: "short",

            ...(trendPeriod === "daily"
                ? { day: "numeric" }
                : { year: "numeric" }),

            timeZone: "UTC"
        });
    });

    trendChart = new Chart(trendCanvas, {
        type: "line",

        data: {
            labels: labels,

            datasets: [{
                label: `Consumption (${unit})`,

                data: keys.map(key => totals[key]),

                borderColor: chartColor,

                backgroundColor: function (context) {
                    const chart = context.chart;
                    const area = chart.chartArea;

                    if (!area) {
                        return chartColor + "25";
                    }

                    const gradient =
                        chart.ctx.createLinearGradient(
                            0,
                            area.top,
                            0,
                            area.bottom
                        );

                    gradient.addColorStop(
                        0,
                        chartColor + "50"
                    );

                    gradient.addColorStop(
                        1,
                        chartColor + "00"
                    );

                    return gradient;
                },

                fill: true,
                tension: 0,
                pointRadius: keys.length === 1 ? 5 : 0,
                pointHoverRadius: 6,
                borderWidth: 2
            }]
        },

        options: chartOptions()
    });
}

// Trend period selection
document.querySelectorAll(".trend-filters button")
    .forEach(button => {
        button.addEventListener("click", function () {
            document.querySelectorAll(".trend-filters button")
                .forEach(item => {
                    item.classList.remove("active");
                });

            button.classList.add("active");

            trendPeriod = button.dataset.period;

            displayCharts();
        });
    });

// Reporting month
readingMonth.addEventListener("change", function () {
    if (!readingMonth.value) {
        readingMonth.value = getToday().slice(0, 7);
    }

    currentPage = 1;

    displayDashboard();
});

// Search records
readingSearch.addEventListener("input", function () {
    currentPage = 1;

    displayReadings();
});

// Filter rooms
roomFilter.addEventListener("change", function () {
    currentPage = 1;

    displayReadings();
});

// Latest meter reading
function getLatestReading(meterId) {
    return allReadings
        .filter(reading =>
            Number(reading.meter_id) === Number(meterId)
        )
        .sort((a, b) =>
            b.reading_date.localeCompare(a.reading_date)
        )[0];
}

// Open reading form
newReadingButton.addEventListener("click", function () {
    readingForm.reset();

    selectedMeter = null;

    readingError.textContent = "";
    readingWarning.textContent = "";

    previousReading.readOnly = false;

    readingRoom.replaceChildren(
        new Option("Select room", "")
    );

    allMeters.forEach(meter => {
        readingRoom.appendChild(
            new Option(meter.room_name, meter.meter_id)
        );
    });

    readingDate.value = getToday();
    readingDate.max = getToday();
    readingDate.min = "";

    document.getElementById("calculated-consumption").textContent =
        `0.00 ${unit}`;

    saveReadingButton.disabled = true;

    readingModal.showModal();
});

// Select room and meter
readingRoom.addEventListener("change", function () {
    selectedMeter = allMeters.find(meter =>
        String(meter.meter_id) === readingRoom.value
    );

    readingError.textContent = "";
    readingWarning.textContent = "";

    previousReading.value = "";
    previousReading.readOnly = false;
    currentReading.value = "";
    readingDate.min = "";

    if (!selectedMeter) {
        readingMeter.value = "";

        calculateConsumption();

        return;
    }

    readingMeter.value =
        selectedMeter.meter_number;

    const lastReading =
        getLatestReading(selectedMeter.meter_id);

    if (lastReading) {
        previousReading.value =
            lastReading.current_reading;

        previousReading.readOnly = true;

        const nextDate = new Date(
            lastReading.reading_date.slice(0, 10) +
            "T00:00:00Z"
        );

        nextDate.setUTCDate(
            nextDate.getUTCDate() + 1
        );

        readingDate.min =
            nextDate.toISOString().slice(0, 10);
    }

    calculateConsumption();
});

// Calculate consumption
function calculateConsumption() {
    readingWarning.textContent = "";

    const previous = Number(previousReading.value);
    const current = Number(currentReading.value);

    const valid =
        selectedMeter &&
        previousReading.value !== "" &&
        currentReading.value !== "" &&
        previousReading.validity.valid &&
        currentReading.validity.valid &&
        readingDate.value !== "" &&
        readingDate.validity.valid &&
        Number.isFinite(previous) &&
        Number.isFinite(current) &&
        previous >= 0 &&
        current >= previous;

    saveReadingButton.disabled =
        !valid || savingReading;

    if (!valid) {
        document.getElementById("calculated-consumption").textContent =
            `0.00 ${unit}`;

        if (
            currentReading.value !== "" &&
            previousReading.value !== "" &&
            current < previous
        ) {
            readingWarning.textContent =
                "Current reading cannot be lower than previous reading.";

        } else if (
            selectedMeter &&
            readingDate.value &&
            !readingDate.validity.valid
        ) {
            readingWarning.textContent =
                "Please select a valid reading date.";
        }

        return;
    }

    const consumption = current - previous;

    document.getElementById("calculated-consumption").textContent =
        `${consumption.toFixed(2)} ${unit}`;

    const lastReading =
        getLatestReading(selectedMeter.meter_id);

    if (
        lastReading &&
        Number(lastReading.consumption) > 0 &&
        consumption > Number(lastReading.consumption) * 2
    ) {
        readingWarning.textContent =
            "Unusually high consumption. Please verify the meter reading.";
    }
}

previousReading.addEventListener(
    "input",
    calculateConsumption
);

currentReading.addEventListener(
    "input",
    calculateConsumption
);

readingDate.addEventListener(
    "change",
    calculateConsumption
);

// Close reading form
function closeReadingModal() {
    if (savingReading) return;

    readingModal.close();
    readingForm.reset();

    selectedMeter = null;

    readingError.textContent = "";
    readingWarning.textContent = "";
}

document.getElementById("close-reading-modal")
    .addEventListener("click", closeReadingModal);

document.getElementById("cancel-reading")
    .addEventListener("click", closeReadingModal);

readingModal.addEventListener("cancel", function (event) {
    if (savingReading) {
        event.preventDefault();
    }
});

// Save reading
readingForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (
        savingReading ||
        !selectedMeter ||
        !currentProperty
    ) {
        return;
    }

    readingError.textContent = "";

    if (!readingForm.reportValidity()) return;

    calculateConsumption();

    if (saveReadingButton.disabled) return;

    if (
        readingWarning.textContent &&
        !window.confirm(
            "Please confirm that the reading is correct."
        )
    ) {
        return;
    }

    savingReading = true;

    saveReadingButton.disabled = true;
    saveReadingButton.textContent = "Saving...";

    const savedMonth =
        readingDate.value.slice(0, 7);

    try {
        const response = await fetch(
            `/api/properties/${currentProperty.property_id}/readings`,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    meterId: selectedMeter.meter_id,
                    previousReading: previousReading.value,
                    currentReading: currentReading.value,
                    readingDate: readingDate.value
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
            readingError.textContent =
                result.message || "Unable to save reading.";

            return;
        }

        readingModal.close();
        readingForm.reset();

        selectedMeter = null;

        readingMonth.value = savedMonth;
        readingSearch.value = "";
        roomFilter.value = "All";

        currentPage = 1;

        const loaded = await loadUtilities();

        if (loaded) {
            showMessage(
                `Reading saved successfully! Consumption: ${result.consumption} ${unit}`
            );
        } else {
            newReadingButton.disabled = true;
            exportButton.disabled = true;

            showMessage(
                "Reading saved. Refresh the page to see the record.",
                "#eab308"
            );
        }

    } catch (error) {
        readingError.textContent =
            "Unable to confirm the request. Refresh before trying again.";

    } finally {
        savingReading = false;

        saveReadingButton.innerHTML =
            '<i class="fa-solid fa-check"></i> Save record';

        calculateConsumption();
    }
});

// CSV format
function csvValue(value) {
    let text = String(value ?? "");

    if (
        typeof value === "string" &&
        (
            /^\s*[=+\-@]/.test(text) ||
            /^[\t\r\n]/.test(text)
        )
    ) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

// Export room breakdown
exportButton.addEventListener("click", function () {
    const rows = [[
        "Room / Unit",
        `Consumption (${unit})`,
        "Change (%)",
        "Estimated charge (PHP)",
        "Status"
    ]];

    getFilteredReadings().forEach(room => {
        rows.push([
            room.roomName,
            Number(room.consumption.toFixed(2)),
            room.change === null
                ? ""
                : Number(room.change.toFixed(1)),
            room.estimatedCharge === null
                ? ""
                : room.estimatedCharge,
            room.status
        ]);
    });

    const csv = rows.map(row =>
        row.map(csvValue).join(",")
    ).join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csv],
        {
            type: "text/csv;charset=utf-8;"
        }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;

    link.download =
        `${utilityType.toLowerCase()}-breakdown-${readingMonth.value}.csv`;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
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
document.getElementById("payments-link").href =
    "payments.html?id=" +
    new URLSearchParams(window.location.search).get("id");
// Disputes Navigation
document.getElementById("disputes-link").href =
    "disputes.html?id=" +
    new URLSearchParams(window.location.search).get("id");
loadUtilities();