// Dispute Elements
const dashboardMessage = document.getElementById("dashboard-message");
const disputesContent = document.getElementById("disputes-content");
const disputeModal = document.getElementById("dispute-modal");
const detailsModal = document.getElementById("dispute-details-modal");
const disputeForm = document.getElementById("dispute-form");
const reviewForm = document.getElementById("review-form");

let currentProperty = null;
let currentRole = "";
let allDisputes = [];
let selectedDispute = null;
let currentPage = 1;
const recordsPerPage = 5;

// Display Message
function showMessage(message, success = false) {
    dashboardMessage.textContent = message;
    dashboardMessage.style.color = success ? "#4ade80" : "#ed3156";
}

// Safe Text
function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// API Request
async function requestAPI(url, options = {}) {
    const response = await fetch(url, options);

    if (response.status === 401) {
        window.location.replace("login.html");
        throw new Error("Please log in again.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Unable to complete request.");
    }

    return data;
}

// Property API
function propertyAPI(path) {
    return "/api/properties/" +
        encodeURIComponent(currentProperty.property_id) + path;
}

// Status Label
function getStatusLabel(status) {
    if (status === "Pending") {
        return "Open";
    }

    return status;
}

// Navigation
function setupNavigation() {
    const propertyId = encodeURIComponent(currentProperty.property_id);
    const isAdmin = currentRole === "Manager";

    function connectLink(id, page) {
        const link = document.getElementById(id);

        if (link) {
            link.href = page + "?id=" + propertyId;
            link.removeAttribute("data-unavailable");
        }
    }

    connectLink(
        "home-link",
        isAdmin ? "admin-dashboard.html" : "user-dashboard.html"
    );

    connectLink(
        "electricity-link",
        isAdmin ? "electricity.html" : "tenant-electricity.html"
    );

    connectLink(
        "water-link",
        isAdmin ? "water.html" : "tenant-water.html"
    );

    connectLink(
        "billing-link",
        isAdmin ? "billing.html" : "tenant-billing.html"
    );

    connectLink("payments-link", "payments.html");
    connectLink("disputes-link", "disputes.html");
    connectLink("announcements-link", "announcements.html");
    connectLink("reports-link", "analytics.html");
    connectLink("notifications-link", "notifications.html");
    connectLink("settings-link", "settings.html");

    const membersLink = document.getElementById("members-link");
    const roomsLink = document.getElementById("rooms-link");

    membersLink.hidden = !isAdmin;
    membersLink.style.display = isAdmin ? "" : "none";

    if (isAdmin) {
        connectLink("rooms-link", "rooms.html");
        connectLink("members-link", "members.html");

        roomsLink.innerHTML =
            '<i class="fa-solid fa-building"></i> Rooms &amp; units';
    } else {
        roomsLink.href =
            "user-dashboard.html?id=" + propertyId + "#my-room";

        roomsLink.innerHTML =
            '<i class="fa-solid fa-building"></i> My Room';

        roomsLink.removeAttribute("data-unavailable");
    }

    document.getElementById("electricity-link").hidden =
        !Number(currentProperty.electricity_enabled);

    document.getElementById("water-link").hidden =
        !Number(currentProperty.water_enabled);
}

// Load Disputes Page
async function loadDisputesPage() {
    try {
        currentProperty = await loadPropertySwitcher();

        if (!currentProperty) {
            return;
        }

        const results = await Promise.all([
            requestAPI("/api/user"),
            requestAPI(propertyAPI("/disputes"))
        ]);

        const user = results[0];
        const data = results[1];

        currentRole = data.role;
        allDisputes = data.records;

        if (!["Manager", "Tenant"].includes(currentRole)) {
            window.location.replace("properties.html");
            return;
        }

        // User Information
        document.getElementById("user-avatar").textContent =
            user.fullName.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(function (word) {
                    return word.charAt(0);
                })
                .join("")
                .toUpperCase();

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        // Role Permissions
        const isTenant = currentRole === "Tenant";

        document.getElementById("new-dispute").hidden = !isTenant;
        document.getElementById("new-dispute").disabled = !isTenant;

        document.getElementById("records-title").textContent =
            isTenant ? "My dispute records" : "Recent records";

        document.getElementById("export-disputes").disabled = false;

        setupNavigation();
        displaySummary();
        displayRecords();

        disputesContent.hidden = false;

    } catch (error) {
        console.error(error);
        showMessage(error.message);
    }
}

