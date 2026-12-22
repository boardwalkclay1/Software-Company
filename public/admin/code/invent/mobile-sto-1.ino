
#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <LittleFS.h>

// =======================================
// CLAY'S MOBILE STORE - NODEMCU ESP8266
// =======================================
// Change these passwords before uploading.
const char* WIFI_NAME = "Clays-Mobile-Store";
const char* WIFI_PASS = "ChangeThisWiFi123";
const char* ADMIN_USER = "clay";
const char* ADMIN_PASS = "ChangeThisAdmin456";

ESP8266WebServer server(80);

const int MAX_PRODUCTS = 12;
const size_t MAX_IMAGE = 45000;
const int MAX_ORDERS = 40;

struct Product {
  int id;
  String name;
  String description;
  long cents;
};

Product products[MAX_PRODUCTS];
int productCount = 0;
int nextProductId = 1;
int nextOrderId = 1;

File uploadFile;
bool uploadFailed = false;
size_t uploadBytes = 0;
String uploadPath;

// =======================================
// UTILITIES
// =======================================

String clean(String s, int limit = 100) {
  s.replace("\r", " ");
  s.replace("\n", " ");
  s.replace("|", " ");
  s.replace("<", " ");
  s.replace(">", " ");
  s.trim();
  if (s.length() > (unsigned)limit)
    s = s.substring(0, limit);
  return s;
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
  String out = "\"";
  for (unsigned i = 0; i < s.length(); i++) {
    char c = s[i];
    if (c == '"' || c == '\\') {
      out += '\\';
      out += c;
    } else if (c == '\n') {
      out += "\\n";
    } else if ((unsigned char)c >= 32) {
      out += c;
    }
  }
  return out + "\"";
}

String money(long cents) {
  char buf[24];
  snprintf(buf, sizeof(buf), "$%ld.%02ld",
           cents / 100, labs(cents % 100));
  return String(buf);
}

long parsePrice(String s) {
  s.trim();
  if (!s.length()) return -1;
  int dot = s.indexOf('.');
  String whole = dot < 0 ? s : s.substring(0, dot);
  String fraction = dot < 0 ? "" : s.substring(dot + 1);

  if (!whole.length() || whole.length() > 6 ||
      fraction.length() > 2) return -1;

  for (unsigned i = 0; i < whole.length(); i++)
    if (!isDigit(whole[i])) return -1;

  for (unsigned i = 0; i < fraction.length(); i++)
    if (!isDigit(fraction[i])) return -1;

  while (fraction.length() < 2) fraction += "0";

  return whole.toInt() * 100L + fraction.toInt();
}

Product* findProduct(int id) {
  for (int i = 0; i < productCount; i++)
    if (products[i].id == id) return &products[i];
  return nullptr;
}

bool admin() {
  if (server.authenticate(ADMIN_USER, ADMIN_PASS))
    return true;
  server.requestAuthentication();
  return false;
}

void redirectTo(String path) {
  server.sendHeader("Location", path);
  server.send(303, "text/plain", "Redirecting");
}

// =======================================
// PERSISTENT PRODUCT STORAGE
// =======================================

void saveProducts() {
  File f = LittleFS.open("/products.tmp", "w");
  if (!f) return;

  for (int i = 0; i < productCount; i++) {
    Product &p = products[i];
    f.printf("%d|%ld|%s|%s\n",
      p.id, p.cents,
      p.name.c_str(), p.description.c_str());
  }
  f.close();

  LittleFS.remove("/products.txt");
  LittleFS.rename("/products.tmp", "/products.txt");
}

void loadProducts() {
  productCount = 0;
  File f = LittleFS.open("/products.txt", "r");
  if (!f) return;

  while (f.available() && productCount < MAX_PRODUCTS) {
    String line = f.readStringUntil('\n');
    int a = line.indexOf('|');
    int b = line.indexOf('|', a + 1);
    int c = line.indexOf('|', b + 1);

    if (a < 0 || b < 0 || c < 0) continue;

    Product &p = products[productCount];
    p.id = line.substring(0, a).toInt();
    p.cents = line.substring(a + 1, b).toInt();
    p.name = line.substring(b + 1, c);
    p.description = line.substring(c + 1);
    p.description.trim();

    if (p.id < 1 || p.cents < 0) continue;
    if (p.id >= nextProductId) nextProductId = p.id + 1;
    productCount++;
  }
  f.close();
}

