
const propertyId = new URLSearchParams(window.location.search).get("id");

let currentProperty;
let allBills = [];
let selectedBill = null;
let currentPage = 1;

const recordsPerPage = 5;
const billingMonth = document.getElementById("billing-month");
const detailsModal = document.getElementById("bill-details-modal");

// Formatting
function getToday() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(new Date());
}

function formatMoney(amount) {
    return Number(amount || 0).toLocaleString("en-PH", {
        style: "currency",
        currency: "PHP"
    });
}

function formatNumber(value) {
    return Number(value || 0).toLocaleString("en-PH", {
        maximumFractionDigits: 2
    });
}

function formatDate(value) {
    return new Date(String(value).slice(0, 10) + "T00:00:00")
        .toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
}

function escapeHTML(value) {
    const div = document.createElement("div");
    div.textContent = value ?? "";
    return div.innerHTML;
}

function showMessage(message, color = "#4ade80") {
    const element = document.getElementById("dashboard-message");

    element.textContent = message;
    element.style.color = color;
}

// API Requests
async function billingRequest(url, method = "GET") {
    const response = await fetch(url, { method });

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Please log in again.");
    }

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message || "Request failed.");
    }

    return result;
}

// Initialize Billing
async function loadBillingPage() {
    try {
        currentProperty = await loadPropertySwitcher();

        if (!currentProperty || currentProperty.role !== "Tenant") {
            window.location.href = "properties.html";
            return;
        }

        document.getElementById("tenant-home-link").href =
            "user-dashboard.html?id=" + propertyId;

        document.getElementById("tenant-billing-link").href =
            "tenant-billing.html?id=" + propertyId;

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        const user = await billingRequest("/api/user");
        const userInfo = user.user || user;

        const fullName =
            userInfo.fullName || userInfo.full_name || "Tenant";

        document.getElementById("tenant-avatar").textContent =
            fullName.split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map(name => name[0])
                .join("")
                .toUpperCase();

        billingMonth.value = getToday().slice(0, 7);

        await loadBills();

        document.getElementById("billing-content").hidden = false;

    } catch (error) {
        showMessage(error.message, "#f87171");
        console.error(error);
    }
}

// Load Tenant Bills
async function loadBills() {
    const result = await billingRequest(
        `/api/properties/${propertyId}/my-bills`
    );

    allBills = result.records || [];

    displaySummary();
    displayRecords();
}

// Monthly Bills
function getMonthlyBills() {
    return allBills.filter(bill =>
        String(bill.billing_end).slice(0, 7) === billingMonth.value
    );
}

// Billing Summary
function displaySummary() {
    const bills = getMonthlyBills();

    const total = bills.reduce((sum, bill) =>
        sum + Number(bill.total_charge), 0
    );

    const paid = bills
        .filter(bill => bill.payment_status === "Paid")
        .reduce((sum, bill) =>
            sum + Number(bill.total_charge), 0
        );

    const outstanding = bills
        .filter(bill => bill.payment_status === "Unpaid")
        .reduce((sum, bill) =>
            sum + Number(bill.total_charge), 0
        );

    document.getElementById("total-bills").textContent =
        formatMoney(total);

    document.getElementById("paid-bills").textContent =
        formatMoney(paid);

    document.getElementById("outstanding-bills").textContent =
        formatMoney(outstanding);

    if (billingMonth.value) {
        const month = new Date(billingMonth.value + "-01T00:00:00");

        document.getElementById("billing-period-label").textContent =
            month.toLocaleDateString("en-PH", {
                month: "long",
                year: "numeric"
            }).toUpperCase();
    }
}

// Search and Filters
function getFilteredBills() {
    const search = document.getElementById("billing-search")
        .value.toLowerCase().trim();

    const utility = document.getElementById("utility-filter").value;
    const status = document.getElementById("status-filter").value;

    return getMonthlyBills().filter(bill => {
        const text = [
            bill.bill_reference,
            bill.room_name,
            bill.utility_type
        ].join(" ").toLowerCase();

        const matchesSearch = text.includes(search);

        const matchesUtility =
            utility === "All" || bill.utility_type === utility;

        const matchesStatus =
            status === "All" || bill.payment_status === status;

        return matchesSearch && matchesUtility && matchesStatus;
    });
}

