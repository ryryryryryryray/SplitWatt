// Analytics Elements
const analyticsContent = document.getElementById("analytics-content");
const dashboardMessage = document.getElementById("dashboard-message");
const utilityFilter = document.getElementById("utility-filter");
const analyticsMonth = document.getElementById("analytics-month");
const reportModal = document.getElementById("report-modal");
const reportForm = document.getElementById("report-form");

let currentProperty = null;
let currentRole = "";
let analyticsData = null;
let utilityChart = null;
let allReports = [];
let currentPage = 1;
let generatingReport = false;
const recordsPerPage = 5;

// Format Currency
function formatCurrency(amount) {
    return new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP"
    }).format(Number(amount));
}

// Format Number
function formatNumber(value) {
    return Number(value).toLocaleString("en-PH", {
        maximumFractionDigits: 2
    });
}

// Get Current Month
function getCurrentMonth() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit"
    }).formatToParts(new Date());

    const year = parts.find(part => part.type === "year").value;
    const month = parts.find(part => part.type === "month").value;

    return year + "-" + month;
}

// Display Message
function showMessage(message, color = "#ed3156") {
    dashboardMessage.textContent = message;
    dashboardMessage.style.color = color;
}

// API Request
async function requestAPI(url, options = {}) {
    const response = await fetch(url, options);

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

// Connect Navigation Link
function connectLink(id, page) {
    const link = document.getElementById(id);

    if (!link || !currentProperty) {
        return;
    }

    link.href = page + "?id=" + currentProperty.property_id;
    link.removeAttribute("data-unavailable");
}

// Unavailable Navigation
function disableLink(id) {
    const link = document.getElementById(id);

    if (link) {
        link.href = "#";
        link.setAttribute("data-unavailable", "");
    }
}

// Role-Based Navigation
function setupNavigation() {
    const isAdmin = currentRole === "Manager";

    connectLink(
        "home-link",
        isAdmin ? "admin-dashboard.html" : "user-dashboard.html"
    );

    connectLink(
        "billing-link",
        isAdmin ? "billing.html" : "tenant-billing.html"
    );

    connectLink("payments-link", "payments.html");
    connectLink("disputes-link", "disputes.html");
    connectLink("reports-link", "analytics.html");

    document.getElementById("members-link").hidden = !isAdmin;

    const announcementLink = document.getElementById("announcements-link");

    if (announcementLink) {
        announcementLink.hidden = false;
        announcementLink.style.display = "";
        connectLink("announcements-link", "announcements.html");
    }

    if (isAdmin) {
        connectLink("electricity-link", "electricity.html");
        connectLink("water-link", "water.html");
        connectLink("rooms-link", "rooms.html");
        connectLink("members-link", "members.html");
    } else {
        connectLink("electricity-link", "tenant-electricity.html");
        connectLink("water-link", "tenant-water.html");
        connectLink("rooms-link", "user-dashboard.html");

        document.getElementById("rooms-link").href =
            "user-dashboard.html?id=" +
            currentProperty.property_id + "#my-room";

        // Admin-Only Reports
        const adminOnlyOptions = [
            "occupancy-option",
            "dispute-option",
            "activity-option"
        ];

        adminOnlyOptions.forEach(function (id) {
            const option = document.getElementById(id);

            if (option) {
                option.hidden = true;
                option.disabled = true;
            }
        });

        document.getElementById("occupancy-filter").hidden = true;
        document.getElementById("occupancy-filter").disabled = true;

        document.getElementById("analytics-description").textContent =
            "Review your personal utility consumption, bills, and payment trends.";

        document.getElementById("collection-label").textContent =
            "Personal payment rate";

        document.getElementById("electricity-description").textContent =
            "Monthly average for your room";

        document.getElementById("water-description").textContent =
            "Monthly average for your room";
    }
}

// Load Analytics Page
async function loadAnalyticsPage() {
    try {
        currentProperty = await loadPropertySwitcher();

        if (!currentProperty) {
            throw new Error("Property not found.");
        }

        const propertyId = currentProperty.property_id;

        const [user, data] = await Promise.all([
            requestAPI("/api/user"),
            requestAPI("/api/properties/" + propertyId + "/analytics?month=" + analyticsMonth.value)
        ]);

        analyticsData = data;
        currentRole = data.role;

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        const fullName = user.fullName ||
            user.full_name ||
            user.user?.fullName ||
            user.user?.full_name ||
            "User";

        document.getElementById("user-avatar").textContent =
            fullName
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(name => name.charAt(0))
                .join("")
                .toUpperCase();

        setupNavigation();

        analyticsContent.hidden = false;
        analyticsMonth.disabled = false;

        displaySummary();
        displayUtilityChart();

        document.getElementById("export-report").disabled = false;

        await loadReports();

        document.getElementById("new-report").disabled = false;

        showMessage("");

    } catch (error) {
        showMessage(error.message);
    }
}

// Display Summary Cards
function displaySummary() {
    const summary = analyticsData.summary;

    document.getElementById("collection-rate").textContent =
        Number(summary.totalBilled) > 0
            ? formatNumber(summary.collectionRate) + "%"
            : "N/A";

    document.getElementById("average-electricity").textContent =
        summary.averageElectricity == null
            ? "N/A"
            : formatNumber(summary.averageElectricity) + " kWh";

    document.getElementById("average-water").textContent =
        summary.averageWater == null
            ? "N/A"
            : formatNumber(summary.averageWater) + " m³";

    document.getElementById("collection-description").textContent =
        formatCurrency(summary.totalPaid) +
        " of " +
        formatCurrency(summary.totalBilled) +
        " paid";
}

// Get Last Six Months
function getLastSixMonths() {
    const [year, month] = getCurrentMonth()
        .split("-")
        .map(Number);

    const months = [];

    for (let i = 5; i >= 0; i--) {
        const date = new Date(
            Date.UTC(year, month - 1 - i, 1)
        );

        const monthKey =
            date.getUTCFullYear() + "-" +
            String(date.getUTCMonth() + 1).padStart(2, "0");

        const label = date.toLocaleDateString("en-US", {
            month: "short",
            timeZone: "UTC"
        });

        months.push({
            key: monthKey,
            label: label
        });
    }

    return months;
}

// Display Utility Cost Chart
function displayUtilityChart() {
    if (!analyticsData) {
        return;
    }

    const months = getLastSixMonths();
    const selectedUtility = utilityFilter.value;
    const trend = analyticsData.utilityTrend || [];

    const filteredTrend = trend.filter(record => {
        const matchesUtility =
            selectedUtility === "All" ||
            record.utility_type === selectedUtility;

        const matchesMonth = months.some(month => {
            return month.key === record.month;
        });

        return matchesUtility && matchesMonth;
    });

    const chartValues = months.map(month => {
        const records = filteredTrend.filter(record => {
            return record.month === month.key;
        });

        return records.reduce((total, record) => {
            return total + Number(record.total_cost);
        }, 0);
    });

    const chartCanvas = document.getElementById("utility-cost-chart");
    const chartEmpty = document.getElementById("chart-empty");

    chartEmpty.textContent = "No published utility bills available.";
    chartEmpty.hidden = filteredTrend.length > 0;

    if (utilityChart) {
        utilityChart.destroy();
        utilityChart = null;
    }

    if (typeof Chart === "undefined") {
        chartEmpty.hidden = false;
        chartEmpty.textContent = "Unable to load Chart.js.";
        return;
    }

    const context = chartCanvas.getContext("2d");

    const gradient = context.createLinearGradient(0, 0, 0, 260);

    if (selectedUtility === "Water") {
        gradient.addColorStop(0, "#60a5fa");
        gradient.addColorStop(1, "#1d4ed8");
    } else {
        gradient.addColorStop(0, "#fb7185");
        gradient.addColorStop(1, "#be123c");
    }

    utilityChart = new Chart(context, {
        type: "bar",

        data: {
            labels: months.map(month => month.label),

            datasets: [{
                label: "Utility cost",
                data: chartValues,
                backgroundColor: gradient,
                borderRadius: 6,
                borderSkipped: false,
                maxBarThickness: 45
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            plugins: {
                legend: {
                    display: false
                },

                tooltip: {
                    callbacks: {
                        label: function (context) {
                            return formatCurrency(context.raw);
                        }
                    }
                }
            },

            scales: {
                x: {
                    ticks: {
                        color: "#a89ba2"
                    },

                    grid: {
                        display: false
                    },

                    border: {
                        display: false
                    }
                },

                y: {
                    beginAtZero: true,

                    ticks: {
                        color: "#a89ba2",

                        callback: function (value) {
                            return "₱" + formatNumber(value);
                        }
                    },

                    grid: {
                        color: "rgba(255,255,255,0.05)"
                    },

                    border: {
                        display: false
                    }
                }
            }
        }
    });
}

// Utility Filter
utilityFilter.addEventListener("change", displayUtilityChart);

// Escape HTML
function escapeReportHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Escape CSV Values
function escapeCSV(value) {
    let text = String(value ?? "");

    if (
        /^[\s]*[=+\-@]/.test(text) ||
        /^[\t\r\n]/.test(text)
    ) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

// Download CSV
function downloadCSV(filename, rows) {
    const csv = rows.map(row => {
        return row.map(escapeCSV).join(",");
    }).join("\r\n");

    const blob = new Blob(
        ["\uFEFF" + csv],
        { type: "text/csv;charset=utf-8;" }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
}

// Export Analytics Summary
document.getElementById("export-report")
    .addEventListener("click", function () {

        if (!analyticsData) {
            return;
        }

        const summary = analyticsData.summary;

        const rows = [
            ["SplitWatt Analytics Summary"],
            ["Property", currentProperty.property_name],
            ["Role", currentRole],

            ["Generated", new Date().toLocaleString("en-PH", {
                timeZone: "Asia/Manila"
            })],

            [],
            ["Metric", "Value"],
            ["Total billed (PHP)", summary.totalBilled],
            ["Total paid (PHP)", summary.totalPaid],
            ["Outstanding (PHP)", summary.outstanding],

            ["Collection rate (%)",
                Number(summary.totalBilled) > 0
                    ? summary.collectionRate
                    : "N/A"
            ],

            ["Average electricity (kWh)", summary.averageElectricity],
            ["Average water (m3)", summary.averageWater],

            [],
            ["Month", "Utility", "Total cost (PHP)"]
        ];

        (analyticsData.utilityTrend || []).forEach(record => {
            rows.push([
                record.month,
                record.utility_type,
                record.total_cost
            ]);
        });

        downloadCSV(
            "SplitWatt-Analytics-" + analyticsMonth.value + ".csv",
            rows
        );
    });

// Load Saved Reports
async function loadReports() {
    const data = await requestAPI(
        "/api/properties/" +
        currentProperty.property_id +
        "/reports"
    );

    allReports = data.records || [];

    displayReports();
}

// Format Reporting Period
function formatReportPeriod(period) {
    const [year, month] = period.split("-").map(Number);

    const date = new Date(year, month - 1, 1);

    return date.toLocaleDateString("en-US", {
        month: "long",
        year: "numeric"
    });
}

// Filter Reports
function getFilteredReports() {
    const search = document.getElementById("report-search")
        .value.trim().toLowerCase();

    const filter = document.getElementById("report-filter").value;

    return allReports.filter(report => {
        const searchableText = [
            report.report_type,
            report.report_period,
            formatReportPeriod(report.report_period),
            report.generated_date,
            report.file_format,
            report.status
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(search);

        const matchesFilter =
            filter === "All" ||
            report.report_type === filter;

        return matchesSearch && matchesFilter;
    });
}

// Display Report Records
function displayReports() {
    const records = getFilteredReports();

    const tableBody = document.getElementById("report-records");

    const totalPages = Math.max(
        1,
        Math.ceil(records.length / recordsPerPage)
    );

    currentPage = Math.max(
        1,
        Math.min(currentPage, totalPages)
    );

    const start = (currentPage - 1) * recordsPerPage;

    const visibleRecords = records.slice(
        start,
        start + recordsPerPage
    );

    tableBody.innerHTML = "";

    if (visibleRecords.length === 0) {
        const message = allReports.length === 0
            ? "No reports generated yet."
            : "No matching reports found.";

        tableBody.innerHTML = `
            <tr>
                <td colspan="6">${message}</td>
            </tr>
        `;
    }

    visibleRecords.forEach(report => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>
                <i class="fa-solid fa-file-lines"></i>
                ${escapeReportHTML(report.report_type)}
            </td>

            <td>
                ${escapeReportHTML(
            formatReportPeriod(report.report_period)
        )}
            </td>

            <td>
                ${escapeReportHTML(report.generated_date)}
            </td>

            <td>
                ${escapeReportHTML(report.file_format)}
            </td>

            <td>
                <span class="report-status">
                    ${escapeReportHTML(report.status)}
                </span>
            </td>

            <td>
                <button
                    type="button"
                    class="btn-secondary report-download"
                >
                    <i class="fa-solid fa-download"></i>
                    Download
                </button>
            </td>
        `;

        const downloadButton = row.querySelector(".report-download");

        downloadButton.addEventListener("click", async function () {
            downloadButton.disabled = true;

            try {
                await downloadSavedReport(report.report_id);

                showMessage("");

            } catch (error) {
                showMessage(error.message);

            } finally {
                downloadButton.disabled = false;
            }
        });

        tableBody.appendChild(row);
    });

    document.getElementById("record-count").textContent =
        records.length +
        (records.length === 1 ? " record shown" : " records shown");

    document.getElementById("pagination-info").textContent =
        records.length === 0
            ? "Showing 0 records"
            : "Showing " +
            (start + 1) +
            " - " +
            Math.min(start + recordsPerPage, records.length) +
            " of " +
            records.length;

    document.getElementById("current-page").textContent =
        currentPage;

    document.getElementById("previous-page").disabled =
        currentPage <= 1;

    document.getElementById("next-page").disabled =
        currentPage >= totalPages;
}

// Download Saved Report
async function downloadSavedReport(reportId) {
    const report = await requestAPI(
        "/api/properties/" +
        currentProperty.property_id +
        "/reports/" +
        reportId
    );

    const rows = [
        ["SplitWatt " + report.reportType],
        ["Property", currentProperty.property_name],
        ["Period", report.reportPeriod],
        ["Generated", report.data.generatedAt],
        [],
        report.data.headers,
        ...report.data.records
    ];

    const filename =
        "SplitWatt-" +
        report.reportType.replace(/\s+/g, "-") +
        "-" +
        report.reportPeriod +
        "-" +
        report.reportId +
        ".csv";

    downloadCSV(filename, rows);
}

// Report Search
document.getElementById("report-search")
    .addEventListener("input", function () {
        currentPage = 1;
        displayReports();
    });

// Report Filter
document.getElementById("report-filter")
    .addEventListener("change", function () {
        currentPage = 1;
        displayReports();
    });

// Previous Page
document.getElementById("previous-page")
    .addEventListener("click", function () {
        if (currentPage > 1) {
            currentPage--;
            displayReports();
        }
    });

// Next Page
document.getElementById("next-page")
    .addEventListener("click", function () {
        const totalPages = Math.ceil(
            getFilteredReports().length / recordsPerPage
        );

        if (currentPage < totalPages) {
            currentPage++;
            displayReports();
        }
    });

// Set Reporting Period
document.getElementById("report-month").value =
    getCurrentMonth();

document.getElementById("report-month").max =
    getCurrentMonth();

// Open Report Modal
document.getElementById("new-report")
    .addEventListener("click", function () {
        reportForm.reset();

        document.getElementById("report-month").value =
            getCurrentMonth();

        document.getElementById("report-month").max =
            getCurrentMonth();

        document.getElementById("report-error").textContent = "";

        reportModal.showModal();
    });

// Close Report Modal
document.getElementById("close-report-modal")
    .addEventListener("click", function () {
        if (!generatingReport) {
            reportModal.close();
        }
    });

// Cancel Report
document.getElementById("cancel-report")
    .addEventListener("click", function () {
        if (!generatingReport) {
            reportModal.close();
        }
    });

// Prevent Closing During Generation
reportModal.addEventListener("cancel", function (event) {
    if (generatingReport) {
        event.preventDefault();
    }
});

// Generate Report
reportForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (generatingReport || !currentProperty) {
        return;
    }

    const reportType = document.getElementById("report-type").value;
    const reportPeriod = document.getElementById("report-month").value;
    const reportError = document.getElementById("report-error");
    const generateButton = document.getElementById("generate-report");

    reportError.textContent = "";

    if (!reportType || !reportPeriod) {
        reportError.textContent = "Please complete all fields.";
        return;
    }

    if (reportPeriod > getCurrentMonth()) {
        reportError.textContent =
            "Future reporting periods are not allowed.";
        return;
    }

    if (
        reportType === "Occupancy summary" &&
        currentRole !== "Manager"
    ) {
        reportError.textContent =
            "Only managers can generate occupancy reports.";
        return;
    }

    if (
        reportType === "Occupancy summary" &&
        reportPeriod !== getCurrentMonth()
    ) {
        reportError.textContent =
            "Occupancy reports are only available for the current month.";
        return;
    }

    generatingReport = true;
    generateButton.disabled = true;
    generateButton.textContent = "Generating...";

    document.getElementById("cancel-report").disabled = true;
    document.getElementById("close-report-modal").disabled = true;

    try {
        const data = await requestAPI(
            "/api/properties/" +
            currentProperty.property_id +
            "/reports",
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    reportType: reportType,
                    reportPeriod: reportPeriod
                })
            }
        );

        reportModal.close();
        reportForm.reset();

        document.getElementById("report-month").value =
            getCurrentMonth();

        document.getElementById("report-search").value = "";
        document.getElementById("report-filter").value = "All";

        currentPage = 1;

        try {
            await loadReports();

            showMessage(
                data.message +
                " " +
                data.recordCount +
                " data record(s) included.",
                "#4ade80"
            );

        } catch (error) {
            showMessage(
                "Report saved, but the records could not be refreshed. Reload the page."
            );
        }

    } catch (error) {
        reportError.textContent = error.message;

    } finally {
        generatingReport = false;
        generateButton.disabled = false;

        document.getElementById("cancel-report").disabled = false;
        document.getElementById("close-report-modal").disabled = false;

        generateButton.innerHTML =
            '<i class="fa-solid fa-file-export"></i> Generate report';
    }
});

// Unavailable Features
document.querySelector(".navigation")
    .addEventListener("click", function (event) {
        const link = event.target.closest("a[data-unavailable]");

        if (link) {
            event.preventDefault();

            showMessage("This feature is not available yet.");
        }
    });

// Mobile Sidebar
document.getElementById("menu-button")
    .addEventListener("click", function () {
        document.querySelector(".sidebar")
            .classList.toggle("open");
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
            showMessage(error.message);
        }
    });

// Initialize Analytics Month
analyticsMonth.value = getCurrentMonth();
analyticsMonth.max = getCurrentMonth();

// Change Analytics Month
analyticsMonth.addEventListener("change", async function () {
    if (!currentProperty || !analyticsMonth.value) {
        return;
    }

    analyticsMonth.disabled = true;

    try {
        analyticsData = await requestAPI(
            "/api/properties/" +
            currentProperty.property_id +
            "/analytics?month=" +
            analyticsMonth.value
        );

        displaySummary();
        displayUtilityChart();
        showMessage("");

    } catch (error) {
        showMessage(error.message);

    } finally {
        analyticsMonth.disabled = false;
    }
});

// Initialize Analytics
loadAnalyticsPage();