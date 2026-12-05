




require("dotenv").config();
const express = require("express");
const path = require("path");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const crypto = require("crypto");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Session Configuration
app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Protected Pages
const protectedPages = [
    "/dashboard.html",
    "/properties.html",
    "/property-details.html",
    "/create-property.html",
    "/join-property.html",
    "/readings.html",
    "/bills.html",
    "/disputes.html",
    "/analytics.html",
    "/profile.html",
    "/admin-dashboard.html",
    "/user-dashboard.html",
    "/rooms.html",
    "/electricity.html",
    "/water.html",
    "/billing.html",
    "/tenant-billing.html",
    "/payments.html",
    "/members.html",
    "/tenant-electricity.html",
    "/tenant-water.html",
    "/announcements.html",
    "/notifications.html",
    "/settings.html",
    "/account-settings.html"
];

// Property Roles
const propertyPages = {
    "/admin-dashboard.html": "Manager",
    "/user-dashboard.html": "Tenant",
    "/property-details.html": "Manager",
    "/rooms.html": "Manager",
    "/electricity.html": "Manager",
    "/water.html": "Manager",
    "/billing.html": "Manager",
    "/tenant-billing.html": "Tenant",
    "/members.html": "Manager",
    "/tenant-electricity.html": "Tenant",
    "/tenant-water.html": "Tenant",
};

// Page Access Control
app.use(async function (req, res, next) {
    let page;

    try {
        page = path.posix.normalize(
            decodeURIComponent(req.path).replace(/\\/g, "/")
        ).toLowerCase();
    } catch (error) {
        return res.status(400).send("Invalid page path.");
    }

    if (!protectedPages.includes(page)) {
        return next();
    }

    res.set("Cache-Control", "no-store");

    if (!req.session.user) {
        return res.redirect("/login.html");
    }

    const requiredRole = propertyPages[page];

    if (!requiredRole) {
        return next();
    }

    const propertyId = Number(req.query.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.redirect("/properties.html");
    }

    try {
        const [members] = await db.query(
            `SELECT role FROM property_members
            WHERE property_id = ?
            AND user_id = ?`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.redirect("/properties.html");
        }

        if (members[0].role !== requiredRole) {
            return res.redirect("/properties.html");
        }

        next();
    } catch (error) {
        console.error(error.message);
        res.status(500).send("Unable to verify property access.");
    }
});

app.use(express.static(path.join(__dirname, "public")));

// Database Test
app.get("/api/test-db", async function (req, res) {
    try {
        await db.query("SELECT 1");
        res.send("Database connected successfully!");
    } catch (error) {
        console.error(error.message);
        res.status(500).send("Database connection failed.");
    }
});

// User Registration
app.post("/api/register", async function (req, res) {
    try {
        const { fullName, email, password, agreeTerms } = req.body;

        if (!fullName || !email || !password) {
            return res.status(400).json({
                message: "Please complete all fields."
            });
        }

        if (agreeTerms !== true) {
            return res.status(400).json({
                message: "Please agree to the Terms and Conditions and Privacy Policy."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must have at least 8 characters."
            });
        }

        const [existingUser] = await db.query(
            "SELECT user_id FROM users WHERE email = ?",
            [email]
        );

        if (existingUser.length > 0) {
            return res.status(409).json({
                message: "Email is already registered."
            });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        await db.query(
            "INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)",
            [fullName, email, passwordHash]
        );

        res.status(201).json({
            message: "Account created successfully!"
        });
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Registration failed."
        });
    }
});

// User Login
app.post("/api/login", async function (req, res) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Please complete all fields."
            });
        }

        const [users] = await db.query(
            "SELECT * FROM users WHERE email = ?",
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        const validPassword = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }

        req.session.regenerate(function (error) {
            if (error) {
                return res.status(500).json({
                    message: "Login failed."
                });
            }

            req.session.user = {
                userId: user.user_id,
                fullName: user.full_name,
                email: user.email
            };

            req.session.save(function (error) {
                if (error) {
                    return res.status(500).json({
                        message: "Login failed."
                    });
                }

                res.json({
                    message: "Login successful!"
                });
            });
        });
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Login failed."
        });
    }
});

// Current User
app.get("/api/user", function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    res.json(req.session.user);
});

// User Logout
app.post("/api/logout", function (req, res) {
    req.session.destroy(function (error) {
        if (error) {
            return res.status(500).json({
                message: "Logout failed."
            });
        }

        res.clearCookie("connect.sid");

        res.json({
            message: "Logged out successfully."
        });
    });
});

