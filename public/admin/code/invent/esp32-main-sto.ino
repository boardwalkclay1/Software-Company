#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>
#include <esp_system.h>

// ================= CONFIGURATION =================

const char* DEFAULT_SSID = "CLAYS-GADGET-SHOP";
const char* DEFAULT_PASS = "ClayStore2026";

const char* ADMIN_USER = "clay";
const char* ADMIN_PASS = "ChangeThisAdminPassword!";
const char* RECEIVER_KEY = "ChangeThisReceiverKey4827";

const int MAX_PRODUCTS = 6;
const int MAX_ORDERS = 20;
const uint32_t STORE_MAGIC = 0xC1A72028;

WebServer server(80);
Preferences prefs;

String formToken;

char wifiName[33];
char wifiPassword[64];
char wifiIP[16];

struct Product {
  char name[48];
  char description[120];
  char price[16];
  uint8_t enabled;
};

struct Order {
  uint32_t id;
  uint8_t status;
  char product[48];
  char price[16];
  char customer[48];
  char contact[72];
};

struct StoreData {
  uint32_t magic;
  uint32_t nextId;
  char storeName[64];
  char paymentInstructions[220];
  char paymentURL[180];
  Product products[MAX_PRODUCTS];
  Order orders[MAX_ORDERS];
};

StoreData data;

// ================= UTILITIES =================

void copyText(char* dest, size_t size, String value) {
  value.trim();
  value.toCharArray(dest, size);
}

String htmlEscape(String s) {
  s.replace("&", "&amp;");
  s.replace("<", "&lt;");
  s.replace(">", "&gt;");
  s.replace("\"", "&quot;");
  s.replace("'", "&#39;");
  return s;
}

String jsonEscape(String s) {
  s.replace("\\", "\\\\");
  s.replace("\"", "\\\"");
  s.replace("\n", "\\n");
  s.replace("\r", "\\r");
  s.replace("\t", "\\t");
  return s;
}

bool saveStore() {
  return prefs.putBytes("store", &data, sizeof(data))
         == sizeof(data);
}

void defaults() {
  memset(&data, 0, sizeof(data));
  data.magic = STORE_MAGIC;
  data.nextId = 1;

  copyText(data.storeName, sizeof(data.storeName),
           "Clay's Gadget Shop");

  copyText(data.paymentInstructions,
           sizeof(data.paymentInstructions),
           "Contact the seller for Zelle payment details. "
           "After sending payment, return here and report it.");

  copyText(data.products[0].name,
           sizeof(data.products[0].name),
           "Wooden Skate Radio");

  copyText(data.products[0].description,
           sizeof(data.products[0].description),
           "Handmade ESP-powered wooden skate radio.");

  copyText(data.products[0].price,
           sizeof(data.products[0].price),
           "75.00");

  data.products[0].enabled = 1;
  saveStore();
}

void loadNetwork() {
  String name = prefs.getString("ssid", DEFAULT_SSID);
  String pass = prefs.getString("wpass", DEFAULT_PASS);
  String ip = prefs.getString("ip", "192.168.4.1");

  if (name.length() < 1 || name.length() > 32)
    name = DEFAULT_SSID;

  if (pass.length() < 8 || pass.length() > 63)
    pass = DEFAULT_PASS;

  IPAddress address;
  if (!address.fromString(ip))
    ip = "192.168.4.1";

  copyText(wifiName, sizeof(wifiName), name);
  copyText(wifiPassword, sizeof(wifiPassword), pass);
  copyText(wifiIP, sizeof(wifiIP), ip);
}

bool adminAuth() {
  if (!server.authenticate(ADMIN_USER, ADMIN_PASS)) {
    server.requestAuthentication();
    return false;
  }
  return true;
}

bool adminPost() {
  if (!adminAuth()) return false;

  if (server.arg("token") != formToken) {
    server.send(403, "text/plain", "Invalid form token");
    return false;
  }
  return true;
}

