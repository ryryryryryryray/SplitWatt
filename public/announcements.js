
// Property Information
const propertyId = new URLSearchParams(window.location.search).get("id");

let currentProperty = null;
let currentRole = "";
let announcements = [];
let currentPage = 1;
const announcementsPerPage = 6;

const announcementList = document.getElementById("announcement-list");
const announcementModal = document.getElementById("announcement-modal");
const announcementForm = document.getElementById("announcement-form");
const announcementMessage = document.getElementById("announcement-message");
const announcementError = document.getElementById("announcement-error");
const saveButton = document.getElementById("save-announcement");

// API Request
async function requestAnnouncementAPI(url, options = {}) {
    const response = await fetch(url, options);

    if (response.status === 401) {
        window.location.href = "login.html";
        throw new Error("Please log in first.");
    }

    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || "Something went wrong.");
    }

    return data;
}

// Display Message
function showAnnouncementMessage(message, isError = false) {
    announcementMessage.textContent = message;
    announcementMessage.classList.toggle("error", isError);
    announcementMessage.hidden = false;
}

// Format Date
function formatAnnouncementDate(value) {
    if (!value) {
        return "Not published";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Unavailable";
    }

    return date.toLocaleString("en-PH", {
        timeZone: "Asia/Manila",
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}

// Display Text
function displayText(id, value) {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = value;
    }
}

// Navigation Link
function connectAnnouncementLink(id, page) {
    const link = document.getElementById(id);

    if (link) {
        link.removeAttribute("data-unavailable");
        link.href = page + "?id=" + encodeURIComponent(propertyId);
    }
}

// Setup Navigation
function setupAnnouncementNavigation() {
    const isAdmin = currentRole === "Manager";
    document.body.classList.toggle("tenant-view", !isAdmin);

    connectAnnouncementLink(
        "home-link",
        isAdmin ? "admin-dashboard.html" : "user-dashboard.html"
    );

    connectAnnouncementLink(
        "electricity-link",
        isAdmin ? "electricity.html" : "tenant-electricity.html"
    );

    connectAnnouncementLink(
        "water-link",
        isAdmin ? "water.html" : "tenant-water.html"
    );

    connectAnnouncementLink(
        "billing-link",
        isAdmin ? "billing.html" : "tenant-billing.html"
    );

    connectAnnouncementLink("payments-link", "payments.html");
    connectAnnouncementLink("disputes-link", "disputes.html");
    connectAnnouncementLink("announcements-link", "announcements.html");
    connectAnnouncementLink("reports-link", "analytics.html");

    document.getElementById("electricity-link").hidden =
        !Number(currentProperty.electricity_enabled);

    document.getElementById("water-link").hidden =
        !Number(currentProperty.water_enabled);

    if (isAdmin) {
        connectAnnouncementLink("rooms-link", "rooms.html");
        connectAnnouncementLink("members-link", "members.html");

        document.getElementById("new-announcement").hidden = false;
        document.getElementById("draft-card").hidden = false;
        document.getElementById("archived-card").hidden = false;
        document.getElementById("status-filter").hidden = false;

        displayText(
            "page-description",
            "Create and manage property notices, reminders, and updates."
        );
    } else {
        document.getElementById("members-link").hidden = true;

        document.getElementById("rooms-link").href =
            "user-dashboard.html?id=" + propertyId + "#my-room";

        displayText("rooms-label", "My Room");

        displayText(
            "page-description",
            "Stay informed about property updates and important notices."
        );
    }
}

// Display Summary
function displayAnnouncementSummary() {
    const published = announcements.filter(function (record) {
        return record.status === "Published";
    }).length;

    const drafts = announcements.filter(function (record) {
        return record.status === "Draft";
    }).length;

    const archived = announcements.filter(function (record) {
        return record.status === "Archived";
    }).length;

    displayText("total-announcements", announcements.length);
    displayText("published-announcements", published);
    displayText("draft-announcements", drafts);
    displayText("archived-announcements", archived);
}

// Create Action Button
function createAnnouncementButton(label, icon, primary, callback) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = primary ? "btn-primary" : "btn-secondary";

    const buttonIcon = document.createElement("i");
    buttonIcon.className = icon;

    button.appendChild(buttonIcon);
    button.appendChild(document.createTextNode(" " + label));

    button.addEventListener("click", callback);

    return button;
}

