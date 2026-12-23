#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <DNSServer.h>
#include <EEPROM.h>
#include <LittleFS.h>

// ==========================================
// CLAY'S PORTABLE STORE - ESP8266
// ==========================================

const char* DEFAULT_SSID = "CLAYS-GADGET-SHOP";
const char* DEFAULT_PASS = "ClayStore2026";

const char* ADMIN_USER = "clay";
const char* ADMIN_PASS = "ChangeThisAdminPassword!";

const uint32_t PRODUCT_MAGIC = 0xC1A70003;
const uint32_t OLD_MAGIC = 0xC1A70001;
const uint32_t SETTINGS_MAGIC = 0xC1A70005;

const int EEPROM_SIZE = 512;
const int SETTINGS_OFFSET = 256;
const int MAX_ORDERS = 30;
const size_t MAX_PHOTO = 100000;

IPAddress apIP(192, 168, 4, 1);
IPAddress subnet(255, 255, 255, 0);

ESP8266WebServer server(80);
DNSServer dnsServer;

// ==========================================
// DATA
// ==========================================

struct Product {
  char name[48];
  char price[16];
  uint32_t payments;
};

struct StoreData {
  uint32_t magic;
  Product products[3];
};

struct OldData {
  uint32_t magic;
  char name[48];
  char price[16];
  uint32_t payments;
};

struct Settings {
  uint32_t magic;
  char ssid[33];
  char password[65];
  uint8_t protectedWiFi;
  uint8_t displayMode;
  char advertisingTitle[65];
  uint32_t nextOrder;
};

struct Order {
  uint32_t id;
  uint8_t product;
  uint8_t status;
  char nickname[33];
};

StoreData store;
Settings settings;

Order orders[MAX_ORDERS];
int orderCount = 0;

File photoFile;

bool fsReady = false;
bool uploadOK = false;
bool restartPending = false;

unsigned long restartAt = 0;
size_t uploadSize = 0;

String uploadExtension;
String uploadKind;
String token;

uint32_t revision = 1;

// ==========================================
// STOREFRONT
// ==========================================

const char STORE_HTML[] PROGMEM = R"STOREPAGE(
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Clay's Store</title>
<style>
*{box-sizing:border-box}
body{
 margin:0;
 padding:20px;
 background:#101820;
 color:white;
 font-family:Arial,sans-serif;
 text-align:center
}
main{max-width:460px;margin:auto}
.card{
 background:#243443;
 padding:20px;
 border-radius:14px;
 margin:16px 0
}
.price{
 color:#36e3ae;
 font-size:32px;
 font-weight:bold;
 margin:18px 0
}
button{
 background:#14b88c;
 color:white;
 border:0;
 border-radius:10px;
 padding:15px;
 font-size:18px;
 font-weight:bold;
 width:100%;
 cursor:pointer
}
button:disabled{opacity:.5}
input{
 width:100%;
 padding:13px;
 border:0;
 border-radius:8px;
 font-size:16px;
 margin:10px 0
}
img{
 width:100%;
 max-width:280px;
 border-radius:12px;
 background:white
}
#ticket{
 background:white;
 color:#111;
 padding:25px;
 border-radius:14px;
 margin:20px 0
}
#orderNumber{
 font-size:60px;
 font-weight:bold
}
.small{font-size:13px;color:#bbb}
[hidden]{display:none!important}
</style>
</head>
<body>
<main>

<h1 id="heading">Clay's Store</h1>

<div id="storeSection">
 <div id="products"></div>
 <div id="paymentArea" hidden>
  <h2>Pay with Zelle</h2>
  <img id="zelleQR" alt="Zelle QR">
  <p class="small">Verify the recipient before paying.</p>
 </div>
</div>

<div id="advertisement" hidden>
 <h1 id="adTitle"></h1>
 <img id="adQR" alt="Advertising QR" hidden>
 <p>SCAN TO VISIT</p>
</div>

<div id="ticket" hidden>
 <h2>Your Order Number</h2>
 <div id="orderNumber"></div>
 <h3 id="orderNickname"></h3>
 <p>Show this number to the seller.</p>
 <p>Payment awaits verification.</p>
 <button onclick="closeTicket()">Back to Store</button>
</div>

<script>
var revision=-1;
var currentMode=0;
var ticketOpen=false;

function safe(s){
 return String(s).replace(/[&<>"']/g,function(c){
  return {
   '&':'&amp;',
   '<':'&lt;',
   '>':'&gt;',
   '"':'&quot;',
   "'":'&#39;'
  }[c];
 });
}

function applyMode(){
 document.getElementById('storeSection').hidden=
   ticketOpen||currentMode===1;
 document.getElementById('advertisement').hidden=
   ticketOpen||currentMode===0;
 document.getElementById('heading').hidden=
   ticketOpen||currentMode===1;
 document.getElementById('ticket').hidden=!ticketOpen;
}

function closeTicket(){
 ticketOpen=false;
 applyMode();
}

function refreshStore(){
 fetch('/api/products',{cache:'no-store'})
 .then(function(r){
  if(!r.ok)throw Error('Connection failed');
  return r.json();
 })
 .then(function(data){
  if(data.revision===revision)return;

  revision=data.revision;
  currentMode=data.mode;

  document.getElementById('adTitle').textContent=
   data.advertisingTitle;

  var html='';

  data.products.forEach(function(p,i){
   if(!p.name)return;

   html+='<div class="card">';
   html+='<h2>'+safe(p.name)+'</h2>';
   html+='<div class="price">$'+safe(p.price)+'</div>';
   html+='<input id="nick'+i+'" maxlength="32" ';
   html+='placeholder="Nickname or clothing description">';
   html+='<button onclick="paid('+i+',this)">';
   html+='Payment Sent</button>';
   html+='<p class="message"></p>';
   html+='</div>';
  });

  document.getElementById('products').innerHTML=html;

  var paymentArea=document.getElementById('paymentArea');

  if(data.zelleQR){
   paymentArea.hidden=false;
   document.getElementById('zelleQR').src=
    '/qr.'+data.zelleQR+'?v='+revision;
  }else{
   paymentArea.hidden=true;
  }

  var ad=document.getElementById('adQR');

  if(data.advertisingQR){
   ad.hidden=false;
   ad.src='/ad.'+data.advertisingQR+'?v='+revision;
  }else{
   ad.hidden=true;
  }

  applyMode();
 })
 .catch(function(){});
}

function paid(id,button){
 var nickname=document.getElementById('nick'+id).value.trim();
 var message=button.nextElementSibling;

 if(!nickname){
  message.textContent='Enter a nickname first.';
  return;
 }

 button.disabled=true;
 message.textContent='Creating order...';

 fetch('/api/payment',{
  method:'POST',
  body:new URLSearchParams({
   id:String(id),
   nickname:nickname
  })
 })
 .then(function(r){
  if(!r.ok)return r.text().then(function(t){
   throw Error(t);
  });
  return r.json();
 })
 .then(function(data){
  document.getElementById('orderNumber').textContent=
   '#'+data.order;
  document.getElementById('orderNickname').textContent=
   nickname;

  ticketOpen=true;
  applyMode();

  message.textContent='Order created!';
  window.scrollTo(0,0);
 })
 .catch(function(e){
  message.textContent=e.message;
  button.disabled=false;
 });
}

refreshStore();
setInterval(refreshStore,3000);
</script>
</main>
</body>
</html>
)STOREPAGE";