// Create Property
app.post("/api/properties", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const {
        propertyName,
        propertyType,
        address,
        description,
        numberOfUnits,
        electricity,
        water
    } = req.body;

    if (
        typeof propertyName !== "string" ||
        !propertyName.trim() ||
        typeof address !== "string" ||
        !address.trim() ||
        !["Apartment", "Shared Home", "Boarding House"].includes(propertyType)
    ) {
        return res.status(400).json({
            message: "Please complete all required fields."
        });
    }

    if (propertyName.length > 100 || address.length > 255) {
        return res.status(400).json({
            message: "Property name or address is too long."
        });
    }

    if (!Number.isInteger(numberOfUnits) || numberOfUnits < 1 || numberOfUnits > 100) {
        return res.status(400).json({
            message: "Number of rooms must be between 1 and 100."
        });
    }

    if (typeof electricity !== "boolean" || typeof water !== "boolean") {
        return res.status(400).json({
            message: "Invalid utility selection."
        });
    }

    if (!electricity && !water) {
        return res.status(400).json({
            message: "Please select at least one utility."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const userId = req.session.user.userId;

        // Generate Invitation Code
        const invitationCode = "SW-" +
            crypto.randomBytes(8).toString("hex").toUpperCase();

        // Save Property
        const [result] = await connection.query(
            `INSERT INTO properties
            (owner_id, property_name, property_type, address,
            description, number_of_units, electricity_enabled,
            water_enabled, invitation_code)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                propertyName.trim(),
                propertyType,
                address.trim(),
                typeof description === "string" ? description.trim() : "",
                numberOfUnits,
                electricity,
                water,
                invitationCode
            ]
        );

        const propertyId = result.insertId;

        // Assign Property Manager
        await connection.query(
            `INSERT INTO property_members
            (property_id, user_id, role)
            VALUES (?, ?, ?)`,
            [propertyId, userId, "Manager"]
        );

        // Create Rooms
        for (let i = 1; i <= numberOfUnits; i++) {
            await connection.query(
                `INSERT INTO rooms
                (property_id, room_name)
                VALUES (?, ?)`,
                [propertyId, "Room " + i]
            );
        }

        await connection.commit();

        res.status(201).json({
            message: "Property created successfully!",
            propertyId: propertyId,
            invitationCode: invitationCode
        });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        res.status(500).json({
            message: "Unable to create property."
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// Get User Properties
app.get("/api/properties", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    try {
        const [properties] = await db.query(
            `SELECT
                p.property_id,
                p.property_name,
                p.property_type,
                p.address,
                p.description,
                p.number_of_units,
                p.electricity_enabled,
                p.water_enabled,
                CASE
                    WHEN pm.role = 'Manager' THEN p.invitation_code
                    ELSE NULL
                END AS invitation_code,
                pm.role,
                (
                    SELECT COUNT(*)
                    FROM property_members
                    WHERE property_id = p.property_id
                ) AS member_count
            FROM properties p
            JOIN property_members pm
                ON p.property_id = pm.property_id
            WHERE pm.user_id = ?
            ORDER BY p.created_at DESC`,
            [req.session.user.userId]
        );

        res.json(properties);
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load properties."
        });
    }
});

// Get Property Details
app.get("/api/properties/:id", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    try {
        const [properties] = await db.query(
            `SELECT p.*, pm.role
            FROM properties p
            JOIN property_members pm
                ON p.property_id = pm.property_id
            WHERE p.property_id = ?
            AND pm.user_id = ?`,
            [propertyId, userId]
        );

        if (properties.length === 0) {
            return res.status(404).json({
                message: "Property not found or access denied."
            });
        }

        const property = properties[0];

        // Manager Access
        if (property.role !== "Manager") {
            return res.status(403).json({
                message: "Manager access required."
            });
        }

        // Property Members
        const [members] = await db.query(
            `SELECT
        pm.member_id,
        pm.user_id,
        u.full_name,
        u.email,
        pm.role,
        pm.room_id,
        r.room_name,
        DATE_FORMAT(pm.joined_at, '%Y-%m-%d') AS joined_date
    FROM property_members pm
    JOIN users u ON pm.user_id = u.user_id
    LEFT JOIN rooms r
        ON pm.room_id = r.room_id
        AND pm.property_id = r.property_id
    WHERE pm.property_id = ?
    ORDER BY pm.joined_at DESC`,
            [propertyId]
        );

        // Property Rooms
        const [rooms] = await db.query(
            `SELECT r.room_id, r.room_name, r.status,
                (
                    SELECT COUNT(*)
                    FROM meters m
                    WHERE m.room_id = r.room_id
                ) AS meter_count
            FROM rooms r
            WHERE r.property_id = ?
            ORDER BY r.room_id`,
            [propertyId]
        );

        // Property Submeters
        const [meters] = await db.query(
            `SELECT m.meter_id, m.meter_number,
                m.utility_type, m.status, r.room_name
            FROM meters m
            JOIN rooms r ON m.room_id = r.room_id
            WHERE r.property_id = ?`,
            [propertyId]
        );

        res.json({
            property: property,
            members: members,
            rooms: rooms,
            meters: meters
        });
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load property details."
        });
    }
});

// Join Property Request
app.post("/api/join-property", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const { invitationCode } = req.body;
    const userId = req.session.user.userId;

    if (typeof invitationCode !== "string" || !invitationCode.trim()) {
        return res.status(400).json({
            message: "Please enter an invitation code."
        });
    }

    try {
        // Find Property
        const [properties] = await db.query(
            "SELECT property_id, property_name FROM properties WHERE invitation_code = ?",
            [invitationCode.trim().toUpperCase()]
        );

        if (properties.length === 0) {
            return res.status(404).json({
                message: "Invalid invitation code."
            });
        }

        const property = properties[0];
        const propertyId = property.property_id;

        // Check Existing Membership
        const [members] = await db.query(
            "SELECT member_id FROM property_members WHERE property_id = ? AND user_id = ?",
            [propertyId, userId]
        );

        if (members.length > 0) {
            return res.status(409).json({
                message: "You are already a member of this property."
            });
        }

        // Check Existing Request
        const [requests] = await db.query(
            "SELECT status FROM join_requests WHERE property_id = ? AND user_id = ?",
            [propertyId, userId]
        );

        if (requests.length > 0) {
            return res.status(409).json({
                message: "You already have a join request with status: " + requests[0].status
            });
        }

        // Save Join Request
        const connection = await db.getConnection();

        try {
            await connection.beginTransaction();

            await connection.query(
                "INSERT INTO join_requests (property_id, user_id, status) VALUES (?, ?, ?)",
                [propertyId, userId, "Pending"]
            );

            // Notify Property Managers
            await notifyManagers(
                connection,
                propertyId,
                "New Join Request",
                req.session.user.fullName +
                " has requested to join " +
                property.property_name + "."
            );

            await connection.commit();
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }

        res.status(201).json({
            message: "Join request sent! Please wait for manager approval.",
            propertyName: property.property_name
        });
    } catch (error) {
        console.error(error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "You already have a join request."
            });
        }

        res.status(500).json({
            message: "Unable to send join request."
        });
    }
});

// Get Pending Join Requests
app.get("/api/properties/:id/join-requests", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    try {
        const [managers] = await db.query(
            `SELECT member_id FROM property_members
            WHERE property_id = ? AND user_id = ?
            AND role = 'Manager'`,
            [propertyId, userId]
        );

        if (managers.length === 0) {
            return res.status(403).json({
                message: "Manager access required."
            });
        }

        const [requests] = await db.query(
            `SELECT jr.request_id, jr.user_id,
                u.full_name, jr.requested_at, jr.status
            FROM join_requests jr
            JOIN users u ON jr.user_id = u.user_id
            WHERE jr.property_id = ?
            AND jr.status = 'Pending'
            ORDER BY jr.requested_at ASC`,
            [propertyId]
        );

        const [rooms] = await db.query(
            `SELECT room_id, room_name
            FROM rooms
            WHERE property_id = ?
            AND status = 'Vacant'
            ORDER BY room_id`,
            [propertyId]
        );

        res.json({
            requests: requests,
            rooms: rooms
        });
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load join requests."
        });
    }
});

// Review Join Request
app.post("/api/join-requests/:id/review", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const requestId = Number(req.params.id);
    const managerId = req.session.user.userId;
    const { action, roomId } = req.body;

    if (!Number.isInteger(requestId) || requestId < 1) {
        return res.status(400).json({
            message: "Invalid request ID."
        });
    }

    if (!["Approved", "Rejected"].includes(action)) {
        return res.status(400).json({
            message: "Invalid action."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Find Join Request
        const [requests] = await connection.query(
            `SELECT jr.*
            FROM join_requests jr
            JOIN property_members pm
                ON jr.property_id = pm.property_id
            WHERE jr.request_id = ?
            AND pm.user_id = ?
            AND pm.role = 'Manager'
            FOR UPDATE`,
            [requestId, managerId]
        );

        if (requests.length === 0) {
            await connection.rollback();

            return res.status(403).json({
                message: "Request not found or access denied."
            });
        }

        const request = requests[0];

        if (request.status !== "Pending") {
            await connection.rollback();

            return res.status(409).json({
                message: "This request has already been reviewed."
            });
        }

        // Approve Tenant
        if (action === "Approved") {
            if (!Number.isInteger(roomId) || roomId < 1) {
                await connection.rollback();

                return res.status(400).json({
                    message: "Please select a room."
                });
            }

            const [rooms] = await connection.query(
                `SELECT room_id FROM rooms
                WHERE room_id = ?
                AND property_id = ?
                AND status = 'Vacant'
                FOR UPDATE`,
                [roomId, request.property_id]
            );

            if (rooms.length === 0) {
                await connection.rollback();

                return res.status(400).json({
                    message: "Selected room is not available."
                });
            }

            // Add Property Member
            const [memberResult] = await connection.query(
                `INSERT INTO property_members
    (property_id, user_id, room_id, role)
    VALUES (?, ?, ?, 'Tenant')`,
                [
                    request.property_id,
                    request.user_id,
                    roomId
                ]
            );

            // Record Room Assignment
            const today = new Date().toLocaleDateString("en-CA", {
                timeZone: "Asia/Manila"
            });

            const [assignmentResult] = await connection.query(
                `INSERT INTO room_assignments
    (member_id, room_id, check_in_date, status)
    VALUES (?, ?, ?, 'Active')`,
                [
                    memberResult.insertId,
                    roomId,
                    today
                ]
            );

            // Link Initial Meter Readings
            await connection.query(
                `UPDATE meter_readings mr
    JOIN meters m ON mr.meter_id = m.meter_id
    SET mr.assignment_id = ?
    WHERE m.room_id = ?
    AND m.status = 'Active'
    AND mr.reading_date = ?
    AND mr.consumption = 0
    AND mr.assignment_id IS NULL`,
                [
                    assignmentResult.insertId,
                    roomId,
                    today
                ]
            );

            // Update Room Status
            await connection.query(
                `UPDATE rooms
                SET status = 'Occupied'
                WHERE room_id = ?`,
                [roomId]
            );
        }

        // Update Request Status
        await connection.query(
            `UPDATE join_requests
    SET status = ?,
        reviewed_at = NOW(),
        reviewed_by = ?
    WHERE request_id = ?`,
            [action, managerId, requestId]
        );

        // Notify Applicant
        await createNotification(
            connection,
            request.property_id,
            request.user_id,
            action === "Approved"
                ? "Join Request Approved"
                : "Join Request Rejected",
            action === "Approved"
                ? "Your join request has been approved. You can now access the property."
                : "Your join request has been rejected by the property manager."
        );

        await connection.commit();

        res.json({
            message: action === "Approved"
                ? "Tenant approved successfully!"
                : "Join request rejected."
        });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        res.status(500).json({
            message: "Unable to review join request."
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
});

// Get Tenant Room
app.get("/api/properties/:id/my-room", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    try {
        const [members] = await db.query(
            `SELECT pm.room_id, r.room_name, r.status
            FROM property_members pm
            LEFT JOIN rooms r
                ON pm.room_id = r.room_id
                AND pm.property_id = r.property_id
            WHERE pm.property_id = ?
            AND pm.user_id = ?
            AND pm.role = 'Tenant'`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                message: "Tenant access required."
            });
        }

        res.json(members[0]);
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load room information."
        });
    }
});
// Get Tenant Utility Readings
app.get("/api/properties/:id/my-readings", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;
    const utilityType = req.query.utility;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    if (!["Electricity", "Water"].includes(utilityType)) {
        return res.status(400).json({
            message: "Invalid utility type."
        });
    }

    try {
        // Check Tenant Access
        const [members] = await db.query(
            `SELECT
                pm.member_id,
                pm.room_id,
                r.room_name,
                p.property_name,
                p.electricity_enabled,
                p.water_enabled
             FROM property_members pm
             JOIN properties p
                 ON pm.property_id = p.property_id
             LEFT JOIN rooms r
                 ON pm.room_id = r.room_id
                 AND r.property_id = p.property_id
             WHERE pm.property_id = ?
             AND pm.user_id = ?
             AND pm.role = 'Tenant'`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                message: "Tenant access required."
            });
        }

        const member = members[0];

        // Check Utility Availability
        if (
            (utilityType === "Electricity" &&
                !member.electricity_enabled) ||
            (utilityType === "Water" &&
                !member.water_enabled)
        ) {
            return res.status(400).json({
                message: "This utility is not enabled."
            });
        }

        // Get Tenant Reading History
        const [readings] = await db.query(
            `SELECT
        mr.reading_id,
        mr.previous_reading,
        mr.current_reading,
        mr.consumption,
        DATE_FORMAT(mr.reading_date, '%Y-%m-%d') AS reading_date,
        m.meter_number,
        m.utility_type,
        r.room_id,
        r.room_name
    FROM meter_readings mr
    JOIN meters m
        ON mr.meter_id = m.meter_id
    JOIN rooms r
        ON m.room_id = r.room_id
    JOIN room_assignments ra
        ON mr.assignment_id = ra.assignment_id
        AND ra.room_id = r.room_id
    WHERE r.property_id = ?
    AND m.utility_type = ?
    AND ra.member_id = ?
    ORDER BY mr.reading_date DESC,
             mr.reading_id DESC`,
            [propertyId, utilityType, member.member_id]
        );

        res.set("Cache-Control", "no-store");

        res.json({
            propertyName: member.property_name,
            roomId: member.room_id,
            roomName: member.room_name,
            utilityType: utilityType,
            unit: utilityType === "Electricity" ? "kWh" : "m³",
            readings: readings
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load utility readings."
        });
    }
});
// Add Room
app.post("/api/properties/:id/rooms", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;
    const { roomName } = req.body || {};

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    if (typeof roomName !== "string" || !roomName.trim()) {
        return res.status(400).json({
            message: "Please enter a room name."
        });
    }

    if (roomName.trim().length > 50) {
        return res.status(400).json({
            message: "Room name must not exceed 50 characters."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Check Manager Access
        const [properties] = await connection.query(
            `SELECT p.property_id
            FROM properties p
            JOIN property_members pm
                ON p.property_id = pm.property_id
            WHERE p.property_id = ?
            AND pm.user_id = ?
            AND pm.role = 'Manager'
            FOR UPDATE`,
            [propertyId, userId]
        );

        if (properties.length === 0) {
            await connection.rollback();

            return res.status(403).json({
                message: "Manager access required."
            });
        }

        // Check Existing Room
        const [existingRooms] = await connection.query(
            `SELECT room_id FROM rooms
            WHERE property_id = ?
            AND room_name = ?`,
            [propertyId, roomName.trim()]
        );

        if (existingRooms.length > 0) {
            await connection.rollback();

            return res.status(409).json({
                message: "Room name already exists."
            });
        }

        // Count Rooms
        const [roomCount] = await connection.query(
            `SELECT COUNT(*) AS total
            FROM rooms
            WHERE property_id = ?`,
            [propertyId]
        );

        const totalRooms = Number(roomCount[0].total);

        if (totalRooms >= 100) {
            await connection.rollback();

            return res.status(400).json({
                message: "A property can have a maximum of 100 rooms."
            });
        }

        // Save Room
        const [result] = await connection.query(
            `INSERT INTO rooms
            (property_id, room_name, status)
            VALUES (?, ?, 'Vacant')`,
            [propertyId, roomName.trim()]
        );

        // Update Total Units
        await connection.query(
            `UPDATE properties
            SET number_of_units = ?
            WHERE property_id = ?`,
            [totalRooms + 1, propertyId]
        );

        await connection.commit();

        res.status(201).json({
            message: "Room added successfully!",
            roomId: result.insertId
        });
    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Room name already exists."
            });
        }

        res.status(500).json({
            message: "Unable to add room."
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
});
// Register Submeter
app.post("/api/properties/:id/meters", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;
    const { roomId, meterNumber, utilityType } = req.body || {};

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    if (!Number.isInteger(roomId) || roomId < 1) {
        return res.status(400).json({
            message: "Please select a room."
        });
    }

    if (
        typeof meterNumber !== "string" ||
        !meterNumber.trim() ||
        meterNumber.trim().length > 50
    ) {
        return res.status(400).json({
            message: "Please enter a valid meter number."
        });
    }

    if (!["Electricity", "Water"].includes(utilityType)) {
        return res.status(400).json({
            message: "Invalid utility type."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Check Manager Access
        const [properties] = await connection.query(
            `SELECT p.electricity_enabled, p.water_enabled
            FROM properties p
            JOIN property_members pm
                ON p.property_id = pm.property_id
            WHERE p.property_id = ?
            AND pm.user_id = ?
            AND pm.role = 'Manager'
            FOR UPDATE`,
            [propertyId, userId]
        );

        if (properties.length === 0) {
            await connection.rollback();

            return res.status(403).json({
                message: "Manager access required."
            });
        }

        const property = properties[0];

        // Check Utility Availability
        if (
            (utilityType === "Electricity" && !property.electricity_enabled) ||
            (utilityType === "Water" && !property.water_enabled)
        ) {
            await connection.rollback();

            return res.status(400).json({
                message: "This utility is not enabled for the property."
            });
        }

        // Check Room
        const [rooms] = await connection.query(
            `SELECT room_id FROM rooms
            WHERE room_id = ?
            AND property_id = ?
            FOR UPDATE`,
            [roomId, propertyId]
        );

        if (rooms.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "Room not found."
            });
        }

        // Check Existing Meter
        const [existingMeters] = await connection.query(
            `SELECT meter_id FROM meters
            WHERE room_id = ?
            AND utility_type = ?
            AND status = 'Active'`,
            [roomId, utilityType]
        );

        if (existingMeters.length > 0) {
            await connection.rollback();

            return res.status(409).json({
                message: "This room already has an active meter for this utility."
            });
        }

        // Save Submeter
        const [result] = await connection.query(
            `INSERT INTO meters
            (room_id, meter_number, utility_type, status)
            VALUES (?, ?, ?, 'Active')`,
            [
                roomId,
                meterNumber.trim(),
                utilityType
            ]
        );

        await connection.commit();

        res.status(201).json({
            message: "Submeter registered successfully!",
            meterId: result.insertId
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Meter number already exists."
            });
        }

        res.status(500).json({
            message: "Unable to register submeter."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});
// Get meter readings
app.get("/api/properties/:id/readings", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;
    const utilityType = req.query.utility;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    if (!["Electricity", "Water"].includes(utilityType)) {
        return res.status(400).json({
            message: "Invalid utility type."
        });
    }

    try {
        const [members] = await db.query(
            `SELECT role
             FROM property_members
             WHERE property_id = ? AND user_id = ?`,
            [propertyId, userId]
        );

        if (members.length === 0 || members[0].role !== "Manager") {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        const [meters] = await db.query(
            `SELECT
                m.meter_id,
                m.meter_number,
                m.utility_type,
                m.status,
                r.room_id,
                r.room_name
             FROM meters m
             JOIN rooms r ON m.room_id = r.room_id
             WHERE r.property_id = ?
             AND m.utility_type = ?
             AND m.status = 'Active'
             ORDER BY r.room_id`,
            [propertyId, utilityType]
        );

        const [readings] = await db.query(
            `SELECT
                mr.reading_id,
                mr.meter_id,
                mr.previous_reading,
                mr.current_reading,
                mr.consumption,
                DATE_FORMAT(mr.reading_date, '%Y-%m-%d') AS reading_date,
                m.meter_number,
                m.utility_type,
                r.room_id,
                r.room_name
             FROM meter_readings mr
             JOIN meters m ON mr.meter_id = m.meter_id
             JOIN rooms r ON m.room_id = r.room_id
             WHERE r.property_id = ?
             AND m.utility_type = ?
             ORDER BY mr.reading_date DESC, mr.reading_id DESC`,
            [propertyId, utilityType]
        );

        res.json({
            meters,
            readings
        });

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load meter readings."
        });
    }
});

// Save meter reading
app.post("/api/properties/:id/readings", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    const {
        meterId,
        previousReading,
        currentReading,
        readingDate
    } = req.body;

    const meter = Number(meterId);
    const previous = Number(previousReading);
    const current = Number(currentReading);

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    if (!Number.isInteger(meter) || meter < 1) {
        return res.status(400).json({
            message: "Invalid meter."
        });
    }

    function validReading(value) {
        return (
            ["number", "string"].includes(typeof value) &&
            /^\d+(\.\d{1,2})?$/.test(String(value)) &&
            Number.isFinite(Number(value)) &&
            Number(value) >= 0 &&
            Number(value) <= 9999999999.99
        );
    }

    if (!validReading(previousReading) ||
        !validReading(currentReading)) {
        return res.status(400).json({
            message: "Enter valid meter readings."
        });
    }

    if (current < previous) {
        return res.status(400).json({
            message: "Current reading cannot be lower than previous reading."
        });
    }

    if (typeof readingDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(readingDate)) {
        return res.status(400).json({
            message: "Invalid reading date."
        });
    }

    const date = new Date(readingDate + "T00:00:00Z");

    if (Number.isNaN(date.getTime()) ||
        date.toISOString().slice(0, 10) !== readingDate) {
        return res.status(400).json({
            message: "Invalid reading date."
        });
    }

    const today = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Manila"
    });

    if (readingDate > today) {
        return res.status(400).json({
            message: "Reading date cannot be in the future."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [members] = await connection.query(
            `SELECT role
             FROM property_members
             WHERE property_id = ? AND user_id = ?
             FOR UPDATE`,
            [propertyId, userId]
        );

        if (members.length === 0 || members[0].role !== "Manager") {
            await connection.rollback();

            return res.status(403).json({
                message: "Access denied."
            });
        }

        const [meters] = await connection.query(
            `SELECT
        m.meter_id,
        m.room_id,
        m.utility_type,
        p.electricity_enabled,
        p.water_enabled
     FROM meters m
     JOIN rooms r ON m.room_id = r.room_id
     JOIN properties p ON r.property_id = p.property_id
     WHERE m.meter_id = ?
     AND r.property_id = ?
     AND m.status = 'Active'
     FOR UPDATE`,
            [meter, propertyId]
        );

        if (meters.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "Active meter not found."
            });
        }

        const selectedMeter = meters[0];

        if (
            (selectedMeter.utility_type === "Electricity" &&
                !selectedMeter.electricity_enabled) ||
            (selectedMeter.utility_type === "Water" &&
                !selectedMeter.water_enabled)
        ) {
            await connection.rollback();

            return res.status(400).json({
                message: "This utility is not enabled."
            });
        }

        const [lastReadings] = await connection.query(
            `SELECT
        current_reading,
        assignment_id,
        DATE_FORMAT(reading_date, '%Y-%m-%d') AS reading_date
     FROM meter_readings
     WHERE meter_id = ?
     ORDER BY reading_date DESC, reading_id DESC
     LIMIT 1`,
            [meter]
        );

        if (lastReadings.length > 0) {
            const lastReading = lastReadings[0];

            if (readingDate <= lastReading.reading_date) {
                await connection.rollback();

                return res.status(400).json({
                    message: "Reading date must be later than the last record."
                });
            }

            if (previous !== Number(lastReading.current_reading)) {
                await connection.rollback();

                return res.status(400).json({
                    message: "Previous reading must match the last saved reading."
                });
            }
        }

        // Find Active Room Assignment
        const [assignments] = await connection.query(
            `SELECT
        ra.assignment_id,
        DATE_FORMAT(ra.check_in_date, '%Y-%m-%d') AS check_in_date
     FROM room_assignments ra
     JOIN property_members pm
        ON ra.member_id = pm.member_id
     WHERE ra.room_id = ?
     AND pm.property_id = ?
     AND pm.room_id = ra.room_id
     AND pm.role = 'Tenant'
     AND ra.status = 'Active'
     AND ra.check_out_date IS NULL
     FOR UPDATE`,
            [selectedMeter.room_id, propertyId]
        );

        let assignmentId = null;

        if (assignments.length > 1) {
            await connection.rollback();

            return res.status(400).json({
                message: "Multiple active room assignments found."
            });
        }

        if (assignments.length === 1) {
            const assignment = assignments[0];

            if (readingDate < assignment.check_in_date) {
                await connection.rollback();

                return res.status(400).json({
                    message: "Reading date cannot be earlier than the tenant's check-in date."
                });
            }

            assignmentId = assignment.assignment_id;

            const lastReading = lastReadings[0];

            if (current > previous && (
                !lastReading ||
                Number(lastReading.assignment_id) !== Number(assignmentId) ||
                lastReading.reading_date < assignment.check_in_date
            )) {
                await connection.rollback();

                return res.status(400).json({
                    message: "A baseline reading is required for the current tenant."
                });
            }
        } else if (current > previous) {
            await connection.rollback();

            return res.status(400).json({
                message: "Positive consumption requires an active room assignment."
            });
        }

        // Save Meter Reading
        const [result] = await connection.query(
            `INSERT INTO meter_readings (
        meter_id,
        recorded_by,
        previous_reading,
        current_reading,
        reading_date,
        assignment_id
     ) VALUES (?, ?, ?, ?, ?, ?)`,
            [
                meter,
                userId,
                previous,
                current,
                readingDate,
                assignmentId
            ]
        );

        await connection.commit();

        res.status(201).json({
            message: "Meter reading saved successfully!",
            readingId: result.insertId,
            consumption: Number((current - previous).toFixed(2))
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        res.status(500).json({
            message: "Unable to save meter reading."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});
// Billing Validation
function billingError(message, status = 400) {
    const error = new Error(message);
    error.status = status;
    throw error;
}

function validBillingDate(value) {
    if (typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(value + "T00:00:00Z");

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function validBillingNumber(value) {
    return (
        ["number", "string"].includes(typeof value) &&
        /^\d+(\.\d{1,2})?$/.test(String(value)) &&
        Number.isFinite(Number(value)) &&
        Number(value) > 0 &&
        Number(value) <= 9999999999.99
    );
}

// Billing Manager Access
async function checkBillingAccess(connection, propertyId, userId) {
    if (!Number.isInteger(propertyId) || propertyId < 1) {
        billingError("Invalid property ID.");
    }

    const [properties] = await connection.query(
        `SELECT p.property_id,
                p.electricity_enabled,
                p.water_enabled
         FROM properties p
         JOIN property_members pm
             ON p.property_id = pm.property_id
         WHERE p.property_id = ?
         AND pm.user_id = ?
         AND pm.role = 'Manager'
         FOR UPDATE`,
        [propertyId, userId]
    );

    if (properties.length === 0) {
        billingError("Manager access required.", 403);
    }

    return properties[0];
}

// Distribute Amounts
function distributeBillingAmount(totalCents, weights) {
    const totalWeight = weights.reduce(
        (sum, weight) => sum + BigInt(weight),
        0n
    );

    if (totalWeight === 0n) {
        if (totalCents === 0) {
            return weights.map(() => 0);
        }

        billingError("Unable to distribute charges.");
    }

    const amount = BigInt(totalCents);

    const shares = weights.map(function (weight, index) {
        const product = amount * BigInt(weight);

        return {
            index,
            cents: Number(product / totalWeight),
            remainder: product % totalWeight
        };
    });

    let remaining = totalCents - shares.reduce(
        (sum, share) => sum + share.cents,
        0
    );

    shares.sort(function (a, b) {
        if (a.remainder === b.remainder) {
            return a.index - b.index;
        }

        return a.remainder > b.remainder ? -1 : 1;
    });

    for (let i = 0; i < remaining; i++) {
        shares[i].cents++;
    }

    shares.sort((a, b) => a.index - b.index);

    return shares.map(share => share.cents);
}

// Calculate Utility Bills
async function calculateUtilityBills(
    connection,
    propertyId,
    property,
    data
) {
    const {
        utilityType,
        billingStart,
        billingEnd,
        totalConsumption,
        totalAmount,
        allocationMethod,
        dueDate
    } = data;

    if (!["Electricity", "Water"].includes(utilityType)) {
        billingError("Please select a valid utility.");
    }

    if (
        (utilityType === "Electricity" &&
            !property.electricity_enabled) ||
        (utilityType === "Water" &&
            !property.water_enabled)
    ) {
        billingError("This utility is not enabled.");
    }

    if (!validBillingDate(billingStart) ||
        !validBillingDate(billingEnd) ||
        !validBillingDate(dueDate)) {
        billingError("Please enter valid billing dates.");
    }

    if (billingEnd < billingStart) {
        billingError(
            "Billing end cannot be earlier than billing start."
        );
    }

    const today = new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Manila"
    });

    if (billingEnd > today) {
        billingError("Billing period has not ended yet.");
    }

    if (dueDate < billingEnd) {
        billingError(
            "Due date cannot be earlier than billing end."
        );
    }

    if (!validBillingNumber(totalConsumption) ||
        !validBillingNumber(totalAmount)) {
        billingError(
            "Enter a valid provider bill and main consumption."
        );
    }

    if (!["Equal", "Proportional"].includes(allocationMethod)) {
        billingError("Invalid allocation method.");
    }

    const mainConsumption = Number(totalConsumption);
    const providerAmount = Number(totalAmount);

    // Check Existing Billing Period
    const [existingBills] = await connection.query(
        `SELECT bill_id
         FROM bills
         WHERE property_id = ?
         AND utility_type = ?
         AND billing_start <= ?
         AND billing_end >= ?`,
        [
            propertyId,
            utilityType,
            billingEnd,
            billingStart
        ]
    );

    if (existingBills.length > 0) {
        billingError(
            "A bill already exists for this utility and billing period.",
            409
        );
    }
    // Validate Occupancy Changes
    const [occupancyChanges] = await connection.query(
        `SELECT ra.assignment_id
     FROM room_assignments ra
     JOIN property_members pm
         ON ra.member_id = pm.member_id
     WHERE pm.property_id = ?
     AND ra.status = 'Completed'
     AND ra.check_out_date >= ?
     AND ra.check_in_date <= ?
     LIMIT 1`,
        [propertyId, billingStart, billingEnd]
    );

    if (occupancyChanges.length > 0) {
        billingError(
            "Historical room assignments require separate billing review.",
            409
        );
    }
    // Get Occupied Rooms
    const [rooms] = await connection.query(
        `SELECT
        r.room_id,
        r.room_name,
        u.full_name,
        pm.user_id,
        ra.assignment_id,
        DATE_FORMAT(ra.check_in_date, '%Y-%m-%d') AS joined_date
     FROM rooms r
     JOIN property_members pm
         ON r.room_id = pm.room_id
         AND r.property_id = pm.property_id
     JOIN users u
         ON pm.user_id = u.user_id
     JOIN room_assignments ra
         ON ra.member_id = pm.member_id
         AND ra.room_id = r.room_id
     WHERE r.property_id = ?
     AND r.status = 'Occupied'
     AND pm.role = 'Tenant'
     AND ra.status = 'Active'
     AND ra.check_out_date IS NULL
     ORDER BY r.room_id`,
        [propertyId]
    );

    if (rooms.length === 0) {
        billingError("No occupied rooms are available for billing.");
    }

    const uniqueRooms = new Set(
        rooms.map(room => room.room_id)
    );

    if (uniqueRooms.size !== rooms.length) {
        billingError(
            "Multiple tenants are assigned to the same room."
        );
    }
    // Validate Reading Ownership
    const [invalidReadings] = await connection.query(
        `SELECT mr.reading_id, r.room_name
     FROM meter_readings mr
     JOIN meters m
         ON mr.meter_id = m.meter_id
     JOIN rooms r
         ON m.room_id = r.room_id
     LEFT JOIN room_assignments ra
         ON mr.assignment_id = ra.assignment_id
         AND ra.room_id = r.room_id
     LEFT JOIN property_members pm
         ON ra.member_id = pm.member_id
         AND pm.property_id = r.property_id
         AND pm.room_id = r.room_id
         AND pm.role = 'Tenant'
     WHERE r.property_id = ?
     AND m.utility_type = ?
     AND mr.reading_date BETWEEN ? AND ?
     AND mr.consumption > 0
     AND (
         ra.assignment_id IS NULL
         OR ra.status <> 'Active'
         OR ra.check_out_date IS NOT NULL
         OR pm.member_id IS NULL
         OR mr.reading_date < ra.check_in_date
     )
     LIMIT 1`,
        [
            propertyId,
            utilityType,
            billingStart,
            billingEnd
        ]
    );

    if (invalidReadings.length > 0) {
        billingError(
            invalidReadings[0].room_name +
            " has consumption requiring assignment review.",
            409
        );
    }
    // Get Room Consumption
    const [readings] = await connection.query(
        `SELECT
            r.room_id,
            r.room_name,
            r.status,
            COUNT(mr.reading_id) AS reading_count,
            COALESCE(SUM(mr.consumption), 0) AS consumption
         FROM rooms r
         LEFT JOIN meters m
             ON r.room_id = m.room_id
             AND m.utility_type = ?
         LEFT JOIN meter_readings mr
             ON m.meter_id = mr.meter_id
             AND mr.reading_date BETWEEN ? AND ?
         WHERE r.property_id = ?
         GROUP BY r.room_id, r.room_name, r.status
         ORDER BY r.room_id`,
        [
            utilityType,
            billingStart,
            billingEnd,
            propertyId
        ]
    );

    // Validate Vacant Room Consumption
    for (const reading of readings) {
        if (!uniqueRooms.has(reading.room_id) &&
            Number(reading.consumption) > 0) {
            billingError(
                reading.room_name +
                " has consumption but no assigned tenant. " +
                "Review this room before generating bills."
            );
        }
    }

    const roomDetails = [];

    for (const room of rooms) {
        const reading = readings.find(
            item => item.room_id === room.room_id
        );

        if (room.joined_date > billingEnd) {
            billingError(
                room.room_name +
                " was assigned after this billing period."
            );
        }

        if (!reading || Number(reading.reading_count) === 0) {
            billingError(
                "Missing " + utilityType.toLowerCase() +
                " reading for " + room.room_name + "."
            );
        }

        roomDetails.push({
            roomId: room.room_id,
            userId: room.user_id,
            roomName: room.room_name,
            memberName: room.full_name,
            consumption: Number(reading.consumption)
        });
    }

    // Calculate Consumption
    const mainUnits = Math.round(mainConsumption * 100);

    const roomUnits = roomDetails.map(
        room => Math.round(room.consumption * 100)
    );

    const totalRoomUnits = roomUnits.reduce(
        (sum, value) => sum + value,
        0
    );

    if (totalRoomUnits > mainUnits) {
        billingError(
            "Total room consumption exceeds main meter consumption."
        );
    }

    const sharedUnits = mainUnits - totalRoomUnits;
    const providerCents = Math.round(providerAmount * 100);

    // Calculate Utility Rate
    const rate = providerAmount / mainConsumption;

    // Allocate Usage and Shared Charges
    const usageCents = Number(
        (
            BigInt(providerCents) * BigInt(totalRoomUnits) +
            BigInt(Math.floor(mainUnits / 2))
        ) / BigInt(mainUnits)
    );

    const sharedCents = providerCents - usageCents;

    const usageShares = distributeBillingAmount(
        usageCents,
        roomUnits
    );

    if (allocationMethod === "Proportional" &&
        totalRoomUnits === 0 &&
        sharedCents > 0) {
        billingError(
            "Proportional allocation requires positive room consumption. " +
            "Use Equal allocation instead."
        );
    }

    const sharedWeights = allocationMethod === "Equal"
        ? roomDetails.map(() => 1)
        : roomUnits;

    const sharedShares = distributeBillingAmount(
        sharedCents,
        sharedWeights
    );

    // Generate Individual Room Bills
    const details = roomDetails.map(function (room, index) {
        return {
            roomId: room.roomId,
            userId: room.userId,
            roomName: room.roomName,
            memberName: room.memberName,
            consumption: room.consumption,
            consumptionCharge: usageShares[index] / 100,
            commonAreaCharge: sharedShares[index] / 100,
            totalCharge: (
                usageShares[index] + sharedShares[index]
            ) / 100
        };
    });

    const warnings = rooms
        .filter(room => room.joined_date > billingStart)
        .map(room =>
            room.room_name +
            " was assigned during the billing period. " +
            "Verify that its readings belong to the current tenant."
        );

    return {
        utilityType,
        billingStart,
        billingEnd,
        dueDate,
        allocationMethod,
        totalConsumption: mainConsumption,
        totalAmount: providerAmount,
        rate,
        totalRoomConsumption: totalRoomUnits / 100,
        sharedConsumption: sharedUnits / 100,
        sharedCharge: sharedCents / 100,
        totalAllocated: providerCents / 100,
        details,
        warnings
    };
}

// Billing Transaction
async function runBillingTransaction(req, res, action) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const propertyId = Number(req.params.id);
        const userId = req.session.user.userId;

        const property = await checkBillingAccess(
            connection,
            propertyId,
            userId
        );

        const result = await action(
            connection,
            propertyId,
            property
        );

        await connection.commit();

        res.status(result.status || 200).json(result.data);

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : "Unable to process billing request."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
}

// Preview Utility Bills
app.post(
    "/api/properties/:id/bills/preview",
    async function (req, res) {
        await runBillingTransaction(
            req,
            res,
            async function (connection, propertyId, property) {
                const preview = await calculateUtilityBills(
                    connection,
                    propertyId,
                    property,
                    req.body || {}
                );

                return {
                    data: preview
                };
            }
        );
    }
);

// Save Draft Bills
app.post(
    "/api/properties/:id/bills",
    async function (req, res) {
        await runBillingTransaction(
            req,
            res,
            async function (connection, propertyId, property) {
                const preview = await calculateUtilityBills(
                    connection,
                    propertyId,
                    property,
                    req.body || {}
                );

                if (preview.warnings.length > 0 &&
                    req.body.confirmWarnings !== true) {
                    billingError(
                        "Review and confirm the billing warnings first."
                    );
                }

                const [result] = await connection.query(
                    `INSERT INTO bills (
                        property_id,
                        utility_type,
                        billing_start,
                        billing_end,
                        total_consumption,
                        total_amount,
                        allocation_method,
                        due_date,
                        status
                     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
                    [
                        propertyId,
                        preview.utilityType,
                        preview.billingStart,
                        preview.billingEnd,
                        preview.totalConsumption,
                        preview.totalAmount,
                        preview.allocationMethod,
                        preview.dueDate
                    ]
                );

                const billId = result.insertId;

                for (const detail of preview.details) {
                    await connection.query(
                        `INSERT INTO bill_details (
            bill_id,
            room_id,
            user_id,
            consumption,
            consumption_charge,
            common_area_charge,
            status
        ) VALUES (?, ?, ?, ?, ?, ?, 'Unpaid')`,
                        [
                            billId,
                            detail.roomId,
                            detail.userId,
                            detail.consumption,
                            detail.consumptionCharge,
                            detail.commonAreaCharge
                        ]
                    );
                }

                return {
                    status: 201,
                    data: {
                        message: "Draft bills saved successfully!",
                        billId,
                        preview
                    }
                };
            }
        );
    }
);

// Get Billing Records
app.get(
    "/api/properties/:id/bills",
    async function (req, res) {
        await runBillingTransaction(
            req,
            res,
            async function (connection, propertyId) {
                const [records] = await connection.query(
                    `SELECT
                        b.bill_id,
                        bd.detail_id,
                        b.utility_type,
                        DATE_FORMAT(
                            b.billing_start, '%Y-%m-%d'
                        ) AS billing_start,
                        DATE_FORMAT(
                            b.billing_end, '%Y-%m-%d'
                        ) AS billing_end,
                        DATE_FORMAT(
                            b.due_date, '%Y-%m-%d'
                        ) AS due_date,
                        b.status AS bill_status,
                        bd.status AS payment_status,
                        bd.consumption,
                        bd.consumption_charge,
                        bd.common_area_charge,
                        bd.total_charge,
                        r.room_id,
                        r.room_name,
                        u.full_name,
                        CONCAT(
                            'SW-',
                            b.bill_id,
                            '-',
                            bd.detail_id
                        ) AS bill_reference
                     FROM bills b
                     JOIN bill_details bd
                         ON b.bill_id = bd.bill_id
                     JOIN rooms r
                         ON bd.room_id = r.room_id
                     LEFT JOIN users u
                         ON bd.user_id = u.user_id
                     WHERE b.property_id = ?
                     ORDER BY b.bill_id DESC, r.room_id`,
                    [propertyId]
                );

                return {
                    data: {
                        records
                    }
                };
            }
        );
    }
);

// Get Bill Details
app.get(
    "/api/properties/:id/bills/:billId",
    async function (req, res) {
        await runBillingTransaction(
            req,
            res,
            async function (connection, propertyId) {
                const billId = Number(req.params.billId);

                if (!Number.isInteger(billId) || billId < 1) {
                    billingError("Invalid bill ID.");
                }

                const [bills] = await connection.query(
                    `SELECT
                        bill_id,
                        property_id,
                        utility_type,
                        DATE_FORMAT(
                            billing_start, '%Y-%m-%d'
                        ) AS billing_start,
                        DATE_FORMAT(
                            billing_end, '%Y-%m-%d'
                        ) AS billing_end,
                        DATE_FORMAT(
                            due_date, '%Y-%m-%d'
                        ) AS due_date,
                        total_consumption,
                        total_amount,
                        rate_per_unit,
                        allocation_method,
                        status
                     FROM bills
                     WHERE bill_id = ?
                     AND property_id = ?`,
                    [billId, propertyId]
                );

                if (bills.length === 0) {
                    billingError("Bill not found.", 404);
                }

                const [details] = await connection.query(
                    `SELECT
                        bd.detail_id,
                        bd.room_id,
                        r.room_name,
                        u.full_name,
                        bd.consumption,
                        bd.consumption_charge,
                        bd.common_area_charge,
                        bd.total_charge,
                        bd.status
                     FROM bill_details bd
                     JOIN rooms r
                         ON bd.room_id = r.room_id
                     LEFT JOIN users u
                         ON bd.user_id = u.user_id
                     WHERE bd.bill_id = ?
                     ORDER BY r.room_id`,
                    [billId]
                );

                return {
                    data: {
                        bill: bills[0],
                        details
                    }
                };
            }
        );
    }
);

// Publish Utility Bills
app.post(
    "/api/properties/:id/bills/:billId/publish",
    async function (req, res) {
        await runBillingTransaction(
            req,
            res,
            async function (connection, propertyId) {
                const billId = Number(req.params.billId);

                if (!Number.isInteger(billId) || billId < 1) {
                    billingError("Invalid bill ID.");
                }

                const [bills] = await connection.query(
                    `SELECT bill_id, status, total_amount
                     FROM bills
                     WHERE bill_id = ?
                     AND property_id = ?
                     FOR UPDATE`,
                    [billId, propertyId]
                );

                if (bills.length === 0) {
                    billingError("Bill not found.", 404);
                }

                if (bills[0].status !== "Pending") {
                    billingError(
                        "This bill has already been published.",
                        409
                    );
                }

                const [totals] = await connection.query(
                    `SELECT
                        COUNT(*) AS total_rooms,
                        COALESCE(SUM(total_charge), 0)
                            AS total_allocated
                     FROM bill_details
                     WHERE bill_id = ?`,
                    [billId]
                );

                const allocated = Math.round(
                    Number(totals[0].total_allocated) * 100
                );

                const provider = Math.round(
                    Number(bills[0].total_amount) * 100
                );

                if (Number(totals[0].total_rooms) === 0 ||
                    allocated !== provider) {
                    billingError(
                        "Bill allocation does not match the provider bill."
                    );
                }

                await connection.query(
                    `UPDATE bills
     SET status = 'Unpaid'
     WHERE bill_id = ?
     AND property_id = ?`,
                    [billId, propertyId]
                );

                // Notify Billed Tenants
                await connection.query(
                    `INSERT INTO notifications
    (property_id, user_id, title, message, is_read)
    SELECT DISTINCT
        b.property_id,
        bd.user_id,
        CONCAT('New ', b.utility_type, ' Bill'),
        CONCAT(
            'Your ', LOWER(b.utility_type),
            ' bill is now available. ',
            'Please review your billing details. ',
            'Due date: ',
            DATE_FORMAT(b.due_date, '%M %d, %Y'),
            '.'
        ),
        0
    FROM bill_details bd
JOIN bills b ON bd.bill_id = b.bill_id
JOIN users u ON bd.user_id = u.user_id
WHERE b.bill_id = ?
AND b.property_id = ?
AND bd.user_id IS NOT NULL
AND u.bill_notifications = 1`,
                    [billId, propertyId]
                );

                return {
                    data: {
                        message: "Utility bills published successfully!"
                    }
                };
            }
        );
    }
);
// Tenant Billing
app.get("/api/properties/:id/my-bills", async (req, res) => {
    if (!req.session.user?.userId) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    try {
        const [members] = await db.query(
            `SELECT room_id
             FROM property_members
             WHERE property_id = ?
             AND user_id = ?
             AND role = 'Tenant'`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                message: "You do not have access to these bills."
            });
        }

        const [records] = await db.query(
            `SELECT
                b.bill_id,
                bd.detail_id,
                CONCAT('SW-', b.bill_id, '-', bd.detail_id)
                    AS bill_reference,
                b.utility_type,
                DATE_FORMAT(b.billing_start, '%Y-%m-%d')
                    AS billing_start,
                DATE_FORMAT(b.billing_end, '%Y-%m-%d')
                    AS billing_end,
                DATE_FORMAT(b.due_date, '%Y-%m-%d')
                    AS due_date,
                b.rate_per_unit,
                b.allocation_method,
                bd.consumption,
                bd.consumption_charge,
                bd.common_area_charge,
                bd.total_charge,
                bd.status AS payment_status,
                r.room_name
             FROM bill_details bd
             JOIN bills b ON bd.bill_id = b.bill_id
             JOIN rooms r ON bd.room_id = r.room_id
             WHERE b.property_id = ?
             AND bd.user_id = ?
             AND b.status IN ('Unpaid', 'Paid')
             ORDER BY b.billing_end DESC, bd.detail_id DESC`,
            [propertyId, userId]
        );

        res.json({ records });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to load your bills."
        });
    }
});
// Payment Transaction
async function runPaymentTransaction(req, res, role, action) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [members] = await connection.query(
            `SELECT pm.role, pm.room_id
             FROM property_members pm
             JOIN properties p ON pm.property_id = p.property_id
             WHERE pm.property_id = ?
             AND pm.user_id = ?
             FOR UPDATE`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            billingError("Access denied.", 403);
        }

        const member = members[0];

        if (role && member.role !== role) {
            billingError("Access denied.", 403);
        }

        const result = await action(
            connection,
            propertyId,
            userId,
            member
        );

        await connection.commit();

        res.status(result.status || 200).json(result.data);

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error.message);

        res.status(error.status || 500).json({
            message: error.status
                ? error.message
                : "Unable to process payment."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
}

// Submit Payment
app.post("/api/properties/:id/payments", async function (req, res) {
    await runPaymentTransaction(
        req,
        res,
        "Tenant",
        async function (connection, propertyId, userId, member) {
            const {
                detailId,
                paymentMethod,
                referenceNumber,
                paymentDate
            } = req.body || {};

            const billDetailId = Number(detailId);

            if (!Number.isInteger(billDetailId) || billDetailId < 1) {
                billingError("Please select a bill.");
            }

            const methods = [
                "Cash",
                "GCash",
                "Maya",
                "Bank Transfer"
            ];

            if (!methods.includes(paymentMethod)) {
                billingError("Please select a payment method.");
            }

            const reference = typeof referenceNumber === "string"
                ? referenceNumber.trim()
                : "";

            if (paymentMethod !== "Cash" && !reference) {
                billingError("Please enter a reference number.");
            }

            if (reference.length > 100) {
                billingError("Reference number is too long.");
            }

            const today = new Date().toLocaleDateString("en-CA", {
                timeZone: "Asia/Manila"
            });

            if (!validBillingDate(paymentDate) || paymentDate > today) {
                billingError("Please enter a valid payment date.");
            }

            // Check Tenant Bill
            const [bills] = await connection.query(
                `SELECT
                    bd.detail_id,
                    bd.total_charge,
                    bd.status,
                    b.status AS bill_status
                 FROM bill_details bd
                 JOIN bills b ON bd.bill_id = b.bill_id
                 WHERE bd.detail_id = ?
                 AND bd.user_id = ?
                 AND b.property_id = ?
                 FOR UPDATE`,
                [billDetailId, userId, propertyId]
            );

            if (bills.length === 0) {
                billingError("Bill not found.", 404);
            }

            const bill = bills[0];

            if (bill.bill_status !== "Unpaid") {
                billingError("This bill is not available for payment.");
            }

            if (bill.status === "Paid") {
                billingError("This bill is already paid.", 409);
            }

            if (Number(bill.total_charge) <= 0) {
                billingError("This bill has no payable balance.");
            }

            // Prevent Duplicate Payments
            const [existingPayments] = await connection.query(
                `SELECT payment_id
                 FROM payments
                 WHERE detail_id = ?
                 AND status IN ('Pending', 'Confirmed')
                 FOR UPDATE`,
                [billDetailId]
            );

            if (existingPayments.length > 0) {
                billingError(
                    "A payment already exists for this bill.",
                    409
                );
            }

            // Save Payment
            const [result] = await connection.query(
                `INSERT INTO payments (
                    detail_id,
                    user_id,
                    amount,
                    payment_method,
                    reference_number,
                    payment_date,
                    status
                 ) VALUES (?, ?, ?, ?, ?, ?, 'Pending')`,
                [
                    billDetailId,
                    userId,
                    bill.total_charge,
                    paymentMethod,
                    reference || null,
                    paymentDate
                ]
            );
            // Notify Property Managers
            await notifyManagers(
                connection,
                propertyId,
                "New Payment Submission",
                req.session.user.fullName +
                " submitted a payment of PHP " +
                Number(bill.total_charge).toFixed(2) +
                ". Please review the payment."
            );

            return {
                status: 201,
                data: {
                    message: "Payment submitted for verification!",
                    paymentId: result.insertId
                }
            };
        }
    );
});

// Get Payment Records
app.get("/api/properties/:id/payments", async function (req, res) {
    await runPaymentTransaction(
        req,
        res,
        null,
        async function (connection, propertyId, userId, member) {
            let query = `
                SELECT
                    p.payment_id,
                    p.detail_id,
                    CONCAT('PAY-', LPAD(p.payment_id, 4, '0'))
                        AS payment_reference,
                    CONCAT('SW-', b.bill_id, '-', bd.detail_id)
                        AS bill_reference,
                    u.full_name,
                    r.room_name,
                    b.utility_type,
                    p.amount,
                    p.payment_method,
                    p.reference_number,
                    DATE_FORMAT(p.payment_date, '%Y-%m-%d')
                        AS payment_date,
                    p.status
                FROM payments p
                JOIN bill_details bd
                    ON p.detail_id = bd.detail_id
                JOIN bills b
                    ON bd.bill_id = b.bill_id
                JOIN rooms r
                    ON bd.room_id = r.room_id
                JOIN users u
                    ON p.user_id = u.user_id
                WHERE b.property_id = ?
            `;

            const parameters = [propertyId];

            // Tenant Can Only View Own Payments
            if (member.role === "Tenant") {
                query += " AND p.user_id = ?";
                parameters.push(userId);
            }

            query += " ORDER BY p.payment_id DESC";

            const [records] = await connection.query(
                query,
                parameters
            );

            return {
                data: {
                    role: member.role,
                    records
                }
            };
        }
    );
});

// Verify Payment
app.post(
    "/api/properties/:id/payments/:paymentId/review",
    async function (req, res) {
        await runPaymentTransaction(
            req,
            res,
            "Manager",
            async function (connection, propertyId) {
                const paymentId = Number(req.params.paymentId);
                const { action } = req.body || {};

                if (!Number.isInteger(paymentId) || paymentId < 1) {
                    billingError("Invalid payment ID.");
                }

                if (!["Confirmed", "Rejected"].includes(action)) {
                    billingError("Invalid payment action.");
                }

                // Find Payment
                const [payments] = await connection.query(
                    `SELECT
                        p.payment_id,
                        p.detail_id,
                        p.status,
                        p.amount,
                        bd.total_charge,
                        bd.status AS detail_status,
                        b.bill_id,
                        b.status AS bill_status
                     FROM payments p
                     JOIN bill_details bd
                        ON p.detail_id = bd.detail_id
                     JOIN bills b
                        ON bd.bill_id = b.bill_id
                     WHERE p.payment_id = ?
                     AND b.property_id = ?
                     FOR UPDATE`,
                    [paymentId, propertyId]
                );

                if (payments.length === 0) {
                    billingError("Payment not found.", 404);
                }

                const payment = payments[0];

                if (payment.status !== "Pending") {
                    billingError(
                        "This payment has already been reviewed.",
                        409
                    );
                }

                if (action === "Confirmed") {
                    if (payment.bill_status !== "Unpaid" ||
                        payment.detail_status === "Paid") {
                        billingError("This bill cannot be paid.", 409);
                    }

                    if (Number(payment.amount) !==
                        Number(payment.total_charge)) {
                        billingError("Payment amount does not match the bill.");
                    }
                }

                // Notify Tenant
                await connection.query(
                    `INSERT INTO notifications
    (property_id, user_id, title, message, is_read)
    SELECT
        b.property_id,
        p.user_id,
        ?,
        ?,
        0
    FROM payments p
    JOIN bill_details bd
        ON p.detail_id = bd.detail_id
    JOIN bills b
    ON bd.bill_id = b.bill_id
JOIN users u
    ON p.user_id = u.user_id
WHERE p.payment_id = ?
AND b.property_id = ?
AND u.payment_notifications = 1`,
                    [
                        action === "Confirmed"
                            ? "Payment Verified"
                            : "Payment Rejected",
                        action === "Confirmed"
                            ? "Your payment has been verified by the property manager."
                            : "Your payment has been rejected. Please review your payment details.",
                        paymentId,
                        propertyId
                    ]
                );

                // Mark Room Bill as Paid
                if (action === "Confirmed") {
                    await connection.query(
                        `UPDATE bill_details
                         SET status = 'Paid'
                         WHERE detail_id = ?`,
                        [payment.detail_id]
                    );

                    // Check Remaining Unpaid Bills
                    const [remaining] = await connection.query(
                        `SELECT COUNT(*) AS total
                         FROM bill_details
                         WHERE bill_id = ?
                         AND status = 'Unpaid'`,
                        [payment.bill_id]
                    );

                    if (Number(remaining[0].total) === 0) {
                        await connection.query(
                            `UPDATE bills
                             SET status = 'Paid'
                             WHERE bill_id = ?`,
                            [payment.bill_id]
                        );
                    }
                }

                return {
                    data: {
                        message: action === "Confirmed"
                            ? "Payment verified successfully!"
                            : "Payment rejected."
                    }
                };
            }
        );
    }
);
// Dispute Records
app.get("/api/properties/:id/disputes", async function (req, res) {
    await runPaymentTransaction(
        req,
        res,
        null,
        async function (connection, propertyId, userId, member) {
            let sql = `
                SELECT
                    d.dispute_id,
                    CONCAT('DSP-', LPAD(d.dispute_id, 4, '0')) AS case_reference,
                    d.category,
                    d.description,
                    d.status,
                    d.manager_response,
                    d.detail_id,
                    d.reading_id,
                    DATE_FORMAT(d.created_at, '%Y-%m-%d') AS submitted_date,
                    u.full_name,
                    CONCAT('SW-', b.bill_id, '-', bd.detail_id) AS bill_reference
                FROM disputes d
                JOIN users u ON d.user_id = u.user_id
                LEFT JOIN bill_details bd ON d.detail_id = bd.detail_id
                LEFT JOIN bills b ON bd.bill_id = b.bill_id
                WHERE d.property_id = ?
            `;

            const params = [propertyId];

            // Tenant Privacy
            if (member.role === "Tenant") {
                sql += " AND d.user_id = ?";
                params.push(userId);
            }

            sql += " ORDER BY d.dispute_id DESC";

            const [records] = await connection.execute(sql, params);

            return {
                status: 200,
                data: {
                    role: member.role,
                    records: records
                }
            };
        }
    );
});

// Submit Dispute
app.post("/api/properties/:id/disputes", async function (req, res) {
    await runPaymentTransaction(
        req,
        res,
        "Tenant",
        async function (connection, propertyId, userId, member) {
            const detailId = Number(req.body.detailId);
            const category = String(req.body.category || "").trim();
            const description = String(req.body.description || "").trim();

            const categories = [
                "Billing allocation",
                "Consumption concern",
                "Payment concern",
                "Incorrect bill",
                "Incorrect meter reading",
                "Other"
            ];

            // Validate Inputs
            if (!Number.isInteger(detailId) || detailId <= 0) {
                billingError("Please select a valid bill.");
            }

            if (!categories.includes(category)) {
                billingError("Please select a valid category.");
            }

            if (description.length < 10 || description.length > 1000) {
                billingError(
                    "Description must contain 10 to 1000 characters."
                );
            }

            // Check Bill Ownership
            const [bills] = await connection.execute(
                `SELECT bd.detail_id
                 FROM bill_details bd
                 JOIN bills b ON bd.bill_id = b.bill_id
                 WHERE bd.detail_id = ?
                 AND b.property_id = ?
                 AND bd.user_id = ?
                 AND b.status IN ('Unpaid', 'Paid')
                 FOR UPDATE`,
                [detailId, propertyId, userId]
            );

            if (bills.length === 0) {
                billingError("Selected bill is not available.", 403);
            }

            // Check Existing Dispute
            const [existing] = await connection.execute(
                `SELECT dispute_id
                 FROM disputes
                 WHERE property_id = ?
                 AND user_id = ?
                 AND detail_id = ?
                 AND category = ?
                 AND status IN ('Pending', 'Under Review')`,
                [propertyId, userId, detailId, category]
            );

            if (existing.length > 0) {
                billingError(
                    "You already have an open dispute for this concern."
                );
            }

            // Save Dispute
            const [result] = await connection.execute(
                `INSERT INTO disputes
                (
                    property_id,
                    user_id,
                    detail_id,
                    category,
                    description,
                    status
                )
                VALUES (?, ?, ?, ?, ?, 'Pending')`,
                [
                    propertyId,
                    userId,
                    detailId,
                    category,
                    description
                ]
            );
            // Notify Property Managers
            await notifyManagers(
                connection,
                propertyId,
                "New Dispute Submitted",
                req.session.user.fullName +
                " submitted a dispute regarding " +
                category +
                ". Please review the concern."
            );

            return {
                status: 201,
                data: {
                    message: "Dispute submitted successfully!",
                    disputeId: result.insertId
                }
            };
        }
    );
});

// Review Dispute
app.post(
    "/api/properties/:id/disputes/:disputeId/review",
    async function (req, res) {
        await runPaymentTransaction(
            req,
            res,
            "Manager",
            async function (connection, propertyId, userId, member) {
                const disputeId = Number(req.params.disputeId);
                const status = String(req.body.status || "").trim();
                const response = String(req.body.response || "").trim();

                const allowedStatuses = [
                    "Under Review",
                    "Resolved",
                    "Rejected"
                ];

                // Validate Inputs
                if (!Number.isInteger(disputeId) || disputeId <= 0) {
                    billingError("Invalid dispute.");
                }

                if (!allowedStatuses.includes(status)) {
                    billingError("Invalid dispute status.");
                }

                if (response.length < 5 || response.length > 1000) {
                    billingError(
                        "Response must contain 5 to 1000 characters."
                    );
                }

                // Find Dispute
                const [records] = await connection.execute(
                    `SELECT dispute_id, status
                     FROM disputes
                     WHERE dispute_id = ?
                     AND property_id = ?
                     FOR UPDATE`,
                    [disputeId, propertyId]
                );

                if (records.length === 0) {
                    billingError("Dispute not found.", 404);
                }

                const dispute = records[0];

                if (
                    dispute.status === "Resolved" ||
                    dispute.status === "Rejected"
                ) {
                    billingError("This dispute is already closed.");
                }

                // Save Manager Response
                await connection.execute(
                    `UPDATE disputes
                     SET status = ?,
                         manager_response = ?
                     WHERE dispute_id = ?
                     AND property_id = ?`,
                    [
                        status,
                        response,
                        disputeId,
                        propertyId
                    ]
                );
                // Notify Tenant
                await connection.query(
                    `INSERT INTO notifications
    (property_id, user_id, title, message, is_read)
    SELECT
        property_id,
        user_id,
        ?,
        ?,
        0
    FROM disputes
    WHERE dispute_id = ?
    AND property_id = ?
    AND EXISTS (
        SELECT 1 FROM users u
        WHERE u.user_id = disputes.user_id
        AND u.dispute_notifications = 1
    )`,
                    [
                        "Dispute " + status,
                        "The property manager has updated your dispute status to " +
                        status +
                        ". Please check the Disputes page for the response.",
                        disputeId,
                        propertyId
                    ]
                );

                return {
                    status: 200,
                    data: {
                        message: "Dispute status updated successfully!"
                    }
                };
            }
        );
    }
);
// Reports and Analytics
app.get("/api/properties/:id/analytics", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    // Get Selected Month
    const currentMonth = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit"
    }).formatToParts(new Date());

    const now =
        currentMonth.find(p => p.type === "year").value + "-" +
        currentMonth.find(p => p.type === "month").value;

    const month = req.query.month ?? now;

    if (
        typeof month !== "string" ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
        month > now
    ) {
        return res.status(400).json({
            message: "Invalid analytics month."
        });
    }

    try {
        // Check Property Membership
        const [members] = await db.query(`
            SELECT role, room_id
            FROM property_members
            WHERE property_id = ? AND user_id = ?
        `, [propertyId, userId]);

        if (members.length === 0) {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        const member = members[0];
        const isAdmin = member.role === "Manager";

        // Restrict Tenant Records
        const roomFilter = isAdmin ? "" : "AND bd.user_id = ?";

        const billParams = isAdmin
            ? [propertyId]
            : [propertyId, userId];

        // Monthly Billing and Collection Summary
        const [billingSummary] = await db.query(`
            SELECT
                COALESCE(SUM(bd.total_charge), 0) AS total_billed,
                COALESCE(SUM(
                    CASE
                        WHEN bd.status = 'Paid'
                        THEN bd.total_charge
                        ELSE 0
                    END
                ), 0) AS total_paid
            FROM bill_details bd
            JOIN bills b ON bd.bill_id = b.bill_id
            WHERE b.property_id = ?
            AND b.status IN ('Unpaid', 'Paid')
            AND DATE_FORMAT(b.billing_end, '%Y-%m') = ?
            ${roomFilter}
        `, isAdmin
            ? [propertyId, month]
            : [propertyId, month, userId]
        );

        const totalBilled = Number(billingSummary[0].total_billed);
        const totalPaid = Number(billingSummary[0].total_paid);

        const collectionRate = totalBilled > 0
            ? (totalPaid / totalBilled) * 100
            : 0;

        // Restrict Tenant Consumption
        const readingFilter = isAdmin ? "" : `
            AND EXISTS (
                SELECT 1
                FROM room_assignments ra
                JOIN property_members pm
                    ON ra.member_id = pm.member_id
                WHERE ra.assignment_id = mr.assignment_id
                AND ra.room_id = r.room_id
                AND pm.property_id = r.property_id
                AND pm.user_id = ?
            )
        `;

        const readingParams = isAdmin
            ? [propertyId, month]
            : [propertyId, month, userId];

        // Average Monthly Utility Consumption
        const [consumptionSummary] = await db.query(`
            SELECT
                utility_type,
                AVG(monthly_consumption) AS average_consumption
            FROM (
                SELECT
                    m.utility_type,
                    r.room_id,
                    DATE_FORMAT(mr.reading_date, '%Y-%m') AS month,
                    SUM(mr.consumption) AS monthly_consumption
                FROM meter_readings mr
                JOIN meters m ON mr.meter_id = m.meter_id
                JOIN rooms r ON m.room_id = r.room_id
                WHERE r.property_id = ?
                AND DATE_FORMAT(mr.reading_date, '%Y-%m') = ?
                ${readingFilter}
                GROUP BY
                    m.utility_type,
                    r.room_id,
                    DATE_FORMAT(mr.reading_date, '%Y-%m')
            ) AS monthly_readings
            GROUP BY utility_type
        `, readingParams);

        let averageElectricity = null;
        let averageWater = null;

        consumptionSummary.forEach(record => {
            if (record.utility_type === "Electricity") {
                averageElectricity = Number(
                    record.average_consumption
                );
            }

            if (record.utility_type === "Water") {
                averageWater = Number(
                    record.average_consumption
                );
            }
        });

        // Utility Cost Trend
        const [utilityTrend] = await db.query(`
            SELECT
                DATE_FORMAT(b.billing_end, '%Y-%m') AS month,
                b.utility_type,
                SUM(bd.total_charge) AS total_cost
            FROM bill_details bd
            JOIN bills b ON bd.bill_id = b.bill_id
            WHERE b.property_id = ?
            AND b.status IN ('Unpaid', 'Paid')
            AND b.billing_end >= DATE_FORMAT(
                DATE_SUB(CURDATE(), INTERVAL 5 MONTH),
                '%Y-%m-01'
            )
            ${roomFilter}
            GROUP BY
                DATE_FORMAT(b.billing_end, '%Y-%m'),
                b.utility_type
            ORDER BY month ASC
        `, billParams);

        // Send Analytics Data
        res.json({
            role: member.role,
            month: month,

            summary: {
                totalBilled: totalBilled,
                totalPaid: totalPaid,
                outstanding: totalBilled - totalPaid,

                collectionRate: Number(
                    collectionRate.toFixed(2)
                ),

                averageElectricity: averageElectricity === null
                    ? null
                    : Number(averageElectricity.toFixed(2)),

                averageWater: averageWater === null
                    ? null
                    : Number(averageWater.toFixed(2))
            },

            utilityTrend: utilityTrend
        });

    } catch (error) {
        console.error("Analytics error:", error);

        res.status(500).json({
            message: "Unable to load analytics."
        });
    }
});
// Report Access
async function checkReportAccess(propertyId, userId) {
    const [members] = await db.query(`
        SELECT role, room_id
        FROM property_members
        WHERE property_id = ? AND user_id = ?
    `, [propertyId, userId]);

    return members[0] || null;
}

