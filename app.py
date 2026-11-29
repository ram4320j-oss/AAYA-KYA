
import re
from flask import Flask, render_template, request, jsonify
from database import create_tables, connect_db

app = Flask(__name__)
create_tables()


def extract_quantities(spoken_text, order_items):
    results = []
    text = spoken_text.lower()

    for item in order_items:
        product = item["product_name"].lower().strip()
        product_pattern = re.escape(product)

        received_patterns = [
            rf'\b(\d+)\s+(?:packets?\s+of\s+)?{product_pattern}s?\b',
            rf'\b{product_pattern}s?\s+(\d+)\b'
        ]

        damaged_patterns = [
            rf'\b(\d+)\s+damaged\s+{product_pattern}s?\b',
            rf'\b(\d+)\s+{product_pattern}s?\s+damaged\b',
            rf'\b{product_pattern}s?\b[^.!?]*?\b(\d+)\s+(?:of them\s+)?(?:are\s+)?damaged\b'
        ]

        received = None
        damaged = 0

        for pattern in received_patterns:
            match = re.search(pattern, text)
            if match:
                received = int(match.group(1))
                break

        for pattern in damaged_patterns:
            match = re.search(pattern, text)
            if match:
                damaged = int(match.group(1))
                break

        results.append({
            "product_name": item["product_name"],
            "expected": item["expected_quantity"],
            "received": received,
            "damaged": damaged
        })

    return results


@app.route("/")
def home():
    return render_template("index.html")


@app.route("/api/test", methods=["GET"])
def test():
    return jsonify({
        "status": "success",
        "message": "AAYA KYA backend is connected!"
    })


@app.route("/api/verify", methods=["POST"])
def verify():
    data = request.get_json()
    spoken_text = data.get("text", "")

    connection = connect_db()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT * FROM orders
        ORDER BY id DESC
        LIMIT 1
    """)

    order = cursor.fetchone()

    if not order:
        connection.close()
        return jsonify({
            "status": "error",
            "message": "No saved order found."
        }), 404

    cursor.execute("""
        SELECT product_name, expected_quantity, unit_price
        FROM order_items
        WHERE order_id = ?
    """, (order["id"],))

    order_items = [dict(item) for item in cursor.fetchall()]
    connection.close()

    results = extract_quantities(spoken_text, order_items)

    total_missing_value = 0
    total_damaged_value = 0

    for item in results:
        received = item["received"]
        expected = item["expected"]
        damaged = item["damaged"]

        if received is None:
            item["status"] = "Not identified"
            item["missing"] = None
            item["usable"] = None
            item["missing_value"] = None
            item["damaged_value"] = None

        elif damaged > received:
            item["status"] = "Check damaged quantity"
            item["missing"] = None
            item["usable"] = None
            item["missing_value"] = None
            item["damaged_value"] = None

        else:
            item["missing"] = max(0, expected - received)
            item["usable"] = received - damaged

            if item["missing"] > 0 and damaged > 0:
                item["status"] = "Short + Damaged"
            elif item["missing"] > 0:
                item["status"] = "Short"
            elif damaged > 0:
                item["status"] = "Damaged"
            else:
                item["status"] = "Complete"

            unit_price = next(
                order_item["unit_price"]
                for order_item in order_items
                if order_item["product_name"] == item["product_name"]
            )

            missing_value = item["missing"] * unit_price
            damaged_value = damaged * unit_price

            item["missing_value"] = round(missing_value, 2)
            item["damaged_value"] = round(damaged_value, 2)

            total_missing_value += missing_value
            total_damaged_value += damaged_value

    total_discrepancy = total_missing_value + total_damaged_value

    return jsonify({
        "status": "success",
        "order_id": order["id"],
        "supplier": order["supplier"],
        "results": results,
        "total_missing_value": round(total_missing_value, 2),
        "total_damaged_value": round(total_damaged_value, 2),
        "total_discrepancy": round(total_discrepancy, 2)
    })


@app.route("/api/confirm-stock", methods=["POST"])
def confirm_stock():
    data = request.get_json()
    order_id = data.get("order_id")
    spoken_text = data.get("text", "")

    if not order_id or not spoken_text.strip():
        return jsonify({
            "status": "error",
            "message": "Order ID and delivery details are required."
        }), 400

    connection = connect_db()
    cursor = connection.cursor()

    cursor.execute(
        "SELECT * FROM orders WHERE id = ?",
        (order_id,)
    )
    order = cursor.fetchone()

    if not order:
        connection.close()
        return jsonify({
            "status": "error",
            "message": "Order not found."
        }), 404

    if order["stock_confirmed"]:
        connection.close()
        return jsonify({
            "status": "error",
            "message": "Stock has already been confirmed for this order."
        }), 409

    cursor.execute("""
        SELECT product_name, expected_quantity, unit_price
        FROM order_items
        WHERE order_id = ?
    """, (order_id,))

    order_items = [dict(item) for item in cursor.fetchall()]
    results = extract_quantities(spoken_text, order_items)

    for item in results:
        if item["received"] is None:
            connection.close()
            return jsonify({
                "status": "error",
                "message": "Could not identify received quantity for "
                           + item["product_name"]
            }), 400

        if item["damaged"] > item["received"]:
            connection.close()
            return jsonify({
                "status": "error",
                "message": "Damaged quantity exceeds received quantity for "
                           + item["product_name"]
            }), 400

    for item in results:
        usable_quantity = item["received"] - item["damaged"]

        cursor.execute("""
            INSERT INTO stock (product_name, quantity)
            VALUES (?, ?)
            ON CONFLICT(product_name)
            DO UPDATE SET quantity = quantity + excluded.quantity
        """, (item["product_name"], usable_quantity))

    cursor.execute("""
        UPDATE orders
        SET stock_confirmed = 1
        WHERE id = ?
    """, (order_id,))

    connection.commit()
    connection.close()

    return jsonify({
        "status": "success",
        "message": "Stock confirmed and inventory updated!"
    })


@app.route("/api/stock", methods=["GET"])
def get_stock():
    connection = connect_db()
    cursor = connection.cursor()

    cursor.execute("""
       SELECT
    product_name,
    quantity,
    CASE
        WHEN quantity <= 10 THEN 'Low Stock'
        ELSE 'In Stock'
    END AS stock_status