// ==========================================
// ADMIN PAGE
// ==========================================

const char ADMIN_HTML[] PROGMEM = R"ADMINPAGE(
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Clay Store Admin</title>
</head>
<body>

<h1>Clay Store Admin</h1>

<h2>Products</h2>
<form id="productsForm">

<h3>Product 1</h3>
<p>Name</p>
<input name="n0" maxlength="47">
<p>Price</p>
<input name="p0" maxlength="15">

<hr>

<h3>Product 2</h3>
<p>Name</p>
<input name="n1" maxlength="47">
<p>Price</p>
<input name="p1" maxlength="15">

<hr>

<h3>Product 3</h3>
<p>Name</p>
<input name="n2" maxlength="47">
<p>Price</p>
<input name="p2" maxlength="15">

<p><button type="submit">Save Products</button></p>
<p id="productStatus"></p>
</form>

<hr>

<h2>Display Mode</h2>
<form id="displayForm">
<select name="mode">
<option value="0">Store Only</option>
<option value="1">QR Only</option>
<option value="2">Store + QR</option>
</select>

<p>Advertising Title</p>
<input name="title" maxlength="64">

<p><button type="submit">Save Display</button></p>
<p id="displayStatus"></p>
</form>

<hr>

<h2>Zelle Payment QR</h2>
<form id="zelleForm">
<input type="file" name="photo"
accept="image/jpeg,image/png" required>
<button type="submit">Upload Zelle QR</button>
</form>
<p id="zelleStatus"></p>
<img id="zellePreview" width="180" alt="Zelle QR">

<hr>

<h2>Advertising QR</h2>
<form id="adForm">
<input type="file" name="photo"
accept="image/jpeg,image/png" required>
<button type="submit">Upload Advertising QR</button>
</form>
<p id="adStatus"></p>
<img id="adPreview" width="180" alt="Advertising QR">

<hr>

<h2>Wi-Fi Settings</h2>
<form id="wifiForm">

<p>Network Name</p>
<input name="ssid" maxlength="32" required>

<p>Wi-Fi Password</p>
<input name="password" maxlength="63" type="text">

<p>
<label>
<input type="checkbox" name="protected" value="1">
Require Wi-Fi Password
</label>
</p>

