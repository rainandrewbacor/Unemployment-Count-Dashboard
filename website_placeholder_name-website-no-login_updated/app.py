import logging

from flask import Flask, render_template

from backend.api import api
from backend.pipeline import main as run_pipeline

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")

app = Flask(__name__, template_folder="frontend/templates", static_folder="frontend/static")

# Clean + validate the dataset once at start-up; the API reads it from app.config.
app.config["DATASET"] = run_pipeline()
if app.config["DATASET"] is None:
    raise RuntimeError("Dataset validation failed - see data/processed/validation_report.json")
app.register_blueprint(api)  # /api/*  (public)


# ---------------------------------------------------------------- routes
@app.route("/")
def home():
    return render_template("home.html")


@app.route("/about")
def about():
    return render_template("about.html")


@app.route("/contact")
def contact():
    return render_template("contact.html")


@app.route("/feedback")
def feedback():
    return render_template("feedback.html")


@app.route("/dashboard")
def dashboard():
    return render_template("dashboard.html")


if __name__ == "__main__":
    app.run(debug=True)
