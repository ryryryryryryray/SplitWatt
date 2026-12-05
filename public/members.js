
const membersContent = document.getElementById("members-content");
const dashboardMessage = document.getElementById("dashboard-message");
const reviewModal = document.getElementById("review-member-modal");
const detailsModal = document.getElementById("member-details-modal");
const inviteModal = document.getElementById("invite-member-modal");

let currentProperty = null;
let allMembers = [];
let pendingRequests = [];
let availableRooms = [];
let allRooms = [];
let allAssignments = [];
let assignmentLoadError = "";
let selectedRequest = null;
let reviewingRequest = false;

// API Request
async function requestAPI(url, options = {}) {
    const response = await fetch(url, options);
    const data = await response.json();

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Please log in first.");
    }

    if (!response.ok) {
        throw new Error(data.message || "Unable to process request.");
    }

    return data;
}

// Display Message
function showMessage(message, isError = false) {
    dashboardMessage.textContent = message;
    dashboardMessage.style.color = isError ? "#ed3156" : "#4ade80";
}

// Format Date
function formatDate(value) {
    if (!value) {
        return "—";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleDateString("en-PH", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "Asia/Manila"
    });
}

// Navigation
function setupNavigation() {
    const links = {
        "admin-home-link": "admin-dashboard.html",
        "electricity-link": "electricity.html",
        "water-link": "water.html",
        "billing-link": "billing.html",
        "payments-link": "payments.html",
        "disputes-link": "disputes.html",
        "rooms-link": "rooms.html",
        "members-link": "members.html",
        "reports-link": "analytics.html"
    };

    Object.entries(links).forEach(function ([id, page]) {
        const link = document.getElementById(id);

        if (link) {
            link.href = page + "?id=" + currentProperty.property_id;
            link.removeAttribute("data-unavailable");
        }
    });
}

// Load Members Page
async function loadMembersPage() {
    try {
        currentProperty = await loadPropertySwitcher();

        if (!currentProperty || currentProperty.role !== "Manager") {
            window.location.href = "properties.html";
            return;
        }

        const user = await requestAPI("/api/user");

        document.getElementById("breadcrumb-property").textContent =
            currentProperty.property_name;

        document.getElementById("admin-avatar").textContent =
            user.fullName
                .trim()
                .split(/\s+/)
                .slice(0, 2)
                .map(name => name.charAt(0))
                .join("")
                .toUpperCase();

        setupNavigation();

        await loadMemberRecords();

        membersContent.hidden = false;

        document.getElementById("export-members").disabled = false;

        document.getElementById("invite-member").disabled =
            !currentProperty.invitation_code;

    } catch (error) {
        showMessage(error.message, true);
    }
}

// Load Member Records
async function loadMemberRecords() {
    const propertyId = currentProperty.property_id;

    const [propertyData, requestData] = await Promise.all([
        requestAPI("/api/properties/" + propertyId),
        requestAPI("/api/properties/" + propertyId + "/join-requests")
    ]);

    allMembers = propertyData.members.filter(function (member) {
        return member.role === "Tenant";
    });

    allRooms = propertyData.rooms;
    pendingRequests = requestData.requests;
    availableRooms = requestData.rooms;

    displaySummary();
    displayMembers();

    await loadAssignmentRecords();
    await loadRoomRequests();
}

// Member Summary
function displaySummary() {
    const occupiedRooms = allRooms.filter(function (room) {
        return room.status === "Occupied";
    }).length;

    const activeMembers = allMembers.filter(function (member) {
        return member.room_id !== null;
    }).length;

    document.getElementById("active-members-label").textContent =
        activeMembers + " ACTIVE MEMBERS";

    document.getElementById("active-members").textContent =
        activeMembers;

    document.getElementById("pending-requests").textContent =
        pendingRequests.length;

    document.getElementById("occupied-rooms").textContent =
        occupiedRooms;

    document.getElementById("occupancy-description").textContent =
        "Out of " + allRooms.length + " rooms";
}