<button type="submit">Save Wi-Fi & Restart</button>
<p id="wifiStatus"></p>
</form>

<p>Changing Wi-Fi disconnects connected devices.</p>

<hr>

<h2>Live Orders</h2>
<div id="orders"></div>

<p>
<button type="button" id="clearFulfilled">
Remove Fulfilled Orders
</button>
</p>

<hr>

<h2>Memory</h2>
<p>Free heap: <span id="heap">...</span> bytes</p>

<p><a href="/">View Store</a></p>

<script>
var token='__TOKEN__';

function post(url,data){
 data.set('token',token);

 return fetch(url,{
  method:'POST',
  body:data
 }).then(function(r){
  if(!r.ok)return r.text().then(function(t){
   throw Error(t);
  });
  return r.text();
 });
}

function setupForm(id,url,statusId){
 var form=document.getElementById(id);
 var status=document.getElementById(statusId);

 form.onsubmit=function(e){
  e.preventDefault();

  var button=form.querySelector('button');
  button.disabled=true;
  status.textContent='Saving...';

  post(url,new URLSearchParams(new FormData(form)))
  .then(function(t){
   status.textContent=t;
  })
  .catch(function(e){
   status.textContent=e.message;
  })
  .then(function(){
   button.disabled=false;
  });
 };
}

setupForm('productsForm','/api/save','productStatus');
setupForm('displayForm','/api/display','displayStatus');
setupForm('wifiForm','/api/wifi','wifiStatus');

function uploadForm(formId,url,statusId){
 var form=document.getElementById(formId);
 var status=document.getElementById(statusId);

 form.onsubmit=function(e){
  e.preventDefault();

  var file=form.elements.photo.files[0];
  if(!file)return;

  if(file.size>100000 ||
     !['image/jpeg','image/png'].includes(file.type)){
   status.textContent='Use JPG or PNG under 100 KB';
   return;
  }

  var button=form.querySelector('button');
  button.disabled=true;
  status.textContent='Uploading...';

  var body=new FormData(form);
  body.append('token',token);

  fetch(url,{method:'POST',body:body})
  .then(function(r){
   if(!r.ok)return r.text().then(function(t){
    throw Error(t);
   });
   status.textContent='Uploaded!';
   loadAdmin();
  })
  .catch(function(e){
   status.textContent=e.message;
  })
  .then(function(){
   button.disabled=false;
  });
 };
}

uploadForm('zelleForm','/api/upload','zelleStatus');
uploadForm('adForm','/api/upload-ad','adStatus');

function loadAdmin(){
 fetch('/api/admin-data',{cache:'no-store'})
 .then(function(r){
  if(!r.ok)throw Error('Login required');
  return r.json();
 })
 .then(function(data){
  data.products.forEach(function(p,i){
   document.querySelector('[name=n'+i+']').value=p.name;
   document.querySelector('[name=p'+i+']').value=p.price;
  });

  document.querySelector('[name=mode]').value=data.mode;
  document.querySelector('[name=title]').value=
   data.advertisingTitle;

  document.querySelector('[name=ssid]').value=data.ssid;
  document.querySelector('[name=password]').value=
   data.wifiPassword;
  document.querySelector('[name=protected]').checked=
   data.protectedWiFi;

  var z=document.getElementById('zellePreview');
  z.hidden=!data.zelleQR;

  if(data.zelleQR)
   z.src='/qr.'+data.zelleQR+'?v='+data.revision;

  var a=document.getElementById('adPreview');
  a.hidden=!data.advertisingQR;

  if(data.advertisingQR)
   a.src='/ad.'+data.advertisingQR+'?v='+data.revision;
 })
 .catch(function(e){
  document.getElementById('productStatus').textContent=
   e.message;
 });
}

function safe(s){
 return String(s).replace(/[&<>"']/g,function(c){
  return {
   '&':'&amp;',
   '<':'&lt;',
   '>':'&gt;',
   '"':'&quot;',
   "'":'&#39;'
  }[c];
 });
}

function orderAction(id,action){
 post('/api/order-action',new URLSearchParams({
  id:String(id),
  action:action
 }))
 .then(function(){
  refreshOrders();
 })
 .catch(function(e){
  alert(e.message);
 });
}

function refreshOrders(){
 fetch('/api/orders',{cache:'no-store'})
 .then(function(r){
  if(!r.ok)throw Error();
  return r.json();
 })
 .then(function(data){
  var html='';

  data.orders.forEach(function(o){
   html+='<hr>';
   html+='<h2>Order #'+o.id+'</h2>';
   html+='<p><strong>'+safe(o.nickname)+'</strong></p>';
   html+='<p>'+safe(o.productName)+'</p>';

   if(o.status===0){
    html+='<p>Payment Reported</p>';
    html+='<button onclick="orderAction('+o.id+
      ',\'verify\')">Verify Payment</button>';
   }else if(o.status===1){
    html+='<p>Payment Verified</p>';
    html+='<button onclick="orderAction('+o.id+
      ',\'fulfill\')">Mark Fulfilled</button>';
   }else{
    html+='<p>Fulfilled</p>';
   }
  });

  document.getElementById('orders').innerHTML=
   html||'<p>No orders yet.</p>';

  document.getElementById('heap').textContent=data.heap;
 })
 .catch(function(){});
}

