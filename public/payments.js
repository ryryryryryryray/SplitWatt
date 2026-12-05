const propertyId = new URLSearchParams(window.location.search).get("id");

let currentProperty;
let currentRole;
let allPayments = [];
let unpaidBills = [];
let selectedPayment = null;
let currentPage = 1;
const recordsPerPage = 5;

const paymentModal = document.getElementById("payment-modal");
const reviewModal = document.getElementById("review-modal");
const paymentForm = document.getElementById("payment-form");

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

function getStatus(status) {
    return status === "Confirmed" ? "Verified" : status;
}

// API Requests
async function paymentRequest(url, method = "GET", data) {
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
    const isManager = currentRole === "Manager";

    const pages = {
        "home-link": isManager
            ? "admin-dashboard.html"
            : "user-dashboard.html",

        "billing-link": isManager
            ? "billing.html"
            : "tenant-billing.html",

        "payments-link": "payments.html"
    };

    if (isManager) {
        pages["electricity-link"] = "electricity.html";
        pages["water-link"] = "water.html";
        pages["rooms-link"] = "rooms.html";
        pages["members-link"] = "property-details.html";
    }

    for (const [id, page] of Object.entries(pages)) {
        const link = document.getElementById(id);

        if (link) {
            link.href = page + "?id=" + propertyId;
            link.removeAttribute("data-unavailable");
        }
    }

    document.getElementById("members-link").hidden = !isManager;

    document.getElementById("members-link").style.display =
        isManager ? "" : "none";

    const announcementLink = document.getElementById("announcements-link");

    if (announcementLink) {
        announcementLink.hidden = false;
        announcementLink.style.display = "";
        announcementLink.href = "announcements.html?id=" + propertyId;
        announcementLink.removeAttribute("data-unavailable");
    }
}

// Initialize Payments
async function loadPaymentsPage() {
    try {
        currentProperty = await loadPropertySwitcher();

        if (!currentProperty) {
            window.location.href = "properties.html";
            return;
        }

        currentRole = currentProperty.role;

        if (!["Manager", "Tenant"].includes(currentRole)) {
            window.location.href = "properties.html";
            return;
        }

        setupNavigation();

        const user = await paymentRequest("/api/user");
        const userInfo = user.user || user;
        const fullName = userInfo.fullName || userInfo.full_name || "User";

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        document.getElementById("payment-avatar").textContent =
            fullName.split(" ")
                .filter(Boolean)
                .slice(0, 2)
                .map(name => name[0])
                .join("")
                .toUpperCase();

        const isManager = currentRole === "Manager";

        document.getElementById("payment-description").textContent =
            isManager
                ? "Review and verify utility payments submitted by tenants."
                : "Record and track your personal utility payments.";

        document.getElementById("records-title").textContent =
            isManager ? "Recent records" : "My payment records";

        const recordButton = document.getElementById("record-payment");

        recordButton.hidden = isManager;
        recordButton.style.display = isManager ? "none" : "";

        await loadPayments();

        if (!isManager) {
            recordButton.disabled = false;
        }

        document.getElementById("export-payments").disabled = false;

    } catch (error) {
        showMessage(error.message, "#f87171");
        console.error(error);
    }
}

// Load Payment Records
async function loadPayments() {
    const result = await paymentRequest(
        `/api/properties/${propertyId}/payments`
    );

    if (result.role !== currentRole) {
        throw new Error("Unable to verify your property role.");
    }

    allPayments = result.records || [];

    displaySummary();
    displayRecords();
}

// Payment Summary
function displaySummary() {
    const pending = allPayments.filter(payment =>
        payment.status === "Pending"
    );

    const verified = allPayments.filter(payment =>
        payment.status === "Confirmed"
    );

    const rejected = allPayments.filter(payment =>
        payment.status === "Rejected"
    );

    const pendingAmount = pending.reduce((total, payment) =>
        total + Number(payment.amount), 0
    );

    const verifiedAmount = verified.reduce((total, payment) =>
        total + Number(payment.amount), 0
    );

    document.getElementById("pending-payments").textContent =
        pending.length;

    document.getElementById("verified-payments").textContent =
        verified.length;

    document.getElementById("rejected-payments").textContent =
        rejected.length;

    document.getElementById("pending-amount").textContent =
        formatMoney(pendingAmount) + " total";

    document.getElementById("verified-amount").textContent =
        formatMoney(verifiedAmount) + " total";
}

// Search and Filter
function getFilteredPayments() {
    const search = document.getElementById("payment-search")
        .value.toLowerCase().trim();

    const status = document.getElementById(
        "payment-status-filter"
    ).value;

    return allPayments.filter(payment => {
        const text = [
            payment.payment_reference,
            payment.bill_reference,
            payment.full_name,
            payment.room_name,
            payment.payment_method,
            payment.reference_number
        ].join(" ").toLowerCase();

        const matchesSearch = text.includes(search);

        const matchesStatus =
            status === "All" || payment.status === status;

        return matchesSearch && matchesStatus;
    });
}