// Reload Dispute Records
async function loadDisputes() {
    const data = await requestAPI(propertyAPI("/disputes"));

    allDisputes = data.records;

    displaySummary();
    displayRecords();
}

// Summary Cards
function displaySummary() {
    const open = allDisputes.filter(function (dispute) {
        return dispute.status === "Pending";
    }).length;

    const underReview = allDisputes.filter(function (dispute) {
        return dispute.status === "Under Review";
    }).length;

    const resolved = allDisputes.filter(function (dispute) {
        return dispute.status === "Resolved";
    }).length;

    document.getElementById("open-disputes").textContent = open;
    document.getElementById("review-disputes").textContent = underReview;
    document.getElementById("resolved-disputes").textContent = resolved;
}

// Search and Filter
function getFilteredDisputes() {
    const search = document.getElementById("dispute-search")
        .value.trim().toLowerCase();

    const status = document.getElementById("dispute-status-filter").value;

    return allDisputes.filter(function (dispute) {
        const searchableText = [
            dispute.case_reference,
            dispute.category,
            dispute.bill_reference,
            dispute.full_name,
            dispute.description,
            getStatusLabel(dispute.status)
        ].join(" ").toLowerCase();

        const matchesSearch = searchableText.includes(search);
        const matchesStatus = !status || dispute.status === status;

        return matchesSearch && matchesStatus;
    });
}

// Status Style
function getStatusClass(status) {
    switch (status) {
        case "Pending":
            return "pending";

        case "Under Review":
            return "under-review";

        case "Resolved":
            return "resolved";

        case "Rejected":
            return "rejected";

        default:
            return "";
    }
}