// Combine Member Records
function getMemberRecords() {
    const active = allMembers.map(function (member) {
        return {
            ...member,
            membership: member.room_id === null
                ? "Former Occupant"
                : "Active",
            recordDate: member.joined_date
        };
    });

    const pending = pendingRequests.map(function (request) {
        return {
            ...request,
            room_name: "Unassigned",
            membership: "Pending",
            recordDate: request.requested_at
        };
    });

    return [...pending, ...active];
}

// Search and Filter Members
function getFilteredMembers() {
    const search = document.getElementById("member-search")
        .value.trim().toLowerCase();

    const status = document.getElementById("member-filter").value;

    return getMemberRecords().filter(function (member) {
        const searchable = [
            member.full_name,
            member.email,
            member.room_name,
            member.membership
        ].filter(Boolean).join(" ").toLowerCase();

        const matchesSearch = searchable.includes(search);

        const matchesStatus =
            status === "All" || member.membership === status;

        return matchesSearch && matchesStatus;
    });
}

// Display Members
function displayMembers() {
    const records = getFilteredMembers();
    const tbody = document.getElementById("member-records");

    tbody.replaceChildren();

    document.getElementById("record-count").textContent =
        records.length + " records shown";

    if (records.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent = "No member records found.";
        cell.style.textAlign = "center";
        cell.style.padding = "30px";

        row.appendChild(cell);
        tbody.appendChild(row);

        return;
    }

    records.forEach(function (member) {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");
        nameCell.textContent = member.full_name;

        const roomCell = document.createElement("td");
        roomCell.textContent = member.room_name || "Unassigned";

        const dateCell = document.createElement("td");
        dateCell.textContent = formatDate(member.recordDate);

        const statusCell = document.createElement("td");
        const status = document.createElement("span");

        if (member.membership === "Active") {
            status.className = "member-status member-active";
        } else if (member.membership === "Former Occupant") {
            status.className = "member-status assignment-completed";
        } else {
            status.className = "member-status member-pending";
        }

        status.textContent = member.membership;
        statusCell.appendChild(status);

        const actionCell = document.createElement("td");
        const button = document.createElement("button");

        button.type = "button";
        button.className = "member-action";

        if (member.membership === "Pending") {
            button.textContent = "Review request";

            button.addEventListener("click", function () {
                openReviewModal(member);
            });
        } else {
            button.textContent = "View";

            button.addEventListener("click", function () {
                openMemberDetails(member);
            });
        }

        actionCell.appendChild(button);

        row.append(
            nameCell,
            roomCell,
            dateCell,
            statusCell,
            actionCell
        );

        tbody.appendChild(row);
    });
}

// Open Review Request
function openReviewModal(request) {
    selectedRequest = request;

    document.getElementById("request-member-name").value =
        request.full_name;

    document.getElementById("request-date").value =
        formatDate(request.requested_at);

    document.getElementById("review-error").textContent = "";

    const roomSelect = document.getElementById("assigned-room");

    roomSelect.replaceChildren(
        new Option("Select available room", "")
    );

    availableRooms.forEach(function (room) {
        roomSelect.add(
            new Option(room.room_name, room.room_id)
        );
    });

    document.getElementById("approve-member").disabled =
        availableRooms.length === 0;

    if (availableRooms.length === 0) {
        document.getElementById("review-error").textContent =
            "No vacant rooms are available.";
    }

    reviewModal.showModal();
}

// Review Join Request
async function reviewRequest(action) {
    if (!selectedRequest || reviewingRequest) {
        return;
    }

    const roomId = Number(
        document.getElementById("assigned-room").value
    );

    const errorMessage = document.getElementById("review-error");
    const approveButton = document.getElementById("approve-member");
    const rejectButton = document.getElementById("reject-member");

    errorMessage.textContent = "";

    if (action === "Approved" && roomId < 1) {
        errorMessage.textContent = "Please select an available room.";
        return;
    }

    if (action === "Rejected") {
        const confirmed = window.confirm(
            "Are you sure you want to reject this join request?"
        );

        if (!confirmed) {
            return;
        }
    }

    reviewingRequest = true;
    approveButton.disabled = true;
    rejectButton.disabled = true;

    try {
        const data = await requestAPI(
            "/api/join-requests/" +
            selectedRequest.request_id +
            "/review",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    action: action,
                    roomId: action === "Approved" ? roomId : null
                })
            }
        );

        reviewModal.close();
        selectedRequest = null;

        showMessage(data.message);

        try {
            await loadMemberRecords();
        } catch (error) {
            showMessage(
                data.message + " Refresh the page to view the records.",
                true
            );
        }

    } catch (error) {
        errorMessage.textContent = error.message;
    } finally {
        reviewingRequest = false;
        approveButton.disabled = availableRooms.length === 0;
        rejectButton.disabled = false;
    }
}