document.getElementById('clearFulfilled').onclick=function(){
 post('/api/order-action',new URLSearchParams({
  action:'clear'
 }))
 .then(function(){
  refreshOrders();
 })
 .catch(function(e){
  alert(e.message);
 });
};

loadAdmin();
refreshOrders();
setInterval(refreshOrders,3000);
</script>
</body>
</html>
)ADMINPAGE";

// ==========================================
// STORAGE HELPERS
// ==========================================

void copyText(char* dest, size_t capacity, String value) {
  value.trim();
  value.toCharArray(dest, capacity);
}

bool saveProductsData() {
  EEPROM.put(0, store);
  return EEPROM.commit();
}

bool saveSettings() {
  EEPROM.put(SETTINGS_OFFSET, settings);
  return EEPROM.commit();
}

void defaultSettings() {
  memset(&settings, 0, sizeof(settings));

  settings.magic = SETTINGS_MAGIC;

  copyText(settings.ssid, sizeof(settings.ssid), DEFAULT_SSID);
  copyText(settings.password, sizeof(settings.password), DEFAULT_PASS);

  copyText(
    settings.advertisingTitle,
    sizeof(settings.advertisingTitle),
    "BOARDWALK SKATE RADIO"
  );

  settings.protectedWiFi = 1;
  settings.displayMode = 0;
  settings.nextOrder = 100;
}

void loadProducts() {
  uint32_t savedMagic = 0;
  EEPROM.get(0, savedMagic);

  if (savedMagic == PRODUCT_MAGIC) {
    EEPROM.get(0, store);

    for (int i = 0; i < 3; i++) {
      store.products[i].name[47] = '\0';
      store.products[i].price[15] = '\0';
    }
    return;
  }

  memset(&store, 0, sizeof(store));
  store.magic = PRODUCT_MAGIC;

  if (savedMagic == OLD_MAGIC) {
    OldData old;
    EEPROM.get(0, old);

    memcpy(store.products[0].name, old.name, sizeof(old.name));
    memcpy(store.products[0].price, old.price, sizeof(old.price));

    store.products[0].payments = old.payments;
  } else {
    copyText(store.products[0].name, 48, "Wooden Skate Radio");
    copyText(store.products[0].price, 16, "75.00");
  }

  saveProductsData();
}

void loadSettings() {
  EEPROM.get(SETTINGS_OFFSET, settings);

  if (settings.magic != SETTINGS_MAGIC) {
    defaultSettings();
    saveSettings();
  }

  settings.ssid[32] = '\0';
  settings.password[64] = '\0';
  settings.advertisingTitle[64] = '\0';

  if (settings.displayMode > 2)
    settings.displayMode = 0;

  if (settings.nextOrder < 100)
    settings.nextOrder = 100;
}

// ==========================================
// ORDER FILE STORAGE
// ==========================================

bool saveOrders() {
  if (!fsReady) return false;

  File f = LittleFS.open("/orders.tmp", "w");
  if (!f) return false;

  uint32_t count = orderCount;

  bool ok = f.write(
    (const uint8_t*)&count,
    sizeof(count)
  ) == sizeof(count);

  if (ok && orderCount > 0) {
    size_t bytes = sizeof(Order) * orderCount;

    ok = f.write(
      (const uint8_t*)orders,
      bytes
    ) == bytes;
  }

  f.close();

  if (!ok) {
    LittleFS.remove("/orders.tmp");
    return false;
  }

  LittleFS.remove("/orders.bak");

  if (LittleFS.exists("/orders.bin")) {
    if (!LittleFS.rename("/orders.bin", "/orders.bak")) {
      LittleFS.remove("/orders.tmp");
      return false;
    }
  }

  if (!LittleFS.rename("/orders.tmp", "/orders.bin")) {
    if (LittleFS.exists("/orders.bak"))
      LittleFS.rename("/orders.bak", "/orders.bin");

    return false;
  }

  LittleFS.remove("/orders.bak");
  return true;
}