// Generate Report
app.post("/api/properties/:id/reports", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;
    const { reportType, reportPeriod } = req.body;

    const allowedTypes = [
        "Utility summary",
        "Payment reconciliation",
        "Occupancy summary",
        "Dispute audit",
        "Electricity report",
        "Water report",
        "Billing report",
        "Outstanding balance",
        "Activity report"
    ];

    if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    if (!allowedTypes.includes(reportType)) {
        return res.status(400).json({
            message: "Invalid report type."
        });
    }

    if (
        typeof reportPeriod !== "string" ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(reportPeriod)
    ) {
        return res.status(400).json({
            message: "Invalid reporting period."
        });
    }

    const currentPeriod = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit"
    }).formatToParts(new Date());

    const currentMonth =
        currentPeriod.find(p => p.type === "year").value +
        "-" +
        currentPeriod.find(p => p.type === "month").value;

    if (reportPeriod > currentMonth) {
        return res.status(400).json({
            message: "Future reporting periods are not allowed."
        });
    }

    try {
        const member = await checkReportAccess(
            propertyId,
            userId
        );

        if (!member) {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        const isAdmin = member.role === "Manager";

        const adminOnlyReports = [
            "Occupancy summary",
            "Dispute audit",
            "Activity report"
        ];

        if (!isAdmin && adminOnlyReports.includes(reportType)) {
            return res.status(403).json({
                message: "Only managers can generate this report."
            });
        }

        if (
            reportType === "Occupancy summary" &&
            reportPeriod !== currentMonth
        ) {
            return res.status(400).json({
                message: "Occupancy reports are only available for the current month."
            });
        }

        let headers = [];
        let records = [];

        // Utility Consumption Reports
        if ([
            "Utility summary",
            "Electricity report",
            "Water report"
        ].includes(reportType)) {
            const roomFilter = isAdmin
                ? ""
                : `AND EXISTS (
            SELECT 1
            FROM room_assignments ra
            JOIN property_members pm
                ON ra.member_id = pm.member_id
            WHERE ra.assignment_id = mr.assignment_id
            AND ra.room_id = r.room_id
            AND pm.property_id = r.property_id
            AND pm.user_id = ?
        )`;

            const params = [propertyId, reportPeriod];

            if (!isAdmin) {
                params.push(userId);
            }

            let utilityFilter = "";

            if (reportType === "Electricity report") {
                utilityFilter = "AND m.utility_type = ?";
                params.push("Electricity");
            }

            if (reportType === "Water report") {
                utilityFilter = "AND m.utility_type = ?";
                params.push("Water");
            }

            const [rows] = await db.query(`
                SELECT
                    r.room_name,
                    m.utility_type,
                    m.meter_number,
                    DATE_FORMAT(
                        mr.reading_date,
                        '%Y-%m-%d'
                    ) AS reading_date,
                    mr.previous_reading,
                    mr.current_reading,
                    mr.consumption
                FROM meter_readings mr
                JOIN meters m
                    ON mr.meter_id = m.meter_id
                JOIN rooms r
                    ON m.room_id = r.room_id
                WHERE r.property_id = ?
                AND DATE_FORMAT(
                    mr.reading_date,
                    '%Y-%m'
                ) = ?
                ${roomFilter}
                ${utilityFilter}
                ORDER BY mr.reading_date DESC
            `, params);

            headers = [
                "Room",
                "Utility",
                "Meter number",
                "Reading date",
                "Previous reading",
                "Current reading",
                "Consumption"
            ];

            records = rows.map(row => [
                row.room_name,
                row.utility_type,
                row.meter_number,
                row.reading_date,
                row.previous_reading,
                row.current_reading,
                row.consumption
            ]);
        }
        // Billing and Outstanding Balance Reports
        if ([
            "Billing report",
            "Outstanding balance"
        ].includes(reportType)) {
            const userFilter = isAdmin
                ? ""
                : "AND bd.user_id = ?";

            const statusFilter = reportType === "Outstanding balance"
                ? "AND bd.status = 'Unpaid'"
                : "";

            const params = [propertyId, reportPeriod];

            if (!isAdmin) {
                params.push(userId);
            }

            const [rows] = await db.query(`
        SELECT
            b.bill_id,
            bd.detail_id,
            u.full_name,
            r.room_name,
            b.utility_type,
            DATE_FORMAT(b.billing_start, '%Y-%m-%d') AS billing_start,
            DATE_FORMAT(b.billing_end, '%Y-%m-%d') AS billing_end,
            DATE_FORMAT(b.due_date, '%Y-%m-%d') AS due_date,
            bd.consumption,
            bd.consumption_charge,
            bd.common_area_charge,
            bd.total_charge,
            bd.status
        FROM bill_details bd
        JOIN bills b
            ON bd.bill_id = b.bill_id
        JOIN rooms r
            ON bd.room_id = r.room_id
        LEFT JOIN users u
            ON bd.user_id = u.user_id
        WHERE b.property_id = ?
        AND DATE_FORMAT(b.billing_end, '%Y-%m') = ?
        AND b.status IN ('Unpaid', 'Paid')
        ${userFilter}
        ${statusFilter}
        ORDER BY b.billing_end DESC, bd.detail_id DESC
    `, params);

            headers = [
                "Bill reference",
                "Member",
                "Room",
                "Utility",
                "Billing start",
                "Billing end",
                "Due date",
                "Consumption",
                "Consumption charge (PHP)",
                "Shared charge (PHP)",
                "Total charge (PHP)",
                "Payment status"
            ];

            records = rows.map(row => [
                "SW-" + row.bill_id + "-" + row.detail_id,
                row.full_name || "Unassigned",
                row.room_name,
                row.utility_type,
                row.billing_start,
                row.billing_end,
                row.due_date,
                row.consumption,
                row.consumption_charge,
                row.common_area_charge,
                row.total_charge,
                row.status
            ]);
        }
        // Activity Report
        if (reportType === "Activity report") {
            const [rows] = await db.query(`
        SELECT
            mr.reading_date AS activity_date,
            'Meter reading' AS activity_type,
            u.full_name AS member_name,
            CONCAT(
                r.room_name, ' - ',
                m.utility_type, ' - ',
                mr.consumption, ' units'
            ) AS description,
            'Recorded' AS status
        FROM meter_readings mr
        JOIN meters m
            ON mr.meter_id = m.meter_id
        JOIN rooms r
            ON m.room_id = r.room_id
        LEFT JOIN users u
            ON mr.recorded_by = u.user_id
        WHERE r.property_id = ?
        AND DATE_FORMAT(mr.reading_date, '%Y-%m') = ?

        UNION ALL

        SELECT
            p.payment_date,
            'Payment',
            u.full_name,
            CONCAT(
                'PAY-',
                LPAD(p.payment_id, 4, '0'),
                ' - PHP ', p.amount
            ),
            p.status
        FROM payments p
        JOIN users u
            ON p.user_id = u.user_id
        JOIN bill_details bd
            ON p.detail_id = bd.detail_id
        JOIN bills b
            ON bd.bill_id = b.bill_id
        WHERE b.property_id = ?
        AND DATE_FORMAT(p.payment_date, '%Y-%m') = ?

        UNION ALL

        SELECT
            d.created_at,
            'Dispute',
            u.full_name,
            d.category,
            d.status
        FROM disputes d
        JOIN users u
            ON d.user_id = u.user_id
        WHERE d.property_id = ?
        AND DATE_FORMAT(d.created_at, '%Y-%m') = ?

        UNION ALL

        SELECT
            oq.requested_at,
            'Room request',
            u.full_name,
            oq.request_type,
            oq.status
        FROM occupancy_requests oq
        JOIN room_assignments ra
            ON oq.assignment_id = ra.assignment_id
        JOIN property_members pm
            ON ra.member_id = pm.member_id
        JOIN users u
            ON pm.user_id = u.user_id
        WHERE pm.property_id = ?
        AND DATE_FORMAT(oq.requested_at, '%Y-%m') = ?

        ORDER BY activity_date DESC
    `, [
                propertyId, reportPeriod,
                propertyId, reportPeriod,
                propertyId, reportPeriod,
                propertyId, reportPeriod
            ]);

            headers = [
                "Date",
                "Activity",
                "User",
                "Description",
                "Status"
            ];

            records = rows.map(row => [
                row.activity_date,
                row.activity_type,
                row.member_name || "Unknown",
                row.description,
                row.status
            ]);
        }
        // Payment Reconciliation
        if (reportType === "Payment reconciliation") {
            const userFilter = isAdmin
                ? ""
                : "AND p.user_id = ?";

            const params = isAdmin
                ? [propertyId, reportPeriod]
                : [propertyId, reportPeriod, userId];

            const [rows] = await db.query(`
                SELECT
                    p.payment_id,
                    u.full_name,
                    r.room_name,
                    b.utility_type,
                    p.amount,
                    p.payment_method,
                    DATE_FORMAT(
                        p.payment_date,
                        '%Y-%m-%d'
                    ) AS payment_date,
                    p.status
                FROM payments p
                JOIN users u
                    ON p.user_id = u.user_id
                JOIN bill_details bd
                    ON p.detail_id = bd.detail_id
                JOIN bills b
                    ON bd.bill_id = b.bill_id
                JOIN rooms r
                    ON bd.room_id = r.room_id
                WHERE b.property_id = ?
                AND DATE_FORMAT(
                    p.payment_date,
                    '%Y-%m'
                ) = ?
                ${userFilter}
                ORDER BY p.payment_date DESC
            `, params);

            headers = [
                "Payment ID",
                "Member",
                "Room",
                "Utility",
                "Amount (PHP)",
                "Payment method",
                "Payment date",
                "Status"
            ];

            records = rows.map(row => [
                "PAY-" + String(row.payment_id).padStart(4, "0"),
                row.full_name,
                row.room_name,
                row.utility_type,
                row.amount,
                row.payment_method,
                row.payment_date,
                row.status
            ]);
        }

        // Occupancy Summary
        if (reportType === "Occupancy summary") {
            const [rows] = await db.query(`
                SELECT
                    r.room_name,
                    r.status,
                    COALESCE(
                        u.full_name,
                        'Unassigned'
                    ) AS member_name,
                    DATE_FORMAT(
                        pm.joined_at,
                        '%Y-%m-%d'
                    ) AS joined_date
                FROM rooms r
                LEFT JOIN property_members pm
                    ON r.room_id = pm.room_id
                    AND pm.property_id = r.property_id
                    AND pm.role = 'Tenant'
                LEFT JOIN users u
                    ON pm.user_id = u.user_id
                WHERE r.property_id = ?
                ORDER BY r.room_id ASC
            `, [propertyId]);

            headers = [
                "Room",
                "Occupancy status",
                "Assigned member",
                "Joined date"
            ];

            records = rows.map(row => [
                row.room_name,
                row.status,
                row.member_name,
                row.joined_date || ""
            ]);
        }

        // Dispute Audit
        if (reportType === "Dispute audit") {
            const userFilter = isAdmin
                ? ""
                : "AND d.user_id = ?";

            const params = isAdmin
                ? [propertyId, reportPeriod]
                : [propertyId, reportPeriod, userId];

            const [rows] = await db.query(`
                SELECT
                    d.dispute_id,
                    u.full_name,
                    d.category,
                    d.description,
                    d.status,
                    d.manager_response,
                    DATE_FORMAT(
                        d.created_at,
                        '%Y-%m-%d'
                    ) AS submitted_date
                FROM disputes d
                JOIN users u
                    ON d.user_id = u.user_id
                WHERE d.property_id = ?
                AND DATE_FORMAT(
                    d.created_at,
                    '%Y-%m'
                ) = ?
                ${userFilter}
                ORDER BY d.created_at DESC
            `, params);

            headers = [
                "Case reference",
                "Submitted by",
                "Category",
                "Description",
                "Status",
                "Manager response",
                "Submitted date"
            ];

            records = rows.map(row => [
                "DSP-" + String(row.dispute_id).padStart(4, "0"),
                row.full_name,
                row.category,
                row.description,
                row.status,
                row.manager_response || "",
                row.submitted_date
            ]);
        }

        // Save Report Contents
        const reportData = {
            headers: headers,
            records: records,
            generatedAt: new Date().toISOString()
        };

        const [result] = await db.query(`
            INSERT INTO reports (
                property_id,
                generated_by,
                report_type,
                report_period,
                file_format,
                report_data,
                status
            )
            VALUES (?, ?, ?, ?, 'CSV', ?, 'Ready')
        `, [
            propertyId,
            userId,
            reportType,
            reportPeriod,
            JSON.stringify(reportData)
        ]);

        res.status(201).json({
            message: "Report generated successfully!",
            reportId: result.insertId,
            recordCount: records.length
        });

    } catch (error) {
        console.error("Report generation error:", error);

        res.status(500).json({
            message: "Unable to generate report."
        });
    }
});

