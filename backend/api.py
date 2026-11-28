from __future__ import annotations

import io
from flask import Blueprint, current_app, jsonify, request, Response, session
from . import analytics as an
import json
from .pipeline import AGE_GROUPS, SEXES, report_path

api = Blueprint("api", __name__, url_prefix="/api")

# -------------------------------------------------------------------------------------- HELPER FUNCTIONS
def _data():
    return current_app.config["DATASET"]

def _arg(name: str, default: str | None = None) -> str | None:
    v = request.args.get(name, default)
    return v.strip() if isinstance(v, str) and v.strip() else default

def _int_arg(name: str) -> int | None:
    v = _arg(name)
    if v is None:
        return None
    try: 
        return int(v)
    except ValueError:
        raise an.QueryError(f"{name} must be an integer.")

def _quality_report() -> dict:
    if not report_path.is_file():
        return {"available": False}
    try:
        return {"available": True, **json.loads(report_path.read_text(encoding="utf-8"))} # unloads the rest of the json 
    except (OSError, json.JSONDecodeError):
        return {"available": False}

# ---------------------------------------------------------------------------------------------- APIs

@api.before_request
def require_login():
    # Every /api route needs the user to be logged in.
    if "user_id" not in session:
        return jsonify(error="Authentication required."), 401
    
@api.errorhandler(an.QueryError)
def bad_request(err):
    # Send HTTP error code 400 (Bad Request)
    return jsonify(error=str(err)), 400

@api.get("/main")
def main():
    m = _data().monthly
    return jsonify(
        sexes=SEXES, 
        age_group=AGE_GROUPS,
        years=sorted(m['year'].unique().tolist()),
        date_min=m['date'].min().strftime("%Y-%m"),
        date_max=m['date'].max().strftime("%Y-%m"),
        unit="thousand persons",
        quality=_quality_report()
    )


@api.get("/kpis")
def kpis():
    return jsonify(
        an.kpi(_data().monthly,
        _arg('sex', 'Both Sexes'),
        _arg('age_group', 'Total'),
        _arg('start'),
        _arg('end')
        ))

@api.get("/timeseries")
def timeseries():
    return jsonify(an.timeseries(
        _data().monthly,
        _arg('sex', 'Both Sexes'),
        _arg('age_group', 'Total'),
        _arg('start'),
        _arg('end'),
        _int_arg("smooth") or 3
        ))

@api.get("/age-breakdown")
def age_breakdown():
    return jsonify(an.age_group_breakdown(
        _data().monthly,
        _arg('sex', 'Both Sexes'),
        _int_arg('year'),
        _int_arg('month')
    ))

@api.get("/sex-comparison")
def sex_comparison():
    return jsonify(an.sex_comparison(
            _data().monthly,
            _arg('age_group', 'Total'),
            _arg('start'),
            _arg('end')
    ))

@api.get("/seasonality")
def seasonality():
    return jsonify(an.seasonality(
        _data().monthly,
        _arg('sex', 'Both Sexes'),
        _arg('age_group', 'Total')
    ))

@api.get("/annual-average")
def annual_average():
    return jsonify(an.annual_average(
        _data().annual, 
        _arg('age_group', 'Total')
    ))

@api.get("/export.csv")
def export_csv():
    # Download the current export.csv
    df = an.select(_data().monthly, _arg('sex', 'Both Sexes'), _arg('age_group', 'Total'), _arg('start'), _arg('end'))
    buffer = io.StringIO()
    df[['date', 'sex', 'age_group', 'unemployed']].to_csv(buffer, index=False)
    return Response(
        buffer.getvalue(), 
        mimetype="text/csv", 
        headers = {
            "Content-Disposition": "attachment; filename=unemployment_count_processed.csv"
        })
