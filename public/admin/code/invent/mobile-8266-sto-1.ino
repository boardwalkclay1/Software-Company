#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <EEPROM.h>
#include <LittleFS.h>

// ========================================
// CLAY STORE - ESP8266
// THREE PRODUCTS
// ========================================

const char* WIFI_NAME = "CLAYS-GADGET-SHOP";
const char* WIFI_PASS = "ClayStore2026";

const char* ADMIN_USER = "clay";
const char* ADMIN_PASS = "ChangeThisAdminPassword!";

const uint32_t MAGIC = 0xC1A70003;
const uint32_t OLD_MAGIC = 0xC1A70001;

const size_t MAX_PHOTO = 100000;

ESP8266WebServer server(80);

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

StoreData store;

File photoFile;
bool fsReady = false;
bool uploadOK = false;
size_t uploadSize = 0;
String uploadExtension;
String token;

uint32_t revision = 1;

// ========================================
// HTML / JAVASCRIPT
// These strings are kept outside functions.
// ========================================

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
img{
 width:100%;
 max-width:280px;
 border-radius:12px;
 background:white
}
</style>
</head>
<body>
<main>
<h1>Clay's Store</h1>
<div id="products"></div>
<img id="qr" alt="Zelle QR" hidden>

<script>
var revision=-1;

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

function refreshStore(){
 fetch('/api/products',{cache:'no-store'})
 .then(function(r){
  if(!r.ok)throw Error('Connection failed');
  return r.json();
 })
 .then(function(data){
  if(data.revision===revision)return;

  revision=data.revision;

  var html='';

  data.products.forEach(function(p,i){
   if(!p.name)return;

   html+='<div class="card">';
   html+='<h2>'+safe(p.name)+'</h2>';
   html+='<div class="price">$'+safe(p.price)+'</div>';
   html+='<button onclick="paid('+i+',this)">Payment Sent</button>';
   html+='<p class="message"></p>';
   html+='</div>';
  });

  document.getElementById('products').innerHTML=html;

  var qr=document.getElementById('qr');

  if(data.qr){
   qr.hidden=false;
   qr.src='/qr.'+data.qr+'?v='+revision;
  }else{
   qr.hidden=true;
   qr.removeAttribute('src');
  }
 })
 .catch(function(){});
}

function paid(id,button){
 var message=button.nextElementSibling;

 button.disabled=true;
 message.textContent='Sending...';

 fetch('/api/payment',{
  method:'POST',
  body:new URLSearchParams({id:String(id)})
 })
 .then(function(r){
  if(!r.ok)throw Error('Failed');
  message.textContent='Sent!';
 })
 .catch(function(){
  message.textContent='Connection error';
  button.disabled=false;
 });
}

refreshStore();
setInterval(refreshStore,2000);
</script>
</main>
</body>
</html>
)STOREPAGE";

const char ADMIN_HTML[] PROGMEM = R"ADMINPAGE(
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Store Admin</title>
</head>
<body>

<h1>Store Admin</h1>

<form id="settings">

<h2>Product 1</h2>
<p>Name</p>
<input name="n0" maxlength="47">
<p>Price</p>
<input name="p0" maxlength="15">

<hr>

<h2>Product 2</h2>
<p>Name</p>
<input name="n1" maxlength="47">
<p>Price</p>
<input name="p1" maxlength="15">

<hr>

<h2>Product 3</h2>
<p>Name</p>
<input name="n2" maxlength="47">
<p>Price</p>
<input name="p2" maxlength="15">

<p><button type="submit">Save Products</button></p>
<p id="saveStatus"></p>

</form>

<hr>

<h2>Zelle QR Photo</h2>

<form id="photoForm">
<input type="file" name="photo"
accept="image/jpeg,image/png" required>
<button type="submit">Upload Photo</button>
</form>

<p id="photoStatus"></p>
<img id="preview" width="220" alt="QR">

<hr>

<h2>Payment Notifications</h2>

<p>Product 1: <span id="count0">0</span>
<strong id="alert0"></strong></p>

<p>Product 2: <span id="count1">0</span>
<strong id="alert1"></strong></p>

<p>Product 3: <span id="count2">0</span>
<strong id="alert2"></strong></p>

<button type="button" id="clear">Clear Notifications</button>

<p><a href="/">View Store</a></p>

<script>
var token='__TOKEN__';
var previousCounts=null;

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
  updatePreview(data);
 })
 .catch(function(e){
  document.getElementById('saveStatus').textContent=e.message;
 });
}