// Get Saved Reports
app.get("/api/properties/:id/reports", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId <= 0) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    try {
        const member = await checkReportAccess(
            propertyId,
            userId
        );

        if (!member) {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        const isAdmin = member.role === "Manager";

        const userFilter = isAdmin
            ? ""
            : `AND generated_by = ?
               AND report_type <> 'Occupancy summary'`;

        const params = isAdmin
            ? [propertyId]
            : [propertyId, userId];

        const [records] = await db.query(`
            SELECT
                report_id,
                report_type,
                report_period,
                file_format,
                status,
                DATE_FORMAT(
                    created_at,
                    '%Y-%m-%d %H:%i:%s'
                ) AS generated_date
            FROM reports
            WHERE property_id = ?
            ${userFilter}
            ORDER BY report_id DESC
        `, params);

        res.json({
            role: member.role,
            records: records
        });

    } catch (error) {
        console.error("Reports error:", error);

        res.status(500).json({
            message: "Unable to load reports."
        });
    }
});

// Get Report Contents
app.get(
    "/api/properties/:id/reports/:reportId",
    async (req, res) => {
        if (!req.session.user) {
            return res.status(401).json({
                message: "Please log in first."
            });
        }

        const propertyId = Number(req.params.id);
        const reportId = Number(req.params.reportId);
        const userId = req.session.user.userId;

        if (
            !Number.isInteger(propertyId) ||
            propertyId <= 0 ||
            !Number.isInteger(reportId) ||
            reportId <= 0
        ) {
            return res.status(400).json({
                message: "Invalid report."
            });
        }

        try {
            const member = await checkReportAccess(
                propertyId,
                userId
            );

            if (!member) {
                return res.status(403).json({
                    message: "Access denied."
                });
            }

            const isAdmin = member.role === "Manager";

            const userFilter = isAdmin
                ? ""
                : `AND generated_by = ?
                   AND report_type <> 'Occupancy summary'`;

            const params = isAdmin
                ? [propertyId, reportId]
                : [propertyId, reportId, userId];

            const [reports] = await db.query(`
                SELECT
                    report_id,
                    report_type,
                    report_period,
                    file_format,
                    report_data,
                    status
                FROM reports
                WHERE property_id = ?
                AND report_id = ?
                ${userFilter}
            `, params);

            if (reports.length === 0) {
                return res.status(404).json({
                    message: "Report not found."
                });
            }

            const report = reports[0];

            res.json({
                reportId: report.report_id,
                reportType: report.report_type,
                reportPeriod: report.report_period,
                fileFormat: report.file_format,
                status: report.status,
                data: JSON.parse(report.report_data)
            });

        } catch (error) {
            console.error("Report contents error:", error);

            res.status(500).json({
                message: "Unable to retrieve report."
            });
        }
    }
);
// Get Room Assignment History
app.get("/api/properties/:id/assignments", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = req.params.id;
    const userId = req.session.user.userId;

    try {
        const [access] = await db.query(
            `SELECT member_id
            FROM property_members
            WHERE property_id = ?
            AND user_id = ?
            AND role = 'Manager'`,
            [propertyId, userId]
        );

        if (access.length === 0) {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        const [records] = await db.query(
            `SELECT
                ra.assignment_id,
                pm.member_id,
                u.full_name,
                r.room_name,
                DATE_FORMAT(ra.check_in_date, '%Y-%m-%d') AS check_in_date,
                DATE_FORMAT(ra.check_out_date, '%Y-%m-%d') AS check_out_date,
                ra.status
            FROM room_assignments ra
            JOIN property_members pm
                ON ra.member_id = pm.member_id
            JOIN users u
                ON pm.user_id = u.user_id
            JOIN rooms r
                ON ra.room_id = r.room_id
                AND r.property_id = pm.property_id
            WHERE pm.property_id = ?
            ORDER BY ra.assignment_id DESC`,
            [propertyId]
        );

        res.json({ records });
    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to load room assignments."
        });
    }
});
// Get Occupancy Requests
app.get("/api/properties/:id/occupancy-requests", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    try {
        const [members] = await db.query(
            `SELECT member_id, role
            FROM property_members
            WHERE property_id = ?
            AND user_id = ?`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                message: "Access denied."
            });
        }

        const member = members[0];
        const isAdmin = member.role === "Manager";

        const userFilter = isAdmin
            ? ""
            : "AND pm.user_id = ?";

        const params = isAdmin
            ? [propertyId]
            : [propertyId, userId];

        const [records] = await db.query(
            `SELECT
                oq.request_id,
                oq.request_type,
                oq.reason,
                oq.status,
                oq.admin_response,
                oq.requested_at,
                oq.reviewed_at,
                u.full_name,
                r.room_name AS current_room,
                tr.room_name AS target_room
            FROM occupancy_requests oq
            JOIN room_assignments ra
                ON oq.assignment_id = ra.assignment_id
            JOIN property_members pm
                ON ra.member_id = pm.member_id
            JOIN users u
                ON pm.user_id = u.user_id
            JOIN rooms r
                ON ra.room_id = r.room_id
            LEFT JOIN rooms tr
                ON oq.target_room_id = tr.room_id
            WHERE pm.property_id = ?
            ${userFilter}
            ORDER BY oq.request_id DESC`,
            params
        );

        let rooms = [];

        if (!isAdmin) {
            const [availableRooms] = await db.query(
                `SELECT room_id, room_name
                FROM rooms
                WHERE property_id = ?
                AND status = 'Vacant'
                AND NOT EXISTS (
                    SELECT 1
                    FROM room_assignments ra
                    WHERE ra.room_id = rooms.room_id
                    AND ra.status = 'Active'
                )
                ORDER BY room_name`,
                [propertyId]
            );

            rooms = availableRooms;
        }

        res.json({
            role: member.role,
            records: records,
            rooms: rooms
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to load occupancy requests."
        });
    }
});

