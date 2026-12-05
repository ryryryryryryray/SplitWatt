
// Dashboard Elements
const dashboardMessage = document.getElementById("dashboard-message");
const userContent = document.getElementById("user-content");
const propertyId = new URLSearchParams(window.location.search).get("id");

// Tenant Navigation
function setupTenantNavigation() {
    const pages = {
        "Dashboard": "user-dashboard.html",
        "Billing": "tenant-billing.html",
        "Payments": "payments.html",
        "Disputes": "disputes.html",
        "Reports": "analytics.html",
        "Rooms & units": "user-dashboard.html"
    };

    document.querySelectorAll(".navigation a").forEach(function (link) {
        const name = link.textContent.trim();

        if (pages[name] && propertyId) {
            link.removeAttribute("data-unavailable");

            link.href = pages[name] +
                "?id=" + encodeURIComponent(propertyId);

            if (name === "Rooms & units") {
                link.href += "#my-room";
            }
        }
    });

    document.querySelector(".navigation").addEventListener(
        "click",
        function (event) {
            const link = event.target.closest("a");

            if (!link) {
                return;
            }

            const name = link.textContent.trim();

            if (pages[name] && propertyId) {
                event.preventDefault();
                event.stopImmediatePropagation();

                document.querySelector(".sidebar")
                    .classList.remove("open");

                if (name === "Rooms & units") {
                    document.getElementById("my-room")
                        .scrollIntoView({
                            behavior: "smooth",
                            block: "start"
                        });
                } else {
                    window.location.href = pages[name] +
                        "?id=" + encodeURIComponent(propertyId);
                }

                return;
            }

            if (link.hasAttribute("data-unavailable")) {
                event.preventDefault();

                dashboardMessage.textContent =
                    name + " is not connected yet.";

                dashboardMessage.style.color = "#eab308";
            }
        },
        true
    );
}

// Load User Dashboard
async function loadUserDashboard() {
    try {
        const property = await loadPropertySwitcher();

        if (!property) {
            return;
        }

        if (property.role !== "Tenant") {
            window.location.replace("properties.html");
            return;
        }

        const responses = await Promise.all([
            fetch("/api/user"),
            fetch(
                "/api/properties/" +
                encodeURIComponent(property.property_id) +
                "/my-room"
            )
        ]);

        if (responses.some(function (response) {
            return response.status === 401;
        })) {
            window.location.replace("login.html");
            return;
        }

        if (responses.some(function (response) {
            return response.status === 403;
        })) {
            window.location.replace("properties.html");
            return;
        }

        if (responses.some(function (response) {
            return !response.ok;
        })) {
            throw new Error("Unable to load dashboard.");
        }

        const user = await responses[0].json();
        const room = await responses[1].json();

        // User Information
        const firstName = user.fullName.trim().split(/\s+/)[0];

        document.getElementById("welcome-message").textContent =
            "Welcome back, " + firstName + ".";

        document.getElementById("user-avatar").textContent =
            user.fullName.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(function (word) {
                    return word.charAt(0);
                })
                .join("")
                .toUpperCase();

        // Property Information
        document.getElementById("breadcrumb-property").textContent =
            property.property_name;

        document.getElementById("user-property-name").textContent =
            property.property_name;

        document.getElementById("user-property-address").textContent =
            property.address;

        // Room Information
        const roomName = room.room_name || "No assigned room";

        document.getElementById("assigned-room").textContent =
            roomName;

        document.getElementById("user-room-name").textContent =
            roomName;

        // Utility Information
        document.getElementById("electricity-panel").hidden =
            !property.electricity_enabled;

        document.getElementById("water-panel").hidden =
            !property.water_enabled;

        userContent.hidden = false;

        if (window.location.hash === "#my-room") {
            document.getElementById("my-room").scrollIntoView({
                behavior: "smooth",
                block: "start"
            });
        }

        await loadOccupancyRequests();
        if (room.room_id === null) {
            submitOccupancy.disabled = true;
            requestType.disabled = true;
            targetRoom.disabled = true;
            requestReason.disabled = true;

            occupancyMessage.textContent =
                "You have checked out of this property. Your previous records remain available.";

            occupancyMessage.style.color = "#eab308";
        }
    } catch (error) {
        console.error(error);

        dashboardMessage.textContent =
            "Unable to load user dashboard.";

        dashboardMessage.style.color = "#ed3156";
    }
}