function updatePreview(data){
 var img=document.getElementById('preview');

 if(data.qr){
  img.hidden=false;
  img.src='/qr.'+data.qr+'?v='+data.revision;
 }else{
  img.hidden=true;
 }
}

document.getElementById('settings').onsubmit=function(e){
 e.preventDefault();

 var form=this;
 var button=form.querySelector('button');
 var status=document.getElementById('saveStatus');

 button.disabled=true;
 status.textContent='Saving...';

 var body=new URLSearchParams(new FormData(form));
 body.set('token',token);

 fetch('/api/save',{method:'POST',body:body})
 .then(function(r){
  if(!r.ok)return r.text().then(function(t){throw Error(t);});
  status.textContent='Saved!';
 })
 .catch(function(e){
  status.textContent='Save failed: '+e.message;
 })
 .then(function(){
  button.disabled=false;
 });
};

document.getElementById('photoForm').onsubmit=function(e){
 e.preventDefault();

 var form=this;
 var file=form.elements.photo.files[0];
 var status=document.getElementById('photoStatus');

 if(!file)return;

 if(!['image/jpeg','image/png'].includes(file.type)
    ||file.size>100000){
  status.textContent='Use JPG or PNG under 100 KB';
  return;
 }

 var button=form.querySelector('button');
 button.disabled=true;
 status.textContent='Uploading...';

 var body=new FormData(form);
 body.append('token',token);

 fetch('/api/upload',{method:'POST',body:body})
 .then(function(r){
  if(!r.ok)return r.text().then(function(t){throw Error(t);});
  status.textContent='Photo Saved!';
  return fetch('/api/admin-data',{cache:'no-store'});
 })
 .then(function(r){
  if(!r)return;
  return r.json();
 })
 .then(function(data){
  if(data)updatePreview(data);
 })
 .catch(function(e){
  status.textContent='Upload failed: '+e.message;
 })
 .then(function(){
  button.disabled=false;
 });
};

function checkPayments(){
 fetch('/api/count',{cache:'no-store'})
 .then(function(r){
  if(!r.ok)throw Error();
  return r.json();
 })
 .then(function(counts){
  counts.forEach(function(n,i){
   document.getElementById('count'+i).textContent=n;

   if(previousCounts!==null && n>previousCounts[i]){
    document.getElementById('alert'+i).textContent=
      'NEW PAYMENT SENT!';
   }
  });
  previousCounts=counts;
 })
 .catch(function(){});
}

document.getElementById('clear').onclick=function(){
 fetch('/api/clear',{
  method:'POST',
  body:new URLSearchParams({token:token})
 })
 .then(function(r){
  if(!r.ok)throw Error();
  previousCounts=[0,0,0];
  for(var i=0;i<3;i++){
   document.getElementById('count'+i).textContent='0';
   document.getElementById('alert'+i).textContent='';
  }
 })
 .catch(function(){
  alert('Could not clear notifications');
 });
};

loadAdmin();
checkPayments();
setInterval(checkPayments,2000);
</script>
</body>
</html>
)ADMINPAGE";

// ========================================
// STORAGE
// ========================================

void copyText(char* dest,size_t capacity,String value){
  value.trim();
  value.toCharArray(dest,capacity);
}

bool saveData(){
  EEPROM.put(0,store);
  return EEPROM.commit();
}

void loadData(){
  uint32_t savedMagic=0;
  EEPROM.get(0,savedMagic);

  if(savedMagic==MAGIC){
    EEPROM.get(0,store);
    return;
  }

  memset(&store,0,sizeof(store));
  store.magic=MAGIC;

  if(savedMagic==OLD_MAGIC){
    OldData old;
    EEPROM.get(0,old);

    memcpy(store.products[0].name,
           old.name,sizeof(old.name));

    memcpy(store.products[0].price,
           old.price,sizeof(old.price));

    store.products[0].payments=old.payments;
  }else{
    copyText(store.products[0].name,48,"Wooden Skate Radio");
    copyText(store.products[0].price,16,"75.00");
  }

  saveData();
}

// ========================================
// HELPERS
// ========================================

String jsonEscape(String s){
  s.replace("\\","\\\\");
  s.replace("\"","\\\"");
  s.replace("\n","\\n");
  s.replace("\r","\\r");
  s.replace("\t","\\t");
  return s;
}

bool adminAuth(){
  if(!server.authenticate(ADMIN_USER,ADMIN_PASS)){
    server.requestAuthentication();
    return false;
  }
  return true;
}