bool receiverAuth() {
  if (server.header("X-Receiver-Key") != RECEIVER_KEY) {
    server.send(403, "text/plain", "Forbidden");
    return false;
  }
  return true;
}

void redirectTo(const char* path) {
  server.sendHeader("Location", path);
  server.send(303, "text/plain", "");
}

String pageStart(String title) {
  String p = "<!DOCTYPE html><html lang='en'><head>";
  p += "<meta charset='utf-8'>";
  p += "<meta name='viewport' content='width=device-width,initial-scale=1'>";
  p += "<title>" + htmlEscape(title) + "</title>";

  p += R"HTML(
<style>
*{box-sizing:border-box}
body{
 font-family:Arial,sans-serif;
 background:#101820;
 color:#fff;
 margin:0;
 padding:18px
}
main{max-width:760px;margin:auto}
.card{
 background:#243443;
 padding:18px;
 border-radius:15px;
 margin:14px 0
}
input,textarea,button{
 font:inherit;
 padding:12px;
 border-radius:9px;
 border:0;
 margin:6px 0
}
input,textarea{
 width:100%;
 background:white;
 color:#111
}
button,.btn{
 display:inline-block;
 background:#14b88c;
 color:white;
 font-weight:bold;
 padding:12px 17px;
 border-radius:9px;
 text-decoration:none;
 cursor:pointer
}
.warn{color:#ffd477}
small{color:#c4d0dc}
a{color:#8ce7ff}
nav a{margin-right:12px}
</style>
</head><body><main>
)HTML";

  return p;
}

String pageEnd() {
  return "</main></body></html>";
}

// ================= NETWORK SETTINGS =================

bool validIP(String ip) {
  IPAddress address;

  if (!address.fromString(ip)) return false;

  // Use a private 192.168.x.1 address.
  // The receiver must use this same address.
  return address[0] == 192 &&
         address[1] == 168 &&
         address[2] >= 1 &&
         address[2] <= 254 &&
         address[3] == 1;
}

void networkPage() {
  if (!adminAuth()) return;

  String p = pageStart("Network Settings");

  p += "<h1>Network Settings</h1>";
  p += "<p><a href='/admin'>Back to Admin</a></p>";

  p += "<div class='card'>";
  p += "<h2>Customize Your Store Network</h2>";

  p += "<form action='/save-network' method='POST'>";

  p += "<input type='hidden' name='token' value='";
  p += formToken;
  p += "'>";

  p += "<label>Wi-Fi Name</label>";
  p += "<input name='ssid' maxlength='32' required value='";
  p += htmlEscape(wifiName);
  p += "'>";

  p += "<label>Wi-Fi Password</label>";
  p += "<input name='password' type='text' minlength='8' ";
  p += "maxlength='63' required value='";
  p += htmlEscape(wifiPassword);
  p += "'>";

  p += "<label>Store IP Address</label>";
  p += "<input name='ip' required value='";
  p += htmlEscape(wifiIP);
  p += "'>";

  p += "<p><small>Example: 192.168.20.1</small></p>";

  p += "<p class='warn'>";
  p += "Changing network settings will restart the ESP32. ";
  p += "Reconnect your phone using the new Wi-Fi details. ";
  p += "The optional receiver must also be updated.";
  p += "</p>";

  p += "<button type='submit'>Save and Restart Network</button>";
  p += "</form></div>";

  p += "<div class='card'>";
  p += "<h2>Current Connection</h2>";
  p += "<p>Wi-Fi: ";
  p += htmlEscape(wifiName);
  p += "</p><p>Store address: http://";
  p += htmlEscape(wifiIP);
  p += "</p></div>";

  p += pageEnd();
  server.send(200, "text/html", p);
}

void saveNetwork() {
  if (!adminPost()) return;

  String ssid = server.arg("ssid");
  String pass = server.arg("password");
  String ip = server.arg("ip");

  if (ssid.length() < 1 || ssid.length() > 32 ||
      pass.length() < 8 || pass.length() > 63 ||
      !validIP(ip)) {
    server.send(400, "text/plain",
                "Invalid network settings");
    return;
  }

  bool ok1 = prefs.putString("ssid", ssid) == ssid.length();
  bool ok2 = prefs.putString("wpass", pass) == pass.length();
  bool ok3 = prefs.putString("ip", ip) == ip.length();

  if (!ok1 || !ok2 || !ok3) {
    server.send(500, "text/plain",
                "Could not save all network settings");
    return;
  }

  String p = pageStart("Network Updated");
  p += "<h1>Network Settings Saved</h1>";
  p += "<p>The ESP32 is restarting.</p>";
  p += "<p>Connect to Wi-Fi: <b>";
  p += htmlEscape(ssid);
  p += "</b></p>";
  p += "<p>New store address: http://";
  p += htmlEscape(ip);
  p += "</p>";
  p += pageEnd();

  server.sendHeader("Connection", "close");
  server.send(200, "text/html", p);
  server.client().flush();
  delay(1000);
  ESP.restart();
}

// ================= STOREFRONT =================

bool validProduct(int id) {
  return id >= 0 &&
         id < MAX_PRODUCTS &&
         data.products[id].enabled &&
         strlen(data.products[id].name) > 0;
}

void storefront() {
  String p = pageStart(data.storeName);

  p += "<h1>" + htmlEscape(data.storeName) + "</h1>";
  p += "<p>Browse our products below.</p>";

  bool found = false;

  for (int i = 0; i < MAX_PRODUCTS; i++) {
    if (!validProduct(i)) continue;

    Product &x = data.products[i];
    found = true;

    p += "<div class='card'>";
    p += "<h2>" + htmlEscape(x.name) + "</h2>";
    p += "<p>" + htmlEscape(x.description) + "</p>";
    p += "<h2>$" + htmlEscape(x.price) + "</h2>";

    p += "<a class='btn' href='/buy?id=";
    p += String(i);
    p += "'>Buy</a>";
    p += "</div>";
  }

  if (!found) p += "<p>No products available.</p>";

  p += pageEnd();
  server.send(200, "text/html", p);
}

void buyPage() {
  if (!server.hasArg("id")) {
    server.send(400, "text/plain", "Missing product");
    return;
  }

  int id = server.arg("id").toInt();

  if (!validProduct(id)) {
    server.send(404, "text/plain", "Product unavailable");
    return;
  }

  Product &x = data.products[id];

  String p = pageStart("Payment");

  p += "<h1>" + htmlEscape(x.name) + "</h1>";
  p += "<div class='card'>";
  p += "<h2>$" + htmlEscape(x.price) + "</h2>";
  p += "<p>" + htmlEscape(data.paymentInstructions) + "</p>";

  if (strlen(data.paymentURL) > 0) {
    p += "<p><a class='btn' href='";
    p += htmlEscape(data.paymentURL);
    p += "' target='_blank' rel='noopener'>";
    p += "Open payment link</a></p>";
  }

  p += "<p>After sending payment, submit your details.</p>";

  p += "<form action='/report' method='POST'>";
  p += "<input type='hidden' name='id' value='";
  p += String(id);
  p += "'>";

  p += "<input name='customer' maxlength='47' ";
  p += "placeholder='Your name' required>";

  p += "<input name='contact' maxlength='71' ";
  p += "placeholder='Phone or email' required>";

  p += "<button type='submit'>I've Sent My Payment</button>";
  p += "</form>";

  p += "<small>Payment must be verified by the seller.</small>";
  p += "</div>";

  p += pageEnd();
  server.send(200, "text/html", p);
}

// ================= ORDERS =================

int freeOrderSlot() {
  for (int i = 0; i < MAX_ORDERS; i++) {
    if (data.orders[i].status == 0) return i;
  }

  int oldest = -1;

  for (int i = 0; i < MAX_ORDERS; i++) {
    if (data.orders[i].status != 3) continue;

    if (oldest < 0 ||
        data.orders[i].id < data.orders[oldest].id) {
      oldest = i;
    }
  }

  return oldest;
}

void reportPayment() {
  if (!server.hasArg("id") ||
      !server.hasArg("customer") ||
      !server.hasArg("contact")) {
    server.send(400, "text/plain", "Missing information");
    return;
  }

  int id = server.arg("id").toInt();

  if (!validProduct(id)) {
    server.send(400, "text/plain", "Invalid product");
    return;
  }

  String name = server.arg("customer");
  String contact = server.arg("contact");

  name.trim();
  contact.trim();

  if (name.length() < 1 || name.length() > 47 ||
      contact.length() < 1 || contact.length() > 71) {
    server.send(400, "text/plain", "Invalid customer details");
    return;
  }

  int slot = freeOrderSlot();

  if (slot < 0) {
    server.send(503, "text/plain", "Order storage full");
    return;
  }

  Order oldOrder = data.orders[slot];
  uint32_t oldNextId = data.nextId;

  Order &o = data.orders[slot];
  memset(&o, 0, sizeof(o));

  o.id = data.nextId++;
  o.status = 1;

  copyText(o.product, sizeof(o.product),
           data.products[id].name);
  copyText(o.price, sizeof(o.price),
           data.products[id].price);
  copyText(o.customer, sizeof(o.customer), name);
  copyText(o.contact, sizeof(o.contact), contact);

  uint32_t savedId = o.id;

  if (!saveStore()) {
    o = oldOrder;
    data.nextId = oldNextId;
    server.send(500, "text/plain", "Could not save order");
    return;
  }

  String p = pageStart("Payment Reported");
  p += "<h1>Payment Report Received</h1>";
  p += "<p>Order #";
  p += String(savedId);
  p += "</p>";
  p += "<p>The seller will verify your payment.</p>";
  p += pageEnd();

  server.send(200, "text/html", p);
}

String orderJSON(const Order &o) {
  String s = "{";

  s += "\"id\":" + String(o.id) + ",";
  s += "\"status\":" + String(o.status) + ",";
  s += "\"product\":\"" + jsonEscape(o.product) + "\",";
  s += "\"price\":\"" + jsonEscape(o.price) + "\",";
  s += "\"customer\":\"" + jsonEscape(o.customer) + "\",";
  s += "\"contact\":\"" + jsonEscape(o.contact) + "\"}";

  return s;
}

void ordersAPI() {
  if (!adminAuth()) return;

  String result = "{\"orders\":[";
  bool first = true;

  for (int i = 0; i < MAX_ORDERS; i++) {
    if (!data.orders[i].status) continue;

    if (!first) result += ",";
    first = false;

    result += orderJSON(data.orders[i]);
  }

  result += "]}";

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", result);
}

// ================= ADMIN EDITOR =================

void adminPage() {
  if (!adminAuth()) return;

  String p = pageStart("Store Admin");

  p += "<h1>Store Admin</h1>";
  p += "<nav>";
  p += "<a href='/'>View Store</a>";
  p += "<a href='/monitor'>Live Orders</a>";
  p += "<a href='/network'>Network Settings</a>";
  p += "</nav>";

  p += "<div class='card'><h2>Store Settings</h2>";
  p += "<form action='/save-store' method='POST'>";

  p += "<input type='hidden' name='token' value='";
  p += formToken;
  p += "'>";

  p += "Store Name";
  p += "<input name='name' maxlength='63' value='";
  p += htmlEscape(data.storeName);
  p += "'>";

  p += "Payment Instructions";
  p += "<textarea name='instructions' maxlength='219' rows='4'>";
  p += htmlEscape(data.paymentInstructions);
  p += "</textarea>";

  p += "Payment URL";
  p += "<input name='url' maxlength='179' value='";
  p += htmlEscape(data.paymentURL);
  p += "'>";

  p += "<button type='submit'>Save Store Settings</button>";
  p += "</form></div>";

  for (int i = 0; i < MAX_PRODUCTS; i++) {
    Product &x = data.products[i];

    p += "<div class='card'><h2>Product Slot ";
    p += String(i + 1);
    p += "</h2>";

    p += "<form action='/save-product' method='POST'>";

    p += "<input type='hidden' name='token' value='";
    p += formToken;
    p += "'>";

    p += "<input type='hidden' name='id' value='";
    p += String(i);
    p += "'>";

    p += "Name";
    p += "<input name='name' maxlength='47' value='";
    p += htmlEscape(x.name);
    p += "'>";

    p += "Description";
    p += "<textarea name='description' maxlength='119' rows='3'>";
    p += htmlEscape(x.description);
    p += "</textarea>";

    p += "Price";
    p += "<input name='price' maxlength='15' value='";
    p += htmlEscape(x.price);
    p += "'>";

    p += "<label><input type='checkbox' name='enabled' ";
    p += "value='1' style='width:auto'";

    if (x.enabled) p += " checked";

    p += "> Available</label>";

    p += "<button type='submit'>Save Product</button>";
    p += "</form></div>";
  }

  p += pageEnd();
  server.send(200, "text/html", p);
}

void saveStoreSettings() {
  if (!adminPost()) return;

  String name = server.arg("name");
  String instructions = server.arg("instructions");
  String url = server.arg("url");

  name.trim();
  url.trim();

  if (name.length() == 0 || name.length() > 63 ||
      instructions.length() > 219 ||
      url.length() > 179 ||
      (url.length() > 0 && !url.startsWith("https://"))) {
    server.send(400, "text/plain", "Invalid settings");
    return;
  }

  char oldName[64];
  char oldInstructions[220];
  char oldURL[180];

  memcpy(oldName, data.storeName, sizeof(oldName));
  memcpy(oldInstructions, data.paymentInstructions,
         sizeof(oldInstructions));
  memcpy(oldURL, data.paymentURL, sizeof(oldURL));

  copyText(data.storeName, sizeof(data.storeName), name);
  copyText(data.paymentInstructions,
           sizeof(data.paymentInstructions), instructions);
  copyText(data.paymentURL, sizeof(data.paymentURL), url);

  if (!saveStore()) {
    memcpy(data.storeName, oldName, sizeof(oldName));
    memcpy(data.paymentInstructions, oldInstructions,
           sizeof(oldInstructions));
    memcpy(data.paymentURL, oldURL, sizeof(oldURL));
    server.send(500, "text/plain", "Save failed");
    return;
  }

  redirectTo("/admin");
}

void saveProduct() {
  if (!adminPost()) return;

  if (!server.hasArg("id")) {
    server.send(400, "text/plain", "Missing product slot");
    return;
  }

  int id = server.arg("id").toInt();

  if (id < 0 || id >= MAX_PRODUCTS) {
    server.send(400, "text/plain", "Invalid slot");
    return;
  }

  String name = server.arg("name");
  String description = server.arg("description");
  String price = server.arg("price");

  name.trim();
  price.trim();

  if (name.length() > 47 ||
      description.length() > 119 ||
      price.length() > 15) {
    server.send(400, "text/plain", "Field too long");
    return;
  }

  bool enabled = server.hasArg("enabled");

  if (enabled && (name.length() == 0 || price.length() == 0)) {
    server.send(400, "text/plain",
                "Available products need name and price");
    return;
  }

  int dots = 0;
  int digits = 0;

  for (unsigned int i = 0; i < price.length(); i++) {
    char c = price.charAt(i);

    if (c == '.') {
      dots++;
    } else if (c >= '0' && c <= '9') {
      digits++;
    } else {
      server.send(400, "text/plain", "Invalid price");
      return;
    }
  }

  if (enabled && (dots > 1 || digits == 0)) {
    server.send(400, "text/plain", "Invalid price");
    return;
  }

  Product previous = data.products[id];
  Product &x = data.products[id];

  copyText(x.name, sizeof(x.name), name);
  copyText(x.description, sizeof(x.description), description);
  copyText(x.price, sizeof(x.price), price);
  x.enabled = enabled ? 1 : 0;

  if (!saveStore()) {
    x = previous;
    server.send(500, "text/plain", "Save failed");
    return;
  }

  redirectTo("/admin");
}

// ================= LIVE MONITOR =================

void monitorPage() {
  if (!adminAuth()) return;

  String p = pageStart("Live Orders");

  p += R"HTML(
<h1>Live Orders</h1>
<p><a href="/admin">Back to Admin</a></p>
<p>Keep this page open for local order alerts.</p>

<button onclick="enableSound()">Enable Alert Sound</button>

<p id="connection">Connecting...</p>
<div id="orders"></div>

<script>
let previous = null;
let sound = false;
let audio = null;

function enableSound() {
  audio = new (window.AudioContext ||
               window.webkitAudioContext)();
  audio.resume();
  sound = true;
}

function beep() {
  if (!sound || !audio) return;

  const oscillator = audio.createOscillator();
  const gain = audio.createGain();

  oscillator.frequency.value = 850;
  gain.gain.value = 0.12;

  oscillator.connect(gain);
  gain.connect(audio.destination);

  oscillator.start();
  oscillator.stop(audio.currentTime + 0.2);
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&':'&amp;',
    '<':'&lt;',
    '>':'&gt;',
    '"':'&quot;',
    "'":'&#39;'
  })[c]);
}

