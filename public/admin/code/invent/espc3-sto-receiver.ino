
#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* WIFI_NAME = "CLAYS-GADGET-SHOP";
const char* WIFI_PASS = "ClayStore2026";
const char* RECEIVER_KEY = "ChangeThisReceiverKey4827";

const char* PENDING_URL =
  "http://192.168.4.1/api/pending";
const char* ACK_URL =
  "http://192.168.4.1/api/ack";

const int BUTTON_PIN = 18;
const int LED_PIN = 19;
const int BUZZER_PIN = 23;

uint32_t activeOrder = 0;
bool alerting = false;
bool lastButton = HIGH;

unsigned long lastPoll = 0;
unsigned long lastReconnect = 0;
unsigned long lastBlink = 0;
unsigned long lastButtonTime = 0;

bool outputState = false;

void pollOrders() {
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClient client;
  HTTPClient http;
  http.setTimeout(1200);

  if (!http.begin(client, PENDING_URL)) return;
  http.addHeader("X-Receiver-Key", RECEIVER_KEY);

  int code = http.GET();

  if (code == 200) {
    JsonDocument doc;
    if (deserializeJson(doc, http.getString()) == DeserializationError::Ok) {
      bool pending = doc["pending"] | false;

      if (pending) {
        uint32_t id = doc["order"]["id"] | 0;

        if (id > 0 && id != activeOrder) {
          activeOrder = id;
          Serial.printf("New order #%lu\n",
                        (unsigned long)id);
          Serial.println(
            doc["order"]["product"].as<String>());
          Serial.println(
            doc["order"]["customer"].as<String>());
        }

        if (id > 0) alerting = true;
      } else {
        activeOrder = 0;
        alerting = false;
      }
    }
  }

  http.end();
}

void acknowledge() {
  if (!alerting || activeOrder == 0) return;
  if (WiFi.status() != WL_CONNECTED) return;

  WiFiClient client;
  HTTPClient http;
  http.setTimeout(1500);

  if (!http.begin(client, ACK_URL)) return;

  http.addHeader("X-Receiver-Key", RECEIVER_KEY);
  http.addHeader("Content-Type",
                 "application/x-www-form-urlencoded");

  int code = http.POST("id=" + String(activeOrder));
  String result = http.getString();
  http.end();

  if (code == 200 && result == "ACK_OK") {
    Serial.println("Acknowledged");
    alerting = false;
    activeOrder = 0;
    outputState = false;
    digitalWrite(LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW);
    lastPoll = 0;
  } else {
    Serial.println("ACK failed");
  }
}

void updateOutputs() {
  if (!alerting) {
    digitalWrite(LED_PIN, LOW);
    digitalWrite(BUZZER_PIN, LOW);
    return;
  }

  if (millis() - lastBlink >= 400) {
    lastBlink = millis();
    outputState = !outputState;
    digitalWrite(LED_PIN, outputState);
    digitalWrite(BUZZER_PIN, outputState);
  }
}

void setup() {
  Serial.begin(115200);

  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
  pinMode(BUZZER_PIN, OUTPUT);

  digitalWrite(LED_PIN, LOW);
  digitalWrite(BUZZER_PIN, LOW);

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.begin(WIFI_NAME, WIFI_PASS);
}

void loop() {
  unsigned long now = millis();

  if (WiFi.status() != WL_CONNECTED) {
    if (now - lastReconnect >= 5000) {
      lastReconnect = now;
      WiFi.reconnect();
    }
  } else if (now - lastPoll >= 1000) {
    lastPoll = now;
    pollOrders();
  }

  bool button = digitalRead(BUTTON_PIN);

  if (lastButton == HIGH && button == LOW &&
      now - lastButtonTime > 250) {
    lastButtonTime = now;
    acknowledge();
  }

  lastButton = button;
  updateOutputs();
  delay(10);
}