bool securePost(){
  if(!adminAuth())return false;

  if(server.arg("token")!=token){
    server.send(403,"text/plain","Invalid token");
    return false;
  }
  return true;
}

bool validPrice(String s){
  s.trim();

  if(s.length()==0 || s.length()>15)return false;

  bool dot=false;
  bool digit=false;
  int decimals=0;

  for(unsigned int i=0;i<s.length();i++){
    char c=s[i];

    if(c=='.'){
      if(dot)return false;
      dot=true;
    }else if(c>='0' && c<='9'){
      digit=true;
      if(dot)decimals++;
    }else{
      return false;
    }
  }

  return digit && decimals<=2 && s.toFloat()>0;
}

String productJSON(){
  String result="{\"revision\":";
  result+=String(revision);
  result+=",\"qr\":";

  if(fsReady && LittleFS.exists("/qr.jpg"))
    result+="\"jpg\"";
  else if(fsReady && LittleFS.exists("/qr.png"))
    result+="\"png\"";
  else
    result+="\"\"";

  result+=",\"products\":[";

  for(int i=0;i<3;i++){
    if(i)result+=",";

    result+="{\"name\":\"";
    result+=jsonEscape(store.products[i].name);
    result+="\",\"price\":\"";
    result+=jsonEscape(store.products[i].price);
    result+="\"}";
  }

  result+="]}";
  return result;
}

// ========================================
// WEB PAGES
// ========================================

void storefront(){
  server.send_P(
    200,
    PSTR("text/html; charset=utf-8"),
    STORE_HTML
  );
}

void adminPage(){
  if(!adminAuth())return;

  String page=FPSTR(ADMIN_HTML);
  page.replace("__TOKEN__",token);

  server.send(200,"text/html; charset=utf-8",page);
}

// ========================================
// PRODUCT API
// ========================================

void productAPI(){
  server.sendHeader("Cache-Control","no-store");
  server.send(200,"application/json",productJSON());
}

void adminData(){
  if(!adminAuth())return;
  productAPI();
}

// ========================================
// SAVE PRODUCTS
// ========================================

void saveProducts(){
  if(!securePost())return;

  for(int i=0;i<3;i++){
    String name=server.arg("n"+String(i));
    String price=server.arg("p"+String(i));

    name.trim();
    price.trim();

    if(name.length()>47 || price.length()>15){
      server.send(400,"text/plain","Field too long");
      return;
    }

    if(name.length()>0 && !validPrice(price)){
      server.send(400,"text/plain","Invalid price");
      return;
    }
  }

  for(int i=0;i<3;i++){
    copyText(
      store.products[i].name,
      sizeof(store.products[i].name),
      server.arg("n"+String(i))
    );

    copyText(
      store.products[i].price,
      sizeof(store.products[i].price),
      server.arg("p"+String(i))
    );
  }

  if(!saveData()){
    server.send(500,"text/plain","EEPROM save failed");
    return;
  }

  revision++;
  server.send(200,"text/plain","Saved");
}

// ========================================
// PAYMENT NOTIFICATIONS
// ========================================

void paymentSent(){
  String raw=server.arg("id");

  if(raw.length()!=1 || raw[0]<'0' || raw[0]>'2'){
    server.send(400,"text/plain","Invalid product");
    return;
  }

  int id=raw[0]-'0';

  if(store.products[id].name[0]=='\0'){
    server.send(400,"text/plain","Unavailable");
    return;
  }

  uint32_t previous=store.products[id].payments;
  store.products[id].payments++;

  if(!saveData()){
    store.products[id].payments=previous;
    server.send(500,"text/plain","Save failed");
    return;
  }

  server.send(200,"text/plain","OK");
}

void paymentCounts(){
  if(!adminAuth())return;

  String result="[";

  for(int i=0;i<3;i++){
    if(i)result+=",";
    result+=String(store.products[i].payments);
  }

  result+="]";

  server.sendHeader("Cache-Control","no-store");
  server.send(200,"application/json",result);
}

void clearPayments(){
  if(!securePost())return;

  uint32_t previous[3];

  for(int i=0;i<3;i++){
    previous[i]=store.products[i].payments;
    store.products[i].payments=0;
  }

  if(!saveData()){
    for(int i=0;i<3;i++)
      store.products[i].payments=previous[i];

    server.send(500,"text/plain","Save failed");
    return;
  }

  server.send(200,"text/plain","Cleared");
}