void loadOrders() {
  orderCount = 0;

  if (!fsReady) return;

  String path = "/orders.bin";

  if (!LittleFS.exists(path)) {
    if (LittleFS.exists("/orders.bak"))
      path = "/orders.bak";
    else
      return;
  }

  File f = LittleFS.open(path, "r");
  if (!f) return;

  uint32_t count = 0;

  if (f.readBytes((char*)&count, sizeof(count)) != sizeof(count)) {
    f.close();
    return;
  }

  if (count > MAX_ORDERS ||
      f.size() != sizeof(count) + count * sizeof(Order)) {
    f.close();
    return;
  }

  size_t bytes = count * sizeof(Order);

  if (f.readBytes((char*)orders, bytes) == bytes) {
    orderCount = count;

    uint32_t maxId = 0;

    for (int i = 0; i < orderCount; i++) {
      orders[i].nickname[32] = '\0';

      if (orders[i].id > maxId)
        maxId = orders[i].id;
    }

    if (settings.nextOrder <= maxId) {
      settings.nextOrder = maxId + 1;
      saveSettings();
    }
  }

  f.close();
}

// ==========================================
// GENERAL HELPERS
// ==========================================

String jsonEscape(String s) {
  s.replace("\\", "\\\\");
  s.replace("\"", "\\\"");
  s.replace("\n", "\\n");
  s.replace("\r", "\\r");
  s.replace("\t", "\\t");
  return s;
}

bool adminAuth() {
  if (!server.authenticate(ADMIN_USER, ADMIN_PASS)) {
    server.requestAuthentication();
    return false;
  }

  return true;
}

bool securePost() {
  if (!adminAuth()) return false;

  if (server.arg("token") != token) {
    server.send(403, "text/plain", "Invalid token");
    return false;
  }

  return true;
}

bool validPrice(String s) {
  s.trim();

  if (s.length() == 0 || s.length() > 15)
    return false;

  bool dot = false;
  bool digit = false;
  int decimals = 0;

  for (unsigned int i = 0; i < s.length(); i++) {
    char c = s[i];

    if (c == '.') {
      if (dot) return false;
      dot = true;
    } else if (c >= '0' && c <= '9') {
      digit = true;
      if (dot) decimals++;
    } else {
      return false;
    }
  }

  return digit && decimals <= 2 && s.toFloat() > 0;
}

String qrExtension(const char* prefix) {
  if (!fsReady) return "";

  String base = String("/") + prefix;

  if (LittleFS.exists(base + ".jpg"))
    return "jpg";

  if (LittleFS.exists(base + ".png"))
    return "png";

  return "";
}

String productJSON(bool admin) {
  String result = "{\"revision\":";
  result += String(revision);

  result += ",\"mode\":";
  result += String(settings.displayMode);

  result += ",\"advertisingTitle\":\"";
  result += jsonEscape(settings.advertisingTitle);
  result += "\"";

  result += ",\"zelleQR\":\"";
  result += qrExtension("qr");
  result += "\"";

  result += ",\"advertisingQR\":\"";
  result += qrExtension("ad");
  result += "\"";

  result += ",\"products\":[";

  for (int i = 0; i < 3; i++) {
    if (i) result += ",";

    result += "{\"name\":\"";
    result += jsonEscape(store.products[i].name);
    result += "\",\"price\":\"";
    result += jsonEscape(store.products[i].price);
    result += "\"}";
  }

  result += "]";

  if (admin) {
    result += ",\"ssid\":\"";
    result += jsonEscape(settings.ssid);
    result += "\",\"wifiPassword\":\"";
    result += jsonEscape(settings.password);
    result += "\",\"protectedWiFi\":";
    result += settings.protectedWiFi ? "true" : "false";
  }

  result += "}";
  return result;
}

// ==========================================
// WEB PAGES
// ==========================================

void storefront() {
  server.sendHeader("Cache-Control", "no-store");

  server.send_P(
    200,
    PSTR("text/html; charset=utf-8"),
    STORE_HTML
  );
}

void adminPage() {
  if (!adminAuth()) return;

  String page = FPSTR(ADMIN_HTML);
  page.replace("__TOKEN__", token);

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "text/html; charset=utf-8", page);
}

void productAPI() {
  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", productJSON(false));
}

void adminData() {
  if (!adminAuth()) return;

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", productJSON(true));
}

// ==========================================
// SAVE PRODUCTS
// ==========================================

void saveProducts() {
  if (!securePost()) return;

  for (int i = 0; i < 3; i++) {
    String name = server.arg("n" + String(i));
    String price = server.arg("p" + String(i));

    name.trim();
    price.trim();

    if (name.length() > 47 || price.length() > 15) {
      server.send(400, "text/plain", "Field too long");
      return;
    }

    if (name.length() > 0 && !validPrice(price)) {
      server.send(400, "text/plain", "Invalid price");
      return;
    }
  }

  StoreData previous = store;

  for (int i = 0; i < 3; i++) {
    copyText(
      store.products[i].name,
      sizeof(store.products[i].name),
      server.arg("n" + String(i))
    );

    copyText(
      store.products[i].price,
      sizeof(store.products[i].price),
      server.arg("p" + String(i))
    );
  }

  if (!saveProductsData()) {
    store = previous;
    server.send(500, "text/plain", "Save failed");
    return;
  }

  revision++;
  server.send(200, "text/plain", "Products Saved");
}

