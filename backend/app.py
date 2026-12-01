
import os
from functools import wraps

import pandas as pd
from flask import Flask, request, jsonify, session, redirect
from flask_cors import CORS
from mysql.connector import Error
from werkzeug.security import check_password_hash

try:
    from .db_config import get_db_connection
except ImportError:
    from db_config import get_db_connection


# Serve the existing frontend folder through Flask
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.abspath(
    os.path.join(BASE_DIR, "..", "frontend")
)

app = Flask(
    __name__,
    static_folder=FRONTEND_DIR,
    static_url_path=""
)

app.config.update(
    SECRET_KEY=os.environ.get(
        "DATAFLOW_SECRET_KEY",
        "development-secret-change-before-deployment"
    ),
    SESSION_COOKIE_NAME="dataflow_session",
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=bool(
        os.environ.get("RAILWAY_ENVIRONMENT")
        or os.environ.get("RAILWAY_PUBLIC_DOMAIN")
    ),
    PERMANENT_SESSION_LIFETIME=60 * 60 * 8,
    MAX_CONTENT_LENGTH=6 * 1024 * 1024
)

# Same-origin deployment does not require CORS.
# Keep local development support.
CORS(
    app,
    origins=[
        "http://127.0.0.1:5500",
        "http://localhost:5500"
    ],
    supports_credentials=True
)


@app.after_request
def security_headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    return response


# Open the login page when someone visits the public URL
@app.route("/", methods=["GET"])
def home():
    return redirect("/login.html")


# Authentication decorator
def login_required(function):
    @wraps(function)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({
                "success": False,
                "logged_in": False,
                "error": "Please log in again."
            }), 401

        return function(*args, **kwargs)

    return wrapper


# API health check
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "success": True,
        "message": "DataFlow 360 API is running!",
        "status": "online"
    })


# MySQL-based login
@app.route("/login", methods=["POST"])
def login():

    data = request.get_json(silent=True)

    if not isinstance(data, dict):
        return jsonify({
            "success": False,
            "message": "Invalid login request."
        }), 400

    employee_id = str(
        data.get("employee_id", "")
    ).strip().upper()

    password = data.get("password", "")

    if (
        not employee_id
        or not isinstance(password, str)
        or not password
    ):
        return jsonify({
            "success": False,
            "message": "Employee ID and password are required."
        }), 400

    connection = None
    cursor = None

    try:
        connection = get_db_connection()

        if connection is None:
            return jsonify({
                "success": False,
                "message": "Database connection failed. Please try again."
            }), 503

        cursor = connection.cursor(dictionary=True)

        cursor.execute(
            """
            SELECT
                e.employee_id,
                e.full_name,
                e.password_hash,
                e.is_active,
                r.role_name
            FROM employees e
            INNER JOIN roles r
                ON e.role_id = r.role_id
            WHERE e.employee_id = %s
            LIMIT 1
            """,
            (employee_id,)
        )

        user = cursor.fetchone()

        if (
            not user
            or not user["is_active"]
            or not check_password_hash(
                user["password_hash"], password
            )
        ):
            return jsonify({
                "success": False,
                "message": "Invalid Employee ID or password."
            }), 401

        session.clear()

        session["user_id"] = user["employee_id"]
        session["user_name"] = user["full_name"]
        session["user_role"] = user["role_name"]
        session.permanent = True

        return jsonify({
            "success": True,
            "message": "Login successful.",
            "user": {
                "employee_id": user["employee_id"],
                "name": user["full_name"],
                "role": user["role_name"]
            }
        })

    except Error:
        app.logger.exception("MySQL login error")

        return jsonify({
            "success": False,
            "message": "Unable to verify login. Please try again."
        }), 500

    except Exception:
        app.logger.exception("Login failed")

        return jsonify({
            "success": False,
            "message": "An unexpected login error occurred."
        }), 500

    finally:
        if cursor:
            cursor.close()

        if connection and connection.is_connected():
            connection.close()


