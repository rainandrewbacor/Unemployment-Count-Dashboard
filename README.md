# 🚀 Unemployment Count Dashboard

A web-based dashboard for exploring and analyzing monthly and annual unemployment counts in the Philippines from 2022-2026.

Developed as a Computer Programming project by students of **Technological University of the Philippines – Manila**, this project uses data from the **PSA OpenSTAT Labor Force Survey**. Unemployment figures are expressed in **thousand persons**.

**NOTE: This website portrays unemployed COUNTS, and not rate**

---

## 🧭 Table of Contents

- [✨ Features](#-features)
- [🛠️ Technologies Used](#️-technology-stack)
- [📁 Project Structure](#-project-structure)
- [📋 Requirements](#-requirements)
- [⚙️ Installation](#️-installation)
- [🚀 Running the Application](#-running-the-application)
- [📈 Using the Dashboard](#-using-the-dashboard)
- [🔗 API Endpoints](#-api-endpoints)
- [🔄 Data Pipeline and Outputs](#-data-pipeline-and-outputs)
- [🔄 System Explanation](#-system-explanation)
- [👥 Project Team](#-project-team)
- [🙏 Acknowledgments](#-acknowledgments)

---

## ✨ Features

| Feature | Description |
|---|---|
| 🎛️ Interactive Filters | Filter unemployment data by sex, age group, and date range. |
| 📌 Summary Indicators | View the latest count, monthly and yearly percentage changes, 12-month average, and maximum/minimum values. |
| 📉 Monthly Trend | Explore monthly unemployment trends with rolling averages and a linear trend line. |
| 👥 Age Group Breakdown | Compare unemployment counts across different age groups. |
| ⚖️ Sex Comparison | Examine unemployment counts between male and female populations. |
| 🗓️ Seasonality Analysis | Identify recurring monthly patterns in unemployment data. |
| 📊 Annual Average | View annual unemployment averages. |
| 📥 CSV Export | Export filtered dashboard data as a CSV file. |
| 🧹 Data Validation | Check the dataset for missing, invalid, and inconsistent values. |

## 🛠️ Technologies Used

| Technology | Purpose |
|---|---|
| 🐍 Python | Main programming language |
| 🌐 Flask | Web application framework |
| 🐼 Pandas | Data cleaning and manipulation |
| 🔢 NumPy | Numerical operations |
| 🧱 HTML / Jinja | Webpage structure and templates |
| 🎨 CSS | Styling and layout |
| ⚡ JavaScript | Interactive dashboard functionality |
| 📊 Chart.js | Data visualization |
| 🐙 Git / GitHub | Version control and collaboration |

## 📁 Project Structure

```text
unemployment-dashboard/
│
├── app.py
├── requirements.txt
├── README.md
│
├── backend/
│   ├── api.py
│   ├── analytics.py
│   └── pipeline.py
│
├── data/
│   ├── raw/
│   │   └── unemployment_count_2022_2026.csv
│   ├── processed/
│   │   ├── monthly.csv
│   │   ├── annual.csv
│   │   └── validation_report.json
│   └── logging/
│
└── frontend/
    ├── templates/
    │   ├── home.html
    │   ├── about.html
    │   ├── contact.html
    │   ├── feedback.html
    │   ├── dashboard.html
    │   ├── base.html
    │   └── _icons.html
    │
    └── static/
        ├── css/
        │   ├── style.css
        │   └── dashboard.css
        ├── js/
        │   ├── dashboard/
        │   │   ├── api.js
        │   │   ├── charts.js
        │   │   └── main.js
        │   └── script.js
        └── vendor/
            └── chart.umd.js
```

## 📋 Requirements

Before installing the project, ensure that you have:

- 🐍 Python 3 installed.
- 📦 pip package manager.
- 🌐 A web browser.

The required Python packages are listed in `requirements.txt`.

## ⚙️ Installation

**1. Clone the repository**

```bash
git clone <repository-url>
cd <repository-folder>
```

**2. Create a virtual environment**

Windows PowerShell:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

Windows Command Prompt:
```cmd
python -m venv .venv
.venv\Scripts\activate
```

macOS / Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
```

**3. Install dependencies**

```bash
python -m pip install -r requirements.txt
```

## 🚀 Running the Application

Start the Flask application:

```bash
python -m app
```

Open your browser and visit:

- 🏠 Home: http://127.0.0.1:5000/
- 📊 Dashboard: http://127.0.0.1:5000/dashboard

To stop the application, press `CTRL + C` in the terminal.

## 📈 Using the Dashboard

1. Open the Dashboard page.
2. Select the desired sex and age group.
3. Set the date range to specify the period you want to examine.
4. Choose a smoothing option for the monthly trend chart:
   - None
   - 3-month moving average
   - 6-month moving average
   - 12-month moving average
5. Examine the charts and summary indicators.
6. Use the CSV export feature to download the displayed data.
7. Reset the filters when you want to return to the default view.

## 🔗 API Endpoints

The Flask backend provides the following API endpoints:

| Endpoint | Description |
|---|---|
| `/api/main` | Retrieves the main dataset. |
| `/api/kpis` | Returns dashboard summary indicators. |
| `/api/timeseries` | Provides monthly unemployment time-series data. |
| `/api/age-breakdown` | Returns unemployment counts by age group. |
| `/api/sex-comparison` | Provides male and female comparisons. |
| `/api/seasonality` | Returns monthly seasonal patterns. |
| `/api/annual-average` | Retrieves annual average unemployment counts. |
| `/api/export.csv` | Exports filtered data as a CSV file. |

Some endpoints accept query parameters for filtering and analysis.

## 🔄 Data Pipeline and Outputs

The data pipeline handles the preparation of raw unemployment data before it is used by the dashboard.

**Pipeline processes:**

1. 📥 **Ingestion** – Reads the raw CSV dataset.
2. 🧹 **Cleaning** – Handles missing, invalid, and inconsistent values.
3. 🔄 **Reshaping** – Organizes the data into the required structures.
4. ✅ **Validation** – Checks the processed data for potential issues.
5. 📤 **Exporting** – Saves the processed datasets for dashboard use.

**Generated outputs:**

| File | Description |
|---|---|
| `monthly.csv` | Cleaned monthly unemployment data. |
| `annual.csv` | Annual unemployment data. |
| `validation_report.json` | Summary of data validation results. |
| `data/logging/` | Directory for application and pipeline logs. |

## 🔄 System Explanation
The project follows a client-server architecture which communicates through HTTP requests using Flask API endpoints. 

### ⚙️ 1. Backend - Data Processing and APIs
The backend is responsible for preparing the unemployment dataset, performing calculations, and providing the frontend with the required information. It is developed using Python and Flask, with Pandas and NumPy for data processing and numerical operations.

Its main parts include:
| File | Responsibility |
|---|---|
| `app.py` | Initializes the Flask application, runs the data pipeline, registers the API blueprint, and serves the webpage routes. |
| `pipeline.py` | Loads, cleans, reshapes, and validates the raw unemployment dataset before exporting the processed data. |
| `analytics.py` | Performs calculations for summary indicators, monthly trends, age group breakdowns, sex comparisons, seasonality, and annual averages. |
| `api.py` | Defines API endpoints that receive frontend requests and return the appropriate processed results in JSON or CSV format. |

### 🖥️ 2. Frontend – User Interface and Interaction

The frontend is responsible for displaying the dashboard and allowing users to interact with the data. It is built using HTML, CSS, JavaScript, and Chart.js.

Its main responsibilities include:

- Displaying the dashboard layout, filters, summary indicators, and charts.
- Allowing users to select sex, age group, date range, and smoothing options.
- Sending requests to the backend whenever users change the filters.
- Receiving and displaying the processed data through charts and other visual elements.
- Providing a CSV download option for the selected data.

The frontend JavaScript files have separate responsibilities:

| File | Responsibility |
|---|---|
| `api.js` | Handles HTTP requests to the backend API and processes responses and errors. |
| `main.js` | Manages dashboard filters, application state, and data refresh operations. |
| `charts.js` | Uses Chart.js to render the dashboard's charts and summary indicators. |

### 🤝 3. How both components communicate
The frontend and backend communicate through API endpoints provided by Flask. When a user interacts with the dashboard, JavaScript sends an HTTP request containing the selected filter parameters.

The backend receives the request, retrieves the processed dataset, applies the necessary filters, and performs the requested calculations through the analytics module. It then returns the results to the frontend, usually in JSON format through using Flask's `jsonify()`.

The frontend receives the response and updates the corresponding dashboard elements using Chart.js.

### 📊 Overall Application Workflow Diagram

```mermaid
flowchart TD
    A[Raw Unemployment Dataset] --> B[Data Pipeline]
    B --> C[Cleaning and Reshaping]
    C --> D[Data Validation]
    D --> E[Processed Monthly and Annual Data]

    E --> F[Flask Backend]
    F --> G[Analytics]
    G --> H[API Endpoints]

    I[User] --> J[Frontend Dashboard]
    J -->|HTTP Requests| H
    H -->|JSON Responses| J
    J --> K[Chart.js Visualizations]

    J -->|CSV Export Request| H
    H --> L[Downloadable CSV File]
```

## 👥 Project Team

Developed by students of the **Technological University of the Philippines – Manila**.

| Member | Role | GitHub |
|---|---|---|
| Bacor, Rain Andrew | Project Manager<br>Backend Team | [@rainandrewbacor](https://github.com/rainandrewbacor) |
| Buban, King Jasper | Backend Team | [@jspr2202](https://github.com/jspr2202) |
| Gutierrez, John Gabriel | Frontend Team | [@johngabako-bot](https://github.com/johngabako-bot) |
| Wales, John Wayne | Frontend Team | [@wyn0715](https://github.com/wyn0715) |

## 🙏 Acknowledgments

We would like to acknowledge the **Philippine Statistics Authority (PSA)** for providing the unemployment data used in this project through [PSA OpenSTAT](https://openstat.psa.gov.ph/About).

We also extend our appreciation to our professor and everyone who contributed to the development of this project.

---

<p align="center">
  📊 <strong>Unemployment Count Dashboard</strong><br>
  <em>Made by Python, HTML/CSS/JS and ❤️. Cheers!</em>
</p>