// Mobile Sidebar
const menuButton = document.getElementById("menu-button");

if (menuButton) {
    menuButton.addEventListener("click", function () {
        document.querySelector(".sidebar")
            .classList.toggle("open");
    });
}

// Logout
document.getElementById("logout-button").addEventListener(
    "click",
    async function (event) {
        event.preventDefault();

        try {
            const response = await fetch("/api/logout", {
                method: "POST"
            });

            if (response.ok) {
                window.location.replace("login.html");
            } else {
                dashboardMessage.textContent =
                    "Unable to log out.";
            }

        } catch (error) {
            dashboardMessage.textContent =
                "Unable to connect to the server.";
        }
    }
);

// Occupancy Request Elements
const occupancyForm = document.getElementById("occupancy-form");
const requestType = document.getElementById("request-type");
const targetRoom = document.getElementById("target-room");
const targetRoomGroup = document.getElementById("target-room-group");
const requestReason = document.getElementById("request-reason");
const occupancyMessage = document.getElementById("occupancy-message");
const occupancyRecords = document.getElementById("occupancy-records");
const submitOccupancy = document.getElementById("submit-occupancy");

const occupancyUrl =
    "/api/properties/" +
    encodeURIComponent(propertyId) +
    "/occupancy-requests";

// Request Type
requestType.addEventListener("change", function () {
    const isTransfer = requestType.value === "Transfer";

    targetRoomGroup.hidden = !isTransfer;
    targetRoom.required = isTransfer;

    if (!isTransfer) {
        targetRoom.value = "";
    }
});

// Load Occupancy Requests
async function loadOccupancyRequests() {
    submitOccupancy.disabled = true;

    try {
        const response = await fetch(occupancyUrl);
        const data = await response.json();

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (!response.ok) {
            throw new Error(data.message);
        }

        // Available Rooms
        targetRoom.innerHTML =
            '<option value="">Select available room</option>';

        data.rooms.forEach(function (room) {
            const option = document.createElement("option");

            option.value = room.room_id;
            option.textContent = room.room_name;

            targetRoom.appendChild(option);
        });

        // Request History
        occupancyRecords.innerHTML = "";

        if (data.records.length === 0) {
            const row = occupancyRecords.insertRow();
            const cell = row.insertCell();

            cell.colSpan = 5;
            cell.textContent = "No requests submitted yet.";
        }

        data.records.forEach(function (record) {
            const row = occupancyRecords.insertRow();

            const values = [
                record.request_type,
                record.current_room,
                record.target_room || "—",
                record.status,
                record.admin_response || "—"
            ];

            values.forEach(function (value, index) {
                const cell = row.insertCell();

                cell.textContent = value;
                cell.style.padding = "12px 8px";

                if (index === 3) {
                    if (value === "Pending") {
                        cell.style.color = "#eab308";
                    } else if (value === "Approved") {
                        cell.style.color = "#22c55e";
                    } else {
                        cell.style.color = "#ed3156";
                    }
                }
            });
        });

        // Pending Requests
        const pending = data.records.some(function (record) {
            return record.status === "Pending";
        });

        submitOccupancy.disabled = pending;

        if (pending) {
            occupancyMessage.textContent =
                "You have a request waiting for admin review.";

            occupancyMessage.style.color = "#eab308";
        } else {
            occupancyMessage.textContent = "";
        }

    } catch (error) {
        console.error(error);

        occupancyMessage.textContent =
            error.message || "Unable to load requests.";

        occupancyMessage.style.color = "#ed3156";
        submitOccupancy.disabled = true;
    }
}

