
"use strict";

/* =========================================================
   DATAFLOW 360 — MAIN JAVASCRIPT
   File: frontend/app.js
   ========================================================= */

/* -------------------- CONFIGURATION -------------------- */

const API_BASE_URL = "http://127.0.0.1:5000";

const HISTORY_STORAGE_KEY = "dataFlowHistory";
const REPORT_STORAGE_KEY = "dataFlowLatestReport";
const USER_STORAGE_KEY = "dataFlowUser";

const PROFILE_MENU_SELECTOR =
    ".profile-dropdown, .header-profile-dropdown";

let authenticationPromise = null;
let logoutInProgress = false;

let latestRecords = [];
let validRecords = [];

let validateButton = null;
let downloadButton = null;


/* -------------------- DOM ELEMENTS -------------------- */

const csvFileInput = document.getElementById("csvFile");
const uploadButton = document.getElementById("uploadButton");
const fileNameElement = document.getElementById("fileName");
const transactionTable = document.getElementById("transactionTable");
const uploadBox = document.getElementById("uploadBox");


/* -------------------- PAGE SECURITY -------------------- */

// Hide protected page content until the server verifies the session.
document.documentElement.style.visibility = "hidden";


function redirectToLogin() {
    sessionStorage.removeItem(USER_STORAGE_KEY);

    document.documentElement.style.visibility = "hidden";

    if (!window.location.pathname.endsWith("/login.html")) {
        window.location.replace("login.html");
    }
}


async function checkAuthentication() {

    // Avoid sending multiple session requests at the same time.
    if (authenticationPromise) {
        return authenticationPromise;
    }

    authenticationPromise = (async () => {

        try {
            const response = await fetch(`${API_BASE_URL}/session`, {
                method: "GET",
                credentials: "include",
                cache: "no-store"
            });

            if (!response.ok) {
                redirectToLogin();
                return false;
            }

            const data = await response.json();

            if (!data.logged_in || !data.user) {
                redirectToLogin();
                return false;
            }

            sessionStorage.setItem(
                USER_STORAGE_KEY,
                JSON.stringify(data.user)
            );

            updateProfileInformation(data.user);

            document.documentElement.style.visibility = "visible";

            return true;

        } catch (error) {

            console.error("Authentication error:", error);

            redirectToLogin();

            return false;
        }
    })();

    try {
        return await authenticationPromise;
    } finally {
        authenticationPromise = null;
    }
}


/* -------------------- PROFILE INFORMATION -------------------- */

function updateProfileInformation(user) {

    if (!user) return;

    const userName = user.name || "Admin User";
    const userRole = user.role || "Administrator";

    document.querySelectorAll(".profile-name").forEach(element => {
        element.textContent = userName;
    });

    document.querySelectorAll(".profile-role").forEach(element => {
        element.textContent = userRole;
    });

    document.querySelectorAll(".profile strong").forEach(element => {
        element.textContent = userName;
    });

    document.querySelectorAll(".profile small").forEach(element => {
        element.textContent = userRole;
    });

    document.querySelectorAll(".avatar").forEach(element => {
        element.textContent = userName.charAt(0).toUpperCase();
    });
}


/* -------------------- LOGOUT -------------------- */

