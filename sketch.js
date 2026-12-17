/*
ml5 Servo Example 4: Open Mouth and Distance
Sleeping Robot 

Currently in use: Head and body only.
Servo 0: Unused, kept at 90° as a placeholder.
Servo 1: Head
Servo 2: Body
Servo 3: Hand (Save for future)
Servo 4: no using 
Servo 5: no using 
*/

// ==== SERVO 1 of 5 ====
let port;
let connectButton;
let lastLine = '';
let featherSays = '';
let lastSend = 0;
let sendEvery = 30;
// ==== end of SERVO 1 ====

let hand = 90;
let head = 180;
let mouthIsOpen = false;

// Camera
let video;
let videoX = 20;
let videoY = 140;
let videoW = 640;
let videoH = 480;

let mouthThreshold = 10;

// head 
// false: 0~180
// true: 
let reverseHead = false;

// Reduce head jitter.
let headSmooth = 0.08;
let headDeadZone = 5;
let headSpeed = 20;

let headMin = 120;
let headMax = 180;
let headRest = 180;
let smoothHeadX = null;
let headTarget = 180;

// body 
const bodyDown = 60;
const bodyUp = 170;
let body = bodyDown;

const sleepDelayMs = 5000;
let sitUpDuration = 4500;
let lieDownDuration = 5000;

let bodyTarget = bodyDown;
let bodyStart = bodyDown;
let bodyElapsed = 0;
let bodyDuration = 4500;
let bodyMoving = false;
const headRestSettleMs = 300;
let headRestSince = null;

//  keep pose for 2 sec after no face
let faceLostDelay = 2000;
let lastFaceSeen = -Infinity;
let lastDetectionTime = -Infinity;

// smooth
let faceMesh;
let faces = [];
let faceWidth = 0;
let mouthOpen = 0;

// Set up the canvas, serial button, and face tracking.
async function setup() {
  createCanvas(windowWidth, windowHeight);
  angleMode(DEGREES);
  textFont('sans-serif');

  // ==== SERVO 2 of 5 ====
  connectButton = createButton('Connect');
  connectButton.position(20, 20);
  connectButton.mousePressed(connectOrDisconnect);

  if ('serial' in navigator) {
    port = createSerial();
  }
  // ==== end of SERVO 2 ====

  background(245);
  fill(110);
  textSize(18);
  text(
    'Loading the model...',
    videoX,
    videoY + 30
  );

  faceMesh = await ml5.faceMesh({
    maxFaces: 1,
    flipped: true
  });
  video = createCapture(VIDEO, {
    flipped: true
  });
  video.size(videoW, videoH);
  video.hide();
  faceMesh.detectStart(video, gotFaces);
}

// ml5 calls this every time it has tracked a new frame
// Measure the face and mouth. Smooth horizontal tracking.
function gotFaces(results) {
  faces = results;
  lastDetectionTime = millis();
  if (!faces.length) return;
  const face = faces[0];
  if (!face?.keypoints) { faces = []; return; }
    let sideA = face.keypoints[234];   // one side of the face
    let sideB = face.keypoints[454];   // the other side
    let lipTop = face.keypoints[13];   // the middle of the upper lip
    let lipBottom = face.keypoints[14]; // the middle of the lower lip
    if (!sideA || !sideB || !lipTop || !lipBottom) { faces = []; return; }
    faceWidth = dist(sideA.x, sideA.y, sideB.x, sideB.y);
    mouthOpen = dist(lipTop.x, lipTop.y, lipBottom.x, lipBottom.y) / faceWidth * 100;
    // Face width can be hard to measure reliably during head turns
    // change to track the face's X position
    const x = (sideA.x + sideB.x) / 2;
    if (!Number.isFinite(x) || !Number.isFinite(mouthOpen)) { faces = []; return; }
    smoothHeadX = millis() - lastFaceSeen > faceLostDelay ? x : lerp(smoothHeadX, x, headSmooth);
    lastFaceSeen = lastDetectionTime;
}