// Create Announcement Card
function createAnnouncementCard(record) {
    const card = document.createElement("article");
    card.className = "announcement-card";

    const top = document.createElement("div");
    top.className = "announcement-top";

    const category = document.createElement("span");
    category.className = "announcement-category";
    category.textContent = record.category;

    const status = document.createElement("span");
    status.className =
        "announcement-status status-" + record.status.toLowerCase();

    status.textContent = record.status;

    top.appendChild(category);
    top.appendChild(status);

    const title = document.createElement("h3");
    title.textContent = record.title;

    const description = document.createElement("p");
    description.className = "announcement-description";
    description.textContent = record.description;

    const meta = document.createElement("div");
    meta.className = "announcement-meta";

    const author = document.createElement("span");
    author.textContent = "By " + record.author;

    const date = document.createElement("span");

    if (record.published_at) {
        date.textContent =
            "Published: " + formatAnnouncementDate(record.published_at);
    } else {
        date.textContent =
            "Created: " + formatAnnouncementDate(record.created_at);
    }

    meta.appendChild(author);
    meta.appendChild(date);

    card.appendChild(top);
    card.appendChild(title);
    card.appendChild(description);
    card.appendChild(meta);

    // Manager Actions
    if (currentRole === "Manager") {
        const actions = document.createElement("div");
        actions.className = "announcement-actions";

        if (record.status !== "Archived") {
            actions.appendChild(
                createAnnouncementButton(
                    "Edit",
                    "fa-solid fa-pen",
                    false,
                    function () {
                        openAnnouncementModal(record);
                    }
                )
            );
        }

        if (record.status === "Draft") {
            actions.appendChild(
                createAnnouncementButton(
                    "Publish",
                    "fa-solid fa-paper-plane",
                    true,
                    function () {
                        changeAnnouncementStatus(
                            record.announcement_id,
                            "Publish"
                        );
                    }
                )
            );
        }

        if (record.status !== "Archived") {
            actions.appendChild(
                createAnnouncementButton(
                    "Archive",
                    "fa-solid fa-box-archive",
                    false,
                    function () {
                        changeAnnouncementStatus(
                            record.announcement_id,
                            "Archive"
                        );
                    }
                )
            );
        }

        if (record.status === "Archived") {
            actions.appendChild(
                createAnnouncementButton(
                    "Restore",
                    "fa-solid fa-rotate-left",
                    false,
                    function () {
                        changeAnnouncementStatus(
                            record.announcement_id,
                            "Restore"
                        );
                    }
                )
            );
        }

        card.appendChild(actions);
    }

    return card;
}