// ==========================================
// DISPLAY SETTINGS
// ==========================================

void saveDisplay() {
  if (!securePost()) return;

  String mode = server.arg("mode");
  String title = server.arg("title");

  if (mode != "0" && mode != "1" && mode != "2") {
    server.send(400, "text/plain", "Invalid mode");
    return;
  }

  if (title.length() > 64) {
    server.send(400, "text/plain", "Title too long");
    return;
  }

  Settings previous = settings;

  settings.displayMode = mode.toInt();

  copyText(
    settings.advertisingTitle,
    sizeof(settings.advertisingTitle),
    title
  );

  if (!saveSettings()) {
    settings = previous;
    server.send(500, "text/plain", "Save failed");
    return;
  }

  revision++;
  server.send(200, "text/plain", "Display Saved");
}

// ==========================================
// WIFI SETTINGS
// ==========================================

void saveWiFi() {
  if (!securePost()) return;

  String ssid = server.arg("ssid");
  String password = server.arg("password");
  bool protectedMode = server.arg("protected") == "1";

  ssid.trim();

  if (ssid.length() == 0 || ssid.length() > 32) {
    server.send(400, "text/plain", "Invalid Wi-Fi name");
    return;
  }

  if (password.length() > 63 ||
      (protectedMode && password.length() < 8)) {
    server.send(
      400,
      "text/plain",
      "Protected Wi-Fi requires 8-63 characters"
    );
    return;
  }

  Settings previous = settings;

  copyText(settings.ssid, sizeof(settings.ssid), ssid);

  copyText(
    settings.password,
    sizeof(settings.password),
    password
  );

  settings.protectedWiFi = protectedMode ? 1 : 0;

  if (!saveSettings()) {
    settings = previous;
    server.send(500, "text/plain", "Save failed");
    return;
  }

  server.send(
    200,
    "text/plain",
    "Wi-Fi Saved. Restarting. Reconnect to the new network."
  );

  restartPending = true;
  restartAt = millis() + 2000;
}

// ==========================================
// CUSTOMER ORDERS
// ==========================================

void paymentSent() {
  if (settings.displayMode == 1) {
    server.send(403, "text/plain", "Store is closed");
    return;
  }

  String raw = server.arg("id");
  String nickname = server.arg("nickname");

  nickname.trim();

  if (raw.length() != 1 || raw[0] < '0' || raw[0] > '2') {
    server.send(400, "text/plain", "Invalid product");
    return;
  }

  if (nickname.length() == 0 || nickname.length() > 32) {
    server.send(400, "text/plain", "Enter a nickname");
    return;
  }

  int id = raw[0] - '0';

  if (store.products[id].name[0] == '\0') {
    server.send(400, "text/plain", "Product unavailable");
    return;
  }

  if (orderCount >= MAX_ORDERS) {
    server.send(503, "text/plain", "Order list full");
    return;
  }

  if (!fsReady) {
    server.send(503, "text/plain", "Order storage unavailable");
    return;
  }

  Order order;
  memset(&order, 0, sizeof(order));

  order.id = settings.nextOrder;
  order.product = id;
  order.status = 0;

  copyText(
    order.nickname,
    sizeof(order.nickname),
    nickname
  );

  orders[orderCount] = order;
  orderCount++;

  if (!saveOrders()) {
    orderCount--;
    server.send(500, "text/plain", "Order save failed");
    return;
  }

  settings.nextOrder++;

  if (!saveSettings()) {
    Serial.println("Order counter commit failed");
  }

  uint32_t previous = store.products[id].payments;
  store.products[id].payments++;

  if (!saveProductsData()) {
    store.products[id].payments = previous;
    Serial.println("Payment counter save failed");
  }

  server.send(
    200,
    "application/json",
    "{\"order\":" + String(order.id) + "}"
  );
}

// ==========================================
// LIVE ORDER LIST
// CORRECTED FUNCTION
// ==========================================

void orderList() {
  if (!adminAuth()) return;

  String result = "{\"heap\":";
  result += String(ESP.getFreeHeap());
  result += ",\"orders\":[";

  for (int i = 0; i < orderCount; i++) {
    if (i) result += ",";

    result += "{\"id\":";
    result += String(orders[i].id);

    result += ",\"nickname\":\"";
    result += jsonEscape(orders[i].nickname);
    result += "\"";

    result += ",\"productName\":\"";

    if (orders[i].product < 3) {
      result += jsonEscape(
        store.products[orders[i].product].name
      );
    } else {
      result += "Unknown Product";
    }

    result += "\"";

    result += ",\"status\":";
    result += String(orders[i].status);

    result += "}";
  }

  result += "]}";

  server.sendHeader("Cache-Control", "no-store");
  server.send(200, "application/json", result);
}