async function performLogout(event) {

    if (event) {
        event.preventDefault();
    }

    if (logoutInProgress) return;

    logoutInProgress = true;

    try {

        const response = await fetch(`${API_BASE_URL}/logout`, {
            method: "POST",
            credentials: "include",
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error("Logout request failed.");
        }

        sessionStorage.removeItem(USER_STORAGE_KEY);

        document.documentElement.style.visibility = "hidden";

        window.location.replace("login.html");

    } catch (error) {

        console.error("Logout error:", error);

        logoutInProgress = false;

        showNotification(
            "Unable to logout. Please try again.",
            "error"
        );
    }
}


/* -------------------- ADMIN DROPDOWN FIX -------------------- */

// Use the native <details> and <summary> behaviour.
// Do not manually toggle menu.open when the summary is clicked.

function initializeProfileMenus() {

    const profileMenus = document.querySelectorAll(
        PROFILE_MENU_SELECTOR
    );

    profileMenus.forEach(menu => {

        menu.addEventListener("toggle", () => {

            // Only one Admin menu should remain open.
            if (menu.open) {

                document.querySelectorAll(
                    PROFILE_MENU_SELECTOR
                ).forEach(otherMenu => {

                    if (otherMenu !== menu) {
                        otherMenu.open = false;
                    }

                });
            }
        });

    });

}


// Handle logout clicks and clicks outside the Admin menus.
document.addEventListener("click", event => {

    const target = event.target;

    if (!(target instanceof Element)) return;

    const logoutLink = target.closest(
        "#logoutButton, .logout-link, [data-action='logout']"
    );

    if (logoutLink) {
        performLogout(event);
        return;
    }

    // Close menus only when the user clicks outside them.
    if (!target.closest(PROFILE_MENU_SELECTOR)) {

        document.querySelectorAll(
            PROFILE_MENU_SELECTOR
        ).forEach(menu => {
            menu.open = false;
        });

    }

});


// Close Admin menus using the Escape key.
document.addEventListener("keydown", event => {

    if (event.key === "Escape") {

        document.querySelectorAll(
            PROFILE_MENU_SELECTOR
        ).forEach(menu => {
            menu.open = false;
        });

    }

});


/* -------------------- NOTIFICATIONS -------------------- */

function showNotification(message, type = "success") {

    const existingNotification =
        document.querySelector(".dataflow-notification");

    if (existingNotification) {
        existingNotification.remove();
    }

    const notification = document.createElement("div");

    notification.className = "dataflow-notification";

    notification.textContent = message;

    notification.style.position = "fixed";
    notification.style.top = "20px";
    notification.style.right = "20px";
    notification.style.padding = "14px 22px";
    notification.style.borderRadius = "8px";
    notification.style.color = "#ffffff";
    notification.style.fontSize = "14px";
    notification.style.fontWeight = "600";
    notification.style.zIndex = "99999";
    notification.style.boxShadow =
        "0 4px 15px rgba(0,0,0,0.15)";

    notification.style.background =
        type === "error" ? "#dc3545" : "#198754";

    document.body.appendChild(notification);

    setTimeout(() => {
        notification.remove();
    }, 3500);
}


/* -------------------- LOCAL STORAGE -------------------- */

function readStorage(key, fallbackValue) {

    try {

        const storedValue = localStorage.getItem(key);

        if (!storedValue) {
            return fallbackValue;
        }

        return JSON.parse(storedValue);

    } catch (error) {

        console.error(`Could not read ${key}:`, error);

        return fallbackValue;
    }
}


function getUploadHistory() {

    const history = readStorage(
        HISTORY_STORAGE_KEY,
        []
    );

    return Array.isArray(history) ? history : [];
}


function getLatestReport() {

    return readStorage(
        REPORT_STORAGE_KEY,
        null
    );
}


/* -------------------- DASHBOARD STATISTICS -------------------- */

function updateStatistics(report) {

    if (!report) return;

    const total =
        report.total_records ??
        report.totalRecords ??
        0;

    const valid =
        report.valid_records ??
        report.validRecords ??
        0;

    const invalid =
        report.invalid_records ??
        report.invalidRecords ??
        0;

    const duplicates =
        report.duplicate_records ??
        report.duplicateRecords ??
        0;

    const statistics = {
        totalRecords: total,
        validRecords: valid,
        invalidRecords: invalid,
        duplicateRecords: duplicates
    };

    Object.entries(statistics).forEach(([id, value]) => {

        const element = document.getElementById(id);

        if (element) {
            element.textContent = value;
        }

    });

}


/* -------------------- TRANSACTION TABLE -------------------- */

function displayRecords(records) {

    if (!transactionTable) return;

    const tableBody =
        transactionTable.querySelector("tbody") ||
        transactionTable;

    tableBody.innerHTML = "";

    if (!Array.isArray(records) || records.length === 0) {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.textContent = "No transaction records available.";
        cell.colSpan = 5;

        row.appendChild(cell);
        tableBody.appendChild(row);

        return;
    }

    records.forEach(record => {

        const row = document.createElement("tr");

        const transactionId =
            record.transaction_id ??
            record.transactionId ??
            "-";

        const amount =
            record.amount ?? "-";

        const date =
            record.date ?? "-";

        const status =
            record.status ?? "Unknown";

        const issue =
            record.issue ??
            record.error ??
            record.message ??
            "-";

        const values = [
            transactionId,
            amount,
            date,
            status,
            issue
        ];

        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = String(value);

            row.appendChild(cell);

        });

        tableBody.appendChild(row);

    });

}


