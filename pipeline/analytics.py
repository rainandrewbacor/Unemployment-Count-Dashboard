# Postponing evaluation of type annotations
# This allows the conversion of all type hints in functions to string.
# Prevents errors during runtime. Very important!
from __future__ import annotations

# Import MONTHS and AGE_ORDER from pipeline.py
from .pipeline import MONTHS, AGE_ORDER

import numpy as np
import pandas as pd

# Create a new class called QueryError() whenever ValueError() is catched.
class QueryError(ValueError):
    """Raised for bad data input. The api then outputs HTTP error code 400 (Bad Request)"""

# ---------------------------------------------------------------------------------------------- HELPER FUNCTIONS
# Makes my life easier. :D
def _num(x) -> float | None:
    # - _num(): If x is None or is finite, return None so jsonify never emits invalid JSON.
    if x is None or not np.isfinite(x):
        return None
    return round(float(x), 3)

def _prcnt_chng(before, after) -> float | None:
    # - _prcnt_chng(): calculates the percent change between two values.
    if before is None or before == 0 or not np.isfinite(before):
        return None
    return round((after - before) / before * 100, 2)

def select(monthly: pd.DataFrame, sex: str, age_group: str, start: str | None = None, end: str | None = None) -> pd.DataFrame:
    # - select(): returns a monthly series for a given sex and age group.
    if sex not in set(monthly['sex']):
        raise QueryError(f"Unknown sex: {sex}")
    if age_group not in set( monthly['age_group']):
        raise QueryError(f"Unknown age: {age_group}")

    df = monthly[(monthly.sex == sex) & (monthly.age_group == age_group)]
    
    try: 
        if start:
            df = df[df.date >= pd.Timestamp(start)]
        if end:
            df = df[df.date <= pd.Timestamp(end)]
        df = df.sort_values('date')
    except ValueError as exec:
        raise QueryError(f"Bad date: {exec}") from exec
    return df

def kpi(monthly: pd.DataFrame, sex: str, age_group: str, start: str | None = None, end: str | None = None) -> pd.DataFrame:
    # Select unemployed values in regards to month, sex and age group based on date.
    s = select(monthly, sex, age_group, start, end).set_index('date')['unemployed']
    if s.empty:
        raise QueryError(f"No data found for the given filters.")
    latest_date, latest = s.index[-1], s.iloc[-1]
    prev = s.iloc[-2] if len(s) > 1 else None
    year_ago_date = latest_date - pd.DateOffset(years=1)
    years_ago = s.get(year_ago_date)
    last12 = s.iloc[-12:]

    return {
        "latest": {"date": latest_date.strftime("%Y-%m"), "value": _num(latest)},
        "mom_prcnt_chng": _prcnt_chng(prev, latest),
        "yoy_prcnt_chng": _prcnt_chng(years_ago, latest) if years_ago is not None else None, 
        "avg12_mean": _num(last12.mean()),
        "max": {"date": s.idxmax().strftime("%Y-%m"), "value": _num(s.max())},
        "min": {"date": s.idxmin().strftime("%Y-%m"), "value": _num(s.min())},
        "month_count": int(len(s))
    }

def timeseries(monthly: pd.DataFrame, sex: str, age_group: str, start: str | None = None, end: str | None = None, smooth: int = 3) -> pd.DataFrame:
    if not 1 <= smooth <= 12:
        raise QueryError("Smoothing must be between 1 and 12.")
    df = select(monthly, sex, age_group, start, end)   
    if df.empty:
        raise QueryError("No data found for the given filters.")

    s = df.set_index('date')['unemployed']
    # rolling: applying the smoothing to visualize trends.
    rolling = s.rolling(smooth, min_periods=smooth).mean()

    # NumPy linear trend, formula: y = slope * t + intercept
    t = np.arange(len(s))
    trend, slope = [None] * len(s), None
    if len(s) >= 3:
        slope, intercept = np.polyfit(t, s.to_numpy(dtype=float), 1)
        trend = ((slope * t) + intercept).round(3).tolist()

    return {
        "sex": sex,
        "age_group": age_group, 
        "unit": "thousand persons",
        "dates": [dates.strftime("%Y-%m") for dates in s.index],
        "values": [_num(v) for v in s],
        "rolling": [_num(v) for v in rolling],
        "trend": trend,
        "trend_slope_per_month": _num(slope)
    }

def age_group_breakdown(monthly: pd.DataFrame, sex: str, year: int | None = None, month: int | None = None) -> dict:
    df = monthly[(monthly.sex == sex) & (monthly.age_group != "Total")]
    if df.empty:
        raise QueryError(f"No data found for sex: {sex}")
    if year is None or month is None:
        last = df["date"].max()
        year, month = last.year, last.month
    df = df[(df.year == year) & (df.month == month)]
    if df.empty:
        raise QueryError(f"No data found for {year}-{month:02d}")
    df = df.assign(age_order=df["age_group"].map(AGE_ORDER)).sort_values("age_order")
    total = df['unemployed'].sum()
    return {
        "period": f"{year}-{month:02d}", 
        "sex": sex,
        "unit": "thousand persons",
        "groups": df["age_group"].tolist(),
        "values": [_num(v) for v in df['unemployed']],
        "share_prcnt": [_num(v / total * 100) for v in df['unemployed']]
    }

def sex_comparison(monthly: pd.DataFrame, age_group: str, start: str | None = None, end: str | None = None) -> dict:
    out = {"age_group": age_group, "unit": "thousand persons", "series": {}}
    date = None
    for sex in ('Female', 'Male'):
        s = select(monthly, sex, age_group, start, end).set_index('date')['unemployed']
        out["series"][sex] = [_num(v) for v in s]
        date = s.index
    if date is None or len(date) == 0:
        raise QueryError("Invalid or no date input.")
    out["dates"] = [d.strftime("%Y-%m") for d in date]
    m, f = (np.array(out["series"][sex], dtype=float) for sex in ("Male", "Female"))
    # To get female percent, subtract male_prcnt to 100
    out["male_prcnt"] = [_num(v) for v in (m / (m + f) * 100)]
    return out

def seasonality(monthly: pd.DataFrame, sex:str, age_group: str) -> dict:
    df = select(monthly, sex, age_group)
    if df.empty: 
        raise QueryError("No data found for the given filters.")
    pivot = df.pivot(index="month", columns="year", values="unemployed").reindex(range(1, 13))
    # only include years with complete months (so 2026 is EXCLUDED) to maintain comparability.
    # index formula: value / that year's mean * 100
    full_years = [y for y in pivot.columns if pivot[y].notna().all()]
    idx = (pivot[full_years] / pivot[full_years].mean() * 100).mean(axis=1) if full_years else None
    return {
        "unit": "thousand persons",
        "months": [m[:3] for m in MONTHS],
        "years": [int(y) for y in pivot.columns],
        "matrix": [[_num(v) for v in row] for row in pivot.to_numpy()],
        "seasonal_index": [_num(v) for v in idx] if idx is not None else None,
        "index_years_used": [int(y) for y in full_years]
    }

def annual_average(annual: pd.DataFrame, age_group: str) -> dict:
    df = annual[annual.age_group == age_group]
    if df.empty:
        raise QueryError(f"No annual data found for age group: {age_group}")
    years = sorted(df["year"].unique().tolist())
    series = {}
    for sex in ('Both Sexes', 'Male', 'Female'):
        sub = df[df.sex == sex].set_index('year')['unemployed'].reindex(years)
        series[sex] = [_num(v) for v in sub]
    return {
        "age_group": age_group,
        "years": years,
        "unit": "thousand persons (annual average)",
        "series": series,
    }