// Submit Occupancy Request
occupancyForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (submitOccupancy.disabled) {
        return;
    }

    submitOccupancy.disabled = true;

    occupancyMessage.textContent = "Submitting request...";
    occupancyMessage.style.color = "#eab308";

    let submitted = false;

    try {
        const response = await fetch(occupancyUrl, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                requestType: requestType.value,
                targetRoomId: requestType.value === "Transfer"
                    ? Number(targetRoom.value)
                    : null,
                reason: requestReason.value.trim()
            })
        });

        const data = await response.json();

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (!response.ok) {
            throw new Error(data.message);
        }

        submitted = true;

        occupancyForm.reset();
        targetRoomGroup.hidden = false;
        targetRoom.required = true;

        await loadOccupancyRequests();

    } catch (error) {
        occupancyMessage.textContent =
            error.message || "Unable to submit request.";

        occupancyMessage.style.color = "#ed3156";

    } finally {
        if (!submitted) {
            submitOccupancy.disabled = false;
        }
    }
});

// Dashboard Formatting
function formatDashboardMoney(value) {
    return Number(value || 0).toLocaleString("en-PH", {
        style: "currency",
        currency: "PHP"
    });
}

function formatDashboardNumber(value) {
    return Number(value || 0).toLocaleString("en-PH", {
        maximumFractionDigits: 2
    });
}

