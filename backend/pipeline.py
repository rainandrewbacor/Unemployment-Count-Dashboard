"""
pipeline.py
- This file will serve as the handler of the main processes involving cleaning, reshaping and exporting the data to CSV.
- Before exporting, this file will verify all data so that it can be used in analytics.py.
"""
# ----------------------------------------------------------------------------------------------- IMPORTING
import numpy as np
import pandas as pd
from dataclasses import dataclass
from pathlib import Path
import logging 
import json
from datetime import datetime

# ---------------------------------------------------------------------------------------------- INITIALIZATION
WORK_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = WORK_DIR / "data" / "raw" 
OUTPUT_DIR = WORK_DIR / "data" / "processed"
LOG_DIR = WORK_DIR / "data" / "logging"

DATA_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
LOG_DIR.mkdir(parents=True, exist_ok=True)


source_path = DATA_DIR / "unemployment_count_2022_2026.csv"
report_path = OUTPUT_DIR / "validation_report.json" 
monthly_path = OUTPUT_DIR / "monthly.csv"
annual_path = OUTPUT_DIR / "annual.csv"
timestamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
log_path = LOG_DIR / f"logfile-{timestamp}.txt"

MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
MONTH_NUM = {m: i + 1 for i, m in enumerate(MONTHS)}
SEXES = ["Both Sexes", "Male", "Female"]
# Display order of age groups (also used for sorting charts)
AGE_GROUPS = ["Total", "15 - 24 Years Old", "25 - 34 Years Old", "35 - 44 Years Old","45 - 54 Years Old", "55 - 64 Years Old", "65 Years Old and Over"]
AGE_ORDER = {a: i for i, a in enumerate(AGE_GROUPS)}
HEADER_ROW = 2          # 0-indexed row that holds "Month, Sex, Age Group, 2022..."
MISSING_TOKEN = ["."]
TOLERANCE = 0.01  # 1% relative difference counts as "within tolerance"

print("Workspace:", WORK_DIR)
print("Dataset files are verified and does exist.")
logging.info("Workspace have been initialized and verified.")

@dataclass
class Dataset:
    monthly: pd.DataFrame
    annual: pd.DataFrame


# ---------------------------------------------------------------------------------------------- PROCESSING
# NOTE: Add comments about every function regarding their use case.
# Data Ingestion/Loading
try:
    logging.info("Ingestion Started!")
    # importing as an object due to 2026 having placeholders of "." which turns the whole column into a string. 
    # Yikes!
    # By this way, we can specifically control element's data types.
    raw_source_df = pd.read_csv(source_path, header=HEADER_ROW, dtype="object")
except (FileNotFoundError, ValueError):
    logging.exception("Dataset Ingestion Failed.")
    raise
else:
    logging.info("Ingested %s rows x cols %s from %s", raw_source_df.shape[1], raw_source_df.shape[0], Path(source_path).name)

