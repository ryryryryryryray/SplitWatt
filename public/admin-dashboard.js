// Dashboard Elements
const dashboardMessage = document.getElementById("dashboard-message");
const adminContent = document.getElementById("admin-content");

function displayText(id, value) {
    document.getElementById(id).textContent = value;
}

// Formatting
function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-PH", {
        style: "currency",
        currency: "PHP"
    });
}

function formatNumber(value) {
    return Number(value || 0).toLocaleString("en-PH", {
        maximumFractionDigits: 2
    });
}

function getCurrentMonth() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit"
    }).format(new Date());
}

function formatDate(value) {
    if (!value) {
        return "Not available";
    }

    return new Date(
        String(value).slice(0, 10) + "T00:00:00"
    ).toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric"
    });
}

// API Requests
async function requestDashboard(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (response.status === 401) {
        window.location.replace("login.html");
        throw new Error("Please log in.");
    }

    if (response.status === 403) {
        window.location.replace("properties.html");
        throw new Error("Access denied.");
    }

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message || "Unable to load records.");
    }

    return result;
}

// Navigation
function setupNavigation(propertyId) {
    const pages = {
        "admin-home-link": "admin-dashboard.html",
        "rooms-members-link": "rooms.html",
        "electricity-link": "electricity.html",
        "water-link": "water.html",
        "billing-link": "billing.html",
        "payments-link": "payments.html",
        "disputes-link": "disputes.html",
        "members-link": "members.html",
        "manage-members": "members.html"
    };

    Object.entries(pages).forEach(([id, page]) => {
        const link = document.getElementById(id);

        link.href = page + "?id=" + propertyId;
        link.removeAttribute("data-unavailable");
    });

    document.querySelectorAll(".navigation a").forEach(link => {
        if (link.textContent.trim() === "Reports") {
            link.href = "analytics.html?id=" + propertyId;
            link.removeAttribute("data-unavailable");
        }
    });
}

// Utility Consumption
function displayUtility(type, records, meters, enabled) {
    const name = type.toLowerCase();
    const panel = document.getElementById(name + "-panel");
    const unit = type === "Electricity" ? "kWh" : "m³";
    const color = type === "Electricity" ? "#ed3156" : "#38bdf8";

    panel.hidden = !enabled;

    if (!enabled) {
        return;
    }

    const currentMonth = getCurrentMonth();

    const monthlyRecords = records.filter(record =>
        String(record.reading_date).slice(0, 7) === currentMonth
    );

    const total = monthlyRecords.reduce((sum, record) =>
        sum + Number(record.consumption), 0
    );

    const activeMeters = meters.filter(meter =>
        meter.utility_type === type &&
        meter.status === "Active"
    );

    const headings = panel.querySelectorAll("h2");

    headings[1].textContent =
        formatNumber(total) + " " + unit;

    displayText(
        name + "-meters",
        activeMeters.length + " active submeters · This month"
    );

    const container = panel.querySelector(".utility-empty");

    container.replaceChildren();

    if (monthlyRecords.length === 0) {
        container.textContent = "No readings recorded this month.";
        return;
    }

    container.style.display = "block";
    container.style.height = "220px";
    container.style.position = "relative";

    const dailyTotals = {};

    monthlyRecords.forEach(record => {
        const date = String(record.reading_date).slice(0, 10);

        dailyTotals[date] =
            (dailyTotals[date] || 0) + Number(record.consumption);
    });

    const dates = Object.keys(dailyTotals).sort();

    const canvas = document.createElement("canvas");
    container.appendChild(canvas);

    if (typeof Chart === "undefined") {
        container.textContent = "Consumption chart unavailable.";
        return;
    }

    new Chart(canvas, {
        type: "bar",
        data: {
            labels: dates.map(date => formatDate(date)),
            datasets: [{
                label: "Recorded consumption (" + unit + ")",
                data: dates.map(date => dailyTotals[date]),
                backgroundColor: color,
                borderRadius: 5
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                }
            },
            scales: {
                x: {
                    ticks: {
                        color: "#a1a1aa"
                    },
                    grid: {
                        display: false
                    }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        color: "#a1a1aa"
                    },
                    grid: {
                        color: "#352329"
                    }
                }
            }
        }
    });
}

// Activity Items
function createActivity(title, description, iconName) {
    const item = document.createElement("div");
    item.className = "activity-item";

    const iconBox = document.createElement("div");
    iconBox.className = "card-icon";

    const icon = document.createElement("i");
    icon.className = "fa-solid " + iconName;

    iconBox.appendChild(icon);

    const details = document.createElement("div");
    details.className = "item-description";

    const heading = document.createElement("h3");
    heading.textContent = title;

    const text = document.createElement("p");
    text.textContent = description;

    details.append(heading, text);
    item.append(iconBox, details);

    return item;
}

function findPanel(title) {
    return Array.from(
        document.querySelectorAll(".dashboard-panel")
    ).find(panel =>
        panel.querySelector("h2")?.textContent.trim() === title
    );
}

