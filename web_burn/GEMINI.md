# FreqChip Web Burn Tool

## Project Overview

This project is a web-based tool for burning firmware onto FreqChip series chips. It utilizes a Node.js backend with Express.js and a Vue.js 3 micro-frontend architecture. The system is designed to be accessed remotely and securely via HTTPS, using FRP (Fast Reverse Proxy) for tunneling from a public server (like an Alibaba Cloud ECS) to a local development machine where the chip is connected.

The backend serves the Vue.js frontend and provides a REST API for status checks, configuration, and potentially handling the burning process orchestration. It includes support for different architecture modes ('legacy', 'vue3') and can connect to a MySQL database.

The frontend is a modern Vue.js 3 single-page application, structured as a micro-frontend to potentially support different functionalities like "Serial Burn", "Bluetooth Upgrade", and "Programmer Config" as separate sub-apps.

## Building and Running

The project uses Node.js and npm for dependency management and running scripts.

### Prerequisites

*   Node.js (>=18.0.0)
*   npm (>=8.0.0)
*   (Optional) Docker for running the MySQL database.

### Installation

1.  **Install backend dependencies:**
    ```bash
    npm install
    ```
2.  **Install frontend dependencies:**
    ```bash
    npm run install:vue3
    ```

### Running the Application

There are several scripts available in `package.json` to run the application in different modes:

*   **Run in development mode (defaults to vue3 architecture):**
    ```bash
    npm run dev
    ```
    This starts the main application using `app.js`.

*   **Run with Vue3 architecture explicitly:**
    ```bash
    npm run dev:vue3
    ```

*   **Run with MySQL database enabled:**
    First, start the Docker container for the database:
    ```bash
    npm run db:start:win  # On Windows
    # or
    npm run db:start      # On Linux/macOS
    ```
    Then, run the app with the database flag:
    ```bash
    npm run dev:mysql
    ```

### Building the Frontend

*   **Build for production:**
    ```bash
    npm run build:vue3
    ```
*   **Build for development:**
    ```bash
    npm run build:vue3:dev
    ```

### Testing

No test framework is configured yet. The `test` script is a placeholder.

## Development Conventions

*   **Architecture:** The application can switch between a "legacy" mode (likely serving static HTML pages from the `public` directory) and a modern "vue3" single-page application mode. This is controlled by the `ARCHITECTURE_MODE` environment variable. The entry point `app.js` handles this logic.
*   **Database:** Database integration (MySQL with Sequelize) is optional and can be enabled via the `DATABASE_ENABLED` environment variable.
*   **Configuration:** Environment variables are used for configuration, managed through `.env` files (e.g., `.env.development`, `.env.production`).
*   **API:** A simple REST API is exposed for health checks (`/health`), application status (`/api/status`), and other configuration details.
*   **Security:** The application uses `helmet` for security headers and `express-rate-limit` to prevent abuse.
*   **Git Commits:** The `README.md` suggests using Chinese for commit messages following a `commitizen` style.