async function refresh() {
  try {
    const response = await fetch('/api/orders',
      {cache:'no-store'});

    if (!response.ok) throw Error('Not connected');

    const data = await response.json();

    document.getElementById('connection').textContent =
      'Connected to local store';

    const pending = data.orders.filter(o => o.status === 1);

    const ids = pending.map(o => o.id)
      .sort((a,b) => a-b).join(',');

    if (previous !== null &&
        ids !== previous &&
        pending.length) {
      beep();
    }

    previous = ids;

    const labels = [
      '',
      'Payment reported',
      'Acknowledged',
      'Payment verified'
    ];

    document.getElementById('orders').innerHTML =
      data.orders.slice()
      .sort((a,b) => b.id-a.id)
      .map(o => `
        <div class="card">
          <h2>Order #${o.id}</h2>
          <p>${esc(o.product)} | $${esc(o.price)}</p>
          <p>${esc(o.customer)} | ${esc(o.contact)}</p>
          <p class="warn">${labels[o.status] || 'Unknown'}</p>

          ${o.status === 1 ? `
            <form method="POST" action="/order-action">
              <input type="hidden" name="token"
                     value="__TOKEN__">
              <input type="hidden" name="id"
                     value="${o.id}">
              <button name="action" value="seen">
                Acknowledge
              </button>
            </form>` : ''}

          ${o.status !== 3 ? `
            <form method="POST" action="/order-action">
              <input type="hidden" name="token"
                     value="__TOKEN__">
              <input type="hidden" name="id"
                     value="${o.id}">
              <button name="action" value="verified">
                Mark Payment Verified
              </button>
            </form>` : ''}
        </div>
      `).join('') || '<p>No orders yet.</p>';

  } catch(e) {
    document.getElementById('connection').textContent =
      'Disconnected. Reconnecting...';
  }
}

