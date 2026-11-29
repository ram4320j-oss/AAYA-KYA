import sqlite3

import os

DATABASE = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "instance",
    "aaya_kya.db"
)

os.makedirs(os.path.dirname(DATABASE), exist_ok=True)


def connect_db():
    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return connection



def create_tables():
    connection = connect_db()
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS orders (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            supplier TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            stock_confirmed INTEGER DEFAULT 0
        )
    """)

    # Add this column to older databases if it doesn't exist
    cursor.execute("PRAGMA table_info(orders)")
    columns = [column["name"] for column in cursor.fetchall()]

    if "stock_confirmed" not in columns:
        cursor.execute("""
            ALTER TABLE orders
            ADD COLUMN stock_confirmed INTEGER DEFAULT 0
        """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS order_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            order_id INTEGER NOT NULL,
            product_name TEXT NOT NULL,
            expected_quantity INTEGER NOT NULL,
            unit_price REAL DEFAULT 0,
            FOREIGN KEY (order_id) REFERENCES orders(id)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS stock (
            product_name TEXT PRIMARY KEY,
            quantity INTEGER NOT NULL DEFAULT 0
        )
    """)

    connection.commit()
    connection.close()