// Update the display and servos. Turn the head only when upright.
function draw() {
  background(245);

  // ★ MODIFIED
  if (!video) {
    return;
  }

  let dt = constrain(deltaTime, 0, 100);
  let liveFace =
    faces.length > 0 &&
    millis() - lastDetectionTime < 500 &&
    millis() - lastFaceSeen < 500;
  let faceVisible =
    millis() - lastFaceSeen < faceLostDelay;

  // ---- Camera picture ----
  push();
  translate(videoX, videoY);
  image(video, 0, 0, videoW, videoH);

  if (liveFace) {
    let face = faces[0];
    let sideA = face.keypoints[234];
    let sideB = face.keypoints[454];
    let lipTop = face.keypoints[13];
    let lipBottom = face.keypoints[14];
    mouthIsOpen = mouthOpen > mouthThreshold;

    // the two measurements and their points
    stroke(255, 200, 0);
    strokeWeight(3);
    line(sideA.x, sideA.y, sideB.x, sideB.y);
    line(lipTop.x, lipTop.y, lipBottom.x, lipBottom.y);
    drawPoint(sideA, '234', 30, 120, 220);
    drawPoint(sideB, '454', 30, 120, 220);
    drawPoint(lipTop, '13', 230, 80, 60);
    drawPoint(lipBottom, '14', 230, 80, 60);

    drawLabel(
      'face width ' + round(faceWidth) + ' px',
      15,
      videoH - 80
    );
    drawLabel(
      'mouth ' + round(mouthOpen) + '%',
      15,
      videoH - 50
    );

    //traking head
    let newHead = map(smoothHeadX, 0, videoW, reverseHead ? 180 : 0, reverseHead ? 0 : 180);
    newHead = constrain(
      newHead,
      headMin,
      headMax
    );
    if (newHead === headMin || newHead === headMax || abs(newHead - headTarget) >= headDeadZone) {
      headTarget = newHead;
    }

    stroke(40, 200, 100);
    strokeWeight(3);
    line(
      smoothHeadX,
      0,
      smoothHeadX,
      videoH
    );
    drawLabel(
      'Camera X: ' + round(smoothHeadX),
      15,
      videoH - 20
    );
  } else {
    if (!faceVisible) {
      mouthIsOpen = false;
      headTarget = head;
      drawLabel(
        'No face found',
        15,
        videoH - 20
      );
    } else {
      headTarget = head;
      drawLabel(
        'Holding position...',
        15,
        videoH - 20
      );
    }
  }
  pop();

  updateBody(dt, liveFace);
  if (bodyTarget === bodyDown) {
    headTarget = headRest;
  } else if (bodyMoving || body !== bodyUp || !liveFace) {
    headTarget = head;
  }

  // gpt 6.3astra - Limit head movement to 20 degrees per second.
  let headStep = headSpeed * dt / 1000;
  head = moveTowards(
    head,
    headTarget,
    headStep
  );
  head = constrain(
    head,
    headMin,
    headMax
  );

  drawServos();

  // ==== SERVO 3 of 5 ====
  if (port) {
    readFromFeather();
    sendAngles();
  }
  // ==== end of SERVO 3 ====

  drawStatusBar(
    'Sleeping Robot - Camera X Tracking'
  );
}

// Sit up when a face appears. After 5 s without a face, return the head to rest.
// Wait 300 ms, then ease the body down.
function updateBody(dt, liveFace) {
  const now = millis();
  let newTarget = bodyTarget;
  if (liveFace) newTarget = bodyUp;
  else if (now - lastFaceSeen >= sleepDelayMs) newTarget = bodyDown;

  if (newTarget !== bodyTarget) {
    bodyStart = body;
    bodyTarget = newTarget;
    headRestSince = null;
    bodyElapsed = 0;
    bodyDuration = bodyTarget === bodyUp ? sitUpDuration : lieDownDuration;
    bodyMoving = true;
  }

  // wait for head back then laydown
  // gpt 6.3astra - Wait 300 ms at rest before lying down.
  if (bodyMoving && bodyTarget === bodyDown) {
    if (head !== headRest) {
      headRestSince = null;
      return;
    }
    if (headRestSince === null) headRestSince = now;
    if (now - headRestSince < headRestSettleMs) return;
  }

  // slow slow 
  // gpt 6.3astra - Ease the body into and out of each movement.
  if (bodyMoving) {
    bodyElapsed += dt;
    let progress = constrain(
      bodyElapsed / bodyDuration,
      0,
      1
    );
    let eased =
      progress * progress *
      (3 - 2 * progress);

    body = lerp(
      bodyStart,
      bodyTarget,
      eased
    );
    body = constrain(
      body,
      min(bodyDown, bodyUp),
      max(bodyDown, bodyUp)
    );

    if (progress >= 1) {
      body = bodyTarget;
      bodyMoving = false;
    }
  }
}

// Smooth Smooth
// Move one step toward the target without overshooting
function moveTowards(current, target, maxStep) {
  let difference = target - current;
  if (abs(difference) <= maxStep) {
    return target;
  }
  return current +
    Math.sign(difference) * maxStep;
}

// ==== SERVO 4 of 5 ==== no using
// Pack four angles for serial output. Only the head and body are in use.
// Reserve the hand channel for future use (mouth open 130°, closed 90°).
function packageServoVals() {
  // Servo 1: Head
  let value1 = constrain(round(head), headMin, headMax);

  // Servo 2: Body
  let value2 = constrain(round(body), bodyDown, bodyUp);

  // Servo 3: Hand (Save for future)
  let value3;
  if (mouthIsOpen) {
    value3 = 130;
    hand = 130;
  } else {
    value3 = 90;
    hand = 90;
  }

  let values = [
    // Servo 0: Unused, kept at 90° as a placeholder.
    90, // Keep channel 0 at its original rest angle.
    value1,
    value2,
    value3
  ];
  let fallback = [
    90,
    headRest,
    bodyDown,
    90
  ];

  // Replace invalid angles with defaults and limit values to 0–180°.
  values = values.map((value, index) => {
    if (!Number.isFinite(value)) {
      return fallback[index];
    }
    return constrain(round(value), 0, 180);
  });

  return values.join(',');
}
// ==== end of SERVO 4 ====