setInterval(refresh, 2000);
refresh();
</script>
)HTML";

  p.replace("__TOKEN__", formToken);
  p += pageEnd();

  server.send(200, "text/html", p);
}

void orderAction() {
  if (!adminPost()) return;

  if (!server.hasArg("id")) {
    server.send(400, "text/plain", "Missing order");
    return;
  }

  uint32_t id = strtoul(
    server.arg("id").c_str(), nullptr, 10);

  String action = server.arg("action");

  for (int i = 0; i < MAX_ORDERS; i++) {
    Order &o = data.orders[i];

    if (o.id != id || o.status == 0) continue;

    uint8_t oldStatus = o.status;

    if (action == "seen" && o.status == 1) {
      o.status = 2;
    } else if (action == "verified") {
      o.status = 3;
    } else {
      server.send(400, "text/plain", "Invalid action");
      return;
    }

    if (!saveStore()) {
      o.status = oldStatus;
      server.send(500, "text/plain", "Save failed");
      return;
    }

    redirectTo("/monitor");
    return;
  }

  server.send(404, "text/plain", "Order not found");
}

// ================= RECEIVER API =================

void receiverPending() {
  if (!receiverAuth()) return;

  int slot = -1;

  for (int i = 0; i < MAX_ORDERS; i++) {
    if (data.orders[i].status != 1) continue;

    if (slot < 0 ||
        data.orders[i].id < data.orders[slot].id) {
      slot = i;
    }
  }

  if (slot < 0) {
    server.send(200, "application/json",
                "{\"pending\":false}");
  } else {
    server.send(200, "application/json",
      "{\"pending\":true,\"order\":" +
      orderJSON(data.orders[slot]) + "}");
  }
}