// ==========================================
// ORDER ACTIONS
// CORRECTED FUNCTION
// ==========================================

void orderAction() {
  if (!securePost()) return;

  String action = server.arg("action");

  if (action == "clear") {
    int kept = 0;
    int previousCount = orderCount;

    for (int i = 0; i < orderCount; i++) {
      if (orders[i].status != 2) {
        orders[kept] = orders[i];
        kept++;
      }
    }

    orderCount = kept;

    if (!saveOrders()) {
      loadOrders();
      server.send(500, "text/plain", "Save failed");
      return;
    }

    server.send(
      200,
      "text/plain",
      String(previousCount - kept) + " fulfilled orders removed"
    );
    return;
  }

  String rawId = server.arg("id");

  if (rawId.length() == 0) {
    server.send(400, "text/plain", "Missing order ID");
    return;
  }

  for (unsigned int j = 0; j < rawId.length(); j++) {
    if (rawId[j] < '0' || rawId[j] > '9') {
      server.send(400, "text/plain", "Invalid order ID");
      return;
    }
  }

  uint32_t id = (uint32_t)strtoul(
    rawId.c_str(), nullptr, 10
  );

  for (int i = 0; i < orderCount; i++) {
    if (orders[i].id != id) continue;

    uint8_t previous = orders[i].status;

    if (action == "verify" && previous == 0) {
      orders[i].status = 1;
    } else if (action == "fulfill" && previous == 1) {
      orders[i].status = 2;
    } else {
      server.send(400, "text/plain", "Invalid action");
      return;
    }

    if (!saveOrders()) {
      orders[i].status = previous;
      server.send(500, "text/plain", "Save failed");
      return;
    }

    server.send(200, "text/plain", "Order Updated");
    return;
  }

  server.send(404, "text/plain", "Order not found");
}

// ==========================================
// PHOTO UPLOADS
// ==========================================

void handleUpload() {
  HTTPUpload& u = server.upload();

  if (u.status == UPLOAD_FILE_START) {
    uploadOK = false;
    uploadSize = 0;
    uploadExtension = "";

    if (!server.authenticate(ADMIN_USER, ADMIN_PASS))
      return;

    if (!fsReady) return;

    uploadKind =
      server.uri() == "/api/upload-ad" ? "ad" : "qr";

    String filename = u.filename;
    filename.toLowerCase();

    if (filename.endsWith(".jpg") ||
        filename.endsWith(".jpeg")) {
      uploadExtension = "jpg";
    } else if (filename.endsWith(".png")) {
      uploadExtension = "png";
    } else {
      return;
    }

    LittleFS.remove("/upload.tmp");
    photoFile = LittleFS.open("/upload.tmp", "w");
    uploadOK = (bool)photoFile;
  }

  else if (u.status == UPLOAD_FILE_WRITE) {
    if (!uploadOK) return;

    if (uploadSize + u.currentSize > MAX_PHOTO) {
      uploadOK = false;
      photoFile.close();
      LittleFS.remove("/upload.tmp");
      return;
    }

    size_t written = photoFile.write(
      u.buf, u.currentSize
    );

    if (written != u.currentSize) {
      uploadOK = false;
      photoFile.close();
      LittleFS.remove("/upload.tmp");
      return;
    }

    uploadSize += written;
    yield();
  }

  else if (u.status == UPLOAD_FILE_END) {
    if (photoFile) photoFile.close();

    if (!uploadOK || uploadSize == 0) {
      uploadOK = false;
      LittleFS.remove("/upload.tmp");
      return;
    }

    String destination =
      "/" + uploadKind + "." + uploadExtension;

    LittleFS.remove(destination);

    if (!LittleFS.rename("/upload.tmp", destination)) {
      uploadOK = false;
      LittleFS.remove("/upload.tmp");
      return;
    }

    if (uploadExtension == "jpg")
      LittleFS.remove("/" + uploadKind + ".png");
    else
      LittleFS.remove("/" + uploadKind + ".jpg");

    revision++;
    uploadOK = true;
  }

  else if (u.status == UPLOAD_FILE_ABORTED) {
    if (photoFile) photoFile.close();
    LittleFS.remove("/upload.tmp");
    uploadOK = false;
  }
}

void uploadComplete() {
  if (!adminAuth()) return;

  if (server.arg("token") != token) {
    server.send(403, "text/plain", "Invalid token");
    return;
  }

  if (uploadOK)
    server.send(200, "text/plain", "Uploaded");
  else
    server.send(400, "text/plain", "Upload failed");
}

void serveImage(const char* path, const char* type) {
  if (!fsReady) {
    server.send(404, "text/plain", "Not found");
    return;
  }

  File f = LittleFS.open(path, "r");

  if (!f) {
    server.send(404, "text/plain", "Not found");
    return;
  }

  server.sendHeader("Cache-Control", "no-store");
  server.streamFile(f, type);
  f.close();
}

