
import os
import mysql.connector
from mysql.connector import Error


DB_CONFIG = {
    "host": "127.0.0.1",
    "port": 3306,
    "user": "dataflow_app",
    "password": os.environ.get("DATAFLOW_DB_PASSWORD", ""),
    "database": "dataflow360",
    "connection_timeout": 5
}


def get_db_connection():
    try:
        connection = mysql.connector.connect(**DB_CONFIG)

        if connection.is_connected():
            return connection

    except Error as error:
        print(f"MySQL connection error: {error}")

    return None
