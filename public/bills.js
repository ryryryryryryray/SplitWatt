// Mobile Sidebar
const menuButton = document.getElementById("menu-button");
const sidebar = document.querySelector(".sidebar");

menuButton.addEventListener("click", function() {
    sidebar.classList.toggle("open");
});

document.addEventListener("click", function(event) {
    if (!sidebar.contains(event.target) && !menuButton.contains(event.target)) {
        sidebar.classList.remove("open");
    }
});

// Billing Elements
const filterProperty = document.getElementById("filter-property");
const filterStatus = document.getElementById("filter-status");
const billRows = document.querySelectorAll("#bill-list tr");
const noBills = document.getElementById("no-bills");

// Filter Bills
function filterBills() {
    const property = filterProperty.value;
    const status = filterStatus.value;
    let visibleCount = 0;

    billRows.forEach(function(row) {
        const matchesProperty =
            property === "All" || row.dataset.property === property;

        const matchesStatus =
            status === "All" || row.dataset.status === status;

        row.hidden = !(matchesProperty && matchesStatus);

        if (!row.hidden) {
            visibleCount++;
        }
    });

    noBills.hidden = visibleCount !== 0;
}

filterProperty.addEventListener("change", filterBills);
filterStatus.addEventListener("change", filterBills);

filterBills();