// Display Announcements
function displayAnnouncements() {
    const search = document
        .getElementById("announcement-search")
        .value.trim().toLowerCase();

    const category = document.getElementById("category-filter").value;

    const status = currentRole === "Manager"
        ? document.getElementById("status-filter").value
        : "";

    const filtered = announcements.filter(function (record) {
        const matchesSearch =
            record.title.toLowerCase().includes(search) ||
            record.description.toLowerCase().includes(search) ||
            record.category.toLowerCase().includes(search);

        const matchesCategory =
            !category || record.category === category;

        const matchesStatus =
            !status || record.status === status;

        return matchesSearch && matchesCategory && matchesStatus;
    });

    // Sort Latest Announcements
    filtered.sort(function (a, b) {
        const dateA = new Date(a.published_at || a.created_at);
        const dateB = new Date(b.published_at || b.created_at);

        return dateB - dateA ||
            b.announcement_id - a.announcement_id;
    });

    announcementList.replaceChildren();

    const pagination = document.getElementById("announcement-pagination");

    if (filtered.length === 0) {
        currentPage = 1;
        pagination.hidden = true;

        const empty = document.createElement("div");
        empty.className = "announcement-empty";

        const emptyIcon = document.createElement("i");
        emptyIcon.className = "fa-solid fa-bullhorn";

        const heading = document.createElement("h3");
        heading.textContent = announcements.length === 0
            ? "No announcements yet"
            : "No matching announcements";

        const description = document.createElement("p");
        description.textContent = announcements.length === 0
            ? "Property announcements will appear here."
            : "Try changing your search or filters.";

        empty.appendChild(emptyIcon);
        empty.appendChild(heading);
        empty.appendChild(description);

        announcementList.appendChild(empty);

        return;
    }

    // Calculate Pagination
    const totalPages = Math.ceil(
        filtered.length / announcementsPerPage
    );

    currentPage = Math.max(
        1, Math.min(currentPage, totalPages)
    );

    const start = (currentPage - 1) * announcementsPerPage;

    const end = Math.min(
        start + announcementsPerPage,
        filtered.length
    );

    const pageRecords = filtered.slice(start, end);

    pageRecords.forEach(function (record) {
        announcementList.appendChild(
            createAnnouncementCard(record)
        );
    });

    displayPagination(filtered.length, totalPages, start, end);
}

// Display Pagination
function displayPagination(totalRecords, totalPages, start, end) {
    const pagination = document.getElementById("announcement-pagination");
    const pageNumbers = document.getElementById("page-numbers");
    const previousButton = document.getElementById("previous-page");
    const nextButton = document.getElementById("next-page");

    pagination.hidden = false;

    displayText(
        "pagination-info",
        "Showing " + (start + 1) + "–" + end +
        " of " + totalRecords + " announcements"
    );

    previousButton.disabled = currentPage === 1;
    nextButton.disabled = currentPage === totalPages;

    pageNumbers.replaceChildren();

    const firstPage = Math.max(
        1, Math.min(currentPage - 2, totalPages - 4)
    );

    const lastPage = Math.min(totalPages, firstPage + 4);

    for (let page = firstPage; page <= lastPage; page++) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "pagination-button";
        button.textContent = page;

        if (page === currentPage) {
            button.classList.add("active");
            button.setAttribute("aria-current", "page");
        }

        button.addEventListener("click", function () {
            currentPage = page;
            displayAnnouncements();
        });

        pageNumbers.appendChild(button);
    }
}

// Load Announcement Records
async function loadAnnouncementRecords() {
    const data = await requestAnnouncementAPI(
        "/api/properties/" + propertyId + "/announcements"
    );

    announcements = data.records;
    currentRole = data.role;

    displayAnnouncementSummary();
    displayAnnouncements();
}

// Open Announcement Form
function openAnnouncementModal(record = null) {
    if (currentRole !== "Manager") {
        return;
    }

    announcementForm.reset();
    announcementError.hidden = true;

    document.getElementById("announcement-id").value = "";

    document.getElementById("publication-group").hidden = false;

    displayText("modal-title", "New announcement");
    displayText("save-announcement", "Save announcement");

    if (record) {
        document.getElementById("announcement-id").value =
            record.announcement_id;

        document.getElementById("announcement-title").value =
            record.title;

        document.getElementById("announcement-category").value =
            record.category;

        document.getElementById("announcement-description").value =
            record.description;

        document.getElementById("publication-group").hidden = true;

        displayText("modal-title", "Edit announcement");
        displayText("save-announcement", "Save changes");
    }

    announcementModal.hidden = false;

    document.getElementById("announcement-title").focus();
}

// Close Announcement Form
function closeAnnouncementModal() {
    announcementModal.hidden = true;
    announcementForm.reset();
    announcementError.hidden = true;
}

