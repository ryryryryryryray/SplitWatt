const propertyId = new URLSearchParams(window.location.search).get("id");

let currentProperty;
let allBills = [];
let previewData = null;
let selectedBillId = null;
let currentPage = 1;
const recordsPerPage = 5;

const billingMonth = document.getElementById("billing-month");
const billingModal = document.getElementById("billing-modal");
const billingForm = document.getElementById("billing-form");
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

function escapeHTML(value) {
    const div = document.createElement("div");
    div.textContent = value ?? "";
    return div.innerHTML;
}

function formatDate(value) {
    return new Date(String(value).slice(0, 10) + "T00:00:00")
        .toLocaleDateString("en-PH", {
            month: "short",
            day: "numeric",
            year: "numeric"
        });
}

function showMessage(message, color = "#4ade80") {
    const element = document.getElementById("dashboard-message");
    element.textContent = message;
    element.style.color = color;
}

// API Requests
async function billingRequest(url, method = "GET", data) {
    const options = { method };

    if (data !== undefined) {
        options.headers = {
            "Content-Type": "application/json"
        };
        options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);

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

// Navigation
function setupNavigation() {
    const pages = {
        "admin-home-link": "admin-dashboard.html",
        "electricity-link": "electricity.html",
        "water-link": "water.html",
        "billing-link": "billing.html",
        "rooms-link": "rooms.html",
        "members-link": "property-details.html"
    };

    for (const [id, page] of Object.entries(pages)) {
        const link = document.getElementById(id);

        if (link) {
            link.href = page + "?id=" + propertyId;
            link.removeAttribute("data-unavailable");
        }
    }
}

// Initialize Billing
async function loadBillingPage() {
    try {
        setupNavigation();

        currentProperty = await loadPropertySwitcher();

        if (!currentProperty || currentProperty.role !== "Manager") {
            window.location.href = "properties.html";
            return;
        }

        const user = await billingRequest("/api/user");
        const userInfo = user.user || user;
        const fullName = userInfo.fullName || userInfo.full_name || "Manager";

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        document.getElementById("admin-avatar").textContent =
            fullName.split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map(name => name[0])
                .join("")
                .toUpperCase();

        billingMonth.value = getToday().slice(0, 7);

        const utilitySelect = document.getElementById("billing-utility");

        for (const option of utilitySelect.options) {
            if (option.value === "Electricity") {
                option.disabled = !currentProperty.electricity_enabled;
            }

            if (option.value === "Water") {
                option.disabled = !currentProperty.water_enabled;
            }
        }

        await loadBills();

        document.getElementById("generate-bills").disabled = false;
        document.getElementById("export-bills").disabled = false;

    } catch (error) {
        showMessage(error.message, "#f87171");
        console.error(error);
    }
}

// Load Billing Records
async function loadBills() {
    const result = await billingRequest(
        `/api/properties/${propertyId}/bills`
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

function getBillStatus(bill) {
    if (bill.bill_status === "Pending") {
        return "Draft";
    }

    return bill.payment_status;
}

// Billing Summary
function displaySummary() {
    const bills = getMonthlyBills();

    const drafts = bills.filter(bill =>
        bill.bill_status === "Pending"
    );

    const published = bills.filter(bill =>
        bill.bill_status !== "Pending"
    );

    const totalAllocated = published.reduce((total, bill) =>
        total + Number(bill.total_charge), 0
    );

    document.getElementById("draft-bills").textContent =
        drafts.length;

    document.getElementById("published-bills").textContent =
        published.length;

    document.getElementById("total-allocated").textContent =
        formatMoney(totalAllocated);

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
            bill.full_name,
            bill.room_name
        ].join(" ").toLowerCase();

        const matchesSearch = text.includes(search);

        const matchesUtility =
            !utility || utility.toLowerCase() === "all" ||
            bill.utility_type === utility;

        const matchesStatus =
            !status || status.toLowerCase() === "all" ||
            getBillStatus(bill) === status;

        return matchesSearch && matchesUtility && matchesStatus;
    });
}

