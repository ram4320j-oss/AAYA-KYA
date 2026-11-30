
# AAYA KYA?

**A voice-first delivery verification assistant for small retailers.**

Built by Team TriTech  
Members: Sanvi, Ritika, Rangaswamy

## Problem
Small retailers manually verify incoming deliveries, identify missing or damaged goods, calculate losses, and contact suppliers.

## Solution
AAYA KYA helps retailers:
- Create supplier orders.
- Verify received goods using voice or text.
- Identify missing and damaged items.
- Calculate discrepancies.
- Generate supplier complaint messages.
- Update stock after confirmation.

## Tech Stack
- Python and Flask
- HTML, CSS and JavaScript
- SQLite
- Browser Speech Recognition API
- Docker and Docker Compose

## Requirements
- Docker Desktop with Docker Compose
- No external API keys required.
- No environment variables required for the current version.
- Voice input depends on browser speech-recognition support. Text input is available as a fallback.

## Run the Application

Clone the repository:

```bash
git clone https://github.com/ram4320j-oss/AAYA-KYA.git
cd AAYA-KYA
```

Start the application:

```bash
docker compose up --build
```

Open:

http://localhost:5000

## Database
SQLite database files are stored in the `instance` directory and persisted using the Docker Compose volume.

## Target Users
Small retailers, kirana stores, and local shop owners who regularly receive supplier deliveries.

## Team
**TriTech** — Sanvi, Ritika and Rangaswamy.