# Check login session
@app.route("/session", methods=["GET"])
def check_session():

    if "user_id" not in session:
        return jsonify({
            "success": False,
            "logged_in": False,
            "user": None
        }), 401

    return jsonify({
        "success": True,
        "logged_in": True,
        "user": {
            "employee_id": session["user_id"],
            "name": session["user_name"],
            "role": session["user_role"]
        }
    })


# Logout
@app.route("/logout", methods=["POST"])
def logout():

    session.clear()

    return jsonify({
        "success": True,
        "message": "You have been logged out successfully."
    })


# CSV validation
@app.route("/validate", methods=["POST"])
@login_required
def validate_csv():

    if "file" not in request.files:
        return jsonify({
            "error": "No CSV file uploaded."
        }), 400

    file = request.files["file"]

    if not file.filename:
        return jsonify({
            "error": "Please select a CSV file."
        }), 400

    if not file.filename.lower().endswith(".csv"):
        return jsonify({
            "error": "Please upload a CSV file."
        }), 400

    file.seek(0, os.SEEK_END)
    file_size = file.tell()
    file.seek(0)

    if file_size == 0:
        return jsonify({
            "error": "The uploaded CSV file is empty."
        }), 400

    if file_size > 5 * 1024 * 1024:
        return jsonify({
            "error": "File size must not exceed 5 MB."
        }), 400

    try:
        df = pd.read_csv(
            file,
            dtype={"transaction_id": "string"}
        )

        df.columns = [
            str(column).strip().lower()
            for column in df.columns
        ]

        required_columns = [
            "transaction_id",
            "amount",
            "date"
        ]

        missing_columns = [
            column for column in required_columns
            if column not in df.columns
        ]

        if missing_columns:
            return jsonify({
                "error": "Missing required columns: "
                         + ", ".join(missing_columns)
            }), 400

        if df.empty:
            return jsonify({
                "error": "The CSV file contains no transaction records."
            }), 400

        transaction_ids = (
            df["transaction_id"]
            .fillna("")
            .astype(str)
            .str.strip()
        )

        missing = (
            df[required_columns].isnull().any(axis=1)
            | transaction_ids.eq("")
        )

        duplicates = (
            transaction_ids.ne("")
            & transaction_ids.duplicated(keep=False)
        )

        amounts = pd.to_numeric(
            df["amount"],
            errors="coerce"
        )

        invalid_amounts = (
            amounts.isnull()
            | (amounts <= 0)
        )

        dates = pd.to_datetime(
            df["date"],
            errors="coerce"
        )

        invalid_dates = dates.isnull()

        invalid = (
            missing
            | invalid_amounts
            | invalid_dates
        )

        df["status"] = "Valid"

        df.loc[invalid, "status"] = "Invalid"

        df.loc[
            duplicates & ~invalid,
            "status"
        ] = "Duplicate"

        total = len(df)

        valid = int(
            (df["status"] == "Valid").sum()
        )

        invalid_count = int(
            (df["status"] == "Invalid").sum()
        )

        duplicate_count = int(
            (df["status"] == "Duplicate").sum()
        )

        records = (
            df.astype(object)
            .where(pd.notna(df), "")
            .to_dict(orient="records")
        )

        return jsonify({
            "success": True,
            "total_records": total,
            "valid_records": valid,
            "invalid_records": invalid_count,
            "duplicate_records": duplicate_count,
            "records": records
        })

    except pd.errors.EmptyDataError:
        return jsonify({
            "error": "The CSV file does not contain readable data."
        }), 400

    except pd.errors.ParserError:
        return jsonify({
            "error": "The CSV file format is incorrect."
        }), 400

    except Exception:
        app.logger.exception("CSV validation failed")

        return jsonify({
            "error": "CSV validation failed. Please check the file format."
        }), 400


# File size error handler
@app.errorhandler(413)
def file_too_large(error):
    return jsonify({
        "error": "Uploaded file is too large. Maximum size is 5 MB."
    }), 413


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 5000)),
        debug=False
    )
