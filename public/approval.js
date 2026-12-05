// Property ID
const approvalParams = new URLSearchParams(window.location.search);
const approvalPropertyId = approvalParams.get("id");

// Load Join Requests
async function loadJoinRequests() {
    if (!approvalPropertyId) {
        return;
    }

    try {
        const response = await fetch(
            "/api/properties/" +
            encodeURIComponent(approvalPropertyId) +
            "/join-requests"
        );

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        if (response.status === 403) {
            return;
        }

        if (!response.ok) {
            throw new Error("Unable to load join requests.");
        }

        const data = await response.json();
        displayJoinRequests(data.requests, data.rooms);
    } catch (error) {
        console.error(error);
    }
}

// Display Join Requests
function displayJoinRequests(requests, rooms) {
    const membersTab = document.getElementById("members");

    if (!membersTab) {
        return;
    }

    const oldPanel = document.getElementById("join-requests-panel");

    if (oldPanel) {
        oldPanel.remove();
    }

    const panel = document.createElement("div");
    panel.className = "details-panel approval-panel";
    panel.id = "join-requests-panel";

    panel.innerHTML = `
        <div class="details-heading">
            <small>JOIN REQUESTS</small>
            <h2>Pending requests (${requests.length})</h2>
        </div>
        <p id="approval-message" role="status"></p>
        <div id="request-list"></div>
    `;

    membersTab.appendChild(panel);

    const requestList = document.getElementById("request-list");

    if (requests.length === 0) {
        requestList.textContent = "No pending join requests.";
        return;
    }

    requests.forEach(function(request) {
        const card = document.createElement("div");
        card.className = "request-card";

        card.innerHTML = `
            <div class="request-header">
                <div class="request-avatar"></div>
                <div class="request-user">
                    <h3></h3>
                    <p>Requesting property access</p>
                </div>
                <span class="request-status">Pending</span>
            </div>
            <div class="form-group">
                <label>Assign room</label>
                <select class="room-select"
                    aria-label="Assign available room">
                    <option value="">Select available room</option>
                </select>
            </div>
            <div class="request-actions">
                <button class="btn-primary approve-button">
                    <i class="fa-solid fa-check"></i> Approve
                </button>
                <button class="btn-secondary reject-button">
                    <i class="fa-solid fa-xmark"></i> Reject
                </button>
            </div>
        `;

        card.querySelector("h3").textContent =
            request.full_name;

        card.querySelector(".request-avatar").textContent =
            getInitials(request.full_name);

        const roomSelect = card.querySelector(".room-select");

        rooms.forEach(function(room) {
            const option = document.createElement("option");

            option.value = room.room_id;
            option.textContent = room.room_name;

            roomSelect.appendChild(option);
        });

        const approveButton = card.querySelector(".approve-button");
        const rejectButton = card.querySelector(".reject-button");

        approveButton.disabled = rooms.length === 0;

        approveButton.addEventListener("click", function() {
            if (!roomSelect.value) {
                showApprovalMessage("Please select a room.", false);
                return;
            }

            reviewRequest(
                request.request_id,
                "Approved",
                Number(roomSelect.value)
            );
        });

        rejectButton.addEventListener("click", function() {
            if (confirm("Reject this join request?")) {
                reviewRequest(
                    request.request_id,
                    "Rejected",
                    null
                );
            }
        });

        requestList.appendChild(card);
    });
}

// Review Join Request
let reviewingRequest = false;

async function reviewRequest(requestId, action, roomId) {
    if (reviewingRequest) {
        return;
    }

    reviewingRequest = true;

    const buttons = document.querySelectorAll(
        ".request-actions button"
    );

    buttons.forEach(function(button) {
        button.disabled = true;
    });

    try {
        const response = await fetch(
            "/api/join-requests/" + requestId + "/review",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    action: action,
                    roomId: roomId
                })
            }
        );

        if (response.status === 401) {
            window.location.replace("login.html");
            return;
        }

        const data = await response.json();

        if (!response.ok) {
            showApprovalMessage(data.message, false);
            return;
        }

        // Refresh Property Information
        await loadPropertyDetails();
        await loadJoinRequests();

        // Open Members Tab
        document.querySelector(
            '[data-tab="members"]'
        ).click();

        showApprovalMessage(data.message, true);
    } catch (error) {
        console.error(error);

        showApprovalMessage(
            "Unable to process the request.",
            false
        );
    } finally {
        reviewingRequest = false;

        document.querySelectorAll(".request-card").forEach(function(card) {
            const roomSelect = card.querySelector(".room-select");

            card.querySelector(".approve-button").disabled =
                roomSelect.options.length <= 1;

            card.querySelector(".reject-button").disabled = false;
        });
    }
}

// Display Message
function showApprovalMessage(message, success) {
    const messageBox = document.getElementById("approval-message");

    if (messageBox) {
        messageBox.textContent = message;
        messageBox.style.color = success ? "#4ade80" : "#ed3156";
    }
}

loadJoinRequests();