// Display Billing Table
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
                    No billing records available.
                </td>
            </tr>
        `;
    }

    visibleRecords.forEach(bill => {
        const status = getBillStatus(bill);
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${escapeHTML(bill.bill_reference)}</td>
            <td>
                <div class="billing-member">
                    <strong>${escapeHTML(bill.full_name || "Unassigned")}</strong>
                    <small>${escapeHTML(bill.room_name)}</small>
                </div>
            </td>
            <td>${escapeHTML(bill.utility_type)}</td>
            <td>${formatMoney(bill.total_charge)}</td>
            <td>${formatDate(bill.due_date)}</td>
            <td>
                <span class="billing-status ${escapeHTML(status.toLowerCase())}">
                    ${escapeHTML(status)}
                </span>
            </td>
            <td>
                <button class="bill-view-button" type="button">
                    View
                </button>
            </td>
        `;

        row.querySelector("button").addEventListener("click", () => {
            openBillDetails(bill.bill_id);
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

// Reset Bill Preview
function resetPreview() {
    previewData = null;

    document.getElementById("bill-preview").hidden = true;
    document.getElementById("save-draft").disabled = true;
    document.getElementById("preview-rate").textContent = "--";
    document.getElementById("preview-room-consumption").textContent = "--";
    document.getElementById("preview-shared-consumption").textContent = "--";
    document.getElementById("preview-shared-charge").textContent = "--";
    document.getElementById("billing-warning").textContent = "";
    document.getElementById("billing-error").textContent = "";
}

// Utility and Allocation Labels
function updateBillingLabels() {
    const utility = document.getElementById("billing-utility").value;
    const method = document.getElementById("allocation-method").value;

    document.getElementById("main-consumption-label").textContent =
        utility === "Water"
            ? "Main meter consumption (m³)"
            : "Main meter consumption (kWh)";

    document.getElementById("allocation-description").textContent =
        method === "Equal"
            ? "Shared charges are divided equally among occupied rooms."
            : "Shared charges are divided based on each room's consumption.";
}

// Generate Bills Modal
document.getElementById("generate-bills").addEventListener("click", () => {
    billingForm.reset();
    resetPreview();

    const month = billingMonth.value || getToday().slice(0, 7);
    const [year, monthNumber] = month.split("-").map(Number);

    const lastDay = new Date(year, monthNumber, 0).getDate();

    const startDate = month + "-01";
    const endDate = month + "-" + String(lastDay).padStart(2, "0");

    const today = getToday();

    document.getElementById("billing-start").value = startDate;
    document.getElementById("billing-end").value =
    endDate > today ? today : endDate;

    document.getElementById("billing-start").max = today;
    document.getElementById("billing-end").max = today;

    const dueDate = new Date(
        document.getElementById("billing-end").value + "T00:00:00Z"
    );

    dueDate.setUTCDate(dueDate.getUTCDate() + 10);

    document.getElementById("due-date").value =
        dueDate.toISOString().slice(0, 10);

    updateBillingLabels();
    billingModal.showModal();
});

document.getElementById("close-billing-modal").addEventListener("click", () => {
    billingModal.close();
});

document.getElementById("cancel-billing").addEventListener("click", () => {
    billingModal.close();
});

billingForm.addEventListener("input", () => {
    resetPreview();
    updateBillingLabels();
});

billingForm.addEventListener("change", () => {
    resetPreview();
    updateBillingLabels();
});

// Billing Form Data
function getBillingData() {
    return {
        utilityType: document.getElementById("billing-utility").value,
        billingStart: document.getElementById("billing-start").value,
        billingEnd: document.getElementById("billing-end").value,
        totalAmount: Number(
            document.getElementById("provider-bill").value
        ),
        totalConsumption: Number(
            document.getElementById("main-consumption").value
        ),
        allocationMethod: document.getElementById("allocation-method").value,
        dueDate: document.getElementById("due-date").value
    };
}

// Display Bill Computation
function displayBillPreview(preview) {
    const unit = preview.utilityType === "Water" ? "m³" : "kWh";

    document.getElementById("preview-rate").textContent =
        "₱" + Number(preview.rate).toFixed(4) + " / " + unit;

    document.getElementById("preview-room-consumption").textContent =
        formatNumber(preview.totalRoomConsumption) + " " + unit;

    document.getElementById("preview-shared-consumption").textContent =
        formatNumber(preview.sharedConsumption) + " " + unit;

    document.getElementById("preview-shared-charge").textContent =
        formatMoney(preview.sharedCharge);

    const tbody = document.getElementById("bill-preview-records");
    tbody.innerHTML = "";

    preview.details.forEach(detail => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${escapeHTML(detail.roomName)}</td>
            <td>${formatNumber(detail.consumption)} ${unit}</td>
            <td>${formatMoney(detail.consumptionCharge)}</td>
            <td>${formatMoney(detail.commonAreaCharge)}</td>
            <td><strong>${formatMoney(detail.totalCharge)}</strong></td>
        `;

        tbody.appendChild(row);
    });

    document.getElementById("preview-total").textContent =
        formatMoney(preview.totalAllocated);

    document.getElementById("billing-warning").textContent =
        (preview.warnings || []).join(" ");

    document.getElementById("bill-preview").hidden = false;
    document.getElementById("save-draft").disabled = false;
}

// Preview Bills
billingForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = document.getElementById("preview-bills");
    const errorElement = document.getElementById("billing-error");

    resetPreview();

    button.disabled = true;
    button.textContent = "Calculating...";

    try {
        const result = await billingRequest(
            `/api/properties/${propertyId}/bills/preview`,
            "POST",
            getBillingData()
        );

        previewData = result.preview || result;

        displayBillPreview(previewData);

    } catch (error) {
        errorElement.textContent = error.message;

    } finally {
        button.disabled = false;
        button.textContent = "Preview bills";
    }
});
// Confirmation Modal
function showConfirmation(title, message, buttonText, preview = null) {
    const modal = document.getElementById("confirmation-modal");
    const summary = document.getElementById("confirmation-summary");
    const acceptButton = document.getElementById("confirmation-accept");
    const cancelButton = document.getElementById("confirmation-cancel");

    document.getElementById("confirmation-title").textContent = title;
    document.getElementById("confirmation-message").textContent = message;

    acceptButton.textContent = buttonText;

    summary.innerHTML = "";
    summary.hidden = !preview;

    if (preview) {
        preview.details.forEach(detail => {
            const row = document.createElement("div");

            row.className = "confirmation-row";

            row.innerHTML = `
                <span>${escapeHTML(detail.roomName)}</span>
                <strong>${formatMoney(detail.totalCharge)}</strong>
            `;

            summary.appendChild(row);
        });

        const total = document.createElement("div");

        total.className = "confirmation-row confirmation-total";

        total.innerHTML = `
            <span>Total allocated</span>
            <strong>${formatMoney(preview.totalAllocated)}</strong>
        `;

        summary.appendChild(total);
    }

    return new Promise(resolve => {
        modal.returnValue = "cancel";

        acceptButton.onclick = () => {
            modal.close("confirm");
        };

        cancelButton.onclick = () => {
            modal.close("cancel");
        };

        modal.onclose = () => {
            resolve(modal.returnValue === "confirm");
        };

        modal.showModal();
    });
}
// Save Draft
document.getElementById("save-draft").addEventListener("click", async () => {
    if (!previewData) {
        return;
    }

    const warnings = previewData.warnings || [];

    if (warnings.length > 0) {
        const confirmed = await showConfirmation("Confirm bill draft",
            warnings.join("\n\n"), "Confirm & save", previewData
        );
        
        if (!confirmed) {
            return;
        }
    }

    const button = document.getElementById("save-draft");
    const errorElement = document.getElementById("billing-error");
    const data = getBillingData();

    button.disabled = true;
    button.textContent = "Saving...";
    errorElement.textContent = "";

    try {
        const result = await billingRequest(
            `/api/properties/${propertyId}/bills`,
            "POST",
            {
                ...data,
                confirmWarnings: true
            }
        );

        billingModal.close();

        billingMonth.value = data.billingEnd.slice(0, 7);
        currentPage = 1;

        await loadBills();

        showMessage(result.message || "Draft bills saved successfully.");

    } catch (error) {
        errorElement.textContent = error.message;

    } finally {
        button.disabled = !previewData;
        button.textContent = "Save draft";
    }
});

// View Bill Details
async function openBillDetails(billId) {
    selectedBillId = billId;

    const content = document.getElementById("bill-details-content");
    const errorElement = document.getElementById("bill-details-error");
    const publishButton = document.getElementById("publish-bill");

    content.textContent = "Loading bill details...";
    errorElement.textContent = "";
    publishButton.hidden = true;

    detailsModal.showModal();

    try {
        const result = await billingRequest(
            `/api/properties/${propertyId}/bills/${billId}`
        );

        const bill = result.bill;
        const details = result.details || [];
        const unit = bill.utility_type === "Water" ? "m³" : "kWh";

        document.getElementById("bill-details-title").textContent =
            bill.utility_type + " Bill Details";

        const rows = details.map(detail => `
            <tr>
                <td>${escapeHTML(detail.room_name)}</td>
                <td>${escapeHTML(detail.full_name || "Unassigned")}</td>
                <td>${formatNumber(detail.consumption)} ${unit}</td>
                <td>${formatMoney(detail.consumption_charge)}</td>
                <td>${formatMoney(detail.common_area_charge)}</td>
                <td>${formatMoney(detail.total_charge)}</td>
            </tr>
        `).join("");

        content.innerHTML = `
            <div class="billing-calculation">
                <div class="calculation-row">
                    <span>Billing period</span>
                    <strong>
                        ${formatDate(bill.billing_start)} -
                        ${formatDate(bill.billing_end)}
                    </strong>
                </div>
                <div class="calculation-row">
                    <span>Provider bill</span>
                    <strong>${formatMoney(bill.total_amount)}</strong>
                </div>
                <div class="calculation-row">
                    <span>Main consumption</span>
                    <strong>
                        ${formatNumber(bill.total_consumption)} ${unit}
                    </strong>
                </div>
                <div class="calculation-row">
                    <span>Rate per unit</span>
                    <strong>
                        ₱${Number(bill.rate_per_unit).toFixed(4)}
                    </strong>
                </div>
                <div class="calculation-row">
                    <span>Allocation method</span>
                    <strong>${escapeHTML(bill.allocation_method)}</strong>
                </div>
                <div class="calculation-row">
                    <span>Due date</span>
                    <strong>${formatDate(bill.due_date)}</strong>
                </div>
            </div>

            <h3 class="bill-detail-heading">Individual Room Bills</h3>

            <div class="rooms-table-wrapper">
                <table class="rooms-table">
                    <thead>
                        <tr>
                            <th>Room</th>
                            <th>Member</th>
                            <th>Consumption</th>
                            <th>Usage charge</th>
                            <th>Shared charge</th>
                            <th>Total</th>
                        </tr>
                    </thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        `;

        publishButton.hidden = bill.status !== "Pending";

    } catch (error) {
        content.textContent = "";
        errorElement.textContent = error.message;
    }
}

// Publish Bills
document.getElementById("publish-bill").addEventListener("click", async () => {
    if (!selectedBillId) {
        return;
    }

    const confirmed = await showConfirmation(
    "Publish bills?",
    "All room bills for this billing period will be finalized and made available to tenants once tenant billing access is connected.",
    "Publish bills"
);

if (!confirmed) {
    return;
}

    const button = document.getElementById("publish-bill");

    button.disabled = true;
    button.textContent = "Publishing...";

    try {
        const result = await billingRequest(
            `/api/properties/${propertyId}/bills/${selectedBillId}/publish`,
            "POST",
            {}
        );

        detailsModal.close();

        await loadBills();

        showMessage(result.message || "Bills published successfully.");

    } catch (error) {
        document.getElementById("bill-details-error").textContent =
            error.message;

    } finally {
        button.disabled = false;
        button.textContent = "Publish bills";
    }
});

document.getElementById("close-bill-details").addEventListener("click", () => {
    detailsModal.close();
});

document.getElementById("cancel-bill-details").addEventListener("click", () => {
    detailsModal.close();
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
            "Member",
            "Room",
            "Utility",
            "Amount",
            "Due date",
            "Status"
        ],
        ...records.map(bill => [
            bill.bill_reference,
            bill.full_name,
            bill.room_name,
            bill.utility_type,
            bill.total_charge,
            String(bill.due_date).slice(0, 10),
            getBillStatus(bill)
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
    link.download = `SplitWatt-Billing-${billingMonth.value}.csv`;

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
document.getElementById("payments-link").href =
    "payments.html?id=" +
    new URLSearchParams(window.location.search).get("id");
// Disputes Navigation
document.getElementById("disputes-link").href =
    "disputes.html?id=" +
    new URLSearchParams(window.location.search).get("id");
loadBillingPage();