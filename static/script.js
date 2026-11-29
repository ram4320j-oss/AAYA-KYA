
const voiceBtn = document.getElementById("voiceBtn");
const voiceStatus = document.getElementById("voiceStatus");
const transcript = document.getElementById("transcript");

const SpeechRecognition =
    window.SpeechRecognition ||
    window.webkitSpeechRecognition;

let recognition;
let silenceTimer;

const SILENCE_DELAY = 2000;

if (SpeechRecognition) {
    recognition = new SpeechRecognition();

    recognition.lang = "en-IN";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.onstart = function () {
        voiceStatus.textContent = "Listening... Speak now!";
        voiceBtn.textContent = "🔴 Listening...";
    };

    recognition.onresult = function (event) {
    let spokenText = "";

    for (let i = 0; i < event.results.length; i++) {
        spokenText += event.results[i][0].transcript;
    }

    transcript.value = spokenText;

    clearTimeout(silenceTimer);

    silenceTimer = setTimeout(function () {
        recognition.stop();
    }, SILENCE_DELAY);
    };

    recognition.onend = function () {
    voiceStatus.textContent = "Voice input captured!";
    voiceBtn.textContent = "🎙 Start Voice Verification";
    };

    recognition.onerror = function (event) {
        voiceStatus.textContent = "Voice error: " + event.error;
        voiceBtn.textContent = "🎙 Start Voice Verification";
    };

    voiceBtn.addEventListener("click", function () {
        recognition.start();
    });

} else {
    voiceBtn.disabled = true;
    voiceStatus.textContent =
        "Speech recognition unavailable. Please type instead.";
}

const processBtn = document.getElementById("processBtn");
const resultCard = document.getElementById("resultCard");
const results = document.getElementById("results");

processBtn.addEventListener("click", async function () {
    const text = transcript.value.trim();

    if (!text) {
        alert("Please speak or type your delivery details first!");
        return;
    }

    processBtn.textContent = "Processing...";
    processBtn.disabled = true;

    try {
        const response = await fetch("/api/verify", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ text: text })
        });

        const data = await response.json();

        if (!response.ok) {
    throw new Error(data.message || "Verification failed.");
}

resultCard.style.display = "block";
results.replaceChildren();

const heading = document.createElement("p");
heading.textContent = "Supplier: " + data.supplier +
    " | Order ID: " + data.order_id;
results.appendChild(heading);

const table = document.createElement("table");
table.style.width = "100%";
table.style.marginTop = "20px";

const header = document.createElement("tr");

[
    "Product", "Expected", "Received", "Damaged",
    "Missing", "Usable", "Missing Value",
    "Damaged Value", "Status"
]
    .forEach(function (label) {
        const th = document.createElement("th");
        th.textContent = label;
        th.style.padding = "10px";
        header.appendChild(th);
    });

table.appendChild(header);

data.results.forEach(function (item) {
    const row = document.createElement("tr");

    const values = [
    item.product_name,
    item.expected,
    item.received === null ? "Not identified" : item.received,
    item.damaged,
    item.missing === null ? "—" : item.missing,
    item.usable === null ? "—" : item.usable,
    item.missing_value === null ? "—" : "₹" + item.missing_value,
    item.damaged_value === null ? "—" : "₹" + item.damaged_value,
    item.status
];

    values.forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value;
        cell.style.padding = "10px";
        cell.style.borderTop = "1px solid #e5ebe5";
        row.appendChild(cell);
    });

    table.appendChild(row);
});

results.appendChild(table);

const summary = document.createElement("div");

summary.style.marginTop = "25px";
summary.style.padding = "20px";
summary.style.background = "#eaf4ed";
summary.style.borderRadius = "12px";
summary.style.fontSize = "16px";
summary.style.lineHeight = "2";

summary.textContent =
    "Missing Value: ₹" + data.total_missing_value +
    " | Damaged Value: ₹" + data.total_damaged_value +
    " | Total Discrepancy: ₹" + data.total_discrepancy;

results.appendChild(summary);

// Supplier complaint message
const complaint = document.createElement("div");
complaint.style.marginTop = "20px";

let message = `Hello ${data.supplier},

We received your delivery, but found some discrepancies:

`;

data.results.forEach(function(item) {
    if ((item.missing || 0) > 0 || item.damaged > 0) {
        message += `${item.product_name}:\n`;

        if (item.missing > 0) {
            message += `- Missing: ${item.missing} units\n`;
        }

        if (item.damaged > 0) {
            message += `- Damaged: ${item.damaged} units\n`;
        }

        message += "\n";
    }
});

message += `Total discrepancy value: ₹${data.total_discrepancy}

Please look into this issue. Thank you.`;

const messageTitle = document.createElement("h3");
messageTitle.textContent = "Supplier Message";

const messageBox = document.createElement("textarea");
messageBox.value = message;
messageBox.readOnly = true;
messageBox.style.width = "100%";
messageBox.style.minHeight = "150px";
messageBox.style.marginTop = "10px";

const copyButton = document.createElement("button");
copyButton.textContent = "Copy Supplier Message";

copyButton.addEventListener("click", async function() {
    try {
        await navigator.clipboard.writeText(messageBox.value);
        copyButton.textContent = "Copied!";
    } catch (error) {
        messageBox.select();
        copyButton.textContent = "Select and copy the message";
    }
});