// =======================================
// ORDER STORAGE
// =======================================

int orderCount() {
  File f = LittleFS.open("/orders.txt", "r");
  if (!f) return 0;
  int n = 0;
  while (f.available()) {
    f.readStringUntil('\n');
    n++;
  }
  f.close();
  return n;
}

void loadOrderNumber() {
  File f = LittleFS.open("/orders.txt", "r");
  if (!f) return;

  while (f.available()) {
    String line = f.readStringUntil('\n');
    int id = line.substring(0, line.indexOf('|')).toInt();
    if (id >= nextOrderId) nextOrderId = id + 1;
  }
  f.close();
}

// =======================================
// PAGE DESIGN
// =======================================

const char PAGE_HEAD[] PROGMEM = R"HTML(
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport"
 content="width=device-width,initial-scale=1">
<title>Clay's Mobile Store</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#0d1421;color:#f5f7fb;
font:15px Arial,sans-serif}
header{background:#172438;padding:20px;text-align:center;
border-bottom:2px solid #18d5a1}
h1{margin:0;font-size:25px}
h2{font-size:20px}
small,.muted{color:#9ba9bc}
main{max-width:760px;margin:auto;padding:16px}
.card{background:#1a293d;border:1px solid #34465d;
border-radius:15px;padding:17px;margin-bottom:15px}
.grid{display:grid;grid-template-columns:
repeat(auto-fit,minmax(160px,1fr));gap:12px}
button,.btn{display:inline-block;background:#18d5a1;
color:#061b16;border:0;border-radius:9px;
padding:12px 16px;font-weight:bold;cursor:pointer;
text-decoration:none;margin:3px 0}
.secondary{background:#34465d;color:white}
.danger{background:#ff7474;color:#241010}
input,textarea,select{width:100%;padding:12px;
margin:7px 0 13px;background:#101c2d;
border:1px solid #52647a;border-radius:9px;
color:white;font:inherit}
label{display:block;font-weight:bold}
img.product{width:100%;height:140px;
object-fit:cover;border-radius:9px;background:#26364a}
img.qr{max-width:220px;width:100%;background:white;
padding:10px;border-radius:9px}
.price{color:#18d5a1;font-size:21px;font-weight:bold}
.row{display:flex;justify-content:space-between;
align-items:center;gap:10px;margin:10px 0}
nav{display:flex;gap:10px;justify-content:center;margin-top:12px}
nav a{color:#18d5a1}
hr{border:0;border-top:1px solid #405068;margin:18px 0}
.hidden{display:none}
.notice{background:#304259;padding:12px;border-radius:9px}
</style>
</head>
<body>
<header>
<h1>CLAY'S MOBILE STORE</h1>
<p class="muted">Shop local. Pay directly.</p>
<nav>/Store</a>/adminAdmin</a></nav>
</header>
<main>
)HTML";

const char PAGE_FOOT[] PROGMEM = R"HTML(
</main></body></html>
)HTML";

void beginPage() {
  server.setContentLength(CONTENT_LENGTH_UNKNOWN);
  server.send(200, "text/html", "");
  server.sendContent_P(PAGE_HEAD);
}

void endPage() {
  server.sendContent_P(PAGE_FOOT);
  server.sendContent("");
}

// =======================================
// CUSTOMER STOREFRONT
// =======================================

const char STORE_SCRIPT[] PROGMEM = R"HTML(
<script>
let cart={};

function add(id){
  cart[id]=(cart[id]||0)+1;
  renderCart();
}

function removeOne(id){
  if(cart[id]){
    cart[id]--;
    if(!cart[id])delete cart[id];
  }
  renderCart();
}

function renderCart(){
  const box=document.getElementById('cart');
  box.innerHTML='';
  let total=0;
  let count=0;

  for(const [id,qty] of Object.entries(cart)){
    const p=products.find(x=>x.id===Number(id));
    if(!p)continue;
    total+=p.cents*qty;
    count+=qty;

    const row=document.createElement('div');
    row.className='row';

    const name=document.createElement('span');
    name.textContent=p.name+' x '+qty;

    const minus=document.createElement('button');
    minus.className='secondary';
    minus.textContent='−';
    minus.onclick=()=>removeOne(id);

    row.append(name,minus);
    box.appendChild(row);
  }

  document.getElementById('total').textContent=
    '$'+(total/100).toFixed(2);
  document.getElementById('checkout').disabled=!count;
}

async function checkout(){
  const items=Object.entries(cart)
    .map(([id,q])=>id+':'+q).join(',');

  const data=new URLSearchParams();
  data.set('items',items);
  data.set('customer',
    document.getElementById('customer').value);

  try{
    const response=await fetch('/order',{
      method:'POST',
      body:data
    });
    const result=await response.json();

    if(!response.ok){
      alert(result.error||'Order failed');
      return;
    }

    cart={};
    renderCart();
    document.getElementById('receipt').textContent=
      'Order #'+result.id+
      ' placed. Total: $'+
      (result.total/100).toFixed(2)+
      '. Pay using the QR below. '+
      'Your order is pending payment verification.';
    document.getElementById('payment').scrollIntoView();
  }catch(e){
    alert('Could not submit order.');
  }
}
</script>
)HTML";

void storePage() {
  beginPage();

  server.sendContent(
    "<h2>Available Products</h2><div class='grid'>");

  for (int i = 0; i < productCount; i++) {
    Product &p = products[i];

    String s = "<div class='card'>";
    s += " + "' onerror=\"this.style.display='none'\">";
    s += "<h3>" + htmlEscape(p.name) + "</h3>";
    s += "<p>" + htmlEscape(p.description) + "</p>";
    s += "<p class='price'>" + money(p.cents) + "</p>";
    s += "<button onclick='add(" + String(p.id) +
         ")'>Add to cart</button></div>";
    server.sendContent(s);
  }

  if (!productCount)
    server.sendContent("<p>No products available yet.</p>");

  server.sendContent("</div>");

  server.sendContent(R"HTML(
<section class="card">
<h2>Your Cart</h2>
<div id="cart"></div>
<div class="row"><strong>Total</strong>
<strong class="price" id="total">$0.00</strong></div>
<label>Your name (optional)</label>
<input id="customer" maxlength="40" placeholder="Customer name">
<button id="checkout" onclick="checkout()" disabled>
Place Order
</button>
<p id="receipt" class="notice"></p>
</section>
<section class="card" id="payment">
<h2>Payment Methods</h2>
<p>After placing your order, pay the displayed total.
Include your order number in the payment note if possible.</p>
)HTML");

  if (LittleFS.exists("/zelle.jpg")) {
    server.sendContent(
      "<h3>Zelle</h3>/qr/zelle");
  }
  if (LittleFS.exists("/cashapp.jpg")) {
    server.sendContent(
      "<h3>Cash App</h3>/qr/cashapp");
  }
  if (LittleFS.exists("/other.jpg")) {
    server.sendContent(
      "<h3>Other Payment</h3>/qr/other");
  }

  server.sendContent(
    "<p class='muted'>Payment is verified by the seller. "
    "Placing an order does not confirm payment.</p></section>");

  String json = "<script>const products=[";
  for (int i = 0; i < productCount; i++) {
    if (i) json += ",";
    json += "{\"id\":" + String(products[i].id);
    json += ",\"name\":" + jsonEscape(products[i].name);
    json += ",\"cents\":" + String(products[i].cents) + "}";
  }
  json += "];</script>";

  server.sendContent(json);
  server.sendContent_P(STORE_SCRIPT);
  endPage();
}

// =======================================
// CREATE CUSTOMER ORDER
// =======================================

void createOrder() {
  if (orderCount() >= MAX_ORDERS) {
    server.send(507, "application/json",
      "{\"error\":\"Order storage full. Contact seller.\"}");
    return;
  }

  String input = server.arg("items");
  if (input.length() > 160 || input.length() == 0) {
    server.send(400, "application/json",
      "{\"error\":\"Invalid cart\"}");
    return;
  }

  long total = 0;
  String summary = "";
  int count = 0;

  while (input.length()) {
    int comma = input.indexOf(',');
    String part = comma < 0 ? input : input.substring(0, comma);
    input = comma < 0 ? "" : input.substring(comma + 1);

    int colon = part.indexOf(':');
    if (colon < 1) {
      server.send(400, "application/json",
        "{\"error\":\"Invalid item\"}");
      return;
    }

    String idText = part.substring(0, colon);
    String qtyText = part.substring(colon + 1);

    if (!idText.length() || !qtyText.length() ||
        idText.length() > 8 || qtyText.length() > 2) {
      server.send(400, "application/json",
        "{\"error\":\"Invalid quantity\"}");
      return;
    }

    for (unsigned j = 0; j < idText.length(); j++)
      if (!isDigit(idText[j])) {
        server.send(400, "application/json",
          "{\"error\":\"Invalid item ID\"}");
        return;
      }

    for (unsigned j = 0; j < qtyText.length(); j++)
      if (!isDigit(qtyText[j])) {
        server.send(400, "application/json",
          "{\"error\":\"Invalid quantity\"}");
        return;
      }

    int id = idText.toInt();
    int qty = qtyText.toInt();
    Product* p = findProduct(id);

    if (!p || qty < 1 || qty > 20 || ++count > MAX_PRODUCTS) {
      server.send(400, "application/json",
        "{\"error\":\"Invalid product or quantity\"}");
      return;
    }

    total += p->cents * qty;
    if (total > 100000000L) {
      server.send(400, "application/json",
        "{\"error\":\"Cart total too large\"}");
      return;
    }

    if (summary.length()) summary += ",";
    summary += String(id) + "x" + String(qty);
  }

  String customer = clean(server.arg("customer"), 40);
  if (!customer.length()) customer = "Guest";

  File f = LittleFS.open("/orders.txt", "a");
  if (!f) {
    server.send(500, "application/json",
      "{\"error\":\"Could not save order\"}");
    return;
  }

  int id = nextOrderId;
  String record = String(id) + "|" + customer + "|" +
    summary + "|" + String(total) + "|Pending\n";

  size_t written = f.print(record);
  f.close();

  if (written != record.length()) {
    server.send(500, "application/json",
      "{\"error\":\"Order write failed\"}");
    return;
  }

  nextOrderId++;

  server.send(200, "application/json",
    "{\"id\":" + String(id) +
    ",\"total\":" + String(total) + "}");
}

// =======================================
// ADMIN DASHBOARD
// =======================================

void adminPage() {
  if (!admin()) return;
  beginPage();

  server.sendContent(R"HTML(
<h2>Store Administration</h2>
<div class="card">
<h3>Add Product</h3>
/admin/product
<label>Product Name</label>
<input name="name" maxlength="60" required>
<label>Description</label>
<textarea name="description" maxlength="100"></textarea>
<label>Price in dollars</label>
<input name="price" type="number" min="0"
max="999999" step="0.01" required>
<button>Add Product</button>
</form>
</div>
<h2>Manage Products</h2>
)HTML");

  for (int i = 0; i < productCount; i++) {
    Product &p = products[i];

    String s = "<div class='card'><h3>" +
      htmlEscape(p.name) + "</h3><p>" +
      money(p.cents) + "</p>";

    s += "/admin/delete";
    s += "<input type='hidden' name='id' value='" +
      String(p.id) + "'>";
    s += "<button class='danger'>Delete Product</button>";
    s += "</form>";

    s += "/admin/upload";
    s += "<input type='hidden' name='target' value='product'>";
    s += "<input type='hidden' name='id' value='" +
      String(p.id) + "'>";
    s += "<label>Product Photo (JPEG, max 45 KB)</label>";
    s += "<input type='file' name='photo' accept='image/jpeg' required>";
    s += "<button>Upload Photo</button></form></div>";

    server.sendContent(s);
  }

  server.sendContent(R"HTML(
<div class="card">
<h2>Payment QR Codes</h2>
<p>Upload JPEG versions of your payment QR images.
Maximum 45 KB each.</p>
/admin/upload
<label>Payment Method</label>
<select name="target">
<option value="zelle">Zelle</option>
<option value="cashapp">Cash App</option>
<option value="other">Other</option>
</select>
<label>QR Image</label>
<input type="file" name="photo" accept="image/jpeg" required>
<button>Upload Payment QR</button>
</form>
</div>
<div class="card">
<h2>Orders</h2>
)HTML");

  File f = LittleFS.open("/orders.txt", "r");

  if (f) {
    while (f.available()) {
      String line = f.readStringUntil('\n');
      line.trim();

      int a = line.indexOf('|');
      int b = line.indexOf('|', a + 1);
      int c = line.indexOf('|', b + 1);
      int d = line.indexOf('|', c + 1);
      if (a < 0 || b < 0 || c < 0 || d < 0) continue;

      String id = line.substring(0, a);
      String customer = line.substring(a + 1, b);
      String items = line.substring(b + 1, c);
      long total = line.substring(c + 1, d).toInt();
      String status = line.substring(d + 1);

      String s = "<hr><strong>Order #" +
        htmlEscape(id) + "</strong>";
      s += "<p>Customer: " + htmlEscape(customer) + "</p>";
      s += "<p>Items (ID x quantity): " +
        htmlEscape(items) + "</p>";
      s += "<p>Total: " + money(total) + "</p>";
      s += "<p>Status: " + htmlEscape(status) + "</p>";

      if (status == "Pending") {
        s += "/admin/paid";
        s += "<input type='hidden' name='id' value='" +
          htmlEscape(id) + "'>";
        s += "<button>Mark Payment Verified</button></form>";
      }

      server.sendContent(s);
    }
    f.close();
  }

  server.sendContent(R"HTML(
</div>
<div class="card">
<h3>Store Information</h3>
<p>Wi-Fi: Clays-Mobile-Store</p>
<p>Customer address: 192.168.4.1</p>
<p>Maximum products: 12</p>
<p>Maximum saved orders: 40</p>
<p class="muted">Back up order information before clearing it.</p>
</div>
)HTML");

  endPage();
}

// =======================================
// PRODUCT ADMIN ACTIONS
// =======================================

void addProduct() {
  if (!admin()) return;

  if (productCount >= MAX_PRODUCTS) {
    server.send(400, "text/plain", "Product limit reached");
    return;
  }

  String name = clean(server.arg("name"), 60);
  String desc = clean(server.arg("description"), 100);
  long cents = parsePrice(server.arg("price"));

  if (!name.length() || cents < 0) {
    server.send(400, "text/plain", "Invalid product or price");
    return;
  }

  Product &p = products[productCount++];
  p.id = nextProductId++;
  p.name = name;
  p.description = desc;
  p.cents = cents;

  saveProducts();
  redirectTo("/admin");
}

void deleteProduct() {
  if (!admin()) return;

  int id = server.arg("id").toInt();

  for (int i = 0; i < productCount; i++) {
    if (products[i].id == id) {
      LittleFS.remove("/p" + String(id) + ".jpg");
      for (int j = i; j < productCount - 1; j++)
        products[j] = products[j + 1];
      productCount--;
      saveProducts();
      break;
    }
  }

  redirectTo("/admin");
}

// =======================================
// VERIFY PAYMENT MANUALLY
// =======================================

void markPaid() {
  if (!admin()) return;

  int target = server.arg("id").toInt();
  File src = LittleFS.open("/orders.txt", "r");
  if (!src) {
    redirectTo("/admin");
    return;
  }

  File dst = LittleFS.open("/orders.tmp", "w");
  if (!dst) {
    src.close();
    server.send(500, "text/plain", "Storage error");
    return;
  }

  while (src.available()) {
    String line = src.readStringUntil('\n');
    line.trim();

    int bar = line.indexOf('|');
    if (bar > 0 && line.substring(0, bar).toInt() == target) {
      if (line.endsWith("|Pending")) {
        line.remove(line.length() - 7);
        line += "Paid";
      }
    }

    if (line.length()) dst.println(line);
  }

  src.close();
  dst.close();

  LittleFS.remove("/orders.txt");
  LittleFS.rename("/orders.tmp", "/orders.txt");
  redirectTo("/admin");
}

// =======================================
// IMAGE UPLOADS
// =======================================

String getUploadPath() {
  String target = server.arg("target");

  if (target == "zelle") return "/zelle.jpg";
  if (target == "cashapp") return "/cashapp.jpg";
  if (target == "other") return "/other.jpg";

  if (target == "product") {
    int id = server.arg("id").toInt();
    if (findProduct(id))
      return "/p" + String(id) + ".jpg";
  }

  return "";
}

void handleUpload() {
  HTTPUpload &u = server.upload();

  if (u.status == UPLOAD_FILE_START) {
    uploadFailed = false;
    uploadBytes = 0;
    uploadPath = "";

    if (!server.authenticate(ADMIN_USER, ADMIN_PASS)) {
      uploadFailed = true;
      return;
    }

    uploadPath = getUploadPath();

    String filename = u.filename;
    filename.toLowerCase();

    if (!filename.endsWith(".jpg") &&
        !filename.endsWith(".jpeg"))
      uploadFailed = true;

    if (!uploadPath.length()) uploadFailed = true;

    if (!uploadFailed) {
      uploadFile = LittleFS.open("/upload.tmp", "w");
      if (!uploadFile) uploadFailed = true;
    }
  }

  else if (u.status == UPLOAD_FILE_WRITE) {
    if (uploadFailed) return;

    uploadBytes += u.currentSize;

    if (uploadBytes > MAX_IMAGE) {
      uploadFailed = true;
      if (uploadFile) uploadFile.close();
      LittleFS.remove("/upload.tmp");
      return;
    }

    if (uploadFile &&
        uploadFile.write(u.buf, u.currentSize) != u.currentSize)
      uploadFailed = true;
  }

  else if (u.status == UPLOAD_FILE_END) {
    if (uploadFile) uploadFile.close();

    if (uploadFailed || uploadBytes < 4) {
      LittleFS.remove("/upload.tmp");
      uploadFailed = true;
      return;
    }

    // Confirm JPEG file signature.
    File test = LittleFS.open("/upload.tmp", "r");
    bool jpeg = false;
    if (test && test.size() >= 4) {
      jpeg = test.read() == 0xFF &&
             test.read() == 0xD8 &&
             test.read() == 0xFF;
    }
    if (test) test.close();

    if (!jpeg) {
      LittleFS.remove("/upload.tmp");
      uploadFailed = true;
      return;
    }

    LittleFS.remove(uploadPath);
    if (!LittleFS.rename("/upload.tmp", uploadPath))
      uploadFailed = true;
  }

  else if (u.status == UPLOAD_FILE_ABORTED) {
    if (uploadFile) uploadFile.close();
    LittleFS.remove("/upload.tmp");
    uploadFailed = true;
  }
}

void finishUpload() {
  if (!admin()) return;

  if (uploadFailed) {
    server.send(400, "text/plain",
      "Upload failed. Use a JPEG smaller than 45 KB.");
    return;
  }

  redirectTo("/admin");
}

// =======================================
// IMAGE DELIVERY
// =======================================

void sendImage(String path) {
  File f = LittleFS.open(path, "r");

  if (!f) {
    server.send(404, "text/plain", "Image not found");
    return;
  }

  server.streamFile(f, "image/jpeg");
  f.close();
}

// =======================================
// SETUP
// =======================================

void setup() {
  Serial.begin(115200);
  delay(300);

  if (!LittleFS.begin()) {
    Serial.println("LittleFS mount failed");
    return;
  }

  loadProducts();
  loadOrderNumber();

  WiFi.mode(WIFI_AP);
  WiFi.softAP(WIFI_NAME, WIFI_PASS);

  server.on("/", HTTP_GET, storePage);
  server.on("/order", HTTP_POST, createOrder);

  server.on("/admin", HTTP_GET, adminPage);
  server.on("/admin/product", HTTP_POST, addProduct);
  server.on("/admin/delete", HTTP_POST, deleteProduct);
  server.on("/admin/paid", HTTP_POST, markPaid);

  server.on("/admin/upload", HTTP_POST,
            finishUpload, handleUpload);

  server.on("/image", HTTP_GET,  {
    int id = server.arg("id").toInt();
    if (!findProduct(id)) {
      server.send(404, "text/plain", "Not found");
      return;
    }
    sendImage("/p" + String(id) + ".jpg");
  });

  server.on("/qr/zelle", HTTP_GET,  {
    sendImage("/zelle.jpg");
  });

  server.on("/qr/cashapp", HTTP_GET,  {
    sendImage("/cashapp.jpg");
  });

  server.on("/qr/other", HTTP_GET,  {
    sendImage("/other.jpg");
  });

  server.onNotFound( {
    server.send(404, "text/plain", "Page not found");
  });

  server.begin();

  Serial.println();
  Serial.println("CLAY'S MOBILE STORE READY");
  Serial.print("Wi-Fi: ");
  Serial.println(WIFI_NAME);
  Serial.print("Store IP: ");
  Serial.println(WiFi.softAPIP());
}

// =======================================
// MAIN LOOP
// =======================================

void loop() {
  server.handleClient();
  yield();
}