// Recent Activity
function displayRecentActivity(payments, disputes, electricity, water) {
    const panel = findPanel("Recent activity");
    const container = panel.querySelector(".utility-empty");

    container.replaceChildren();
    container.style.display = "block";
    container.style.height = "auto";

    const activities = [];

    payments.forEach(payment => {
        activities.push({
            title: "Payment " + payment.payment_reference,
            description: payment.full_name + " · " +
                formatMoney(payment.amount) + " · " +
                payment.status,
            date: payment.payment_date,
            icon: "fa-wallet"
        });
    });

    disputes.forEach(dispute => {
        activities.push({
            title: "Dispute " + dispute.case_reference,
            description: dispute.category + " · " + dispute.status,
            date: dispute.submitted_date,
            icon: "fa-triangle-exclamation"
        });
    });

    [...electricity, ...water].forEach(reading => {
        activities.push({
            title: "Meter reading recorded",
            description: reading.room_name + " · " +
                formatNumber(reading.consumption) + " " +
                (reading.utility_type === "Electricity" ? "kWh" : "m³"),
            date: reading.reading_date,
            icon: "fa-gauge"
        });
    });

    activities.sort((a, b) =>
        String(b.date).localeCompare(String(a.date))
    );

    if (activities.length === 0) {
        container.textContent = "No recent property activity.";
        return;
    }

    activities.slice(0, 5).forEach(activity => {
        container.appendChild(createActivity(
            activity.title,
            activity.description + " · " + formatDate(activity.date),
            activity.icon
        ));
    });
}

// Priority Items
function displayAttention(joinCount, occupancyCount, payments, disputes) {
    const panel = findPanel("Needs attention");

    const existingItem = panel.querySelector(".activity-item");
    existingItem.remove();

    const actions = panel.querySelector(".admin-quick-actions");

    const pendingPayments = payments.filter(payment =>
        payment.status === "Pending"
    ).length;

    const pendingDisputes = disputes.filter(dispute =>
        ["Pending", "Under Review"].includes(dispute.status)
    ).length;

    const items = [
        [
            "Join requests",
            joinCount + " awaiting approval",
            "fa-user-plus"
        ],
        [
            "Room requests",
            occupancyCount + " awaiting approval",
            "fa-building"
        ],
        [
            "Payment verification",
            pendingPayments + " pending payments",
            "fa-wallet"
        ],
        [
            "Open disputes",
            pendingDisputes + " requiring attention",
            "fa-triangle-exclamation"
        ]
    ];

    items.forEach(([title, description, icon]) => {
        panel.insertBefore(
            createActivity(title, description, icon),
            actions
        );
    });
}

// Billing Summary
function displayBilling(summary, bills) {
    const outstandingCard = Array.from(
        document.querySelectorAll(".summary-card")
    ).find(card =>
        card.querySelector("p")?.textContent.trim() ===
        "Outstanding bills"
    );

    outstandingCard.querySelector("h2").textContent =
        formatMoney(summary.outstanding);

    outstandingCard.querySelector("small").textContent =
        "Total unpaid published bills";

    const publishedBills = bills.filter(bill =>
        ["Unpaid", "Paid"].includes(bill.bill_status)
    );

    publishedBills.sort((a, b) =>
        String(b.billing_end).localeCompare(String(a.billing_end))
    );

    const periodBox = document.querySelector(".billing-period-box");

    periodBox.querySelector("small").textContent =
        "Latest published billing period";

    periodBox.querySelector("h3").textContent =
        publishedBills.length > 0
            ? formatDate(publishedBills[0].billing_start) +
            " – " +
            formatDate(publishedBills[0].billing_end)
            : "No published bills yet";

    const panel = findPanel("Latest billing activity");
    const container = panel.querySelector(".utility-empty");

    container.replaceChildren();
    container.style.display = "block";
    container.style.height = "auto";

    const summaryGrid = document.createElement("div");
    summaryGrid.className = "summary-container";

    const values = [
        ["Total billed", formatMoney(summary.totalBilled)],
        ["Total collected", formatMoney(summary.totalPaid)],
        ["Outstanding", formatMoney(summary.outstanding)],
        ["Collection rate", formatNumber(summary.collectionRate) + "%"]
    ];

    values.forEach(([label, value]) => {
        const card = document.createElement("div");
        card.className = "summary-card";

        const text = document.createElement("p");
        text.textContent = label;

        const heading = document.createElement("h2");
        heading.textContent = value;

        card.append(text, heading);
        summaryGrid.appendChild(card);
    });

    container.appendChild(summaryGrid);

    if (publishedBills.length === 0) {
        const message = document.createElement("p");
        message.textContent = "No published billing records.";
        container.appendChild(message);
        return;
    }

    publishedBills.slice(0, 5).forEach(bill => {
        container.appendChild(createActivity(
            bill.bill_reference + " · " + bill.utility_type,
            bill.room_name + " · " +
            formatMoney(bill.total_charge) + " · " +
            bill.payment_status + " · " +
            formatDate(bill.billing_end),
            "fa-receipt"
        ));
    });
}