// Display Billing Records
function displayRecords() {
    const records = getFilteredBills();
    const tbody = document.getElementById("billing-records");

    const totalPages = Math.max(
        1,
        Math.ceil(records.length / recordsPerPage)
    );

    currentPage = Math.min(currentPage, totalPages);

    const start = (currentPage - 1) * recordsPerPage;
    const visibleRecords = records.slice(
        start,
        start + recordsPerPage
    );

    tbody.innerHTML = "";

    if (visibleRecords.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-room-record">
                    No published bills available.
                </td>
            </tr>
        `;
    }

    visibleRecords.forEach(bill => {
        const row = document.createElement("tr");

        const statusClass =
            bill.payment_status === "Paid" ? "paid" : "unpaid";

        row.innerHTML = `
            <td>${escapeHTML(bill.bill_reference)}</td>
            <td>${escapeHTML(bill.room_name)}</td>
            <td>${escapeHTML(bill.utility_type)}</td>
            <td>${formatMoney(bill.total_charge)}</td>
            <td>${formatDate(bill.due_date)}</td>
            <td>
                <span class="billing-status ${statusClass}">
                    ${escapeHTML(bill.payment_status)}
                </span>
            </td>
            <td>
                <button class="bill-view-button" type="button">
                    View
                </button>
            </td>
        `;

        row.querySelector("button").addEventListener("click", () => {
            openBillDetails(bill);
        });

        tbody.appendChild(row);
    });

    document.getElementById("record-count").textContent =
        records.length + " records shown";

    document.getElementById("pagination-info").textContent =
        records.length
            ? `Showing ${start + 1}-${start + visibleRecords.length} of ${records.length}`
            : "Showing 0 records";

    document.getElementById("current-page").textContent =
        currentPage;

    document.getElementById("previous-page").disabled =
        currentPage === 1;

    document.getElementById("next-page").disabled =
        currentPage >= totalPages;
}

// Pagination
document.getElementById("previous-page").addEventListener("click", () => {
    if (currentPage > 1) {
        currentPage--;
        displayRecords();
    }
});

document.getElementById("next-page").addEventListener("click", () => {
    currentPage++;
    displayRecords();
});

billingMonth.addEventListener("change", () => {
    currentPage = 1;
    displaySummary();
    displayRecords();
});

document.getElementById("billing-search").addEventListener("input", () => {
    currentPage = 1;
    displayRecords();
});

["utility-filter", "status-filter"].forEach(id => {
    document.getElementById(id).addEventListener("change", () => {
        currentPage = 1;
        displayRecords();
    });
});

// Bill Details
function openBillDetails(bill) {
    selectedBill = bill;

    const unit = bill.utility_type === "Water" ? "m³" : "kWh";

    const statusClass =
        bill.payment_status === "Paid" ? "paid" : "unpaid";

    document.getElementById("bill-details-content").innerHTML = `
        <div class="tenant-bill-heading">
            <p>${escapeHTML(bill.utility_type)} Bill</p>
            <h2>${formatMoney(bill.total_charge)}</h2>

            <span class="billing-status ${statusClass}">
                ${escapeHTML(bill.payment_status)}
            </span>
        </div>

        <div class="billing-calculation">
            <div class="calculation-row">
                <span>Bill reference</span>
                <strong>${escapeHTML(bill.bill_reference)}</strong>
            </div>

            <div class="calculation-row">
                <span>Property</span>
                <strong>${escapeHTML(currentProperty.property_name)}</strong>
            </div>

            <div class="calculation-row">
                <span>Assigned room</span>
                <strong>${escapeHTML(bill.room_name)}</strong>
            </div>

            <div class="calculation-row">
                <span>Billing period</span>
                <strong>
                    ${formatDate(bill.billing_start)} -
                    ${formatDate(bill.billing_end)}
                </strong>
            </div>

            <div class="calculation-row">
                <span>Due date</span>
                <strong>${formatDate(bill.due_date)}</strong>
            </div>
        </div>

        <h3 class="bill-detail-heading">Consumption Breakdown</h3>

        <div class="billing-calculation">
            <div class="calculation-row">
                <span>Room consumption</span>
                <strong>${formatNumber(bill.consumption)} ${unit}</strong>
            </div>

            <div class="calculation-row">
                <span>Utility rate</span>
                <strong>
                    ₱${Number(bill.rate_per_unit).toFixed(4)} / ${unit}
                </strong>
            </div>

            <div class="calculation-row">
                <span>Usage charge</span>
                <strong>${formatMoney(bill.consumption_charge)}</strong>
            </div>

            <div class="calculation-row">
                <span>Allocation method</span>
                <strong>${escapeHTML(bill.allocation_method)}</strong>
            </div>

            <div class="calculation-row">
                <span>Shared charge</span>
                <strong>${formatMoney(bill.common_area_charge)}</strong>
            </div>

            <div class="calculation-row tenant-bill-total">
                <span>Total bill</span>
                <strong>${formatMoney(bill.total_charge)}</strong>
            </div>
        </div>
    `;

    detailsModal.showModal();
}

document.getElementById("close-bill-details").addEventListener("click", () => {
    detailsModal.close();
});

document.getElementById("cancel-bill-details").addEventListener("click", () => {
    detailsModal.close();
});

// Print Bill
document.getElementById("print-bill").addEventListener("click", () => {
    if (!selectedBill) {
        return;
    }

    const printWindow = window.open("", "_blank", "width=800,height=700");

    if (!printWindow) {
        showMessage("Please allow pop-ups to print your bill.", "#facc15");
        return;
    }

    const content = document.getElementById("bill-details-content").innerHTML;

    printWindow.document.write(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <title>SplitWatt Utility Bill</title>
            <style>
                body {
                    font-family: Arial, sans-serif;
                    color: #222;
                    padding: 35px;
                    max-width: 700px;
                    margin: auto;
                }

                h1 {
                    color: #ed3156;
                }

                .tenant-bill-heading {
                    text-align: center;
                    padding: 20px;
                    border: 1px solid #ddd;
                    margin: 20px 0;
                }

                .billing-calculation {
                    border: 1px solid #ddd;
                    padding: 15px;
                    margin-bottom: 20px;
                }

                .calculation-row {
                    display: flex;
                    justify-content: space-between;
                    gap: 20px;
                    padding: 12px 0;
                    border-bottom: 1px solid #eee;
                }

                .calculation-row:last-child {
                    border-bottom: none;
                }

                .tenant-bill-total {
                    font-size: 18px;
                    font-weight: bold;
                }

                footer {
                    text-align: center;
                    color: #666;
                    font-size: 12px;
                    margin-top: 30px;
                }
            </style>
        </head>
        <body>
            <h1>SplitWatt</h1>
            <p>Individual Utility Statement</p>

            ${content}

            <footer>
                Generated by SplitWatt
            </footer>
        </body>
        </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
});

// CSV Export
function csvValue(value) {
    let text = String(value ?? "");

    if (/^[=+\-@\t\r]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

document.getElementById("export-bills").addEventListener("click", () => {
    const records = getFilteredBills();

    if (records.length === 0) {
        showMessage("No billing records to export.", "#facc15");
        return;
    }

    const rows = [
        [
            "Bill reference",
            "Room",
            "Utility",
            "Consumption",
            "Usage charge",
            "Shared charge",
            "Total",
            "Due date",
            "Status"
        ],
        ...records.map(bill => [
            bill.bill_reference,
            bill.room_name,
            bill.utility_type,
            bill.consumption,
            bill.consumption_charge,
            bill.common_area_charge,
            bill.total_charge,
            bill.due_date,
            bill.payment_status
        ])
    ];

    const csv = rows.map(row =>
        row.map(csvValue).join(",")
    ).join("\n");

    const blob = new Blob(["\uFEFF", csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `SplitWatt-My-Bills-${billingMonth.value}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
});

// Mobile Sidebar
document.getElementById("menu-button").addEventListener("click", () => {
    document.querySelector(".sidebar").classList.toggle("open");
});

// Unavailable Features
document.querySelectorAll("[data-unavailable]").forEach(link => {
    link.addEventListener("click", event => {
        event.preventDefault();

        showMessage(
            "This feature is not available yet.",
            "#facc15"
        );
    });
});

// Logout
document.getElementById("logout-button").addEventListener("click", async event => {
    event.preventDefault();

    try {
        await billingRequest("/api/logout", "POST");
        window.location.href = "login.html";

    } catch (error) {
        showMessage(error.message, "#f87171");
    }
});
// Payments Navigation
document.getElementById("tenant-payments-link").href =
    "payments.html?id=" +
    new URLSearchParams(window.location.search).get("id");
// Disputes Navigation
document.getElementById("disputes-link").href =
    "disputes.html?id=" +
    new URLSearchParams(window.location.search).get("id");
loadBillingPage();