/* -------------------- SAVE VALIDATION RESULTS -------------------- */

function saveValidationData(report) {

    const history = getUploadHistory();

    const historyEntry = {
        upload_date: new Date().toLocaleString(),
        file_name: report.file_name || "CSV Upload",
        total_records: report.total_records ?? 0,
        valid_records: report.valid_records ?? 0,
        invalid_records: report.invalid_records ?? 0,
        duplicate_records: report.duplicate_records ?? 0,
        records: report.records || []
    };

    history.unshift(historyEntry);

    // Keep the latest 100 uploads.
    localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(history.slice(0, 100))
    );

    localStorage.setItem(
        REPORT_STORAGE_KEY,
        JSON.stringify(report)
    );

}


/* -------------------- RESTORE SAVED DATA -------------------- */

function restoreSavedData() {

    const report = getLatestReport();

    if (!report) return;

    updateStatistics(report);

    if (Array.isArray(report.records)) {

        latestRecords = report.records;

        validRecords = report.records.filter(record => {
            return String(record.status || "").toLowerCase()
                === "valid";
        });

        displayRecords(report.records);
    }

}


/* -------------------- RESET VALIDATION SCREEN -------------------- */

function resetValidationScreen() {

    latestRecords = [];
    validRecords = [];

    const statisticsIds = [
        "totalRecords",
        "validRecords",
        "invalidRecords",
        "duplicateRecords"
    ];

    statisticsIds.forEach(id => {

        const element = document.getElementById(id);

        if (element) {
            element.textContent = "0";
        }

    });

    if (transactionTable) {
        displayRecords([]);
    }

    if (downloadButton) {
        downloadButton.style.display = "none";
    }

}


/* -------------------- CSV VALIDATION BUTTONS -------------------- */

function initializeValidationButtons() {

    if (!uploadBox || !csvFileInput) return;

    // Create Validate CSV button.
    validateButton = document.createElement("button");

    validateButton.type = "button";
    validateButton.id = "validateCsvButton";
    validateButton.textContent = "Validate CSV";

    validateButton.style.marginTop = "15px";
    validateButton.style.padding = "11px 22px";
    validateButton.style.background = "#C8102E";
    validateButton.style.color = "#ffffff";
    validateButton.style.border = "none";
    validateButton.style.borderRadius = "6px";
    validateButton.style.cursor = "pointer";

    // Create Download Clean CSV button.
    downloadButton = document.createElement("button");

    downloadButton.type = "button";
    downloadButton.id = "downloadCleanCsvButton";
    downloadButton.textContent = "Download Clean CSV";

    downloadButton.style.marginTop = "15px";
    downloadButton.style.marginLeft = "10px";
    downloadButton.style.padding = "11px 22px";
    downloadButton.style.background = "#198754";
    downloadButton.style.color = "#ffffff";
    downloadButton.style.border = "none";
    downloadButton.style.borderRadius = "6px";
    downloadButton.style.cursor = "pointer";
    downloadButton.style.display = "none";

    uploadBox.appendChild(validateButton);
    uploadBox.appendChild(downloadButton);

    validateButton.addEventListener(
        "click",
        validateSelectedCSV
    );

    downloadButton.addEventListener(
        "click",
        downloadCleanCSV
    );

    csvFileInput.addEventListener("change", () => {

        const file = csvFileInput.files[0];

        resetValidationScreen();

        if (file) {

            if (fileNameElement) {
                fileNameElement.textContent = file.name;
            }

        } else if (fileNameElement) {

            fileNameElement.textContent = "No file selected";

        }

    });

    // If the existing upload button is present, use it
    // to open the CSV file picker.
    if (uploadButton) {

        uploadButton.addEventListener("click", event => {

            event.preventDefault();

            csvFileInput.click();

        });

    }

}


