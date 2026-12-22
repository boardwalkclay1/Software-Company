
#include <Arduino.h>
#include <WiFi.h>
#include <WebServer.h>
#include <Preferences.h>

#define MAX_PRODUCTS 6
#define MAX_ORDERS 20

const char* AP_NAME = "CLAYS-GADGET-SHOP";
const char* AP_PASSWORD = "ClayStore2026";

const char* ADMIN_USER = "clay";
const char* ADMIN_PASSWORD = "ChangeThisAdminPassword!";

const char* RECEIVER_KEY = "ChangeThisReceiverKey4827";

WebServer server(80);
Preferences prefs;

struct Product {
  char name[48];
  char description[120];
  char price[16];
  bool enabled;
};

struct Order {
  uint32_t id;
  uint8_t status; // 0 empty, 1 reported, 2 seen, 3 verified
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
const uint32_t MAGIC = 0xC1A72027;

String formToken;

void copyText(char* dest, size_t size, String value) {
  value.trim();
  value.toCharArray(dest, size);
}

String html(String s) {
  s.replace("&", "&amp;");
  s.replace("<", "&lt;");
  s.replace(">", "&gt;");
  s.replace("\"", "&quot;");
  s.replace("'", "&#39;");
  return s;
}

String jsonText(String s) {
  s.replace("\\", "\\\\");
  s.replace("\"", "\\\"");
  s.replace("\n", "\\n");
  s.replace("\r", "\\r");
  return s;
}

bool saveData() {
  return prefs.putBytes("store", &data, sizeof(data))
         == sizeof(data);
}

void defaults() {
  memset(&data, 0, sizeof(data));

  data.magic = MAGIC;
  data.nextId = 1;

  copyText(data.storeName, sizeof(data.storeName),
           "Clay's Gadget Shop");

  copyText(data.paymentInstructions,
           sizeof(data.paymentInstructions),
           "Send your payment using the instructions "
           "provided by the seller. Return here afterward.");

  copyText(data.products[0].name,
           sizeof(data.products[0].name),
           "Wooden Skate Radio");

  copyText(data.products[0].description,
           sizeof(data.products[0].description),
           "Handmade ESP-powered wooden radio.");

  copyText(data.products[0].price,
           sizeof(data.products[0].price), "75.00");

  data.products[0].enabled = true;
  saveData();
}

bool adminAuth() {
  if (!server.authenticate(ADMIN_USER, ADMIN_PASSWORD)) {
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

String pageStart(String title) {
  String p = "<!DOCTYPE html><html><head>";
  p += "<meta name='viewport' "
       "content='width=device-width,initial-scale=1'>";
  p += "<meta charset='utf-8'>";
  p += "<title>" + html(title) + "</title>";
  p += R"HTML(
<style>
*{box-sizing:border-box}
body{font-family:Arial,sans-serif;background:#101820;
color:#fff;margin:0;padding:18px}
main{max-width:760px;margin:auto}
h1,h2{margin-top:12px}
.card{background:#243443;padding:18px;border-radius:15px;
margin:14px 0}
input,textarea,button{font:inherit;padding:12px;
border-radius:9px;border:0;margin:6px 0}
input,textarea{width:100%;background:#fff;color:#111}
button,.btn{display:inline-block;background:#14b88c;color:#fff;
font-weight:bold;padding:12px 17px;border-radius:9px;
text-decoration:none;cursor:pointer}
.secondary{background:#40566c}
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

void redirectTo(const char* url) {
  server.sendHeader("Location", url);
  server.send(303, "text/plain", "");
}

void storefront() {
  String p = pageStart(data.storeName);
  p += "<h1>" + html(data.storeName) + "</h1>";
  p += "<p>Explore our products below.</p>";

  bool found = false;

  for (int i = 0; i < MAX_PRODUCTS; i++) {
    Product &x = data.products[i];
    if (!x.enabled || strlen(x.name) == 0) continue;

    found = true;
    p += "<div class='card'><h2>" + html(x.name) + "</h2>";
    p += "<p>" + html(x.description) + "</p>";
    p += "<h2>$" + html(x.price) + "</h2>";
    p += "/buy?id=" + String(i);
    p += "Buy</a></div>";
  }

  if (!found) p += "<p>No products available.</p>";

  p += pageEnd();
  server.send(200, "text/html", p);
}

void buyPage() {
  int id = server.arg("id").toInt();

  if (id < 0 || id >= MAX_PRODUCTS ||
      !data.products[id].enabled ||
      strlen(data.products[id].name) == 0) {
    server.send(404, "text/plain", "Product unavailable");
    return;
  }

  Product &x = data.products[id];

  String p = pageStart("Payment");
  p += "<h1>" + html(x.name) + "</h1>";
  p += "<div class='card'><h2>$" + html(x.price) + "</h2>";
  p += "<p>" + html(data.paymentInstructions) + "</p>";

  if (strlen(data.paymentURL) > 0) {
    p += "<p> +
         "' target='_blank' rel='noopener'>Open payment link</a></p>";
  }

  p += "<p>After sending your payment, return here and "
       "submit your information.</p>";

  p += "/report";
  p += "<input type='hidden' name='id' value='" +
       String(id) + "'>";
  p += "<input name='customer' maxlength='47' "
       "placeholder='Your name' required>";
  p += "<input name='contact' maxlength='71' "
       "placeholder='Phone or email' required>";
  p += "<button type='submit'>I've Sent My Payment</button>";
  p += "</form><small>This reports payment to the seller. "
       "It does not verify payment.</small></div>";
  p += pageEnd();

  server.send(200, "text/html", p);
}

int freeOrderSlot() {
  for (int i = 0; i < MAX_ORDERS; i++) {
    if (data.orders[i].status == 0) return i;
  }

  int oldest = -1;

  for (int i = 0; i < MAX_ORDERS; i++) {
    if (data.orders[i].status != 3) continue;
    if (oldest < 0 ||
        data.orders[i].id < data.orders[oldest].id)
      oldest = i;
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

  if (id < 0 || id >= MAX_PRODUCTS ||
      !data.products[id].enabled ||
      strlen(data.products[id].name) == 0) {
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
    server.send(503, "text/plain",
                "Order storage full. Contact seller.");
    return;
  }

  StoreData previous = data;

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

  if (!saveData()) {
    data = previous;
    server.send(500, "text/plain",
                "Could not save order");
    return;
  }

  String p = pageStart("Order reported");
  p += "<h1>Payment report received</h1>";
  p += "<p>Order #" + String(savedId) + "</p>";
  p += "<p>The seller will verify the payment.</p>";
  p += pageEnd();

  server.send(200, "text/html", p);
}

void adminPage() {
  if (!adminAuth()) return;

  String p = pageStart("Store Admin");
  p += "<h1>Store Admin</h1>";
  p += "<nav>/View store</a>";
  p += "/monitorLive orders</a></nav>";

  p += "<div class='card'><h2>Store settings</h2>";
  p += "/save-store";
  p += "<input type='hidden' name='token' value='" +
       formToken + "'>";
  p += "Store name<input name='name' maxlength='63' value='" +
       html(data.storeName) + "'>";
  p += "Payment instructions<textarea name='instructions' "
       "maxlength='219' rows='4'>" +
       html(data.paymentInstructions) + "</textarea>";
  p += "Payment URL (optional)<input name='url' "
       "maxlength='179' value='" + html(data.paymentURL) + "'>";
  p += "<button>Save store settings</button></form></div>";

  for (int i = 0; i < MAX_PRODUCTS; i++) {
    Product &x = data.products[i];

    p += "<div class='card'><h2>Product slot " +
         String(i + 1) + "</h2>";
    p += "/save-product";
    p += "<input type='hidden' name='token' value='" +
         formToken + "'>";
    p += "<input type='hidden' name='id' value='" +
         String(i) + "'>";
    p += "Name<input name='name' maxlength='47' value='" +
         html(x.name) + "'>";
    p += "Description<textarea name='description' "
         "maxlength='119' rows='3'>" +
         html(x.description) + "</textarea>";
    p += "Price<input name='price' maxlength='15' value='" +
         html(x.price) + "'>";
    p += "<label><input type='checkbox' name='enabled' "
         "value='1' style='width:auto'";
    if (x.enabled) p += " checked";
    p += "> Available</label>";
    p += "<button>Save product</button></form></div>";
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
      (url.length() > 0 &&
       !url.startsWith("https://"))) {
    server.send(400, "text/plain", "Invalid settings");
    return;
  }

  StoreData previous = data;

  copyText(data.storeName, sizeof(data.storeName), name);
  copyText(data.paymentInstructions,
           sizeof(data.paymentInstructions), instructions);
  copyText(data.paymentURL, sizeof(data.paymentURL), url);

  if (!saveData()) {
    data = previous;
    server.send(500, "text/plain", "Save failed");
    return;
  }

  redirectTo("/admin");
}

void saveProduct() {
  if (!adminPost()) return;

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

  if (enabled &&
      (name.length() == 0 || price.length() == 0)) {
    server.send(400, "text/plain",
                "Available products need a name and price");
    return;
  }

  for (unsigned int i = 0; i < price.length(); i++) {
    char c = price.charAt(i);
    if (!((c >= '0' && c <= '9') || c == '.')) {
      server.send(400, "text/plain", "Invalid price");
      return;
    }
  }

  StoreData previous = data;
  Product &x = data.products[id];

  copyText(x.name, sizeof(x.name), name);
  copyText(x.description, sizeof(x.description), description);
  copyText(x.price, sizeof(x.price), price);
  x.enabled = enabled;

  if (!saveData()) {
    data = previous;
    server.send(500, "text/plain", "Save failed");
    return;
  }

  redirectTo("/admin");
}

String orderJSON(const Order &o) {
  String s = "{";
  s += "\"id\":" + String(o.id) + ",";
  s += "\"status\":" + String(o.status) + ",";
  s += "\"product\":\"" + jsonText(o.product) + "\",";
  s += "\"price\":\"" + jsonText(o.price) + "\",";
  s += "\"customer\":\"" + jsonText(o.customer) + "\",";
  s += "\"contact\":\"" + jsonText(o.contact) + "\"}";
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
  server.send(200, "application/json", result);
}

void monitorPage() {
  if (!adminAuth()) return;

  String p = pageStart("Live Orders");

  p += R"HTML(
<h1>Live Orders</h1>
<p>Keep this page open for local order monitoring.</p>
<button onclick="enableSound()">Enable alert sound</button>
<p id="connection">Connecting...</p>
<div id="orders"></div>
<script>
let previous = null;
let sound = false;
let audio = null;

function enableSound(){
  audio = new (window.AudioContext ||
               window.webkitAudioContext)();
  audio.resume();
  sound = true;
}

function beep(){
  if(!sound || !audio)return;
  const oscillator=audio.createOscillator();
  const gain=audio.createGain();
  oscillator.frequency.value=850;
  gain.gain.value=.12;
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime+.2);
}

function esc(s){
  return String(s).replace(/[&<>"']/g,c=>({
    '&':'&amp;','<':'&lt;','>':'&gt;',
    '"':'&quot;',"'":'&#39;'
  })[c]);
}

async function refresh(){
  try{
    const response=await fetch('/api/orders',
      {cache:'no-store'});
    if(!response.ok)throw Error('Not connected');
    const data=await response.json();
    document.getElementById('connection').textContent=
      'Connected to local store';

    const pending=data.orders.filter(o=>o.status===1);
    const ids=pending.map(o=>o.id).sort((a,b)=>a-b).join(',');

    if(previous!==null && ids!==previous && pending.length)
      beep();

    previous=ids;

    const labels=['','Payment reported','Acknowledged',
                  'Payment verified'];
    document.getElementById('orders').innerHTML=
      data.orders.slice().sort((a,b)=>b.id-a.id).map(o=>
        `<div class="card">
        <h2>Order #${o.id}</h2>
        <p>${esc(o.product)} | $${esc(o.price)}</p>
        <p>${esc(o.customer)} | ${esc(o.contact)}</p>
        <p class="warn">${labels[o.status]||'Unknown'}</p>
        ${o.status===1 ?
          `<form method="POST" action="/order-action">
          <input type="hidden" name="token" value="__TOKEN__">
          <input type="hidden" name="id" value="${o.id}">
          <button name="action" value="seen">Acknowledge</button>
          </form>` : ''}
        ${o.status!==3 ?
          `<form method="POST" action="/order-action">
          <input type="hidden" name="token" value="__TOKEN__">
          <input type="hidden" name="id" value="${o.id}">
          <button name="action" value="verified">
          Mark payment verified</button></form>` : ''}
        </div>`).join('') || '<p>No orders yet.</p>';
  }catch(e){
    document.getElementById('connection').textContent=
      'Disconnected. Reconnecting...';
  }
}
setInterval(refresh,2000);
refresh();
</script>
)HTML";

  p.replace("__TOKEN__", formToken);
  p += pageEnd();

  server.send(200, "text/html", p);
}

void orderAction() {
  if (!adminPost()) return;

  uint32_t id = strtoul(server.arg("id").c_str(), nullptr, 10);
  String action = server.arg("action");

  for (int i = 0; i < MAX_ORDERS; i++) {
    Order &o = data.orders[i];
    if (o.id != id || o.status == 0) continue;

    uint8_t old = o.status;

    if (action == "seen" && o.status == 1)
      o.status = 2;
    else if (action == "verified")
      o.status = 3;
    else {
      server.send(400, "text/plain", "Invalid action");
      return;
    }

    if (!saveData()) {
      o.status = old;
      server.send(500, "text/plain", "Save failed");
      return;
    }

    redirectTo("/monitor");
    return;
  }

  server.send(404, "text/plain", "Order not found");
}

void receiverPending() {
  if (!receiverAuth()) return;

  int slot = -1;

  for (int i = 0; i < MAX_ORDERS; i++) {
    if (data.orders[i].status != 1) continue;
    if (slot < 0 ||
        data.orders[i].id < data.orders[slot].id)
      slot = i;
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

  uint32_t id = strtoul(server.arg("id").c_str(), nullptr, 10);

  for (int i = 0; i < MAX_ORDERS; i++) {
    Order &o = data.orders[i];

    if (o.id != id || o.status == 0) continue;

    if (o.status == 1) {
      o.status = 2;
      if (!saveData()) {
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

void setup() {
  Serial.begin(115200);

  prefs.begin("claystore", false);
  memset(&data, 0, sizeof(data));

  if (prefs.getBytesLength("store") == sizeof(data))
    prefs.getBytes("store", &data, sizeof(data));

  if (data.magic != MAGIC) defaults();

  formToken = String(esp_random(), HEX) +
              String(esp_random(), HEX);

  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_NAME, AP_PASSWORD);

  const char* headers[] = {"X-Receiver-Key"};
  server.collectHeaders(headers, 1);

  server.on("/", HTTP_GET, storefront);
  server.on("/buy", HTTP_GET, buyPage);
  server.on("/report", HTTP_POST, reportPayment);

  server.on("/admin", HTTP_GET, adminPage);
  server.on("/save-store", HTTP_POST, saveStoreSettings);
  server.on("/save-product", HTTP_POST, saveProduct);

  server.on("/monitor", HTTP_GET, monitorPage);
  server.on("/api/orders", HTTP_GET, ordersAPI);
  server.on("/order-action", HTTP_POST, orderAction);

  server.on("/api/pending", HTTP_GET, receiverPending);
  server.on("/api/ack", HTTP_POST, receiverAck);

  server.onNotFound({
    server.send(404, "text/plain", "Page not found");
  });

  server.begin();

  Serial.println("Store: http://192.168.4.1");
  Serial.println("Admin: http://192.168.4.1/admin");
  Serial.println("Monitor: http://192.168.4.1/monitor");
}

void loop() {
  server.handleClient();
  delay(2);
}