// ========================================
// QR PHOTO UPLOAD
// ========================================

void handleUpload(){
  HTTPUpload& u=server.upload();

  if(u.status==UPLOAD_FILE_START){
    uploadOK=false;
    uploadSize=0;
    uploadExtension="";

    if(!server.authenticate(ADMIN_USER,ADMIN_PASS))
      return;

    if(!fsReady)return;

    String filename=u.filename;
    filename.toLowerCase();

    if(filename.endsWith(".jpg") ||
       filename.endsWith(".jpeg")){
      uploadExtension="jpg";
    }else if(filename.endsWith(".png")){
      uploadExtension="png";
    }else{
      return;
    }

    LittleFS.remove("/qr.tmp");
    photoFile=LittleFS.open("/qr.tmp","w");
    uploadOK=(bool)photoFile;
  }

  else if(u.status==UPLOAD_FILE_WRITE){
    if(!uploadOK)return;

    if(uploadSize+u.currentSize>MAX_PHOTO){
      uploadOK=false;
      photoFile.close();
      LittleFS.remove("/qr.tmp");
      return;
    }

    size_t written=photoFile.write(
      u.buf,u.currentSize
    );

    if(written!=u.currentSize){
      uploadOK=false;
      photoFile.close();
      LittleFS.remove("/qr.tmp");
      return;
    }

    uploadSize+=written;
    yield();
  }

  else if(u.status==UPLOAD_FILE_END){
    if(photoFile)photoFile.close();

    if(!uploadOK || uploadSize==0){
      uploadOK=false;
      LittleFS.remove("/qr.tmp");
      return;
    }

    String destination=
      uploadExtension=="png"?"/qr.png":"/qr.jpg";

    LittleFS.remove(destination);

    if(!LittleFS.rename("/qr.tmp",destination)){
      uploadOK=false;
      LittleFS.remove("/qr.tmp");
      return;
    }

    if(uploadExtension=="png")
      LittleFS.remove("/qr.jpg");
    else
      LittleFS.remove("/qr.png");

    revision++;
    uploadOK=true;
  }

  else if(u.status==UPLOAD_FILE_ABORTED){
    if(photoFile)photoFile.close();
    LittleFS.remove("/qr.tmp");
    uploadOK=false;
  }
}

void uploadComplete(){
  if(!adminAuth())return;

  if(server.arg("token")!=token){
    server.send(403,"text/plain","Invalid token");
    return;
  }

  if(uploadOK)
    server.send(200,"text/plain","Uploaded");
  else
    server.send(400,"text/plain","Upload failed");
}

void serveQR(const char* path,const char* type){
  if(!fsReady){
    server.send(404,"text/plain","Not found");
    return;
  }

  File file=LittleFS.open(path,"r");

  if(!file){
    server.send(404,"text/plain","Not found");
    return;
  }

  server.sendHeader("Cache-Control","no-store");
  server.streamFile(file,type);
  file.close();
}

// ========================================
// SETUP
// ========================================

void setup(){
  Serial.begin(115200);
  delay(200);

  EEPROM.begin(512);
  loadData();

  fsReady=LittleFS.begin();

  randomSeed(ESP.getCycleCount());

  token=String(ESP.getChipId(),HEX)+
        String(random(0x7FFFFFFF),HEX);

  WiFi.persistent(false);
  WiFi.mode(WIFI_AP);
  WiFi.softAP(WIFI_NAME,WIFI_PASS);

  server.on("/",HTTP_GET,storefront);
  server.on("/admin",HTTP_GET,adminPage);

  server.on("/api/products",HTTP_GET,productAPI);
  server.on("/api/admin-data",HTTP_GET,adminData);
  server.on("/api/save",HTTP_POST,saveProducts);
  server.on("/api/payment",HTTP_POST,paymentSent);
  server.on("/api/count",HTTP_GET,paymentCounts);
  server.on("/api/clear",HTTP_POST,clearPayments);

  server.on("/api/upload",HTTP_POST,
            uploadComplete,handleUpload);

  server.on("/qr.jpg",HTTP_GET,[](){
    serveQR("/qr.jpg","image/jpeg");
  });

  server.on("/qr.png",HTTP_GET,[](){
    serveQR("/qr.png","image/png");
  });

  server.onNotFound([](){
    server.send(404,"text/plain","Not found");
  });

  server.begin();

  Serial.println("Store ready");
  Serial.println(WiFi.softAPIP());
}

void loop(){
  server.handleClient();
  delay(2);
}