/* -------------------- VALIDATE CSV -------------------- */

async function validateSelectedCSV() {

    if (!csvFileInput || !csvFileInput.files.length) {

        showNotification(
            "Please select a CSV file first.",
            "error"
        );

        return;
    }

    const file = csvFileInput.files[0];

    if (!file.name.toLowerCase().endsWith(".csv")) {

        showNotification(
            "Please select a valid CSV file.",
            "error"
        );

        return;
    }

    const formData = new FormData();

    formData.append("file", file);

    validateButton.disabled = true;
    validateButton.textContent = "Validating...";

    try {

        const response = await fetch(
            `${API_BASE_URL}/validate`,
            {
                method: "POST",
                credentials: "include",
                cache: "no-store",
                body: formData
            }
        );

        if (response.status === 401) {

            redirectToLogin();

            return;
        }

        const data = await response.json();

        if (!response.ok) {

            throw new Error(
                data.message || "CSV validation failed."
            );

        }

        if (!Array.isArray(data.records)) {

            throw new Error(
                "The server response does not contain transaction records."
            );

        }

        latestRecords = data.records;

        validRecords = data.records.filter(record => {
            return String(record.status || "").toLowerCase()
                === "valid";
        });

        // Store the filename with the report.
        data.file_name = file.name;

        updateStatistics(data);

        displayRecords(data.records);

        saveValidationData(data);

        if (downloadButton) {
            downloadButton.style.display =
                validRecords.length > 0 ? "inline-block" : "none";
        }

        showNotification(
            "CSV validation completed successfully.",
            "success"
        );

    } catch (error) {

        console.error("CSV validation error:", error);

        showNotification(
            error.message || "Something went wrong during validation.",
            "error"
        );

    } finally {

        validateButton.disabled = false;
        validateButton.textContent = "Validate CSV";

    }

}


/* -------------------- DOWNLOAD CLEAN CSV -------------------- */

function downloadCleanCSV() {

    if (!validRecords.length) {

        showNotification(
            "There are no valid records to download.",
            "error"
        );

        return;
    }

    const headers = [
        "transaction_id",
        "amount",
        "date"
    ];

    function escapeCSV(value) {

        const text = String(value ?? "");

        return `"${text.replace(/"/g, '""')}"`;

    }

    const rows = [
        headers.map(escapeCSV).join(",")
    ];

    validRecords.forEach(record => {

        const row = [
            record.transaction_id ??
                record.transactionId ?? "",
            record.amount ?? "",
            record.date ?? ""
        ];

        rows.push(
            row.map(escapeCSV).join(",")
        );

    });

    const csvContent = rows.join("\n");

    const blob = new Blob(
        [csvContent],
        { type: "text/csv;charset=utf-8;" }
    );

    const downloadUrl = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = "DataFlow360_Clean_Data.csv";

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(downloadUrl);

    showNotification(
        "Clean CSV downloaded successfully.",
        "success"
    );

}


/* -------------------- HISTORY PAGE -------------------- */

