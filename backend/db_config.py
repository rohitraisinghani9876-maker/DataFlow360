
import os
import mysql.connector
from mysql.connector import Error


def get_db_connection():
    try:
        db_config = {
            "host": os.environ.get("DATAFLOW_DB_HOST") or os.environ.get("MYSQLHOST"),
            "port": int(
                os.environ.get("DATAFLOW_DB_PORT")
                or os.environ.get("MYSQLPORT", "3306")
            ),
            "user": os.environ.get("DATAFLOW_DB_USER") or os.environ.get("MYSQLUSER"),
            "password": os.environ.get("DATAFLOW_DB_PASSWORD") or os.environ.get("MYSQLPASSWORD"),
            "database": os.environ.get("DATAFLOW_DB_NAME") or os.environ.get("MYSQLDATABASE"),
            "connection_timeout": 10
        }

        required = ["host", "user", "password", "database"]

        missing = [
            key for key in required
            if not db_config.get(key)
        ]

        if missing:
            raise ValueError(
                "Missing database environment variables: "
                + ", ".join(missing)
            )

        connection = mysql.connector.connect(**db_config)

        if connection.is_connected():
            return connection

        connection.close()

    except (Error, ValueError):
        # Log the actual error in Railway deployment logs.
        import logging
        logging.exception("Railway MySQL connection failed")

    return None