// Submit Occupancy Request
app.post("/api/properties/:id/occupancy-requests", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    const {
        requestType,
        targetRoomId,
        reason
    } = req.body;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    if (!["Transfer", "Check-out"].includes(requestType)) {
        return res.status(400).json({
            message: "Invalid request type."
        });
    }

    if (
        typeof reason !== "string" ||
        reason.trim().length < 10 ||
        reason.trim().length > 1000
    ) {
        return res.status(400).json({
            message: "Reason must contain 10 to 1000 characters."
        });
    }

    const roomId = requestType === "Transfer"
        ? Number(targetRoomId)
        : null;

    if (
        requestType === "Transfer" &&
        (!Number.isInteger(roomId) || roomId < 1)
    ) {
        return res.status(400).json({
            message: "Please select a room."
        });
    }

    let connection;

    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        // Check Tenant Membership
        const [members] = await connection.query(
            `SELECT member_id, room_id
            FROM property_members
            WHERE property_id = ?
            AND user_id = ?
            AND role = 'Tenant'
            FOR UPDATE`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            await connection.rollback();

            return res.status(403).json({
                message: "Tenant access required."
            });
        }

        // Check Active Assignment
        const [assignments] = await connection.query(
            `SELECT assignment_id, room_id
            FROM room_assignments
            WHERE member_id = ?
            AND status = 'Active'
            FOR UPDATE`,
            [members[0].member_id]
        );

        if (
            assignments.length !== 1 ||
            assignments[0].room_id !== members[0].room_id
        ) {
            await connection.rollback();

            return res.status(400).json({
                message: "A valid active room assignment is required."
            });
        }

        const assignment = assignments[0];

        // Check Pending Requests
        const [pending] = await connection.query(
            `SELECT request_id
            FROM occupancy_requests
            WHERE assignment_id = ?
            AND status = 'Pending'
            FOR UPDATE`,
            [assignment.assignment_id]
        );

        if (pending.length > 0) {
            await connection.rollback();

            return res.status(409).json({
                message: "You already have a pending occupancy request."
            });
        }

        // Check Target Room
        if (requestType === "Transfer") {
            if (roomId === assignment.room_id) {
                await connection.rollback();

                return res.status(400).json({
                    message: "Please select a different room."
                });
            }

            const [rooms] = await connection.query(
                `SELECT room_id
                FROM rooms
                WHERE room_id = ?
                AND property_id = ?
                AND status = 'Vacant'
                FOR UPDATE`,
                [roomId, propertyId]
            );

            const [occupants] = await connection.query(
                `SELECT assignment_id
                FROM room_assignments
                WHERE room_id = ?
                AND status = 'Active'
                FOR UPDATE`,
                [roomId]
            );

            if (rooms.length === 0 || occupants.length > 0) {
                await connection.rollback();

                return res.status(400).json({
                    message: "The selected room is not available."
                });
            }
        }

        // Save Request
        const [result] = await connection.query(
            `INSERT INTO occupancy_requests (
        assignment_id,
        target_room_id,
        request_type,
        reason,
        status
    )
    VALUES (?, ?, ?, ?, 'Pending')`,
            [
                assignment.assignment_id,
                roomId,
                requestType,
                reason.trim()
            ]
        );

        // Notify Property Managers
        await notifyManagers(
            connection,
            propertyId,
            requestType === "Transfer"
                ? "New Room Transfer Request"
                : "New Check-out Request",
            req.session.user.fullName +
            (requestType === "Transfer"
                ? " has requested a room transfer."
                : " has requested to check out.") +
            " Please review the request."
        );

        await connection.commit();

        res.status(201).json({
            message: "Request submitted successfully!",
            requestId: result.insertId
        });

    } catch (error) {
        if (connection) {
            await connection.rollback();
        }

        console.error(error);

        res.status(500).json({
            message: "Unable to submit request."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});
// Reject Room Request
app.post(
    "/api/properties/:id/occupancy-requests/:requestId/reject",
    async function (req, res) {
        if (!req.session.user) {
            return res.status(401).json({
                message: "Please log in first."
            });
        }

        const propertyId = Number(req.params.id);
        const requestId = Number(req.params.requestId);
        const userId = req.session.user.userId;
        const response = String(req.body.response || "").trim();

        if (
            !Number.isSafeInteger(propertyId) ||
            propertyId <= 0 ||
            !Number.isSafeInteger(requestId) ||
            requestId <= 0
        ) {
            return res.status(400).json({
                message: "Invalid room request."
            });
        }

        if (response.length < 5 || response.length > 1000) {
            return res.status(400).json({
                message: "Enter a response with 5 to 1000 characters."
            });
        }

        try {
            // Check Admin Access
            const [members] = await db.execute(
                `SELECT member_id
                 FROM property_members
                 WHERE property_id = ?
                 AND user_id = ?
                 AND role = 'Manager'`,
                [propertyId, userId]
            );

            if (members.length === 0) {
                return res.status(403).json({
                    message: "Access denied."
                });
            }

            // Reject Pending Request
            const [result] = await db.execute(
                `UPDATE occupancy_requests oq
                 JOIN room_assignments ra
                    ON oq.assignment_id = ra.assignment_id
                 JOIN property_members pm
                    ON ra.member_id = pm.member_id
                 SET oq.status = 'Rejected',
                     oq.admin_response = ?,
                     oq.reviewed_at = NOW(),
                     oq.reviewed_by = ?
                 WHERE oq.request_id = ?
                 AND pm.property_id = ?
                 AND oq.status = 'Pending'`,
                [
                    response,
                    userId,
                    requestId,
                    propertyId
                ]
            );

            if (result.affectedRows === 0) {
                return res.status(409).json({
                    message: "Request is unavailable or already reviewed."
                });
            }
            // Notify Tenant
            await db.query(
                `INSERT INTO notifications
    (property_id, user_id, title, message, is_read)
    SELECT
        pm.property_id,
        pm.user_id,
        CASE
            WHEN oq.request_type = 'Transfer'
            THEN 'Room Transfer Rejected'
            ELSE 'Check-out Rejected'
        END,
        'Your room request has been rejected. Please check My Room for the manager response.',
        0
    FROM occupancy_requests oq
    JOIN room_assignments ra
        ON oq.assignment_id = ra.assignment_id
    JOIN property_members pm
        ON ra.member_id = pm.member_id
    JOIN users u
        ON pm.user_id = u.user_id
    WHERE oq.request_id = ?
    AND pm.property_id = ?
    AND oq.status = 'Rejected'
    AND u.room_notifications = 1`,
                [requestId, propertyId]
            );

            res.json({
                message: "Room request rejected successfully."
            });

        } catch (error) {
            console.error(error);

            res.status(500).json({
                message: "Unable to reject room request."
            });
        }
    }
);
// Approve Room Transfer
app.post(
    "/api/properties/:id/occupancy-requests/:requestId/approve",
    async function (req, res) {
        await runBillingTransaction(
            req,
            res,
            async function (connection, propertyId, property) {
                const requestId = Number(req.params.requestId);
                const userId = req.session.user.userId;
                const response = String(
                    req.body.response || ""
                ).trim();

                if (!Number.isSafeInteger(requestId) || requestId < 1) {
                    billingError("Invalid request.");
                }

                if (response.length < 5 || response.length > 1000) {
                    billingError("Please enter a valid admin response.");
                }

                const today = new Date().toLocaleDateString("en-CA", {
                    timeZone: "Asia/Manila"
                });

                // Get Pending Request
                const [requests] = await connection.query(
                    `SELECT oq.request_id,
                            oq.request_type,
                            oq.target_room_id,
                            ra.assignment_id,
                            ra.member_id,
                            ra.room_id,
                            pm.user_id
                     FROM occupancy_requests oq
                     JOIN room_assignments ra
                         ON oq.assignment_id = ra.assignment_id
                     JOIN property_members pm
                         ON ra.member_id = pm.member_id
                     WHERE oq.request_id = ?
                     AND pm.property_id = ?
                     AND pm.role = 'Tenant'
                     AND pm.room_id = ra.room_id
                     AND oq.status = 'Pending'
                     AND ra.status = 'Active'
                     FOR UPDATE`,
                    [requestId, propertyId]
                );

                if (requests.length === 0) {
                    billingError("Request is no longer available.", 409);
                }

                const request = requests[0];

                const isTransfer = request.request_type === "Transfer";
                const isCheckout = request.request_type === "Check-out";

                if (!isTransfer && !isCheckout) {
                    billingError("Invalid request type.");
                }
                if (isTransfer) {

                    // Check Target Room
                    const [rooms] = await connection.query(
                        `SELECT room_id
                     FROM rooms
                     WHERE room_id = ?
                     AND property_id = ?
                     AND status = 'Vacant'
                     AND capacity >= 1
                     FOR UPDATE`,
                        [request.target_room_id, propertyId]
                    );

                    if (
                        rooms.length === 0 ||
                        request.room_id === request.target_room_id
                    ) {
                        billingError("Target room is unavailable.", 409);
                    }

                    const [occupants] = await connection.query(
                        `SELECT assignment_id
                     FROM room_assignments
                     WHERE room_id = ?
                     AND status = 'Active'
                     FOR UPDATE`,
                        [request.target_room_id]
                    );

                    if (occupants.length > 0) {
                        billingError("Target room already has an occupant.", 409);
                    }
                }
                // Validate Utility Cutoff
                const utilities = [];

                if (property.electricity_enabled) {
                    utilities.push("Electricity");
                }

                if (property.water_enabled) {
                    utilities.push("Water");
                }

                for (const utility of utilities) {
                    const [finalReadings] = await connection.query(
                        `SELECT mr.reading_id
     FROM meters m
     JOIN meter_readings mr
         ON m.meter_id = mr.meter_id
     WHERE m.room_id = ?
     AND m.utility_type = ?
     AND m.status = 'Active'
     AND mr.reading_date = ?
     AND mr.assignment_id = ?
     FOR UPDATE`,
                        [
                            request.room_id,
                            utility,
                            today,
                            request.assignment_id
                        ]
                    );

                    if (finalReadings.length === 0) {
                        billingError(
                            "Record the final " + utility +
                            " reading for the current room.",
                            409
                        );
                    }
                    const [bills] = await connection.query(
                        `SELECT b.bill_id
                         FROM bills b
                         JOIN bill_details bd
                             ON b.bill_id = bd.bill_id
                         WHERE b.property_id = ?
                         AND b.utility_type = ?
                         AND b.billing_end = ?
                         AND b.status IN ('Unpaid', 'Paid')
                         AND bd.room_id = ?
                         AND bd.user_id = ?`,
                        [
                            propertyId,
                            utility,
                            today,
                            request.room_id,
                            request.user_id
                        ]
                    );

                    if (bills.length === 0) {
                        billingError(
                            "Publish the final " + utility +
                            " bill before approving the transfer.",
                            409
                        );
                    }

                    if (isTransfer) {
                        const [readings] = await connection.query(
                            `SELECT mr.reading_id
        FROM meters m
        JOIN meter_readings mr
            ON m.meter_id = mr.meter_id
        WHERE m.room_id = ?
        AND m.utility_type = ?
        AND m.status = 'Active'
        AND mr.reading_date = ?
        AND mr.consumption = 0
        AND mr.assignment_id IS NULL
        FOR UPDATE`,
                            [
                                request.target_room_id,
                                utility,
                                today
                            ]
                        );

                        if (readings.length === 0) {
                            billingError(
                                "Record the initial " + utility +
                                " reading for the target room.",
                                409
                            );
                        }
                    }
                }
                // Check Unbilled Consumption
                const [unbilledReadings] = await connection.query(
                    `SELECT mr.reading_id
     FROM meter_readings mr
     JOIN meters m
         ON mr.meter_id = m.meter_id
     WHERE m.room_id = ?
     AND mr.assignment_id = ?
     AND mr.consumption > 0
     AND NOT EXISTS (
         SELECT 1
         FROM bills b
         JOIN bill_details bd
             ON b.bill_id = bd.bill_id
         WHERE b.property_id = ?
         AND b.utility_type = m.utility_type
         AND bd.room_id = m.room_id
         AND bd.user_id = ?
         AND b.status IN ('Unpaid', 'Paid')
         AND mr.reading_date BETWEEN
             b.billing_start AND b.billing_end
     )
     LIMIT 1`,
                    [
                        request.room_id,
                        request.assignment_id,
                        propertyId,
                        request.user_id
                    ]
                );

                if (unbilledReadings.length > 0) {
                    billingError(
                        "The current room has unbilled consumption.",
                        409
                    );
                }
                // Verify Published Consumption
                const [mismatchedBills] = await connection.query(
                    `SELECT b.bill_id
     FROM bills b
     JOIN bill_details bd
         ON b.bill_id = bd.bill_id
     WHERE b.property_id = ?
     AND bd.room_id = ?
     AND bd.user_id = ?
     AND b.status IN ('Unpaid', 'Paid')
     AND bd.consumption <> (
         SELECT COALESCE(SUM(mr.consumption), 0)
         FROM meter_readings mr
         JOIN meters m
             ON mr.meter_id = m.meter_id
         JOIN room_assignments ra
             ON mr.assignment_id = ra.assignment_id
             AND ra.room_id = m.room_id
         JOIN property_members pm
             ON ra.member_id = pm.member_id
         WHERE m.room_id = bd.room_id
         AND pm.user_id = bd.user_id
         AND pm.property_id = b.property_id
         AND m.utility_type = b.utility_type
         AND mr.reading_date BETWEEN
             b.billing_start AND b.billing_end
     )`,
                    [
                        propertyId,
                        request.room_id,
                        request.user_id
                    ]
                );

                if (mismatchedBills.length > 0) {
                    billingError(
                        "Recorded consumption does not match the published bills.",
                        409
                    );
                }
                // Complete Previous Assignment
                await connection.query(
                    `UPDATE room_assignments
     SET status = 'Completed',
         check_out_date = ?
     WHERE assignment_id = ?`,
                    [today, request.assignment_id]
                );

                // Release Previous Room
                await connection.query(
                    `UPDATE rooms
     SET status = 'Vacant'
     WHERE room_id = ?
     AND property_id = ?`,
                    [request.room_id, propertyId]
                );

                if (isTransfer) {
                    // Create New Assignment
                    const [assignmentResult] = await connection.query(
                        `INSERT INTO room_assignments
    (member_id, room_id, check_in_date, status)
    VALUES (?, ?, ?, 'Active')`,
                        [
                            request.member_id,
                            request.target_room_id,
                            today
                        ]
                    );

                    // Link Initial Meter Readings
                    for (const utility of utilities) {
                        const [baselineResult] = await connection.query(
                            `UPDATE meter_readings mr
        JOIN meters m ON mr.meter_id = m.meter_id
        SET mr.assignment_id = ?
        WHERE m.room_id = ?
        AND m.utility_type = ?
        AND m.status = 'Active'
        AND mr.reading_date = ?
        AND mr.consumption = 0
        AND mr.assignment_id IS NULL`,
                            [
                                assignmentResult.insertId,
                                request.target_room_id,
                                utility,
                                today
                            ]
                        );

                        if (baselineResult.affectedRows !== 1) {
                            billingError(
                                "Unable to assign the initial " + utility + " reading.",
                                409
                            );
                        }
                    }

                    // Update Member Room
                    await connection.query(
                        `UPDATE property_members
         SET room_id = ?
         WHERE member_id = ?`,
                        [
                            request.target_room_id,
                            request.member_id
                        ]
                    );

                    // Occupy Target Room
                    await connection.query(
                        `UPDATE rooms
         SET status = 'Occupied'
         WHERE room_id = ?
         AND property_id = ?`,
                        [request.target_room_id, propertyId]
                    );
                } else {
                    // Clear Member Room
                    await connection.query(
                        `UPDATE property_members
         SET room_id = NULL
         WHERE member_id = ?`,
                        [request.member_id]
                    );
                }

                // Approve Request
                await connection.query(
                    `UPDATE occupancy_requests
     SET status = 'Approved',
         admin_response = ?,
         reviewed_at = NOW(),
         reviewed_by = ?
     WHERE request_id = ?`,
                    [response, userId, requestId]
                );
                // Notify Tenant
                await createNotification(
                    connection,
                    propertyId,
                    request.user_id,
                    isTransfer
                        ? "Room Transfer Approved"
                        : "Check-out Approved",
                    isTransfer
                        ? "Your room transfer request has been approved."
                        : "Your check-out request has been approved."
                );

                return {
                    data: {
                        message: isTransfer
                            ? "Room transfer approved successfully."
                            : "Check-out approved successfully."
                    }
                };
            }
        );
    }
);

// Announcement Access
async function announcementAccess(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    try {
        const [members] = await db.query(
            `SELECT role
             FROM property_members
             WHERE property_id = ?
             AND user_id = ?`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                message: "Property access denied."
            });
        }

        req.announcementRole = members[0].role;
        req.announcementPropertyId = propertyId;

        res.set("Cache-Control", "no-store");

        next();
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to verify property access."
        });
    }
}

