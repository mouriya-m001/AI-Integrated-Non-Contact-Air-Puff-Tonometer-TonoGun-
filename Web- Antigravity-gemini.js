<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TonoGun Serial Monitor</title>

  <style>
    body {
      font-family: Arial, sans-serif;
      background: #f4f6f9;
      margin: 0;
      padding: 20px;
    }

    .container {
      max-width: 800px;
      margin: auto;
      background: white;
      padding: 20px;
      border-radius: 10px;
      box-shadow: 0 2px 10px rgba(0,0,0,0.1);
    }

    h1 {
      text-align: center;
      color: #333;
    }

    .controls {
      display: flex;
      gap: 10px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    button {
      padding: 10px 20px;
      border: none;
      border-radius: 5px;
      cursor: pointer;
      font-size: 14px;
    }

    .connect {
      background: #28a745;
      color: white;
    }

    .disconnect {
      background: #dc3545;
      color: white;
    }

    .status {
      margin-top: 10px;
      font-weight: bold;
    }

    .card {
      background: #fafafa;
      padding: 15px;
      border-radius: 8px;
      margin-top: 15px;
      border: 1px solid #ddd;
    }

    .value {
      font-size: 24px;
      color: #007bff;
      margin-top: 5px;
    }

    .log {
      margin-top: 20px;
      height: 200px;
      overflow-y: auto;
      background: black;
      color: #00ff00;
      padding: 10px;
      border-radius: 5px;
      font-family: monospace;
    }

    select {
      padding: 10px;
    }
  </style>
</head>
<body>

  <div class="container">
    <h1>TonoGun Serial Dashboard</h1>

    <div class="controls">
      <button class="connect" id="connectBtn">Connect Arduino</button>
      <button class="disconnect" id="disconnectBtn">Disconnect</button>

      <select id="baudRate">
        <option value="9600">9600</option>
        <option value="115200">115200</option>
      </select>
    </div>

    <div class="status" id="connectionStatus">
      Status: Not Connected
    </div>

    <div class="card">
      <h3>IOP Value</h3>
      <div class="value" id="iopValue">-- mmHg</div>
    </div>

    <div class="card">
      <h3>Voltage</h3>
      <div class="value" id="voltageValue">-- V</div>
    </div>

    <div class="card">
      <h3>Raw Sensor</h3>
      <div class="value" id="rawValue">--</div>
    </div>

    <div class="card">
      <h3>Status</h3>
      <div class="value" id="statusValue">Waiting...</div>
    </div>

    <div class="log" id="serialLog"></div>
  </div>

  <script>

    class ArduinoSerial {
      constructor() {
        this.port = null;
        this.reader = null;
        this.isConnected = false;
        this.buffer = '';
        this.onDataCallback = null;
        this.baudRate = 9600;

        if (this.isAvailable()) {
          navigator.serial.addEventListener('disconnect', () => {
            this.disconnect();
          });
        }
      }

      isAvailable() {
        return 'serial' in navigator;
      }

      setBaudRate(rate) {
        this.baudRate = parseInt(rate);
      }

      async connect() {
        try {
          this.port = await navigator.serial.requestPort();

          await this.port.open({
            baudRate: this.baudRate,
            dataBits: 8,
            stopBits: 1,
            parity: 'none',
            bufferSize: 255
          });

          this.isConnected = true;

          updateConnectionStatus(true);
          addLog('Arduino connected successfully');

          this.readLoop();

        } catch (error) {
          console.error(error);
          alert('Connection failed');
        }
      }

      async readLoop() {
        while (this.port.readable && this.isConnected) {
          this.reader = this.port.readable.getReader();

          try {
            while (true) {
              const { value, done } = await this.reader.read();

              if (done) {
                break;
              }

              const text = new TextDecoder().decode(value);
              this.buffer += text;

              const lines = this.buffer.split('\n');
              this.buffer = lines.pop();

              for (const line of lines) {
                const cleanedLine = line.trim();

                if (cleanedLine) {
                  this.processLine(cleanedLine);
                }
              }
            }
          }
          catch (error) {
            console.error(error);
          }
          finally {
            this.reader.releaseLock();
          }
        }
      }

      processLine(line) {
        addLog(line);

        const data = {
          raw: null,
          voltage: null,
          iop: null,
          status: null
        };

        const iopMatch = line.match(/IOP:\s*([\d.]+)/i);
        if (iopMatch) {
          data.iop = parseFloat(iopMatch[1]);
        }

        const rawMatch = line.match(/Raw:\s*(\d+)/i);
        if (rawMatch) {
          data.raw = parseInt(rawMatch[1]);
        }

        const voltageMatch = line.match(/Voltage:\s*([\d.]+)/i);
        if (voltageMatch) {
          data.voltage = parseFloat(voltageMatch[1]);
        }

        const statusMatch = line.match(/Status:\s*(.+)$/i);
        if (statusMatch) {
          data.status = statusMatch[1];
        }

        updateUI(data);
      }

      async disconnect() {
        this.isConnected = false;

        try {
          if (this.reader) {
            await this.reader.cancel();
            this.reader.releaseLock();
          }

          if (this.port) {
            await this.port.close();
          }
        }
        catch (error) {
          console.error(error);
        }

        updateConnectionStatus(false);
        addLog('Disconnected');
      }
    }

    const arduino = new ArduinoSerial();

    const connectBtn = document.getElementById('connectBtn');
    const disconnectBtn = document.getElementById('disconnectBtn');
    const baudRateSelect = document.getElementById('baudRate');

    connectBtn.addEventListener('click', async () => {
      arduino.setBaudRate(baudRateSelect.value);
      await arduino.connect();
    });

    disconnectBtn.addEventListener('click', async () => {
      await arduino.disconnect();
    });

    function updateConnectionStatus(connected) {
      const status = document.getElementById('connectionStatus');

      if (connected) {
        status.innerHTML = 'Status: Connected';
        status.style.color = 'green';
      } else {
        status.innerHTML = 'Status: Not Connected';
        status.style.color = 'red';
      }
    }

    function updateUI(data) {

      if (data.iop !== null) {
        document.getElementById('iopValue').innerHTML = data.iop + ' mmHg';
      }

      if (data.voltage !== null) {
        document.getElementById('voltageValue').innerHTML = data.voltage + ' V';
      }

      if (data.raw !== null) {
        document.getElementById('rawValue').innerHTML = data.raw;
      }

      if (data.status !== null) {
        document.getElementById('statusValue').innerHTML = data.status;
      }
    }

    function addLog(message) {
      const log = document.getElementById('serialLog');
      log.innerHTML += message + '<br>';
      log.scrollTop = log.scrollHeight;
    }

  </script>

</body>
</html>