// Approve Member
document.getElementById("review-member-form")
    .addEventListener("submit", function (event) {
        event.preventDefault();
        reviewRequest("Approved");
    });

// Reject Member
document.getElementById("reject-member")
    .addEventListener("click", function () {
        reviewRequest("Rejected");
    });

// Close Review Modal
document.getElementById("close-review-modal")
    .addEventListener("click", function () {
        if (!reviewingRequest) {
            reviewModal.close();
        }
    });

reviewModal.addEventListener("cancel", function (event) {
    if (reviewingRequest) {
        event.preventDefault();
    }
});

// Member Details
function openMemberDetails(member) {
    document.getElementById("detail-member-name").value =
        member.full_name;

    document.getElementById("detail-member-email").value =
        member.email || "Not available";

    document.getElementById("detail-member-room").value =
        member.room_name || "Unassigned";

    document.getElementById("detail-member-date").value =
        formatDate(member.joined_date);

    document.getElementById("detail-member-status").value =
        member.membership;

    detailsModal.showModal();
}

document.getElementById("close-member-details")
    .addEventListener("click", function () {
        detailsModal.close();
    });

document.getElementById("cancel-member-details")
    .addEventListener("click", function () {
        detailsModal.close();
    });

// Invite Member
document.getElementById("invite-member")
    .addEventListener("click", function () {
        document.getElementById("property-invite-code").value =
            currentProperty.invitation_code;

        document.getElementById("invite-message").textContent = "";

        inviteModal.showModal();
    });

document.getElementById("close-invite-modal")
    .addEventListener("click", function () {
        inviteModal.close();
    });

// Copy Invitation Code
document.getElementById("copy-invite-code")
    .addEventListener("click", async function () {
        const code = document.getElementById("property-invite-code");
        const message = document.getElementById("invite-message");

        try {
            await navigator.clipboard.writeText(code.value);

            message.textContent = "Invitation code copied!";
            message.style.color = "#4ade80";
        } catch (error) {
            code.select();

            message.textContent =
                "Select and copy the invitation code manually.";
        }
    });

// Member Filters
document.getElementById("member-search")
    .addEventListener("input", displayMembers);

document.getElementById("member-filter")
    .addEventListener("change", displayMembers);