// Announcement Manager Access
function announcementManager(req, res, next) {
    if (req.announcementRole !== "Manager") {
        return res.status(403).json({
            message: "Manager access required."
        });
    }

    next();
}

// Validate Announcement
function validAnnouncement(title, category, description) {
    return (
        typeof title === "string" &&
        title.trim().length > 0 &&
        title.trim().length <= 150 &&
        typeof category === "string" &&
        ["General", "Billing", "Maintenance", "Utility", "Reminder"].includes(category) &&
        typeof description === "string" &&
        description.trim().length > 0 &&
        description.trim().length <= 5000
    );
}

// Get Announcements
app.get(
    "/api/properties/:id/announcements",
    announcementAccess,
    async function (req, res) {
        try {
            const isAdmin = req.announcementRole === "Manager";

            const statusFilter = isAdmin
                ? ""
                : "AND a.status = 'Published'";

            const [records] = await db.query(
                `SELECT
                    a.announcement_id,
                    a.title,
                    a.category,
                    a.description,
                    a.status,
                    a.published_at,
                    a.created_at,
                    a.updated_at,
                    u.full_name AS author
                 FROM announcements a
                 JOIN users u
                    ON a.created_by = u.user_id
                 WHERE a.property_id = ?
                 ${statusFilter}
                 ORDER BY a.created_at DESC,
                          a.announcement_id DESC`,
                [req.announcementPropertyId]
            );

            res.json({
                role: req.announcementRole,
                records: records
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to load announcements."
            });
        }
    }
);