// Load Admin Dashboard
async function loadAdminDashboard() {
    try {
        const property = await loadPropertySwitcher();

        if (!property) {
            return;
        }

        if (property.role !== "Manager") {
            window.location.replace("properties.html");
            return;
        }

        const propertyId = encodeURIComponent(property.property_id);
        const baseURL = "/api/properties/" + propertyId;

        const [
            user,
            details,
            requests,
            analytics,
            bills,
            payments,
            disputes,
            occupancy,
            electricity,
            water
        ] = await Promise.all([
            requestDashboard("/api/user"),
            requestDashboard(baseURL),
            requestDashboard(baseURL + "/join-requests"),
            requestDashboard(baseURL + "/analytics"),
            requestDashboard(baseURL + "/bills"),
            requestDashboard(baseURL + "/payments"),
            requestDashboard(baseURL + "/disputes"),
            requestDashboard(baseURL + "/occupancy-requests"),

            Number(property.electricity_enabled)
                ? requestDashboard(baseURL + "/readings?utility=Electricity")
                : Promise.resolve({ readings: [] }),

            Number(property.water_enabled)
                ? requestDashboard(baseURL + "/readings?utility=Water")
                : Promise.resolve({ readings: [] })
        ]);

        if (details.property.role !== "Manager") {
            window.location.replace("properties.html");
            return;
        }

        const members = details.members || [];
        const rooms = details.rooms || [];
        const meters = details.meters || [];

        // User Information
        const fullName = user.fullName || "User";

        displayText(
            "welcome-message",
            "Welcome back, " + fullName.trim().split(/\s+/)[0] + "."
        );

        displayText(
            "admin-avatar",
            fullName.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(word => word.charAt(0))
                .join("")
                .toUpperCase()
        );

        // Property Information
        displayText("breadcrumb-property", property.property_name);
        displayText("admin-property-name", property.property_name);
        displayText("admin-property-type", property.property_type);
        displayText("admin-property-address", property.address);

        // Room Summary
        const occupiedRooms = rooms.filter(room =>
            room.status === "Occupied"
        ).length;

        const vacantRooms = rooms.filter(room =>
            room.status === "Vacant"
        ).length;

        displayText("total-rooms", rooms.length);

        displayText(
            "room-summary",
            occupiedRooms + " occupied · " + vacantRooms + " vacant"
        );

        // Active Tenants
        const activeTenants = members.filter(member =>
            member.role === "Tenant" && member.room_id !== null
        );

        displayText("total-tenants", activeTenants.length);

        // Pending Requests
        const joinCount = (requests.requests || []).filter(request =>
            request.status === "Pending"
        ).length;

        const occupancyCount = (occupancy.records || []).filter(request =>
            request.status === "Pending"
        ).length;

        displayText(
            "pending-requests",
            joinCount + occupancyCount
        );

        setupNavigation(propertyId);

        // Invitation Code
        const copyButton = document.getElementById("copy-invite");
        const invitationCode = details.property.invitation_code;

        copyButton.disabled = !invitationCode;

        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(invitationCode);

                dashboardMessage.textContent =
                    "Invitation code copied successfully.";

                dashboardMessage.style.color = "#4ade80";
            } catch (error) {
                dashboardMessage.textContent =
                    "Invitation code: " + invitationCode;
            }
        });

        adminContent.hidden = false;

        // Utility Overview
        const electricityRecords = (electricity.readings || []).map(record => ({
            ...record,
            utility_type: "Electricity"
        }));

        const waterRecords = (water.readings || []).map(record => ({
            ...record,
            utility_type: "Water"
        }));

        displayUtility(
            "Electricity",
            electricityRecords,
            meters,
            Boolean(Number(property.electricity_enabled))
        );

        displayUtility(
            "Water",
            waterRecords,
            meters,
            Boolean(Number(property.water_enabled))
        );

        // Billing and Activity
        displayBilling(
            analytics.summary,
            bills.records || []
        );

        displayRecentActivity(
            payments.records || [],
            disputes.records || [],
            electricityRecords,
            waterRecords
        );

        displayAttention(
            joinCount,
            occupancyCount,
            payments.records || [],
            disputes.records || []
        );

    } catch (error) {
        console.error(error);

        dashboardMessage.textContent =
            "Unable to load admin dashboard: " + error.message;

        dashboardMessage.style.color = "#ed3156";
    }
}

// Mobile Sidebar
document.getElementById("menu-button").addEventListener("click", () => {
    document.querySelector(".sidebar").classList.toggle("open");
});

// Unavailable Features
document.querySelectorAll("[data-unavailable]").forEach(link => {
    link.addEventListener("click", event => {
        if (link.hasAttribute("data-unavailable")) {
            event.preventDefault();

            dashboardMessage.textContent =
                link.textContent.trim() + " is not connected yet.";

            dashboardMessage.style.color = "#eab308";
        }
    });
});

// Logout
document.getElementById("logout-button").addEventListener(
    "click",
    async event => {
        event.preventDefault();

        try {
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            if (response.ok) {
                window.location.replace("login.html");
            } else {
                dashboardMessage.textContent = "Unable to log out.";
            }
        } catch (error) {
            dashboardMessage.textContent =
                "Unable to connect to the server.";
        }
    }
);

loadAdminDashboard();