// Save Announcement
announcementForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (currentRole !== "Manager") {
        return;
    }

    const announcementId =
        document.getElementById("announcement-id").value;

    const title =
        document.getElementById("announcement-title").value.trim();

    const category =
        document.getElementById("announcement-category").value;

    const description =
        document.getElementById("announcement-description").value.trim();

    const status =
        document.getElementById("announcement-status").value;

    announcementError.hidden = true;

    if (!title || !category || !description) {
        announcementError.textContent = "Please complete all fields.";
        announcementError.hidden = false;
        return;
    }

    const data = {
        title: title,
        category: category,
        description: description,
        status: status
    };

    let url = "/api/properties/" + propertyId + "/announcements";
    let method = "POST";

    if (announcementId) {
        url += "/" + announcementId;
        method = "PUT";
    }

    saveButton.disabled = true;
    saveButton.textContent = "Saving...";

    try {
        const result = await requestAnnouncementAPI(url, {
            method: method,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });

        closeAnnouncementModal();

        showAnnouncementMessage(result.message);

        await loadAnnouncementRecords();
    } catch (error) {
        if (announcementModal.hidden) {
            showAnnouncementMessage(error.message, true);
        } else {
            announcementError.textContent = error.message;
            announcementError.hidden = false;
        }
    } finally {
        saveButton.disabled = false;
        saveButton.textContent = announcementId
            ? "Save changes"
            : "Save announcement";
    }
});
// Confirmation Modal
function showAnnouncementConfirmation(action) {
    const modal = document.getElementById("confirmation-modal");
    const cancel = document.getElementById("confirmation-cancel");
    const submit = document.getElementById("confirmation-submit");
    const icon = document.getElementById("confirmation-icon");
    const previousFocus = document.activeElement;

    const details = {
        Publish: {
            title: "Publish announcement?",
            description: "This announcement will become visible to tenants in this property.",
            button: "Publish announcement",
            icon: "fa-solid fa-paper-plane"
        },
        Archive: {
            title: "Archive announcement?",
            description: "This announcement will no longer be visible to tenants. You can restore it later.",
            button: "Archive announcement",
            icon: "fa-solid fa-box-archive"
        },
        Restore: {
            title: "Restore announcement?",
            description: "This announcement will be restored as a draft. You can publish it again later.",
            button: "Restore announcement",
            icon: "fa-solid fa-rotate-left"
        }
    };

    const selected = details[action];

    document.getElementById("confirmation-title").textContent =
        selected.title;

    document.getElementById("confirmation-description").textContent =
        selected.description;

    submit.textContent = selected.button;
    icon.className = selected.icon;

    modal.hidden = false;
    cancel.focus();

    return new Promise(function (resolve) {
        function closeConfirmation(result) {
            modal.hidden = true;

            cancel.onclick = null;
            submit.onclick = null;
            modal.onclick = null;

            document.removeEventListener("keydown", handleKeyboard);

            if (previousFocus) {
                previousFocus.focus();
            }

            resolve(result);
        }

        function handleKeyboard(event) {
            if (event.key === "Escape") {
                closeConfirmation(false);
            }

            if (event.key === "Tab") {
                event.preventDefault();

                if (document.activeElement === cancel) {
                    submit.focus();
                } else {
                    cancel.focus();
                }
            }
        }

        cancel.onclick = function () {
            closeConfirmation(false);
        };

        submit.onclick = function () {
            closeConfirmation(true);
        };

        modal.onclick = function (event) {
            if (event.target === modal) {
                closeConfirmation(false);
            }
        };

        document.addEventListener("keydown", handleKeyboard);
    });
}
// Change Announcement Status
let changingAnnouncementStatus = false;

async function changeAnnouncementStatus(announcementId, action) {
    if (currentRole !== "Manager" || changingAnnouncementStatus) {
        return;
    }

    changingAnnouncementStatus = true;

    const confirmed = await showAnnouncementConfirmation(action);

    if (!confirmed) {
        changingAnnouncementStatus = false;
        return;
    }

    try {
        const result = await requestAnnouncementAPI(
            "/api/properties/" + propertyId +
            "/announcements/" + announcementId + "/status",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    action: action
                })
            }
        );

        showAnnouncementMessage(result.message);

        await loadAnnouncementRecords();
    } catch (error) {
        showAnnouncementMessage(error.message, true);
    } finally {
        changingAnnouncementStatus = false;
    }
}