complaint.appendChild(messageTitle);
complaint.appendChild(messageBox);
complaint.appendChild(copyButton);

results.appendChild(complaint);

const confirmButton = document.createElement("button");

confirmButton.textContent = "✓ Confirm & Update Stock";
confirmButton.style.marginTop = "20px";

confirmButton.addEventListener("click", async function() {
    const confirmed = confirm(
        "Are you sure you want to update your inventory with these quantities?"
    );

    if (!confirmed) return;

    confirmButton.disabled = true;
    confirmButton.textContent = "Updating Stock...";

    try {
        const response = await fetch("/api/confirm-stock", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                order_id: data.order_id,
                text: text
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message);
        }

        confirmButton.textContent = "✓ Stock Updated!";
        alert(result.message);

    } catch (error) {
        confirmButton.disabled = false;
        confirmButton.textContent = "✓ Confirm & Update Stock";
        alert(error.message);
    }
});

results.appendChild(confirmButton);
    } catch (error) {
        results.textContent = "Something went wrong. Please try again.";
        resultCard.style.display = "block";
    }

    processBtn.textContent = "Verify Delivery →";
    processBtn.disabled = false;
});



const addItemBtn = document.getElementById("addItemBtn");
const orderItems = document.getElementById("orderItems");
const saveOrderBtn = document.getElementById("saveOrderBtn");
const orderStatus = document.getElementById("orderStatus");

addItemBtn.addEventListener("click", function () {
    const newItem = document.createElement("div");

    newItem.className = "order-item";

    newItem.innerHTML = `
        <input type="text" class="product-name"
            placeholder="Product name">

        <input type="number" class="product-quantity"
            placeholder="Quantity" min="1">

        <input type="number" class="product-price"
            placeholder="Unit price (₹)" min="0">
    `;

    orderItems.appendChild(newItem);
});

saveOrderBtn.addEventListener("click", async function () {
    const supplier = document.getElementById("supplier").value.trim();

    const items = [];

    document.querySelectorAll(".order-item").forEach(function (item) {
        const name = item.querySelector(".product-name").value.trim();
        const quantity = Number(item.querySelector(".product-quantity").value);
        const price = Number(item.querySelector(".product-price").value || 0);

        if (name && Number.isInteger(quantity) && quantity > 0 && price >= 0) {
            items.push({
                product_name: name,
                expected_quantity: quantity,
                unit_price: price
            });
        }
    });

    if (!supplier || items.length === 0) {
        orderStatus.textContent = "Enter a supplier and at least one valid product.";
        return;
    }

    saveOrderBtn.disabled = true;
    saveOrderBtn.textContent = "Saving...";

    try {
        const response = await fetch("/api/create-order", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                supplier: supplier,
                items: items
            })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not save order.");
        }

        orderStatus.textContent =
            "✓ " + data.message + " Order ID: " + data.order_id;

    } catch (error) {
        orderStatus.textContent = error.message;
    }

    saveOrderBtn.disabled = false;
    saveOrderBtn.textContent = "Save Order →";
});

const loadStockBtn = document.getElementById("loadStockBtn");
const stockResults = document.getElementById("stockResults");

loadStockBtn.addEventListener("click", async function () {
    loadStockBtn.disabled = true;
    loadStockBtn.textContent = "Loading...";

    try {
        const response = await fetch("/api/stock");
        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || "Could not load inventory.");
        }

        stockResults.replaceChildren();

        if (data.stock.length === 0) {
            stockResults.textContent = "No inventory available yet.";
        } else {
            const table = document.createElement("table");
            table.style.width = "100%";
            table.style.marginTop = "20px";

            const header = document.createElement("tr");

            ["Product", "Available Quantity", "Status"].forEach(function (label) {
                const th = document.createElement("th");
                th.textContent = label;
                th.style.padding = "10px";
                header.appendChild(th);
            });

            table.appendChild(header);

            data.stock.forEach(function (item) {
                const row = document.createElement("tr");

                [item.product_name, item.quantity, item.stock_status].forEach(function (value) {
                    const cell = document.createElement("td");
                    cell.textContent = value;

if (value === "Low Stock") {
    cell.style.color = "#dc2626";
    cell.style.fontWeight = "bold";
}
                    cell.style.padding = "10px";
                    cell.style.borderTop = "1px solid #e5ebe5";
                    row.appendChild(cell);
                });

                table.appendChild(row);
            });

            stockResults.appendChild(table);
        }
    } catch (error) {
        stockResults.textContent = error.message;
    }

    loadStockBtn.disabled = false;
    loadStockBtn.textContent = "View My Inventory";
});

async function loadDashboard() {
    try {
        const response = await fetch("/api/stock");
        const data = await response.json();

        if (!response.ok) {
            throw new Error("Could not load dashboard.");
        }

        const stock = data.stock;

        const totalProducts = stock.length;

        const totalUnits = stock.reduce(function (sum, item) {
            return sum + item.quantity;
        }, 0);

        const lowStockCount = stock.filter(function (item) {
            return item.quantity <= 10;
        }).length;

        document.getElementById("totalProducts").textContent = totalProducts;
        document.getElementById("totalUnits").textContent = totalUnits;
        document.getElementById("lowStockCount").textContent = lowStockCount;

    } catch (error) {
        console.error(error);
    }
}

loadDashboard();