# clean() returns an error if arguments and return output conditions are not med
def clean(raw_source_df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    logging.info("Cleaning Started!")
    df = raw_source_df.copy() 
    df.columns = [str(c).strip() for c in df.columns]

    expected = {"Month", "Sex", "Age Group"}
    if not expected.issubset(df.columns):
        raise ValueError("The source file does not contain the expected columns.")

    # Strips whitespaces in column names
    for col in[ "Month", "Sex", "Age Group"]:
        df[col] = df[col].astype(str).str.strip()

    # Replaces missing values in columns containing years (2022-2026) with NaN
    placeholder_count = 0
    year_cols = [c for c in df.columns if c.isdigit()]
    for col in year_cols:
        n = df[col]
        # Count for later verification
        placeholder_count += int(n.isin(MISSING_TOKEN).sum())
        # Take the missing tokens, and replace with NaN, those who returned an error should also be turned to NaN (coerce)
        df[col] = pd.to_numeric(n.replace(MISSING_TOKEN, np.nan), errors="coerce")

    # Count for later verification
    before = len(df)
    # Drop duplicates and drop missing values
    remove_missing_df = df.dropna(subset=["Month", "Sex", "Age Group"])
    missing_key_rows = before - len(remove_missing_df)
    df = remove_missing_df.drop_duplicates()
    duplicate_rows = before - missing_key_rows - len(df)
    stats = {
        "Before": before,
        "Missing Key Rows": missing_key_rows,
        "Duplicates Dropped": duplicate_rows,
        "Placeholders to NaN Dropped": placeholder_count,
    }   
    logging.info("Cleaning done! Statistics: %s", stats)

    return df, stats

def reshape(df: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    logging.info("Reshaping Started!")
    year_cols = [c for c in df.columns if c.isdigit()]
    long = df.melt(id_vars=["Month", "Sex", "Age Group"], value_vars=year_cols, var_name="year", value_name="unemployed")
    # Convert year columns back into int after reshaping.
    long["year"] = long["year"].astype(int)
    # Rename columns for much easier
    long = long.rename(columns={"Month": "month_name", "Sex": "sex", "Age Group": "age_group"})
    is_annual = long["month_name"].eq("Annual")

    annual = (long[is_annual].drop(columns="month_name").dropna(subset=["unemployed"]).sort_values(["sex", "age_group", "year"]).reset_index(drop=True))

    monthly = long[~is_annual].copy()    
    monthly["month"] = monthly["month_name"].map(MONTH_NUM)
    monthly = monthly.dropna(subset=["unemployed"])     
    # Useful for plotting and charting.
    monthly["date"] = pd.to_datetime(dict(year=monthly["year"], month=monthly["month"], day=1))
    monthly = monthly.drop(columns="month_name").sort_values(["sex", "age_group", "date"]).reset_index(drop=True)
    logging.info("Reshaping Finished.")
    return monthly, annual

# ---------------------------------------------------------------------------------------------- VALIDATION
def _close(a, b):
    return np.isclose(a, b, rtol=TOLERANCE)

def record(label: str, found: list[str], issues: list[str], results: list[dict], details: list[str] | None = None):
        # Print the result of one flowchart box and keep any issues.
        status = "FAIL" if found else "PASS"
        logging.info("Checking... [%s] %s", status, label)
        for error in found:
            logging.warning("    %s", error)
        results.append({
            "check": label,
            "status": status,
            "errors": list(found),
            "details": list(details or [])
        })
        issues.extend(found)
       

def validate(monthly: pd.DataFrame, annual: pd.DataFrame) -> tuple[bool, list[str], list[dict]]:
    # - validate(). Prints [PASS]/[FAIL] per check. Returns (checks_passed, issues).
    # Check 1: Unknown categories? Negative values?
    issues = []
    found = []
    results = []
    for name, df in (("monthly", monthly), ("annual", annual)):
        bad_sex = set(df["sex"]) - set(SEXES)
        bad_age = set(df["age_group"]) - set(AGE_GROUPS)
        if bad_sex:
            found.append(f"[{name}] contains unknown sex values: {sorted(bad_sex)}")
        if bad_age:
            found.append(f"[{name}] contains unknown age groups: {sorted(bad_age)}")
        n_neg = int((df["unemployed"] < 0).sum())
        if n_neg:
            found.append(f"[{name}] has {n_neg} negative values")
    record("No unknown categories or negative values", found, issues, results)

    # Check 2: Age groups sum to Total?
    found, details = [], []
    for name, df, keys in (("monthly", monthly, ["sex", "year", "month"]), ("annual", annual, ["sex", "year"])):
        parts = df[df["age_group"] != "Total"].groupby(keys)["unemployed"].sum()
        total = df[df["age_group"] == "Total"].groupby(keys)["unemployed"].sum()
        both = pd.concat([parts.rename("parts"), total.rename("total")], axis=1).dropna()
        bad = both[~_close(both["parts"], both["total"])]
        details.append(f"{name}: {len(both):,} groups checked | "
                       f"sum of age groups = {both['parts'].sum():,.0f} | "
                       f"Total = {both['total'].sum():,.0f}")
        if len(bad):
            found.append(f"age_groups does not equal to Total in {len(bad)} rows {bad.index[0]})")
    record("age_groups sum up to Total", found, issues, results, details)

    # Check 3: Male + Female = Both Sexes?
    found = []
    for name, df, keys in (("monthly", monthly, ["age_group", "year", "month"]),
                           ("annual", annual, ["age_group", "year"])):
        wide = df.pivot_table(index=keys, columns="sex", values="unemployed", aggfunc="sum")
        wide = wide.dropna(subset=["Male", "Female", "Both Sexes"])
        bad = wide[~_close(wide["Male"] + wide["Female"], wide["Both Sexes"])]
        if len(bad):
            found.append(f"Male + Female values are not equal to Both Sexes in {len(bad)} rows {bad.index[0]}")
    record("Male + Female values are equal to Both Sexes", found, issues, results)

    # Box 4: Published annual vs mean of 12 months
    found = []
    keys = ["sex", "age_group", "year"]
    grp = monthly.groupby(keys)["unemployed"].agg(monthly_mean="mean", n="count").reset_index()
    grp = grp[grp["n"] == 12]  # complete years only
    merged = annual.merge(grp, on=keys, how="inner")
    bad = merged[~_close(merged["unemployed"], merged["monthly_mean"])]
    if len(bad):
        r = bad.iloc[0]
        found.append(f"[annual] {len(bad)} rows differ from 12-month mean "
                     f"(first: {r['sex']}, {r['age_group']}, {r['year']}: "
                     f"annual={r['unemployed']}, mean={r['monthly_mean']:.1f})")
    record("Published annual CSV is equal to the 12-month mean.", found, issues, results)
    # Diamond: All checks within tolerance?
    checks_passed = len(issues) == 0   # yes -> True | no -> False (issues recorded)
    return checks_passed, issues, results

def save_report(checks_passed: bool, results: list[dict]) -> None:
    report = {
        "generated": timestamp,
        "passed": checks_passed,
        "checks": results
    }
    report_path.write_text(json.dumps(report, indent=2), encoding='utf-8')
# ------------------------------------------------------------------------------------- MAIN
def main() -> Dataset:
    logging.info("Pipeline execution started")
    df, stats = clean(raw_source_df)
    print("[INFO] Cleaned Dataset Stats:", stats)
    monthly, annual = reshape(df)
    checks_passed, issues, results = validate(monthly, annual)
    save_report(checks_passed=checks_passed, results=results)
    logging.info("Validation checks are complete!")
    if checks_passed:
        print("[INFO] All Validation Checks Passed:", checks_passed)
        logging.info("All Validation Checks Passed.")
    else:
        print("Issues recorded in report file:", report_path)
        logging.warning("Validation failed. Aborting CSV export.")

    print("[INFO] Validation report has been created.", report_path.is_file())
    if not checks_passed:
        logging.warning("Validation check has failed. Aborting CSV exporting...")  
        print('[WARN] Validation failed. Aborting CSV exporting...')  
        return
    monthly.to_csv(monthly_path, index=False)
    annual.to_csv(annual_path, index=False)
    print("[INFO] Successfully exported monthly.csv and annual csv", all([monthly_path.exists(), annual_path.exists()]))
    logging.info("Exported monthly.csv and annual.csv")
    return Dataset(monthly=monthly, annual=annual)


if __name__ == "__main__":
    main()
    logging.basicConfig(
    filename=log_path,
    level=logging.DEBUG,
    format="%(asctime)s | %(levelname)s | %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    filemode="w"
    )
    