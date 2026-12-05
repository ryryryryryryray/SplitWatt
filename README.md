# SplitWatt

## Project Overview

SplitWatt is a web-based utility bill sharing and dispute transparency system designed for boarding houses. It helps property owners and tenants manage electricity and water consumption, calculate utility bills, track payments, and resolve billing disputes.

## Key Features

- User Registration and Login
- Property Management
- Room and Tenant Management
- Submeter Registration
- Meter Reading Management
- Automatic Utility Bill Calculation
- Equal and Proportional Bill Sharing
- Payment Tracking and Verification
- Billing Dispute Management
- Announcements and Notifications
- Reports and Analytics

## Technology Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js and Express.js
- Database: MySQL
- Data Visualization: Chart.js
- Icons: Font Awesome

## Installation and Setup

1. Download or clone this repository.
2. Install Node.js and XAMPP.
3. Start MySQL using the XAMPP Control Panel.
4. Create and import the required SplitWatt database.
5. Create a local `.env` file with the following configuration:

```env
PORT=3000
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=splitwatt_demo
SESSION_SECRET=replace_with_your_own_random_secret
```

Adjust the database settings according to your local environment.

6. Open the project folder in Visual Studio Code.
7. Install the required dependencies:

```bash
npm install
```

8. Start the server:

```bash
node server.js
```

9. Open the following URL in your browser:

http://localhost:3000

## Project Scope

The web application uses manual submeter reading entry. The proposed IoT hardware integration is conceptual and is not physically implemented.

## Academic Project

Developed as an academic final project at Batangas State University – The National Engineering University.

## Security Note

The original `.env` file and private database credentials are excluded from this repository.