// Display Dispute Records
function displayRecords() {
    const records = getFilteredDisputes();
    const tableBody = document.getElementById("dispute-records");

    const totalPages = Math.max(
        1,
        Math.ceil(records.length / recordsPerPage)
    );

    currentPage = Math.min(currentPage, totalPages);

    const start = (currentPage - 1) * recordsPerPage;
    const end = start + recordsPerPage;
    const visibleRecords = records.slice(start, end);

    tableBody.innerHTML = "";

    document.getElementById("record-count").textContent =
        records.length + (records.length === 1
            ? " record shown"
            : " records shown");

    if (visibleRecords.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="6" style="text-align: center;">
                    No dispute records available.
                </td>
            </tr>
        `;
    } else {
        visibleRecords.forEach(function (dispute) {
            const row = document.createElement("tr");

            const canReview =
                currentRole === "Manager" &&
                ["Pending", "Under Review"].includes(dispute.status);

            row.innerHTML = `
                <td>
                    <strong>
                        ${escapeHTML(dispute.case_reference)}
                    </strong>
                </td>

                <td>${escapeHTML(dispute.category)}</td>

                <td>
                    ${escapeHTML(dispute.bill_reference || "—")}
                </td>

                <td>${escapeHTML(dispute.full_name)}</td>

                <td>
                    <span class="dispute-status ${getStatusClass(dispute.status)}">
                        ${escapeHTML(getStatusLabel(dispute.status))}
                    </span>
                </td>

                <td>
                    <button type="button" class="btn-secondary dispute-view-button">
                        ${canReview ? "Review" : "View"}
                    </button>
                </td>
            `;

            row.querySelector("button").addEventListener(
                "click",
                function () {
                    openDisputeDetails(dispute);
                }
            );

            tableBody.appendChild(row);
        });
    }

    // Pagination
    document.getElementById("pagination-info").textContent =
        records.length === 0
            ? "Showing 0 records"
            : "Showing " + (start + 1) + "–" +
            Math.min(end, records.length) +
            " of " + records.length;

    document.getElementById("current-page").textContent =
        currentPage;

    document.getElementById("previous-page").disabled =
        currentPage === 1;

    document.getElementById("next-page").disabled =
        currentPage >= totalPages;
}

// Search Events
document.getElementById("dispute-search").addEventListener(
    "input",
    function () {
        currentPage = 1;
        displayRecords();
    }
);

document.getElementById("dispute-status-filter").addEventListener(
    "change",
    function () {
        currentPage = 1;
        displayRecords();
    }
);

// Pagination Events
document.getElementById("previous-page").addEventListener(
    "click",
    function () {
        if (currentPage > 1) {
            currentPage--;
            displayRecords();
        }
    }
);

document.getElementById("next-page").addEventListener(
    "click",
    function () {
        const totalPages = Math.ceil(
            getFilteredDisputes().length / recordsPerPage
        );

        if (currentPage < totalPages) {
            currentPage++;
            displayRecords();
        }
    }
);

// Open Submit Dispute Modal
document.getElementById("new-dispute").addEventListener(
    "click",
    async function () {
        if (currentRole !== "Tenant") {
            return;
        }

        const newButton = document.getElementById("new-dispute");
        newButton.disabled = true;

        try {
            disputeForm.reset();

            document.getElementById("dispute-error").textContent = "";

            const data = await requestAPI(propertyAPI("/my-bills"));

            const billSelect = document.getElementById("dispute-bill");

            billSelect.innerHTML =
                '<option value="">Select a bill</option>';

            data.records.forEach(function (bill) {
                const option = document.createElement("option");

                option.value = bill.detail_id;

                option.textContent =
                    bill.bill_reference + " — " +
                    bill.utility_type + " — ₱" +
                    Number(bill.total_charge).toFixed(2);

                billSelect.appendChild(option);
            });

            document.getElementById("submit-dispute").disabled =
                data.records.length === 0;

            if (data.records.length === 0) {
                document.getElementById("dispute-error").textContent =
                    "No published bills are available for dispute.";
            }

            disputeModal.showModal();

        } catch (error) {
            showMessage(error.message);
        } finally {
            newButton.disabled = false;
        }
    }
);

// Close Submit Modal
document.getElementById("close-dispute-modal").addEventListener(
    "click",
    function () {
        disputeModal.close();
    }
);

document.getElementById("cancel-dispute").addEventListener(
    "click",
    function () {
        disputeModal.close();
    }
);

// Submit Dispute
disputeForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (currentRole !== "Tenant") {
        return;
    }

    const errorMessage = document.getElementById("dispute-error");
    const submitButton = document.getElementById("submit-dispute");

    errorMessage.textContent = "";

    const detailId = Number(
        document.getElementById("dispute-bill").value
    );

    const category =
        document.getElementById("dispute-category").value;

    const description =
        document.getElementById("dispute-description").value.trim();

    if (!detailId || !category || description.length < 10) {
        errorMessage.textContent =
            "Please complete all required fields.";
        return;
    }

    submitButton.disabled = true;

    try {
        const data = await requestAPI(propertyAPI("/disputes"), {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                detailId: detailId,
                category: category,
                description: description
            })
        });

        disputeModal.close();

        showMessage(data.message, true);
        currentPage = 1;

        try {
            await loadDisputes();
        } catch (error) {
            showMessage("Dispute saved. Refresh to view the record.");
        }

    } catch (error) {
        errorMessage.textContent = error.message;
    } finally {
        submitButton.disabled = false;
    }
});

// Display Date
function formatDate(value) {
    if (!value) {
        return "—";
    }

    const date = new Date(value + "T00:00:00");

    return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

// Open Dispute Details
function openDisputeDetails(dispute) {
    selectedDispute = dispute;

    const content = document.getElementById("dispute-details-content");

    content.innerHTML = `
        <div class="dispute-detail-list">
            <div class="dispute-detail-row">
                <span>Case reference</span>
                <strong>${escapeHTML(dispute.case_reference)}</strong>
            </div>

            <div class="dispute-detail-row">
                <span>Related bill</span>
                <strong>${escapeHTML(dispute.bill_reference || "—")}</strong>
            </div>

            <div class="dispute-detail-row">
                <span>Submitted by</span>
                <strong>${escapeHTML(dispute.full_name)}</strong>
            </div>

            <div class="dispute-detail-row">
                <span>Category</span>
                <strong>${escapeHTML(dispute.category)}</strong>
            </div>

            <div class="dispute-detail-row">
                <span>Submitted date</span>
                <strong>${escapeHTML(formatDate(dispute.submitted_date))}</strong>
            </div>

            <div class="dispute-detail-row">
                <span>Status</span>

                <span class="dispute-status ${getStatusClass(dispute.status)}">
                    ${escapeHTML(getStatusLabel(dispute.status))}
                </span>
            </div>
        </div>

        <div class="dispute-description-box">
            <h3>Description</h3>
            <p>${escapeHTML(dispute.description)}</p>
        </div>

        <div class="dispute-description-box">
            <h3>Admin response</h3>
            <p>
                ${escapeHTML(
        dispute.manager_response || "No response yet."
    )}
            </p>
        </div>
    `;

    const canReview =
        currentRole === "Manager" &&
        ["Pending", "Under Review"].includes(dispute.status);

    reviewForm.hidden = !canReview;

    document.getElementById("review-error").textContent = "";

    document.getElementById("review-status").value =
        "Under Review";

    document.getElementById("manager-response").value =
        dispute.manager_response || "";

    detailsModal.showModal();
}

// Close Details Modal
document.getElementById("close-dispute-details").addEventListener(
    "click",
    function () {
        detailsModal.close();
    }
);

document.getElementById("cancel-dispute-details").addEventListener(
    "click",
    function () {
        detailsModal.close();
    }
);

// Admin Response
reviewForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (currentRole !== "Manager" || !selectedDispute) {
        return;
    }

    const errorMessage = document.getElementById("review-error");
    const saveButton = document.getElementById("save-response");

    errorMessage.textContent = "";

    const status =
        document.getElementById("review-status").value;

    const response =
        document.getElementById("manager-response").value.trim();

    if (response.length < 5) {
        errorMessage.textContent =
            "Please provide a response with at least 5 characters.";
        return;
    }

    if (!window.confirm("Save this response and update the dispute status?")) {
        return;
    }

    saveButton.disabled = true;

    try {
        const data = await requestAPI(
            propertyAPI(
                "/disputes/" +
                encodeURIComponent(selectedDispute.dispute_id) +
                "/review"
            ),
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    status: status,
                    response: response
                })
            }
        );

        detailsModal.close();

        showMessage(data.message, true);

        try {
            await loadDisputes();
        } catch (error) {
            showMessage("Response saved. Refresh to view the record.");
        }

    } catch (error) {
        errorMessage.textContent = error.message;
    } finally {
        saveButton.disabled = false;
    }
});

// CSV Value
function csvValue(value) {
    let text = String(value ?? "");

    if (/^[\s]*[=+\-@]|^[\t\r\n]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

// Export Disputes
document.getElementById("export-disputes").addEventListener(
    "click",
    function () {
        const records = getFilteredDisputes();

        if (records.length === 0) {
            showMessage("No dispute records to export.");
            return;
        }

        const rows = [
            [
                "Case Reference",
                "Category",
                "Related Bill",
                "Submitted By",
                "Submitted Date",
                "Description",
                "Status",
                "Admin Response"
            ]
        ];

        records.forEach(function (dispute) {
            rows.push([
                dispute.case_reference,
                dispute.category,
                dispute.bill_reference,
                dispute.full_name,
                dispute.submitted_date,
                dispute.description,
                getStatusLabel(dispute.status),
                dispute.manager_response
            ]);
        });

        const csv = rows.map(function (row) {
            return row.map(csvValue).join(",");
        }).join("\r\n");

        const blob = new Blob(["\uFEFF" + csv], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "SplitWatt-Disputes.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 1000);
    }
);

// Mobile Sidebar
document.getElementById("menu-button").addEventListener(
    "click",
    function () {
        document.querySelector(".sidebar").classList.toggle("open");
    }
);

// Unavailable Features
document.querySelector(".navigation").addEventListener(
    "click",
    function (event) {
        const link = event.target.closest("a[data-unavailable]");

        if (link) {
            event.preventDefault();

            dashboardMessage.textContent =
                link.textContent.trim() + " is not available yet.";

            dashboardMessage.style.color = "#eab308";
        }
    }
);

// Logout
document.getElementById("logout-button").addEventListener(
    "click",
    async function (event) {
        event.preventDefault();

        try {
            await requestAPI("/api/logout", {
                method: "POST"
            });

            window.location.replace("login.html");

        } catch (error) {
            showMessage(error.message);
        }
    }
);

// Initialize Page
loadDisputesPage();