function initializeHistoryPage() {

    const historyTable = document.getElementById("historyTable");

    if (!historyTable) return;

    const history = getUploadHistory();

    const tableBody =
        historyTable.querySelector("tbody") ||
        historyTable;

    tableBody.innerHTML = "";

    const totalUploads = document.getElementById(
        "historyTotalUploads"
    );

    const totalRecords = document.getElementById(
        "historyTotalRecords"
    );

    const successfulUploads = document.getElementById(
        "historySuccessful"
    );

    if (totalUploads) {
        totalUploads.textContent = history.length;
    }

    const recordCount = history.reduce((total, item) => {
        return total + Number(item.total_records || 0);
    }, 0);

    if (totalRecords) {
        totalRecords.textContent = recordCount;
    }

    if (successfulUploads) {
        successfulUploads.textContent = history.filter(item => {
            return Number(item.valid_records || 0) > 0;
        }).length;
    }

    if (history.length === 0) {

        const row = document.createElement("tr");
        const cell = document.createElement("td");

        cell.textContent = "No upload history available.";
        cell.colSpan = 6;

        row.appendChild(cell);
        tableBody.appendChild(row);

        return;
    }

    history.forEach(item => {

        const row = document.createElement("tr");

        const values = [
            item.upload_date || "-",
            item.file_name || "CSV Upload",
            item.total_records ?? 0,
            item.valid_records ?? 0,
            item.invalid_records ?? 0,
            item.duplicate_records ?? 0
        ];

        values.forEach(value => {

            const cell = document.createElement("td");

            cell.textContent = String(value);

            row.appendChild(cell);

        });

        tableBody.appendChild(row);

    });

}


/* -------------------- REPORTS PAGE -------------------- */

function initializeReportsPage() {

    const report = getLatestReport();

    if (!report) return;

    const reportTotal = document.getElementById("reportTotal");
    const reportValid = document.getElementById("reportValid");
    const reportInvalid = document.getElementById("reportInvalid");
    const reportDuplicates = document.getElementById("reportDuplicates");
    const reportMessage = document.getElementById("reportMessage");

    if (reportTotal) {
        reportTotal.textContent =
            report.total_records ?? 0;
    }

    if (reportValid) {
        reportValid.textContent =
            report.valid_records ?? 0;
    }

    if (reportInvalid) {
        reportInvalid.textContent =
            report.invalid_records ?? 0;
    }

    if (reportDuplicates) {
        reportDuplicates.textContent =
            report.duplicate_records ?? 0;
    }

    if (reportMessage) {
        reportMessage.textContent =
            "Latest CSV validation report is available.";
    }

}


/* -------------------- DOWNLOAD REPORT -------------------- */

function downloadReportFile() {

    const report = getLatestReport();

    if (!report) {

        showNotification(
            "No report is available to download.",
            "error"
        );

        return;
    }

    const reportText = [
        "DATAFLOW 360 — VALIDATION REPORT",
        "--------------------------------",
        `File: ${report.file_name || "CSV Upload"}`,
        `Total Records: ${report.total_records ?? 0}`,
        `Valid Records: ${report.valid_records ?? 0}`,
        `Invalid Records: ${report.invalid_records ?? 0}`,
        `Duplicate Records: ${report.duplicate_records ?? 0}`,
        `Generated: ${new Date().toLocaleString()}`
    ].join("\n");

    const blob = new Blob(
        [reportText],
        { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "DataFlow360_Report.txt";

    document.body.appendChild(link);

    link.click();

    link.remove();

    URL.revokeObjectURL(url);

    showNotification(
        "Report downloaded successfully.",
        "success"
    );

}


/* -------------------- PAGE INITIALIZATION -------------------- */

function initializeApplication() {

    initializeProfileMenus();

    restoreSavedData();

    initializeValidationButtons();

    initializeHistoryPage();

    initializeReportsPage();

    const downloadReportButton =
        document.getElementById("downloadReport");

    if (downloadReportButton) {

        downloadReportButton.addEventListener(
            "click",
            downloadReportFile
        );

    }

}


/* -------------------- BROWSER NAVIGATION PROTECTION -------------------- */

// Recheck the session when the user returns using Back/Forward.
window.addEventListener("pageshow", () => {
    checkAuthentication();
});


// Hide protected content when navigating away.
window.addEventListener("pagehide", () => {
    document.documentElement.style.visibility = "hidden";
});


// Start the application.
document.addEventListener("DOMContentLoaded", async () => {

    initializeApplication();

    await checkAuthentication();

});