// Load Announcements Page
async function loadAnnouncementsPage() {
    if (!propertyId ||
        !Number.isInteger(Number(propertyId)) ||
        Number(propertyId) < 1) {
        window.location.href = "properties.html";
        return;
    }

    try {
        const [user, properties] = await Promise.all([
            requestAnnouncementAPI("/api/user"),
            requestAnnouncementAPI("/api/properties")
        ]);

        currentProperty = properties.find(function (property) {
            return Number(property.property_id) === Number(propertyId);
        });

        if (!currentProperty) {
            window.location.href = "properties.html";
            return;
        }

        currentRole = currentProperty.role;

        if (typeof loadPropertySwitcher === "function") {
            await loadPropertySwitcher();
        }

        displayText(
            "selected-property",
            currentProperty.property_name
        );

        displayText(
            "selected-role",
            currentRole === "Manager"
                ? "Owner / Admin"
                : "Member / Tenant"
        );

        displayText(
            "property-initial",
            currentProperty.property_name.charAt(0).toUpperCase()
        );

        displayText(
            "breadcrumb-property",
            currentProperty.property_name
        );

        displayText(
            "user-avatar",
            user.fullName.charAt(0).toUpperCase()
        );

        await loadAnnouncementRecords();

        setupAnnouncementNavigation();

        document.getElementById("announcement-content").hidden = false;
    } catch (error) {
        showAnnouncementMessage(error.message, true);
    }
}

// New Announcement Button
document.getElementById("new-announcement")
    .addEventListener("click", function () {
        openAnnouncementModal();
    });

// Close Modal Buttons
document.getElementById("close-modal")
    .addEventListener("click", closeAnnouncementModal);

document.getElementById("cancel-announcement")
    .addEventListener("click", closeAnnouncementModal);

// Close Modal Outside
announcementModal.addEventListener("click", function (event) {
    if (event.target === announcementModal && !saveButton.disabled) {
        closeAnnouncementModal();
    }
});

// Keyboard Navigation
document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" &&
        !announcementModal.hidden &&
        !saveButton.disabled) {
        closeAnnouncementModal();
    }
});

// Search and Filters
function resetAnnouncementPage() {
    currentPage = 1;
    displayAnnouncements();
}

document.getElementById("announcement-search")
    .addEventListener("input", resetAnnouncementPage);

document.getElementById("category-filter")
    .addEventListener("change", resetAnnouncementPage);

document.getElementById("status-filter")
    .addEventListener("change", resetAnnouncementPage);

// Pagination Buttons
document.getElementById("previous-page")
    .addEventListener("click", function () {
        if (currentPage > 1) {
            currentPage--;
            displayAnnouncements();
        }
    });

document.getElementById("next-page")
    .addEventListener("click", function () {
        if (!this.disabled) {
            currentPage++;
            displayAnnouncements();
        }
    });

// Mobile Menu
document.getElementById("menu-button")
    .addEventListener("click", function () {
        document.querySelector(".sidebar").classList.toggle("open");
    });

// Unavailable Features
document.querySelectorAll("[data-unavailable]").forEach(function (link) {
    link.addEventListener("click", function (event) {
        if (link.hasAttribute("data-unavailable")) {
            event.preventDefault();
            showAnnouncementMessage(
                "This feature is not available yet.",
                true
            );
        }
    });
});

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function () {
        try {
            await requestAnnouncementAPI("/api/logout", {
                method: "POST"
            });

            window.location.href = "login.html";
        } catch (error) {
            showAnnouncementMessage(error.message, true);
        }
    });

// Initialize Page
loadAnnouncementsPage();