FROM stock
ORDER BY product_name
    """)

    items = [dict(item) for item in cursor.fetchall()]

    connection.close()

    return jsonify({
        "status": "success",
        "stock": items
    })


@app.route("/api/create-order", methods=["POST"])
def create_order():
    data = request.get_json()

    supplier = data.get("supplier", "").strip()
    items = data.get("items", [])

    if not supplier or not items:
        return jsonify({
            "status": "error",
            "message": "Supplier and products are required."
        }), 400

    connection = connect_db()
    cursor = connection.cursor()

    cursor.execute(
        "INSERT INTO orders (supplier) VALUES (?)",
        (supplier,)
    )

    order_id = cursor.lastrowid

    for item in items:
        cursor.execute(
            """INSERT INTO order_items
            (order_id, product_name, expected_quantity, unit_price)
            VALUES (?, ?, ?, ?)""",
            (
                order_id,
                item["product_name"],
                item["expected_quantity"],
                item.get("unit_price", 0)
            )
        )

    connection.commit()
    connection.close()

    return jsonify({
        "status": "success",
        "message": "Order saved successfully!",
        "order_id": order_id
    })


@app.route("/api/orders/latest", methods=["GET"])
def latest_order():
    connection = connect_db()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT * FROM orders
        ORDER BY id DESC
        LIMIT 1
    """)

    order = cursor.fetchone()

    if not order:
        connection.close()
        return jsonify({
            "status": "error",
            "message": "No orders found."
        }), 404

    cursor.execute("""
        SELECT product_name, expected_quantity, unit_price
        FROM order_items
        WHERE order_id = ?
    """, (order["id"],))

    items = [dict(item) for item in cursor.fetchall()]

    connection.close()

    return jsonify({
        "status": "success",
        "order_id": order["id"],
        "supplier": order["supplier"],
        "items": items
    })


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