// Create Announcement
app.post(
    "/api/properties/:id/announcements",
    announcementAccess,
    announcementManager,
    async function (req, res) {
        const {
            title,
            category,
            description,
            status
        } = req.body || {};

        if (!validAnnouncement(title, category, description)) {
            return res.status(400).json({
                message: "Please complete all announcement fields correctly."
            });
        }

        if (!["Draft", "Published"].includes(status)) {
            return res.status(400).json({
                message: "Invalid announcement status."
            });
        }

        try {
            const [result] = await db.query(
                `INSERT INTO announcements (
                    property_id,
                    created_by,
                    title,
                    category,
                    description,
                    status,
                    published_at
                 )
                 VALUES (?, ?, ?, ?, ?, ?,
                    CASE WHEN ? = 'Published'
                    THEN NOW() ELSE NULL END
                 )`,
                [
                    req.announcementPropertyId,
                    req.session.user.userId,
                    title.trim(),
                    category,
                    description.trim(),
                    status,
                    status
                ]
            );
            // Notify Property Tenants
            if (status === "Published") {
                await db.query(
                    `INSERT INTO notifications
        (property_id, user_id, title, message, is_read)
        SELECT
            pm.property_id,
            pm.user_id,
            'New Announcement',
            ?,
            0
        FROM property_members pm
        JOIN users u
            ON pm.user_id = u.user_id
        WHERE pm.property_id = ?
        AND pm.role = 'Tenant'
        AND u.announcement_notifications = 1`,
                    [
                        title.trim() + " has been published. Please check the Announcements page.",
                        req.announcementPropertyId
                    ]
                );
            }

            res.status(201).json({
                message: status === "Published"
                    ? "Announcement published successfully."
                    : "Announcement saved as draft.",
                announcementId: result.insertId
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to create announcement."
            });
        }
    }
);

// Edit Announcement
app.put(
    "/api/properties/:id/announcements/:announcementId",
    announcementAccess,
    announcementManager,
    async function (req, res) {
        const announcementId = Number(req.params.announcementId);

        const {
            title,
            category,
            description
        } = req.body || {};

        if (!Number.isInteger(announcementId) || announcementId < 1) {
            return res.status(400).json({
                message: "Invalid announcement ID."
            });
        }

        if (!validAnnouncement(title, category, description)) {
            return res.status(400).json({
                message: "Please complete all announcement fields correctly."
            });
        }

        try {
            const [result] = await db.query(
                `UPDATE announcements
                 SET title = ?,
                     category = ?,
                     description = ?
                 WHERE announcement_id = ?
                 AND property_id = ?
                 AND status IN ('Draft', 'Published')`,
                [
                    title.trim(),
                    category,
                    description.trim(),
                    announcementId,
                    req.announcementPropertyId
                ]
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    message: "Announcement not found or cannot be edited."
                });
            }

            res.json({
                message: "Announcement saved successfully."
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to edit announcement."
            });
        }
    }
);