// ==========================================
// CAPTIVE PORTAL
// ==========================================

void captiveRedirect() {
  server.sendHeader(
    "Location",
    "http://192.168.4.1/",
    true
  );

  server.send(302, "text/plain", "");
}

// ==========================================
// WIFI RECOVERY
// ==========================================

void checkRecovery() {
  pinMode(0, INPUT_PULLUP);
  delay(100);

  // Hold NodeMCU FLASH during power-up
  // to restore default Wi-Fi settings.

  if (digitalRead(0) == LOW) {
    delay(1500);

    if (digitalRead(0) == LOW) {
      copyText(
        settings.ssid,
        sizeof(settings.ssid),
        DEFAULT_SSID
      );

      copyText(
        settings.password,
        sizeof(settings.password),
        DEFAULT_PASS
      );

      settings.protectedWiFi = 1;
      saveSettings();

      Serial.println("Default Wi-Fi restored");
    }
  }
}

// ==========================================
// SETUP
// ==========================================

void setup() {
  Serial.begin(115200);
  delay(200);

  EEPROM.begin(EEPROM_SIZE);

  loadProducts();
  loadSettings();
  checkRecovery();

  fsReady = LittleFS.begin();
  loadOrders();

  randomSeed(ESP.getCycleCount());

  token = String(ESP.getChipId(), HEX) +
          String(random(0x7FFFFFFF), HEX);

  WiFi.persistent(false);
  WiFi.mode(WIFI_AP);

  WiFi.softAPConfig(apIP, apIP, subnet);

  bool apStarted = false;

  if (settings.protectedWiFi) {
    apStarted = WiFi.softAP(
      settings.ssid,
      settings.password
    );
  } else {
    apStarted = WiFi.softAP(settings.ssid);
  }

  if (!apStarted) {
    Serial.println("Custom Wi-Fi failed");

    WiFi.softAP(
      DEFAULT_SSID,
      DEFAULT_PASS
    );
  }

  dnsServer.start(53, "*", apIP);

  // Storefront
  server.on("/", HTTP_GET, storefront);
  server.on("/admin", HTTP_GET, adminPage);

  // Products
  server.on("/api/products", HTTP_GET, productAPI);
  server.on("/api/admin-data", HTTP_GET, adminData);
  server.on("/api/save", HTTP_POST, saveProducts);

  // Display settings
  server.on("/api/display", HTTP_POST, saveDisplay);

  // Wi-Fi settings
  server.on("/api/wifi", HTTP_POST, saveWiFi);

  // Orders
  server.on("/api/payment", HTTP_POST, paymentSent);
  server.on("/api/orders", HTTP_GET, orderList);
  server.on("/api/order-action", HTTP_POST, orderAction);

  // Uploads
  server.on(
    "/api/upload",
    HTTP_POST,
    uploadComplete,
    handleUpload
  );

  server.on(
    "/api/upload-ad",
    HTTP_POST,
    uploadComplete,
    handleUpload
  );

  // Zelle QR
  server.on("/qr.jpg", HTTP_GET, []() {
    serveImage("/qr.jpg", "image/jpeg");
  });

  server.on("/qr.png", HTTP_GET, []() {
    serveImage("/qr.png", "image/png");
  });

  // Advertising QR
  server.on("/ad.jpg", HTTP_GET, []() {
    serveImage("/ad.jpg", "image/jpeg");
  });

  server.on("/ad.png", HTTP_GET, []() {
    serveImage("/ad.png", "image/png");
  });

  // Captive portal
  server.on("/generate_204", HTTP_GET, captiveRedirect);
  server.on("/gen_204", HTTP_GET, captiveRedirect);
  server.on("/hotspot-detect.html", HTTP_GET, captiveRedirect);
  server.on("/library/test/success.html", HTTP_GET, captiveRedirect);
  server.on("/connecttest.txt", HTTP_GET, captiveRedirect);
  server.on("/ncsi.txt", HTTP_GET, captiveRedirect);
  server.on("/redirect", HTTP_GET, captiveRedirect);

  server.onNotFound(captiveRedirect);

  server.begin();

  Serial.println();
  Serial.println("CLAY STORE READY");

  Serial.print("Wi-Fi: ");
  Serial.println(WiFi.softAPSSID());

  Serial.print("IP: ");
  Serial.println(WiFi.softAPIP());

  Serial.println("Admin: http://192.168.4.1/admin");

  Serial.print("Free heap: ");
  Serial.println(ESP.getFreeHeap());
}

// ==========================================
// LOOP
// ==========================================

void loop() {
  dnsServer.processNextRequest();
  server.handleClient();

  if (restartPending &&
      (long)(millis() - restartAt) >= 0) {
    ESP.restart();
  }

  delay(2);
}
