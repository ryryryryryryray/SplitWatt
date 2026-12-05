// Mobile Sidebar
const menuButton = document.getElementById("menu-button");
const sidebar = document.querySelector(".sidebar");

menuButton.addEventListener("click", function() {
    sidebar.classList.toggle("open");
});

document.addEventListener("click", function(event) {
    if (!sidebar.contains(event.target) && !menuButton.contains(event.target)) {
        sidebar.classList.remove("open");
    }
});

// Reading Elements
const readingForm = document.getElementById("reading-form");
const previousReading = document.getElementById("previous-reading");
const currentReading = document.getElementById("current-reading");
const utilityType = document.getElementById("utility-type");
const consumptionResult = document.getElementById("consumption-result");
const consumptionFormula = document.getElementById("consumption-formula");
const consumptionIcon = document.getElementById("consumption-icon");
const readingError = document.getElementById("reading-error");
const readingDate = document.getElementById("reading-date");
const readingList = document.getElementById("reading-list");
const readingCount = document.getElementById("reading-count");
const searchReadings = document.getElementById("search-readings");
const filterUtility = document.getElementById("filter-utility");
const noReadings = document.getElementById("no-readings");

// Default Reading Date
const today = new Date();
const year = today.getFullYear();
const month = String(today.getMonth() + 1).padStart(2, "0");
const day = String(today.getDate()).padStart(2, "0");

readingDate.value = `${year}-${month}-${day}`;

// Calculate Consumption
function calculateConsumption() {
    const previous = Number(previousReading.value);
    const current = Number(currentReading.value);
    const consumption = Number((current - previous).toFixed(3));
    const unit = utilityType.value === "Electricity" ? "kWh" : "m³";

    consumptionFormula.textContent = `${current} − ${previous}`;

    if (utilityType.value === "Electricity") {
        consumptionIcon.className = "fa-solid fa-bolt";
    } else {
        consumptionIcon.className = "fa-solid fa-droplet";
    }

    if (previousReading.value === "" || currentReading.value === "") {
        consumptionResult.textContent = "—";
        readingError.textContent = "";
        return null;
    }

    if (current < previous) {
        consumptionResult.textContent = "Invalid reading";
        readingError.textContent = "Current reading cannot be lower than previous reading.";
        return null;
    }

    if (previous < 0 || current < 0) {
        consumptionResult.textContent = "Invalid reading";
        readingError.textContent = "Readings cannot be negative.";
        return null;
    }

    readingError.textContent = "";
    consumptionResult.textContent = `${consumption} ${unit}`;

    return consumption;
}

previousReading.addEventListener("input", calculateConsumption);
currentReading.addEventListener("input", calculateConsumption);
utilityType.addEventListener("change", calculateConsumption);

// Property and Room Selection
const readingProperty = document.getElementById("reading-property");
const readingRoom = document.getElementById("reading-room");
const meterNumber = document.getElementById("meter-number");

const propertyRooms = {
    "Maple House": ["Room 3B", "Room 1A", "Room 2A"],
    "Cedar Residences": ["Unit 2A", "Unit 1A", "Unit 3A"]
};

readingProperty.addEventListener("change", function() {
    readingRoom.innerHTML = "";

    propertyRooms[readingProperty.value].forEach(function(room) {
        const option = document.createElement("option");
        option.textContent = room;
        readingRoom.appendChild(option);
    });

    meterNumber.value = "";
    previousReading.value = "";
    currentReading.value = "";
    calculateConsumption();
});

readingRoom.addEventListener("change", function() {
    meterNumber.value = "";
    previousReading.value = "";
    currentReading.value = "";
    calculateConsumption();
});

utilityType.addEventListener("change", function() {
    meterNumber.value = "";
    previousReading.value = "";
    currentReading.value = "";
    calculateConsumption();
});

// Search and Filter
function filterReadings() {
    const search = searchReadings.value.toLowerCase().trim();
    const utility = filterUtility.value;
    const rows = readingList.querySelectorAll("tr");
    let visibleCount = 0;

    rows.forEach(function(row) {
        const matchesSearch = row.textContent.toLowerCase().includes(search);
        const rowUtility = row.cells[2].textContent.trim();
        const matchesUtility = utility === "All" || rowUtility === utility;

        row.hidden = !(matchesSearch && matchesUtility);

        if (!row.hidden) {
            visibleCount++;
        }
    });

    readingCount.textContent = `${visibleCount} recorded readings`;
    noReadings.hidden = visibleCount !== 0;
}

searchReadings.addEventListener("input", filterReadings);
filterUtility.addEventListener("change", filterReadings);

// Add Reading
readingForm.addEventListener("submit", function(event) {
    event.preventDefault();

    const consumption = calculateConsumption();

    if (consumption === null) {
        return;
    }

    const property = readingProperty.value;
    const room = readingRoom.value;
    const utility = utilityType.value;
    const previous = previousReading.value;
    const current = currentReading.value;
    const unit = utility === "Electricity" ? "kWh" : "m³";

    if (meterNumber.value.trim() === "") {
        readingError.textContent = "Please enter a meter number.";
        return;
    }

    const date = new Date(readingDate.value + "T00:00:00");
    const formattedDate = date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });

    const row = document.createElement("tr");

    row.innerHTML = `
        <td>${formattedDate}</td>
        <td>
            <strong>${property}</strong>
            <small>${room}</small>
        </td>
        <td>${utility}</td>
        <td>${previous} → ${current}</td>
        <td><strong>${consumption} ${unit}</strong></td>
    `;

    readingList.prepend(row);

    searchReadings.value = "";
    filterUtility.value = "All";
    filterReadings();

    previousReading.value = current;
    currentReading.value = "";
    document.getElementById("reading-photo").value = "";

    calculateConsumption();

    alert("Reading added successfully for this session.");
});

calculateConsumption();