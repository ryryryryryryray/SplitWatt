// Profile Elements
const menuButton = document.getElementById("menu-button");
const sidebar = document.querySelector(".sidebar");
const profileForm = document.getElementById("profile-form");

// API Request
async function requestProfileAPI(url, options = {}) {
    const response = await fetch(url, {
        cache: "no-store",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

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

// Display Message
function showMessage(id, message, success = false) {
    const element = document.getElementById(id);

    element.textContent = message;
    element.classList.remove("success", "error");
    element.classList.add(success ? "success" : "error");
}

// Avatar Initials
function getInitials(name) {
    return name.trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(function(word) {
            return word.charAt(0).toUpperCase();
        })
        .join("");
}

// Display Profile
function displayProfile(profile) {
    const initials = getInitials(profile.full_name);

    document.getElementById("full-name").value =
        profile.full_name;

    document.getElementById("profile-email").value =
        profile.email;

    document.getElementById("display-name").textContent =
        profile.full_name;

    document.getElementById("display-email").textContent =
        profile.email;

    document.getElementById("workspace-name").textContent =
        profile.full_name;

    document.getElementById("profile-avatar").textContent =
        initials;

    document.getElementById("top-avatar").textContent =
        initials;

    document.getElementById("member-since").textContent =
        profile.member_since || "--";

    document.getElementById("property-count").textContent =
        profile.property_count;
}

// Load Profile
async function loadProfile() {
    const loading = document.getElementById("profile-loading");
    const errorMessage = document.getElementById("profile-error");
    const content = document.getElementById("profile-content");

    try {
        const profile = await requestProfileAPI("/api/profile");

        displayProfile(profile);

        content.hidden = false;
        errorMessage.hidden = true;

    } catch (error) {
        errorMessage.textContent = error.message;
        errorMessage.hidden = false;

        console.error(error);

    } finally {
        loading.hidden = true;
    }
}

// Save Profile
profileForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const button = document.getElementById("save-profile");

    const fullName =
        document.getElementById("full-name").value.trim();

    const email =
        document.getElementById("profile-email").value.trim();

    if (!fullName || !email) {
        showMessage(
            "profile-message",
            "Please complete all fields."
        );
        return;
    }

    button.disabled = true;

    try {
        const result = await requestProfileAPI("/api/profile", {
            method: "PUT",
            body: JSON.stringify({
                fullName,
                email
            })
        });

        const profile = await requestProfileAPI("/api/profile");

        displayProfile(profile);

        showMessage(
            "profile-message",
            result.message,
            true
        );

    } catch (error) {
        showMessage(
            "profile-message",
            error.message
        );

    } finally {
        button.disabled = false;
    }
});

// Mobile Sidebar
menuButton.addEventListener("click", function() {
    sidebar.classList.toggle("open");
});

document.addEventListener("click", function(event) {
    if (!sidebar.contains(event.target) &&
        !menuButton.contains(event.target)) {
        sidebar.classList.remove("open");
    }
});

// Logout
document.getElementById("logout-button")
    .addEventListener("click", async function(event) {
        event.preventDefault();

        try {
            await requestProfileAPI("/api/logout", {
                method: "POST"
            });

            window.location.replace("login.html");

        } catch (error) {
            alert(error.message);
        }
    });

// Initialize Profile
loadProfile();