void receiverAck() {
  if (!receiverAuth()) return;

  if (!server.hasArg("id")) {
    server.send(400, "text/plain", "Missing order ID");
    return;
  }

  uint32_t id = strtoul(
    server.arg("id").c_str(), nullptr, 10);

  for (int i = 0; i < MAX_ORDERS; i++) {
    Order &o = data.orders[i];

    if (o.id != id || o.status == 0) continue;

    if (o.status == 1) {
      o.status = 2;

      if (!saveStore()) {
        o.status = 1;
        server.send(500, "text/plain", "Save failed");
        return;
      }
    }

    server.send(200, "text/plain", "ACK_OK");
    return;
  }

  server.send(404, "text/plain", "Order not found");
}

// ================= SETUP =================

void setup() {
  Serial.begin(115200);

  prefs.begin("claystore", false);

  memset(&data, 0, sizeof(data));

  if (prefs.getBytesLength("store") == sizeof(data)) {
    prefs.getBytes("store", &data, sizeof(data));
  }

  if (data.magic != STORE_MAGIC) {
    defaults();
  }

  loadNetwork();

  formToken = String(esp_random(), HEX) +
              String(esp_random(), HEX);

  WiFi.mode(WIFI_AP);

  IPAddress localIP;
  localIP.fromString(wifiIP);

  IPAddress subnet(255, 255, 255, 0);

  if (!WiFi.softAPConfig(localIP, localIP, subnet)) {
    Serial.println("AP IP configuration failed");
  }

  if (!WiFi.softAP(wifiName, wifiPassword)) {
    Serial.println("Wi-Fi access point failed");
  }

  const char* headers[] = {"X-Receiver-Key"};
  server.collectHeaders(headers, 1);

  server.on("/", HTTP_GET, storefront);
  server.on("/buy", HTTP_GET, buyPage);
  server.on("/report", HTTP_POST, reportPayment);

  server.on("/admin", HTTP_GET, adminPage);
  server.on("/save-store", HTTP_POST, saveStoreSettings);
  server.on("/save-product", HTTP_POST, saveProduct);

  server.on("/network", HTTP_GET, networkPage);
  server.on("/save-network", HTTP_POST, saveNetwork);

  server.on("/monitor", HTTP_GET, monitorPage);
  server.on("/api/orders", HTTP_GET, ordersAPI);
  server.on("/order-action", HTTP_POST, orderAction);

  server.on("/api/pending", HTTP_GET, receiverPending);
  server.on("/api/ack", HTTP_POST, receiverAck);

  server.onNotFound([]() {
    server.send(404, "text/plain", "Page not found");
  });

  server.begin();

  Serial.println();
  Serial.println("Storefront started");
  Serial.print("Wi-Fi: ");
  Serial.println(wifiName);
  Serial.print("Store: http://");
  Serial.println(WiFi.softAPIP());
  Serial.print("Admin: http://");
  Serial.print(WiFi.softAPIP());
  Serial.println("/admin");
}

void loop() {
  server.handleClient();
  delay(2);
}