// ==== SERVO 5 of 5 ====

// Open or close the serial port (115200 baud).
function connectOrDisconnect() {
  if (!port) {
    return;
  }

  if (port.opened()) {
    port.close();
  } else {
    port.open(115200);
  }
}

// Send changed angles at least 30 ms apart.
function sendAngles() {
  if (!port.opened()) {
    connectButton.html('Connect');
    lastLine = '';
    return;
  }

  connectButton.html('Disconnect');

  let dataString = packageServoVals();
  if (
    dataString !== lastLine &&
    millis() - lastSend >= sendEvery
  ) {
    port.print(dataString + '\n');
    lastLine = dataString;
    lastSend = millis();
  }
}

// Read the Feather reply and reset the send history.
function readFromFeather() {
  if (!port || !port.opened()) {
    return;
  }

  let message = port.readUntil('\n');
  if (message && message.length > 0) {
    featherSays = message.trim();
    lastLine = '';
  }
}
// ==== end of SERVO 5 ====no using

// ==== OPTIONAL: Status bar ====
// Show connection status, sent angles, and replies.
function drawStatusBar(instructions) {
  noStroke();
  fill(255);
  rect(0, 0, width, 90);
  textSize(15);
  textAlign(LEFT, CENTER);

  if (port && port.opened()) {
    fill(40, 170, 80);
    circle(132, 32, 14);
    fill(40);
    text('Connected', 146, 32);
  } else {
    fill(210, 60, 60);
    circle(132, 32, 14);
    fill(40);
    if (port) {
      text(
        'Not connected: click Connect and choose the Feather',
        146,
        32
      );
    } else {
      text(
        'No Web Serial: open this page in Chrome or Edge',
        146,
        32
      );
    }
  }

  fill(120);
  text('Sent:', 20, 66);
  text('Feather:', 400, 66);
  fill(40);
  textFont('monospace');
  text(lastLine, 70, 66);
  text(featherSays, 470, 66);
  textFont('sans-serif');

  fill(110);
  text(instructions, 20, 115);
}
// ==== end of OPTIONAL status bar ====

// ---- Drawing ----

// a tracked point: a coloured dot with its number beside it
function drawPoint(p, label, r, g, b) {
  noStroke();
  fill(r, g, b);
  circle(p.x, p.y, 16);
  fill(255);
  textSize(13);
  textAlign(LEFT, CENTER);
  text(label, p.x + 12, p.y);
}

// a measurement on the camera picture, on a dark band so it can be read
function drawLabel(words, x, y) {
  textSize(15);
  textAlign(LEFT, CENTER);
  noStroke();
  fill(0, 160);
  rect(
    x - 6,
    y - 13,
    textWidth(words) + 12,
    26,
    4
  );
  fill(255);
  text(words, x, y);
}

// Show the servo dials, sleep countdown, and target head angle.
function drawServos() {
  let x =
    videoX +
    videoW +
    (width - videoX - videoW) / 2;

  drawServo(
    x,
    videoY + 400,
    90,
    'Servo 1: Head',
    round(head),
    true
  );
  drawServo(
    x,
    videoY + 650,
    90,
    'Servo 2: Sit up',
    round(body),
    true
  );
  drawServo(
    x,
    videoY + 900,
    90,
    'Servo 3: Hand',
    hand,
    true
  );

  let remaining = max(0, sleepDelayMs - (millis() - lastFaceSeen));
  noStroke();
  fill(40);
  textSize(16);
  textAlign(LEFT, CENTER);
  text(
    'Face-loss timeout: ' +
    (remaining / 1000).toFixed(1) + 's',
    20,
    videoY + videoH + 30
  );
  text(
    'Head target: ' +
    round(headTarget) + ' degrees',
    20,
    videoY + videoH + 60
  );
}

// ==== OPTIONAL: Servo dials ====
// Draw one dial with the current angle or FREE.
function drawServo(x, y, r, label, angle, attached) {
  noFill();
  stroke(225);
  strokeWeight(12);
  arc(x, y, r * 2, r * 2, 180, 360);
  let c = color(170);
  if (attached) {
    c = color(30, 120, 220);
  }
  let px = x + cos(180 + angle) * r;
  let py = y + sin(180 + angle) * r;
  stroke(c);
  strokeWeight(4);
  line(x, y, px, py);
  noStroke();
  fill(c);
  circle(px, py, 24);
  circle(x, y, 10);
  textAlign(CENTER, CENTER);
  fill(40);
  textSize(16);
  text(label, x, y - r - 40);
  textSize(28);
  if (attached) {
    text(angle + '°', x, y + 30);
} else {
    fill(150);
    text('FREE', x, y + 30);
  }
}
// ==== end of OPTIONAL servo dials ====

// Resize the canvas to fit the window.
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}