// Manage Announcement Status
app.post(
    "/api/properties/:id/announcements/:announcementId/status",
    announcementAccess,
    announcementManager,
    async function (req, res) {
        const announcementId = Number(req.params.announcementId);
        const { action } = req.body || {};

        if (!Number.isInteger(announcementId) || announcementId < 1) {
            return res.status(400).json({
                message: "Invalid announcement ID."
            });
        }

        const actions = {
            Publish: {
                status: "Published",
                previous: ["Draft"],
                message: "Announcement published successfully."
            },
            Archive: {
                status: "Archived",
                previous: ["Draft", "Published"],
                message: "Announcement archived successfully."
            },
            Restore: {
                status: "Draft",
                previous: ["Archived"],
                message: "Announcement restored as draft."
            }
        };

        if (!["Publish", "Archive", "Restore"].includes(action)) {
            return res.status(400).json({
                message: "Invalid announcement action."
            });
        }

        const selectedAction = actions[action];

        try {
            const [result] = await db.query(
                `UPDATE announcements
                 SET status = ?,
                     published_at = CASE
                         WHEN ? = 'Published' THEN NOW()
                         WHEN ? = 'Draft' THEN NULL
                         ELSE published_at
                     END
                 WHERE announcement_id = ?
                 AND property_id = ?
                 AND status IN (?)`,
                [
                    selectedAction.status,
                    selectedAction.status,
                    selectedAction.status,
                    announcementId,
                    req.announcementPropertyId,
                    selectedAction.previous
                ]
            );

            if (result.affectedRows === 0) {
                return res.status(409).json({
                    message: "Announcement not found or action is not allowed."
                });
            }
            // Notify Property Tenants
            if (action === "Publish") {
                await db.query(
                    `INSERT INTO notifications
        (property_id, user_id, title, message, is_read)
        SELECT
            pm.property_id,
            pm.user_id,
            'New Announcement',
            CONCAT(
                a.title,
                ' has been published. Please check the Announcements page.'
            ),
            0
        FROM property_members pm
        JOIN announcements a
            ON pm.property_id = a.property_id
        JOIN users u
            ON pm.user_id = u.user_id
        WHERE pm.property_id = ?
        AND pm.role = 'Tenant'
        AND a.announcement_id = ?
        AND a.status = 'Published'
        AND u.announcement_notifications = 1`,
                    [
                        req.announcementPropertyId,
                        announcementId
                    ]
                );
            }

            res.json({
                message: selectedAction.message
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to change announcement status."
            });
        }
    }
);
// Notification Preference
function getNotificationPreference(title) {
    if (title.includes("Payment")) {
        return "payment_notifications";
    }

    if (title.includes("Dispute")) {
        return "dispute_notifications";
    }

    if (title.includes("Announcement")) {
        return "announcement_notifications";
    }

    if (
        title.includes("Room Transfer") ||
        title.includes("Check-out")
    ) {
        return "room_notifications";
    }

    if (title.includes("Bill")) {
        return "bill_notifications";
    }

    return null;
}

// Create Notification
async function createNotification(
    connection,
    propertyId,
    userId,
    title,
    message
) {
    const preference = getNotificationPreference(title);

    const preferenceFilter = preference
        ? `AND ${preference} = 1`
        : "";

    await connection.query(
        `INSERT INTO notifications
        (property_id, user_id, title, message, is_read)
        SELECT ?, user_id, ?, ?, 0
        FROM users
        WHERE user_id = ?
        ${preferenceFilter}`,
        [propertyId, title, message, userId]
    );
}

// Notify Property Managers
async function notifyManagers(
    connection,
    propertyId,
    title,
    message
) {
    const preference = getNotificationPreference(title);

    const preferenceFilter = preference
        ? `AND u.${preference} = 1`
        : "";

    await connection.query(
        `INSERT INTO notifications
        (property_id, user_id, title, message, is_read)
        SELECT pm.property_id, pm.user_id, ?, ?, 0
        FROM property_members pm
        JOIN users u ON pm.user_id = u.user_id
        WHERE pm.property_id = ?
        AND pm.role = 'Manager'
        ${preferenceFilter}`,
        [title, message, propertyId]
    );
}

// Notification Access
async function notificationAccess(req, res, next) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property ID."
        });
    }

    try {
        const [members] = await db.query(
            `SELECT role
            FROM property_members
            WHERE property_id = ?
            AND user_id = ?`,
            [propertyId, userId]
        );

        if (members.length === 0) {
            return res.status(403).json({
                message: "Property access denied."
            });
        }

        req.notificationPropertyId = propertyId;
        req.notificationUserId = userId;

        res.set("Cache-Control", "no-store");

        next();
    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to verify property access."
        });
    }
}

// Get Notifications
app.get(
    "/api/properties/:id/notifications",
    notificationAccess,
    async function (req, res) {
        try {
            const [records] = await db.query(
                `SELECT
                    notification_id,
                    title,
                    message,
                    is_read,
                    created_at
                FROM notifications
                WHERE property_id = ?
                AND user_id = ?
                ORDER BY created_at DESC,
                notification_id DESC`,
                [
                    req.notificationPropertyId,
                    req.notificationUserId
                ]
            );

            const unreadCount = records.filter(
                record => Number(record.is_read) === 0
            ).length;

            res.json({
                records,
                unreadCount
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to load notifications."
            });
        }
    }
);

// Get Unread Notification Count
app.get(
    "/api/properties/:id/notifications/unread-count",
    notificationAccess,
    async function (req, res) {
        try {
            const [records] = await db.query(
                `SELECT COUNT(*) AS total
                FROM notifications
                WHERE property_id = ?
                AND user_id = ?
                AND is_read = 0`,
                [
                    req.notificationPropertyId,
                    req.notificationUserId
                ]
            );

            res.json({
                unreadCount: Number(records[0].total)
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to load notification count."
            });
        }
    }
);

// Mark All Notifications as Read
app.post(
    "/api/properties/:id/notifications/read-all",
    notificationAccess,
    async function (req, res) {
        try {
            await db.query(
                `UPDATE notifications
                SET is_read = 1
                WHERE property_id = ?
                AND user_id = ?
                AND is_read = 0`,
                [
                    req.notificationPropertyId,
                    req.notificationUserId
                ]
            );

            res.json({
                message: "All notifications marked as read."
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to update notifications."
            });
        }
    }
);

// Mark Notification as Read
app.post(
    "/api/properties/:id/notifications/:notificationId/read",
    notificationAccess,
    async function (req, res) {
        const notificationId = Number(
            req.params.notificationId
        );

        if (!Number.isInteger(notificationId) ||
            notificationId < 1) {
            return res.status(400).json({
                message: "Invalid notification ID."
            });
        }

        try {
            const [result] = await db.query(
                `UPDATE notifications
                SET is_read = 1
                WHERE notification_id = ?
                AND property_id = ?
                AND user_id = ?`,
                [
                    notificationId,
                    req.notificationPropertyId,
                    req.notificationUserId
                ]
            );

            if (result.affectedRows === 0) {
                return res.status(404).json({
                    message: "Notification not found."
                });
            }

            res.json({
                message: "Notification marked as read."
            });
        } catch (error) {
            console.error(error.message);

            res.status(500).json({
                message: "Unable to update notification."
            });
        }
    }
);
// Get Notification Preferences
app.get("/api/settings/notifications", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    try {
        const userId = req.session.user.userId;

        const [rows] = await db.query(
            `SELECT bill_notifications,
                    payment_notifications,
                    dispute_notifications,
                    announcement_notifications,
                    room_notifications
             FROM users
             WHERE user_id = ?`,
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        res.set("Cache-Control", "no-store");
        res.json(rows[0]);

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to load notification preferences."
        });
    }
});

// Save Notification Preferences
app.put("/api/settings/notifications", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    try {
        const userId = req.session.user.userId;

        const {
            bill_notifications,
            payment_notifications,
            dispute_notifications,
            announcement_notifications,
            room_notifications
        } = req.body;

        const preferences = [
            bill_notifications,
            payment_notifications,
            dispute_notifications,
            announcement_notifications,
            room_notifications
        ];

        const validPreferences = preferences.every(
            value => typeof value === "boolean"
        );

        if (!validPreferences) {
            return res.status(400).json({
                message: "Invalid notification preferences."
            });
        }

        const [result] = await db.query(
            `UPDATE users
             SET bill_notifications = ?,
                 payment_notifications = ?,
                 dispute_notifications = ?,
                 announcement_notifications = ?,
                 room_notifications = ?
             WHERE user_id = ?`,
            [
                Number(bill_notifications),
                Number(payment_notifications),
                Number(dispute_notifications),
                Number(announcement_notifications),
                Number(room_notifications),
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        res.json({
            message: "Notification preferences saved successfully."
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to save notification preferences."
        });
    }
});
// Update Property Information
app.put("/api/properties/:id/settings", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    const {
        propertyName,
        propertyType,
        address,
        description
    } = req.body;

    if (!Number.isSafeInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    if (
        typeof propertyName !== "string" ||
        !propertyName.trim() ||
        typeof address !== "string" ||
        !address.trim() ||
        !["Apartment", "Shared Home", "Boarding House"].includes(propertyType) ||
        typeof description !== "string"
    ) {
        return res.status(400).json({
            message: "Please complete all required fields."
        });
    }

    if (propertyName.trim().length > 100 || address.trim().length > 255) {
        return res.status(400).json({
            message: "Property name or address is too long."
        });
    }

    try {
        const [result] = await db.query(
            `UPDATE properties p
             JOIN property_members pm
                 ON p.property_id = pm.property_id
             SET p.property_name = ?,
                 p.property_type = ?,
                 p.address = ?,
                 p.description = ?
             WHERE p.property_id = ?
                 AND pm.user_id = ?
                 AND pm.role = 'Manager'`,
            [
                propertyName.trim(),
                propertyType,
                address.trim(),
                description.trim(),
                propertyId,
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(403).json({
                message: "You are not authorized to manage this property."
            });
        }

        res.json({
            message: "Property information saved successfully."
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to update property information."
        });
    }
});

// Regenerate Invitation Code
app.post("/api/properties/:id/settings/invitation", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const propertyId = Number(req.params.id);
    const userId = req.session.user.userId;

    if (!Number.isSafeInteger(propertyId) || propertyId < 1) {
        return res.status(400).json({
            message: "Invalid property."
        });
    }

    try {
        const invitationCode = "SW-" +
            crypto.randomBytes(8).toString("hex").toUpperCase();

        const [result] = await db.query(
            `UPDATE properties p
             JOIN property_members pm
                 ON p.property_id = pm.property_id
             SET p.invitation_code = ?
             WHERE p.property_id = ?
                 AND pm.user_id = ?
                 AND pm.role = 'Manager'`,
            [
                invitationCode,
                propertyId,
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(403).json({
                message: "You are not authorized to manage this property."
            });
        }

        res.json({
            message: "Invitation code regenerated successfully.",
            invitationCode: invitationCode
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to regenerate invitation code."
        });
    }
});
// Change Account Password
app.put("/api/settings/password", async (req, res) => {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const userId = req.session.user.userId;

    const {
        currentPassword,
        newPassword,
        confirmPassword
    } = req.body;

    if (
        typeof currentPassword !== "string" ||
        typeof newPassword !== "string" ||
        typeof confirmPassword !== "string" ||
        !currentPassword ||
        !newPassword ||
        !confirmPassword
    ) {
        return res.status(400).json({
            message: "Please complete all password fields."
        });
    }

    if (newPassword.length < 8) {
        return res.status(400).json({
            message: "New password must have at least 8 characters."
        });
    }

    if (Buffer.byteLength(newPassword, "utf8") > 72) {
        return res.status(400).json({
            message: "New password is too long."
        });
    }

    if (newPassword !== confirmPassword) {
        return res.status(400).json({
            message: "New passwords do not match."
        });
    }

    try {
        const [users] = await db.query(
            `SELECT password_hash
             FROM users
             WHERE user_id = ?`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "User not found."
            });
        }

        const validPassword = await bcrypt.compare(
            currentPassword,
            users[0].password_hash
        );

        if (!validPassword) {
            return res.status(400).json({
                message: "Current password is incorrect."
            });
        }

        const samePassword = await bcrypt.compare(
            newPassword,
            users[0].password_hash
        );

        if (samePassword) {
            return res.status(400).json({
                message: "New password must be different from your current password."
            });
        }

        const passwordHash = await bcrypt.hash(
            newPassword,
            10
        );

        const [result] = await db.query(
            `UPDATE users
             SET password_hash = ?
             WHERE user_id = ?
             AND password_hash = ?`,
            [
                passwordHash,
                userId,
                users[0].password_hash
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(409).json({
                message: "Password has changed. Please try again."
            });
        }

        res.json({
            message: "Password changed successfully."
        });

    } catch (error) {
        console.error(error);

        res.status(500).json({
            message: "Unable to change password."
        });
    }
});
// Get Personal Join Requests
app.get("/api/my-join-requests", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    try {
        const [requests] = await db.query(
            `SELECT
                jr.request_id,
                jr.property_id,
                jr.status,
                jr.requested_at,
                jr.reviewed_at,
                p.property_name,
                p.address
            FROM join_requests jr
            JOIN properties p
                ON jr.property_id = p.property_id
            WHERE jr.user_id = ?
            ORDER BY jr.requested_at DESC`,
            [req.session.user.userId]
        );

        res.set("Cache-Control", "no-store");
        res.json(requests);

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load join requests."
        });
    }
});
// Get Account Profile
app.get("/api/profile", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    try {
        const userId = req.session.user.userId;

        const [users] = await db.query(
            `SELECT
                u.user_id,
                u.full_name,
                u.email,
                DATE_FORMAT(u.created_at, '%M %Y') AS member_since,
                (
                    SELECT COUNT(*)
                    FROM property_members pm
                    WHERE pm.user_id = u.user_id
                ) AS property_count
            FROM users u
            WHERE u.user_id = ?`,
            [userId]
        );

        if (users.length === 0) {
            return res.status(404).json({
                message: "Account not found."
            });
        }

        res.set("Cache-Control", "no-store");
        res.json(users[0]);

    } catch (error) {
        console.error(error.message);

        res.status(500).json({
            message: "Unable to load profile."
        });
    }
});

// Save Account Profile
app.put("/api/profile", async function (req, res) {
    if (!req.session.user) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    const userId = req.session.user.userId;
    const { fullName, email } = req.body || {};

    if (
        typeof fullName !== "string" ||
        !fullName.trim() ||
        typeof email !== "string" ||
        !email.trim()
    ) {
        return res.status(400).json({
            message: "Please complete all fields."
        });
    }

    const name = fullName.trim();
    const emailAddress = email.trim().toLowerCase();

    if (name.length > 100 || emailAddress.length > 150) {
        return res.status(400).json({
            message: "Name or email is too long."
        });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress)) {
        return res.status(400).json({
            message: "Please enter a valid email address."
        });
    }

    try {
        const [existingUsers] = await db.query(
            `SELECT user_id
            FROM users
            WHERE email = ?
            AND user_id <> ?`,
            [emailAddress, userId]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({
                message: "Email is already registered."
            });
        }

        await db.query(
            `UPDATE users
            SET full_name = ?, email = ?
            WHERE user_id = ?`,
            [name, emailAddress, userId]
        );

        req.session.user.fullName = name;
        req.session.user.email = emailAddress;

        req.session.save(function (error) {
            if (error) {
                return res.status(500).json({
                    message: "Profile saved. Please log in again."
                });
            }

            res.json({
                message: "Profile updated successfully.",
                fullName: name,
                email: emailAddress
            });
        });

    } catch (error) {
        console.error(error.message);

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Email is already registered."
            });
        }

        res.status(500).json({
            message: "Unable to update profile."
        });
    }
});
// Start Server
app.listen(PORT, "127.0.0.1", function () {
    console.log("SplitWatt server is running at http://localhost:" + PORT);
});