function formatDashboardDate(value) {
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

// Dashboard API
async function requestTenantDashboard(url) {
    const response = await fetch(url, {
        cache: "no-store"
    });

    if (response.status === 401) {
        window.location.replace("login.html");
        throw new Error("Please log in.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Unable to load records.");
    }

    return data;
}

// Dashboard Cards
function displayDashboardCard(label, title, value, description) {
    const card = Array.from(
        document.querySelectorAll("#user-content .summary-card")
    ).find(function (item) {
        return item.querySelector("p").textContent.trim() === label;
    });

    if (!card) {
        return;
    }

    card.querySelector("p").textContent = title;
    card.querySelector("h2").textContent = value;
    card.querySelector("small").textContent = description;
}

// Billing Overview
function displayTenantBilling(bills, payments) {
    const unpaidBills = bills.filter(function (bill) {
        return bill.payment_status === "Unpaid";
    });

    const outstanding = unpaidBills.reduce(function (sum, bill) {
        return sum + Number(bill.total_charge);
    }, 0);

    const pendingPayments = payments.filter(function (payment) {
        return payment.status === "Pending";
    });

    displayDashboardCard(
        "Current bill",
        "Outstanding balance",
        formatDashboardMoney(outstanding),
        unpaidBills.length + " unpaid bills"
    );

    let paymentStatus = "No bills";
    let paymentDescription = "No published bills yet";

    if (pendingPayments.length > 0) {
        paymentStatus = "Pending";
        paymentDescription = "Awaiting payment verification";
    } else if (unpaidBills.length > 0) {
        paymentStatus = "Unpaid";
        paymentDescription = "Outstanding bills remaining";
    } else if (bills.length > 0) {
        paymentStatus = "Paid";
        paymentDescription = "All published bills settled";
    }

    displayDashboardCard(
        "Payment status",
        "Payment status",
        paymentStatus,
        paymentDescription
    );

    const sortedBills = [...bills].sort(function (a, b) {
        return String(b.billing_end)
            .localeCompare(String(a.billing_end));
    });

    const periodBox = document.querySelector(".billing-period-box");

    periodBox.querySelector("small").textContent =
        "Latest published billing period";

    periodBox.querySelector("h3").textContent =
        sortedBills.length > 0
            ? formatDashboardDate(sortedBills[0].billing_start) +
                " – " +
                formatDashboardDate(sortedBills[0].billing_end)
            : "No published bills yet";
}

// Open Requests
function displayOpenRequests(requests, disputes) {
    const pendingRequests = requests.filter(function (request) {
        return request.status === "Pending";
    }).length;

    const openDisputes = disputes.filter(function (dispute) {
        return ["Pending", "Under Review"].includes(dispute.status);
    }).length;

    displayDashboardCard(
        "Open requests",
        "Open requests",
        pendingRequests + openDisputes,
        pendingRequests + " room requests · " +
        openDisputes + " disputes"
    );
}

// Utility Overview
function displayTenantUtility(type, readings, enabled) {
    const panel = document.getElementById(
        type.toLowerCase() + "-panel"
    );

    panel.hidden = !enabled;

    if (!enabled) {
        return;
    }

    const unit = type === "Electricity" ? "kWh" : "m³";

    const color = type === "Electricity"
        ? "#ed3156"
        : "#38bdf8";

    const currentMonth = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit"
    }).format(new Date());

    const records = readings.filter(function (reading) {
        return String(reading.reading_date).slice(0, 7) === currentMonth;
    });

    const total = records.reduce(function (sum, reading) {
        return sum + Number(reading.consumption);
    }, 0);

    panel.querySelectorAll("h2")[1].textContent =
        records.length > 0
            ? formatDashboardNumber(total) + " " + unit
            : "-- " + unit;

    const container = panel.querySelector(".utility-empty");

    container.replaceChildren();
    container.style.display = "block";

    const description = document.createElement("p");

    description.textContent =
        "This month · All your room assignments";

    description.style.marginBottom = "16px";

    container.appendChild(description);

    if (records.length === 0) {
        const message = document.createElement("p");

        message.textContent = "No readings recorded this month.";

        container.appendChild(message);
        return;
    }

    if (typeof Chart === "undefined") {
        const message = document.createElement("p");

        message.textContent = "Consumption chart unavailable.";

        container.appendChild(message);
        return;
    }

    const dailyTotals = {};

    records.forEach(function (reading) {
        const date = String(reading.reading_date).slice(0, 10);

        dailyTotals[date] =
            (dailyTotals[date] || 0) +
            Number(reading.consumption);
    });

    const dates = Object.keys(dailyTotals).sort();

    const chartBox = document.createElement("div");
    chartBox.style.height = "220px";
    chartBox.style.position = "relative";

    const canvas = document.createElement("canvas");

    chartBox.appendChild(canvas);
    container.appendChild(chartBox);

    new Chart(canvas, {
        type: "bar",
        data: {
            labels: dates.map(formatDashboardDate),
            datasets: [{
                label: "Recorded consumption (" + unit + ")",
                data: dates.map(function (date) {
                    return dailyTotals[date];
                }),
                backgroundColor: color,
                borderRadius: 5,
                maxBarThickness: 60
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

// Find Dashboard Panel
function findTenantPanel(title) {
    return Array.from(
        document.querySelectorAll("#user-content .dashboard-panel")
    ).find(function (panel) {
        return panel.querySelector("h2")?.textContent.trim() === title;
    });
}

// Activity Item
function createTenantActivity(title, description, iconName) {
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

// Recent Activity
function displayTenantActivity(bills, payments, disputes) {
    const panel = findTenantPanel("Recent activity");
    const container = panel.querySelector(".utility-empty");

    panel.querySelector(".panel-heading p").textContent =
        "Your latest billing, payment and dispute records";

    container.replaceChildren();
    container.style.display = "block";
    container.style.height = "auto";

    const activities = [];

    bills.forEach(function (bill) {
        activities.push({
            title: bill.bill_reference + " · " + bill.utility_type,
            description: bill.room_name + " · " +
                formatDashboardMoney(bill.total_charge) + " · " +
                bill.payment_status,
            date: bill.billing_end,
            icon: "fa-receipt"
        });
    });

    payments.forEach(function (payment) {
        activities.push({
            title: "Payment " + payment.payment_reference,
            description: formatDashboardMoney(payment.amount) +
                " · " + payment.status,
            date: payment.payment_date,
            icon: "fa-wallet"
        });
    });

    disputes.forEach(function (dispute) {
        activities.push({
            title: "Dispute " + dispute.case_reference,
            description: dispute.category + " · " + dispute.status,
            date: dispute.submitted_date,
            icon: "fa-triangle-exclamation"
        });
    });

    activities.sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
    });

    if (activities.length === 0) {
        container.textContent = "No recent activity.";
        return;
    }

    activities.slice(0, 5).forEach(function (activity) {
        container.appendChild(
            createTenantActivity(
                activity.title,
                activity.description + " · " +
                    formatDashboardDate(activity.date),
                activity.icon
            )
        );
    });
}

// Load Dashboard Overview
async function loadTenantOverview() {
    if (!propertyId) {
        return;
    }

    try {
        const properties = await requestTenantDashboard(
            "/api/properties"
        );

        const property = properties.find(function (item) {
            return String(item.property_id) === String(propertyId);
        });

        if (!property || property.role !== "Tenant") {
            return;
        }

        const baseURL = "/api/properties/" +
            encodeURIComponent(propertyId);

        const electricityEnabled =
            Boolean(Number(property.electricity_enabled));

        const waterEnabled =
            Boolean(Number(property.water_enabled));

        const [
            bills,
            payments,
            disputes,
            requests,
            electricity,
            water
        ] = await Promise.all([
            requestTenantDashboard(baseURL + "/my-bills"),
            requestTenantDashboard(baseURL + "/payments"),
            requestTenantDashboard(baseURL + "/disputes"),
            requestTenantDashboard(baseURL + "/occupancy-requests"),

            electricityEnabled
                ? requestTenantDashboard(
                    baseURL + "/my-readings?utility=Electricity"
                )
                : Promise.resolve({ readings: [] }),

            waterEnabled
                ? requestTenantDashboard(
                    baseURL + "/my-readings?utility=Water"
                )
                : Promise.resolve({ readings: [] })
        ]);

        displayTenantBilling(
            bills.records,
            payments.records
        );

        displayOpenRequests(
            requests.records,
            disputes.records
        );

        displayTenantUtility(
            "Electricity",
            electricity.readings,
            electricityEnabled
        );

        displayTenantUtility(
            "Water",
            water.readings,
            waterEnabled
        );

        displayTenantActivity(
            bills.records,
            payments.records,
            disputes.records
        );

        const utilityHeading = Array.from(
            document.querySelectorAll("#user-content .panel-heading")
        ).find(function (heading) {
            return heading.querySelector("h2")?.textContent.trim() ===
                "Utility overview";
        });

        if (utilityHeading) {
            utilityHeading.querySelector("p").textContent =
                "Your recorded consumption across room assignments.";
        }

        // Account Summary
        const accountPanel = findTenantPanel("Latest announcement");

        accountPanel.querySelector("h2").textContent =
            "Account summary";

        accountPanel.querySelector(".panel-heading p").textContent =
            "Your personal billing and payment records";

        const container = accountPanel.querySelector(".utility-empty");

        container.replaceChildren();
        container.style.display = "block";
        container.style.height = "auto";

        const totalBilled = bills.records.reduce(function (sum, bill) {
            return sum + Number(bill.total_charge);
        }, 0);

        const totalPaid = payments.records
            .filter(function (payment) {
                return payment.status === "Confirmed";
            })
            .reduce(function (sum, payment) {
                return sum + Number(payment.amount);
            }, 0);

        container.appendChild(
            createTenantActivity(
                "Total billed",
                formatDashboardMoney(totalBilled),
                "fa-receipt"
            )
        );

        container.appendChild(
            createTenantActivity(
                "Total paid",
                formatDashboardMoney(totalPaid),
                "fa-wallet"
            )
        );

        container.appendChild(
            createTenantActivity(
                "Billing records",
                bills.records.length + " published bills",
                "fa-file-invoice"
            )
        );

    } catch (error) {
        console.error(error);

        dashboardMessage.textContent =
            "Unable to load dashboard overview: " + error.message;

        dashboardMessage.style.color = "#ed3156";
    }
}

// Initialize Dashboard
setupTenantNavigation();

loadUserDashboard().then(function () {
    if (!userContent.hidden) {
        loadTenantOverview();
    }
});
