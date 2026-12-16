
{`/*
  THERMAL CONTROLLER
  ESP8266 NodeMCU / D1 Mini
  Bench-test firmware, not approved for wearing.

  D1 GPIO5  - Peltier/heater MOSFET signal
  D2 GPIO4  - DHT11 ambient sensor
  D5 GPIO14 - DS18B20 hot-side sensor
  D6 GPIO12 - DS18B20 contact-side sensor

  Fan: independently powered, continuously ON.

  IMPORTANT:
  HEATER_HARDWARE_VALIDATED is false by default.
  Never enable without independent thermal protection,
  tested switching hardware and a safe power supply.
*/

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <DHT.h>
#include <OneWire.h>
#include <DallasTemperature.h>
#include <math.h>

#define HEATER_PIN D1
#define AMBIENT_PIN D2
#define HOT_PIN D5
#define CONTACT_PIN D6

#define DHTTYPE DHT11

// Set true ONLY after independent hardware validation.
const bool HEATER_HARDWARE_VALIDATED = false;

// Active-high, 3.3V-compatible MOSFET driver.
const int HEATER_ON = HIGH;
const int HEATER_OFF = LOW;

// Conservative prototype settings, not certified limits.
const float HOT_LIMIT_C = 45.0;
const float CONTACT_LIMIT_C = 40.0;
const float MIN_TARGET_C = 15.0;
const float MAX_TARGET_C = 30.0;
const float HYSTERESIS_C = 1.0;

const unsigned long SAMPLE_MS = 2500;
const unsigned long MIN_OFF_MS = 30000;

const char* AP_NAME = "Thermal-Controller";
const char* AP_PASSWORD = "ChangeMe8266!";

DHT dht(AMBIENT_PIN, DHTTYPE);

OneWire hotWire(HOT_PIN);
OneWire contactWire(CONTACT_PIN);

DallasTemperature hotSensor(&hotWire);
DallasTemperature contactSensor(&contactWire);

ESP8266WebServer server(80);

float ambientC = NAN;
float humidity = NAN;
float hotC = NAN;
float contactC = NAN;
float targetC = 24.0;

bool heaterOn = false;
bool armed = false;
bool faultLatched = false;
bool readingsValid = false;

String faultMessage = "None";

unsigned long lastSample = 0;
unsigned long lastOff = 0;

void setHeater(bool enabled) {
  if (!HEATER_HARDWARE_VALIDATED) enabled = false;
  if (faultLatched || !armed || !readingsValid) enabled = false;

  if (enabled != heaterOn) {
    digitalWrite(HEATER_PIN, enabled ? HEATER_ON : HEATER_OFF);
    heaterOn = enabled;

    if (!enabled) lastOff = millis();
  }
}

void latchFault(const String& reason) {
  armed = false;
  faultLatched = true;
  faultMessage = reason;
  setHeater(false);
}

bool validDS(float value) {
  return isfinite(value) &&
         value != DEVICE_DISCONNECTED_C &&
         value != 85.0 &&
         value >= -55.0 &&
         value <= 125.0;
}

void readSensors() {
  hotSensor.requestTemperatures();
  contactSensor.requestTemperatures();

  hotC = hotSensor.getTempCByIndex(0);
  contactC = contactSensor.getTempCByIndex(0);
  ambientC = dht.readTemperature();
  humidity = dht.readHumidity();

  readingsValid =
    validDS(hotC) &&
    validDS(contactC) &&
    isfinite(ambientC) &&
    isfinite(humidity);

  if (!readingsValid) {
    latchFault("Temperature sensor failure");
    return;
  }

  if (hotC >= HOT_LIMIT_C) {
    latchFault("Hot-side overtemperature");
    return;
  }

  if (contactC >= CONTACT_LIMIT_C) {
    latchFault("Contact-side overtemperature");
    return;
  }
}

void controlHeater() {
  if (!armed || faultLatched || !readingsValid ||
      !HEATER_HARDWARE_VALIDATED) {
    setHeater(false);
    return;
  }

  // Heating mode: use the contact-side temperature.
  if (contactC >= targetC) {
    setHeater(false);
  } else if (
    contactC <= targetC - HYSTERESIS_C &&
    !heaterOn &&
    millis() - lastOff >= MIN_OFF_MS
  ) {
    setHeater(true);
  }
}

String numberOrDash(float value) {
  if (!isfinite(value)) return "--";
  return String(value, 1);
}

void handleStatus() {
  String json = "{";

  json += "\\"ambient\\":\\"" + numberOrDash(ambientC) + "\\",";
  json += "\\"humidity\\":\\"" + numberOrDash(humidity) + "\\",";
  json += "\\"hot\\":\\"" + numberOrDash(hotC) + "\\",";
  json += "\\"contact\\":\\"" + numberOrDash(contactC) + "\\",";
  json += "\\"target\\":" + String(targetC, 1) + ",";
  json += "\\"heater\\":" + String(heaterOn ? "true" : "false") + ",";
  json += "\\"armed\\":" + String(armed ? "true" : "false") + ",";
  json += "\\"fault\\":" + String(faultLatched ? "true" : "false") + ",";
  json += "\\"validated\\":" +
          String(HEATER_HARDWARE_VALIDATED ? "true" : "false") + ",";
  json += "\\"message\\":\\"" + faultMessage + "\\"";

  json += "}";

  server.send(200, "application/json", json);
}

void handleSet() {
  if (!server.hasArg("target")) {
    server.send(400, "text/plain", "Missing target");
    return;
  }

  float requested = server.arg("target").toFloat();

  if (!isfinite(requested) ||
      requested < MIN_TARGET_C ||
      requested > MAX_TARGET_C) {
    server.send(400, "text/plain", "Invalid temperature");
    return;
  }

  targetC = requested;
  controlHeater();
  server.send(200, "text/plain", "Target updated");
}

void handleArm() {
  if (!HEATER_HARDWARE_VALIDATED ||
      faultLatched || !readingsValid) {
    server.send(403, "text/plain", "Safety lock active");
    return;
  }

  armed = true;
  controlHeater();
  server.send(200, "text/plain", "Armed");
}

void handleStop() {
  armed = false;
  setHeater(false);
  server.send(200, "text/plain", "Stopped");
}

void handleRoot() {
  String html = R"HTML(
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Thermal Controller</title>
<style>
body{font-family:Arial,sans-serif;background:#101827;color:#fff;
margin:0;padding:20px}
main{max-width:480px;margin:auto}
h1{font-size:26px}
.card{background:#1d2939;padding:18px;border-radius:14px;
margin:12px 0}
.value{font-size:28px;font-weight:bold}
label{display:block;margin-bottom:12px}
input{width:100%}
button{border:0;border-radius:9px;padding:13px 18px;
margin:6px 4px 6px 0;background:#38bdf8;color:#08111e;
font-weight:bold}
.stop{background:#fb7185}
small{color:#cbd5e1}
</style>
</head>
<body>
<main>
<h1>Thermal Controller</h1>
<div class="card">Ambient <div class="value" id="ambient">--</div></div>
<div class="card">Humidity <div class="value" id="humidity">--</div></div>
<div class="card">Hot side <div class="value" id="hot">--</div></div>
<div class="card">Contact side <div class="value" id="contact">--</div></div>
<div class="card">
<label>Target: <strong id="targetValue">24</strong> C</label>
<input id="target" type="range" min="15" max="30" step="1"
value="24" oninput="targetValue.textContent=this.value">
<button onclick="saveTarget()">Save target</button>
</div>
<div class="card">
<div id="state">Loading...</div>
<button onclick="command('arm')">Arm</button>
<button class="stop" onclick="command('stop')">STOP</button>
<p><small>Heater locked until hardware is validated.
Fan must have independent power.</small></p>
</div>
</main>
<script>
async function command(action){
 const r=await fetch('/'+action,{method:'POST'});
 alert(await r.text());
 refresh();
}
async function saveTarget(){
 const v=document.getElementById('target').value;
 const r=await fetch('/set',{
 method:'POST',
 headers:{'Content-Type':'application/x-www-form-urlencoded'},
 body:'target='+encodeURIComponent(v)
 });
 alert(await r.text());
 refresh();
}
async function refresh(){
 try{
  const r=await fetch('/status');
  const d=await r.json();
  for(const key of ['ambient','humidity','hot','contact']){
   document.getElementById(key).textContent=
    d[key]+(key==='humidity'?' %':' C');
  }
  document.getElementById('state').textContent=
   'Heater: '+(d.heater?'ON':'OFF')+
   ' | Armed: '+d.armed+
   ' | Hardware validated: '+d.validated+
   ' | Fault: '+d.message;
 }catch(e){
  document.getElementById('state').textContent='Connection lost';
 }
}
refresh();
setInterval(refresh,3000);
</script>
</body>
</html>
)HTML";

  server.send(200, "text/html", html);
}

void setup() {
  // Drive OFF before setting pin as output.
  digitalWrite(HEATER_PIN, HEATER_OFF);
  pinMode(HEATER_PIN, OUTPUT);

  Serial.begin(115200);
  dht.begin();

  hotSensor.begin();
  contactSensor.begin();

  hotSensor.setResolution(10);
  contactSensor.setResolution(10);

  // First sampling cycle happens immediately.
  lastSample = millis() - SAMPLE_MS;
  lastOff = millis();

  WiFi.mode(WIFI_AP);
  WiFi.softAP(AP_NAME, AP_PASSWORD);

  server.on("/", HTTP_GET, handleRoot);
  server.on("/status", HTTP_GET, handleStatus);
  server.on("/set", HTTP_POST, handleSet);
  server.on("/arm", HTTP_POST, handleArm);
  server.on("/stop", HTTP_POST, handleStop);

  server.begin();

  Serial.println("Thermal Controller started");
  Serial.println(WiFi.softAPIP());
}

void loop() {
  server.handleClient();

  if (millis() - lastSample >= SAMPLE_MS) {
    lastSample = millis();

    readSensors();
    controlHeater();

    Serial.print("Ambient: ");
    Serial.print(ambientC);
    Serial.print(" | Hot: ");
    Serial.print(hotC);
    Serial.print(" | Contact: ");
    Serial.print(contactC);
    Serial.print(" | Heater: ");
    Serial.println(heaterOn ? "ON" : "OFF");
  }

  yield();
}
`}
