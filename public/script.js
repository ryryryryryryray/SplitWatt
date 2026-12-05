// Navigation Links
const links = document.querySelectorAll("nav a");
links.forEach(function (link) {
    link.addEventListener("click", function () {
        links.forEach(function (item) {
            item.classList.remove("active");
        });
        link.classList.add("active");
    });
});

// Show and Hide Password
const passwordButtons = document.querySelectorAll(".toggle-password");
passwordButtons.forEach(function (button) {
    button.addEventListener("click", function () {
        const input = button.parentElement.querySelector("input");
        const icon = button.querySelector("i");
        if (input.type === "password") {
            input.type = "text";
            icon.classList.replace("fa-eye", "fa-eye-slash");
            button.setAttribute("aria-label", "Hide password");
        } else {
            input.type = "password";
            icon.classList.replace("fa-eye-slash", "fa-eye");
            button.setAttribute("aria-label", "Show password");
        }
    });
});

// User Registration
const registerForm = document.getElementById("register-form");

if (registerForm) {
    const agreeTerms = document.getElementById("agree-terms");
    const registerButton = document.getElementById("register-button");

    // Terms Agreement
    registerButton.disabled = !agreeTerms.checked;

    agreeTerms.addEventListener("change", function () {
        registerButton.disabled = !agreeTerms.checked;
    });

    registerForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const fullName = document.getElementById("fullname").value.trim();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const confirmPassword = document.getElementById("confirm-password").value;
        const errorMessage = document.getElementById("error-message");

        errorMessage.textContent = "";

        if (!agreeTerms.checked) {
            errorMessage.textContent = "Please agree to the Terms and Conditions and Privacy Policy.";
            return;
        }

        if (password !== confirmPassword) {
            errorMessage.textContent = "Passwords do not match.";
            return;
        }

        registerButton.disabled = true;

        try {
            const response = await fetch("/api/register", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    fullName: fullName,
                    email: email,
                    password: password,
                    agreeTerms: agreeTerms.checked
                })
            });

            const data = await response.json();

            if (response.ok) {
                const successModal = document.getElementById("register-success-modal");

                registerForm.reset();
                successModal.hidden = false;

                document.querySelector(".auth-page").inert = true;
                document.body.style.overflow = "hidden";

                document.getElementById("continue-login").focus();
            } else {
                errorMessage.textContent = data.message;
            }
        } catch (error) {
            errorMessage.textContent = "Unable to connect to the server.";
        } finally {
            registerButton.disabled = !agreeTerms.checked;
        }
    });
}

// User Login
const loginForm = document.getElementById("login-form");
if (loginForm) {
    loginForm.addEventListener("submit", async function (event) {
        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;
        const errorMessage = document.getElementById("error-message");

        errorMessage.textContent = "";

        try {
            const response = await fetch("/api/login", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    email: email,
                    password: password
                })
            });

            const data = await response.json();

            if (response.ok) {
                window.location.href = "dashboard.html";
            } else {
                errorMessage.textContent = data.message;
            }
        } catch (error) {
            errorMessage.textContent = "Unable to connect to the server.";
        }
    });
}

// Website Status
console.log("SplitWatt website loaded successfully.");