// Display Payment Records
function displayRecords() {
    const records = getFilteredPayments();
    const tbody = document.getElementById("payment-records");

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
                    No payment records available.
                </td>
            </tr>
        `;
    }

    visibleRecords.forEach(payment => {
        const row = document.createElement("tr");

        const statusClass =
            payment.status === "Confirmed" ? "paid" :
                payment.status === "Pending" ? "unpaid" :
                    "rejected";

        const buttonLabel =
            currentRole === "Manager" &&
                payment.status === "Pending"
                ? "Review"
                : "View";

        row.innerHTML = `
            <td>
                <div class="billing-member">
                    <strong>
                        ${escapeHTML(payment.payment_reference)}
                    </strong>
                    <small>
                        ${escapeHTML(payment.bill_reference)}
                    </small>
                </div>
            </td>

            <td>
                <div class="billing-member">
                    <strong>
                        ${escapeHTML(payment.full_name)}
                    </strong>
                    <small>
                        ${escapeHTML(payment.room_name)}
                    </small>
                </div>
            </td>

            <td>${escapeHTML(payment.payment_method)}</td>

            <td>${formatMoney(payment.amount)}</td>

            <td>${formatDate(payment.payment_date)}</td>

            <td>
                <span class="billing-status ${statusClass}">
                    ${escapeHTML(getStatus(payment.status))}
                </span>
            </td>

            <td>
                <button type="button" class="bill-view-button">
                    ${buttonLabel}
                </button>
            </td>
        `;

        row.querySelector("button").addEventListener("click", () => {
            openPaymentDetails(payment);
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

document.getElementById("payment-search").addEventListener("input", () => {
    currentPage = 1;
    displayRecords();
});

document.getElementById("payment-status-filter").addEventListener("change", () => {
    currentPage = 1;
    displayRecords();
});

// Load Unpaid Bills
async function loadUnpaidBills() {
    const result = await paymentRequest(
        `/api/properties/${propertyId}/my-bills`
    );

    const bills = result.records || [];

    unpaidBills = bills.filter(bill => {
        const existingPayment = allPayments.some(payment =>
            Number(payment.detail_id) === Number(bill.detail_id) &&
            ["Pending", "Confirmed"].includes(payment.status)
        );

        return bill.payment_status === "Unpaid" &&
            Number(bill.total_charge) > 0 &&
            !existingPayment;
    });

    const select = document.getElementById("payment-bill");

    select.innerHTML = '<option value="">Select a bill</option>';

    unpaidBills.forEach(bill => {
        const option = document.createElement("option");

        option.value = bill.detail_id;

        option.textContent =
            `${bill.bill_reference} - ${bill.utility_type} - ${formatMoney(bill.total_charge)}`;

        select.appendChild(option);
    });

    return unpaidBills.length;
}

// Record Payment Modal
document.getElementById("record-payment").addEventListener("click", async () => {
    if (currentRole !== "Tenant") {
        return;
    }

    const button = document.getElementById("record-payment");

    button.disabled = true;

    try {
        await loadPayments();

        const count = await loadUnpaidBills();

        if (count === 0) {
            showMessage(
                "You have no unpaid bills available for payment.",
                "#facc15"
            );
            return;
        }

        paymentForm.reset();

        document.getElementById("payment-amount").value = "";
        document.getElementById("payment-error").textContent = "";
        document.getElementById("reference-number").required = false;

        document.getElementById("payment-date").value = getToday();
        document.getElementById("payment-date").max = getToday();

        paymentModal.showModal();

    } catch (error) {
        showMessage(error.message, "#f87171");

    } finally {
        button.disabled = false;
    }
});

// Automatic Payment Amount
document.getElementById("payment-bill").addEventListener("change", () => {
    const detailId = Number(
        document.getElementById("payment-bill").value
    );

    const bill = unpaidBills.find(item =>
        Number(item.detail_id) === detailId
    );

    document.getElementById("payment-amount").value =
        bill ? Number(bill.total_charge).toFixed(2) : "";
});

// Payment Method
document.getElementById("payment-method").addEventListener("change", () => {
    const method = document.getElementById("payment-method").value;

    const reference = document.getElementById("reference-number");

    reference.required = method !== "" && method !== "Cash";

    reference.placeholder =
        method === "Cash"
            ? "Optional reference number"
            : "Enter transaction reference";
});

// Submit Payment
paymentForm.addEventListener("submit", async event => {
    event.preventDefault();

    const button = document.getElementById("submit-payment");
    const errorElement = document.getElementById("payment-error");

    const data = {
        detailId: Number(
            document.getElementById("payment-bill").value
        ),

        paymentMethod:
            document.getElementById("payment-method").value,

        referenceNumber:
            document.getElementById("reference-number").value.trim(),

        paymentDate:
            document.getElementById("payment-date").value
    };

    if (!data.detailId) {
        errorElement.textContent = "Please select a bill.";
        return;
    }

    if (!data.paymentMethod) {
        errorElement.textContent = "Please select a payment method.";
        return;
    }

    if (data.paymentMethod !== "Cash" && !data.referenceNumber) {
        errorElement.textContent = "Please enter a reference number.";
        return;
    }

    button.disabled = true;
    button.textContent = "Submitting...";
    errorElement.textContent = "";

    try {
        const result = await paymentRequest(
            `/api/properties/${propertyId}/payments`,
            "POST",
            data
        );

        paymentModal.close();

        currentPage = 1;

        await loadPayments();

        showMessage(
            result.message || "Payment submitted for verification!"
        );

    } catch (error) {
        errorElement.textContent = error.message;

    } finally {
        button.disabled = false;
        button.textContent = "Submit payment";
    }
});

document.getElementById("close-payment-modal").addEventListener("click", () => {
    paymentModal.close();
});

document.getElementById("cancel-payment").addEventListener("click", () => {
    paymentModal.close();
});

// View Payment Details
function openPaymentDetails(payment) {
    selectedPayment = payment;

    const content = document.getElementById("review-content");

    const fields = [
        ["Payment reference", payment.payment_reference],
        ["Bill reference", payment.bill_reference],
        ["Member", payment.full_name],
        ["Room", payment.room_name],
        ["Utility", payment.utility_type],
        ["Payment amount", formatMoney(payment.amount)],
        ["Payment method", payment.payment_method],
        ["Reference number", payment.reference_number || "Not provided"],
        ["Payment date", formatDate(payment.payment_date)],
        ["Status", getStatus(payment.status)]
    ];

    content.innerHTML = fields.map(([label, value]) => `
        <div class="calculation-row">
            <span>${escapeHTML(label)}</span>
            <strong>${escapeHTML(value)}</strong>
        </div>
    `).join("");

    document.getElementById("review-error").textContent = "";

    const canReview =
        currentRole === "Manager" &&
        payment.status === "Pending";

    const approveButton = document.getElementById("approve-payment");
    const rejectButton = document.getElementById("reject-payment");

    approveButton.hidden = !canReview;
    rejectButton.hidden = !canReview;

    approveButton.style.display = canReview ? "" : "none";
    rejectButton.style.display = canReview ? "" : "none";

    reviewModal.showModal();
}

// Verify or Reject Payment
async function reviewPayment(action) {
    if (!selectedPayment || currentRole !== "Manager") {
        return;
    }

    const message = action === "Confirmed"
        ? "Verify this payment and mark the bill as paid?"
        : "Reject this payment submission?";

    if (!confirm(message)) {
        return;
    }

    const approveButton = document.getElementById("approve-payment");
    const rejectButton = document.getElementById("reject-payment");
    const errorElement = document.getElementById("review-error");

    approveButton.disabled = true;
    rejectButton.disabled = true;
    errorElement.textContent = "";

    try {
        const result = await paymentRequest(
            `/api/properties/${propertyId}/payments/${selectedPayment.payment_id}/review`,
            "POST",
            { action }
        );

        reviewModal.close();

        await loadPayments();

        showMessage(result.message);

    } catch (error) {
        errorElement.textContent = error.message;

    } finally {
        approveButton.disabled = false;
        rejectButton.disabled = false;
    }
}

document.getElementById("approve-payment").addEventListener("click", () => {
    reviewPayment("Confirmed");
});

document.getElementById("reject-payment").addEventListener("click", () => {
    reviewPayment("Rejected");
});

document.getElementById("close-review-modal").addEventListener("click", () => {
    reviewModal.close();
});

document.getElementById("cancel-review").addEventListener("click", () => {
    reviewModal.close();
});

// CSV Export
function csvValue(value) {
    let text = String(value ?? "");

    if (/^[=+\-@\t\r]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

document.getElementById("export-payments").addEventListener("click", () => {
    const records = getFilteredPayments();

    if (records.length === 0) {
        showMessage("No payment records to export.", "#facc15");
        return;
    }

    const rows = [
        [
            "Payment reference",
            "Bill reference",
            "Member",
            "Room",
            "Utility",
            "Method",
            "Amount",
            "Payment date",
            "Status"
        ],

        ...records.map(payment => [
            payment.payment_reference,
            payment.bill_reference,
            payment.full_name,
            payment.room_name,
            payment.utility_type,
            payment.payment_method,
            payment.amount,
            payment.payment_date,
            getStatus(payment.status)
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
    link.download = "SplitWatt-Payments.csv";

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
        if (link.hasAttribute("data-unavailable")) {
            event.preventDefault();

            showMessage(
                "This feature is not available yet.",
                "#facc15"
            );
        }
    });
});

// Logout
document.getElementById("logout-button").addEventListener("click", async event => {
    event.preventDefault();

    try {
        await paymentRequest("/api/logout", "POST");

        window.location.href = "login.html";

    } catch (error) {
        showMessage(error.message, "#f87171");
    }
});
// Disputes Navigation
document.getElementById("disputes-link").href =
    "disputes.html?id=" +
    new URLSearchParams(window.location.search).get("id");
loadPaymentsPage();