// CSV Export
function csvValue(value) {
    let text = String(value ?? "");

    if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

document.getElementById("export-members")
    .addEventListener("click", function () {
        const records = getFilteredMembers();

        if (records.length === 0) {
            showMessage("No member records to export.", true);
            return;
        }

        const rows = [
            [
                "Member",
                "Email",
                "Room",
                "Joined or Requested",
                "Membership"
            ]
        ];

        records.forEach(function (member) {
            rows.push([
                member.full_name,
                member.email || "",
                member.room_name || "Unassigned",
                formatDate(member.recordDate),
                member.membership
            ]);
        });

        const csv = rows.map(function (row) {
            return row.map(csvValue).join(",");
        }).join("\r\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "splitwatt-members.csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(function () {
            URL.revokeObjectURL(url);
        }, 1000);
    });

// Load Assignment Records
async function loadAssignmentRecords() {
    assignmentLoadError = "";

    try {
        const data = await requestAPI(
            "/api/properties/" +
            currentProperty.property_id +
            "/assignments"
        );

        allAssignments = data.records;

        displayAssignmentSummary();
        displayAssignments();

    } catch (error) {
        allAssignments = [];
        assignmentLoadError = error.message;

        document.getElementById("active-occupants").textContent = "--";
        document.getElementById("completed-stays").textContent = "--";
        document.getElementById("total-assignments").textContent = "--";

        displayAssignments();
    }
}

// Assignment Summary
function displayAssignmentSummary() {
    const active = allAssignments.filter(function (record) {
        return record.status === "Active";
    }).length;

    const completed = allAssignments.filter(function (record) {
        return record.status === "Completed";
    }).length;

    document.getElementById("active-occupants").textContent =
        active;

    document.getElementById("completed-stays").textContent =
        completed;

    document.getElementById("total-assignments").textContent =
        allAssignments.length;
}

// Search and Filter Assignments
function getFilteredAssignments() {
    const search = document.getElementById("assignment-search")
        .value.trim().toLowerCase();

    const status = document.getElementById("assignment-filter").value;

    return allAssignments.filter(function (record) {
        const searchable = [
            record.full_name,
            record.room_name,
            record.status
        ].filter(Boolean).join(" ").toLowerCase();

        const matchesSearch = searchable.includes(search);

        const matchesStatus =
            status === "All" || record.status === status;

        return matchesSearch && matchesStatus;
    });
}

// Display Assignment Records
function displayAssignments() {
    const records = getFilteredAssignments();
    const tbody = document.getElementById("assignment-records");

    tbody.replaceChildren();

    document.getElementById("assignment-count").textContent =
        assignmentLoadError
            ? "Unable to load records"
            : records.length + " records shown";

    if (assignmentLoadError || records.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.colSpan = 5;
        cell.textContent =
            assignmentLoadError || "No assignment records found.";

        cell.style.textAlign = "center";
        cell.style.padding = "30px";

        row.appendChild(cell);
        tbody.appendChild(row);

        return;
    }

    records.forEach(function (record) {
        const row = document.createElement("tr");

        const nameCell = document.createElement("td");
        nameCell.textContent = record.full_name;

        const roomCell = document.createElement("td");
        roomCell.textContent = record.room_name;

        const checkInCell = document.createElement("td");
        checkInCell.textContent = formatDate(record.check_in_date);

        const checkOutCell = document.createElement("td");
        checkOutCell.textContent = formatDate(record.check_out_date);

        const statusCell = document.createElement("td");
        const status = document.createElement("span");

        status.className = record.status === "Active"
            ? "member-status member-active"
            : "member-status assignment-completed";

        status.textContent = record.status;

        statusCell.appendChild(status);

        row.append(
            nameCell,
            roomCell,
            checkInCell,
            checkOutCell,
            statusCell
        );

        tbody.appendChild(row);
    });
}

// Assignment Filters
document.getElementById("assignment-search")
    .addEventListener("input", displayAssignments);

document.getElementById("assignment-filter")
    .addEventListener("change", displayAssignments);

// Mobile Navigation
document.getElementById("menu-button")
    .addEventListener("click", function () {
        document.querySelector(".sidebar")
            .classList.toggle("open");
    });

// Unavailable Navigation
document.querySelector(".navigation")
    .addEventListener("click", function (event) {
        const link = event.target.closest("a[data-unavailable]");

        if (link) {
            event.preventDefault();
            showMessage("This module is not yet available.", true);
        }
    });

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function (event) {
        event.preventDefault();

        try {
            await requestAPI("/api/logout", {
                method: "POST"
            });

            window.location.href = "login.html";
        } catch (error) {
            showMessage(error.message, true);
        }
    });
// Load Room Requests
async function loadRoomRequests() {
    const tbody = document.getElementById("room-request-records");

    tbody.replaceChildren();

    try {
        const data = await requestAPI(
            "/api/properties/" +
            currentProperty.property_id +
            "/occupancy-requests"
        );

        if (data.records.length === 0) {
            const row = tbody.insertRow();
            const cell = row.insertCell();

            cell.colSpan = 7;
            cell.textContent = "No room requests found.";
            return;
        }

        data.records.forEach(function (record) {
            const row = tbody.insertRow();

            const values = [
                record.full_name,
                record.request_type,
                record.current_room,
                record.target_room || "—",
                record.reason,
                record.status
            ];

            values.forEach(function (value, index) {
                const cell = row.insertCell();
                cell.textContent = value;

                if (index === 5) {
                    if (value === "Pending") {
                        cell.style.color = "#eab308";
                    } else if (value === "Approved") {
                        cell.style.color = "#22c55e";
                    } else {
                        cell.style.color = "#ed3156";
                    }
                }
            });

            const actionCell = row.insertCell();

            if (record.status === "Pending") {
                const button = document.createElement("button");

                button.type = "button";
                button.className = "btn-secondary";
                button.textContent = "Review";
                button.addEventListener("click", function () {
                    openRoomRequest(record);
                });

                actionCell.appendChild(button);
            } else {
                actionCell.textContent = "Reviewed";
            }
        });

    } catch (error) {
        const row = tbody.insertRow();
        const cell = row.insertCell();

        cell.colSpan = 7;
        cell.textContent = error.message;
        cell.style.color = "#ed3156";
    }
}
// Room Request Elements
const roomRequestModal = document.getElementById("room-request-modal");
const roomReviewForm = document.getElementById("room-review-form");
const roomReviewError = document.getElementById("room-review-error");

let selectedRoomRequest = null;

// Open Room Request
function openRoomRequest(record) {
    selectedRoomRequest = record;

    roomReviewForm.reset();
    roomReviewError.textContent = "";

    document.getElementById("room-review-member").value =
        record.full_name;

    document.getElementById("room-review-type").value =
        record.request_type;

    document.getElementById("room-review-current").value =
        record.current_room;

    document.getElementById("room-review-target").value =
        record.target_room || "Not applicable";

    document.getElementById("room-review-reason").value =
        record.reason;

    roomRequestModal.showModal();
}

// Close Room Request
document.getElementById("close-room-request")
    .addEventListener("click", function () {
        roomRequestModal.close();
        selectedRoomRequest = null;
    });

// Approve Room Request
roomReviewForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (!selectedRoomRequest) {
        return;
    }

    const response = document
        .getElementById("room-review-response")
        .value.trim();

    if (response.length < 5 || response.length > 1000) {
        roomReviewError.textContent =
            "Enter a response with 5 to 1000 characters.";
        return;
    }

    const button = document.getElementById("approve-room-request");
    const rejectButton = document.getElementById("reject-room-request");

    button.disabled = true;
    rejectButton.disabled = true;
    roomReviewError.textContent = "";

    try {
        await requestAPI(
            "/api/properties/" +
            currentProperty.property_id +
            "/occupancy-requests/" +
            selectedRoomRequest.request_id +
            "/approve",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    response: response
                })
            }
        );

        roomRequestModal.close();
        selectedRoomRequest = null;

        await loadMemberRecords();

        showMessage("Room request approved successfully.");

    } catch (error) {
        roomReviewError.textContent = error.message;

    } finally {
        button.disabled = false;
        rejectButton.disabled = false;
    }
});
// Reject Room Request
document.getElementById("reject-room-request")
    .addEventListener("click", async function () {
        if (!selectedRoomRequest) {
            return;
        }

        const response = document
            .getElementById("room-review-response")
            .value.trim();

        if (response.length < 5 || response.length > 1000) {
            roomReviewError.textContent =
                "Enter a response with 5 to 1000 characters.";
            return;
        }

        const button = document.getElementById(
            "reject-room-request"
        );

        button.disabled = true;
        roomReviewError.textContent = "";

        try {
            await requestAPI(
                "/api/properties/" +
                currentProperty.property_id +
                "/occupancy-requests/" +
                selectedRoomRequest.request_id +
                "/reject",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        response: response
                    })
                }
            );

            roomRequestModal.close();
            selectedRoomRequest = null;

            await loadRoomRequests();

            showMessage("Room request rejected successfully.");

        } catch (error) {
            roomReviewError.textContent = error.message;

        } finally {
            button.disabled = false;
        }
    });
loadMembersPage();
